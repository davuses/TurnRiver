import {
  type CardCode,
  assertValidUniqueCards,
  cardCodeToCard,
  cardRankValue,
  cardSuitIndex,
} from './cards';
import { evaluateHand as evaluateLegacyHand } from '../poker/evaluator';

/**
 * 9 structural 5-card hand categories (SPEC_V2 D08).
 * Royal Flush is the Ace-high Straight Flush (top rank within StraightFlush).
 */
export enum OracleHandCategory {
  HighCard = 0,
  OnePair = 1,
  TwoPair = 2,
  ThreeOfAKind = 3,
  Straight = 4,
  Flush = 5,
  FullHouse = 6,
  FourOfAKind = 7,
  StraightFlush = 8,
}

export interface OracleHandEvaluation {
  readonly category: OracleHandCategory;
  /** Strictly monotonic integer score (higher = stronger; bijective with 7,462 5-card rank classes). */
  readonly score: number;
  readonly tiebreakers: readonly number[];
  readonly bestFive: readonly CardCode[];
  readonly isRoyalFlush: boolean;
  readonly labelEn: string;
  readonly labelZh: string;
}

export interface TwoHandComparison {
  readonly hero: OracleHandEvaluation;
  readonly villain: OracleHandEvaluation;
  readonly heroAllBestSubsets: readonly (readonly CardCode[])[];
  readonly villainAllBestSubsets: readonly (readonly CardCode[])[];
  readonly winner: 'hero' | 'villain' | 'split';
  /** Rank value (2..14) that breaks a same-category tie, or null if categories differ or split. */
  readonly decidingRankValue: number | null;
  readonly decidingCardCodes: readonly CardCode[];
  readonly heroUsesHoleCount: number;
  readonly villainUsesHoleCount: number;
  readonly boardPlaysHero: boolean;
  readonly boardPlaysVillain: boolean;
  readonly explanationEn: string;
  readonly explanationZh: string;
}

const RANK_SINGULAR_EN: Record<number, string> = {
  14: 'Ace',
  13: 'King',
  12: 'Queen',
  11: 'Jack',
  10: 'Ten',
  9: 'Nine',
  8: 'Eight',
  7: 'Seven',
  6: 'Six',
  5: 'Five',
  4: 'Four',
  3: 'Three',
  2: 'Two',
};

const RANK_PLURAL_EN: Record<number, string> = {
  14: 'Aces',
  13: 'Kings',
  12: 'Queens',
  11: 'Jacks',
  10: 'Tens',
  9: 'Nines',
  8: 'Eights',
  7: 'Sevens',
  6: 'Sixes',
  5: 'Fives',
  4: 'Fours',
  3: 'Threes',
  2: 'Twos',
};

const RANK_SHORT_ZH: Record<number, string> = {
  14: 'A',
  13: 'K',
  12: 'Q',
  11: 'J',
  10: '10',
  9: '9',
  8: '8',
  7: '7',
  6: '6',
  5: '5',
  4: '4',
  3: '3',
  2: '2',
};

const CATEGORY_NAME_EN: Record<OracleHandCategory, string> = {
  [OracleHandCategory.HighCard]: 'High Card',
  [OracleHandCategory.OnePair]: 'One Pair',
  [OracleHandCategory.TwoPair]: 'Two Pair',
  [OracleHandCategory.ThreeOfAKind]: 'Three of a Kind',
  [OracleHandCategory.Straight]: 'Straight',
  [OracleHandCategory.Flush]: 'Flush',
  [OracleHandCategory.FullHouse]: 'Full House',
  [OracleHandCategory.FourOfAKind]: 'Four of a Kind',
  [OracleHandCategory.StraightFlush]: 'Straight Flush',
};

const CATEGORY_NAME_ZH: Record<OracleHandCategory, string> = {
  [OracleHandCategory.HighCard]: '高牌',
  [OracleHandCategory.OnePair]: '一对',
  [OracleHandCategory.TwoPair]: '两对',
  [OracleHandCategory.ThreeOfAKind]: '三条',
  [OracleHandCategory.Straight]: '顺子',
  [OracleHandCategory.Flush]: '同花',
  [OracleHandCategory.FullHouse]: '葫芦',
  [OracleHandCategory.FourOfAKind]: '四条',
  [OracleHandCategory.StraightFlush]: '同花顺',
};

function packScore(category: OracleHandCategory, t: readonly number[]): number {
  return (
    (category << 20) |
    ((t[0] ?? 0) << 16) |
    ((t[1] ?? 0) << 12) |
    ((t[2] ?? 0) << 8) |
    ((t[3] ?? 0) << 4) |
    (t[4] ?? 0)
  );
}

/**
 * Fast allocation-minimal score-only 5-card reference evaluator used for exhaustive
 * 2,598,960 enumeration and 7-card C(7,5)=21 differential cross-checking.
 * Assumes 5 distinct valid CardCodes in 0..51.
 */
export function evaluateFiveScoreUnchecked(
  c0: CardCode,
  c1: CardCode,
  c2: CardCode,
  c3: CardCode,
  c4: CardCode
): number {
  const s0 = c0 & 3;
  const isFlush = s0 === (c1 & 3) && s0 === (c2 & 3) && s0 === (c3 & 3) && s0 === (c4 & 3);

  const r0 = (c0 >> 2) + 2;
  const r1 = (c1 >> 2) + 2;
  const r2 = (c2 >> 2) + 2;
  const r3 = (c3 >> 2) + 2;
  const r4 = (c4 >> 2) + 2;

  // Sort 5 ranks descending via fixed 9-comparator sorting network (zero allocations)
  let a = r0, b = r1, c = r2, d = r3, e = r4, tmp: number;
  if (a < b) { tmp = a; a = b; b = tmp; }
  if (d < e) { tmp = d; d = e; e = tmp; }
  if (c < e) { tmp = c; c = e; e = tmp; }
  if (c < d) { tmp = c; c = d; d = tmp; }
  if (a < d) { tmp = a; a = d; d = tmp; }
  if (a < c) { tmp = a; a = c; c = tmp; }
  if (b < e) { tmp = b; b = e; e = tmp; }
  if (b < d) { tmp = b; b = d; d = tmp; }
  if (b < c) { tmp = b; b = c; c = tmp; }

  const allDistinct = a > b && b > c && c > d && d > e;
  if (allDistinct) {
    let straightHigh = 0;
    if (a - e === 4) {
      straightHigh = a;
    } else if (a === 14 && b === 5 && c === 4 && d === 3 && e === 2) {
      straightHigh = 5; // Ace-low wheel straight (A-2-3-4-5)
    }

    if (isFlush && straightHigh > 0) {
      return (OracleHandCategory.StraightFlush << 20) | (straightHigh << 16);
    }
    if (isFlush) {
      return (
        (OracleHandCategory.Flush << 20) |
        (a << 16) |
        (b << 12) |
        (c << 8) |
        (d << 4) |
        e
      );
    }
    if (straightHigh > 0) {
      return (OracleHandCategory.Straight << 20) | (straightHigh << 16);
    }
    return (
      (OracleHandCategory.HighCard << 20) |
      (a << 16) |
      (b << 12) |
      (c << 8) |
      (d << 4) |
      e
    );
  }

  // At least one duplicate rank => cannot be Flush or Straight in a standard 52-card deck.
  // Because a >= b >= c >= d >= e, equal ranks are contiguous!
  // Four of a Kind: (a=b=c=d, e) or (a, b=c=d=e)
  if (a === d) {
    return (OracleHandCategory.FourOfAKind << 20) | (a << 16) | (e << 12);
  }
  if (b === e) {
    return (OracleHandCategory.FourOfAKind << 20) | (b << 16) | (a << 12);
  }

  // Full House: (a=b=c, d=e) or (a=b, c=d=e)
  if (a === c && d === e) {
    return (OracleHandCategory.FullHouse << 20) | (a << 16) | (d << 12);
  }
  if (a === b && c === e) {
    return (OracleHandCategory.FullHouse << 20) | (c << 16) | (a << 12);
  }

  // Three of a Kind: (a=b=c, d, e) or (a, b=c=d, e) or (a, b, c=d=e)
  if (a === c) {
    return (OracleHandCategory.ThreeOfAKind << 20) | (a << 16) | (d << 12) | (e << 8);
  }
  if (b === d) {
    return (OracleHandCategory.ThreeOfAKind << 20) | (b << 16) | (a << 12) | (e << 8);
  }
  if (c === e) {
    return (OracleHandCategory.ThreeOfAKind << 20) | (c << 16) | (a << 12) | (b << 8);
  }

  // Two Pair: (a=b, c=d, e) or (a=b, c, d=e) or (a, b=c, d=e)
  if (a === b && c === d) {
    return (OracleHandCategory.TwoPair << 20) | (a << 16) | (c << 12) | (e << 8);
  }
  if (a === b && d === e) {
    return (OracleHandCategory.TwoPair << 20) | (a << 16) | (d << 12) | (c << 8);
  }
  if (b === c && d === e) {
    return (OracleHandCategory.TwoPair << 20) | (b << 16) | (d << 12) | (a << 8);
  }

  // One Pair: (a=b,c,d,e), (a,b=c,d,e), (a,b,c=d,e), (a,b,c,d=e)
  if (a === b) {
    return (OracleHandCategory.OnePair << 20) | (a << 16) | (c << 12) | (d << 8) | (e << 4);
  }
  if (b === c) {
    return (OracleHandCategory.OnePair << 20) | (b << 16) | (a << 12) | (d << 8) | (e << 4);
  }
  if (c === d) {
    return (OracleHandCategory.OnePair << 20) | (c << 16) | (a << 12) | (b << 8) | (e << 4);
  }
  // d === e
  return (OracleHandCategory.OnePair << 20) | (d << 16) | (a << 12) | (b << 8) | (c << 4);
}

/**
 * Full descriptive 5-card reference evaluator (validates uniqueness & length === 5).
 */
export function evaluateFiveReference(cards: readonly CardCode[]): OracleHandEvaluation {
  if (cards.length !== 5) {
    throw new Error(`evaluateFiveReference requires exactly 5 cards, received ${cards.length}`);
  }
  assertValidUniqueCards(cards, 'evaluateFiveReference');

  const score = evaluateFiveScoreUnchecked(cards[0], cards[1], cards[2], cards[3], cards[4]);
  const category = (score >> 20) as OracleHandCategory;

  const t0 = (score >> 16) & 0xf;
  const t1 = (score >> 12) & 0xf;
  const t2 = (score >> 8) & 0xf;
  const t3 = (score >> 4) & 0xf;
  const t4 = score & 0xf;

  // Order the 5 cards canonically (by group rank priority, descending)
  const ordered = [...cards].sort((x, y) => {
    const rx = cardRankValue(x);
    const ry = cardRankValue(y);
    if (ry !== rx) return ry - rx;
    return cardSuitIndex(x) - cardSuitIndex(y);
  });

  switch (category) {
    case OracleHandCategory.StraightFlush: {
      const isRoyal = t0 === 14;
      const bestFive =
        t0 === 5
          ? [5, 4, 3, 2, 14].map((rv) => ordered.find((c) => cardRankValue(c) === rv)!)
          : ordered;
      return {
        category,
        score,
        tiebreakers: [t0],
        bestFive,
        isRoyalFlush: isRoyal,
        labelEn: isRoyal
          ? 'Royal Flush (Ace-high Straight Flush)'
          : `Straight Flush, ${RANK_SINGULAR_EN[t0]}-high`,
        labelZh: isRoyal ? '皇家同花顺（A高同花顺）' : `同花顺（${RANK_SHORT_ZH[t0]}高）`,
      };
    }
    case OracleHandCategory.FourOfAKind: {
      const quads = ordered.filter((c) => cardRankValue(c) === t0);
      const kicker = ordered.filter((c) => cardRankValue(c) === t1);
      return {
        category,
        score,
        tiebreakers: [t0, t1],
        bestFive: [...quads, ...kicker],
        isRoyalFlush: false,
        labelEn: `Four of a Kind, ${RANK_PLURAL_EN[t0]}`,
        labelZh: `四条 ${RANK_SHORT_ZH[t0]}`,
      };
    }
    case OracleHandCategory.FullHouse: {
      const trips = ordered.filter((c) => cardRankValue(c) === t0);
      const pair = ordered.filter((c) => cardRankValue(c) === t1);
      return {
        category,
        score,
        tiebreakers: [t0, t1],
        bestFive: [...trips, ...pair],
        isRoyalFlush: false,
        labelEn: `Full House, ${RANK_PLURAL_EN[t0]} full of ${RANK_PLURAL_EN[t1]}`,
        labelZh: `葫芦（${RANK_SHORT_ZH[t0]}带${RANK_SHORT_ZH[t1]}）`,
      };
    }
    case OracleHandCategory.Flush:
      return {
        category,
        score,
        tiebreakers: [t0, t1, t2, t3, t4],
        bestFive: ordered,
        isRoyalFlush: false,
        labelEn: `Flush, ${RANK_SINGULAR_EN[t0]}-high`,
        labelZh: `同花（${RANK_SHORT_ZH[t0]}高）`,
      };
    case OracleHandCategory.Straight: {
      const bestFive =
        t0 === 5
          ? [5, 4, 3, 2, 14].map((rv) => ordered.find((c) => cardRankValue(c) === rv)!)
          : ordered;
      return {
        category,
        score,
        tiebreakers: [t0],
        bestFive,
        isRoyalFlush: false,
        labelEn: `Straight, ${RANK_SINGULAR_EN[t0]}-high`,
        labelZh: `顺子（${RANK_SHORT_ZH[t0]}高）`,
      };
    }
    case OracleHandCategory.ThreeOfAKind: {
      const trips = ordered.filter((c) => cardRankValue(c) === t0);
      const kickers = ordered.filter((c) => cardRankValue(c) !== t0);
      return {
        category,
        score,
        tiebreakers: [t0, t1, t2],
        bestFive: [...trips, ...kickers],
        isRoyalFlush: false,
        labelEn: `Three of a Kind, ${RANK_PLURAL_EN[t0]}`,
        labelZh: `三条 ${RANK_SHORT_ZH[t0]}`,
      };
    }
    case OracleHandCategory.TwoPair: {
      const hi = ordered.filter((c) => cardRankValue(c) === t0);
      const lo = ordered.filter((c) => cardRankValue(c) === t1);
      const kicker = ordered.filter((c) => cardRankValue(c) === t2);
      return {
        category,
        score,
        tiebreakers: [t0, t1, t2],
        bestFive: [...hi, ...lo, ...kicker],
        isRoyalFlush: false,
        labelEn: `Two Pair, ${RANK_PLURAL_EN[t0]} & ${RANK_PLURAL_EN[t1]}`,
        labelZh: `两对（${RANK_SHORT_ZH[t0]}和${RANK_SHORT_ZH[t1]}）`,
      };
    }
    case OracleHandCategory.OnePair: {
      const pair = ordered.filter((c) => cardRankValue(c) === t0);
      const kickers = ordered.filter((c) => cardRankValue(c) !== t0);
      return {
        category,
        score,
        tiebreakers: [t0, t1, t2, t3],
        bestFive: [...pair, ...kickers],
        isRoyalFlush: false,
        labelEn: `Pair of ${RANK_PLURAL_EN[t0]}`,
        labelZh: `一对 ${RANK_SHORT_ZH[t0]}`,
      };
    }
    default:
      return {
        category: OracleHandCategory.HighCard,
        score,
        tiebreakers: [t0, t1, t2, t3, t4],
        bestFive: ordered,
        isRoyalFlush: false,
        labelEn: `${RANK_SINGULAR_EN[t0]}-high`,
        labelZh: `${RANK_SHORT_ZH[t0]}高牌`,
      };
  }
}

/**
 * Evaluates best 5-card hand from 5, 6, or 7 cards by checking all C(n, 5) subsets directly
 * against evaluateFiveScoreUnchecked (independent oracle — max of 21 five-card evals for 7 cards).
 */
export function evaluateBestFromOracle(cards: readonly CardCode[]): OracleHandEvaluation {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`evaluateBestFromOracle requires 5..7 cards, received ${cards.length}`);
  }
  assertValidUniqueCards(cards, 'evaluateBestFromOracle');

  const n = cards.length;
  let bestScore = -1;
  let bestSubset: [CardCode, CardCode, CardCode, CardCode, CardCode] = [
    cards[0],
    cards[1],
    cards[2],
    cards[3],
    cards[4],
  ];

  for (let i = 0; i < n - 4; i++) {
    for (let j = i + 1; j < n - 3; j++) {
      for (let k = j + 1; k < n - 2; k++) {
        for (let l = k + 1; l < n - 1; l++) {
          for (let m = l + 1; m < n; m++) {
            const sc = evaluateFiveScoreUnchecked(cards[i], cards[j], cards[k], cards[l], cards[m]);
            if (sc > bestScore) {
              bestScore = sc;
              bestSubset = [cards[i], cards[j], cards[k], cards[l], cards[m]];
            }
          }
        }
      }
    }
  }

  return evaluateFiveReference(bestSubset);
}

/**
 * Returns ALL equally ranked best 5-card subsets from 5..7 cards (e.g., when multiple suits
 * of the same kicker or straight rank form identical best hands — SPEC_V2 F03).
 */
export function findAllBestFiveSubsets(cards: readonly CardCode[]): CardCode[][] {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`findAllBestFiveSubsets requires 5..7 cards, received ${cards.length}`);
  }
  assertValidUniqueCards(cards, 'findAllBestFiveSubsets');

  const n = cards.length;
  let bestScore = -1;
  let winners: CardCode[][] = [];

  for (let i = 0; i < n - 4; i++) {
    for (let j = i + 1; j < n - 3; j++) {
      for (let k = j + 1; k < n - 2; k++) {
        for (let l = k + 1; l < n - 1; l++) {
          for (let m = l + 1; m < n; m++) {
            const sc = evaluateFiveScoreUnchecked(cards[i], cards[j], cards[k], cards[l], cards[m]);
            if (sc > bestScore) {
              bestScore = sc;
              winners = [[cards[i], cards[j], cards[k], cards[l], cards[m]]];
            } else if (sc === bestScore) {
              winners.push([cards[i], cards[j], cards[k], cards[l], cards[m]]);
            }
          }
        }
      }
    }
  }

  return winners;
}

export function compareHands(aCards: readonly CardCode[], bCards: readonly CardCode[]): -1 | 0 | 1 {
  const a = evaluateBestFromOracle(aCards).score;
  const b = evaluateBestFromOracle(bCards).score;
  if (a > b) return 1;
  if (a < b) return -1;
  return 0;
}

/**
 * Full two-player Hold'em comparison with exact best-5 subsets, deciding kicker/rank diff,
 * board-plays detection, and bilingual explanation (SPEC_V2 Milestone 0 comparator).
 */
export function compareTwoHoldemHands(
  heroHole: readonly [CardCode, CardCode],
  villainHole: readonly [CardCode, CardCode],
  board: readonly CardCode[]
): TwoHandComparison {
  if (board.length !== 5) {
    throw new Error(`compareTwoHoldemHands requires 5 board cards, received ${board.length}`);
  }
  assertValidUniqueCards([...heroHole, ...villainHole, ...board], 'compareTwoHoldemHands');

  const heroPool = [...heroHole, ...board];
  const villainPool = [...villainHole, ...board];
  const hero = evaluateBestFromOracle(heroPool);
  const villain = evaluateBestFromOracle(villainPool);
  const boardOnly = evaluateFiveReference(board);

  const heroAllBestSubsets = findAllBestFiveSubsets(heroPool);
  const villainAllBestSubsets = findAllBestFiveSubsets(villainPool);

  const boardPlaysHero = hero.score === boardOnly.score;
  const boardPlaysVillain = villain.score === boardOnly.score;

  // Prefer the best-5 subset that uses the fewest hole cards when board plays, or canonical bestFive otherwise.
  const holeSetHero = new Set<CardCode>(heroHole);
  const holeSetVillain = new Set<CardCode>(villainHole);
  const heroUsesHoleCount = boardPlaysHero
    ? 0
    : hero.bestFive.filter((c) => holeSetHero.has(c)).length;
  const villainUsesHoleCount = boardPlaysVillain
    ? 0
    : villain.bestFive.filter((c) => holeSetVillain.has(c)).length;

  const winner: 'hero' | 'villain' | 'split' =
    hero.score > villain.score ? 'hero' : villain.score > hero.score ? 'villain' : 'split';

  let decidingRankValue: number | null = null;
  const decidingSet = new Set<CardCode>();
  let explanationEn: string;
  let explanationZh: string;

  if (winner === 'split') {
    if (boardPlaysHero && boardPlaysVillain) {
      explanationEn = `Split pot — the 5-card board plays for both players (${hero.labelEn}); neither player's hole cards improve the board.`;
      explanationZh = `平分底池——双方都直接打公共牌面（${hero.labelZh}），手牌均未提升最佳 5 张。`;
    } else {
      explanationEn = `Split pot — both players form the exact same 5-card hand value (${hero.labelEn}). Suits never break ties in Hold'em.`;
      explanationZh = `平分底池——双方组成完全相同大小的最佳 5 张（${hero.labelZh}）。德州扑克中花色不分大小。`;
    }
  } else {
    const winSide = winner === 'hero' ? hero : villain;
    const loseSide = winner === 'hero' ? villain : hero;
    const winLabelEn = winner === 'hero' ? 'Player A' : 'Player B';
    const winLabelZh = winner === 'hero' ? '玩家 A' : '玩家 B';

    if (hero.category !== villain.category) {
      const winHole = winner === 'hero' ? heroHole : villainHole;
      const winBestSet = new Set(winSide.bestFive);
      for (const c of winHole) {
        if (winBestSet.has(c)) decidingSet.add(c);
      }
      if (decidingSet.size === 0) {
        for (const c of winSide.bestFive) decidingSet.add(c);
      }
      explanationEn = `${winLabelEn} wins: ${winSide.labelEn} (${CATEGORY_NAME_EN[winSide.category]}) beats ${loseSide.labelEn} (${CATEGORY_NAME_EN[loseSide.category]}).`;
      explanationZh = `${winLabelZh}获胜：${winSide.labelZh}（${CATEGORY_NAME_ZH[winSide.category]}）大于${loseSide.labelZh}（${CATEGORY_NAME_ZH[loseSide.category]}）。`;
    } else {
      // Same hand category — locate the first tiebreaker index that differs
      const maxLen = Math.max(hero.tiebreakers.length, villain.tiebreakers.length);
      let diffIdx = -1;
      for (let i = 0; i < maxLen; i++) {
        if ((hero.tiebreakers[i] ?? 0) !== (villain.tiebreakers[i] ?? 0)) {
          diffIdx = i;
          break;
        }
      }
      const winVal = diffIdx >= 0 ? winSide.tiebreakers[diffIdx] : winSide.tiebreakers[0];
      const loseVal = diffIdx >= 0 ? loseSide.tiebreakers[diffIdx] : loseSide.tiebreakers[0];
      decidingRankValue = winVal;

      for (const c of winSide.bestFive) {
        if (cardRankValue(c) === winVal) decidingSet.add(c);
      }
      for (const c of loseSide.bestFive) {
        if (cardRankValue(c) === loseVal) decidingSet.add(c);
      }

      const isKickerBreak =
        (winSide.category === OracleHandCategory.OnePair && diffIdx >= 1) ||
        (winSide.category === OracleHandCategory.TwoPair && diffIdx === 2) ||
        (winSide.category === OracleHandCategory.ThreeOfAKind && diffIdx >= 1) ||
        (winSide.category === OracleHandCategory.FourOfAKind && diffIdx === 1);

      if (isKickerBreak) {
        explanationEn = `${winLabelEn} wins on kicker: both hold ${winSide.labelEn}, but ${RANK_SINGULAR_EN[winVal]} kicker outranks ${RANK_SINGULAR_EN[loseVal]}.`;
        explanationZh = `${winLabelZh}凭踢脚获胜：双方同为${winSide.labelZh}，但 ${RANK_SHORT_ZH[winVal]} 踢脚大于 ${RANK_SHORT_ZH[loseVal]}。`;
      } else {
        explanationEn = `${winLabelEn} wins within ${CATEGORY_NAME_EN[winSide.category]}: ${winSide.labelEn} outranks ${loseSide.labelEn} (${RANK_SINGULAR_EN[winVal]} > ${RANK_SINGULAR_EN[loseVal]}).`;
        explanationZh = `${winLabelZh}在同牌型（${CATEGORY_NAME_ZH[winSide.category]}）中获胜：${winSide.labelZh}大于${loseSide.labelZh}（${RANK_SHORT_ZH[winVal]} > ${RANK_SHORT_ZH[loseVal]}）。`;
      }
    }
  }

  return {
    hero,
    villain,
    heroAllBestSubsets,
    villainAllBestSubsets,
    winner,
    decidingRankValue,
    decidingCardCodes: Array.from(decidingSet),
    heroUsesHoleCount,
    villainUsesHoleCount,
    boardPlaysHero,
    boardPlaysVillain,
    explanationEn,
    explanationZh,
  };
}

/**
 * Stateless HandEvaluator adapter interface (SPEC_V2 REQ-EVAL-01 / UD-04).
 */
export interface HandEvaluatorAdapter {
  readonly id: string;
  evaluateScore(cards: readonly CardCode[]): number;
  evaluateCategory(cards: readonly CardCode[]): OracleHandCategory;
}

export const oracleEvaluatorAdapter: HandEvaluatorAdapter = {
  id: 'oracle-c-n-5-ts',
  evaluateScore(cards) {
    return evaluateBestFromOracle(cards).score;
  },
  evaluateCategory(cards) {
    return evaluateBestFromOracle(cards).category;
  },
};

/**
 * Bridges TurnRiver's existing src/poker/evaluator.ts into the SPEC_V2 adapter contract
 * so TST-01 can differentially audit it against the independent oracle (UD-04).
 */
export const legacyEvaluatorAdapter: HandEvaluatorAdapter = {
  id: 'turnriver-legacy-evaluator-ts',
  evaluateScore(cards) {
    const res = evaluateLegacyHand(cards.map(cardCodeToCard));
    return packScore(res.category as unknown as OracleHandCategory, res.tiebreakers);
  },
  evaluateCategory(cards) {
    const res = evaluateLegacyHand(cards.map(cardCodeToCard));
    return res.category as unknown as OracleHandCategory;
  },
};
