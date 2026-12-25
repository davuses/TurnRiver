import { type CardCode } from '../domain/cards';
import {
  computeEquity,
  evaluateSevenScoreFast,
  type EquityPlayerSpec,
  type WeightedCombo,
} from '../domain/equity';
import { createXoshiro256StarStar } from '../domain/prng';
import { analyzeBoardTexture, analyzeHeroDraws } from '../poker/botAi';
import { checkRiverGuaranteeFast } from './baselinePolicy';
import type { ExpertParams } from './expertParams';
import { sanitizeBotAction } from './observation';
import {
  estimateFoldAndContinuingRange,
  rangeToWeightedCombos,
  trackOpponentRanges,
  type TrackedRange,
} from './rangeTracker';
import type {
  BotAction,
  BotActionType,
  PolicyContext,
  PolicyDecision,
  PokerObservation,
} from './types';

export interface MultiwayPostflopOptions {
  readonly obs: PokerObservation;
  readonly ctx: PolicyContext;
  readonly params: ExpertParams;
  readonly policyVersion: string;
}

interface ScoredRiverCombo {
  readonly c0: CardCode;
  readonly c1: CardCode;
  readonly maskLo: number;
  readonly maskHi: number;
  readonly weight: number;
  readonly score: number;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function roundBb(v: number): number {
  return Math.round(v * 100) / 100;
}

function cardMaskLo(c: CardCode): number {
  return c < 30 ? 1 << c : 0;
}

function cardMaskHi(c: CardCode): number {
  return c >= 30 ? 1 << (c - 30) : 0;
}

function buildCdf(combos: readonly ScoredRiverCombo[]): Float64Array {
  const cdf = new Float64Array(combos.length);
  let sum = 0;
  for (let i = 0; i < combos.length; i++) {
    sum += combos[i].weight;
    cdf[i] = sum;
  }
  return cdf;
}

function sampleFromCdf(cdf: Float64Array, u01: number): number {
  const target = u01 * cdf[cdf.length - 1];
  let lo = 0;
  let hi = cdf.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cdf[mid] <= target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

/**
 * Fast exact pre-scored multiway river equity calculator.
 * Pre-scores each combo once via `evaluateSevenScoreFast`, then performs:
 *   - 1 opp: exact O(M) loop
 *   - 2 opps: exact O(M1 * M2) disjoint double loop
 *   - 3+ opps: exact enumeration when prod(M_i) <= 8,000, else deterministic
 *     seeded full-tuple rejection sampling over the pre-scored arrays.
 */
export function computeExactRiverMultiwayEquity(
  heroCodes: readonly [CardCode, CardCode],
  oppComboLists: readonly (readonly WeightedCombo[])[],
  boardCodes: readonly [CardCode, CardCode, CardCode, CardCode, CardCode],
  seed = 'mw-river-exact'
): number {
  if (oppComboLists.length === 0) return 1.0;

  const [h0, h1] = heroCodes;
  const [b0, b1, b2, b3, b4] = boardCodes;
  const heroScore = evaluateSevenScoreFast(h0, h1, b0, b1, b2, b3, b4);

  const fixedLo =
    cardMaskLo(h0) |
    cardMaskLo(h1) |
    cardMaskLo(b0) |
    cardMaskLo(b1) |
    cardMaskLo(b2) |
    cardMaskLo(b3) |
    cardMaskLo(b4);
  const fixedHi =
    cardMaskHi(h0) |
    cardMaskHi(h1) |
    cardMaskHi(b0) |
    cardMaskHi(b1) |
    cardMaskHi(b2) |
    cardMaskHi(b3) |
    cardMaskHi(b4);

  const scoredLists: ScoredRiverCombo[][] = [];
  for (let p = 0; p < oppComboLists.length; p++) {
    const raw = oppComboLists[p];
    const filtered: ScoredRiverCombo[] = [];
    for (let i = 0; i < raw.length; i++) {
      const entry = raw[i];
      if (!Number.isFinite(entry.weight) || entry.weight <= 0) continue;
      const [c0, c1] = entry.cards;
      if (c0 === c1) continue;
      const mLo = cardMaskLo(c0) | cardMaskLo(c1);
      const mHi = cardMaskHi(c0) | cardMaskHi(c1);
      if ((mLo & fixedLo) !== 0 || (mHi & fixedHi) !== 0) continue;
      filtered.push({
        c0,
        c1,
        maskLo: mLo,
        maskHi: mHi,
        weight: entry.weight,
        score: evaluateSevenScoreFast(c0, c1, b0, b1, b2, b3, b4),
      });
    }
    if (filtered.length > 0) {
      scoredLists.push(filtered);
    }
  }

  if (scoredLists.length === 0) return 1.0;

  const numOpps = scoredLists.length;
  const pairwiseFallback = (): number => {
    let prod = 1.0;
    for (let p = 0; p < numOpps; p++) {
      const list = scoredLists[p];
      let wTot = 0;
      let wShare = 0;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        wTot += c.weight;
        if (heroScore > c.score) wShare += c.weight;
        else if (heroScore === c.score) wShare += c.weight * 0.5;
      }
      prod *= wTot > 0 ? wShare / wTot : 0.5;
    }
    return clamp(prod, 0.02, 0.98);
  };

  if (numOpps === 1) {
    const list = scoredLists[0];
    let wTot = 0;
    let wShare = 0;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      wTot += c.weight;
      if (heroScore > c.score) wShare += c.weight;
      else if (heroScore === c.score) wShare += c.weight * 0.5;
    }
    return wTot > 0 ? wShare / wTot : 0.5;
  }

  if (numOpps === 2) {
    const l0 = scoredLists[0];
    const l1 = scoredLists[1];
    let wTot = 0;
    let wShare = 0;
    for (let i = 0; i < l0.length; i++) {
      const a = l0[i];
      const aLo = a.maskLo;
      const aHi = a.maskHi;
      const aW = a.weight;
      const aS = a.score;
      if (aS > heroScore) {
        for (let j = 0; j < l1.length; j++) {
          const b = l1[j];
          if ((aLo & b.maskLo) !== 0 || (aHi & b.maskHi) !== 0) continue;
          wTot += aW * b.weight;
        }
        continue;
      }
      for (let j = 0; j < l1.length; j++) {
        const b = l1[j];
        if ((aLo & b.maskLo) !== 0 || (aHi & b.maskHi) !== 0) continue;
        const w = aW * b.weight;
        wTot += w;
        const maxOpp = aS >= b.score ? aS : b.score;
        if (heroScore > maxOpp) {
          wShare += w;
        } else if (heroScore === maxOpp) {
          const ties = (aS === heroScore ? 1 : 0) + (b.score === heroScore ? 1 : 0) + 1;
          wShare += w / ties;
        }
      }
    }
    return wTot > 0 ? wShare / wTot : pairwiseFallback();
  }

  // 3+ opponents: check whether exact enumeration fits inside <= 8,000 tuples
  let prod = 1;
  for (let p = 0; p < numOpps; p++) {
    prod *= scoredLists[p].length;
    if (prod > 8000) break;
  }

  if (prod <= 8000) {
    let wTot = 0;
    let wShare = 0;
    const enumerate = (
      pIdx: number,
      usedLo: number,
      usedHi: number,
      tupleW: number,
      maxOppScore: number,
      oppTieCount: number
    ) => {
      if (pIdx === numOpps) {
        wTot += tupleW;
        if (heroScore > maxOppScore) {
          wShare += tupleW;
        } else if (heroScore === maxOppScore) {
          wShare += tupleW / (oppTieCount + 1);
        }
        return;
      }
      const list = scoredLists[pIdx];
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if ((usedLo & c.maskLo) !== 0 || (usedHi & c.maskHi) !== 0) continue;
        let nextMax = maxOppScore;
        let nextTies = oppTieCount;
        if (c.score > nextMax) {
          nextMax = c.score;
          nextTies = 1;
        } else if (c.score === nextMax) {
          nextTies++;
        }
        enumerate(
          pIdx + 1,
          usedLo | c.maskLo,
          usedHi | c.maskHi,
          tupleW * c.weight,
          nextMax,
          nextTies
        );
      }
    };
    enumerate(0, fixedLo, fixedHi, 1, -1, 0);
    return wTot > 0 ? wShare / wTot : pairwiseFallback();
  }

  // Deterministic full-tuple rejection sampling over pre-scored arrays
  const cdfs = scoredLists.map(buildCdf);
  const prng = createXoshiro256StarStar(seed);
  const targetSamples = 600;
  const maxAttempts = 12_000;
  let accepted = 0;
  let shareSum = 0;

  for (let attempt = 0; attempt < maxAttempts && accepted < targetSamples; attempt++) {
    let usedLo = fixedLo;
    let usedHi = fixedHi;
    let maxOppScore = -1;
    let oppTieCount = 0;
    let collision = false;

    for (let p = 0; p < numOpps; p++) {
      const list = scoredLists[p];
      const idx = list.length === 1 ? 0 : sampleFromCdf(cdfs[p], prng.nextFloat());
      const c = list[idx];
      if ((usedLo & c.maskLo) !== 0 || (usedHi & c.maskHi) !== 0) {
        collision = true;
        break;
      }
      usedLo |= c.maskLo;
      usedHi |= c.maskHi;
      if (c.score > maxOppScore) {
        maxOppScore = c.score;
        oppTieCount = 1;
      } else if (c.score === maxOppScore) {
        oppTieCount++;
      }
    }
    if (collision) continue;

    accepted++;
    if (heroScore > maxOppScore) {
      shareSum += 1;
    } else if (heroScore === maxOppScore) {
      shareSum += 1 / (oppTieCount + 1);
    }
  }

  return accepted > 0 ? shareSum / accepted : pairwiseFallback();
}

function isHeroInPositionSharp(obs: PokerObservation): boolean {
  const n = obs.seats.length;
  const heroSeat = obs.actingSeatIndex;
  const btn = obs.buttonSeatIndex;
  const distFromBtn = (seatIdx: number) => (seatIdx - btn + n) % n;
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

function effectiveStackBbSharp(obs: PokerObservation): number {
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

function computeHeroRangeEquitySharp(
  obs: PokerObservation,
  opponentRanges: readonly { id: string; combos: WeightedCombo[] }[],
  samples: number,
  seedSuffix: string,
  useExactRiver: boolean
): number {
  const isRiver = obs.boardCodes.length === 5;
  const seed = `sharp:${obs.handNumber}:${obs.street}:${obs.actingSeatIndex}:${obs.actionLog.length}:${seedSuffix}`;

  if (isRiver && useExactRiver) {
    return computeExactRiverMultiwayEquity(
      obs.heroCardCodes,
      opponentRanges.map((r) => r.combos),
      obs.boardCodes as [CardCode, CardCode, CardCode, CardCode, CardCode],
      seed
    );
  }

  const players: EquityPlayerSpec[] = [
    { id: 'hero', kind: 'hand', cards: obs.heroCardCodes },
    ...opponentRanges.map((r) => ({
      id: r.id,
      kind: 'range' as const,
      combos: r.combos,
    })),
  ];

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
 * Native multiway postflop engine (`multiway_native_ev`).
 * Sharp-parity multiway range-EV core with exact pre-scored river multiway equity
 * and exact dry side-pot main/side pot splitting.
 * Setting both `exactRiver: false` and `drySidePotExact: false` reproduces legacy
 * `sharp_multiway_fallback` bit-for-bit.
 */
export function decideExpertMultiwayPostflop(
  options: MultiwayPostflopOptions
): PolicyDecision {
  const t0 = nowMs();
  const { obs, ctx, params, policyVersion } = options;
  const legal = obs.legalActions;

  const useExactRiver = params.multiwayOverrides?.exactRiver ?? true;
  const useDrySidePot = params.multiwayOverrides?.drySidePotExact ?? true;

  // River guarantee fast-path (exact match to sharpPolicy.ts)
  const guarantee = checkRiverGuaranteeFast(obs);
  if (guarantee === 'board_split') {
    const rawAct: BotAction = { type: legal.canCheck ? 'check' : 'call' };
    const { action, repaired } = sanitizeBotAction(rawAct, legal);
    return {
      action,
      provenance: repaired ? 'baseline_safety_fallback' : 'multiway_native_ev',
      policyVersion,
      fallbackUsed: repaired,
      fallbackReason: repaired ? 'legal_action_repair' : undefined,
      evByAction: { [rawAct.type]: obs.potBb * 0.5 },
      actionProbs: { [rawAct.type]: 1 },
      computeMs: Math.max(0, nowMs() - t0),
    };
  }
  if (guarantee === 'unbeatable') {
    if (legal.canBetOrRaise) {
      const target = clamp(
        roundBb(Math.max(legal.minTotalBetBb, obs.currentBetBb + obs.potBb * 0.85)),
        legal.minTotalBetBb,
        legal.maxTotalBetBb
      );
      const { action, repaired } = sanitizeBotAction({ type: 'raise', raiseToBb: target }, legal);
      return {
        action,
        provenance: repaired ? 'baseline_safety_fallback' : 'multiway_native_ev',
        policyVersion,
        fallbackUsed: repaired,
        fallbackReason: repaired ? 'legal_action_repair' : undefined,
        evByAction: { raise: obs.potBb * 1.4 },
        actionProbs: { raise: 1 },
        computeMs: Math.max(0, nowMs() - t0),
      };
    }
    const rawAct: BotAction = { type: legal.canCheck ? 'check' : 'call' };
    const { action, repaired } = sanitizeBotAction(rawAct, legal);
    return {
      action,
      provenance: repaired ? 'baseline_safety_fallback' : 'multiway_native_ev',
      policyVersion,
      fallbackUsed: repaired,
      fallbackReason: repaired ? 'legal_action_repair' : undefined,
      evByAction: { [rawAct.type]: obs.potBb },
      actionProbs: { [rawAct.type]: 1 },
      computeMs: Math.max(0, nowMs() - t0),
    };
  }

  const opps = Array.from(trackOpponentRanges(obs).values());
  const isMultiway = opps.length >= 2;
  const isRiver = obs.boardCodes.length === 5;
  const isTurn = obs.boardCodes.length === 4;
  const inPos = isHeroInPositionSharp(obs);

  const effPot = obs.effectivePotOdds.effectivePotBb;
  const effCall = obs.effectivePotOdds.effectiveToCall;
  const heroSeat = obs.seats[obs.actingSeatIndex];

  // Optional all-in / live partitioning for dry side pot exact math
  const allInOpps: TrackedRange[] = [];
  const liveOpps: TrackedRange[] = [];
  if (useDrySidePot) {
    for (let i = 0; i < opps.length; i++) {
      const opp = opps[i];
      const seat = obs.seats[opp.seatIndex];
      if (seat.allIn || seat.stackBb <= 0.001) {
        allInOpps.push(opp);
      } else {
        liveOpps.push(opp);
      }
    }
  }
  const hasDrySideSplit = useDrySidePot && allInOpps.length > 0;
  if (hasDrySideSplit && liveOpps.length === 0) {
    const rawAct: BotAction = { type: legal.canCheck ? 'check' : 'call' };
    const { action, repaired } = sanitizeBotAction(rawAct, legal);
    return {
      action,
      provenance: repaired ? 'baseline_safety_fallback' : 'multiway_native_ev',
      policyVersion,
      fallbackUsed: repaired,
      fallbackReason: repaired ? 'legal_action_repair' : undefined,
      evByAction: { [rawAct.type]: effPot },
      actionProbs: { [rawAct.type]: 1 },
      computeMs: Math.max(0, nowMs() - t0),
    };
  }

  let allInCap = 0;
  let mainPot = effPot;
  let existingSidePot = 0;
  if (hasDrySideSplit) {
    for (let i = 0; i < allInOpps.length; i++) {
      const inv = obs.seats[allInOpps[i].seatIndex].totalInvestedBb;
      if (inv > allInCap) allInCap = inv;
    }
    let mainSum = 0;
    for (let i = 0; i < obs.seats.length; i++) {
      mainSum += Math.min(obs.seats[i].totalInvestedBb, allInCap);
    }
    mainPot = clamp(mainSum, 0, effPot);
    existingSidePot = Math.max(0, effPot - mainPot);
  }
  const aggroOpps = hasDrySideSplit ? liveOpps : opps;

  const mcSamples =
    ctx.speed === 'instant'
      ? 260
      : ctx.speed === 'fast'
        ? 450
        : isMultiway
          ? 550
          : 700;
  const maxCombos = isMultiway ? 64 : 110;

  const fullOppSpecs = opps.map((r) => ({
    id: `seat_${r.seatIndex}`,
    combos: rangeToWeightedCombos(r, maxCombos),
  }));

  const rawEq =
    fullOppSpecs.length > 0
      ? computeHeroRangeEquitySharp(obs, fullOppSpecs, mcSamples, 'full', useExactRiver)
      : 1.0;

  const allInSpecs = hasDrySideSplit
    ? allInOpps.map((r) => ({
        id: `seat_${r.seatIndex}`,
        combos: rangeToWeightedCombos(r, 48),
      }))
    : [];
  const liveSpecs = hasDrySideSplit
    ? liveOpps.map((r) => ({
        id: `seat_${r.seatIndex}`,
        combos: rangeToWeightedCombos(r, maxCombos),
      }))
    : [];

  let cachedAllInOnlyEq: number | null = null;
  const getAllInOnlyEq = (): number => {
    if (cachedAllInOnlyEq === null) {
      cachedAllInOnlyEq =
        allInSpecs.length > 0
          ? computeHeroRangeEquitySharp(
              obs,
              allInSpecs,
              Math.max(220, Math.floor(mcSamples * 0.65)),
              'allin',
              useExactRiver
            )
          : 1.0;
    }
    return cachedAllInOnlyEq;
  };

  let cachedLiveOnlyEq: number | null = null;
  const getLiveOnlyEq = (): number => {
    if (cachedLiveOnlyEq === null) {
      cachedLiveOnlyEq =
        liveSpecs.length > 0
          ? computeHeroRangeEquitySharp(
              obs,
              liveSpecs,
              Math.max(220, Math.floor(mcSamples * 0.65)),
              'live_only',
              useExactRiver
            )
          : 1.0;
    }
    return cachedLiveOnlyEq;
  };

  const draws = analyzeHeroDraws(
    [obs.heroCards[0], obs.heroCards[1]],
    [...obs.board]
  );
  const texture = analyzeBoardTexture([...obs.board]);
  const spr = effPot > 0 ? effectiveStackBbSharp(obs) / effPot : 10;

  const baseEqr = isRiver ? 1.0 : inPos ? 1.04 : 0.9;
  const drawImpliedBonus =
    !isRiver && spr >= 1.8 && (draws.flushDraw || draws.oesd)
      ? isTurn
        ? 0.035
        : 0.055
      : 0;

  const evaluateAggroEv = (
    targetTotalBb: number,
    tag: string
  ): { ev: number; foldEq: number; eqVsCont: number } => {
    const addedCost = Math.max(0, targetTotalBb - heroSeat.streetBetBb);
    const betAboveCall = Math.max(0.1, addedCost - effCall);
    const potAfterCall = effPot + effCall;
    const branchSamples = Math.max(220, Math.floor(mcSamples * 0.65));

    const primaryOpp = aggroOpps[0];
    const multiwayFoldPenalty =
      aggroOpps.length >= 2 ? Math.pow(0.62, aggroOpps.length - 1) : 1.0;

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
    const liveContSpecs = aggroOpps.map((r, idx) => ({
      id: `seat_${r.seatIndex}`,
      combos:
        idx === 0 && continuingCombos.length > 0
          ? continuingCombos
          : rangeToWeightedCombos(r, 48),
    }));

    const calledEqr = isRiver ? 0.98 : inPos ? 0.97 : 0.89;

    if (!hasDrySideSplit) {
      const eqVsCont =
        liveContSpecs.length > 0
          ? computeHeroRangeEquitySharp(obs, liveContSpecs, branchSamples, tag, useExactRiver)
          : 1.0;

      const villainCallDelta = Math.min(
        effectiveStackBbSharp(obs) - heroSeat.streetBetBb,
        betAboveCall
      );
      const calledPot = effPot + addedCost + Math.max(0, villainCallDelta);
      const counterRaiseRisk =
        !isRiver && eqVsCont < 0.56
          ? (texture.wetness * 0.05 + (inPos ? 0.01 : 0.04)) * addedCost
          : 0;
      const ev =
        foldEq * effPot +
        (1 - foldEq) * (clamp(eqVsCont * calledEqr, 0.01, 0.99) * calledPot - addedCost) -
        counterRaiseRisk;

      return { ev, foldEq, eqVsCont };
    }

    const maxLiveTotal = liveOpps.reduce((mx, opp) => {
      const s = obs.seats[opp.seatIndex];
      return Math.max(mx, s.stackBb + s.streetBetBb);
    }, heroSeat.streetBetBb);
    const remLiveStack = Math.max(
      0,
      Math.min(heroSeat.stackBb, maxLiveTotal - heroSeat.streetBetBb)
    );
    const villainCallDelta = Math.max(0, Math.min(remLiveStack, betAboveCall));
    const sidePotTotal = existingSidePot + addedCost + villainCallDelta;

    const eqVsLiveCont =
      liveContSpecs.length > 0
        ? computeHeroRangeEquitySharp(obs, liveContSpecs, branchSamples, `${tag}:s`, useExactRiver)
        : 1.0;
    const allContSpecs = [...liveContSpecs, ...allInSpecs];
    const eqVsAllCont =
      allContSpecs.length > 0
        ? computeHeroRangeEquitySharp(obs, allContSpecs, branchSamples, `${tag}:m`, useExactRiver)
        : 1.0;

    const calledGross =
      clamp(eqVsAllCont * calledEqr, 0.01, 0.99) * mainPot +
      clamp(eqVsLiveCont * calledEqr, 0.01, 0.99) * sidePotTotal;
    const counterRaiseRisk =
      !isRiver && eqVsLiveCont < 0.56
        ? (texture.wetness * 0.05 + (inPos ? 0.01 : 0.04)) * addedCost
        : 0;
    const ev =
      foldEq * (existingSidePot + getAllInOnlyEq() * mainPot) +
      (1 - foldEq) * (calledGross - addedCost) -
      counterRaiseRisk;

    return { ev, foldEq, eqVsCont: eqVsLiveCont };
  };

  const candidates: { action: BotAction; ev: number }[] = [];
  const evByAction: Partial<Record<BotActionType, number>> = {};

  if (effCall > 0) {
    const realizedEq = clamp(rawEq * baseEqr + drawImpliedBonus, 0.01, 0.99);

    const evFold = 0;
    let evCall: number;
    if (hasDrySideSplit) {
      const heroToMain = Math.max(0, Math.min(effCall, allInCap - heroSeat.totalInvestedBb));
      const heroToSide = effCall - heroToMain;
      if (existingSidePot + heroToSide > 0) {
        const realizedLiveEq = clamp(
          getLiveOnlyEq() * baseEqr + drawImpliedBonus,
          0.01,
          0.99
        );
        evCall =
          realizedEq * (mainPot + heroToMain) +
          realizedLiveEq * (existingSidePot + heroToSide) -
          effCall;
      } else {
        evCall = realizedEq * (effPot + effCall) - effCall;
      }
    } else {
      evCall = realizedEq * (effPot + effCall) - effCall;
    }
    candidates.push({ action: { type: 'fold' }, ev: evFold });
    candidates.push({ action: { type: 'call' }, ev: evCall });
    evByAction.fold = roundBb(evFold);
    evByAction.call = roundBb(evCall);

    if (legal.canBetOrRaise) {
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
        const res = evaluateAggroEv(sizes[i], `raise_${i}`);
        if (res.ev > bestRaiseEv) {
          bestRaiseEv = res.ev;
          bestRaiseSize = sizes[i];
        }
      }
      candidates.push({
        action: { type: 'raise', raiseToBb: bestRaiseSize },
        ev: bestRaiseEv,
      });
      evByAction.raise = roundBb(bestRaiseEv);
    }
  } else {
    const checkEqr = isRiver ? 1.0 : inPos ? 1.02 : 0.91;
    const evCheck =
      hasDrySideSplit && existingSidePot > 0
        ? clamp(rawEq * checkEqr, 0.01, 0.99) * mainPot +
          clamp(getLiveOnlyEq() * checkEqr, 0.01, 0.99) * existingSidePot
        : clamp(rawEq * checkEqr, 0.01, 0.99) * effPot;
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
        const res = evaluateAggroEv(uniqueSizes[i], `bet_${i}`);
        if (res.ev > bestBetEv) {
          bestBetEv = res.ev;
          bestBetSize = uniqueSizes[i];
        }
      }
      candidates.push({
        action: { type: 'raise', raiseToBb: bestBetSize },
        ev: bestBetEv,
      });
      evByAction.raise = roundBb(bestBetEv);
    }
  }

  // Exact Sharp softmax selection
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

  const { action, repaired } = sanitizeBotAction(chosen, legal);
  return {
    action,
    provenance: repaired ? 'baseline_safety_fallback' : 'multiway_native_ev',
    policyVersion,
    fallbackUsed: repaired,
    fallbackReason: repaired ? 'legal_action_repair' : undefined,
    evByAction,
    actionProbs,
    computeMs: Math.max(0, nowMs() - t0),
  };
}
