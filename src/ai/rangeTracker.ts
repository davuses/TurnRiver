import { cardRankIndex, cardSuitIndex, RANK_CHARS, type CardCode } from '../domain/cards';
import { evaluateSevenScoreFast, type WeightedCombo } from '../domain/equity';
import { getActiveBlindUnitBb } from '../poker/tableEngine';
import type { Position, Street } from '../poker/types';
import type { ExpertParams } from './expertParams';
import type { PokerObservation } from './types';

export interface ComboEntry {
  readonly idx: number;
  readonly c0: CardCode;
  readonly c1: CardCode;
  readonly maskLo: number;
  readonly maskHi: number;
  readonly handKey: string;
  readonly preflopStrength: number; // 0..1 (1 = AA, 0 = 32o/72o)
  readonly isPair: boolean;
  readonly isSuited: boolean;
  readonly highRank: number; // 0..12 (0='2', 12='A')
  readonly lowRank: number;
}

export interface TrackedRange {
  readonly seatIndex: number;
  readonly weights: Float32Array; // length 1326
  readonly totalWeight: number;
  readonly activeCombos: number;
}

export interface RangeTrackerOptions {
  readonly postflopBluffScale?: number;
  readonly scalePostflopBluffFloor?: boolean;
  readonly riverBluffScale?: number;
  readonly massCalibratedBluffs?: boolean;
  readonly massCalibratedBluffsMinStreet?: 'flop' | 'turn' | 'river';
  readonly passiveLineBluffScale?: number;
  readonly multiwayAwareTracking?: boolean;
  readonly dynamicTableSize?: boolean;
  readonly exactPotTracking?: boolean;
  readonly openerAwarePreflopTracking?: boolean;
  readonly passiveCheckRetention?: boolean;
  readonly multiwayPostflopTightening?: boolean;
  readonly callSizeRaiseTightening?: boolean;
  readonly sizingAwareBetTracking?: boolean;
  readonly sizingAwareBigBetFloor?: boolean;
  readonly multiStreetCheckAndPreflopCap?: boolean;
}

export function resolveRangeTrackerOptions(
  params: ExpertParams,
  obs: PokerObservation
): RangeTrackerOptions | undefined {
  const hasBluffScale =
    typeof params.postflopBluffScale === 'number' &&
    Number.isFinite(params.postflopBluffScale) &&
    params.postflopBluffScale !== 1;
  const hasScalePostflopBluffFloor = params.scalePostflopBluffFloor === true;
  const hasRiverBluffScale =
    typeof params.riverBluffScale === 'number' &&
    Number.isFinite(params.riverBluffScale) &&
    params.riverBluffScale !== 1;
  const hasMassCalibrated = params.massCalibratedBluffs === true;
  const hasMinStreet =
    hasMassCalibrated &&
    (params.massCalibratedBluffsMinStreet === 'flop' ||
      params.massCalibratedBluffsMinStreet === 'turn' ||
      params.massCalibratedBluffsMinStreet === 'river');
  const hasPassiveLineBluffScale =
    typeof params.passiveLineBluffScale === 'number' &&
    Number.isFinite(params.passiveLineBluffScale) &&
    params.passiveLineBluffScale !== 1;
  const dealtSeatCount = obs.seats.filter((s) => s.hasCards).length || obs.seats.length;
  const hasMultiwayTracking = params.sixMaxRangeTracking === true && dealtSeatCount > 2;
  const hasDynamicTableSize = params.dynamicTableSize === true;
  const hasSizingAwareBet = params.sizingAwareBetTracking === true;
  const ov = params.rangeTrackingOverrides;
  const hasRangeOverrides = Boolean(
    ov &&
      (typeof ov.exactPotTracking === 'boolean' ||
        typeof ov.openerAwarePreflopTracking === 'boolean' ||
        typeof ov.passiveCheckRetention === 'boolean' ||
        typeof ov.multiwayPostflopTightening === 'boolean' ||
        typeof ov.callSizeRaiseTightening === 'boolean' ||
        typeof ov.sizingAwareBetTracking === 'boolean' ||
        typeof ov.sizingAwareBigBetFloor === 'boolean' ||
        typeof ov.multiStreetCheckAndPreflopCap === 'boolean')
  );
  if (
    !hasBluffScale &&
    !hasScalePostflopBluffFloor &&
    !hasRiverBluffScale &&
    !hasMassCalibrated &&
    !hasPassiveLineBluffScale &&
    !hasMultiwayTracking &&
    !hasDynamicTableSize &&
    !hasSizingAwareBet &&
    !hasRangeOverrides
  ) {
    return undefined;
  }
  const opts: {
    postflopBluffScale?: number;
    scalePostflopBluffFloor?: boolean;
    riverBluffScale?: number;
    massCalibratedBluffs?: boolean;
    massCalibratedBluffsMinStreet?: 'flop' | 'turn' | 'river';
    passiveLineBluffScale?: number;
    multiwayAwareTracking?: boolean;
    dynamicTableSize?: boolean;
    exactPotTracking?: boolean;
    openerAwarePreflopTracking?: boolean;
    passiveCheckRetention?: boolean;
    multiwayPostflopTightening?: boolean;
    callSizeRaiseTightening?: boolean;
    sizingAwareBetTracking?: boolean;
    sizingAwareBigBetFloor?: boolean;
    multiStreetCheckAndPreflopCap?: boolean;
  } = {};
  if (hasBluffScale) {
    opts.postflopBluffScale = params.postflopBluffScale;
  }
  if (hasScalePostflopBluffFloor) {
    opts.scalePostflopBluffFloor = true;
  }
  if (hasRiverBluffScale) {
    opts.riverBluffScale = params.riverBluffScale;
  }
  if (hasMassCalibrated) {
    opts.massCalibratedBluffs = true;
  }
  if (hasMinStreet) {
    opts.massCalibratedBluffsMinStreet = params.massCalibratedBluffsMinStreet;
  }
  if (hasPassiveLineBluffScale) {
    opts.passiveLineBluffScale = params.passiveLineBluffScale;
  }
  if (hasMultiwayTracking) {
    opts.multiwayAwareTracking = true;
  }
  if (hasDynamicTableSize) {
    opts.dynamicTableSize = true;
  }
  if (hasSizingAwareBet) {
    opts.sizingAwareBetTracking = true;
  }
  if (ov) {
    if (typeof ov.exactPotTracking === 'boolean') {
      opts.exactPotTracking = ov.exactPotTracking;
    }
    if (typeof ov.openerAwarePreflopTracking === 'boolean') {
      opts.openerAwarePreflopTracking = ov.openerAwarePreflopTracking;
    }
    if (typeof ov.passiveCheckRetention === 'boolean') {
      opts.passiveCheckRetention = ov.passiveCheckRetention;
    }
    if (typeof ov.multiwayPostflopTightening === 'boolean') {
      opts.multiwayPostflopTightening = ov.multiwayPostflopTightening;
    }
    if (typeof ov.callSizeRaiseTightening === 'boolean') {
      opts.callSizeRaiseTightening = ov.callSizeRaiseTightening;
    }
    if (typeof ov.sizingAwareBetTracking === 'boolean') {
      opts.sizingAwareBetTracking = ov.sizingAwareBetTracking;
    }
    if (typeof ov.sizingAwareBigBetFloor === 'boolean') {
      opts.sizingAwareBigBetFloor = ov.sizingAwareBigBetFloor;
    }
    if (typeof ov.multiStreetCheckAndPreflopCap === 'boolean') {
      opts.multiStreetCheckAndPreflopCap = ov.multiStreetCheckAndPreflopCap;
    }
  }
  return opts;
}

const COMBO_COUNT = 1326;

/**
 * Calibrated preflop hand-strength score in [0, 1] for all 169 canonical hands
 * (based on HU/6-max equity + playability ordering).
 */
export function preflopHandStrength(highRank: number, lowRank: number, isSuited: boolean): number {
  if (highRank === lowRank) {
    // Pairs: 22 ~ 0.56 .. AA = 1.00
    return Math.min(1, 0.54 + (highRank / 12) * 0.46);
  }
  const hi = highRank / 12; // 0..1
  const lo = lowRank / 12;
  const gap = highRank - lowRank;
  const suitedBonus = isSuited ? 0.085 : 0;
  const connBonus = gap === 1 ? 0.055 : gap === 2 ? 0.032 : gap === 3 ? 0.012 : 0;
  const wheelAceBonus = highRank === 12 && lowRank <= 3 ? 0.045 : 0;
  const broadwayBonus = highRank >= 8 && lowRank >= 8 ? 0.065 : 0;
  const raw = 0.04 + hi * 0.54 + lo * 0.24 + suitedBonus + connBonus + wheelAceBonus + broadwayBonus;
  return Math.max(0.01, Math.min(0.96, raw));
}

function makeHandKey(rHi: number, rLo: number, suited: boolean): string {
  const cHi = RANK_CHARS[rHi];
  const cLo = RANK_CHARS[rLo];
  if (rHi === rLo) return `${cHi}${cLo}`;
  return `${cHi}${cLo}${suited ? 's' : 'o'}`;
}

export const ALL_COMBOS: readonly ComboEntry[] = (() => {
  const list: ComboEntry[] = new Array(COMBO_COUNT);
  let idx = 0;
  for (let c0 = 0; c0 < 52; c0++) {
    const r0 = cardRankIndex(c0);
    const s0 = cardSuitIndex(c0);
    const lo0 = c0 < 32 ? 1 << c0 : 0;
    const hi0 = c0 >= 32 ? 1 << (c0 - 32) : 0;
    for (let c1 = c0 + 1; c1 < 52; c1++) {
      const r1 = cardRankIndex(c1);
      const s1 = cardSuitIndex(c1);
      const highRank = r0 >= r1 ? r0 : r1;
      const lowRank = r0 >= r1 ? r1 : r0;
      const isSuited = s0 === s1;
      const lo1 = c1 < 32 ? 1 << c1 : 0;
      const hi1 = c1 >= 32 ? 1 << (c1 - 32) : 0;
      list[idx] = {
        idx,
        c0,
        c1,
        maskLo: lo0 | lo1,
        maskHi: hi0 | hi1,
        handKey: makeHandKey(highRank, lowRank, isSuited),
        preflopStrength: preflopHandStrength(highRank, lowRank, isSuited),
        isPair: r0 === r1,
        isSuited,
        highRank,
        lowRank,
      };
      idx++;
    }
  }
  return list;
})();

export function comboIndexFromCodes(a: CardCode, b: CardCode): number {
  const c0 = a < b ? a : b;
  const c1 = a < b ? b : a;
  // sum_{i=0}^{c0-1} (51 - i) + (c1 - c0 - 1)
  return (c0 * (103 - c0)) / 2 + (c1 - c0 - 1);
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

function sigmoid(x: number): number {
  if (x > 12) return 0.99999;
  if (x < -12) return 0.00001;
  return 1 / (1 + Math.exp(-x));
}

function rfiCutoffByPosition(pos: Position, tableSize: number): number {
  if (tableSize === 2) {
    return pos === 'BTN' ? 0.24 : 0.32;
  }
  switch (pos) {
    case 'UTG':
      return 0.65;
    case 'HJ':
      return 0.58;
    case 'CO':
      return 0.49;
    case 'BTN':
      return 0.34;
    case 'SB':
      return 0.37;
    case 'BB':
      return 0.42;
  }
}

/**
 * Fast zero-allocation postflop combo strength heuristic in [0, 1] for flop/turn
 * range filtering, or exact showdown quantile on river.
 */
export function evaluateComboBoardStrength(
  c0: CardCode,
  c1: CardCode,
  boardCodes: readonly CardCode[]
): { strength: number; hasDraw: boolean; isMonster: boolean } {
  const bLen = boardCodes.length;
  if (bLen === 5) {
    const score = evaluateSevenScoreFast(
      c0,
      c1,
      boardCodes[0],
      boardCodes[1],
      boardCodes[2],
      boardCodes[3],
      boardCodes[4]
    );
    const cat = score >> 20;
    // Map HandCategory (0..8) + top kicker cleanly to [0, 1]
    const sub = ((score >> 16) & 0xf) / 14;
    const baseByCat = [0.08, 0.36, 0.68, 0.78, 0.85, 0.91, 0.96, 0.99, 1.0];
    const nextByCat = [0.28, 0.62, 0.77, 0.84, 0.90, 0.95, 0.99, 1.0, 1.0];
    const s = baseByCat[cat] + (nextByCat[cat] - baseByCat[cat]) * sub;
    return { strength: s, hasDraw: false, isMonster: cat >= 2 };
  }

  // Flop (3) or Turn (4) fast bitmask evaluation
  const r0 = cardRankIndex(c0);
  const r1 = cardRankIndex(c1);
  const s0 = cardSuitIndex(c0);
  const s1 = cardSuitIndex(c1);

  let boardMask = 0;
  let boardMaxRank = -1;
  let boardSecondRank = -1;
  const suitCounts = [0, 0, 0, 0];
  let boardPairRank = -1;
  let boardTrips = false;

  const rankCounts = new Uint8Array(13);
  for (let i = 0; i < bLen; i++) {
    const br = cardRankIndex(boardCodes[i]);
    const bs = cardSuitIndex(boardCodes[i]);
    boardMask |= 1 << br;
    suitCounts[bs]++;
    rankCounts[br]++;
    if (rankCounts[br] === 2) boardPairRank = br;
    if (rankCounts[br] >= 3) boardTrips = true;
    if (br > boardMaxRank) {
      boardSecondRank = boardMaxRank;
      boardMaxRank = br;
    } else if (br > boardSecondRank && br < boardMaxRank) {
      boardSecondRank = br;
    }
  }

  suitCounts[s0]++;
  suitCounts[s1]++;
  const maxSuit = Math.max(suitCounts[0], suitCounts[1], suitCounts[2], suitCounts[3]);
  const hasFlush = maxSuit >= 5;
  const hasFlushDraw = maxSuit === 4 && (suitCounts[s0] === 4 || suitCounts[s1] === 4);

  const allRankMask = boardMask | (1 << r0) | (1 << r1);
  let hasStraight = false;
  let hasOesd = false;
  let hasGutshot = false;
  for (let hi = 12; hi >= 4; hi--) {
    const win = 0x1f << (hi - 4);
    const hits = popcountSmall(allRankMask & win);
    if (hits === 5) {
      hasStraight = true;
      break;
    }
    if (hits === 4) {
      // Check if 4 consecutive bits => OESD, else gutshot
      const sub = (allRankMask & win) >> (hi - 4);
      if (sub === 0x0f || sub === 0x1e) hasOesd = true;
      else hasGutshot = true;
    }
  }
  // Wheel check A2345 (0x100f)
  if (!hasStraight) {
    const wheelHits = popcountSmall(allRankMask & 0x100f);
    if (wheelHits === 5) hasStraight = true;
    else if (wheelHits === 4) hasGutshot = true;
  }

  const hits0 = rankCounts[r0];
  const hits1 = rankCounts[r1];
  const isPocket = r0 === r1;

  let strength = 0.14;
  let isMonster = false;

  if (hasFlush) {
    strength = 0.92;
    isMonster = true;
  } else if (hasStraight) {
    strength = 0.87;
    isMonster = true;
  } else if ((isPocket && hits0 >= 1) || hits0 >= 2 || hits1 >= 2) {
    // Set / Trips / Quads / Boat
    strength = boardPairRank >= 0 && (isPocket || hits0 >= 2 || hits1 >= 2) ? 0.93 : 0.83;
    isMonster = true;
  } else if (!isPocket && hits0 >= 1 && hits1 >= 1) {
    // Two pair (both hole cards paired board)
    strength = 0.76;
    isMonster = true;
  } else if (isPocket) {
    if (r0 > boardMaxRank) {
      strength = 0.66 + (r0 / 12) * 0.10; // Overpair
      isMonster = r0 >= 11;
    } else if (r0 > boardSecondRank) {
      strength = 0.48 + (r0 / 12) * 0.06;
    } else {
      strength = 0.34 + (r0 / 12) * 0.05;
    }
  } else if (hits0 >= 1 || hits1 >= 1) {
    const pairedRank = hits0 >= 1 ? r0 : r1;
    const kicker = hits0 >= 1 ? r1 : r0;
    if (pairedRank === boardMaxRank) {
      strength = 0.56 + (kicker / 12) * 0.14; // Top pair
    } else if (pairedRank === boardSecondRank) {
      strength = 0.42 + (kicker / 12) * 0.09; // Middle pair
    } else {
      strength = 0.32 + (kicker / 12) * 0.06; // Bottom pair
    }
  } else {
    // High card (overcards bonus)
    const overcards = (r0 > boardMaxRank ? 1 : 0) + (r1 > boardMaxRank ? 1 : 0);
    strength = 0.12 + overcards * 0.07 + (Math.max(r0, r1) / 12) * 0.06;
    if (boardTrips) strength = Math.max(strength, 0.25);
  }

  const hasDraw = !hasFlush && !hasStraight && (hasFlushDraw || hasOesd);
  if (hasFlushDraw && hasOesd) {
    strength = Math.max(strength, 0.62);
  } else if (hasFlushDraw) {
    strength = Math.max(strength, Math.min(0.75, strength + 0.18));
  } else if (hasOesd) {
    strength = Math.max(strength, Math.min(0.70, strength + 0.14));
  } else if (hasGutshot) {
    strength = Math.min(0.70, strength + 0.06);
  }

  return { strength: Math.min(0.99, strength), hasDraw, isMonster };
}

function popcountSmall(v: number): number {
  let c = 0;
  let x = v;
  while (x !== 0) {
    x &= x - 1;
    c++;
  }
  return c;
}

function applySmoothingFloor(weights: Float32Array, blockedLo: number, blockedHi: number): {
  totalWeight: number;
  activeCombos: number;
} {
  let maxW = 0;
  for (let i = 0; i < COMBO_COUNT; i++) {
    const w = weights[i];
    if (w > maxW) maxW = w;
  }

  // If weights collapsed, gracefully restore uniform unblocked prior
  if (maxW < 1e-9) {
    let active = 0;
    for (let i = 0; i < COMBO_COUNT; i++) {
      const c = ALL_COMBOS[i];
      if ((c.maskLo & blockedLo) !== 0 || (c.maskHi & blockedHi) !== 0) {
        weights[i] = 0;
      } else {
        weights[i] = 1;
        active++;
      }
    }
    return { totalWeight: active, activeCombos: active };
  }

  const floor = maxW * 0.004;
  let total = 0;
  let active = 0;
  for (let i = 0; i < COMBO_COUNT; i++) {
    const c = ALL_COMBOS[i];
    if ((c.maskLo & blockedLo) !== 0 || (c.maskHi & blockedHi) !== 0) {
      weights[i] = 0;
      continue;
    }
    const w = weights[i] < floor ? floor : weights[i];
    weights[i] = w;
    total += w;
    if (w > 0) active++;
  }
  return { totalWeight: total, activeCombos: active };
}

/**
 * Tracks a single seat's public 1,326-combo range from `obs.actionLog`.
 * When `excludeHeroCards` is true (tracking an opponent), removes Hero's hole cards too.
 * When `excludeHeroCards` is false (tracking Hero's own public perceived range for DCFR),
 * removes only board cards so Hero's own hole cards remain in the perceived range.
 */
export function trackSeatPublicRange(
  obs: PokerObservation,
  targetSeatIndex: number,
  excludeHeroCards = true,
  stopBeforeStreet?: Street,
  options?: RangeTrackerOptions
): TrackedRange {
  const blocked = cardsToMask(
    excludeHeroCards ? [...obs.heroCardCodes, ...obs.boardCodes] : [...obs.boardCodes]
  );

  const boardByStreet: Record<Street, readonly CardCode[]> = {
    preflop: [],
    flop: obs.boardCodes.slice(0, Math.min(3, obs.boardCodes.length)),
    turn: obs.boardCodes.slice(0, Math.min(4, obs.boardCodes.length)),
    river: obs.boardCodes.slice(0, Math.min(5, obs.boardCodes.length)),
  };

  const strengthCache = new Map<Street, Float32Array>();
  const drawCache = new Map<Street, Uint8Array>();

  const ensureStreetCache = (street: Street) => {
    if (street === 'preflop' || strengthCache.has(street)) return;
    const b = boardByStreet[street];
    if (b.length < 3) return;
    const strengths = new Float32Array(COMBO_COUNT);
    const draws = new Uint8Array(COMBO_COUNT);

    if (b.length === 5) {
      // Exact relative showdown-rank percentile across all unblocked combos on this 5-card river!
      // Eliminates paired/flush/straight board inflation (e.g., board-playing trash gets 0.0, not 0.95).
      const scored: { idx: number; score: number }[] = [];
      const [b0, b1, b2, b3, b4] = b;
      for (let i = 0; i < COMBO_COUNT; i++) {
        const c = ALL_COMBOS[i];
        if ((c.maskLo & blocked.lo) !== 0 || (c.maskHi & blocked.hi) !== 0) continue;
        scored.push({
          idx: i,
          score: evaluateSevenScoreFast(c.c0, c.c1, b0, b1, b2, b3, b4),
        });
      }
      scored.sort((a, bItem) => a.score - bItem.score);
      const total = scored.length;
      if (total > 1) {
        // Assign exact lower-tie percentile so board-playing hands tied for last score 0.0!
        let runStart = 0;
        for (let k = 0; k < total; k++) {
          if (k > 0 && scored[k].score !== scored[k - 1].score) {
            runStart = k;
          }
          strengths[scored[k].idx] = runStart / (total - 1);
        }
      }
    } else {
      // Flop/Turn: use calibrated raw hand/draw strength scale (matches estimateFoldAndContinuingRange)
      for (let i = 0; i < COMBO_COUNT; i++) {
        const c = ALL_COMBOS[i];
        if ((c.maskLo & blocked.lo) !== 0 || (c.maskHi & blocked.hi) !== 0) continue;
        const ev = evaluateComboBoardStrength(c.c0, c.c1, b);
        strengths[i] = ev.strength;
        draws[i] = ev.hasDraw ? 1 : 0;
      }
    }
    strengthCache.set(street, strengths);
    drawCache.set(street, draws);
  };

  const seat = obs.seats[targetSeatIndex];
  const weights = new Float32Array(COMBO_COUNT);
  for (let i = 0; i < COMBO_COUNT; i++) {
    const c = ALL_COMBOS[i];
    weights[i] = (c.maskLo & blocked.lo) !== 0 || (c.maskHi & blocked.hi) !== 0 ? 0 : 1;
  }

  if (!seat) {
    const { totalWeight, activeCombos } = applySmoothingFloor(weights, blocked.lo, blocked.hi);
    return { seatIndex: targetSeatIndex, weights, totalWeight, activeCombos };
  }

  const multiwayAware = Boolean(options?.multiwayAwareTracking);
  const useExactPot = options?.exactPotTracking ?? multiwayAware;
  const useOpenerAwarePreflop = options?.openerAwarePreflopTracking ?? multiwayAware;
  const usePassiveCheckKeep = options?.passiveCheckRetention ?? multiwayAware;
  const useMultiwayTighten = options?.multiwayPostflopTightening ?? multiwayAware;
  const useCallSizeRaiseTighten = options?.callSizeRaiseTightening ?? multiwayAware;
  const useDynamicTableSize = Boolean(options?.dynamicTableSize);
  const dealtSeatCount = obs.seats.filter((s) => s.hasCards).length || obs.seats.length;
  const effectiveTableSize = useDynamicTableSize ? dealtSeatCount : obs.config.tableSize;
  const isSixMax = effectiveTableSize > 2;
  const useSizingAwareBet = isSixMax && Boolean(options?.sizingAwareBetTracking);
  const useSizingAwareBigBetFloor =
    useSizingAwareBet && Boolean(options?.sizingAwareBigBetFloor);
  const useMultiStreetCap = isSixMax && Boolean(options?.multiStreetCheckAndPreflopCap);
  let targetChecksPostflop = 0;
  let preflopRaisesSeen = 0;
  let loggedPostBb = 0;
  let lastPreflopOpenCutoff = rfiCutoffByPosition('CO', effectiveTableSize);
  let runningPotBb = 0;
  let currentStreet: Street = 'preflop';
  const streetBetBySeat = new Map<string, number>();
  const foldedSeats = new Set<string>();
  const streetAggSeen: Record<Street, number> = {
    preflop: 0,
    flop: 0,
    turn: 0,
    river: 0,
  };
  const targetAggByStreet: Record<Street, number> = {
    preflop: 0,
    flop: 0,
    turn: 0,
    river: 0,
  };
  for (let eIdx = 0; eIdx < obs.actionLog.length; eIdx++) {
    const entry = obs.actionLog[eIdx];
    if (stopBeforeStreet && entry.street === stopBeforeStreet) {
      break;
    }
    if (entry.street !== currentStreet) {
      currentStreet = entry.street;
      streetBetBySeat.clear();
    }
    const kind = entry.actionSpec?.kind;
    const amt = entry.actionSpec?.amountBb ?? 0;
    const seatKey = `${entry.seatName}:${entry.position}`;
    if (
      !kind ||
      kind === 'post_ante' ||
      kind === 'post_sb' ||
      kind === 'post_bb' ||
      kind === 'post_straddle' ||
      kind === 'blind'
    ) {
      runningPotBb += amt;
      if (kind === 'post_bb' && amt > loggedPostBb) {
        loggedPostBb = amt;
      }
      if (useExactPot && kind && kind !== 'post_ante' && kind !== 'blind') {
        streetBetBySeat.set(seatKey, (streetBetBySeat.get(seatKey) ?? 0) + amt);
      }
      continue;
    }
    const isRaiseLike =
      kind === 'raise' ||
      kind === 'three_bet' ||
      kind === 'four_bet' ||
      kind === 'n_bet' ||
      kind === 'all_in';
    const potBeforeAction = Math.max(1.5, runningPotBb);
    let effectiveIncremental = amt;
    if (kind === 'fold') {
      foldedSeats.add(seatKey);
      if (useExactPot) {
        effectiveIncremental = 0;
      }
    } else if (useExactPot) {
      if (isRaiseLike) {
        const prevCommit = streetBetBySeat.get(seatKey) ?? 0;
        effectiveIncremental = Math.max(0, amt - prevCommit);
        streetBetBySeat.set(seatKey, Math.max(prevCommit, amt));
      } else if (kind === 'bet' || kind === 'call' || kind === 'call_allin') {
        streetBetBySeat.set(seatKey, (streetBetBySeat.get(seatKey) ?? 0) + amt);
      } else {
        effectiveIncremental = 0;
      }
    }
    const activeInPot =
      usePassiveCheckKeep || useMultiwayTighten
        ? Math.max(2, dealtSeatCount - foldedSeats.size)
        : 2;
    runningPotBb += effectiveIncremental;
    const betToPot =
      effectiveIncremental > 0 ? effectiveIncremental / potBeforeAction : 0.5;

    if (entry.street === 'preflop' && isRaiseLike) {
      if (preflopRaisesSeen === 0) {
        lastPreflopOpenCutoff = rfiCutoffByPosition(entry.position, effectiveTableSize);
      }
      preflopRaisesSeen++;
    }
    if (entry.street !== 'preflop' && (kind === 'bet' || isRaiseLike)) {
      streetAggSeen[entry.street]++;
    }
    if (entry.seatName !== seat.name || entry.position !== seat.position) {
      continue;
    }

    if (entry.street === 'preflop') {
      if (isRaiseLike) {
        targetAggByStreet.preflop++;
      }
      const cutoff = rfiCutoffByPosition(seat.position, effectiveTableSize);
      if (kind === 'raise') {
        for (let i = 0; i < COMBO_COUNT; i++) {
          if (weights[i] === 0) continue;
          const s = ALL_COMBOS[i].preflopStrength;
          weights[i] *= 0.04 + 0.96 * sigmoid((s - cutoff) * 14);
        }
      } else if (kind === 'three_bet') {
        const valCut = effectiveTableSize === 2 ? 0.66 : 0.76;
        for (let i = 0; i < COMBO_COUNT; i++) {
          if (weights[i] === 0) continue;
          const c = ALL_COMBOS[i];
          const valLike = sigmoid((c.preflopStrength - valCut) * 16);
          const blockerBluff =
            c.isSuited && (c.highRank === 12 || c.highRank === 11) && c.preflopStrength > 0.42
              ? 0.30
              : 0;
          weights[i] *= 0.03 + 0.97 * Math.max(valLike, blockerBluff);
        }
      } else if (kind === 'four_bet' || kind === 'n_bet' || kind === 'all_in') {
        const effStack = Math.min(
          seat.stackBb + seat.totalInvestedBb,
          obs.seats[obs.actingSeatIndex].stackBb +
            obs.seats[obs.actingSeatIndex].totalInvestedBb
        );
        const jamCut = useDynamicTableSize
          ? (() => {
              const bbUnit = Math.max(
                1,
                getActiveBlindUnitBb({ config: obs.config, handNumber: obs.handNumber }),
                loggedPostBb
              );
              const effStackInBbs = effStack / bbUnit;
              return effStackInBbs <= 12
                ? 0.42
                : effStackInBbs <= 20
                  ? 0.56
                  : effStackInBbs <= 40
                    ? 0.72
                    : 0.84;
            })()
          : effStack <= 20
            ? 0.56
            : effStack <= 40
              ? 0.72
              : 0.84;
        for (let i = 0; i < COMBO_COUNT; i++) {
          if (weights[i] === 0) continue;
          const c = ALL_COMBOS[i];
          const valLike = sigmoid((c.preflopStrength - jamCut) * 18);
          const a5Bluff = c.isSuited && c.highRank === 12 && c.lowRank <= 3 ? 0.18 : 0;
          weights[i] *= 0.02 + 0.98 * Math.max(valLike, a5Bluff);
        }
      } else if (kind === 'call' || kind === 'call_allin') {
        const defendFloor =
          preflopRaisesSeen === 0 && useMultiStreetCap
            ? seat.position === 'SB'
              ? 0.24
              : 0.30
            : preflopRaisesSeen <= 1
              ? seat.position === 'BB'
                ? effectiveTableSize === 2
                  ? 0.22
                  : useOpenerAwarePreflop
                    ? Math.max(0.32, Math.min(0.44, 0.24 + lastPreflopOpenCutoff * 0.28))
                    : 0.34
                : useOpenerAwarePreflop && effectiveTableSize > 2
                  ? Math.max(0.46, Math.min(0.60, lastPreflopOpenCutoff - 0.08))
                  : 0.46
              : 0.62;
        const capCeiling = preflopRaisesSeen <= 1 ? 0.88 : 0.93;
        for (let i = 0; i < COMBO_COUNT; i++) {
          if (weights[i] === 0) continue;
          const s = ALL_COMBOS[i].preflopStrength;
          const aboveFloor = sigmoid((s - defendFloor) * 12);
          let belowCap: number;
          if (useMultiStreetCap && preflopRaisesSeen === 0) {
            belowCap = s > 0.74 ? 0.18 : s > 0.66 ? 0.55 : 1.0;
          } else if (useMultiStreetCap && preflopRaisesSeen === 1) {
            belowCap = s > 0.90 ? 0.15 : s > 0.85 ? 0.40 : 1.0;
          } else {
            belowCap = s > capCeiling ? 0.45 : 1.0;
          }
          weights[i] *= 0.05 + 0.95 * aboveFloor * belowCap;
        }
      }
    } else {
      ensureStreetCache(entry.street);
      const strengths = strengthCache.get(entry.street);
      const draws = drawCache.get(entry.street);
      if (!strengths || !draws) continue;

      const isRiver = entry.street === 'river';
      if (kind === 'check') {
        if (useMultiStreetCap && targetChecksPostflop >= 1) {
          const strongCheckKeep = isRiver ? 0.28 : 0.22;
          for (let i = 0; i < COMBO_COUNT; i++) {
            if (weights[i] === 0) continue;
            const s = strengths[i];
            const like =
              s > 0.78 ? strongCheckKeep : s > 0.58 ? 0.75 : s > 0.42 ? 0.88 : 0.95;
            weights[i] *= like;
          }
        } else {
          const strongCheckKeep =
            usePassiveCheckKeep &&
            !isRiver &&
            (activeInPot >= 3 || targetAggByStreet.preflop === 0)
              ? 0.68
              : 0.38;
          for (let i = 0; i < COMBO_COUNT; i++) {
            if (weights[i] === 0) continue;
            const s = strengths[i];
            const like = s > 0.78 ? strongCheckKeep : s > 0.42 ? 0.88 : 0.95;
            weights[i] *= like;
          }
        }
        targetChecksPostflop++;
      } else if (kind === 'bet' || isRaiseLike) {
        // Calibrated per-combo likelihoods accounting for the ~4.5x combo-count asymmetry
        // between air (~700 combos) and strong value (~150 combos):
        //   - 1st bet: ~25-30% aggregate bluffs / ~70-75% value+draws
        //   - 2nd raise: ~12-16% aggregate bluffs / ~84-88% value+draws
        //   - 3rd+ re-raise / jam: ~5% aggregate bluffs / ~95% top value
        const aggLevel = streetAggSeen[entry.street];
        const isHugeOverbet = betToPot >= 1.5 || kind === 'all_in';
        const overbetTighten = isHugeOverbet
          ? Math.min(0.20, Math.max(0.06, (betToPot - 1.2) * 0.05))
          : 0;
        const mwValTighten =
          useMultiwayTighten && activeInPot >= 3
            ? Math.min(0.10, (activeInPot - 2) * 0.05)
            : 0;
        const mwBluffMult =
          useMultiwayTighten && activeInPot >= 3
            ? Math.pow(0.65, activeInPot - 2)
            : 1;
        const baseValCut = Math.min(
          0.95,
          (aggLevel >= 3
            ? isRiver
              ? 0.93
              : 0.78
            : aggLevel === 2
              ? isRiver
                ? 0.86
                : 0.64
              : isRiver
                ? 0.74
                : 0.48) +
            overbetTighten +
            mwValTighten
        );
        let sizeValShift = 0;
        let sizeBluffMult = 1;
        let smallBetMonsterCap = 1;
        if (useSizingAwareBet) {
          if (!isRiver && aggLevel === 1) {
            if (betToPot <= 0.45) {
              sizeValShift = -Math.min(0.14, Math.max(0, (0.48 - betToPot) * 0.35));
              sizeBluffMult =
                activeInPot >= 3
                  ? 1 + Math.min(0.25, Math.max(0, (0.45 - betToPot) * 0.8))
                  : 1 + Math.min(0.45, Math.max(0, (0.45 - betToPot) * 1.4));
              if (betToPot <= 0.42) {
                smallBetMonsterCap = 0.45;
              }
            } else if (betToPot >= 0.75) {
              sizeValShift =
                Math.min(0.16, (betToPot - 0.65) * 0.22) + (activeInPot >= 3 ? 0.10 : 0);
              sizeBluffMult =
                Math.max(0.35, 1 - (betToPot - 0.65) * 0.55) * (activeInPot >= 3 ? 0.35 : 1.0);
            }
          } else if (!isRiver && aggLevel >= 2 && activeInPot >= 3) {
            sizeValShift = Math.max(0, 0.74 - baseValCut);
            sizeBluffMult = 0.30;
          } else if (isRiver && aggLevel === 1 && betToPot >= 0.75) {
            sizeValShift = Math.min(0.10, (betToPot - 0.65) * 0.12);
          }
        }
        const valCut = Math.max(0.30, Math.min(0.95, baseValCut + sizeValShift));
        const rawBluffScale = options?.postflopBluffScale;
        const bluffScale =
          typeof rawBluffScale === 'number' && Number.isFinite(rawBluffScale)
            ? Math.max(0.25, Math.min(1.5, rawBluffScale))
            : 1;
        const rawRiverBluffScale = options?.riverBluffScale;
        const riverBluffScale =
          typeof rawRiverBluffScale === 'number' && Number.isFinite(rawRiverBluffScale)
            ? Math.max(0.15, Math.min(1.5, rawRiverBluffScale))
            : 1;
        const priorAggCount =
          entry.street === 'turn'
            ? targetAggByStreet.preflop + targetAggByStreet.flop
            : entry.street === 'river'
              ? targetAggByStreet.preflop + targetAggByStreet.flop + targetAggByStreet.turn
              : -1;
        const rawPassiveScale = options?.passiveLineBluffScale;
        const passiveMult =
          (entry.street === 'turn' || entry.street === 'river') &&
          priorAggCount === 0 &&
          typeof rawPassiveScale === 'number' &&
          Number.isFinite(rawPassiveScale)
            ? Math.max(0.2, Math.min(1.0, rawPassiveScale))
            : 1;
        const effBluffScale =
          !isRiver && (passiveMult !== 1 || mwBluffMult !== 1 || sizeBluffMult !== 1)
            ? Math.max(0.06, Math.min(1.8, bluffScale * passiveMult * mwBluffMult * sizeBluffMult))
            : bluffScale;
        const effRiverBluffScale =
          isRiver && (passiveMult !== 1 || mwBluffMult !== 1 || sizeBluffMult !== 1)
            ? Math.max(
                0.06,
                Math.min(1.8, riverBluffScale * passiveMult * mwBluffMult * sizeBluffMult)
              )
            : riverBluffScale;
        const rawBluffFloor =
          aggLevel >= 3
            ? 0.02
            : aggLevel === 2
              ? isRiver
                ? 0.05
                : 0.09
              : isHugeOverbet
                ? 0.07
                : isRiver
                  ? 0.14
                  : 0.18;
        const drawWeight = aggLevel >= 3 ? 0.50 : aggLevel === 2 ? 0.75 : 0.85;
        const baseFloor =
          aggLevel >= 3 || (isHugeOverbet && aggLevel >= 2)
            ? 0.008
            : aggLevel === 2
              ? 0.025
              : 0.055;
        const scalePostflopBluffFloor = Boolean(options?.scalePostflopBluffFloor);
        const scaleBigMwBetFloor =
          useSizingAwareBigBetFloor &&
          !isRiver &&
          activeInPot >= 3 &&
          ((aggLevel === 1 && betToPot >= 0.75) || aggLevel >= 2);
        const effectiveBaseFloor =
          !isRiver && scalePostflopBluffFloor && effBluffScale < 1
            ? baseFloor * effBluffScale
            : scaleBigMwBetFloor && effBluffScale < 1
              ? baseFloor * Math.max(0.18, effBluffScale)
              : baseFloor;
        const airCut = isRiver ? 0.45 : 0.26;
        const steepness = aggLevel >= 2 || isHugeOverbet ? 15 : 11;
        let bluffFloor = rawBluffFloor * (!isRiver ? effBluffScale : effRiverBluffScale);
        const minMassStreet = options?.massCalibratedBluffsMinStreet ?? 'flop';
        const allowMassCalibrated =
          Boolean(options?.massCalibratedBluffs) &&
          (minMassStreet === 'flop' ||
            (minMassStreet === 'turn' && (entry.street === 'turn' || entry.street === 'river')) ||
            (minMassStreet === 'river' && entry.street === 'river'));
        if (allowMassCalibrated) {
          let valMass = 0;
          let airMass = 0;
          for (let i = 0; i < COMBO_COUNT; i++) {
            const w = weights[i];
            if (w <= 0) continue;
            const s = strengths[i];
            const valLike = sigmoid((s - valCut) * steepness);
            const drawLike = !isRiver && draws[i] === 1 ? drawWeight : 0;
            valMass += w * Math.max(valLike, drawLike);
            if (s < airCut && (isRiver || draws[i] === 0)) {
              airMass += w;
            }
          }
          const baseTarget =
            aggLevel >= 3
              ? 0.06
              : aggLevel === 2
                ? isRiver
                  ? 0.12
                  : 0.16
                : isRiver
                  ? isHugeOverbet
                    ? 0.20
                    : 0.25
                  : isHugeOverbet
                    ? 0.22
                    : 0.28;
          const activeScale = isRiver ? effRiverBluffScale : effBluffScale;
          const target =
            activeScale !== 1
              ? Math.max(0.02, Math.min(0.45, baseTarget * activeScale))
              : baseTarget;
          if (airMass > 1e-9 && valMass > 1e-9) {
            const neededAir = valMass * (target / (1 - target));
            const floorMin =
              rawBluffFloor *
              0.5 *
              (isRiver ? effRiverBluffScale : scalePostflopBluffFloor ? effBluffScale : 1);
            const maxFloor = isRiver
              ? Math.min(0.85, 0.85 * Math.max(0.35, effRiverBluffScale))
              : 0.85;
            bluffFloor = Math.max(floorMin, Math.min(maxFloor, neededAir / airMass));
          }
        }
        for (let i = 0; i < COMBO_COUNT; i++) {
          if (weights[i] === 0) continue;
          const s = strengths[i];
          const valLike = sigmoid((s - valCut) * steepness);
          const drawLike = !isRiver && draws[i] === 1 ? drawWeight : 0;
          const bluffLike = s < airCut ? bluffFloor : 0;
          const monsterCap = smallBetMonsterCap < 1 && s > 0.78 ? smallBetMonsterCap : 1.0;
          weights[i] *=
            (effectiveBaseFloor +
              (1 - effectiveBaseFloor) * Math.max(valLike, drawLike, bluffLike)) *
            monsterCap;
        }
        targetAggByStreet[entry.street]++;
      } else if (kind === 'call' || kind === 'call_allin') {
        let callCut = isRiver ? 0.56 : 0.32;
        if (useMultiwayTighten || useCallSizeRaiseTighten) {
          const mwTighten =
            useMultiwayTighten && activeInPot >= 3
              ? Math.min(0.14, (activeInPot - 2) * 0.07)
              : 0;
          const sizeTighten = useCallSizeRaiseTighten
            ? isRiver
              ? Math.min(0.16, Math.max(0, betToPot - 0.5) * 0.14)
              : Math.min(0.20, Math.max(0, betToPot - 0.45) * 0.18)
            : 0;
          const raiseTighten =
            useCallSizeRaiseTighten && !isRiver && streetAggSeen[entry.street] >= 2
              ? 0.10
              : 0;
          callCut = Math.min(
            isRiver ? 0.78 : 0.62,
            callCut + mwTighten + sizeTighten + raiseTighten
          );
        }
        const drawStayMult =
          useCallSizeRaiseTighten &&
          !isRiver &&
          (streetAggSeen[entry.street] >= 2 || betToPot >= 0.9)
            ? 0.80
            : 0.85;
        for (let i = 0; i < COMBO_COUNT; i++) {
          if (weights[i] === 0) continue;
          const s = strengths[i];
          const above = sigmoid((s - callCut) * 10);
          const drawStay = !isRiver && draws[i] === 1 ? drawStayMult : 0;
          const cap = s > 0.84 ? 0.55 : 1.0;
          weights[i] *= 0.05 + 0.95 * Math.max(above * cap, drawStay);
        }
      }
    }
  }

  const { totalWeight, activeCombos } = applySmoothingFloor(weights, blocked.lo, blocked.hi);
  return { seatIndex: targetSeatIndex, weights, totalWeight, activeCombos };
}

/**
 * Estimates a weighted 1,326-combo range for every active (non-folded) opponent
 * using ONLY public information from PokerObservation (position, stack depth,
 * board cards, hero blockers, and chronological actionLog).
 */
export function trackOpponentRanges(
  obs: PokerObservation,
  options?: RangeTrackerOptions
): Map<number, TrackedRange> {
  const result = new Map<number, TrackedRange>();
  const activeOpponents = obs.seats.filter(
    (s) => s.seatIndex !== obs.actingSeatIndex && !s.folded && s.hasCards
  );
  for (const opp of activeOpponents) {
    result.set(opp.seatIndex, trackSeatPublicRange(obs, opp.seatIndex, true, undefined, options));
  }
  return result;
}

/**
 * Deterministic CDF-stratified range compression for DCFR subgame solving.
 * Unlike top-K weight truncation (which deletes bluffs and medium hands!),
 * sorts all active combos by board strength and picks `maxCombos` evenly
 * spaced quantile representatives across the full probability mass CDF,
 * preserving the exact value/bluff/draw distribution of the full range.
 */
export function rangeToStratifiedCombos(
  range: TrackedRange,
  boardCodes: readonly CardCode[],
  maxCombos = 40
): WeightedCombo[] {
  const items: { idx: number; w: number; s: number }[] = [];
  let totalW = 0;
  const isRiver = boardCodes.length === 5;
  for (let i = 0; i < COMBO_COUNT; i++) {
    const w = range.weights[i];
    if (w <= 0) continue;
    const c = ALL_COMBOS[i];
    const s = isRiver
      ? evaluateSevenScoreFast(
          c.c0,
          c.c1,
          boardCodes[0],
          boardCodes[1],
          boardCodes[2],
          boardCodes[3],
          boardCodes[4]
        )
      : boardCodes.length >= 3
        ? evaluateComboBoardStrength(c.c0, c.c1, boardCodes).strength
        : c.preflopStrength;
    items.push({ idx: i, w, s });
    totalW += w;
  }

  if (items.length === 0 || totalW <= 0) return [];
  if (items.length <= maxCombos) {
    return items.map((it) => ({
      cards: [ALL_COMBOS[it.idx].c0, ALL_COMBOS[it.idx].c1] as const,
      weight: it.w,
    }));
  }

  items.sort((a, b) => a.s - b.s);

  const sliceW = totalW / maxCombos;
  const out: WeightedCombo[] = [];
  const usedIdx = new Set<number>();
  let cum = 0;
  let ptr = 0;

  for (let k = 0; k < maxCombos; k++) {
    const target = (k + 0.5) * sliceW;
    while (ptr < items.length - 1 && cum + items[ptr].w < target) {
      cum += items[ptr].w;
      ptr++;
    }
    // Avoid picking exact duplicate combo if one huge-weight combo spans two quantiles
    let pick = ptr;
    while (pick < items.length - 1 && usedIdx.has(items[pick].idx)) pick++;
    while (pick > 0 && usedIdx.has(items[pick].idx)) pick--;
    const chosen = items[pick];
    if (!usedIdx.has(chosen.idx)) {
      usedIdx.add(chosen.idx);
      out.push({
        cards: [ALL_COMBOS[chosen.idx].c0, ALL_COMBOS[chosen.idx].c1] as const,
        weight: sliceW,
      });
    } else if (out.length > 0) {
      // Accumulate weight onto last picked combo
      const last = out[out.length - 1];
      out[out.length - 1] = { cards: last.cards, weight: last.weight + sliceW };
    }
  }

  return out;
}

/**
 * Extracts up to `maxCombos` highest-weight combos from a TrackedRange
 * (guaranteed non-empty if any unblocked combo exists) for fast equity / solver runs.
 */
export function rangeToWeightedCombos(
  range: TrackedRange,
  maxCombos = 160
): WeightedCombo[] {
  const candidates: { idx: number; w: number }[] = [];
  for (let i = 0; i < COMBO_COUNT; i++) {
    const w = range.weights[i];
    if (w > 0) candidates.push({ idx: i, w });
  }
  if (candidates.length > maxCombos) {
    candidates.sort((a, b) => b.w - a.w);
    candidates.length = maxCombos;
  }
  const out: WeightedCombo[] = new Array(candidates.length);
  for (let i = 0; i < candidates.length; i++) {
    const c = ALL_COMBOS[candidates[i].idx];
    out[i] = { cards: [c.c0, c.c1], weight: candidates[i].w };
  }
  return out;
}

/**
 * Estimates villain's folding probability AND continuing range against a bet
 * of size `betBb` into `potBb` using the tracked range's strength distribution.
 */
export function estimateFoldAndContinuingRange(
  range: TrackedRange,
  boardCodes: readonly CardCode[],
  betBb: number,
  potBb: number,
  maxCombos = 120,
  stratified = false,
  realisticSmallBetFoldCap = false
): {
  foldProb: number;
  continuingCombos: WeightedCombo[];
} {
  const betFrac = potBb > 0 ? betBb / potBb : 0.5;
  // Minimum Defense Frequency (MDF) baseline adjusted softly for realistic poker defense
  const mdf = 1 / (1 + betFrac);
  const targetContinueFrac = realisticSmallBetFoldCap
    ? Math.max(
        0.22,
        Math.min(betFrac < 0.25 ? 0.97 : 0.88, mdf * (betFrac < 0.25 ? 0.97 : 0.94))
      )
    : Math.max(0.22, Math.min(0.84, mdf * 0.94));

  const scored: { idx: number; w: number; s: number }[] = [];
  let totalW = 0;
  for (let i = 0; i < COMBO_COUNT; i++) {
    const w = range.weights[i];
    if (w <= 0) continue;
    const c = ALL_COMBOS[i];
    const ev = evaluateComboBoardStrength(c.c0, c.c1, boardCodes);
    // Keep draw combos higher in continuing order on flop/turn
    const continueScore = ev.strength + (ev.hasDraw ? 0.14 : 0);
    scored.push({ idx: i, w, s: continueScore });
    totalW += w;
  }

  if (scored.length === 0 || totalW <= 0) {
    return { foldProb: 0.35, continuingCombos: rangeToWeightedCombos(range, maxCombos) };
  }

  scored.sort((a, b) => b.s - a.s);

  // Absolute strength floor: villain still folds weak air even if MDF wants more defends,
  // and calls strong pairs even if bet is large.
  const minCallStrength =
    realisticSmallBetFoldCap && betFrac < 0.25
      ? Math.max(0.10, 0.10 + betFrac * 0.74)
      : Math.min(0.62, 0.24 + betFrac * 0.18);
  let contW = 0;
  const contList: { idx: number; w: number }[] = [];
  const targetW = totalW * targetContinueFrac;

  for (let i = 0; i < scored.length; i++) {
    const item = scored[i];
    if (contW < targetW || item.s >= minCallStrength + 0.14) {
      // Smooth dropoff near the threshold
      const keepFactor =
        item.s >= minCallStrength ? 1.0 : Math.max(0.15, sigmoid((item.s - minCallStrength) * 10));
      const keptW = item.w * keepFactor;
      if (keptW > 0) {
        contW += keptW;
        contList.push({ idx: item.idx, w: keptW });
      }
    }
  }

  // Always retain at least top 12 combos so continuing range is never empty
  if (contList.length < 12) {
    contList.length = 0;
    contW = 0;
    const take = Math.min(12, scored.length);
    for (let i = 0; i < take; i++) {
      contList.push({ idx: scored[i].idx, w: scored[i].w });
      contW += scored[i].w;
    }
  }

  const minFoldFloor = realisticSmallBetFoldCap ? Math.min(0.06, betFrac * 0.25) : 0.06;
  const foldProb = Math.max(minFoldFloor, Math.min(0.76, 1 - contW / totalW));
  if (contList.length > maxCombos) {
    if (!stratified) {
      contList.sort((a, b) => b.w - a.w);
      contList.length = maxCombos;
      const continuingCombos: WeightedCombo[] = new Array(contList.length);
      for (let i = 0; i < contList.length; i++) {
        const c = ALL_COMBOS[contList[i].idx];
        continuingCombos[i] = { cards: [c.c0, c.c1], weight: contList[i].w };
      }
      return { foldProb, continuingCombos };
    }

    // contList is already ordered by descending continueScore; use deterministic
    // CDF-stratified quantile selection to preserve full value/draw/bluff distribution.
    const sliceW = contW / maxCombos;
    const out: WeightedCombo[] = [];
    const usedIdx = new Set<number>();
    let cum = 0;
    let ptr = 0;
    for (let k = 0; k < maxCombos; k++) {
      const target = (k + 0.5) * sliceW;
      while (ptr < contList.length - 1 && cum + contList[ptr].w < target) {
        cum += contList[ptr].w;
        ptr++;
      }
      let pick = ptr;
      while (pick < contList.length - 1 && usedIdx.has(contList[pick].idx)) pick++;
      while (pick > 0 && usedIdx.has(contList[pick].idx)) pick--;
      const chosen = contList[pick];
      if (!usedIdx.has(chosen.idx)) {
        usedIdx.add(chosen.idx);
        const c = ALL_COMBOS[chosen.idx];
        out.push({ cards: [c.c0, c.c1] as const, weight: sliceW });
      } else if (out.length > 0) {
        const last = out[out.length - 1];
        out[out.length - 1] = { cards: last.cards, weight: last.weight + sliceW };
      }
    }
    return { foldProb, continuingCombos: out };
  }

  const continuingCombos: WeightedCombo[] = new Array(contList.length);
  for (let i = 0; i < contList.length; i++) {
    const c = ALL_COMBOS[contList[i].idx];
    continuingCombos[i] = { cards: [c.c0, c.c1], weight: contList[i].w };
  }

  return { foldProb, continuingCombos };
}
