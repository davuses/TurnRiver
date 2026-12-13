import type { Card } from '../poker/types';

export interface GuidedStep {
  step: 1 | 2 | 3 | 4 | 5;
  titleEn: string;
  titleZh: string;
  tipEn: string;
  tipZh: string;
  explainHeadlineEn: string;
  explainHeadlineZh: string;
  explainBodyEn: string;
  explainBodyZh: string;
  sampleCards: Card[];
  sampleBoard?: Card[];
}

export const GUIDED_STEPS: GuidedStep[] = [
  {
    step: 1,
    titleEn: 'Your two cards',
    titleZh: '你的两张暗牌',
    tipEn: 'The two cards at the bottom belong only to you. Everyone shares the cards in the middle.',
    tipZh: '最下面这两张牌只属于你一个人，牌桌正中间亮出的牌是大家共用的。',
    explainHeadlineEn: 'Private cards + shared board',
    explainHeadlineZh: '私密手牌 + 公共牌',
    explainBodyEn:
      'Every player gets two private cards (called hole cards). Nobody else can see yours. Over the hand, up to five shared cards appear in the center so you can build your strongest 5-card combination.',
    explainBodyZh:
      '每人都会发到两张只有自己能看的暗牌。随着牌局推进，桌面正中最多会发 5 张公共牌，你要把自己的牌和公共牌自由组合，凑出最大的 5 张牌型。',
    sampleCards: [
      { rank: 'A', suit: 's' },
      { rank: 'K', suit: 'h' },
    ],
  },
  {
    step: 2,
    titleEn: 'The price to stay in',
    titleZh: '继续玩的成本',
    tipEn: 'Check is free when nobody bet. Call matches the current bet. Fold lets you walk away safely.',
    tipZh: '没人下注时“过牌”完全免费；有人下注时“跟注”补齐差额；牌弱时“弃牌”能帮你省下筹码。',
    explainHeadlineEn: 'Three simple choices',
    explainHeadlineZh: '三个简单动作',
    explainBodyEn:
      'You never have to play every hand. Look at the Call price right on the button: if your cards look weak, folding costs zero extra chips and gets you straight to a better hand.',
    explainBodyZh:
      '完全不需要每一手牌都硬打。按钮上已经帮你算好了需要补多少筹码：如果手牌很弱，果断弃牌一分不亏，下一手好牌马上就来。',
    sampleCards: [
      { rank: 'Q', suit: 'd' },
      { rank: 'Q', suit: 'c' },
    ],
  },
  {
    step: 3,
    titleEn: 'The Flop, Turn, and River',
    titleZh: '翻牌、转牌与河牌',
    tipEn: 'First 3 shared cards arrive together (Flop), then the 4th (Turn), then the 5th (River).',
    tipZh: '桌面先一次亮 3 张公共牌（翻牌），接着发第 4 张（转牌），最后发第 5 张（河牌）。',
    explainHeadlineEn: 'How the shared board grows',
    explainHeadlineZh: '公共牌是如何展开的',
    explainBodyEn:
      'Notice the dashed card slots in the center: they show how many shared cards are still coming. After each reveal, players get another quick round to check, bet, call, or fold.',
    explainBodyZh:
      '注意桌子中间的虚线空位，它们表示后面还会发出几张公共牌。每次翻出新牌后，大家都会再进行一轮下注。',
    sampleCards: [
      { rank: 'J', suit: 'h' },
      { rank: 'T', suit: 'h' },
    ],
    sampleBoard: [
      { rank: '9', suit: 'h' },
      { rank: '4', suit: 's' },
      { rank: '2', suit: 'h' },
    ],
  },
  {
    step: 4,
    titleEn: 'Your best five cards',
    titleZh: '凑出最大的 5 张牌',
    tipEn: 'We always show your current hand strength near your cards. You can use two, one, or zero of your own cards.',
    tipZh: '你的手牌旁边会实时显示当前牌型。最终比牌时，从 7 张牌里挑出最大的 5 张即可。',
    explainHeadlineEn: 'Best 5 out of 7 wins',
    explainHeadlineZh: '7 张里选出最大的 5 张',
    explainBodyEn:
      'Even though there are 7 cards in play (your 2 plus 5 on the board), only your best 5 count at showdown. Pairs beat high cards, two pair beats one pair, and a flush or straight beats trips.',
    explainBodyZh:
      '虽然你手里 2 张加桌面 5 张一共 7 张牌，但摊牌时只算最大的 5 张组合。牌型从大到小记住常见顺序：同花顺 > 四条 > 葫芦 > 同花 > 顺子 > 三条 > 两对 > 一对 > 高牌。',
    sampleCards: [
      { rank: 'A', suit: 'd' },
      { rank: '8', suit: 's' },
    ],
    sampleBoard: [
      { rank: 'A', suit: 'c' },
      { rank: '8', suit: 'h' },
      { rank: '3', suit: 'd' },
      { rank: 'K', suit: 's' },
      { rank: '5', suit: 'c' },
    ],
  },
  {
    step: 5,
    titleEn: 'Betting to win the pot',
    titleZh: '用下注赢得底池',
    tipEn: 'You can win two ways: hold the best hand at showdown, or bet and get everyone else to fold.',
    tipZh: '赢底池有两种办法：摊牌比出最大的 5 张牌，或者主动下注让对手全部弃牌。',
    explainHeadlineEn: 'Press your good hands, pick your spots',
    explainHeadlineZh: '拿好牌敢于下注，选准时机出击',
    explainBodyEn:
      'When you make a strong hand like top pair or better, betting builds a bigger pot. And if a scary board makes everyone check, a bold bet can sometimes win the pot right away!',
    explainBodyZh:
      '当你击中顶对或更大的好牌时，主动下注可以帮你赢下更大的底池。如果大家都过牌示弱，偶尔大胆下注也能直接把底池收走！',
    sampleCards: [
      { rank: 'A', suit: 'h' },
      { rank: 'A', suit: 'c' },
    ],
    sampleBoard: [
      { rank: 'A', suit: 's' },
      { rank: '7', suit: 'd' },
      { rank: '2', suit: 'c' },
    ],
  },
];
