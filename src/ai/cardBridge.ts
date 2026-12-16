import {
  cardCodeToCard,
  cardToCardCode,
  type CardCode,
} from '../domain/cards';
import { evaluateSevenScoreFast } from '../domain/equity';
import { evaluateHand, HandCategory } from '../poker/evaluator';
import type { Card } from '../poker/types';

export { cardCodeToCard, cardToCardCode };

export function cardsToCardCodes(cards: readonly Card[]): CardCode[] {
  const out = new Array<CardCode>(cards.length);
  for (let i = 0; i < cards.length; i++) {
    out[i] = cardToCardCode(cards[i]);
  }
  return out;
}

export function cardCodesToCards(codes: readonly CardCode[]): Card[] {
  const out = new Array<Card>(codes.length);
  for (let i = 0; i < codes.length; i++) {
    out[i] = cardCodeToCard(codes[i]);
  }
  return out;
}

export function holeCardsToCodes(hole: readonly [Card, Card]): readonly [CardCode, CardCode] {
  return [cardToCardCode(hole[0]), cardToCardCode(hole[1])];
}

/**
 * Evaluates a 7-card poker hand (using `src/poker/types.ts` Card objects)
 * via the fast zero-allocation bitmask evaluator in `src/domain/equity.ts`.
 */
export function evaluateSevenCardsFastFromPoker(cards: readonly Card[]): number {
  if (cards.length !== 7) {
    throw new Error(`Expected exactly 7 cards, got ${cards.length}`);
  }
  return evaluateSevenScoreFast(
    cardToCardCode(cards[0]),
    cardToCardCode(cards[1]),
    cardToCardCode(cards[2]),
    cardToCardCode(cards[3]),
    cardToCardCode(cards[4]),
    cardToCardCode(cards[5]),
    cardToCardCode(cards[6])
  );
}

/**
 * Extracts the HandCategory (0..8) from an evaluateSevenScoreFast integer score.
 */
export function handCategoryFromFastScore(fastScore: number): HandCategory {
  return (fastScore >> 20) as HandCategory;
}

/**
 * Compares two 7-card hands under both `src/poker/evaluator.ts` and
 * `src/domain/equity.ts` bitmask evaluator. Returns true iff ordering matches.
 */
export function verifyEvaluatorEquivalence(
  handA: readonly Card[],
  handB: readonly Card[]
): { equal: boolean; pokerCmp: number; domainCmp: number } {
  const pA = evaluateHand([...handA]);
  const pB = evaluateHand([...handB]);
  const pokerCmp = Math.sign(pA.score - pB.score);

  const dA = evaluateSevenCardsFastFromPoker(handA);
  const dB = evaluateSevenCardsFastFromPoker(handB);
  const domainCmp = Math.sign(dA - dB);

  return {
    equal: pokerCmp === domainCmp,
    pokerCmp,
    domainCmp,
  };
}
