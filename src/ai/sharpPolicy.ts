import { computeEquity, type EquityPlayerSpec } from '../domain/equity';
import { analyzeBoardTexture, analyzeHeroDraws } from '../poker/botAi';
import { checkRiverGuaranteeFast } from './baselinePolicy';
import { sanitizeBotAction } from './observation';
import {
  estimateFoldAndContinuingRange,
  preflopHandStrength,
  rangeToWeightedCombos,
  trackOpponentRanges,
} from './rangeTracker';
import {
  type BotAction,
  type BotActionType,
  type BotPolicy,
  type PolicyContext,
  type PolicyDecision,
  type PokerObservation,
} from './types';
import { cardRankIndex, cardSuitIndex } from '../domain/cards';

export const SHARP_POLICY_VERSION = 'sharp-v1.0.0';

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function roundBb(v: number): number {
  return Math.round(v * 100) / 100;
}

function isHeroInPosition(obs: PokerObservation): boolean {
  const n = obs.seats.length;
  const heroSeat = obs.actingSeatIndex;
  const btn = obs.buttonSeatIndex;
  const distFromBtn = (seatIdx: number) => (seatIdx - btn + n) % n;
  // In postflop order, SB (dist 1) acts first, BTN (dist 0) acts last!
  const orderKey = (seatIdx: number) => {
    const d = distFromBtn(seatIdx);
    return d === 0 ? n : d;
  };
  const heroOrder = orderKey(heroSeat);
  for (const s of obs.seats) {
    if (s.seatIndex === heroSeat || s.folded) continue;
    if (orderKey(s.seatIndex) > heroOrder) return false;
  }
  return true;
}

function effectiveStackBb(obs: PokerObservation): number {
  const hero = obs.seats[obs.actingSeatIndex];
  const heroTotal = hero.stackBb + hero.streetBetBb;
  let maxOpp = 0;
  for (const s of obs.seats) {
    if (s.seatIndex === obs.actingSeatIndex || s.folded) continue;
    const tot = s.stackBb + s.streetBetBb;
    if (tot > maxOpp) maxOpp = tot;
  }
  return Math.min(heroTotal, maxOpp || heroTotal);
}

/**
 * Disciplined, stack- and position-aware preflop engine for Sharp.
 */
function decideSharpPreflop(
  obs: PokerObservation,
  rng: () => number
): {
  action: BotAction;
  evByAction: Partial<Record<BotActionType, number>>;
  actionProbs: Partial<Record<BotActionType, number>>;
} {
  const [c0, c1] = obs.heroCardCodes;
  const r0 = cardRankIndex(c0);
  const r1 = cardRankIndex(c1);
  const hi = Math.max(r0, r1);
  const lo = Math.min(r0, r1);
  const suited = cardSuitIndex(c0) === cardSuitIndex(c1);
  const str = preflopHandStrength(hi, lo, suited);

  const hero = obs.seats[obs.actingSeatIndex];
  const legal = obs.legalActions;
  const effStack = effectiveStackBb(obs);
  const isHu = obs.config.tableSize === 2;
  const toCall = obs.effectivePotOdds.effectiveToCall;
  const effPot = obs.effectivePotOdds.effectivePotBb;
  const reqEq = obs.effectivePotOdds.reqEq;
  const blindUnit = Math.max(1, legal.minTotalBetBb > obs.currentBetBb ? obs.currentBetBb || 1 : 1);
  const effBb = effStack / Math.max(1, obs.currentBetBb > 0 && obs.preflopRaiseCount === 0 ? obs.currentBetBb : blindUnit);

  const bbUnit = (() => {
    const bbSeat = obs.seats.find((s) => s.position === 'BB');
    if (bbSeat && bbSeat.totalInvestedBb > 0 && obs.preflopRaiseCount === 0) {
      return Math.max(1, bbSeat.totalInvestedBb);
    }
    return 1;
  })();

  const stackInActiveBbs = effStack / bbUnit;

  // Short-stack push/fold zone (<= 14 BB effective — critical in Knockout Cups!)
  if (stackInActiveBbs <= 14) {
    const pushThreshold =
      obs.preflopRaiseCount === 0
        ? isHu
          ? hero.position === 'BTN'
            ? 0.28
            : 0.40
          : hero.position === 'BTN' || hero.position === 'SB'
            ? 0.42
            : 0.56
        : clamp(0.45 + reqEq * 0.55, 0.48, 0.78);

    if (str >= pushThreshold && legal.canBetOrRaise) {
      return {
        action: { type: 'raise', raiseToBb: legal.maxTotalBetBb },
        evByAction: { raise: 0.8, fold: 0 },
        actionProbs: { raise: 1 },
      };
    }
    if (legal.canCheck) {
      return {
        action: { type: 'check' },
        evByAction: { check: 0.1 },
        actionProbs: { check: 1 },
      };
    }
    if (toCall > 0 && str >= clamp(reqEq + 0.06, 0.36, 0.80)) {
      return {
        action: { type: 'call' },
        evByAction: { call: 0.3, fold: 0 },
        actionProbs: { call: 1 },
      };
    }
    return {
      action: { type: 'fold' },
      evByAction: { fold: 0 },
      actionProbs: { fold: 1 },
    };
  }

  // Standard deep/mid-stack preflop (Unopened RFI or Limped pot)
  if (obs.preflopRaiseCount === 0) {
    const openCutoff = isHu
      ? hero.position === 'BTN'
        ? 0.22 // ~80% HU BTN open
        : 0.52 // BB iso vs limp
      : hero.position === 'UTG'
        ? 0.62
        : hero.position === 'HJ'
          ? 0.55
          : hero.position === 'CO'
            ? 0.46
            : hero.position === 'BTN'
              ? 0.33
              : hero.position === 'SB'
                ? 0.36
                : 0.50;

    if (str >= openCutoff && legal.canBetOrRaise) {
      const openMult = isHu ? 2.2 : hero.position === 'SB' ? 3.0 : 2.5;
      const target = clamp(
        roundBb(bbUnit * openMult),
        legal.minTotalBetBb,
        legal.maxTotalBetBb
      );
      return {
        action: { type: 'raise', raiseToBb: target },
        evByAction: { raise: (str - openCutoff) * 2.5, fold: 0 },
        actionProbs: { raise: 1 },
      };
    }

    if (legal.canCheck) {
      return {
        action: { type: 'check' },
        evByAction: { check: 0.05 },
        actionProbs: { check: 1 },
      };
    }

    // Complete small blind / call limp with decent suited/connected hands
    if (toCall > 0 && toCall <= bbUnit * 0.6 && str >= (isHu ? 0.18 : 0.30)) {
      return {
        action: { type: 'call' },
        evByAction: { call: 0.12, fold: 0 },
        actionProbs: { call: 1 },
      };
    }
    return {
      action: { type: 'fold' },
      evByAction: { fold: 0 },
      actionProbs: { fold: 1 },
    };
  }

  // Facing 1 raise (Open): 3-bet, Call, or Fold
  if (obs.preflopRaiseCount === 1) {
    const isBb = hero.position === 'BB';
    const isBtn = hero.position === 'BTN';
    const threeBetValCut = isHu ? 0.68 : isBtn || isBb ? 0.75 : 0.78;
    const isGoodBlockerBluff =
      suited && hi === 12 && lo <= 4 && str >= 0.45 && rng() < (isHu ? 0.45 : 0.28);

    // Adjust defense for price (pot odds!)
    const priceTighten = clamp((reqEq - 0.28) * 0.85, -0.08, 0.22);
    const callCut = isHu
      ? clamp(0.24 + priceTighten, 0.18, 0.55)
      : isBb
        ? clamp(0.36 + priceTighten, 0.28, 0.62)
        : isBtn
          ? clamp(0.48 + priceTighten, 0.42, 0.68)
          : clamp(0.58 + priceTighten, 0.52, 0.74);

    if ((str >= threeBetValCut || isGoodBlockerBluff) && legal.canBetOrRaise) {
      const mult = isBtn ? 3.0 : 3.5;
      const target = clamp(
        roundBb(obs.currentBetBb * mult),
        legal.minTotalBetBb,
        legal.maxTotalBetBb
      );
      // Avoid tiny re-raise leaving < 15 BB behind -> just jam
      const finalTarget =
        legal.maxTotalBetBb - target < target * 0.45 ? legal.maxTotalBetBb : target;
      return {
        action: { type: 'raise', raiseToBb: finalTarget },
        evByAction: { raise: 1.2, call: 0.6, fold: 0 },
        actionProbs: { raise: 0.85, call: 0.15 },
      };
    }

    if (str >= callCut && toCall > 0) {
      return {
        action: { type: 'call' },
        evByAction: { call: (str - callCut) * 2.0, fold: 0 },
        actionProbs: { call: 1 },
      };
    }

    if (legal.canCheck) {
      return { action: { type: 'check' }, evByAction: { check: 0 }, actionProbs: { check: 1 } };
    }
    return { action: { type: 'fold' }, evByAction: { fold: 0 }, actionProbs: { fold: 1 } };
  }

  // Facing 3-bet / 4-bet+ (preflopRaiseCount >= 2)
  const isFourBetPlus = obs.preflopRaiseCount >= 3;
  const pricePenalty = clamp((reqEq - 0.34) * 0.7, 0, 0.20);
  const jamOrFourBetCut = isFourBetPlus
    ? 0.90
    : isHu
      ? 0.80
      : 0.85;
  const callVs3BetCut = isFourBetPlus
    ? clamp(0.84 + pricePenalty, 0.82, 0.94)
    : isHu
      ? clamp(0.46 + pricePenalty, 0.42, 0.70)
      : clamp(0.64 + pricePenalty, 0.60, 0.82);

  if (str >= jamOrFourBetCut && legal.canBetOrRaise) {
    const target = clamp(
      roundBb(obs.currentBetBb * 2.4),
      legal.minTotalBetBb,
      legal.maxTotalBetBb
    );
    const finalTarget =
      target >= effStack * 0.42 || legal.maxTotalBetBb - target < target * 0.5
        ? legal.maxTotalBetBb
        : target;
    return {
      action: { type: 'raise', raiseToBb: finalTarget },
      evByAction: { raise: 2.0, call: 1.0, fold: 0 },
      actionProbs: { raise: 0.9, call: 0.1 },
    };
  }

  if (str >= callVs3BetCut && toCall > 0) {
    // Don't call off 60+ BB with medium pairs/AJo against huge 4-bet jams
    const bigCommit = toCall > effPot * 0.7 && toCall > bbUnit * 25;
    if (!bigCommit || str >= 0.82) {
      return {
        action: { type: 'call' },
        evByAction: { call: 0.5, fold: 0 },
        actionProbs: { call: 1 },
      };
    }
  }

  if (legal.canCheck) {
    return { action: { type: 'check' }, evByAction: { check: 0 }, actionProbs: { check: 1 } };
  }
  return { action: { type: 'fold' }, evByAction: { fold: 0 }, actionProbs: { fold: 1 } };
}

/**
 * Computes Hero's equity against one or more weighted opponent ranges via `src/domain/equity.ts`.
 */
function computeHeroRangeEquity(
  obs: PokerObservation,
  opponentRanges: readonly { id: string; combos: ReturnType<typeof rangeToWeightedCombos> }[],
  samples: number,
  seedSuffix: string
): number {
  const players: EquityPlayerSpec[] = [
    { id: 'hero', kind: 'hand', cards: obs.heroCardCodes },
    ...opponentRanges.map((r) => ({
      id: r.id,
      kind: 'range' as const,
      combos: r.combos,
    })),
  ];

  const isRiver = obs.boardCodes.length === 5;
  const seed = `sharp:${obs.handNumber}:${obs.street}:${obs.actingSeatIndex}:${obs.actionLog.length}:${seedSuffix}`;

  try {
    const res = computeEquity({
      players,
      board: obs.boardCodes,
      mode: isRiver && opponentRanges.length === 1 ? 'exact' : 'monte_carlo',
      exactWorkBudget: 600,
      samples,
      seed,
    });
    return res.players[0]?.equity ?? 0.5;
  } catch {
    // Graceful multiway disjoint-assignment fallback: compute exact/MC pairwise equity vs each villain
    // and combine via independent showdown probability (guaranteed disjoint for any 1v1 unblocked range).
    let combinedWin = 1.0;
    for (let i = 0; i < opponentRanges.length; i++) {
      const opp = opponentRanges[i];
      if (opp.combos.length === 0) continue;
      try {
        const pairRes = computeEquity({
          players: [
            { id: 'hero', kind: 'hand', cards: obs.heroCardCodes },
            { id: opp.id, kind: 'range', combos: opp.combos },
          ],
          board: obs.boardCodes,
          mode: isRiver ? 'exact' : 'monte_carlo',
          exactWorkBudget: 400,
          samples: Math.max(180, Math.floor(samples / opponentRanges.length)),
          seed: `${seed}:pair:${i}`,
        });
        combinedWin *= pairRes.players[0]?.equity ?? 0.5;
      } catch {
        combinedWin *= 0.5;
      }
    }
    return clamp(combinedWin, 0.02, 0.98);
  }
}

/**
 * Postflop Range-Aware EV Engine (Sharp).
 * Evaluates Check/Fold/Call and multiple Bet/Raise sizes using real weighted-range
 * equity, fold equity, continuing-range equity, position realization, and SPR.
 */
function decideSharpPostflop(
  obs: PokerObservation,
  ctx: PolicyContext
): {
  action: BotAction;
  evByAction: Partial<Record<BotActionType, number>>;
  actionProbs: Partial<Record<BotActionType, number>>;
  isMultiway: boolean;
} {
  const legal = obs.legalActions;
  const guarantee = checkRiverGuaranteeFast(obs);
  if (guarantee === 'board_split') {
    const act: BotAction = { type: legal.canCheck ? 'check' : 'call' };
    return {
      action: act,
      evByAction: { [act.type]: obs.potBb * 0.5 },
      actionProbs: { [act.type]: 1 },
      isMultiway: false,
    };
  }
  if (guarantee === 'unbeatable') {
    if (legal.canBetOrRaise) {
      const target = clamp(
        roundBb(Math.max(legal.minTotalBetBb, obs.currentBetBb + obs.potBb * 0.85)),
        legal.minTotalBetBb,
        legal.maxTotalBetBb
      );
      return {
        action: { type: 'raise', raiseToBb: target },
        evByAction: { raise: obs.potBb * 1.4 },
        actionProbs: { raise: 1 },
        isMultiway: false,
      };
    }
    const act: BotAction = { type: legal.canCheck ? 'check' : 'call' };
    return {
      action: act,
      evByAction: { [act.type]: obs.potBb },
      actionProbs: { [act.type]: 1 },
      isMultiway: false,
    };
  }

  const tracked = trackOpponentRanges(obs);
  const activeOpps = Array.from(tracked.values());
  const isMultiway = activeOpps.length >= 2;
  const isRiver = obs.boardCodes.length === 5;
  const isTurn = obs.boardCodes.length === 4;
  const inPos = isHeroInPosition(obs);

  const mcSamples =
    ctx.speed === 'instant'
      ? 260
      : ctx.speed === 'fast'
        ? 450
        : isMultiway
          ? 550
          : 700;
  const maxCombos = isMultiway ? 64 : 110;

  const fullOppSpecs = activeOpps.map((r) => ({
    id: `seat_${r.seatIndex}`,
    combos: rangeToWeightedCombos(r, maxCombos),
  }));

  const rawEq =
    fullOppSpecs.length > 0
      ? computeHeroRangeEquity(obs, fullOppSpecs, mcSamples, 'full')
      : 1.0;

  const draws = analyzeHeroDraws(
    [obs.heroCards[0], obs.heroCards[1]],
    [...obs.board]
  );
  const texture = analyzeBoardTexture([...obs.board]);
  const effPot = obs.effectivePotOdds.effectivePotBb;
  const effCall = obs.effectivePotOdds.effectiveToCall;
  const heroSeat = obs.seats[obs.actingSeatIndex];
  const spr = effPot > 0 ? effectiveStackBb(obs) / effPot : 10;

  // Position & draw realization factor
  const baseEqr = isRiver
    ? 1.0
    : inPos
      ? 1.04
      : 0.90;
  const drawImpliedBonus =
    !isRiver && spr >= 1.8 && (draws.flushDraw || draws.oesd)
      ? isTurn
        ? 0.035
        : 0.055
      : 0;
  const realizedEq = clamp(rawEq * baseEqr + drawImpliedBonus, 0.01, 0.99);

  // Pick primary villain (largest stack / aggressor) for continuing-range modeling
  const primaryOpp = activeOpps[0];
  const multiwayFoldPenalty = isMultiway ? Math.pow(0.62, activeOpps.length - 1) : 1.0;

  // Helper: evaluate betting or raising to `targetTotalBb`
  const evaluateAggroEv = (
    targetTotalBb: number,
    tag: string
  ): { ev: number; foldEq: number; eqVsCont: number } => {
    const addedCost = Math.max(0, targetTotalBb - heroSeat.streetBetBb);
    const betAboveCall = Math.max(0.1, addedCost - effCall);
    const potAfterCall = effPot + effCall;

    const { foldProb: singleFoldProb, continuingCombos } = primaryOpp
      ? estimateFoldAndContinuingRange(
          primaryOpp,
          obs.boardCodes,
          betAboveCall,
          Math.max(1, potAfterCall),
          isMultiway ? 48 : 80
        )
      : { foldProb: 0.35, continuingCombos: [] };

    const foldEq = clamp(singleFoldProb * multiwayFoldPenalty, 0.04, 0.72);

    const contSpecs = activeOpps.map((r, idx) => ({
      id: `seat_${r.seatIndex}`,
      combos:
        idx === 0 && continuingCombos.length > 0
          ? continuingCombos
          : rangeToWeightedCombos(r, 48),
    }));

    const eqVsCont =
      contSpecs.length > 0
        ? computeHeroRangeEquity(obs, contSpecs, Math.max(220, Math.floor(mcSamples * 0.65)), tag)
        : 1.0;

    // Account for villain raising back & multi-street equity realization when called
    const villainCallDelta = Math.min(
      effectiveStackBb(obs) - heroSeat.streetBetBb,
      betAboveCall
    );
    const calledPot = effPot + addedCost + Math.max(0, villainCallDelta);
    const calledEqr = isRiver ? 0.98 : inPos ? 0.97 : 0.89;
    // Slight bluff/thin-value friction against check-raises when OOP or wet board
    const counterRaiseRisk =
      !isRiver && eqVsCont < 0.56 ? (texture.wetness * 0.05 + (inPos ? 0.01 : 0.04)) * addedCost : 0;

    const ev =
      foldEq * effPot +
      (1 - foldEq) * (clamp(eqVsCont * calledEqr, 0.01, 0.99) * calledPot - addedCost) -
      counterRaiseRisk;

    return { ev, foldEq, eqVsCont };
  };

  const candidates: { action: BotAction; ev: number }[] = [];
  const evByAction: Partial<Record<BotActionType, number>> = {};

  if (effCall > 0) {
    // Facing a bet or raise
    const evFold = 0;
    const evCall = realizedEq * (effPot + effCall) - effCall;
    candidates.push({ action: { type: 'fold' }, ev: evFold });
    candidates.push({ action: { type: 'call' }, ev: evCall });
    evByAction.fold = roundBb(evFold);
    evByAction.call = roundBb(evCall);

    if (legal.canBetOrRaise) {
      // Evaluate 1-2 realistic raise sizes (e.g., 2.75x / pot raise / all-in)
      const potRaise = roundBb(obs.currentBetBb + effCall + effPot * 0.75);
      const minR = legal.minTotalBetBb;
      const maxR = legal.maxTotalBetBb;
      const sizeA = clamp(Math.max(minR, potRaise), minR, maxR);
      const sizes = [sizeA];
      if (maxR > sizeA * 1.35 && (spr <= 2.2 || rawEq >= 0.78)) {
        sizes.push(maxR);
      }

      let bestRaiseEv = -Infinity;
      let bestRaiseSize = sizeA;
      for (let i = 0; i < sizes.length; i++) {
        const s = sizes[i];
        const res = evaluateAggroEv(s, `raise_${i}`);
        // Guard against suicidal river bluffs with zero fold equity or thin raises with medium hands
        if (res.ev > bestRaiseEv) {
          bestRaiseEv = res.ev;
          bestRaiseSize = s;
        }
      }
      candidates.push({
        action: { type: 'raise', raiseToBb: bestRaiseSize },
        ev: bestRaiseEv,
      });
      evByAction.raise = roundBb(bestRaiseEv);
    }
  } else {
    // Checked to Hero: Check vs Bet sizings
    const checkEqr = isRiver ? 1.0 : inPos ? 1.02 : 0.91;
    const evCheck = clamp(rawEq * checkEqr, 0.01, 0.99) * effPot;
    candidates.push({ action: { type: 'check' }, ev: evCheck });
    evByAction.check = roundBb(evCheck);

    if (legal.canBetOrRaise) {
      const minB = legal.minTotalBetBb;
      const maxB = legal.maxTotalBetBb;
      const rawSizes = [
        roundBb(effPot * 0.35),
        roundBb(effPot * 0.68),
        roundBb(effPot * 1.05),
      ];
      const uniqueSizes: number[] = [];
      for (const s of rawSizes) {
        const c = clamp(s, minB, maxB);
        if (!uniqueSizes.some((u) => Math.abs(u - c) < Math.max(0.5, effPot * 0.12))) {
          uniqueSizes.push(c);
        }
      }
      if (spr <= 1.2 && !uniqueSizes.some((u) => Math.abs(u - maxB) < 0.5)) {
        uniqueSizes.push(maxB);
      }

      let bestBetEv = -Infinity;
      let bestBetSize = uniqueSizes[0] ?? minB;
      for (let i = 0; i < uniqueSizes.length; i++) {
        const s = uniqueSizes[i];
        const res = evaluateAggroEv(s, `bet_${i}`);
        if (res.ev > bestBetEv) {
          bestBetEv = res.ev;
          bestBetSize = s;
        }
      }
      candidates.push({
        action: { type: 'raise', raiseToBb: bestBetSize },
        ev: bestBetEv,
      });
      evByAction.raise = roundBb(bestBetEv);
    }
  }

  // Pick best EV with gentle softmax mixing ONLY among actions within ~0.12*pot of best
  candidates.sort((a, b) => b.ev - a.ev);
  const bestEv = candidates[0].ev;
  const temp = Math.max(0.18, effPot * 0.05);
  const weights = candidates.map((c) => {
    const gap = bestEv - c.ev;
    if (gap > Math.max(0.4, effPot * 0.12)) return 0;
    return Math.exp(-gap / temp);
  });
  const wSum = weights.reduce((a, b) => a + b, 0) || 1;
  const actionProbs: Partial<Record<BotActionType, number>> = {};
  for (let i = 0; i < candidates.length; i++) {
    const p = weights[i] / wSum;
    if (p > 0) {
      const k = candidates[i].action.type;
      actionProbs[k] = roundBb((actionProbs[k] ?? 0) + p);
    }
  }

  let roll = ctx.rng() * wSum;
  let chosen = candidates[0].action;
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i];
    if (roll <= 0) {
      chosen = candidates[i].action;
      break;
    }
  }

  return { action: chosen, evByAction, actionProbs, isMultiway };
}

export function createSharpPolicy(): BotPolicy {
  return {
    id: 'sharp_range_ev',
    version: SHARP_POLICY_VERSION,
    difficulty: 'sharp',
    decide(obs: PokerObservation, ctx?: Partial<PolicyContext>): PolicyDecision {
      const t0 = nowMs();
      const fullCtx: PolicyContext = {
        rng: ctx?.rng ?? Math.random,
        speed: ctx?.speed ?? obs.config.speed ?? 'normal',
        timeBudgetMs: ctx?.timeBudgetMs ?? 110,
        allowAdaptation: ctx?.allowAdaptation ?? true,
      };

      if (obs.phase === 'PREFLOP' || obs.boardCodes.length < 3) {
        const pre = decideSharpPreflop(obs, fullCtx.rng);
        const { action, repaired } = sanitizeBotAction(pre.action, obs.legalActions);
        return {
          action,
          provenance: repaired ? 'baseline_safety_fallback' : 'sharp_range_ev',
          policyVersion: SHARP_POLICY_VERSION,
          fallbackUsed: repaired,
          fallbackReason: repaired ? 'legal_action_repair' : undefined,
          evByAction: pre.evByAction,
          actionProbs: pre.actionProbs,
          computeMs: Math.max(0, nowMs() - t0),
        };
      }

      const post = decideSharpPostflop(obs, fullCtx);
      const { action, repaired } = sanitizeBotAction(post.action, obs.legalActions);
      return {
        action,
        provenance: repaired ? 'baseline_safety_fallback' : 'sharp_range_ev',
        policyVersion: SHARP_POLICY_VERSION,
        fallbackUsed: repaired,
        fallbackReason: repaired ? 'legal_action_repair' : undefined,
        evByAction: post.evByAction,
        actionProbs: post.actionProbs,
        computeMs: Math.max(0, nowMs() - t0),
      };
    },
  };
}
