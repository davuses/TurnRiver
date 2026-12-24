import type { CardCode } from '../domain/cards';
import { computeEquity, type EquityPlayerSpec, type WeightedCombo } from '../domain/equity';
import { sanitizeBotAction } from './observation';
import { ALL_COMBOS } from './rangeTracker';
import type {
  BotAction,
  BotActionType,
  PolicyContext,
  PolicyDecision,
  PokerObservation,
} from './types';

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function roundBb(v: number): number {
  return Math.round(v * 100) / 100;
}

const ALL_IN_SORTED_COMBO_INDICES: readonly number[] = (() => {
  const scored: Array<{ idx: number; score: number }> = new Array(ALL_COMBOS.length);
  for (let i = 0; i < ALL_COMBOS.length; i++) {
    const c = ALL_COMBOS[i];
    const hi = c.highRank;
    const lo = c.lowRank;
    const hiN = hi / 12;
    const loN = lo / 12;
    let score: number;
    if (c.isPair) {
      score = 0.503 + hiN * 0.35;
    } else {
      const gap = hi - lo;
      score =
        0.27 +
        hiN * 0.22 +
        hiN * hiN * 0.07 +
        loN * 0.1 +
        (hi === 12 ? 0.035 : 0) +
        (c.isSuited ? 0.032 : 0) +
        (gap === 1 ? 0.012 : gap === 2 ? 0.006 : 0);
    }
    scored[i] = { idx: i, score };
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.idx);
})();

function buildTopAllInRange(
  topFrac: number,
  blockedLo: number,
  blockedHi: number,
  maxCombos = 72
): WeightedCombo[] {
  const clampedFrac = clamp(topFrac, 0.03, 1.0);
  const fullCutoff = clampedFrac * 0.9;
  const taperEnd = Math.min(1.0, clampedFrac * 1.12);
  const taperSpan = Math.max(0.01, taperEnd - fullCutoff);

  const selected: WeightedCombo[] = [];
  const totalUnblocked = (() => {
    let n = 0;
    for (let i = 0; i < ALL_COMBOS.length; i++) {
      const c = ALL_COMBOS[i];
      if ((c.maskLo & blockedLo) === 0 && (c.maskHi & blockedHi) === 0) n++;
    }
    return Math.max(1, n);
  })();

  let seen = 0;
  for (let i = 0; i < ALL_IN_SORTED_COMBO_INDICES.length; i++) {
    const c = ALL_COMBOS[ALL_IN_SORTED_COMBO_INDICES[i]];
    if ((c.maskLo & blockedLo) !== 0 || (c.maskHi & blockedHi) !== 0) continue;
    const rankFrac = seen / totalUnblocked;
    seen++;
    if (rankFrac > taperEnd && selected.length >= 6) break;
    let weight = 1.0;
    if (rankFrac > fullCutoff) {
      const t = clamp((rankFrac - fullCutoff) / taperSpan, 0, 1);
      weight = 1.0 - t * 0.85;
    }
    selected.push({ cards: [c.c0, c.c1], weight });
  }

  if (selected.length <= maxCombos) return selected;

  const stratified: WeightedCombo[] = new Array(maxCombos);
  const step = selected.length / maxCombos;
  for (let i = 0; i < maxCombos; i++) {
    const idx = Math.min(selected.length - 1, Math.floor((i + 0.5) * step));
    stratified[i] = selected[idx];
  }
  return stratified;
}

function cardsToMask(cards: readonly CardCode[]): { lo: number; hi: number } {
  let lo = 0;
  let hi = 0;
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    if (c < 32) lo |= 1 << c;
    else hi |= 1 << (c - 32);
  }
  return { lo, hi };
}

function computePreflopAllInEquity(
  heroCodes: readonly [CardCode, CardCode],
  oppRanges: readonly EquityPlayerSpec[],
  samples: number,
  seed: string
): number {
  if (oppRanges.length === 0) return 1.0;
  try {
    const res = computeEquity({
      players: [{ id: 'hero', kind: 'hand', cards: heroCodes }, ...oppRanges],
      board: [],
      mode: 'monte_carlo',
      samples,
      seed,
    });
    return res.players[0]?.equity ?? 0.5;
  } catch {
    let combinedWin = 1.0;
    for (let i = 0; i < oppRanges.length; i++) {
      try {
        const pairRes = computeEquity({
          players: [{ id: 'hero', kind: 'hand', cards: heroCodes }, oppRanges[i]],
          board: [],
          mode: 'monte_carlo',
          samples: Math.max(160, Math.floor(samples / oppRanges.length)),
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

function huPushFrac(s: number): number {
  return clamp(1.06 - 0.046 * s + 0.00055 * s * s, 0.2, 0.98);
}

function huBbCallFrac(s: number): number {
  return clamp(0.24 + 1.45 / (s + 0.5), 0.28, 0.88);
}

function openShoveBehindCount(position: string, dealtSeatCount: number): number {
  if (dealtSeatCount === 2 || position === 'SB') return 1;
  if (position === 'BTN') return 2;
  if (position === 'CO') return 3;
  if (position === 'HJ') return 4;
  return 5;
}

export function decideShortStackPreflop(
  obs: PokerObservation,
  bbUnit: number,
  effStackBbs: number,
  _isHu: boolean,
  dealtSeatCount: number,
  ctx: PolicyContext,
  policyVersion: string
): PolicyDecision | null {
  const t0 = nowMs();
  const legal = obs.legalActions;
  const hero = obs.seats[obs.actingSeatIndex];
  const heroTotal = hero.stackBb + hero.streetBetBb;
  const toCall = obs.effectivePotOdds.effectiveToCall;
  const samples = ctx.speed === 'instant' ? 240 : ctx.speed === 'fast' ? 360 : 480;
  const blocked = cardsToMask(obs.heroCardCodes);
  const seedBase = `ss-pf:${obs.handNumber}:${obs.actingSeatIndex}:${obs.actionLog.length}`;

  // Case A: Facing an effective all-in / shove (<= 28 BB effective)
  if (toCall > 0 && effStackBbs <= 28) {
    const activeMatchingOpps = obs.seats.filter(
      (s) =>
        s.seatIndex !== obs.actingSeatIndex &&
        s.hasCards &&
        !s.folded &&
        s.streetBetBb >= obs.currentBetBb - 0.01
    );
    const allMatchingAllIn =
      activeMatchingOpps.length > 0 && activeMatchingOpps.every((s) => s.allIn);
    const effectiveStackTotal = effStackBbs * bbUnit;
    const villainCommitted = obs.currentBetBb >= effectiveStackTotal * 0.55;

    if (!legal.canBetOrRaise || allMatchingAllIn || villainCommitted) {
      const committedOpps = obs.seats.filter(
        (s) =>
          s.seatIndex !== obs.actingSeatIndex &&
          s.hasCards &&
          !s.folded &&
          (s.allIn || s.streetBetBb >= obs.currentBetBb - 0.01 || s.streetBetBb > bbUnit)
      );
      const playersBehindWithChips = obs.seats.filter(
        (s) =>
          s.seatIndex !== obs.actingSeatIndex &&
          s.hasCards &&
          !s.folded &&
          !s.allIn &&
          s.stackBb > 0 &&
          (!s.actedThisStreet || s.streetBetBb < obs.currentBetBb - 0.01)
      ).length;

      let primaryAggSeatIdx = -1;
      let maxStreetBet = -1;
      for (let i = 0; i < committedOpps.length; i++) {
        if (committedOpps[i].streetBetBb > maxStreetBet) {
          maxStreetBet = committedOpps[i].streetBetBb;
          primaryAggSeatIdx = committedOpps[i].seatIndex;
        }
      }

      const maxBehindTotal = obs.seats.reduce((mx, s) => {
        if (
          s.seatIndex !== obs.actingSeatIndex &&
          s.hasCards &&
          !s.folded &&
          !s.allIn &&
          s.stackBb > 0 &&
          (!s.actedThisStreet || s.streetBetBb < obs.currentBetBb - 0.01)
        ) {
          return Math.max(mx, s.stackBb + s.streetBetBb);
        }
        return mx;
      }, heroTotal);

      const oppSpecs: EquityPlayerSpec[] = committedOpps.map((opp) => {
        const oppTotal = opp.streetBetBb + opp.stackBb;
        const effectiveShoveTotal = Math.min(oppTotal, maxBehindTotal);
        const shoveBbs = Math.min(28, Math.max(1, effectiveShoveTotal / bbUnit));
        let rangeFrac: number;
        if (obs.preflopRaiseCount <= 1) {
          const behindShover = openShoveBehindCount(opp.position, dealtSeatCount);
          const huP = huPushFrac(shoveBbs);
          rangeFrac =
            behindShover === 1
              ? huP
              : behindShover === 2
                ? clamp(huP * 0.76, 0.14, 0.85)
                : clamp(huP * Math.pow(0.78, behindShover - 1), 0.08, 0.72);
        } else if (obs.preflopRaiseCount === 2) {
          const hu3 = clamp(0.7 - 0.026 * shoveBbs + 0.00028 * shoveBbs * shoveBbs, 0.12, 0.72);
          rangeFrac = dealtSeatCount === 2 ? hu3 : clamp(hu3 * 0.72, 0.08, 0.55);
        } else {
          rangeFrac =
            dealtSeatCount === 2
              ? clamp(0.42 - 0.012 * shoveBbs, 0.06, 0.45)
              : clamp(0.3 - 0.01 * shoveBbs, 0.04, 0.35);
        }
        if (committedOpps.length >= 2 && opp.seatIndex !== primaryAggSeatIdx) {
          rangeFrac = clamp(rangeFrac * 0.75, 0.05, 0.85);
        }
        return {
          id: `opp_${opp.seatIndex}`,
          kind: 'range' as const,
          combos: buildTopAllInRange(rangeFrac, blocked.lo, blocked.hi, 72),
        };
      });

      const heroEq = computePreflopAllInEquity(
        obs.heroCardCodes,
        oppSpecs,
        samples,
        `${seedBase}:call`
      );
      const reqEq = obs.effectivePotOdds.reqEq;
      const adjReqEq = clamp(reqEq + playersBehindWithChips * 0.038, 0.05, 0.85);
      const diff = heroEq - adjReqEq;
      const pCont = diff >= 0.015 ? 1 : diff <= -0.015 ? 0 : (diff + 0.015) / 0.03;

      const contAsRaise =
        legal.canBetOrRaise && (playersBehindWithChips > 0 || effStackBbs <= 16);
      const rawAction: BotAction =
        ctx.rng() < pCont
          ? contAsRaise
            ? { type: 'raise', raiseToBb: legal.maxTotalBetBb }
            : { type: 'call' }
          : { type: 'fold' };

      const { action, repaired } = sanitizeBotAction(rawAction, legal);
      const actionProbs: Partial<Record<BotActionType, number>> = contAsRaise
        ? { raise: roundBb(pCont), fold: roundBb(1 - pCont) }
        : { call: roundBb(pCont), fold: roundBb(1 - pCont) };

      return {
        action,
        provenance: repaired ? 'baseline_safety_fallback' : 'preflop_gto_table',
        policyVersion,
        fallbackUsed: repaired,
        fallbackReason: repaired ? 'legal_action_repair' : undefined,
        actionProbs,
        computeMs: Math.max(0, nowMs() - t0),
      };
    }
  }

  // Case B: Short-stack unopened push/fold (or BB vs limp)
  if (obs.preflopRaiseCount === 0 && legal.canBetOrRaise) {
    const behindOpps = obs.seats.filter(
      (s) =>
        s.seatIndex !== obs.actingSeatIndex &&
        s.hasCards &&
        !s.folded &&
        (!s.actedThisStreet || legal.canCheck)
    );
    const deadPotBbs = obs.potBb / bbUnit;
    const heroPostedBbs = hero.streetBetBb / bbUnit;
    let anteBbs = 0;
    for (let i = 0; i < obs.actionLog.length; i++) {
      const e = obs.actionLog[i];
      if (e.actionSpec?.kind === 'post_ante' && e.actionSpec.amountBb) {
        anteBbs += e.actionSpec.amountBb / bbUnit;
      }
    }

    // Subcase B1: Facing a limp in BB (can check free; never fold)
    if (legal.canCheck && effStackBbs <= 12) {
      const limpers = obs.seats.filter(
        (s) => s.seatIndex !== obs.actingSeatIndex && s.hasCards && !s.folded
      );
      if (limpers.length === 0) return null;
      const opp = limpers[0];
      const effS = Math.min(heroTotal, opp.stackBb + opp.streetBetBb) / bbUnit;
      const pCall = opp.stackBb <= 0 ? 1.0 : effS <= 5 ? 0.65 : 0.48;
      const callRange = buildTopAllInRange(
        clamp(pCall, 0.35, 0.8),
        blocked.lo,
        blocked.hi,
        72
      );
      const eqVsCall = computePreflopAllInEquity(
        obs.heroCardCodes,
        [{ id: `limp_${opp.seatIndex}`, kind: 'range', combos: callRange }],
        samples,
        `${seedBase}:iso`
      );
      const potAtCall = 2 * effS + Math.max(0, deadPotBbs - 2.0);
      const evPush =
        (1 - pCall) * (deadPotBbs - heroPostedBbs) +
        pCall * (eqVsCall * potAtCall - (effS - heroPostedBbs));

      const rawAction: BotAction =
        evPush > 0.3
          ? { type: 'raise', raiseToBb: legal.maxTotalBetBb }
          : { type: 'check' };
      const { action, repaired } = sanitizeBotAction(rawAction, legal);
      const actionProbs: Partial<Record<BotActionType, number>> =
        evPush > 0.3 ? { raise: 1 } : { check: 1 };
      return {
        action,
        provenance: repaired ? 'baseline_safety_fallback' : 'preflop_gto_table',
        policyVersion,
        fallbackUsed: repaired,
        fallbackReason: repaired ? 'legal_action_repair' : undefined,
        actionProbs,
        computeMs: Math.max(0, nowMs() - t0),
      };
    }

    // Subcase B2: True unopened push/fold
    const maxPushBbs = behindOpps.length <= 1 ? 10.5 : 11.5;
    if (!legal.canCheck && effStackBbs <= maxPushBbs && behindOpps.length >= 1) {
      let evPush: number;

      if (behindOpps.length === 1) {
        const opp = behindOpps[0];
        const effS = Math.min(heroTotal, opp.stackBb + opp.streetBetBb) / bbUnit;
        const pCall = opp.stackBb <= 0 ? 1.0 : huBbCallFrac(effS);
        const callRange = buildTopAllInRange(pCall, blocked.lo, blocked.hi, 72);
        const eqVsCall = computePreflopAllInEquity(
          obs.heroCardCodes,
          [{ id: `bb_${opp.seatIndex}`, kind: 'range', combos: callRange }],
          samples,
          `${seedBase}:push1`
        );
        evPush =
          (1 - pCall) * (deadPotBbs - heroPostedBbs) +
          pCall * (eqVsCall * (2 * effS + anteBbs) - (effS - heroPostedBbs));
      } else {
        let pAllFold = 1;
        let pSum = 0;
        let sWeightedSum = 0;
        let rangeWeightedSum = 0;
        let sumSingleCall = 0;
        const pCalls: number[] = [];

        for (let i = 0; i < behindOpps.length; i++) {
          const opp = behindOpps[i];
          const sK = Math.min(heroTotal, opp.stackBb + opp.streetBetBb) / bbUnit;
          const isBb = opp.position === 'BB';
          const baseCall = huBbCallFrac(sK);
          const pCallK =
            opp.stackBb <= 0
              ? 1.0
              : isBb
                ? clamp(baseCall * 0.8, 0.16, 0.85)
                : clamp(baseCall * 0.52, 0.1, 0.72);
          pCalls.push(pCallK);
          pAllFold *= 1 - pCallK;
          pSum += pCallK;
          sWeightedSum += pCallK * sK;
          rangeWeightedSum += pCallK * pCallK;
        }

        for (let i = 0; i < pCalls.length; i++) {
          let probOnlyI = pCalls[i];
          for (let j = 0; j < pCalls.length; j++) {
            if (j !== i) probOnlyI *= 1 - pCalls[j];
          }
          sumSingleCall += probOnlyI;
        }

        const avgS = pSum > 0 ? sWeightedSum / pSum : effStackBbs;
        const avgCallFrac = pSum > 0 ? clamp(rangeWeightedSum / pSum, 0.12, 0.9) : 0.35;
        const callRange = buildTopAllInRange(avgCallFrac, blocked.lo, blocked.hi, 72);
        const eqVsCaller = computePreflopAllInEquity(
          obs.heroCardCodes,
          [{ id: 'avg_caller', kind: 'range', combos: callRange }],
          samples,
          `${seedBase}:pushm`
        );
        const pMultiCall = Math.max(0, 1 - pAllFold - sumSingleCall);
        evPush =
          pAllFold * (deadPotBbs - heroPostedBbs) +
          (1 - pAllFold) *
            (eqVsCaller * (2 * avgS + Math.max(0, deadPotBbs - 0.75)) -
              (avgS - heroPostedBbs)) -
          pMultiCall * avgS * 0.06;
      }

      const pPush = evPush >= 0.04 ? 1 : evPush <= -0.04 ? 0 : (evPush + 0.04) / 0.08;
      const rawAction: BotAction =
        ctx.rng() < pPush
          ? { type: 'raise', raiseToBb: legal.maxTotalBetBb }
          : { type: 'fold' };
      const { action, repaired } = sanitizeBotAction(rawAction, legal);
      const actionProbs: Partial<Record<BotActionType, number>> = {
        raise: roundBb(pPush),
        fold: roundBb(1 - pPush),
      };
      return {
        action,
        provenance: repaired ? 'baseline_safety_fallback' : 'preflop_gto_table',
        policyVersion,
        fallbackUsed: repaired,
        fallbackReason: repaired ? 'legal_action_repair' : undefined,
        actionProbs,
        computeMs: Math.max(0, nowMs() - t0),
      };
    }
  }

  return null;
}
