import type { Card } from '../poker/types';
import { evaluateHand, HandCategory } from '../poker/evaluator';

export type PuzzleCategory = 'who_wins' | 'read_board' | 'make_call';

export interface PuzzleOption {
  id: string;
  labelEn: string;
  labelZh: string;
  grade: 'best' | 'playable' | 'wrong';
}

export interface ClubPuzzle {
  id: string;
  category: PuzzleCategory;
  titleEn: string;
  titleZh: string;
  promptEn: string;
  promptZh: string;
  board: Card[];
  heroCards: [Card, Card];
  villainCards?: [Card, Card];
  villainNameEn?: string;
  villainNameZh?: string;
  potChips?: number;
  toCallChips?: number;
  options: PuzzleOption[];
  explanationEn: string;
  explanationZh: string;
}

export const CLUB_PUZZLES: ClubPuzzle[] = [
  // --- WHO WINS? (4 puzzles) ---
  {
    id: 'ww-kicker-ace',
    category: 'who_wins',
    titleEn: 'Battle of the Aces',
    titleZh: '双 A 对决',
    promptEn: 'Both players have a Pair of Aces. Who wins the pot?',
    promptZh: '两位玩家都是一对 A，谁赢走底池？',
    board: [
      { rank: 'A', suit: 'c' },
      { rank: '9', suit: 'd' },
      { rank: '7', suit: 's' },
      { rank: '4', suit: 'h' },
      { rank: '2', suit: 'c' },
    ],
    heroCards: [
      { rank: 'A', suit: 's' },
      { rank: 'K', suit: 'h' },
    ],
    villainCards: [
      { rank: 'A', suit: 'd' },
      { rank: 'Q', suit: 'c' },
    ],
    villainNameEn: 'Tex Torres',
    villainNameZh: '老德克',
    options: [
      { id: 'hero', labelEn: 'You win', labelZh: '你赢', grade: 'best' },
      { id: 'villain', labelEn: 'Tex wins', labelZh: '老德克赢', grade: 'wrong' },
      { id: 'split', labelEn: 'Split pot (Tie)', labelZh: '平分底池', grade: 'wrong' },
    ],
    explanationEn:
      'Both players share a Pair of Aces, so the highest side card (kicker) breaks the tie: your King beats his Queen.',
    explanationZh: '两人都是一对 A，这时比最大的踢脚牌：你的 K 大于老德克的 Q，所以你赢！',
  },
  {
    id: 'ww-board-plays',
    category: 'who_wins',
    titleEn: 'Surprise Split Pot',
    titleZh: '意想不到的平分',
    promptEn: 'Look closely at the 5 shared cards. Who takes the pot?',
    promptZh: '仔细看桌面这 5 张公共牌，谁赢走底池？',
    board: [
      { rank: 'A', suit: 'h' },
      { rank: 'K', suit: 's' },
      { rank: 'Q', suit: 'd' },
      { rank: 'J', suit: 'c' },
      { rank: 'T', suit: 'h' },
    ],
    heroCards: [
      { rank: '9', suit: 's' },
      { rank: '8', suit: 's' },
    ],
    villainCards: [
      { rank: 'A', suit: 'd' },
      { rank: 'A', suit: 'c' },
    ],
    villainNameEn: 'Rico Blaze',
    villainNameZh: '里科',
    options: [
      { id: 'hero', labelEn: 'You win', labelZh: '你赢', grade: 'wrong' },
      { id: 'villain', labelEn: 'Rico wins', labelZh: '里科赢', grade: 'wrong' },
      { id: 'split', labelEn: 'Split pot (Tie)', labelZh: '平分底池', grade: 'best' },
    ],
    explanationEn:
      'The 5 shared cards already make an Ace-high Straight (10-J-Q-K-A), which beats a pair or trips. Neither player can improve it, so you split the pot!',
    explanationZh: '桌面 5 张公共牌本身就是最大的 A 高顺子（10-J-Q-K-A），谁的手牌都无法让它更大，所以平分底池！',
  },
  {
    id: 'ww-flush-over-straight',
    category: 'who_wins',
    titleEn: 'Flush vs. Straight',
    titleZh: '同花撞上顺子',
    promptEn: 'You have a Straight, Mei has five Hearts. Who wins?',
    promptZh: '你凑成顺子，林梅凑齐五张红桃，谁赢？',
    board: [
      { rank: 'J', suit: 'h' },
      { rank: 'T', suit: 'c' },
      { rank: '9', suit: 'h' },
      { rank: '4', suit: 'h' },
      { rank: '2', suit: 's' },
    ],
    heroCards: [
      { rank: 'Q', suit: 'd' },
      { rank: '8', suit: 'c' },
    ],
    villainCards: [
      { rank: 'A', suit: 'h' },
      { rank: '6', suit: 'h' },
    ],
    villainNameEn: 'Mei Lin',
    villainNameZh: '林梅',
    options: [
      { id: 'hero', labelEn: 'You win (Straight)', labelZh: '你赢（顺子）', grade: 'wrong' },
      { id: 'villain', labelEn: 'Mei wins (Flush)', labelZh: '林梅赢（同花）', grade: 'best' },
      { id: 'split', labelEn: 'Split pot', labelZh: '平分底池', grade: 'wrong' },
    ],
    explanationEn:
      'A Flush (five cards of the same suit) always beats a Straight (five cards in sequence).',
    explanationZh: '同花（5 张同花色）永远大于顺子（5 张连续点数），所以林梅的红桃同花获胜。',
  },
  {
    id: 'ww-full-house-tie',
    category: 'who_wins',
    titleEn: 'Full House Showdown',
    titleZh: '葫芦大对决',
    promptEn: 'Both players made a Full House on a wild board. Who wins?',
    promptZh: '两位玩家都凑成了葫芦！谁的葫芦更大？',
    board: [
      { rank: 'K', suit: 's' },
      { rank: 'K', suit: 'd' },
      { rank: '8', suit: 'c' },
      { rank: '8', suit: 'h' },
      { rank: '3', suit: 's' },
    ],
    heroCards: [
      { rank: 'K', suit: 'h' },
      { rank: '4', suit: 'd' },
    ],
    villainCards: [
      { rank: '8', suit: 's' },
      { rank: 'A', suit: 'c' },
    ],
    villainNameEn: 'Viktor K.',
    villainNameZh: '维克多',
    options: [
      { id: 'hero', labelEn: 'You win (Kings full)', labelZh: '你赢（K 满堂红）', grade: 'best' },
      { id: 'villain', labelEn: 'Viktor wins (Eights full)', labelZh: '维克多赢（8 满堂红）', grade: 'wrong' },
      { id: 'split', labelEn: 'Split pot', labelZh: '平分底池', grade: 'wrong' },
    ],
    explanationEn:
      'In a Full House, the three-of-a-kind decides first: your three Kings beat Viktor’s three Eights.',
    explanationZh: '葫芦比大小先看“三条”那部分：你的三个 K 大于维克多的三个 8，所以你赢下底池！',
  },

  // --- READ THE BOARD (4 puzzles) ---
  {
    id: 'rb-one-pair-hidden',
    category: 'read_board',
    titleEn: 'Spot Your Best Five',
    titleZh: '找出你的最大牌型',
    promptEn: 'Combine your 2 cards with the 5 shared cards. What is your best hand?',
    promptZh: '把你的 2 张手牌和桌面 5 张公共牌组合，你现在最大的牌型是什么？',
    board: [
      { rank: '6', suit: 'd' },
      { rank: 'J', suit: 's' },
      { rank: 'Q', suit: 'c' },
      { rank: '3', suit: 's' },
      { rank: 'K', suit: 'h' },
    ],
    heroCards: [
      { rank: '5', suit: 'c' },
      { rank: '6', suit: 's' },
    ],
    options: [
      { id: 'one_pair', labelEn: 'One Pair', labelZh: '一对', grade: 'best' },
      { id: 'two_pair', labelEn: 'Two Pair', labelZh: '两对', grade: 'wrong' },
      { id: 'high_card', labelEn: 'High Card', labelZh: '高牌', grade: 'wrong' },
    ],
    explanationEn:
      'Your 6♠ pairs with the 6♦ on the board, backed up by K-Q-J from the shared cards for One Pair.',
    explanationZh: '你的 6♠ 和桌面的 6♦ 组成一对 6，再配上桌面的 K-Q-J，组成最强 5 张“一对”。',
  },
  {
    id: 'rb-one-card-flush',
    category: 'read_board',
    titleEn: 'One-Card Flush',
    titleZh: '单张手牌凑同花',
    promptEn: 'Can you make a Flush using only one of your hole cards?',
    promptZh: '只用自己的一张手牌，能凑成同花吗？你现在的最大牌型是什么？',
    board: [
      { rank: 'K', suit: 'd' },
      { rank: '9', suit: 'd' },
      { rank: '7', suit: 'd' },
      { rank: '2', suit: 'd' },
      { rank: 'J', suit: 'c' },
    ],
    heroCards: [
      { rank: 'A', suit: 'd' },
      { rank: '4', suit: 'h' },
    ],
    options: [
      { id: 'flush', labelEn: 'Ace-High Flush', labelZh: 'A 高同花', grade: 'best' },
      { id: 'high_card', labelEn: 'High Card', labelZh: '高牌', grade: 'wrong' },
      { id: 'straight', labelEn: 'Straight', labelZh: '顺子', grade: 'wrong' },
    ],
    explanationEn:
      'Yes! You only need to use one of your private cards: A♦ joins the four Diamonds on the board for the best possible Flush.',
    explanationZh: '完全可以！你的 A♦ 加上桌面 4 张方块正好凑成 5 张方块，组成最大的 A 高同花！',
  },
  {
    id: 'rb-wheel-straight',
    category: 'read_board',
    titleEn: 'Low Ace Straight',
    titleZh: 'A 也能当 1 用',
    promptEn: 'Look at how the Ace connects with the low cards. What hand do you have?',
    promptZh: '看看这张 A 和小牌是怎么连起来的，你现在是什么牌型？',
    board: [
      { rank: '4', suit: 'c' },
      { rank: '3', suit: 'h' },
      { rank: '2', suit: 's' },
      { rank: 'K', suit: 'd' },
      { rank: '9', suit: 'c' },
    ],
    heroCards: [
      { rank: 'A', suit: 's' },
      { rank: '5', suit: 'd' },
    ],
    options: [
      { id: 'straight', labelEn: 'Straight (A-2-3-4-5)', labelZh: '顺子 (A-2-3-4-5)', grade: 'best' },
      { id: 'high_card', labelEn: 'Ace High', labelZh: 'A 高牌', grade: 'wrong' },
      { id: 'one_pair', labelEn: 'One Pair', labelZh: '一对', grade: 'wrong' },
    ],
    explanationEn:
      'An Ace can play high (10-J-Q-K-A) or low (A-2-3-4-5). Here you have a sneaky 5-high Straight!',
    explanationZh: 'A 既可以当最大（10-J-Q-K-A）也可以当 1（A-2-3-4-5），这里你藏着一手 5 高顺子！',
  },
  {
    id: 'rb-counterfeited-two-pair',
    category: 'read_board',
    titleEn: 'Three Pairs? Pick Five!',
    titleZh: '三对怎么算？只取 5 张！',
    promptEn: 'There are three pairs visible, but poker only counts 5 cards. What is your hand?',
    promptZh: '场上能看到三组对子，但德州只算 5 张牌。你最终的牌型是什么？',
    board: [
      { rank: 'Q', suit: 's' },
      { rank: 'Q', suit: 'd' },
      { rank: 'T', suit: 'h' },
      { rank: 'T', suit: 'c' },
      { rank: '5', suit: 's' },
    ],
    heroCards: [
      { rank: '7', suit: 'h' },
      { rank: '7', suit: 'd' },
    ],
    options: [
      { id: 'two_pair', labelEn: 'Two Pair (Queens & Tens)', labelZh: '两对（一对 Q 和一对 10）', grade: 'best' },
      { id: 'full_house', labelEn: 'Full House', labelZh: '葫芦', grade: 'wrong' },
      { id: 'trips', labelEn: 'Three of a Kind', labelZh: '三条', grade: 'wrong' },
    ],
    explanationEn:
      'There is no "Three Pair" in poker. Your best 5 cards are Q-Q-T-T-7 (Two Pair), so your pair of 7s only acts as a kicker.',
    explanationZh: '德州里没有“三对”。最大的 5 张是 Q-Q-10-10-7（两对），手里这对 7 只算了一张 7 当踢脚牌。',
  },

  // --- WHAT'S YOUR MOVE? (4 puzzles) ---
  {
    id: 'mc-monster-set',
    category: 'make_call',
    titleEn: 'Hit Trips on the Flop',
    titleZh: '翻牌击中暗三条',
    promptEn: 'Sunny Sam checks to you on a K-7-2 flop. You hold 7-7 (Three of a Kind). What is your move?',
    promptZh: '桌面翻出 K-7-2，阳光山姆过牌给你。你手里是 7-7（三条 7），你怎么打？',
    board: [
      { rank: 'K', suit: 'h' },
      { rank: '7', suit: 'c' },
      { rank: '2', suit: 'd' },
    ],
    heroCards: [
      { rank: '7', suit: 's' },
      { rank: '7', suit: 'h' },
    ],
    potChips: 120,
    toCallChips: 0,
    options: [
      { id: 'bet', labelEn: 'Bet to build the pot', labelZh: '主动下注做大底池', grade: 'best' },
      { id: 'check', labelEn: 'Check to trap slowly', labelZh: '过牌悄悄埋伏', grade: 'playable' },
      { id: 'fold', labelEn: 'Fold', labelZh: '弃牌', grade: 'wrong' },
    ],
    explanationEn:
      'Three of a Kind is a powerhouse here, and Sunny Sam loves calling with any King. Betting starts building a big pot right away!',
    explanationZh: '三条 7 在这里非常强，阳光山姆只要有 K 就一定会跟注，主动下注正好开始拿价值！',
  },
  {
    id: 'mc-free-check-weak',
    category: 'make_call',
    titleEn: 'Never Fold for Free',
    titleZh: '免费看牌绝不弃牌',
    promptEn: 'Everyone checked to you on the flop. Your 8-3 missed completely. What should you do?',
    promptZh: '翻牌大家都过牌了，你的 8-3 一点没中。现在轮到你，该怎么做？',
    board: [
      { rank: 'A', suit: 'd' },
      { rank: 'K', suit: 'c' },
      { rank: '6', suit: 's' },
    ],
    heroCards: [
      { rank: '8', suit: 'h' },
      { rank: '3', suit: 'd' },
    ],
    potChips: 80,
    toCallChips: 0,
    options: [
      { id: 'check', labelEn: 'Check (Free card)', labelZh: '免费过牌看下一张', grade: 'best' },
      { id: 'bet', labelEn: 'Bluff big into everyone', labelZh: '直接重注诈唬', grade: 'wrong' },
      { id: 'fold', labelEn: 'Fold now', labelZh: '现在就弃牌', grade: 'wrong' },
    ],
    explanationEn:
      'Checking costs zero chips and gives you a free chance to hit an 8 or 3 on the Turn. Never fold when checking is free!',
    explanationZh: '过牌一分不花，还能白看下一张转牌碰碰运气。记住：能免费过牌时永远不要弃牌！',
  },
  {
    id: 'mc-catch-bluffer',
    category: 'make_call',
    titleEn: 'Catching Rico’s Bluff',
    titleZh: '抓里科的河牌偷鸡',
    promptEn: 'Bold bluffer Rico bets 100 into a 300 pot on the river. You hold Top Pair (Aces with a King).',
    promptZh: '爱诈唬的里科在河牌往 300 底池里下了 100。你手里是顶对 A 带 K 踢脚，怎么选？',
    board: [
      { rank: 'A', suit: 's' },
      { rank: '9', suit: 'c' },
      { rank: '6', suit: 'd' },
      { rank: '4', suit: 'h' },
      { rank: '2', suit: 'c' },
    ],
    heroCards: [
      { rank: 'A', suit: 'h' },
      { rank: 'K', suit: 'd' },
    ],
    potChips: 300,
    toCallChips: 100,
    options: [
      { id: 'call', labelEn: 'Call 100 to catch his bluff', labelZh: '跟注 100 抓他偷鸡', grade: 'best' },
      { id: 'raise', labelEn: 'Raise big for value', labelZh: '大胆加注拿更多价值', grade: 'playable' },
      { id: 'fold', labelEn: 'Fold your Aces', labelZh: '弃掉顶对 A', grade: 'wrong' },
    ],
    explanationEn:
      'Top Pair with the best kicker (King) on a safe board is way too strong to fold against a bold bluffer like Rico—calling wins a huge pot.',
    explanationZh: '牌面很安全，你的顶对 A 带最大踢脚 K 对上爱诈唬的里科太强了，果断跟注拿下大底池！',
  },
  {
    id: 'mc-fold-tight-nora',
    category: 'make_call',
    titleEn: 'Respect the Vault',
    titleZh: '尊重紧手的重注',
    promptEn: 'Super-tight Nora raises huge on a 4-Heart board. You only have a small Pair of 5s with no Hearts.',
    promptZh: '极度谨慎的诺拉在桌面 4 张红桃时突然下巨注。你只有一对 5 且手里没有红桃，怎么办？',
    board: [
      { rank: 'Q', suit: 'h' },
      { rank: '9', suit: 'h' },
      { rank: '7', suit: 'h' },
      { rank: '3', suit: 'h' },
      { rank: 'K', suit: 'c' },
    ],
    heroCards: [
      { rank: '5', suit: 's' },
      { rank: '5', suit: 'd' },
    ],
    potChips: 240,
    toCallChips: 220,
    options: [
      { id: 'fold', labelEn: 'Fold and save your chips', labelZh: '果断弃牌保住筹码', grade: 'best' },
      { id: 'call', labelEn: 'Call and hope she has nothing', labelZh: '硬跟赌她没红桃', grade: 'wrong' },
      { id: 'raise', labelEn: 'Re-raise All-In', labelZh: '反推全下', grade: 'wrong' },
    ],
    explanationEn:
      'Any single Heart makes a Flush here, and cautious players like Nora almost always have one when they bet big. Easy fold!',
    explanationZh: '桌面 4 张红桃，任何人手里只要有一张红桃就是同花。诺拉这么谨慎还下重注，轻松弃牌省筹码！',
  },
];

export function getDailyThreePuzzles(dateKey: string): ClubPuzzle[] {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const byCat = (cat: PuzzleCategory) => CLUB_PUZZLES.filter((p) => p.category === cat);
  const w = byCat('who_wins');
  const r = byCat('read_board');
  const m = byCat('make_call');
  return [w[hash % w.length], r[(hash >> 3) % r.length], m[(hash >> 6) % m.length]];
}

export function getWinningBestFiveKeys(puzzle: ClubPuzzle): Set<string> {
  const keys = new Set<string>();
  const heroEval = evaluateHand([...puzzle.heroCards, ...puzzle.board]);
  if (puzzle.category === 'read_board' || !puzzle.villainCards) {
    for (const c of heroEval.bestFive) keys.add(`${c.rank}${c.suit}`);
    return keys;
  }
  const villEval = evaluateHand([...puzzle.villainCards, ...puzzle.board]);
  if (heroEval.score > villEval.score) {
    for (const c of heroEval.bestFive) keys.add(`${c.rank}${c.suit}`);
  } else if (villEval.score > heroEval.score) {
    for (const c of villEval.bestFive) keys.add(`${c.rank}${c.suit}`);
  } else {
    for (const c of heroEval.bestFive) keys.add(`${c.rank}${c.suit}`);
  }
  return keys;
}

export interface HandRankShowcase {
  rank: number;
  category: HandCategory;
  nameEn: string;
  nameZh: string;
  shortEn: string;
  shortZh: string;
  cards: Card[];
}

export const HAND_RANK_LADDER: HandRankShowcase[] = [
  {
    rank: 1,
    category: HandCategory.StraightFlush,
    nameEn: 'Royal Flush',
    nameZh: '皇家同花顺',
    shortEn: '10-J-Q-K-A all in the same suit. Unbeatable!',
    shortZh: '同花色的 10-J-Q-K-A，全场最大、无敌手！',
    cards: [
      { rank: 'A', suit: 's' },
      { rank: 'K', suit: 's' },
      { rank: 'Q', suit: 's' },
      { rank: 'J', suit: 's' },
      { rank: 'T', suit: 's' },
    ],
  },
  {
    rank: 2,
    category: HandCategory.StraightFlush,
    nameEn: 'Straight Flush',
    nameZh: '同花顺',
    shortEn: 'Five cards in sequence, all matching the same suit.',
    shortZh: '5 张花色相同且点数相连的牌。',
    cards: [
      { rank: '9', suit: 'h' },
      { rank: '8', suit: 'h' },
      { rank: '7', suit: 'h' },
      { rank: '6', suit: 'h' },
      { rank: '5', suit: 'h' },
    ],
  },
  {
    rank: 3,
    category: HandCategory.FourOfAKind,
    nameEn: 'Four of a Kind',
    nameZh: '四条（金刚）',
    shortEn: 'All four cards of the same rank plus any fifth card.',
    shortZh: '4 张点数相同的牌，加任意 1 张单牌。',
    cards: [
      { rank: 'Q', suit: 's' },
      { rank: 'Q', suit: 'h' },
      { rank: 'Q', suit: 'd' },
      { rank: 'Q', suit: 'c' },
      { rank: 'A', suit: 'd' },
    ],
  },
  {
    rank: 4,
    category: HandCategory.FullHouse,
    nameEn: 'Full House',
    nameZh: '葫芦（满堂红）',
    shortEn: 'Three cards of one rank plus a pair of another.',
    shortZh: '3 张相同点数 + 1 组对子。',
    cards: [
      { rank: 'K', suit: 's' },
      { rank: 'K', suit: 'h' },
      { rank: 'K', suit: 'd' },
      { rank: '8', suit: 'c' },
      { rank: '8', suit: 's' },
    ],
  },
  {
    rank: 5,
    category: HandCategory.Flush,
    nameEn: 'Flush',
    nameZh: '同花',
    shortEn: 'Any five cards of the same suit, in any order.',
    shortZh: '任意 5 张相同花色的牌，不需要连号。',
    cards: [
      { rank: 'A', suit: 'd' },
      { rank: 'J', suit: 'd' },
      { rank: '9', suit: 'd' },
      { rank: '5', suit: 'd' },
      { rank: '2', suit: 'd' },
    ],
  },
  {
    rank: 6,
    category: HandCategory.Straight,
    nameEn: 'Straight',
    nameZh: '顺子',
    shortEn: 'Five cards in a row, mixed suits. Ace can be high or low.',
    shortZh: '5 张点数连续的牌，花色不限，A 可大可小。',
    cards: [
      { rank: 'T', suit: 'c' },
      { rank: '9', suit: 's' },
      { rank: '8', suit: 'h' },
      { rank: '7', suit: 'd' },
      { rank: '6', suit: 'c' },
    ],
  },
  {
    rank: 7,
    category: HandCategory.ThreeOfAKind,
    nameEn: 'Three of a Kind',
    nameZh: '三条',
    shortEn: 'Three cards of the same rank plus two side cards.',
    shortZh: '3 张相同点数的牌，加 2 张单牌。',
    cards: [
      { rank: 'J', suit: 's' },
      { rank: 'J', suit: 'd' },
      { rank: 'J', suit: 'c' },
      { rank: 'A', suit: 'h' },
      { rank: '4', suit: 's' },
    ],
  },
  {
    rank: 8,
    category: HandCategory.TwoPair,
    nameEn: 'Two Pair',
    nameZh: '两对',
    shortEn: 'Two different pairs plus one highest side card.',
    shortZh: '两组不同的对子，加 1 张最大的单牌。',
    cards: [
      { rank: 'A', suit: 's' },
      { rank: 'A', suit: 'c' },
      { rank: '9', suit: 'h' },
      { rank: '9', suit: 'd' },
      { rank: 'K', suit: 's' },
    ],
  },
  {
    rank: 9,
    category: HandCategory.OnePair,
    nameEn: 'One Pair',
    nameZh: '一对',
    shortEn: 'Two cards of the same rank plus three highest side cards.',
    shortZh: '2 张相同点数的牌，加 3 张最大的单牌。',
    cards: [
      { rank: 'T', suit: 's' },
      { rank: 'T', suit: 'h' },
      { rank: 'A', suit: 'd' },
      { rank: '8', suit: 'c' },
      { rank: '5', suit: 'h' },
    ],
  },
  {
    rank: 10,
    category: HandCategory.HighCard,
    nameEn: 'High Card',
    nameZh: '高牌',
    shortEn: 'When nobody makes a pair or better, the highest card wins.',
    shortZh: '没凑出任何牌型时，直接比最大那张单牌。',
    cards: [
      { rank: 'A', suit: 'c' },
      { rank: 'Q', suit: 'h' },
      { rank: '9', suit: 'd' },
      { rank: '6', suit: 's' },
      { rank: '2', suit: 'c' },
    ],
  },
];
