import type { Locale } from '../i18n/translations';

export type PokerTermId =
  | 'blind'
  | 'button'
  | 'hole_cards'
  | 'flop'
  | 'turn'
  | 'river'
  | 'check'
  | 'call'
  | 'raise'
  | 'fold'
  | 'pot'
  | 'all_in'
  | 'showdown'
  | 'kicker';

export interface PokerTermEntry {
  id: PokerTermId;
  labelEn: string;
  labelZh: string;
  shortEn: string;
  shortZh: string;
  exampleEn: string;
  exampleZh: string;
}

/**
 * Curated list of ONLY the essential Hold'em words a player encounters at the table.
 * Every single term is coupled with a friendly, plain-language explanation in EN and zh-CN.
 */
export const POKER_TERMS: Record<PokerTermId, PokerTermEntry> = {
  blind: {
    id: 'blind',
    labelEn: 'Blinds',
    labelZh: '盲注',
    shortEn: 'Two small forced starting bets (Small Blind and Big Blind) that get chips into the pot before cards are dealt.',
    shortZh: '发牌前由两位玩家先放进底池的起始筹码（小盲和大盲），让每一局都有可争的底池。',
    exampleEn: 'In a 10/20 game, Small Blind posts 10 and Big Blind posts 20.',
    exampleZh: '在 10/20 的牌局里，小盲下 10，大盲下 20。',
  },
  button: {
    id: 'button',
    labelEn: 'Dealer Button (D)',
    labelZh: '庄家位 (D)',
    shortEn: 'The round "D" disc marks the best seat at the table: you act last after the flop, so you see what everyone else does first.',
    shortZh: '标着 D 的圆片是全场最舒服的位置：翻牌后你最后一个行动，能先看清大家怎么做。',
    exampleEn: 'The button moves one seat clockwise after every hand.',
    exampleZh: '每打完一局，D 圆片就顺时针移到下一位玩家。',
  },
  hole_cards: {
    id: 'hole_cards',
    labelEn: 'Your Two Cards',
    labelZh: '你的手牌',
    shortEn: 'The two private cards dealt face down only to you. Combine them with the shared board cards to make your best 5-card hand.',
    shortZh: '只发给你一个人的两张暗牌。你可以把它们和桌面公共牌自由组合，凑出最大的 5 张牌。',
    exampleEn: 'You can use both, one, or even zero of your two cards in your final 5-card hand.',
    exampleZh: '最终 5 张牌里，你可以用两张手牌、只用一张，甚至完全用桌面 5 张牌。',
  },
  flop: {
    id: 'flop',
    labelEn: 'Flop',
    labelZh: '翻牌',
    shortEn: 'The first 3 shared community cards placed face up in the middle of the table.',
    shortZh: '发在牌桌正中央的前 3 张公共牌，所有在局玩家都能共用。',
    exampleEn: 'After the first betting round finishes, the dealer flips 3 flop cards at once.',
    exampleZh: '第一轮下注结束后，荷官会一次亮出 3 张翻牌。',
  },
  turn: {
    id: 'turn',
    labelEn: 'Turn',
    labelZh: '转牌',
    shortEn: 'The 4th shared card dealt in the middle, followed by another round of betting.',
    shortZh: '发在牌桌中央的第 4 张公共牌，发完后会进行新一轮下注。',
    exampleEn: 'One more card is still to come after the turn.',
    exampleZh: '转牌之后，还剩最后一张河牌。',
  },
  river: {
    id: 'river',
    labelEn: 'River',
    labelZh: '河牌',
    shortEn: 'The 5th and final shared card. After this betting round, remaining players reveal their hands.',
    shortZh: '第 5 张也是最后一张公共牌。这轮下注结束后，还在局的玩家比牌决胜。',
    exampleEn: 'No more cards come after the river, so your 5-card hand is final.',
    exampleZh: '河牌发出后不再发牌，你的牌力就此定型。',
  },
  check: {
    id: 'check',
    labelEn: 'Check',
    labelZh: '过牌',
    shortEn: 'Stay in the hand for free when nobody has bet yet on this round.',
    shortZh: '这一轮还没人下注时，不花任何筹码继续留在牌局里。',
    exampleEn: 'If everyone checks, the next shared card is dealt right away.',
    exampleZh: '如果大家都过牌，就直接发下一张公共牌。',
  },
  call: {
    id: 'call',
    labelEn: 'Call',
    labelZh: '跟注',
    shortEn: 'Match the current bet so you stay in the hand and see the next card or showdown.',
    shortZh: '补齐和当前下注一样的筹码，继续留在牌局里看下一张牌或摊牌。',
    exampleEn: 'If someone bets 40 and you already put in 20, calling costs 20 more.',
    exampleZh: '如果对手下到 40 而你已经投入了 20，跟注只需要再补 20。',
  },
  raise: {
    id: 'raise',
    labelEn: 'Bet / Raise',
    labelZh: '下注 / 加注',
    shortEn: 'Put more chips into the pot to win more with a strong hand or pressure others to fold.',
    shortZh: '主动往底池里多放筹码：拿好牌时赢更多，或者施压逼对手弃牌。',
    exampleEn: 'If another player already bet, increasing the price is called a raise.',
    exampleZh: '前面已经有人下注时，你把筹码抬得更高就叫加注。',
  },
  fold: {
    id: 'fold',
    labelEn: 'Fold',
    labelZh: '弃牌',
    shortEn: 'Give up your cards now so you do not lose any more chips on this hand.',
    shortZh: '放弃这一手牌，不再往底池里投筹码，把筹码留给下一手好牌。',
    exampleEn: 'Folding weak hands is completely normal; winning players fold most hands.',
    exampleZh: '弃掉弱牌非常正常，高手其实大部分手牌都会选择弃牌。',
  },
  pot: {
    id: 'pot',
    labelEn: 'Pot',
    labelZh: '底池',
    shortEn: 'All the chips collected in the middle of the table. Whoever wins the hand takes the pot.',
    shortZh: '牌桌正中间累积的所有筹码。谁赢得这一手，就拿走整个底池。',
    exampleEn: 'If two players tie with the exact same 5-card hand, they split the pot.',
    exampleZh: '如果两人最终 5 张牌完全一样大，就平分底池。',
  },
  all_in: {
    id: 'all_in',
    labelEn: 'All-In',
    labelZh: '全下',
    shortEn: 'Push every chip you have left into the pot. You can never be forced out of the hand after going all-in.',
    shortZh: '把桌上剩下的所有筹码一次全押进去。全下之后，谁也不能再把你逼出这一局。',
    exampleEn: 'Even if an opponent has more chips, you still win the part of the pot you matched.',
    exampleZh: '就算对手筹码比你多，只要你赢牌，也能拿走你对应投入的那部分底池。',
  },
  showdown: {
    id: 'showdown',
    labelEn: 'Showdown',
    labelZh: '摊牌',
    shortEn: 'At the end of the river, remaining players flip their cards face up and the best 5-card hand wins the pot.',
    shortZh: '河牌下注结束后，还在局的玩家亮出手牌，凑出最大 5 张牌型的人赢走底池。',
    exampleEn: 'If everyone else folds before the river, you win without showing your cards.',
    exampleZh: '如果在河牌前别人都弃牌了，你不用亮牌也能直接赢走底池。',
  },
  kicker: {
    id: 'kicker',
    labelEn: 'Kicker',
    labelZh: '踢脚牌',
    shortEn: 'Your highest side card that breaks a tie when two players share the same pair or trips.',
    shortZh: '当两位玩家拿到同样大小的对子或三条时，用来比大小的旁边那张高牌。',
    exampleEn: 'A-K beats A-9 on an A-7-4-2-2 board because King beats Nine.',
    exampleZh: '公共牌是 A-7-4-2-2 时，A-K 赢 A-9，因为 K 这张踢脚牌更大。',
  },
};

export const ESSENTIAL_TERM_IDS = Object.keys(POKER_TERMS) as PokerTermId[];

export function getTermText(id: PokerTermId, locale: Locale) {
  const entry = POKER_TERMS[id];
  return locale === 'zh-CN'
    ? { label: entry.labelZh, short: entry.shortZh, example: entry.exampleZh }
    : { label: entry.labelEn, short: entry.shortEn, example: entry.exampleEn };
}
