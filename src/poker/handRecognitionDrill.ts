import type { Card } from './types';
import type { LocalizedText } from './fundamentalsLessons';
import { evaluateHand, HandCategory } from './evaluator';

export type HandRankTier =
  | 'royal_flush'
  | 'straight_flush'
  | 'four_of_a_kind'
  | 'full_house'
  | 'flush'
  | 'straight'
  | 'three_of_a_kind'
  | 'two_pair'
  | 'one_pair'
  | 'high_card';

export interface HandRankTierMeta {
  id: HandRankTier;
  rankNumber: number;
  label: LocalizedText;
}

export const HAND_RANK_TIERS: Record<HandRankTier, HandRankTierMeta> = {
  royal_flush: {
    id: 'royal_flush',
    rankNumber: 1,
    label: { en: 'Royal Flush', 'zh-CN': '皇家同花顺' },
  },
  straight_flush: {
    id: 'straight_flush',
    rankNumber: 2,
    label: { en: 'Straight Flush', 'zh-CN': '同花顺' },
  },
  four_of_a_kind: {
    id: 'four_of_a_kind',
    rankNumber: 3,
    label: { en: 'Four of a Kind', 'zh-CN': '四条' },
  },
  full_house: {
    id: 'full_house',
    rankNumber: 4,
    label: { en: 'Full House', 'zh-CN': '葫芦' },
  },
  flush: {
    id: 'flush',
    rankNumber: 5,
    label: { en: 'Flush', 'zh-CN': '同花' },
  },
  straight: {
    id: 'straight',
    rankNumber: 6,
    label: { en: 'Straight', 'zh-CN': '顺子' },
  },
  three_of_a_kind: {
    id: 'three_of_a_kind',
    rankNumber: 7,
    label: { en: 'Three of a Kind', 'zh-CN': '三条' },
  },
  two_pair: {
    id: 'two_pair',
    rankNumber: 8,
    label: { en: 'Two Pair', 'zh-CN': '两对' },
  },
  one_pair: {
    id: 'one_pair',
    rankNumber: 9,
    label: { en: 'One Pair', 'zh-CN': '一对' },
  },
  high_card: {
    id: 'high_card',
    rankNumber: 10,
    label: { en: 'High Card', 'zh-CN': '高牌' },
  },
};

export function resolveHandRankTier(cards: Card[]): HandRankTier {
  const res = evaluateHand(cards);
  switch (res.category) {
    case HandCategory.StraightFlush:
      return res.tiebreakers[0] === 14 ? 'royal_flush' : 'straight_flush';
    case HandCategory.FourOfAKind:
      return 'four_of_a_kind';
    case HandCategory.FullHouse:
      return 'full_house';
    case HandCategory.Flush:
      return 'flush';
    case HandCategory.Straight:
      return 'straight';
    case HandCategory.ThreeOfAKind:
      return 'three_of_a_kind';
    case HandCategory.TwoPair:
      return 'two_pair';
    case HandCategory.OnePair:
      return 'one_pair';
    case HandCategory.HighCard:
    default:
      return 'high_card';
  }
}

export interface HandRecognitionCase {
  id: string;
  hole: [Card, Card];
  board: [Card, Card, Card, Card, Card];
  answerTier: HandRankTier;
  optionTiers: [HandRankTier, HandRankTier, HandRankTier, HandRankTier];
  hint: LocalizedText;
  explanation: LocalizedText;
}

export const HAND_RECOGNITION_CASES: HandRecognitionCase[] = [
  {
    id: 'recog-one-pair',
    hole: [
      { rank: 'A', suit: 's' },
      { rank: 'K', suit: 'd' },
    ],
    board: [
      { rank: 'K', suit: 'c' },
      { rank: '9', suit: 'h' },
      { rank: '6', suit: 's' },
      { rank: '4', suit: 'd' },
      { rank: '2', suit: 'c' },
    ],
    answerTier: 'one_pair',
    optionTiers: ['high_card', 'one_pair', 'two_pair', 'three_of_a_kind'],
    hint: {
      en: 'Scan all 7 cards for matching ranks—only one rank repeats.',
      'zh-CN': '扫一遍全部 7 张牌，看看有几个点数出现了两次。',
    },
    explanation: {
      en: 'Your K♦ matches the K♣ on the board for One Pair of Kings (best 5: K-K-A-9-6).',
      'zh-CN': '底牌 K♦ 与公共牌 K♣ 凑成一对 K，最佳 5 张是 K-K-A-9-6。',
    },
  },
  {
    id: 'recog-two-pair',
    hole: [
      { rank: 'J', suit: 'h' },
      { rank: 'J', suit: 'd' },
    ],
    board: [
      { rank: 'Q', suit: 's' },
      { rank: '8', suit: 'c' },
      { rank: '8', suit: 'd' },
      { rank: '4', suit: 'h' },
      { rank: '2', suit: 's' },
    ],
    answerTier: 'two_pair',
    optionTiers: ['one_pair', 'two_pair', 'three_of_a_kind', 'full_house'],
    hint: {
      en: 'Combine your pocket pair with the pair already sitting on the community board.',
      'zh-CN': '把你手里的口袋对和公共牌上已有的对子合在一起看。',
    },
    explanation: {
      en: 'Pocket Jacks plus the board’s pair of Eights make Two Pair, Jacks & Eights (J-J-8-8-Q).',
      'zh-CN': '手里的口袋 J 加上公共牌的一对 8 组成两对（J 与 8），Q 作第 5 张踢脚。',
    },
  },
  {
    id: 'recog-flush',
    hole: [
      { rank: 'A', suit: 'h' },
      { rank: '7', suit: 'd' },
    ],
    board: [
      { rank: 'K', suit: 'h' },
      { rank: 'T', suit: 'h' },
      { rank: '5', suit: 'h' },
      { rank: '2', suit: 'h' },
      { rank: '9', suit: 'c' },
    ],
    answerTier: 'flush',
    optionTiers: ['one_pair', 'straight', 'flush', 'full_house'],
    hint: {
      en: 'Count how many Hearts (♥) appear across your hole cards and the board.',
      'zh-CN': '数一数你的底牌加上公共牌里，一共有几张红桃（♥）。',
    },
    explanation: {
      en: 'You only need 1 hole card (A♥) plus the 4 Hearts on the board to complete an Ace-high Flush!',
      'zh-CN': '只用 1 张底牌 A♥ 搭配牌面 4 张红桃，就已经凑齐了 A 高同花！',
    },
  },
  {
    id: 'recog-straight',
    hole: [
      { rank: 'A', suit: 's' },
      { rank: '4', suit: 'd' },
    ],
    board: [
      { rank: '5', suit: 'c' },
      { rank: '3', suit: 'h' },
      { rank: '2', suit: 's' },
      { rank: 'K', suit: 'd' },
      { rank: '9', suit: 'c' },
    ],
    answerTier: 'straight',
    optionTiers: ['high_card', 'one_pair', 'straight', 'flush'],
    hint: {
      en: 'Remember: an Ace can count as “1” below a 2 to connect 5 consecutive ranks.',
      'zh-CN': '别忘了：A 既可以接在 K 后面，也能当作“1”接在 2 前面连成 5 张顺子。',
    },
    explanation: {
      en: 'A-2-3-4-5 (“the Wheel”) is a valid 5-high Straight in mixed suits.',
      'zh-CN': 'A-2-3-4-5 是合法的最小顺子（5 高顺子），花色不限。',
    },
  },
  {
    id: 'recog-trips',
    hole: [
      { rank: '8', suit: 's' },
      { rank: '8', suit: 'h' },
    ],
    board: [
      { rank: 'A', suit: 'c' },
      { rank: '8', suit: 'd' },
      { rank: 'J', suit: 'c' },
      { rank: '4', suit: 's' },
      { rank: '2', suit: 'h' },
    ],
    answerTier: 'three_of_a_kind',
    optionTiers: ['one_pair', 'two_pair', 'three_of_a_kind', 'full_house'],
    hint: {
      en: 'Check if any other rank pairs up alongside your three 8s.',
      'zh-CN': '除了三张 8 之外，再看看牌面上还有没有第二组对子。',
    },
    explanation: {
      en: 'Three 8s with no second pair on the board make Three of a Kind (8-8-8-A-J).',
      'zh-CN': '三张 8 搭配不带对子的公共牌，组成三条（8-8-8-A-J），并非葫芦。',
    },
  },
  {
    id: 'recog-full-house',
    hole: [
      { rank: 'K', suit: 's' },
      { rank: 'Q', suit: 'd' },
    ],
    board: [
      { rank: 'K', suit: 'h' },
      { rank: 'K', suit: 'd' },
      { rank: 'Q', suit: 'c' },
      { rank: '7', suit: 's' },
      { rank: '3', suit: 'h' },
    ],
    answerTier: 'full_house',
    optionTiers: ['two_pair', 'three_of_a_kind', 'flush', 'full_house'],
    hint: {
      en: 'You matched BOTH of your hole cards on the board—count how many Kings and Queens you have.',
      'zh-CN': '你的两张底牌都击中了公共牌——数数一共凑出了几张 K 和几张 Q。',
    },
    explanation: {
      en: 'Three Kings plus two Queens combine into a Full House (Kings full of Queens), beating any Flush.',
      'zh-CN': '三张 K 加两张 Q 组成葫芦（K 带 Q），稳压任何同花。',
    },
  },
  {
    id: 'recog-high-card',
    hole: [
      { rank: 'A', suit: 's' },
      { rank: 'J', suit: 'h' },
    ],
    board: [
      { rank: 'K', suit: 'd' },
      { rank: '9', suit: 'c' },
      { rank: '7', suit: 's' },
      { rank: '4', suit: 'h' },
      { rank: '2', suit: 'd' },
    ],
    answerTier: 'high_card',
    optionTiers: ['high_card', 'one_pair', 'straight', 'flush'],
    hint: {
      en: 'A-K-J looks strong, but verify if there is an actual pair, 5 consecutive ranks, or 5 of one suit.',
      'zh-CN': 'A、K、J 看起来很大，但检查一下是否真的凑出了对子、顺子或同花。',
    },
    explanation: {
      en: 'No pair, no straight, and at most 2 of any suit—so this hand is Ace-high (High Card: A-K-J-9-7).',
      'zh-CN': '无对子、无顺子且同花色最多 2 张，所以这手牌只是 A 高牌（A-K-J-9-7）。',
    },
  },
  {
    id: 'recog-quads',
    hole: [
      { rank: 'T', suit: 'd' },
      { rank: 'T', suit: 'c' },
    ],
    board: [
      { rank: 'T', suit: 's' },
      { rank: 'T', suit: 'h' },
      { rank: 'A', suit: 's' },
      { rank: '6', suit: 'd' },
      { rank: '3', suit: 'c' },
    ],
    answerTier: 'four_of_a_kind',
    optionTiers: ['three_of_a_kind', 'full_house', 'four_of_a_kind', 'straight_flush'],
    hint: {
      en: 'Count every 10 across both your hole cards and the 5 community cards.',
      'zh-CN': '把底牌和公共牌里的 10 全部加起来数一数。',
    },
    explanation: {
      en: 'All four Tens (T♦ T♣ T♠ T♥) plus the A♠ kicker make Four of a Kind (Quads).',
      'zh-CN': '四张 10（T♦ T♣ T♠ T♥）配 A♠ 踢脚，组成稀有的四条（#3 牌型）。',
    },
  },
  {
    id: 'recog-straight-flush',
    hole: [
      { rank: '9', suit: 'd' },
      { rank: '8', suit: 'd' },
    ],
    board: [
      { rank: '7', suit: 'd' },
      { rank: '6', suit: 'd' },
      { rank: '5', suit: 'd' },
      { rank: 'A', suit: 'c' },
      { rank: 'K', suit: 's' },
    ],
    answerTier: 'straight_flush',
    optionTiers: ['straight', 'flush', 'straight_flush', 'royal_flush'],
    hint: {
      en: 'Look at the Diamonds (♦)—are those 5 cards consecutive, and do they reach Ace-high?',
      'zh-CN': '观察所有方块（♦）：这 5 张牌是否点数连续？最高张是 A 还是 9？',
    },
    explanation: {
      en: '9♦-8♦-7♦-6♦-5♦ are 5 consecutive cards of the same suit—a Straight Flush (#2, just below a Royal Flush).',
      'zh-CN': '9♦-8♦-7♦-6♦-5♦ 是同花色 5 张连张，组成 9 高同花顺（仅次于皇家同花顺）。',
    },
  },
  {
    id: 'recog-royal-flush',
    hole: [
      { rank: 'A', suit: 's' },
      { rank: 'Q', suit: 's' },
    ],
    board: [
      { rank: 'K', suit: 's' },
      { rank: 'J', suit: 's' },
      { rank: 'T', suit: 's' },
      { rank: '4', suit: 'd' },
      { rank: '2', suit: 'c' },
    ],
    answerTier: 'royal_flush',
    optionTiers: ['straight', 'flush', 'straight_flush', 'royal_flush'],
    hint: {
      en: 'Check the exact 5 Spade (♠) ranks—this is the single highest hand in Texas Hold’em.',
      'zh-CN': '核对 5 张黑桃（♠）的点数——这是德州扑克至高无上的最强牌型。',
    },
    explanation: {
      en: 'A♠-K♠-Q♠-J♠-T♠ is a Royal Flush—unbeatable at #1 on the 10-tier hand ladder!',
      'zh-CN': 'A♠-K♠-Q♠-J♠-T♠ 组成皇家同花顺，位列十级牌型第 1 名，全场无敌！',
    },
  },
];
