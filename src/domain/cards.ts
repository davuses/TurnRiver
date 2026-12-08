import type { Card, Rank, Suit } from '../poker/types';

/**
 * Bit-packed card code in 0..51:
 *   code = (rankIndex << 2) | suitIndex
 *   rankIndex: 0='2' .. 7='9', 8='T', 9='J', 10='Q', 11='K', 12='A'
 *   suitIndex: 0='s', 1='h', 2='d', 3='c' (suits are equal in NLHE ranking)
 */
export type CardCode = number;

export const RANK_CHARS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] as const;
export const SUIT_CHARS = ['s', 'h', 'd', 'c'] as const;

export const SUIT_SYMBOLS: Record<Suit, string> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
};

const RANK_INDEX_MAP: Record<string, number> = {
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

const SUIT_INDEX_MAP: Record<string, number> = {
  s: 0,
  h: 1,
  d: 2,
  c: 3,
};

const RANK_NAME_EN: readonly string[] = [
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Jack',
  'Queen',
  'King',
  'Ace',
];

const SUIT_NAME_EN: readonly string[] = ['spades', 'hearts', 'diamonds', 'clubs'];
const SUIT_NAME_ZH: readonly string[] = ['黑桃', '红桃', '方块', '梅花'];

export function isValidCardCode(code: number): boolean {
  return Number.isInteger(code) && code >= 0 && code < 52;
}

export function encodeCard(rankIndex: number, suitIndex: number): CardCode {
  if (!Number.isInteger(rankIndex) || rankIndex < 0 || rankIndex > 12) {
    throw new Error(`Invalid rankIndex: ${rankIndex}`);
  }
  if (!Number.isInteger(suitIndex) || suitIndex < 0 || suitIndex > 3) {
    throw new Error(`Invalid suitIndex: ${suitIndex}`);
  }
  return (rankIndex << 2) | suitIndex;
}

export function cardRankIndex(code: CardCode): number {
  return code >> 2;
}

/** Numeric rank value in 2..14 (2='2' .. 14='A'). */
export function cardRankValue(code: CardCode): number {
  return (code >> 2) + 2;
}

export function cardSuitIndex(code: CardCode): number {
  return code & 3;
}

export function cardRankChar(code: CardCode): Rank {
  return RANK_CHARS[code >> 2];
}

export function cardSuitChar(code: CardCode): Suit {
  return SUIT_CHARS[code & 3];
}

export function formatCardCode(code: CardCode): string {
  if (!isValidCardCode(code)) {
    throw new Error(`Invalid CardCode: ${code}`);
  }
  return `${RANK_CHARS[code >> 2]}${SUIT_CHARS[code & 3]}`;
}

export function parseCardCode(text: string): CardCode {
  if (typeof text !== 'string' || text.length !== 2) {
    throw new Error(`Invalid card string: "${text}"`);
  }
  const r = RANK_INDEX_MAP[text[0].toUpperCase()];
  const s = SUIT_INDEX_MAP[text[1].toLowerCase()];
  if (r === undefined || s === undefined) {
    throw new Error(`Invalid card string: "${text}"`);
  }
  return (r << 2) | s;
}

export function parseCardCodes(list: readonly string[]): CardCode[] {
  return list.map(parseCardCode);
}

export function cardCodeToCard(code: CardCode): Card {
  if (!isValidCardCode(code)) {
    throw new Error(`Invalid CardCode: ${code}`);
  }
  return {
    rank: RANK_CHARS[code >> 2],
    suit: SUIT_CHARS[code & 3],
  };
}

export function cardToCardCode(card: Card): CardCode {
  const r = RANK_INDEX_MAP[card.rank];
  const s = SUIT_INDEX_MAP[card.suit];
  if (r === undefined || s === undefined) {
    throw new Error(`Invalid Card: ${JSON.stringify(card)}`);
  }
  return (r << 2) | s;
}

/** Creates an ordered canonical 52-card deck [0..51]. */
export function createOrderedDeck(): CardCode[] {
  const deck: CardCode[] = new Array(52);
  for (let i = 0; i < 52; i++) {
    deck[i] = i;
  }
  return deck;
}

/** Validates that every code is in 0..51 and pairwise distinct. */
export function assertValidUniqueCards(cards: readonly CardCode[], context = 'cards'): void {
  let seenLo = 0;
  let seenHi = 0;
  for (let i = 0; i < cards.length; i++) {
    const code = cards[i];
    if (!isValidCardCode(code)) {
      throw new Error(`Invalid CardCode ${code} in ${context}`);
    }
    if (code < 30) {
      const bit = 1 << code;
      if ((seenLo & bit) !== 0) {
        throw new Error(`Duplicate card ${formatCardCode(code)} in ${context}`);
      }
      seenLo |= bit;
    } else {
      const bit = 1 << (code - 30);
      if ((seenHi & bit) !== 0) {
        throw new Error(`Duplicate card ${formatCardCode(code)} in ${context}`);
      }
      seenHi |= bit;
    }
  }
}

export function cardAccessibleName(code: CardCode, locale: 'en' | 'zh-CN' = 'en'): string {
  if (!isValidCardCode(code)) {
    throw new Error(`Invalid CardCode: ${code}`);
  }
  const rIdx = code >> 2;
  const sIdx = code & 3;
  if (locale === 'zh-CN') {
    const rankLabel = RANK_CHARS[rIdx] === 'T' ? '10' : RANK_CHARS[rIdx];
    return `${SUIT_NAME_ZH[sIdx]}${rankLabel}`;
  }
  return `${RANK_NAME_EN[rIdx]} of ${SUIT_NAME_EN[sIdx]}`;
}
