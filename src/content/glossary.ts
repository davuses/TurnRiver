import type { GlossaryEntry } from './types';

export const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = [
  {
    id: 'outcome-bias',
    term: { en: 'Outcome Bias', 'zh-CN': '结果偏差 (Outcome Bias)' },
    category: 'core_m1',
    moduleIds: ['R01-intro', 'R01'],
    definition: {
      en: 'Judging the quality of a poker decision solely by whether the hand won or lost, instead of by the information and odds available at decision time.',
      'zh-CN': '仅根据一手牌最终是赢还是输来评价决策好坏，而忽略了做决策时可用的公开信息与概率依据。',
    },
    example: {
      en: 'Calling an all-in with 20% equity when you need 45% is still a bad decision even if you hit a lucky river card.',
      'zh-CN': '需要 45% 胜率却只有 20% 胜率跟注全下，即便河牌侥幸击中赢下底池，依然是坏决策。',
    },
  },
  {
    id: 'hole-cards',
    term: { en: 'Hole Cards', 'zh-CN': '底牌 (Hole Cards)' },
    category: 'core_m1',
    moduleIds: ['F01', 'F03'],
    definition: {
      en: 'The two private cards dealt face down to each player at the start of a Texas Hold’em hand.',
      'zh-CN': '每手德州扑克开始时发给每位玩家的 2 张私人暗牌。',
    },
  },
  {
    id: 'community-cards',
    term: { en: 'Community Cards (Board)', 'zh-CN': '公共牌 (Community Cards / Board)' },
    category: 'core_m1',
    moduleIds: ['F01', 'F03', 'F05'],
    definition: {
      en: 'The up to five face-up shared cards dealt in the center of the table: Flop (3), Turn (1), and River (1).',
      'zh-CN': '发在牌桌中央供所有未弃牌玩家共用的最多 5 张明牌：翻牌（3 张）、转牌（1 张）、河牌（1 张）。',
    },
  },
  {
    id: 'royal-flush',
    term: { en: 'Royal Flush', 'zh-CN': '皇家同花顺 (Royal Flush)' },
    category: 'core_m1',
    moduleIds: ['F02'],
    definition: {
      en: 'The highest possible Straight Flush: A-K-Q-J-T of the same suit. Mathematically, it is the top 4 of the 40 five-card Straight Flushes.',
      'zh-CN': '最大的同花顺：同花色的 A-K-Q-J-T。在数学结构上属于 9 大牌型中同花顺（共 40 种）里最高的 4 种。',
    },
  },
  {
    id: 'kicker',
    term: { en: 'Kicker', 'zh-CN': '踢脚牌 (Kicker)' },
    category: 'core_m1',
    moduleIds: ['F03'],
    definition: {
      en: 'An unpaired side card inside a player’s best 5-card hand used to break ties between identical pairs, two pairs, or trips.',
      'zh-CN': '在最佳 5 张成牌中，用于打破相同对子、两对或三条平局的最高非成对单牌。',
    },
  },
  {
    id: 'counterfeit',
    term: { en: 'Counterfeited Hand', 'zh-CN': '被公牌反超 / 失效 (Counterfeited)' },
    category: 'core_m1',
    moduleIds: ['F03'],
    definition: {
      en: 'When new community cards create a stronger combination on the board that replaces one or both of your hole cards in the best 5-card hand.',
      'zh-CN': '公共牌出现更大的组合，导致你原本底牌凑成的对子或两对被挤出最佳 5 张牌。',
    },
  },
  {
    id: 'button',
    term: { en: 'Dealer Button (BTN)', 'zh-CN': '按钮位 / 庄位 (BTN)' },
    category: 'core_m1',
    moduleIds: ['F04', 'F05'],
    definition: {
      en: 'The marker that rotates clockwise one seat each hand. In 3+ handed games, BTN acts last on every postflop street. In Heads-Up (2 players), BTN posts the Small Blind and acts first preflop, last postflop.',
      'zh-CN': '每手牌顺时针移动一格的标记。3 人及以上牌局中，按钮位在翻后每条街最后行动；单挑（2 人）局中，按钮位下小盲，翻前先动、翻后最后动。',
    },
  },
  {
    id: 'bb-option',
    term: { en: 'Big Blind Option', 'zh-CN': '大盲过牌/加注权 (BB Option)' },
    category: 'core_m1',
    moduleIds: ['F05', 'F06'],
    definition: {
      en: 'If everyone before the Big Blind only calls (limps) or folds preflop, the Big Blind still gets a voluntary turn to check or raise because the blind was a forced post.',
      'zh-CN': '翻前若前面无人加注（只有平跟或弃牌），轮到大盲时，大盲因盲注属于强制下注，仍拥有一次自主过牌或加注的权利。',
    },
  },
  {
    id: 'raise-to-vs-by',
    term: { en: 'Raise-To vs. Raise-By', 'zh-CN': '加注至 (Raise-To) 与 加注幅 (Raise-By)' },
    category: 'core_m1',
    moduleIds: ['F06'],
    definition: {
      en: 'Raise-to is your total street commitment after raising; raise-by is the increment above the current wager. Facing a 1 BB blind, a minimum legal raise-by is +1 BB, making the minimum raise-to 2 BB.',
      'zh-CN': '“加注至”指你在本街总投入额；“加注幅”指高出当前最高下注额的增量。面对 1 BB 大盲，最小加注幅为 +1 BB，即最小“加注至” 2 BB。',
    },
  },
  // --- Non-censored Reference Terms (REQ-PROD-04: freely readable, excluded from M1-M3 mandatory grading) ---
  {
    id: 'ev-reference',
    term: { en: 'Expected Value (EV)', 'zh-CN': '期望值 (EV)' },
    category: 'reference_advanced',
    moduleIds: ['M06'],
    definition: {
      en: 'The probability-weighted average chip gain or loss of a decision over many repetitions. Covered formally in M06.',
      'zh-CN': '某项决策在大量重复后的概率加权平均筹码盈亏。将在 M06 正式学习。',
    },
    caveat: {
      en: 'Reference preview only — not graded in Milestone 1.',
      'zh-CN': '仅作参考预览，不计入阶段一考核。',
    },
  },
  {
    id: 'mdf-reference',
    term: { en: 'Minimum Defense Frequency (MDF)', 'zh-CN': '最小防守频率 (MDF)' },
    category: 'reference_advanced',
    moduleIds: ['A02'],
    definition: {
      en: 'In a simplified river toy model, 1 - B/(P+B) is the share of hands that prevents an opponent’s pure bluffs from automatically profiting. Covered as an elective in A02.',
      'zh-CN': '在简化河牌极化模型中，防止对手纯诈唬自动盈利的理论防守比例 1 - B/(P+B)。属于 A02 选修内容。',
    },
    caveat: {
      en: 'Reference preview only — not a universal rule on early streets or multiway pots.',
      'zh-CN': '仅作参考预览，不可直接套用于早街或多人底池。',
    },
  },
  {
    id: 'icm-reference',
    term: { en: 'Independent Chip Model (ICM)', 'zh-CN': '独立筹码模型 (ICM)' },
    category: 'reference_advanced',
    moduleIds: ['A01'],
    definition: {
      en: 'A tournament model converting chip stacks into expected prize-pool equity, explaining why losing chips often hurts more than winning the same chips helps. Covered in elective A01.',
      'zh-CN': '将锦标赛筹码转化为期望奖金价值的模型，解释为何锦标赛中输掉筹码的代价往往大于赢得等量筹码的收益。属于 A01 选修内容。',
    },
    caveat: {
      en: 'Reference preview only — core TurnRiver baseline is 6-max cash.',
      'zh-CN': '仅作参考预览，核心教学基线为 6 人现金桌。',
    },
  },
];
