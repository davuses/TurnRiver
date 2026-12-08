import {
  type CardCode,
  RANK_CHARS,
  assertValidUniqueCards,
  cardRankIndex,
  cardRankValue,
  cardSuitIndex,
  createOrderedDeck,
  encodeCard,
} from './cards';
import {
  OracleHandCategory,
  evaluateBestFromOracle,
} from './evaluatorOracle';

export const TOTAL_STARTING_COMBOS = 1326;
export const PAIR_HAND_CLASSES = 13;
export const SUITED_HAND_CLASSES = 78;
export const OFFSUIT_HAND_CLASSES = 78;
export const TOTAL_HAND_CLASSES = 169;

/** Exact probability of flopping a set or better with a pocket pair: 1 - C(48,3)/C(50,3) = 2304/19600 ≈ 11.7551%. */
export const EXACT_FLOP_SET_OR_BETTER_PROB = 2304 / 19600;

export type HandClassKind = 'pair' | 'suited' | 'offsuit';

export interface ParsedHandClass {
  readonly canonical: string;
  readonly kind: HandClassKind;
  readonly highRankIndex: number; // 0='2' .. 12='A'
  readonly lowRankIndex: number;
  readonly baseCombos: 6 | 4 | 12;
}

const RANK_CHAR_TO_INDEX: Readonly<Record<string, number>> = {
  '2': 0,
  '3': 1,
  '4': 2,
  '5': 3,
  '6': 4,
  '7': 5,
  '8': 6,
  '9': 7,
  T: 8,
  J: 9,
  Q: 10,
  K: 11,
  A: 12,
};

/**
 * Parses a canonical 169-class starting hand label (e.g. "AA", "AKs", "AKo").
 */
export function parseHandClass(raw: string): ParsedHandClass {
  const s = raw.trim();
  if (s.length < 2 || s.length > 3) {
    throw new Error(`Invalid hand class: "${raw}"`);
  }
  const r1 = RANK_CHAR_TO_INDEX[s[0].toUpperCase()];
  const r2 = RANK_CHAR_TO_INDEX[s[1].toUpperCase()];
  if (r1 === undefined || r2 === undefined) {
    throw new Error(`Invalid rank in hand class: "${raw}"`);
  }
  const high = Math.max(r1, r2);
  const low = Math.min(r1, r2);

  if (high === low) {
    if (s.length === 3) {
      throw new Error(`Pocket pair cannot have suited/offsuit suffix: "${raw}"`);
    }
    const ch = RANK_CHARS[high];
    return {
      canonical: `${ch}${ch}`,
      kind: 'pair',
      highRankIndex: high,
      lowRankIndex: low,
      baseCombos: 6,
    };
  }

  if (s.length !== 3) {
    throw new Error(`Non-pair hand class must specify 's' or 'o': "${raw}"`);
  }
  const suffix = s[2].toLowerCase();
  if (suffix !== 's' && suffix !== 'o') {
    throw new Error(`Invalid hand class suffix "${s[2]}" in "${raw}"`);
  }
  const canonical = `${RANK_CHARS[high]}${RANK_CHARS[low]}${suffix}`;
  return {
    canonical,
    kind: suffix === 's' ? 'suited' : 'offsuit',
    highRankIndex: high,
    lowRankIndex: low,
    baseCombos: suffix === 's' ? 4 : 12,
  };
}

/**
 * Expands a single hand class (e.g. "AA", "AKs", "AKo") into specific 2-card combos,
 * excluding any combos colliding with deadCards (card removal / blockers).
 */
export function expandHandClassCombos(
  handClass: string,
  deadCards: readonly CardCode[] = []
): [CardCode, CardCode][] {
  if (deadCards.length > 0) {
    assertValidUniqueCards(deadCards, 'expandHandClassCombos.deadCards');
  }
  const dead = new Set<CardCode>(deadCards);
  const parsed = parseHandClass(handClass);
  const combos: [CardCode, CardCode][] = [];

  if (parsed.kind === 'pair') {
    for (let s1 = 0; s1 < 4; s1++) {
      const c1 = encodeCard(parsed.highRankIndex, s1);
      if (dead.has(c1)) continue;
      for (let s2 = s1 + 1; s2 < 4; s2++) {
        const c2 = encodeCard(parsed.highRankIndex, s2);
        if (dead.has(c2)) continue;
        combos.push([c1, c2]);
      }
    }
    return combos;
  }

  if (parsed.kind === 'suited') {
    for (let s = 0; s < 4; s++) {
      const c1 = encodeCard(parsed.highRankIndex, s);
      const c2 = encodeCard(parsed.lowRankIndex, s);
      if (!dead.has(c1) && !dead.has(c2)) {
        combos.push([c1, c2]);
      }
    }
    return combos;
  }

  // offsuit
  for (let s1 = 0; s1 < 4; s1++) {
    const c1 = encodeCard(parsed.highRankIndex, s1);
    if (dead.has(c1)) continue;
    for (let s2 = 0; s2 < 4; s2++) {
      if (s1 === s2) continue;
      const c2 = encodeCard(parsed.lowRankIndex, s2);
      if (!dead.has(c2)) {
        combos.push([c1, c2]);
      }
    }
  }
  return combos;
}

/**
 * Counts available combos of a hand class given known dead cards (blockers).
 */
export function countAvailableCombos(
  handClass: string,
  deadCards: readonly CardCode[] = []
): number {
  return expandHandClassCombos(handClass, deadCards).length;
}

/**
 * Expands comma-separated range notation (e.g. "QQ+, AKs, AKo", "JJ-99", "ATs+")
 * into unique canonical 2-card combos with optional dead-card removal.
 */
export function expandRangeNotation(
  notation: string,
  deadCards: readonly CardCode[] = []
): [CardCode, CardCode][] {
  if (deadCards.length > 0) {
    assertValidUniqueCards(deadCards, 'expandRangeNotation.deadCards');
  }
  const tokens = notation
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const classLabels = new Set<string>();

  for (const token of tokens) {
    if (token.endsWith('+')) {
      const base = parseHandClass(token.slice(0, -1));
      if (base.kind === 'pair') {
        for (let r = base.highRankIndex; r <= 12; r++) {
          classLabels.add(`${RANK_CHARS[r]}${RANK_CHARS[r]}`);
        }
      } else {
        const suffix = base.kind === 'suited' ? 's' : 'o';
        for (let r = base.lowRankIndex; r < base.highRankIndex; r++) {
          classLabels.add(`${RANK_CHARS[base.highRankIndex]}${RANK_CHARS[r]}${suffix}`);
        }
      }
    } else if (token.includes('-')) {
      const [startRaw, endRaw] = token.split('-');
      const a = parseHandClass(startRaw);
      const b = parseHandClass(endRaw);
      if (a.kind !== b.kind) {
        throw new Error(`Mismatched range span kinds in "${token}"`);
      }
      if (a.kind === 'pair') {
        const lo = Math.min(a.highRankIndex, b.highRankIndex);
        const hi = Math.max(a.highRankIndex, b.highRankIndex);
        for (let r = lo; r <= hi; r++) {
          classLabels.add(`${RANK_CHARS[r]}${RANK_CHARS[r]}`);
        }
      } else {
        if (a.highRankIndex !== b.highRankIndex) {
          throw new Error(`Non-pair range span must share high card in "${token}"`);
        }
        const suffix = a.kind === 'suited' ? 's' : 'o';
        const lo = Math.min(a.lowRankIndex, b.lowRankIndex);
        const hi = Math.max(a.lowRankIndex, b.lowRankIndex);
        for (let r = lo; r <= hi; r++) {
          classLabels.add(`${RANK_CHARS[a.highRankIndex]}${RANK_CHARS[r]}${suffix}`);
        }
      }
    } else {
      classLabels.add(parseHandClass(token).canonical);
    }
  }

  const seen = new Set<number>();
  const combos: [CardCode, CardCode][] = [];
  for (const label of classLabels) {
    for (const [c1, c2] of expandHandClassCombos(label, deadCards)) {
      const lo = c1 < c2 ? c1 : c2;
      const hi = c1 < c2 ? c2 : c1;
      const key = (lo << 6) | hi;
      if (!seen.has(key)) {
        seen.add(key);
        combos.push([lo, hi]);
      }
    }
  }
  return combos;
}

/**
 * Exact 1-card hit probability: k / U.
 * NOTE: Hit probability only, NOT win probability or equity (SPEC_V2 R08).
 */
export function exactHitNextCard(outs: number, unseenCards: number): number {
  if (!Number.isInteger(outs) || !Number.isInteger(unseenCards) || unseenCards <= 0) {
    throw new Error(`Invalid outs (${outs}) or unseenCards (${unseenCards})`);
  }
  if (outs < 0 || outs > unseenCards) {
    throw new Error(`Outs (${outs}) must be within [0, ${unseenCards}]`);
  }
  return outs / unseenCards;
}

/**
 * Exact 2-card (flop-to-river) hit probability: 1 - ((U - k)(U - k - 1)) / (U(U - 1)).
 * Assumes seeing both cards without folding on the turn.
 */
export function exactHitTwoCards(outs: number, unseenCards: number): number {
  if (!Number.isInteger(outs) || !Number.isInteger(unseenCards) || unseenCards < 2) {
    throw new Error(`Invalid outs (${outs}) or unseenCards (${unseenCards})`);
  }
  if (outs < 0 || outs > unseenCards) {
    throw new Error(`Outs (${outs}) must be within [0, ${unseenCards}]`);
  }
  if (outs === 0) return 0;
  if (outs >= unseenCards - 1) return 1;
  const missProb = ((unseenCards - outs) * (unseenCards - outs - 1)) / (unseenCards * (unseenCards - 1));
  return 1 - missProb;
}

export function ruleOf2Percent(outs: number): number {
  return 2 * outs;
}

export function ruleOf4RawPercent(outs: number): number {
  return 4 * outs;
}

/**
 * Adjusted Rule of 4 (SPEC_V2 §4.1):
 *   4k% for k <= 8; 4k - (k - 8)% for k > 8.
 * Max error across k in [1, 21] at U=47 is -1.16 pp (at k=14).
 */
export function ruleOf4AdjustedPercent(outs: number): number {
  return outs <= 8 ? 4 * outs : 4 * outs - (outs - 8);
}

export interface DrawOddsSummary {
  readonly outs: number;
  readonly unseenCards: number;
  readonly nextCardProb: number;
  readonly twoCardProb: number | null;
  readonly ruleOf2Pct: number;
  readonly ruleOf4RawPct: number;
  readonly ruleOf4AdjustedPct: number;
  readonly ruleOf2ErrorPp: number;
  readonly ruleOf4RawErrorPp: number | null;
  readonly ruleOf4AdjustedErrorPp: number | null;
}

export function computeDrawOdds(outs: number, unseenCards: number): DrawOddsSummary {
  const nextCardProb = exactHitNextCard(outs, unseenCards);
  const twoCardProb = unseenCards >= 2 ? exactHitTwoCards(outs, unseenCards) : null;
  const r2 = ruleOf2Percent(outs);
  const r4Raw = ruleOf4RawPercent(outs);
  const r4Adj = ruleOf4AdjustedPercent(outs);

  return {
    outs,
    unseenCards,
    nextCardProb,
    twoCardProb,
    ruleOf2Pct: r2,
    ruleOf4RawPct: r4Raw,
    ruleOf4AdjustedPct: r4Adj,
    ruleOf2ErrorPp: r2 - nextCardProb * 100,
    ruleOf4RawErrorPp: twoCardProb !== null ? r4Raw - twoCardProb * 100 : null,
    ruleOf4AdjustedErrorPp: twoCardProb !== null ? r4Adj - twoCardProb * 100 : null,
  };
}

/**
 * Canonical Pot Odds required equity: ReqEq = C / (P_elig + C) (SPEC_V2 D09 / R08).
 * P_elig is the eligible pot BEFORE Hero's incremental call C (excludes Hero's call).
 */
export function requiredEquityToCall(pElig: number, callAmount: number): number {
  if (pElig < 0 || callAmount < 0 || !Number.isFinite(pElig) || !Number.isFinite(callAmount)) {
    throw new Error(`Invalid pot odds inputs: pElig=${pElig}, callAmount=${callAmount}`);
  }
  if (callAmount === 0) return 0;
  return callAmount / (pElig + callAmount);
}

/**
 * Special case: single fully-matched HU bet B = b * P_prior into P_prior (C = B).
 * ReqEq = b / (1 + 2b).
 */
export function requiredEquityForPotFraction(betFractionOfPrior: number): number {
  if (betFractionOfPrior < 0 || !Number.isFinite(betFractionOfPrior)) {
    throw new Error(`Invalid bet fraction: ${betFractionOfPrior}`);
  }
  return betFractionOfPrior / (1 + 2 * betFractionOfPrior);
}

/**
 * Terminal heads-up calling EV (zero rake, zero future betting; fold baseline = 0):
 *   EV_call = equity * (P_elig + C) - C
 */
export function terminalCallEV(equity: number, pElig: number, callAmount: number): number {
  return equity * (pElig + callAmount) - callAmount;
}

/**
 * Terminal pure-bluff break-even fold frequency: alpha = B / (P_prior + B).
 */
export function pureBluffBreakevenAlpha(betSize: number, pPrior: number): number {
  if (betSize < 0 || pPrior < 0 || betSize + pPrior <= 0) {
    throw new Error(`Invalid bluff inputs: betSize=${betSize}, pPrior=${pPrior}`);
  }
  return betSize / (pPrior + betSize);
}

/**
 * Terminal pure-bluff EV: EV = f * P_prior - (1 - f) * B.
 */
export function terminalPureBluffEV(foldProb: number, pPrior: number, betSize: number): number {
  return foldProb * pPrior - (1 - foldProb) * betSize;
}

/**
 * Terminal semi-bluff toy model EV (single caller, zero raises, no future betting):
 *   EV = f * P_prior + (1 - f) * (e * (P_prior + 2B) - B)
 */
export function terminalSemiBluffEV(
  foldProb: number,
  equityWhenCalled: number,
  pPrior: number,
  betSize: number
): number {
  return foldProb * pPrior + (1 - foldProb) * (equityWhenCalled * (pPrior + 2 * betSize) - betSize);
}

/**
 * Simplified conditional additional net winnings W needed to break even on a draw call:
 *   W = C * ((1 - p) / p) - P_elig
 * Strictly conditional on hitting and winning, assuming 0 added losses on misses and no adverse redraws.
 */
export function requiredImpliedWinnings(
  callAmount: number,
  hitProb: number,
  pElig: number
): number {
  if (hitProb <= 0 || hitProb > 1) {
    throw new Error(`hitProb must be in (0, 1], got ${hitProb}`);
  }
  return callAmount * ((1 - hitProb) / hitProb) - pElig;
}

/**
 * Stack-to-Pot Ratio (effective stack / pot).
 */
export function computeSPR(effectiveStack: number, potSize: number): number {
  if (effectiveStack < 0 || potSize <= 0) {
    throw new Error(`Invalid SPR inputs: effectiveStack=${effectiveStack}, potSize=${potSize}`);
  }
  return effectiveStack / potSize;
}

/**
 * Equal-fraction n-street geometric bet size: b = ((1 + 2 * SPR)^(1/n) - 1) / 2.
 * Assumes HU, equal pot fractions, no raises, no rake.
 */
export function geometricBetFraction(spr: number, streetsRemaining: number): number {
  if (spr <= 0 || !Number.isInteger(streetsRemaining) || streetsRemaining < 1) {
    throw new Error(`Invalid geometric sizing inputs: spr=${spr}, streets=${streetsRemaining}`);
  }
  return (Math.pow(1 + 2 * spr, 1 / streetsRemaining) - 1) / 2;
}

export type CardOutClassification =
  | 'dead'
  | 'clean_out'
  | 'dirty_out'
  | 'tie_out'
  | 'miss';

export interface AnalyzedDeckCard {
  readonly card: CardCode;
  readonly classification: CardOutClassification;
  readonly heroCategoryAfter: OracleHandCategory | null;
  readonly villainCategoryAfter: OracleHandCategory | null;
  readonly reasonEn: string;
  readonly reasonZh: string;
}

export interface OutsAnalysisResult {
  readonly unseenCount: number;
  readonly cleanOuts: readonly CardCode[];
  readonly dirtyOuts: readonly CardCode[];
  readonly tieOuts: readonly CardCode[];
  readonly cards: readonly AnalyzedDeckCard[];
}

/**
 * Deterministic 52-card outs analyzer for Interactive Outs & Probability Lab (Widget 4 / M02–M03).
 *
 * When villain is provided (known-hand X-ray / dirty-out teaching mode):
 * - A card is a 'clean_out' if Hero is currently behind/tied and strictly wins after this card.
 * - A card is a 'dirty_out' if it improves Hero's category (e.g., completes Hero's straight or flush),
 *   YET Villain STILL wins (e.g., Villain makes a higher flush, full house, or higher straight).
 * - A card is a 'tie_out' if Hero was behind and now ties Villain.
 *
 * When villain is omitted (unknown-villain structural outs mode):
 * - Classifies cards that strictly improve Hero's hand category above current board+hero category
 *   (or pair an overcard above the highest board card).
 */
export function analyzeNextCardOuts(
  hero: readonly [CardCode, CardCode],
  board: readonly CardCode[],
  villain?: readonly [CardCode, CardCode]
): OutsAnalysisResult {
  if (board.length !== 3 && board.length !== 4) {
    throw new Error(`analyzeNextCardOuts requires 3 (flop) or 4 (turn) board cards, got ${board.length}`);
  }
  const deadList: CardCode[] = [...hero, ...board, ...(villain ?? [])];
  assertValidUniqueCards(deadList, 'analyzeNextCardOuts');
  const deadSet = new Set<CardCode>(deadList);

  const heroNow = evaluateBestFromOracle([...hero, ...board]);
  const villainNow = villain ? evaluateBestFromOracle([...villain, ...board]) : null;
  const highestBoardRank = Math.max(...board.map(cardRankValue));
  const heroRanks = new Set(hero.map(cardRankValue));

  const cleanOuts: CardCode[] = [];
  const dirtyOuts: CardCode[] = [];
  const tieOuts: CardCode[] = [];
  const cards: AnalyzedDeckCard[] = [];

  for (const c of createOrderedDeck()) {
    if (deadSet.has(c)) {
      cards.push({
        card: c,
        classification: 'dead',
        heroCategoryAfter: null,
        villainCategoryAfter: null,
        reasonEn: 'Already visible on board or in a player hand.',
        reasonZh: '已出现在公共牌或手牌中。',
      });
      continue;
    }

    const nextBoard = [...board, c];
    const heroAfter = evaluateBestFromOracle([...hero, ...nextBoard]);

    if (villain && villainNow) {
      const villainAfter = evaluateBestFromOracle([...villain, ...nextBoard]);
      const heroImprovedCategory = heroAfter.category > heroNow.category;
      const heroMadeHigherPair =
        heroAfter.category === OracleHandCategory.OnePair &&
        heroAfter.score > heroNow.score &&
        heroRanks.has(cardRankValue(c));

      if (heroAfter.score > villainAfter.score) {
        if (heroNow.score <= villainNow.score) {
          cleanOuts.push(c);
          cards.push({
            card: c,
            classification: 'clean_out',
            heroCategoryAfter: heroAfter.category,
            villainCategoryAfter: villainAfter.category,
            reasonEn: `Clean out: Hero improves to ${heroAfter.labelEn} and beats Villain's ${villainAfter.labelEn}.`,
            reasonZh: `干净补牌：Hero 形成${heroAfter.labelZh}，击败对手的${villainAfter.labelZh}。`,
          });
        } else {
          cards.push({
            card: c,
            classification: 'miss',
            heroCategoryAfter: heroAfter.category,
            villainCategoryAfter: villainAfter.category,
            reasonEn: `Hero already leads (${heroAfter.labelEn} vs ${villainAfter.labelEn}).`,
            reasonZh: `Hero 原本已领先（${heroAfter.labelZh} 对 ${villainAfter.labelZh}）。`,
          });
        }
      } else if (heroAfter.score === villainAfter.score && heroNow.score < villainNow.score) {
        tieOuts.push(c);
        cards.push({
          card: c,
          classification: 'tie_out',
          heroCategoryAfter: heroAfter.category,
          villainCategoryAfter: villainAfter.category,
          reasonEn: `Split out: Hero ties Villain with ${heroAfter.labelEn}.`,
          reasonZh: `平分补牌：双方同为${heroAfter.labelZh}平分底池。`,
        });
      } else if (heroImprovedCategory || heroMadeHigherPair) {
        dirtyOuts.push(c);
        cards.push({
          card: c,
          classification: 'dirty_out',
          heroCategoryAfter: heroAfter.category,
          villainCategoryAfter: villainAfter.category,
          reasonEn: `Dirty out! Hero improves to ${heroAfter.labelEn}, but Villain upgrades to ${villainAfter.labelEn}.`,
          reasonZh: `脏补牌！Hero 虽然提升为${heroAfter.labelZh}，但对手反超/仍以${villainAfter.labelZh}获胜。`,
        });
      } else {
        cards.push({
          card: c,
          classification: 'miss',
          heroCategoryAfter: heroAfter.category,
          villainCategoryAfter: villainAfter.category,
          reasonEn: `Blank: Villain stays ahead with ${villainAfter.labelEn}.`,
          reasonZh: `无关牌：对手仍以${villainAfter.labelZh}保持领先。`,
        });
      }
    } else {
      // Structural outs without known villain hand
      const improvedCategory = heroAfter.category > heroNow.category;
      const pairedOvercard =
        heroNow.category === OracleHandCategory.HighCard &&
        heroAfter.category === OracleHandCategory.OnePair &&
        heroRanks.has(cardRankValue(c)) &&
        cardRankValue(c) > highestBoardRank;

      if (improvedCategory || pairedOvercard) {
        // Flag board-pairing or 3-flush board cards as caution if Hero didn't make Flush+
        const boardSuits = [0, 0, 0, 0];
        for (const bc of nextBoard) boardSuits[cardSuitIndex(bc)]++;
        const boardHasThreeFlush = boardSuits.some((cnt) => cnt >= 3);
        const boardRankCounts = new Map<number, number>();
        for (const bc of nextBoard) {
          const r = cardRankIndex(bc);
          boardRankCounts.set(r, (boardRankCounts.get(r) ?? 0) + 1);
        }
        const boardPairedByThisCard = (boardRankCounts.get(cardRankIndex(c)) ?? 0) >= 2;
        const heroIsStraightOrLess = heroAfter.category <= OracleHandCategory.Straight;
        const potentiallyDirty =
          (heroAfter.category === OracleHandCategory.Straight && boardHasThreeFlush) ||
          (heroIsStraightOrLess && boardPairedByThisCard && heroAfter.category >= OracleHandCategory.TwoPair);

        if (potentiallyDirty) {
          dirtyOuts.push(c);
          cards.push({
            card: c,
            classification: 'dirty_out',
            heroCategoryAfter: heroAfter.category,
            villainCategoryAfter: null,
            reasonEn: `Potentially dirty out: makes ${heroAfter.labelEn}, but also creates a flush/paired-board threat.`,
            reasonZh: `潜在脏补牌：虽然凑成${heroAfter.labelZh}，但也同时让公共牌出现同花或对子威胁。`,
          });
        } else {
          cleanOuts.push(c);
          cards.push({
            card: c,
            classification: 'clean_out',
            heroCategoryAfter: heroAfter.category,
            villainCategoryAfter: null,
            reasonEn: `Improves Hero to ${heroAfter.labelEn}.`,
            reasonZh: `使 Hero 提升为${heroAfter.labelZh}。`,
          });
        }
      } else {
        cards.push({
          card: c,
          classification: 'miss',
          heroCategoryAfter: heroAfter.category,
          villainCategoryAfter: null,
          reasonEn: `Does not improve Hero's draw (${heroAfter.labelEn}).`,
          reasonZh: `未完成听牌（仍为${heroAfter.labelZh}）。`,
        });
      }
    }
  }

  return {
    unseenCount: 52 - deadSet.size,
    cleanOuts,
    dirtyOuts,
    tieOuts,
    cards,
  };
}

/**
 * Exact Malmuth-Harville Independent Chip Model (ICM) equity calculation (A01 Elective).
 * Maps positive integer chip stacks and prize-pool payouts to exact prize-money equity per player.
 * Explicitly a mathematical approximation assuming equal skill and ignoring positional/blind-level effects.
 */
export function computeIcmEquity(
  stacks: readonly number[],
  payouts: readonly number[]
): number[] {
  if (stacks.length === 0) {
    throw new Error('computeIcmEquity requires at least one stack');
  }
  if (stacks.length > 10) {
    throw new Error('Exact recursive ICM supports at most 10 players');
  }
  for (const s of stacks) {
    if (!Number.isFinite(s) || s < 0) {
      throw new Error(`Invalid stack for ICM: ${s}`);
    }
  }
  const totalChips = stacks.reduce((sum, s) => sum + s, 0);
  if (totalChips <= 0) {
    throw new Error('Total chips must be positive for ICM');
  }

  const paidPlaces = Math.min(payouts.length, stacks.filter((s) => s > 0).length);
  const equities = new Array<number>(stacks.length).fill(0);

  function recurse(
    remainingMask: number,
    remainingChips: number,
    placeIndex: number,
    probSoFar: number
  ): void {
    if (placeIndex >= paidPlaces || remainingChips <= 0 || probSoFar === 0) return;
    const prize = payouts[placeIndex] ?? 0;

    for (let i = 0; i < stacks.length; i++) {
      if ((remainingMask & (1 << i)) === 0 || stacks[i] <= 0) continue;
      const winPlaceProb = probSoFar * (stacks[i] / remainingChips);
      equities[i] += winPlaceProb * prize;
      if (placeIndex + 1 < paidPlaces) {
        recurse(
          remainingMask ^ (1 << i),
          remainingChips - stacks[i],
          placeIndex + 1,
          winPlaceProb
        );
      }
    }
  }

  let initialMask = 0;
  for (let i = 0; i < stacks.length; i++) {
    if (stacks[i] > 0) initialMask |= 1 << i;
  }
  recurse(initialMask, totalChips, 0, 1);
  return equities;
}

/**
 * Minimum Defense Frequency (MDF) benchmark for a terminal polarized river toy model (A02 Elective):
 *   MDF = P_prior / (P_prior + B) = 1 - alpha.
 * Caveat: Strictly applies to a polarized river bet vs. bluff-catchers; NOT a universal early-street rule.
 */
export function computeMdf(potBeforeBet: number, betAmount: number): number {
  if (potBeforeBet < 0 || betAmount <= 0) {
    throw new Error(`Invalid MDF inputs: potBeforeBet=${potBeforeBet}, betAmount=${betAmount}`);
  }
  return potBeforeBet / (potBeforeBet + betAmount);
}
