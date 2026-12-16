import { cardRankIndex, cardSuitIndex, RANK_CHARS, type CardCode } from '../domain/cards';
import { evaluateSevenScoreFast, type WeightedCombo } from '../domain/equity';
import type { Position, Street } from '../poker/types';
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
 * Estimates a weighted 1,326-combo range for every active (non-folded) opponent
 * using ONLY public information from PokerObservation (position, stack depth,
 * board cards, hero blockers, and chronological actionLog).
 */
export function trackOpponentRanges(obs: PokerObservation): Map<number, TrackedRange> {
  const result = new Map<number, TrackedRange>();
  const blocked = cardsToMask([...obs.heroCardCodes, ...obs.boardCodes]);

  // Precompute per-street board slices available in obs.boardCodes
  const boardByStreet: Record<Street, readonly CardCode[]> = {
    preflop: [],
    flop: obs.boardCodes.slice(0, Math.min(3, obs.boardCodes.length)),
    turn: obs.boardCodes.slice(0, Math.min(4, obs.boardCodes.length)),
    river: obs.boardCodes.slice(0, Math.min(5, obs.boardCodes.length)),
  };

  // Pre-cache board strengths only for streets that actually had actions by opponents
  const strengthCache = new Map<Street, Float32Array>();
  const drawCache = new Map<Street, Uint8Array>();

  const ensureStreetCache = (street: Street) => {
    if (street === 'preflop' || strengthCache.has(street)) return;
    const b = boardByStreet[street];
    if (b.length < 3) return;
    const strengths = new Float32Array(COMBO_COUNT);
    const draws = new Uint8Array(COMBO_COUNT);
    for (let i = 0; i < COMBO_COUNT; i++) {
      const c = ALL_COMBOS[i];
      if ((c.maskLo & blocked.lo) !== 0 || (c.maskHi & blocked.hi) !== 0) continue;
      const ev = evaluateComboBoardStrength(c.c0, c.c1, b);
      strengths[i] = ev.strength;
      draws[i] = ev.hasDraw ? 1 : 0;
    }
    strengthCache.set(street, strengths);
    drawCache.set(street, draws);
  };

  // Map seat name -> seatIndex for actionLog matching
  const activeOpponents = obs.seats.filter(
    (s) => s.seatIndex !== obs.actingSeatIndex && !s.folded && s.hasCards
  );

  for (const opp of activeOpponents) {
    const weights = new Float32Array(COMBO_COUNT);
    for (let i = 0; i < COMBO_COUNT; i++) {
      const c = ALL_COMBOS[i];
      weights[i] = (c.maskLo & blocked.lo) !== 0 || (c.maskHi & blocked.hi) !== 0 ? 0 : 1;
    }

    let preflopRaisesSeen = 0;

    for (let eIdx = 0; eIdx < obs.actionLog.length; eIdx++) {
      const entry = obs.actionLog[eIdx];
      const kind = entry.actionSpec?.kind;
      if (
        !kind ||
        kind === 'post_ante' ||
        kind === 'post_sb' ||
        kind === 'post_bb' ||
        kind === 'post_straddle' ||
        kind === 'blind'
      ) {
        continue;
      }

      const isRaiseLike =
        kind === 'raise' ||
        kind === 'three_bet' ||
        kind === 'four_bet' ||
        kind === 'n_bet' ||
        kind === 'all_in';

      if (entry.street === 'preflop' && isRaiseLike) {
        preflopRaisesSeen++;
      }

      if (entry.seatName !== opp.name || entry.position !== opp.position) {
        continue;
      }

      if (entry.street === 'preflop') {
        const cutoff = rfiCutoffByPosition(opp.position, obs.config.tableSize);
        if (kind === 'raise') {
          // Open raise (RFI)
          for (let i = 0; i < COMBO_COUNT; i++) {
            if (weights[i] === 0) continue;
            const s = ALL_COMBOS[i].preflopStrength;
            weights[i] *= 0.04 + 0.96 * sigmoid((s - cutoff) * 14);
          }
        } else if (kind === 'three_bet') {
          // 3-bet: polarized top value + suited blocker bluffs
          const valCut = obs.config.tableSize === 2 ? 0.66 : 0.76;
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
          // 4-bet / preflop jam: stack-aware narrowness
          const effStack = Math.min(
            opp.stackBb + opp.totalInvestedBb,
            obs.seats[obs.actingSeatIndex].stackBb +
              obs.seats[obs.actingSeatIndex].totalInvestedBb
          );
          const jamCut = effStack <= 20 ? 0.56 : effStack <= 40 ? 0.72 : 0.84;
          for (let i = 0; i < COMBO_COUNT; i++) {
            if (weights[i] === 0) continue;
            const c = ALL_COMBOS[i];
            const valLike = sigmoid((c.preflopStrength - jamCut) * 18);
            const a5Bluff = c.isSuited && c.highRank === 12 && c.lowRank <= 3 ? 0.18 : 0;
            weights[i] *= 0.02 + 0.98 * Math.max(valLike, a5Bluff);
          }
        } else if (kind === 'call' || kind === 'call_allin') {
          // Cold call / BB defend: removes trash AND trims top 3-bet/4-bet premiums slightly
          const defendFloor =
            preflopRaisesSeen <= 1
              ? opp.position === 'BB'
                ? obs.config.tableSize === 2
                  ? 0.22
                  : 0.34
                : 0.46
              : 0.62;
          const capCeiling = preflopRaisesSeen <= 1 ? 0.88 : 0.93;
          for (let i = 0; i < COMBO_COUNT; i++) {
            if (weights[i] === 0) continue;
            const s = ALL_COMBOS[i].preflopStrength;
            const aboveFloor = sigmoid((s - defendFloor) * 12);
            const belowCap = s > capCeiling ? 0.45 : 1.0;
            weights[i] *= 0.05 + 0.95 * aboveFloor * belowCap;
          }
        }
      } else {
        // Postflop update
        ensureStreetCache(entry.street);
        const strengths = strengthCache.get(entry.street);
        const draws = drawCache.get(entry.street);
        if (!strengths || !draws) continue;

        const isRiver = entry.street === 'river';
        if (kind === 'check') {
          for (let i = 0; i < COMBO_COUNT; i++) {
            if (weights[i] === 0) continue;
            const s = strengths[i];
            // Checks skew away from very strongest hands slightly (keep trap weight!)
            const like = s > 0.78 ? 0.38 : s > 0.42 ? 0.88 : 0.95;
            weights[i] *= like;
          }
        } else if (kind === 'bet' || isRaiseLike) {
          const raiseBoost = isRaiseLike ? 0.10 : 0;
          const valCut = (isRiver ? 0.54 : 0.46) + raiseBoost;
          const bluffFloor = isRiver ? 0.20 : 0.16;
          for (let i = 0; i < COMBO_COUNT; i++) {
            if (weights[i] === 0) continue;
            const s = strengths[i];
            const valLike = sigmoid((s - valCut) * 11);
            const drawLike = !isRiver && draws[i] === 1 ? 0.72 : 0;
            // Polarized bluffs on river / air c-bets on flop
            const bluffLike = s < 0.26 ? bluffFloor : 0;
            weights[i] *= 0.06 + 0.94 * Math.max(valLike, drawLike, bluffLike);
          }
        } else if (kind === 'call' || kind === 'call_allin') {
          const callCut = isRiver ? 0.42 : 0.32;
          for (let i = 0; i < COMBO_COUNT; i++) {
            if (weights[i] === 0) continue;
            const s = strengths[i];
            const above = sigmoid((s - callCut) * 10);
            const drawStay = !isRiver && draws[i] === 1 ? 0.85 : 0;
            // Very top monsters often raise, so mild capping on flop/turn
            const cap = s > 0.84 ? 0.55 : 1.0;
            weights[i] *= 0.05 + 0.95 * Math.max(above * cap, drawStay);
          }
        }
      }
    }

    const { totalWeight, activeCombos } = applySmoothingFloor(weights, blocked.lo, blocked.hi);
    result.set(opp.seatIndex, {
      seatIndex: opp.seatIndex,
      weights,
      totalWeight,
      activeCombos,
    });
  }

  return result;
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
  maxCombos = 120
): {
  foldProb: number;
  continuingCombos: WeightedCombo[];
} {
  const betFrac = potBb > 0 ? betBb / potBb : 0.5;
  // Minimum Defense Frequency (MDF) baseline adjusted softly for realistic poker defense
  const mdf = 1 / (1 + betFrac);
  const targetContinueFrac = Math.max(0.22, Math.min(0.84, mdf * 0.94));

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
  const minCallStrength = Math.min(0.62, 0.24 + betFrac * 0.18);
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

  const foldProb = Math.max(0.06, Math.min(0.76, 1 - contW / totalW));
  if (contList.length > maxCombos) {
    contList.sort((a, b) => b.w - a.w);
    contList.length = maxCombos;
  }

  const continuingCombos: WeightedCombo[] = new Array(contList.length);
  for (let i = 0; i < contList.length; i++) {
    const c = ALL_COMBOS[contList[i].idx];
    continuingCombos[i] = { cards: [c.c0, c.c1], weight: contList[i].w };
  }

  return { foldProb, continuingCombos };
}
