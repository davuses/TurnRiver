import {
  type CardCode,
  assertValidUniqueCards,
  createOrderedDeck,
} from './cards';
import { OracleHandCategory } from './evaluatorOracle';
import {
  type Seed256,
  createXoshiro256StarStar,
} from './prng';
import { expandRangeNotation } from './math';

export type ImpossibleRangeCode =
  | 'EMPTY_RANGE'
  | 'NO_DISJOINT_ASSIGNMENT'
  | 'INVALID_BOARD'
  | 'INVALID_PLAYERS'
  | 'DUPLICATE_CARDS';

export class ImpossibleRangeError extends Error {
  readonly code: ImpossibleRangeCode;

  constructor(code: ImpossibleRangeCode, message: string) {
    super(message);
    this.name = 'ImpossibleRangeError';
    this.code = code;
  }
}

export interface WeightedCombo {
  readonly cards: readonly [CardCode, CardCode];
  readonly weight: number;
}

export type EquityPlayerSpec =
  | { readonly id?: string; readonly kind: 'hand'; readonly cards: readonly [CardCode, CardCode] }
  | { readonly id?: string; readonly kind: 'range'; readonly combos: readonly WeightedCombo[] };

export interface EquityRequest {
  readonly players: readonly EquityPlayerSpec[];
  readonly board: readonly CardCode[];
  readonly deadCards?: readonly CardCode[];
  readonly mode?: 'auto' | 'exact' | 'monte_carlo';
  /** Maximum estimated 7-card evaluations before auto-dispatching to seeded Monte Carlo. */
  readonly exactWorkBudget?: number;
  /** Number of Monte Carlo samples when MC mode is selected (default 10,000). */
  readonly samples?: number;
  /** Deterministic PRNG seed for Monte Carlo mode (required for reproducible tests). */
  readonly seed?: Seed256;
  /** Optional cancellation check polled periodically during computation. */
  readonly shouldCancel?: () => boolean;
}

export interface PlayerEquitySummary {
  readonly playerIndex: number;
  readonly id: string;
  /** Expected pot share in [0, 1]: winRate + tieShare. */
  readonly equity: number;
  /** Probability of outright winning the pot in [0, 1]. */
  readonly winRate: number;
  /** Probability of participating in any tie in [0, 1]. */
  readonly tieRate: number;
  /** Expected pot share coming specifically from ties (e.g., 0.5 * P(2-way tie) + 1/3 * P(3-way tie)). */
  readonly tieShare: number;
  /** Sample standard error of pot share (0 for exact enumeration). */
  readonly standardError: number;
  /** 95% confidence interval half-width (1.96 * SE; 0 for exact enumeration). */
  readonly ci95HalfWidth: number;
}

export interface EquityResult {
  readonly method: 'exact' | 'monte_carlo';
  readonly cancelled: boolean;
  readonly samples: number;
  readonly evaluatedTuples: number;
  readonly elapsedMs: number;
  readonly players: readonly PlayerEquitySummary[];
  readonly assumptions: readonly string[];
}

// --- Fast Zero-Allocation 7-Card Bitmask Evaluator ---
// Produces scores strictly identical to evaluateBestFromOracle / evaluateFiveReference.

const STRAIGHT_HIGH_TABLE = new Uint8Array(8192);
const TOP5_PACKED_TABLE = new Int32Array(8192);

(function initBitmaskTables() {
  for (let mask = 0; mask < 8192; mask++) {
    // Check 5-bit straight windows from Ace-high (bits 12..8) down to 6-high (bits 4..0)
    let straightHigh = 0;
    for (let hi = 12; hi >= 4; hi--) {
      const windowMask = 0x1f << (hi - 4);
      if ((mask & windowMask) === windowMask) {
        straightHigh = hi + 2; // rank value 6..14
        break;
      }
    }
    // Check Ace-low wheel (A-5-4-3-2 => bit 12 + bits 3..0 = 0x100f)
    if (straightHigh === 0 && (mask & 0x100f) === 0x100f) {
      straightHigh = 5;
    }
    STRAIGHT_HIGH_TABLE[mask] = straightHigh;

    // Pack top 5 set bits descending into 20-bit kicker code: (r0<<16)|(r1<<12)|(r2<<8)|(r3<<4)|r4
    let packed = 0;
    let count = 0;
    for (let bit = 12; bit >= 0 && count < 5; bit--) {
      if ((mask & (1 << bit)) !== 0) {
        packed = (packed << 4) | (bit + 2);
        count++;
      }
    }
    TOP5_PACKED_TABLE[mask] = packed;
  }
})();

function popcount13(x: number): number {
  let c = 0;
  let v = x;
  while (v !== 0) {
    v &= v - 1;
    c++;
  }
  return c;
}

/**
 * Fast zero-allocation 7-card evaluator returning the exact same integer score format
 * as evaluateBestFromOracle / evaluateFiveReference (verified differentially in TST-07).
 */
export function evaluateSevenScoreFast(
  c0: CardCode,
  c1: CardCode,
  c2: CardCode,
  c3: CardCode,
  c4: CardCode,
  c5: CardCode,
  c6: CardCode
): number {
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  let s3 = 0;
  let allRanks = 0;

  // 4-bit counters packed into two 32-bit ints? Even simpler: 4 rank-count bitmasks!
  // rankGe2, rankGe3, rankGe4 track ranks appearing >=2, >=3, ==4 times in O(1) bitwise ops!
  let ge1 = 0;
  let ge2 = 0;
  let ge3 = 0;
  let ge4 = 0;

  // Unrolled accumulation for 7 cards
  let r: number;
  let bit: number;
  let suit: number;

  // Card 0
  r = c0 >> 2; bit = 1 << r; suit = c0 & 3;
  if (suit === 0) s0 |= bit; else if (suit === 1) s1 |= bit; else if (suit === 2) s2 |= bit; else s3 |= bit;
  ge4 |= ge3 & bit; ge3 |= ge2 & bit; ge2 |= ge1 & bit; ge1 |= bit;

  // Card 1
  r = c1 >> 2; bit = 1 << r; suit = c1 & 3;
  if (suit === 0) s0 |= bit; else if (suit === 1) s1 |= bit; else if (suit === 2) s2 |= bit; else s3 |= bit;
  ge4 |= ge3 & bit; ge3 |= ge2 & bit; ge2 |= ge1 & bit; ge1 |= bit;

  // Card 2
  r = c2 >> 2; bit = 1 << r; suit = c2 & 3;
  if (suit === 0) s0 |= bit; else if (suit === 1) s1 |= bit; else if (suit === 2) s2 |= bit; else s3 |= bit;
  ge4 |= ge3 & bit; ge3 |= ge2 & bit; ge2 |= ge1 & bit; ge1 |= bit;

  // Card 3
  r = c3 >> 2; bit = 1 << r; suit = c3 & 3;
  if (suit === 0) s0 |= bit; else if (suit === 1) s1 |= bit; else if (suit === 2) s2 |= bit; else s3 |= bit;
  ge4 |= ge3 & bit; ge3 |= ge2 & bit; ge2 |= ge1 & bit; ge1 |= bit;

  // Card 4
  r = c4 >> 2; bit = 1 << r; suit = c4 & 3;
  if (suit === 0) s0 |= bit; else if (suit === 1) s1 |= bit; else if (suit === 2) s2 |= bit; else s3 |= bit;
  ge4 |= ge3 & bit; ge3 |= ge2 & bit; ge2 |= ge1 & bit; ge1 |= bit;

  // Card 5
  r = c5 >> 2; bit = 1 << r; suit = c5 & 3;
  if (suit === 0) s0 |= bit; else if (suit === 1) s1 |= bit; else if (suit === 2) s2 |= bit; else s3 |= bit;
  ge4 |= ge3 & bit; ge3 |= ge2 & bit; ge2 |= ge1 & bit; ge1 |= bit;

  // Card 6
  r = c6 >> 2; bit = 1 << r; suit = c6 & 3;
  if (suit === 0) s0 |= bit; else if (suit === 1) s1 |= bit; else if (suit === 2) s2 |= bit; else s3 |= bit;
  ge4 |= ge3 & bit; ge3 |= ge2 & bit; ge2 |= ge1 & bit; ge1 |= bit;

  allRanks = ge1;

  // 1. Check Flush / Straight Flush (at most one suit can have >= 5 cards out of 7)
  let flushMask = 0;
  if (popcount13(s0) >= 5) flushMask = s0;
  else if (popcount13(s1) >= 5) flushMask = s1;
  else if (popcount13(s2) >= 5) flushMask = s2;
  else if (popcount13(s3) >= 5) flushMask = s3;

  if (flushMask !== 0) {
    const sfHigh = STRAIGHT_HIGH_TABLE[flushMask];
    if (sfHigh !== 0) {
      return (OracleHandCategory.StraightFlush << 20) | (sfHigh << 16);
    }
  }

  // 2. Four of a Kind
  if (ge4 !== 0) {
    const quadBit = 31 - Math.clz32(ge4);
    const kickerMask = allRanks & ~(1 << quadBit);
    const kickerBit = 31 - Math.clz32(kickerMask);
    return (OracleHandCategory.FourOfAKind << 20) | ((quadBit + 2) << 16) | ((kickerBit + 2) << 12);
  }

  // 3. Full House (either two trips, or one trip + at least one other pair)
  if (ge3 !== 0) {
    const tripBit = 31 - Math.clz32(ge3);
    const pairCandidates = ge2 & ~(1 << tripBit);
    if (pairCandidates !== 0) {
      const pairBit = 31 - Math.clz32(pairCandidates);
      return (OracleHandCategory.FullHouse << 20) | ((tripBit + 2) << 16) | ((pairBit + 2) << 12);
    }
  }

  // 4. Flush
  if (flushMask !== 0) {
    return (OracleHandCategory.Flush << 20) | TOP5_PACKED_TABLE[flushMask];
  }

  // 5. Straight
  const straightHigh = STRAIGHT_HIGH_TABLE[allRanks];
  if (straightHigh !== 0) {
    return (OracleHandCategory.Straight << 20) | (straightHigh << 16);
  }

  // 6. Three of a Kind
  if (ge3 !== 0) {
    const tripBit = 31 - Math.clz32(ge3);
    const kickers = allRanks & ~(1 << tripBit);
    const k1 = 31 - Math.clz32(kickers);
    const k2 = 31 - Math.clz32(kickers & ~(1 << k1));
    return (
      (OracleHandCategory.ThreeOfAKind << 20) |
      ((tripBit + 2) << 16) |
      ((k1 + 2) << 12) |
      ((k2 + 2) << 8)
    );
  }

  // 7. Two Pair or One Pair
  if (ge2 !== 0) {
    const p1 = 31 - Math.clz32(ge2);
    const restPairs = ge2 & ~(1 << p1);
    if (restPairs !== 0) {
      const p2 = 31 - Math.clz32(restPairs);
      const kickerMask = allRanks & ~((1 << p1) | (1 << p2));
      const k1 = 31 - Math.clz32(kickerMask);
      return (
        (OracleHandCategory.TwoPair << 20) |
        ((p1 + 2) << 16) |
        ((p2 + 2) << 12) |
        ((k1 + 2) << 8)
      );
    }
    const kickers = allRanks & ~(1 << p1);
    const k1 = 31 - Math.clz32(kickers);
    const kickers2 = kickers & ~(1 << k1);
    const k2 = 31 - Math.clz32(kickers2);
    const k3 = 31 - Math.clz32(kickers2 & ~(1 << k2));
    return (
      (OracleHandCategory.OnePair << 20) |
      ((p1 + 2) << 16) |
      ((k1 + 2) << 12) |
      ((k2 + 2) << 8) |
      ((k3 + 2) << 4)
    );
  }

  // 8. High Card
  return (OracleHandCategory.HighCard << 20) | TOP5_PACKED_TABLE[allRanks];
}

/** Helper to construct a weighted range player spec from range notation (e.g. "QQ+, AKs"). */
export function createRangeSpecFromNotation(
  notation: string,
  options?: { id?: string; weight?: number }
): EquityPlayerSpec {
  const weight = options?.weight ?? 1;
  const combos = expandRangeNotation(notation).map((cards) => ({ cards, weight }));
  return {
    id: options?.id,
    kind: 'range',
    combos,
  };
}

interface NormalizedCombo {
  readonly c0: CardCode;
  readonly c1: CardCode;
  readonly maskLo: number;
  readonly maskHi: number;
  readonly weight: number;
}

function cardMaskLo(c: CardCode): number {
  return c < 30 ? 1 << c : 0;
}

function cardMaskHi(c: CardCode): number {
  return c >= 30 ? 1 << (c - 30) : 0;
}

function chooseN(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  if (k === 1) return n;
  if (k === 2) return (n * (n - 1)) / 2;
  let num = 1;
  let den = 1;
  const m = Math.min(k, n - k);
  for (let i = 1; i <= m; i++) {
    num *= n - m + i;
    den *= i;
  }
  return Math.round(num / den);
}

function normalizePlayerRanges(
  players: readonly EquityPlayerSpec[],
  board: readonly CardCode[],
  deadCards: readonly CardCode[]
): {
  playerCombos: NormalizedCombo[][];
  playerIds: string[];
  fixedMaskLo: number;
  fixedMaskHi: number;
} {
  if (players.length < 2 || players.length > 9) {
    throw new ImpossibleRangeError(
      'INVALID_PLAYERS',
      `Equity calculation requires 2..9 players, got ${players.length}`
    );
  }
  if (board.length !== 0 && board.length !== 3 && board.length !== 4 && board.length !== 5) {
    throw new ImpossibleRangeError(
      'INVALID_BOARD',
      `Board must have 0, 3, 4, or 5 cards, got ${board.length}`
    );
  }
  try {
    assertValidUniqueCards([...board, ...deadCards], 'board+deadCards');
  } catch (err) {
    throw new ImpossibleRangeError('DUPLICATE_CARDS', (err as Error).message);
  }

  let fixedMaskLo = 0;
  let fixedMaskHi = 0;
  for (const c of board) {
    fixedMaskLo |= cardMaskLo(c);
    fixedMaskHi |= cardMaskHi(c);
  }
  for (const c of deadCards) {
    fixedMaskLo |= cardMaskLo(c);
    fixedMaskHi |= cardMaskHi(c);
  }

  const playerCombos: NormalizedCombo[][] = [];
  const playerIds: string[] = [];

  for (let p = 0; p < players.length; p++) {
    const spec = players[p];
    playerIds.push(spec.id ?? `P${p + 1}`);
    const list: NormalizedCombo[] = [];

    if (spec.kind === 'hand') {
      const [c0, c1] = spec.cards;
      try {
        assertValidUniqueCards([c0, c1], `player[${p}].hand`);
      } catch (err) {
        throw new ImpossibleRangeError('DUPLICATE_CARDS', (err as Error).message);
      }
      const mLo = cardMaskLo(c0) | cardMaskLo(c1);
      const mHi = cardMaskHi(c0) | cardMaskHi(c1);
      if ((mLo & fixedMaskLo) !== 0 || (mHi & fixedMaskHi) !== 0) {
        throw new ImpossibleRangeError(
          'DUPLICATE_CARDS',
          `Player ${playerIds[p]} hand collides with board or dead cards`
        );
      }
      list.push({ c0, c1, maskLo: mLo, maskHi: mHi, weight: 1 });
    } else {
      for (const entry of spec.combos) {
        if (!Number.isFinite(entry.weight) || entry.weight <= 0) continue;
        const [c0, c1] = entry.cards;
        if (c0 === c1) continue;
        const mLo = cardMaskLo(c0) | cardMaskLo(c1);
        const mHi = cardMaskHi(c0) | cardMaskHi(c1);
        if ((mLo & fixedMaskLo) !== 0 || (mHi & fixedMaskHi) !== 0) continue;
        list.push({ c0, c1, maskLo: mLo, maskHi: mHi, weight: entry.weight });
      }
    }

    if (list.length === 0) {
      throw new ImpossibleRangeError(
        'EMPTY_RANGE',
        `Player ${playerIds[p]} has zero valid combos after board/dead-card removal`
      );
    }
    playerCombos.push(list);
  }

  return { playerCombos, playerIds, fixedMaskLo, fixedMaskHi };
}

/**
 * Checks whether at least one pairwise-disjoint assignment exists across all players.
 */
function hasAnyDisjointAssignment(
  playerCombos: readonly (readonly NormalizedCombo[])[],
  idx = 0,
  usedLo = 0,
  usedHi = 0
): boolean {
  if (idx === playerCombos.length) return true;
  const list = playerCombos[idx];
  for (let i = 0; i < list.length; i++) {
    const combo = list[i];
    if ((usedLo & combo.maskLo) === 0 && (usedHi & combo.maskHi) === 0) {
      if (hasAnyDisjointAssignment(playerCombos, idx + 1, usedLo | combo.maskLo, usedHi | combo.maskHi)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Computes exact or seeded Monte Carlo multiway equity using workload-based dispatch
 * and unbiased full-tuple joint range sampling (SPEC_V2 REQ-EVAL-02 & REQ-EVAL-03).
 */
export function computeEquity(request: EquityRequest): EquityResult {
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const {
    players,
    board,
    deadCards = [],
    mode = 'auto',
    exactWorkBudget = 150_000,
    samples = 10_000,
    seed = 'turnriver-equity-default-seed',
    shouldCancel,
  } = request;

  const { playerCombos, playerIds, fixedMaskLo, fixedMaskHi } = normalizePlayerRanges(
    players,
    board,
    deadCards
  );

  const numPlayers = players.length;
  const cardsNeeded = 5 - board.length;
  const remainingDeckSize = 52 - board.length - deadCards.length - numPlayers * 2;
  if (remainingDeckSize < cardsNeeded) {
    throw new ImpossibleRangeError(
      'INVALID_BOARD',
      `Not enough remaining cards (${remainingDeckSize}) to deal ${cardsNeeded} board cards`
    );
  }

  // Estimate upper-bound joint assignments * runouts * players for workload-based dispatch (R05)
  let upperJointCombos = 1;
  for (let p = 0; p < numPlayers; p++) {
    upperJointCombos *= playerCombos[p].length;
    if (upperJointCombos > 1e9) break;
  }
  const runoutsPerTuple = chooseN(remainingDeckSize, cardsNeeded);
  const estimatedEvals = upperJointCombos * runoutsPerTuple * numPlayers;

  const useExact =
    mode === 'exact' || (mode === 'auto' && estimatedEvals <= exactWorkBudget);

  if (useExact) {
    return runExactEquity(
      playerCombos,
      playerIds,
      board,
      fixedMaskLo,
      fixedMaskHi,
      startTime,
      shouldCancel
    );
  }

  return runMonteCarloEquity(
    playerCombos,
    playerIds,
    board,
    fixedMaskLo,
    fixedMaskHi,
    samples,
    seed,
    startTime,
    shouldCancel
  );
}

function runExactEquity(
  playerCombos: readonly (readonly NormalizedCombo[])[],
  playerIds: readonly string[],
  board: readonly CardCode[],
  fixedMaskLo: number,
  fixedMaskHi: number,
  startTime: number,
  shouldCancel?: () => boolean
): EquityResult {
  const numPlayers = playerCombos.length;
  const fullDeck = createOrderedDeck();
  const cardsNeeded = 5 - board.length;

  const winWeight = new Float64Array(numPlayers);
  const tieWeight = new Float64Array(numPlayers);
  const tieShareWeight = new Float64Array(numPlayers);
  const scores = new Int32Array(numPlayers);
  const chosenCombos: NormalizedCombo[] = new Array(numPlayers);
  const bCards = new Int32Array(5);
  for (let i = 0; i < board.length; i++) bCards[i] = board[i];

  let totalWeight = 0;
  let evaluatedTuples = 0;
  let totalRunoutsEvaluated = 0;
  let cancelled = false;

  function scoreCurrentBoard(weight: number) {
    let best = -1;
    let tieCount = 0;
    const b0 = bCards[0];
    const b1 = bCards[1];
    const b2 = bCards[2];
    const b3 = bCards[3];
    const b4 = bCards[4];

    for (let p = 0; p < numPlayers; p++) {
      const h = chosenCombos[p];
      const sc = evaluateSevenScoreFast(h.c0, h.c1, b0, b1, b2, b3, b4);
      scores[p] = sc;
      if (sc > best) {
        best = sc;
        tieCount = 1;
      } else if (sc === best) {
        tieCount++;
      }
    }

    if (tieCount === 1) {
      for (let p = 0; p < numPlayers; p++) {
        if (scores[p] === best) {
          winWeight[p] += weight;
          break;
        }
      }
    } else {
      const share = weight / tieCount;
      for (let p = 0; p < numPlayers; p++) {
        if (scores[p] === best) {
          tieWeight[p] += weight;
          tieShareWeight[p] += share;
        }
      }
    }
    totalWeight += weight;
    totalRunoutsEvaluated++;
  }

  function enumerateTuple(pIdx: number, usedLo: number, usedHi: number, tupleWeight: number) {
    if (cancelled) return;
    if (pIdx === numPlayers) {
      evaluatedTuples++;
      if (shouldCancel && (evaluatedTuples & 63) === 0 && shouldCancel()) {
        cancelled = true;
        return;
      }

      if (cardsNeeded === 0) {
        scoreCurrentBoard(tupleWeight);
        return;
      }

      // Collect remaining unseen cards
      const rem: CardCode[] = [];
      for (let i = 0; i < 52; i++) {
        const c = fullDeck[i];
        if ((usedLo & cardMaskLo(c)) === 0 && (usedHi & cardMaskHi(c)) === 0) {
          rem.push(c);
        }
      }
      const n = rem.length;

      if (cardsNeeded === 1) {
        for (let i = 0; i < n; i++) {
          bCards[4] = rem[i];
          scoreCurrentBoard(tupleWeight);
        }
      } else if (cardsNeeded === 2) {
        for (let i = 0; i < n - 1; i++) {
          bCards[3] = rem[i];
          for (let j = i + 1; j < n; j++) {
            bCards[4] = rem[j];
            scoreCurrentBoard(tupleWeight);
          }
          if (shouldCancel && shouldCancel()) {
            cancelled = true;
            return;
          }
        }
      } else {
        // cardsNeeded === 5 (preflop exact if forced)
        for (let a = 0; a < n - 4; a++) {
          bCards[0] = rem[a];
          for (let b = a + 1; b < n - 3; b++) {
            bCards[1] = rem[b];
            for (let c = b + 1; c < n - 2; c++) {
              bCards[2] = rem[c];
              for (let d = c + 1; d < n - 1; d++) {
                bCards[3] = rem[d];
                for (let e = d + 1; e < n; e++) {
                  bCards[4] = rem[e];
                  scoreCurrentBoard(tupleWeight);
                }
              }
            }
          }
          if (shouldCancel && shouldCancel()) {
            cancelled = true;
            return;
          }
        }
      }
      return;
    }

    const list = playerCombos[pIdx];
    for (let i = 0; i < list.length; i++) {
      const combo = list[i];
      if ((usedLo & combo.maskLo) === 0 && (usedHi & combo.maskHi) === 0) {
        chosenCombos[pIdx] = combo;
        enumerateTuple(
          pIdx + 1,
          usedLo | combo.maskLo,
          usedHi | combo.maskHi,
          tupleWeight * combo.weight
        );
        if (cancelled) return;
      }
    }
  }

  enumerateTuple(0, fixedMaskLo, fixedMaskHi, 1);

  if (!cancelled && evaluatedTuples === 0) {
    throw new ImpossibleRangeError(
      'NO_DISJOINT_ASSIGNMENT',
      'No pairwise-disjoint hand assignment exists across the specified players/ranges'
    );
  }

  const invTotal = totalWeight > 0 ? 1 / totalWeight : 0;
  const summaries: PlayerEquitySummary[] = playerIds.map((id, p) => {
    const winRate = winWeight[p] * invTotal;
    const tieRate = tieWeight[p] * invTotal;
    const tieShare = tieShareWeight[p] * invTotal;
    return {
      playerIndex: p,
      id,
      equity: winRate + tieShare,
      winRate,
      tieRate,
      tieShare,
      standardError: 0,
      ci95HalfWidth: 0,
    };
  });

  const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime;

  return {
    method: 'exact',
    cancelled,
    samples: totalRunoutsEvaluated,
    evaluatedTuples,
    elapsedMs,
    players: summaries,
    assumptions: [
      'Exact exhaustive enumeration over all valid disjoint card assignments and remaining runouts.',
      'Pot-share equity assumes all players reach showdown (no future betting or fold equity).',
    ],
  };
}

function buildCdf(combos: readonly NormalizedCombo[]): Float64Array {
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

function runMonteCarloEquity(
  playerCombos: readonly (readonly NormalizedCombo[])[],
  playerIds: readonly string[],
  board: readonly CardCode[],
  fixedMaskLo: number,
  fixedMaskHi: number,
  targetSamples: number,
  seed: Seed256,
  startTime: number,
  shouldCancel?: () => boolean
): EquityResult {
  if (!hasAnyDisjointAssignment(playerCombos, 0, fixedMaskLo, fixedMaskHi)) {
    throw new ImpossibleRangeError(
      'NO_DISJOINT_ASSIGNMENT',
      'No pairwise-disjoint hand assignment exists across the specified players/ranges'
    );
  }

  const numPlayers = playerCombos.length;
  const cdfs = playerCombos.map(buildCdf);
  const prng = createXoshiro256StarStar(seed);
  const cardsNeeded = 5 - board.length;

  // Welford accumulators for exact sample standard error of pot share
  const meanShare = new Float64Array(numPlayers);
  const m2Share = new Float64Array(numPlayers);
  const winCount = new Float64Array(numPlayers);
  const tieCountAcc = new Float64Array(numPlayers);
  const tieShareAcc = new Float64Array(numPlayers);

  const chosenCombos: NormalizedCombo[] = new Array(numPlayers);
  const scores = new Int32Array(numPlayers);
  const bCards = new Int32Array(5);
  for (let i = 0; i < board.length; i++) bCards[i] = board[i];

  // Reusable pool for unbiased partial Fisher-Yates runout draws
  const deckPool = new Int32Array(52);
  let completed = 0;
  let cancelled = false;
  const maxAttemptsPerSample = 20_000;

  while (completed < targetSamples) {
    if (shouldCancel && (completed & 255) === 0 && shouldCancel()) {
      cancelled = true;
      break;
    }

    // Full-tuple rejection sampling (REQ-EVAL-03 / R06):
    // Draw each seat independently from its marginal weight distribution, accept iff pairwise disjoint.
    let usedLo = fixedMaskLo;
    let usedHi = fixedMaskHi;
    let accepted = false;

    for (let attempt = 0; attempt < maxAttemptsPerSample; attempt++) {
      usedLo = fixedMaskLo;
      usedHi = fixedMaskHi;
      let collision = false;
      for (let p = 0; p < numPlayers; p++) {
        const list = playerCombos[p];
        const idx = list.length === 1 ? 0 : sampleFromCdf(cdfs[p], prng.nextFloat());
        const combo = list[idx];
        if ((usedLo & combo.maskLo) !== 0 || (usedHi & combo.maskHi) !== 0) {
          collision = true;
          break;
        }
        usedLo |= combo.maskLo;
        usedHi |= combo.maskHi;
        chosenCombos[p] = combo;
      }
      if (!collision) {
        accepted = true;
        break;
      }
    }

    if (!accepted) {
      throw new ImpossibleRangeError(
        'NO_DISJOINT_ASSIGNMENT',
        'Joint range acceptance rate too low (near-impossible disjoint overlap)'
      );
    }

    // Deal remaining board cards via unbiased partial Fisher-Yates
    if (cardsNeeded > 0) {
      let poolLen = 0;
      for (let c = 0; c < 52; c++) {
        if ((usedLo & cardMaskLo(c)) === 0 && (usedHi & cardMaskHi(c)) === 0) {
          deckPool[poolLen++] = c;
        }
      }
      for (let k = 0; k < cardsNeeded; k++) {
        const j = k + prng.nextIntBelow(poolLen - k);
        const picked = deckPool[j];
        deckPool[j] = deckPool[k];
        deckPool[k] = picked;
        bCards[board.length + k] = picked;
      }
    }

    const b0 = bCards[0];
    const b1 = bCards[1];
    const b2 = bCards[2];
    const b3 = bCards[3];
    const b4 = bCards[4];

    let best = -1;
    let tieCount = 0;
    for (let p = 0; p < numPlayers; p++) {
      const h = chosenCombos[p];
      const sc = evaluateSevenScoreFast(h.c0, h.c1, b0, b1, b2, b3, b4);
      scores[p] = sc;
      if (sc > best) {
        best = sc;
        tieCount = 1;
      } else if (sc === best) {
        tieCount++;
      }
    }

    completed++;
    for (let p = 0; p < numPlayers; p++) {
      let share = 0;
      if (scores[p] === best) {
        if (tieCount === 1) {
          share = 1;
          winCount[p]++;
        } else {
          share = 1 / tieCount;
          tieCountAcc[p]++;
          tieShareAcc[p] += share;
        }
      }
      const delta = share - meanShare[p];
      meanShare[p] += delta / completed;
      const delta2 = share - meanShare[p];
      m2Share[p] += delta * delta2;
    }
  }

  const summaries: PlayerEquitySummary[] = playerIds.map((id, p) => {
    const equity = completed > 0 ? meanShare[p] : 0;
    const variance = completed > 1 ? m2Share[p] / (completed - 1) : 0;
    const se = completed > 1 ? Math.sqrt(variance / completed) : 0;
    return {
      playerIndex: p,
      id,
      equity,
      winRate: completed > 0 ? winCount[p] / completed : 0,
      tieRate: completed > 0 ? tieCountAcc[p] / completed : 0,
      tieShare: completed > 0 ? tieShareAcc[p] / completed : 0,
      standardError: se,
      ci95HalfWidth: 1.96 * se,
    };
  });

  const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime;

  return {
    method: 'monte_carlo',
    cancelled,
    samples: completed,
    evaluatedTuples: completed,
    elapsedMs,
    players: summaries,
    assumptions: [
      `Seeded Monte Carlo estimate (N=${completed}, full-tuple disjoint rejection sampling, xoshiro256**).`,
      'Confidence interval reflects sampling error only, not strategic model error or future betting.',
    ],
  };
}
