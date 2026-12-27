import { RANK_CHARS } from '../domain/cards';
import { canonicalHandKey } from '../poker/evaluator';
import type { Position } from '../poker/types';
import type { ExpertParams, SixMaxPreflopOverrides } from './expertParams';
import { sanitizeBotAction } from './observation';
import { preflopHandStrength } from './rangeTracker';
import type { LoadedSolverAssets } from './solverAssets';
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

function smoothStepDown(pct: number, center: number, halfWidth: number): number {
  if (halfWidth <= 0) return pct <= center ? 1 : 0;
  if (pct <= center - halfWidth) return 1;
  if (pct >= center + halfWidth) return 0;
  return (center + halfWidth - pct) / (2 * halfWidth);
}

function effectiveStackBb(obs: PokerObservation): number {
  const hero = obs.seats[obs.actingSeatIndex];
  const heroTotal = hero.stackBb + hero.streetBetBb;
  let maxOpp = 0;
  for (let i = 0; i < obs.seats.length; i++) {
    const s = obs.seats[i];
    if (s.seatIndex === obs.actingSeatIndex || s.folded) continue;
    const tot = s.stackBb + s.streetBetBb;
    if (tot > maxOpp) maxOpp = tot;
  }
  return Math.min(heroTotal, maxOpp || heroTotal);
}

function postflopOrderKey(obs: PokerObservation, seatIdx: number): number {
  const n = obs.seats.length;
  const d = (seatIdx - obs.buttonSeatIndex + n) % n;
  return d === 0 ? n : d;
}

export function isHeroIpVsSeat(obs: PokerObservation, targetSeatIndex: number): boolean {
  if (targetSeatIndex < 0 || targetSeatIndex >= obs.seats.length) return false;
  return postflopOrderKey(obs, obs.actingSeatIndex) > postflopOrderKey(obs, targetSeatIndex);
}

export interface HandProfile {
  readonly key: string;
  readonly highRank: number;
  readonly lowRank: number;
  readonly gap: number;
  readonly combos: number;
  readonly isPair: boolean;
  readonly isSuited: boolean;
  readonly isWheelAceSuited: boolean;
  readonly isSuitedBroadway: boolean;
  readonly linearScore: number;
  readonly playabilityScore: number;
  readonly linearPct: number;
  readonly playabilityPct: number;
}

const HAND_PROFILE_MAP: ReadonlyMap<string, HandProfile> = (() => {
  interface Draft {
    key: string;
    highRank: number;
    lowRank: number;
    gap: number;
    combos: number;
    isPair: boolean;
    isSuited: boolean;
    isWheelAceSuited: boolean;
    isSuitedBroadway: boolean;
    linearScore: number;
    playabilityScore: number;
  }

  const drafts: Draft[] = [];
  for (let hi = 12; hi >= 0; hi--) {
    for (let lo = hi; lo >= 0; lo--) {
      const cHi = RANK_CHARS[hi];
      const cLo = RANK_CHARS[lo];
      const gap = hi - lo;
      const variants: Array<{ suited: boolean; combos: number; key: string }> =
        hi === lo
          ? [{ suited: false, combos: 6, key: `${cHi}${cLo}` }]
          : [
              { suited: true, combos: 4, key: `${cHi}${cLo}s` },
              { suited: false, combos: 12, key: `${cHi}${cLo}o` },
            ];
      for (const v of variants) {
        const isPair = hi === lo;
        const isSuited = v.suited;
        const base = preflopHandStrength(hi, lo, isSuited);
        const linearScore =
          base +
          (isPair ? 0.03 + (hi / 12) * 0.025 : 0) +
          (hi >= 10 && lo >= 9 ? 0.022 : 0) +
          (hi === 12 ? 0.015 : 0);
        let playabilityScore = base;
        if (isPair && hi <= 5) {
          playabilityScore += 0.11;
        }
        if (gap === 1 && isSuited && lo >= 2) {
          playabilityScore += 0.095;
        }
        if (gap === 2 && isSuited && lo >= 3) {
          playabilityScore += 0.065;
        }
        if (hi === 12 && isSuited) {
          playabilityScore += 0.055;
        }
        if (!isSuited && !isPair && hi >= 8 && lo <= 7 && gap >= 3) {
          playabilityScore -= 0.075;
        }
        drafts.push({
          key: v.key,
          highRank: hi,
          lowRank: lo,
          gap,
          combos: v.combos,
          isPair,
          isSuited,
          isWheelAceSuited: hi === 12 && lo <= 3 && isSuited,
          isSuitedBroadway: isSuited && hi >= 10 && lo >= 8,
          linearScore,
          playabilityScore,
        });
      }
    }
  }

  const totalCombos = 1326;
  const linearPctMap = new Map<string, number>();
  const linearSorted = [...drafts].sort((a, b) => b.linearScore - a.linearScore);
  let cum = 0;
  for (const d of linearSorted) {
    linearPctMap.set(d.key, cum / totalCombos);
    cum += d.combos;
  }

  const playPctMap = new Map<string, number>();
  const playSorted = [...drafts].sort((a, b) => b.playabilityScore - a.playabilityScore);
  cum = 0;
  for (const d of playSorted) {
    playPctMap.set(d.key, cum / totalCombos);
    cum += d.combos;
  }

  const map = new Map<string, HandProfile>();
  for (const d of drafts) {
    map.set(d.key, {
      ...d,
      linearPct: linearPctMap.get(d.key) ?? 1,
      playabilityPct: playPctMap.get(d.key) ?? 1,
    });
  }
  return map;
})();

export function getHandProfile(handKey: string): HandProfile | undefined {
  return HAND_PROFILE_MAP.get(handKey);
}

export function hasAnySixMaxPreflopOverride(
  overrides?: SixMaxPreflopOverrides
): boolean {
  if (!overrides) return false;
  return Boolean(
    overrides.openerAwareDefense ||
      overrides.squeezeAndMwDefend ||
      overrides.limpIsolation ||
      overrides.coldVs3BetFix ||
      overrides.coldAndPosition3BetDefense
  );
}

export interface SixMaxPreflopSpot {
  readonly raisesSeen: number;
  readonly openerPosition: Position | null;
  readonly openerSeatName: string | null;
  readonly openerSeatIndex: number;
  readonly openerBetBb: number;
  readonly threeBettorPosition: Position | null;
  readonly threeBettorSeatName: string | null;
  readonly threeBettorSeatIndex: number;
  readonly threeBettorBetBb: number;
  readonly heroOpened: boolean;
  readonly limpersCount: number;
  readonly limperPositions: readonly Position[];
  readonly coldCallersCount: number;
  readonly coldCallerPositions: readonly Position[];
}

function resolveSeatIndex(
  obs: PokerObservation,
  seatName: string,
  position: Position
): number {
  for (let i = 0; i < obs.seats.length; i++) {
    const s = obs.seats[i];
    if (s.name === seatName && s.position === position) return s.seatIndex;
  }
  return -1;
}

export function analyzeSixMaxPreflopSpot(
  obs: PokerObservation,
  bbUnit: number
): SixMaxPreflopSpot {
  const heroSeat = obs.seats[obs.actingSeatIndex];
  let runningMaxBet = Math.max(bbUnit, 1);
  let raisesSeen = 0;
  let openerPosition: Position | null = null;
  let openerSeatName: string | null = null;
  let openerSeatIndex = -1;
  let openerBetBb = 0;
  let threeBettorPosition: Position | null = null;
  let threeBettorSeatName: string | null = null;
  let threeBettorSeatIndex = -1;
  let threeBettorBetBb = 0;
  let heroOpened = false;
  let limpersCount = 0;
  const limperPositions: Position[] = [];
  let coldCallersCount = 0;
  const coldCallerPositions: Position[] = [];

  for (let i = 0; i < obs.actionLog.length; i++) {
    const entry = obs.actionLog[i];
    if (entry.street !== 'preflop') continue;
    const spec = entry.actionSpec;
    if (!spec) continue;
    const kind = spec.kind;
    const amt = spec.amountBb ?? 0;

    if (
      kind === 'post_ante' ||
      kind === 'post_sb' ||
      kind === 'post_bb' ||
      kind === 'post_straddle' ||
      kind === 'blind'
    ) {
      if (kind === 'post_bb' || kind === 'post_straddle') {
        if (amt > runningMaxBet) runningMaxBet = amt;
      }
      continue;
    }

    const entrySeatIdx = resolveSeatIndex(obs, entry.seatName, entry.position);
    const isHeroEntry =
      entrySeatIdx === obs.actingSeatIndex ||
      (entry.seatName === heroSeat.name && entry.position === heroSeat.position);

    const isRaiseLike =
      kind === 'raise' ||
      kind === 'three_bet' ||
      kind === 'four_bet' ||
      kind === 'n_bet' ||
      (kind === 'all_in' && amt > runningMaxBet + 0.01);

    if (isRaiseLike) {
      if (raisesSeen === 0) {
        openerPosition = entry.position;
        openerSeatName = entry.seatName;
        openerSeatIndex = entrySeatIdx;
        openerBetBb = amt > 0 ? amt : obs.currentBetBb;
        heroOpened = isHeroEntry;
      } else if (raisesSeen === 1) {
        threeBettorPosition = entry.position;
        threeBettorSeatName = entry.seatName;
        threeBettorSeatIndex = entrySeatIdx;
        threeBettorBetBb = amt > 0 ? amt : obs.currentBetBb;
      }
      raisesSeen++;
      if (amt > runningMaxBet) runningMaxBet = amt;
      continue;
    }

    if ((kind === 'call' || kind === 'call_allin') && !isHeroEntry) {
      if (raisesSeen === 0) {
        limpersCount++;
        limperPositions.push(entry.position);
      } else if (raisesSeen === 1) {
        coldCallersCount++;
        coldCallerPositions.push(entry.position);
      }
    }
  }

  return {
    raisesSeen,
    openerPosition,
    openerSeatName,
    openerSeatIndex,
    openerBetBb,
    threeBettorPosition,
    threeBettorSeatName,
    threeBettorSeatIndex,
    threeBettorBetBb,
    heroOpened,
    limpersCount,
    limperPositions,
    coldCallersCount,
    coldCallerPositions,
  };
}

function finalizeDecision(
  obs: PokerObservation,
  raisePctRaw: number,
  callPctRaw: number,
  foldPctRaw: number,
  targetRaiseBb: number,
  rng: () => number,
  policyVersion: string,
  t0: number
): PolicyDecision {
  const legal = obs.legalActions;
  let raisePct = Math.max(0, raisePctRaw);
  let callPct = Math.max(0, callPctRaw);
  let foldPct = Math.max(0, foldPctRaw);

  if (legal.canCheck) {
    callPct += foldPct;
    foldPct = 0;
  }
  if (!legal.canBetOrRaise) {
    callPct += raisePct;
    raisePct = 0;
  }

  const tot = raisePct + callPct + foldPct || 1;
  const pRaise = raisePct / tot;
  const pCall = callPct / tot;
  const pFold = foldPct / tot;

  const roll = rng();
  let rawAction: BotAction;
  if (roll < pRaise) {
    rawAction = {
      type: 'raise',
      raiseToBb: clamp(roundBb(targetRaiseBb), legal.minTotalBetBb, legal.maxTotalBetBb),
    };
  } else if (roll < pRaise + pCall || legal.canCheck) {
    rawAction = { type: legal.canCheck ? 'check' : 'call' };
  } else {
    rawAction = { type: 'fold' };
  }

  const { action, repaired } = sanitizeBotAction(rawAction, legal);
  const actionProbs: Partial<Record<BotActionType, number>> = legal.canCheck
    ? { raise: roundBb(pRaise), check: roundBb(pCall + pFold) }
    : { raise: roundBb(pRaise), call: roundBb(pCall), fold: roundBb(pFold) };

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

const OPENER_SCALE: Readonly<Partial<Record<Position, number>>> = {
  UTG: 0.80,
  HJ: 0.90,
  CO: 1.00,
  BTN: 1.12,
  SB: 1.15,
};

const OPENER_3BET_DEF_TABLE: Readonly<
  Partial<
    Record<
      Position,
      { readonly fourBet: number; readonly ipCall: number; readonly oopCall: number }
    >
  >
> = {
  UTG: { fourBet: 0.032, ipCall: 0.085, oopCall: 0.075 },
  HJ: { fourBet: 0.038, ipCall: 0.110, oopCall: 0.095 },
  CO: { fourBet: 0.044, ipCall: 0.145, oopCall: 0.125 },
  BTN: { fourBet: 0.055, ipCall: 0.225, oopCall: 0.195 },
  SB: { fourBet: 0.055, ipCall: 0.210, oopCall: 0.185 },
};

const FACING_OPEN_MATRIX: Readonly<
  Partial<Record<Position, Readonly<Partial<Record<Position, readonly [number, number]>>>>>
> = {
  BB: {
    UTG: [0.055, 0.26],
    HJ: [0.070, 0.30],
    CO: [0.090, 0.34],
    BTN: [0.115, 0.41],
    SB: [0.135, 0.45],
  },
  BTN: {
    UTG: [0.060, 0.090],
    HJ: [0.080, 0.110],
    CO: [0.105, 0.140],
  },
  CO: {
    UTG: [0.055, 0.065],
    HJ: [0.075, 0.085],
  },
  HJ: {
    UTG: [0.055, 0.055],
  },
  SB: {
    UTG: [0.070, 0.020],
    HJ: [0.090, 0.025],
    CO: [0.115, 0.030],
    BTN: [0.145, 0.055],
  },
};

const WHEEL_BLOCKER_3BET_FREQ: Readonly<Partial<Record<Position, number>>> = {
  UTG: 0,
  HJ: 0.15,
  CO: 0.30,
  BTN: 0.40,
  SB: 0.40,
};

export interface SixMaxPreflopArgs {
  readonly obs: PokerObservation;
  readonly assets: LoadedSolverAssets;
  readonly stackKey: string;
  readonly bbUnit: number;
  readonly effStackBbs: number;
  readonly dealtSeatCount: number;
  readonly ctx: PolicyContext;
  readonly params: ExpertParams;
  readonly policyVersion: string;
}

export function decideSixMaxPreflopV2(args: SixMaxPreflopArgs): PolicyDecision | null {
  const { obs, bbUnit, effStackBbs, ctx, params, policyVersion } = args;
  const ov = params.sixMaxPreflopOverrides;
  if (!ov) return null;

  const t0 = nowMs();
  const handKey = canonicalHandKey(obs.heroCards[0], obs.heroCards[1]);
  const profile = HAND_PROFILE_MAP.get(handKey);
  if (!profile) return null;

  const hero = obs.seats[obs.actingSeatIndex];
  const heroPos = hero.position;
  const legal = obs.legalActions;
  const toCall = obs.effectivePotOdds.effectiveToCall;
  const effStackTotal = effectiveStackBb(obs);
  const spot = analyzeSixMaxPreflopSpot(obs, bbUnit);

  // 1. Limp Isolation
  if (ov.limpIsolation && obs.preflopRaiseCount === 0 && spot.limpersCount >= 1) {
    let raiseProb = 0;
    let callProb = 0;
    let targetRaise = bbUnit * (3.0 + spot.limpersCount);

    if (heroPos === 'BB') {
      const isSbOnlyLimp =
        spot.limpersCount === 1 && spot.limperPositions[0] === 'SB';
      if (isSbOnlyLimp) {
        const linearIso = smoothStepDown(profile.linearPct, 0.23, 0.02);
        const polarIso =
          profile.playabilityPct <= 0.42 &&
          profile.isSuited &&
          profile.linearPct > 0.25
            ? 0.45
            : 0;
        raiseProb = Math.max(linearIso, polarIso);
        targetRaise = bbUnit * 3.5;
      } else {
        const isoCut = spot.limpersCount === 1 ? 0.15 : 0.12;
        raiseProb = smoothStepDown(profile.linearPct, isoCut, 0.02);
        targetRaise = bbUnit * (3.0 + spot.limpersCount);
      }
      callProb = Math.max(0, 1 - raiseProb);
    } else if (heroPos === 'BTN' || heroPos === 'CO' || heroPos === 'HJ') {
      const isoCut =
        heroPos === 'BTN'
          ? spot.limpersCount === 1
            ? 0.26
            : 0.21
          : heroPos === 'CO'
            ? spot.limpersCount === 1
              ? 0.20
              : 0.16
            : spot.limpersCount === 1
              ? 0.16
              : 0.13;
      raiseProb = smoothStepDown(profile.linearPct, isoCut, 0.02);
      if (
        (heroPos === 'BTN' || heroPos === 'CO') &&
        effStackBbs >= 25 &&
        profile.linearPct > isoCut &&
        profile.playabilityPct <= (heroPos === 'BTN' ? 0.42 : 0.30) &&
        (profile.isPair || profile.isSuited)
      ) {
        callProb = 1 - raiseProb;
      }
      targetRaise = bbUnit * (3.0 + spot.limpersCount);
    } else if (heroPos === 'SB') {
      const isoCut = spot.limpersCount === 1 ? 0.16 : 0.13;
      raiseProb = smoothStepDown(profile.linearPct, isoCut, 0.02);
      if (profile.playabilityPct <= 0.44) {
        callProb = Math.max(0, 1 - raiseProb);
      }
      targetRaise = bbUnit * (3.5 + spot.limpersCount);
    } else {
      return null;
    }

    if (effStackBbs <= 12 || targetRaise >= effStackTotal * 0.44) {
      targetRaise = legal.maxTotalBetBb;
    }
    const foldProb = Math.max(0, 1 - raiseProb - callProb);
    return finalizeDecision(
      obs,
      raiseProb * 100,
      callProb * 100,
      foldProb * 100,
      targetRaise,
      ctx.rng,
      policyVersion,
      t0
    );
  }

  // Deep open-shove guard for preflopRaiseCount === 1
  if (obs.preflopRaiseCount === 1 && toCall >= bbUnit * 22 && effStackBbs > 30) {
    return null;
  }

  // 2. Squeeze & Multiway Facing-Open
  if (
    ov.squeezeAndMwDefend &&
    obs.preflopRaiseCount === 1 &&
    spot.coldCallersCount >= 1
  ) {
    const openerScale =
      (spot.openerPosition ? OPENER_SCALE[spot.openerPosition] : undefined) ?? 1.0;
    const heroIpVsOpener =
      spot.openerSeatIndex >= 0
        ? isHeroIpVsSeat(obs, spot.openerSeatIndex)
        : heroPos === 'BTN' || heroPos === 'CO';
    const openBet = spot.openerBetBb > 0 ? spot.openerBetBb : obs.currentBetBb;

    let sqzCut: number;
    let callCut: number;
    let allowBlockerSqz = false;

    if (heroPos === 'BB') {
      sqzCut = clamp(0.075 * openerScale, 0.06, 0.10);
      callCut =
        clamp(0.46 + 0.05 * Math.min(2, spot.coldCallersCount), 0.46, 0.56) * openerScale;
      allowBlockerSqz = spot.openerPosition === 'CO' || spot.openerPosition === 'BTN';
    } else if (heroPos === 'BTN' || heroPos === 'CO') {
      sqzCut = clamp(0.075 * openerScale, 0.06, 0.10);
      callCut = (heroPos === 'BTN' ? 0.24 : 0.18) * openerScale;
      allowBlockerSqz = false;
    } else {
      sqzCut = clamp(0.08 * openerScale, 0.065, 0.105);
      callCut = 0.10;
      allowBlockerSqz = false;
    }

    let raiseProb = smoothStepDown(profile.linearPct, sqzCut, 0.015);
    if (
      allowBlockerSqz &&
      profile.isSuited &&
      profile.highRank === 12 &&
      (profile.lowRank === 3 || profile.lowRank === 2)
    ) {
      raiseProb = Math.max(raiseProb, 0.25);
    }

    let callProb =
      raiseProb < 1
        ? smoothStepDown(profile.playabilityPct, callCut, 0.03) * (1 - raiseProb)
        : 0;

    if (toCall > 0 && obs.effectivePotOdds.reqEq > 0.34 && effStackBbs > 20) {
      const cut = clamp(
        (obs.effectivePotOdds.reqEq - 0.34) * params.preflop.largeOpenCutSlope,
        0,
        params.preflop.largeOpenMaxCut
      );
      callProb *= 1 - cut;
    }

    const baseMult = heroIpVsOpener
      ? params.preflop.btnThreeBetMult
      : params.preflop.oopThreeBetMult;
    const perCallerAdd = heroIpVsOpener ? 1.0 : 1.2;
    let targetRaise = roundBb(openBet * (baseMult + perCallerAdd * spot.coldCallersCount));
    if (effStackBbs <= 18 || targetRaise >= effStackTotal * 0.44) {
      targetRaise = legal.maxTotalBetBb;
    }

    const foldProb = Math.max(0, 1 - raiseProb - callProb);
    return finalizeDecision(
      obs,
      raiseProb * 100,
      callProb * 100,
      foldProb * 100,
      targetRaise,
      ctx.rng,
      policyVersion,
      t0
    );
  }

  // 3. Opener-Aware Heads-Up Defense vs Open
  if (
    ov.openerAwareDefense &&
    obs.preflopRaiseCount === 1 &&
    spot.coldCallersCount === 0
  ) {
    const openerPos = spot.openerPosition;
    const row = FACING_OPEN_MATRIX[heroPos];
    const cell = openerPos && row ? row[openerPos] : undefined;
    if (!cell || !openerPos) return null;

    const [threeBetCut, rawCallCut] = cell;
    const heroIpVsOpener =
      spot.openerSeatIndex >= 0
        ? isHeroIpVsSeat(obs, spot.openerSeatIndex)
        : heroPos === 'BTN' || heroPos === 'CO';

    let raiseProb = smoothStepDown(profile.linearPct, threeBetCut, 0.015);
    const blockerFreq = WHEEL_BLOCKER_3BET_FREQ[openerPos] ?? 0;
    if (blockerFreq > 0 && profile.isWheelAceSuited) {
      raiseProb = Math.max(raiseProb, blockerFreq);
    }

    const totalCallCut =
      effStackBbs <= 28
        ? (threeBetCut + rawCallCut) * 0.94
        : threeBetCut + rawCallCut;
    let callProb =
      raiseProb < 1
        ? smoothStepDown(profile.playabilityPct, totalCallCut, 0.03) * (1 - raiseProb)
        : 0;

    if (
      toCall > 0 &&
      obs.effectivePotOdds.reqEq > params.preflop.largeOpenReqEqThreshold &&
      effStackBbs > 20
    ) {
      const cut = clamp(
        (obs.effectivePotOdds.reqEq - 0.36) * params.preflop.largeOpenCutSlope,
        0,
        params.preflop.largeOpenMaxCut
      );
      callProb *= 1 - cut;
    }

    const mult = heroIpVsOpener
      ? params.preflop.btnThreeBetMult
      : params.preflop.oopThreeBetMult;
    let targetRaise = roundBb(obs.currentBetBb * mult);
    if (effStackBbs <= 18 || targetRaise >= effStackTotal * 0.44) {
      targetRaise = legal.maxTotalBetBb;
    }

    const foldProb = Math.max(0, 1 - raiseProb - callProb);
    return finalizeDecision(
      obs,
      raiseProb * 100,
      callProb * 100,
      foldProb * 100,
      targetRaise,
      ctx.rng,
      policyVersion,
      t0
    );
  }

  // 4. Cold-Facing & Positional 3-Bet Defense
  if (
    (ov.coldVs3BetFix || ov.coldAndPosition3BetDefense) &&
    obs.preflopRaiseCount === 2
  ) {
    if (toCall >= bbUnit * 22 && effStackBbs > 30) {
      return null;
    }

    if (!spot.heroOpened) {
      // Case A: Cold facing 3-bet (active for both coldVs3BetFix and coldAndPosition3BetDefense)
      const ipVsOpener =
        spot.openerSeatIndex >= 0 ? isHeroIpVsSeat(obs, spot.openerSeatIndex) : false;
      const ipVs3Bettor =
        spot.threeBettorSeatIndex >= 0
          ? isHeroIpVsSeat(obs, spot.threeBettorSeatIndex)
          : false;
      const isColdIp =
        heroPos === 'BTN' || heroPos === 'CO' || (ipVsOpener && ipVs3Bettor);

      let raiseProb = smoothStepDown(profile.linearPct, 0.030, 0.005);
      if (profile.isSuited && profile.highRank === 12 && profile.lowRank === 3) {
        raiseProb = Math.max(raiseProb, 0.25);
      }
      const coldCallCut = isColdIp ? 0.055 : 0.042;
      const callProb =
        raiseProb < 1
          ? smoothStepDown(profile.linearPct, coldCallCut, 0.008) * (1 - raiseProb)
          : 0;

      let targetRaise = roundBb(obs.currentBetBb * params.preflop.fourBetMult);
      if (targetRaise >= effStackTotal * params.preflop.fourBetJamStackRatio) {
        targetRaise = legal.maxTotalBetBb;
      }

      const foldProb = Math.max(0, 1 - raiseProb - callProb);
      return finalizeDecision(
        obs,
        raiseProb * 100,
        callProb * 100,
        foldProb * 100,
        targetRaise,
        ctx.rng,
        policyVersion,
        t0
      );
    }

    // Case B: Original opener facing 3-bet (only when coldAndPosition3BetDefense is enabled)
    if (!ov.coldAndPosition3BetDefense) {
      return null;
    }

    const heroIpVs3Bettor =
      spot.threeBettorSeatIndex >= 0
        ? isHeroIpVsSeat(obs, spot.threeBettorSeatIndex)
        : false;
    const defTable = OPENER_3BET_DEF_TABLE[heroPos] ?? {
      fourBet: 0.044,
      ipCall: 0.145,
      oopCall: 0.125,
    };

    let raiseProb = smoothStepDown(profile.linearPct, defTable.fourBet, 0.01);
    let callProb: number;
    if (heroIpVs3Bettor) {
      if (
        profile.isSuited &&
        profile.highRank === 12 &&
        (profile.lowRank === 3 || profile.lowRank === 2)
      ) {
        raiseProb = Math.max(raiseProb, 0.35);
      }
      callProb =
        raiseProb < 1
          ? smoothStepDown(profile.playabilityPct, defTable.ipCall, 0.025) * (1 - raiseProb)
          : 0;
    } else {
      if (profile.isSuited && profile.highRank === 12 && profile.lowRank === 3) {
        raiseProb = Math.max(raiseProb, 0.25);
      }
      const blendedPct = 0.5 * profile.linearPct + 0.5 * profile.playabilityPct;
      callProb =
        raiseProb < 1
          ? smoothStepDown(blendedPct, defTable.oopCall, 0.022) * (1 - raiseProb)
          : 0;
    }

    const reqEq = obs.effectivePotOdds.reqEq;
    const isOversized3Bet =
      (spot.openerBetBb > 0 && obs.currentBetBb > spot.openerBetBb * 4.5) ||
      reqEq > 0.41;
    if (isOversized3Bet && effStackBbs > 20) {
      const cut = clamp((reqEq - 0.37) * 2.2, 0, 0.65);
      callProb *= 1 - cut;
    }

    const fourBetMult = heroIpVs3Bettor
      ? Math.max(2.0, params.preflop.fourBetMult - 0.10)
      : params.preflop.fourBetMult + 0.10;
    let targetRaise = roundBb(obs.currentBetBb * fourBetMult);
    if (targetRaise >= effStackTotal * params.preflop.fourBetJamStackRatio) {
      targetRaise = legal.maxTotalBetBb;
    }

    const foldProb = Math.max(0, 1 - raiseProb - callProb);
    return finalizeDecision(
      obs,
      raiseProb * 100,
      callProb * 100,
      foldProb * 100,
      targetRaise,
      ctx.rng,
      policyVersion,
      t0
    );
  }

  return null;
}
