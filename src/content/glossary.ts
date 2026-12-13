import type { GlossaryEntry } from './types';

export const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = [
  // --- Essential Beginner Basics (core_m1) ---
  {
    id: 'pot',
    term: { en: 'Pot', 'zh-CN': '底池 (Pot)' },
    category: 'core_m1',
    moduleIds: ['F01', 'F05', 'M05'],
    definition: {
      en: 'All the chips put into the middle of the table during a hand. Whoever wins the hand takes the pot.',
      'zh-CN': '一手牌中所有玩家投入牌桌中央的筹码总和。赢得这手牌的玩家拿走底池。',
    },
  },
  {
    id: 'big-blind',
    term: { en: 'Big Blind (BB)', 'zh-CN': '大盲注 (BB)' },
    category: 'core_m1',
    moduleIds: ['F04', 'F05', 'F06', 'R01-intro'],
    definition: {
      en: 'The larger of the two forced starting bets placed before cards are dealt. Poker stacks and bet sizes are usually measured in Big Blinds (e.g., 100 BB).',
      'zh-CN': '发牌前两名玩家强制投入的起始下注中较大的一份。德州扑克通常用大盲注（BB）作为筹码与下注尺度的单位（如 100 BB）。',
    },
  },
  {
    id: 'streets-preflop-river',
    term: { en: 'Preflop / Flop / Turn / River', 'zh-CN': '翻前 / 翻牌 / 转牌 / 河牌' },
    category: 'core_m1',
    moduleIds: ['F01', 'F05', 'S07', 'S08', 'S09'],
    definition: {
      en: 'The four betting rounds of a Hold’em hand: Preflop (2 private cards), Flop (first 3 shared cards), Turn (4th shared card), and River (5th and final shared card).',
      'zh-CN': '德州扑克的四个下注回合：翻前（仅发 2 张底牌）、翻牌（发前 3 张公牌）、转牌（第 4 张公牌）、河牌（第 5 张也是最后一张公牌）。',
    },
  },
  {
    id: 'five-actions',
    term: { en: 'Check / Bet / Call / Raise / Fold', 'zh-CN': '过牌 / 下注 / 跟注 / 加注 / 弃牌' },
    category: 'core_m1',
    moduleIds: ['F05', 'F06'],
    definition: {
      en: 'Check: pass when nobody has bet. Bet: put in the first chips on a round. Call: match the current bet. Raise: increase the current bet. Fold: give up your hand and any chips already in the pot.',
      'zh-CN': '过牌（Check）：无人下注时免费过；下注（Bet）：本轮首次投筹码；跟注（Call）：跟齐当前下注；加注（Raise）：提高下注额；弃牌（Fold）：放弃手牌与已投入筹码。',
    },
  },
  {
    id: 'all-in',
    term: { en: 'All-In', 'zh-CN': '全下 (All-In)' },
    category: 'core_m1',
    moduleIds: ['F06', 'F07', 'R01-intro'],
    definition: {
      en: 'Putting every remaining chip from your stack into the pot. You cannot be forced out of the hand after going all-in, and you can only win up to your own amount from each opponent.',
      'zh-CN': '将自己剩余的全部筹码一次性投入底池。全下后不会被逼弃牌，但最多只能从每个对手那里赢得等于自己投入额的筹码。',
    },
  },
  {
    id: 'six-max',
    term: { en: '6-Max (6-Player Table)', 'zh-CN': '六人桌 (6-Max)' },
    category: 'core_m1',
    moduleIds: ['F04', 'R01-intro', 'F08'],
    definition: {
      en: 'A table with up to 6 players seated: Under the Gun (UTG), Hijack (HJ), Cutoff (CO), Button (BTN), Small Blind (SB), and Big Blind (BB).',
      'zh-CN': '最多容纳 6 名玩家的牌桌，六个位置依次为枪口位（UTG）、劫持位（HJ）、关煞位（CO）、按钮位（BTN）、小盲（SB）与大盲（BB）。',
    },
  },
  {
    id: 'hero-villain',
    term: { en: 'Hero & Villain (You & Opponent)', 'zh-CN': 'Hero 与 Villain（你与对手）' },
    category: 'core_m1',
    moduleIds: ['F01', 'S01', 'M01'],
    definition: {
      en: 'In poker books and hand reviews, “Hero” simply means you (the player making the decision) and “Villain” means your opponent.',
      'zh-CN': '扑克书籍与复盘中的常用简称：“Hero”就是指你自己（做决策的一方），“Villain”指你的对手。',
    },
  },
  {
    id: 'limp',
    term: { en: 'Limp', 'zh-CN': '平跟入池 (Limp)' },
    category: 'core_m1',
    moduleIds: ['F05', 'S03'],
    definition: {
      en: 'Calling the 1 Big Blind preflop instead of raising. Beginners often limp too much; raising first in is usually stronger because it can win the pot right away.',
      'zh-CN': '翻前不加注、仅跟注 1 个大盲注进入底池。新手常过度平跟；主动加注入池通常更有利，因为有机会直接赢下盲注。',
    },
  },
  {
    id: 'the-nuts',
    term: { en: 'The Nuts', 'zh-CN': '坚果牌 (The Nuts)' },
    category: 'core_m1',
    moduleIds: ['F02', 'F03', 'S07'],
    definition: {
      en: 'The single strongest possible 5-card hand given the current community cards on the table — impossible to beat at that moment.',
      'zh-CN': '结合当前公共牌所能组成的最强 5 张牌型——在当前牌面下不可能被任何手牌击败。',
    },
  },
  {
    id: 'draw',
    term: { en: 'Draw', 'zh-CN': '听牌 (Draw)' },
    category: 'core_m2',
    moduleIds: ['M02', 'M03', 'M07'],
    definition: {
      en: 'An unfinished hand that needs one more helpful card (an “out”) on the Turn or River to become a strong made hand, such as 4 cards to a Flush or Straight.',
      'zh-CN': '尚未成型、需要转牌或河牌再发一张有利牌（补牌）才能变成强成牌的手牌，如差一张成同花或顺子。',
    },
  },
  {
    id: 'range',
    term: { en: 'Range', 'zh-CN': '范围 (Range)' },
    category: 'core_m2',
    moduleIds: ['M01', 'M04', 'S02', 'S03'],
    definition: {
      en: 'The complete group of possible 2-card hands a player could hold in a given spot, rather than guessing just one specific hand.',
      'zh-CN': '某位玩家在特定局面下可能持有的全部手牌集合——高手思考对手的整个范围，而非只猜某一手具体牌。',
    },
  },
  {
    id: 'three-bet',
    term: { en: '3-Bet (Re-Raise)', 'zh-CN': '3-Bet（翻前再加注）' },
    category: 'core_m3',
    moduleIds: ['S03', 'S06'],
    definition: {
      en: 'The first re-raise preflop (counting the Big Blind as the 1st bet, the opening raise as the 2nd bet, and the re-raise as the 3rd bet).',
      'zh-CN': '翻前第一次再加注（大盲注算第 1 注，开池加注算第 2 注，再加注即为第 3 注）。',
    },
  },
  {
    id: 'c-bet',
    term: { en: 'C-Bet (Continuation Bet)', 'zh-CN': '持续下注 (C-Bet)' },
    category: 'core_m3',
    moduleIds: ['S04', 'S05', 'S07'],
    definition: {
      en: 'A bet on the Flop made by the player who was the last to raise Preflop, continuing their aggression onto the next street.',
      'zh-CN': '翻前最后加注的一方在翻牌圈继续率先下注，延续进攻主动权。',
    },
  },
  {
    id: 'bluff',
    term: { en: 'Bluff', 'zh-CN': '诈唬 (Bluff)' },
    category: 'core_m3',
    moduleIds: ['M06', 'S05', 'S09'],
    definition: {
      en: 'Betting or raising with a weak hand to make better hands fold so you win the pot without a showdown.',
      'zh-CN': '拿着较弱的牌下注或加注，目的是让比你更强的牌弃牌，从而不经摊牌直接赢下底池。',
    },
  },
  {
    id: 'bluff-catcher',
    term: { en: 'Bluff-Catcher', 'zh-CN': '抓诈唬牌 (Bluff-Catcher)' },
    category: 'core_m3',
    moduleIds: ['S02', 'S09', 'S11'],
    definition: {
      en: 'A medium-strength hand that beats an opponent’s bluffs but loses to their strong value bets (for example, a decent one-pair hand on the river).',
      'zh-CN': '中等牌力的手牌，能赢过对手的诈唬，但打不过对手的价值下注（例如河牌圈的一对）。',
    },
  },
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
  // --- Core M2 Terms (F07, M01..M05, S01) ---
  {
    id: 'side-pot',
    term: { en: 'Main Pot & Side Pot', 'zh-CN': '主池与边池 (Main Pot & Side Pot)' },
    category: 'core_m2',
    moduleIds: ['F07'],
    definition: {
      en: 'When a short-stacked player is all-in, their chips and matched calls form the Main Pot; deeper players continuing to bet form a separate Side Pot that the short stack cannot win.',
      'zh-CN': '当短码全下时，其投入与各方匹配筹码构成主池；更深筹码玩家继续下注的部分形成独立边池，全下短码无权争夺边池。',
    },
  },
  {
    id: 'blockers',
    term: { en: 'Card Removal (Blockers)', 'zh-CN': '阻断牌 (Card Removal / Blockers)' },
    category: 'core_m2',
    moduleIds: ['M01', 'M04'],
    definition: {
      en: 'Every card you see (your hole cards and the board) cannot be in an opponent’s hand—for example, holding A♠ cuts Villain’s AA combos from 6 down to 3.',
      'zh-CN': '所有已可见的牌（己方底牌与公共牌）都不可能出现在对手手中——例如持有 A♠ 会把对手的 AA 组合从 6 组减半至 3 组。',
    },
  },
  {
    id: 'outs-dirty-outs',
    term: { en: 'Outs & Dirty Outs', 'zh-CN': '补牌与脏补牌 (Outs & Dirty Outs)' },
    category: 'core_m2',
    moduleIds: ['M02'],
    definition: {
      en: 'Outs are unseen cards that improve your hand. Dirty outs improve your hand category while simultaneously giving an opponent an even stronger hand.',
      'zh-CN': '补牌指能提升你牌力的未知牌；脏补牌虽然帮你成牌，却同时帮对手升级为更强的牌型。',
    },
  },
  {
    id: 'pot-share-equity',
    term: { en: 'Pot-Share Equity', 'zh-CN': '底池份额胜率 (Equity)' },
    category: 'core_m2',
    moduleIds: ['M04'],
    definition: {
      en: 'Your expected share of the pot if all live hands go straight to showdown: P(win) + (1/m) × P(m-way tie). All live players’ equities sum to 100%.',
      'zh-CN': '所有存活手牌直接摊牌时你期望分得的底池比例：净胜率 + (1/m) × m人平局率，存活各方总和恒为 100%。',
    },
  },
  {
    id: 'pot-odds-pelig',
    term: { en: 'Pot Odds & P_elig', 'zh-CN': '底池赔率与可赢底池 (Pot Odds & P_elig)' },
    category: 'core_m2',
    moduleIds: ['M05'],
    definition: {
      en: 'Required break-even equity for a terminal call is C / (P_elig + C), where P_elig is the eligible pot before your incremental call C.',
      'zh-CN': '终局跟注盈亏平衡所需胜率为 C / (P_elig + C)，其中 P_elig 为你跟注前可赢底池，C 为你的实际增量跟注额。',
    },
  },
  {
    id: 'position-ip-oop',
    term: { en: 'Position (IP vs. OOP) & Initiative', 'zh-CN': '位置优势 (IP / OOP) 与主动权' },
    category: 'core_m2',
    moduleIds: ['S01'],
    definition: {
      en: 'In Position (IP) means acting last postflop with maximum information; Out of Position (OOP) means acting first. Initiative (last preflop aggressor) is temporary, whereas position lasts every street.',
      'zh-CN': '有利位（IP）指翻后最后行动并掌握最多信息；不利位（OOP）指率先行动。翻前主动权是暂时的，位置优势贯穿翻后每一条街。',
    },
  },
  // --- Core M3 Terms (F08, M06-M07, S02-S12, R01) ---
  {
    id: 'expected-value',
    term: { en: 'Expected Value (EV) & Sunk Cost', 'zh-CN': '期望值 (EV) 与沉没成本' },
    category: 'core_m3',
    moduleIds: ['M06'],
    definition: {
      en: 'Probability-weighted average incremental chip gain or loss from the current decision forward. Prior chips belong to the pot (sunk cost), so folding always has incremental EV = 0.',
      'zh-CN': '从当前决策节点往后的概率加权平均增量筹码盈亏。之前投入的筹码已成沉没成本，因此弃牌增量 EV 恒为 0。',
    },
  },
  {
    id: 'fold-equity-alpha',
    term: { en: 'Fold Equity & Break-Even Alpha (α)', 'zh-CN': '弃牌率与纯诈唬平衡点 (α)' },
    category: 'core_m3',
    moduleIds: ['M06', 'S05', 'S09'],
    definition: {
      en: 'In a terminal pure-bluff toy model betting B into P_prior, break-even fold frequency is α = B / (P_prior + B) (e.g., 33.33% for half-pot, 50% for full-pot).',
      'zh-CN': '在终局纯诈唬简化模型中，向 P_prior 下注 B 的盈亏平衡弃牌率为 α = B / (P_prior + B)（半池 33.33%，满池 50%）。',
    },
  },
  {
    id: 'implied-odds-realization',
    term: { en: 'Implied Odds, Reverse Implied Odds & Equity Realization', 'zh-CN': '隐含赔率、反向隐含赔率与胜率实现' },
    category: 'core_m3',
    moduleIds: ['M07'],
    definition: {
      en: 'Implied odds estimate extra net chips won on future streets when hitting; reverse implied odds measure extra losses when making a second-best hand; equity realization is the share of raw equity you actually capture.',
      'zh-CN': '隐含赔率衡量击中后未来街额外赢取的筹码；反向隐含赔率衡量做成第二大牌时的额外亏损；胜率实现指实际兑现的原始胜率比例。',
    },
  },
  {
    id: 'linear-vs-polarized',
    term: { en: 'Linear vs. Polarized Ranges', 'zh-CN': '线性范围 vs. 极化范围' },
    category: 'core_m3',
    moduleIds: ['S02', 'S09'],
    definition: {
      en: 'A linear (merged) range includes top hands plus contiguous medium-strong hands; a polarized range pairs very strong value hands with bluffs while checking/folding medium bluff-catchers.',
      'zh-CN': '线性范围包含最强牌及连续中强牌；极化范围由极强价值牌与诈唬牌组成，中等抓诈唬牌选择过牌或弃牌。',
    },
  },
  {
    id: 'two-axis-texture',
    term: { en: 'Two-Axis Board Texture (Dry/Wet × Static/Dynamic)', 'zh-CN': '双轴牌面结构（干湿 × 静动态）' },
    category: 'core_m3',
    moduleIds: ['S04', 'S07'],
    definition: {
      en: 'Dry/Wet describes draw density right now; Static/Dynamic describes how likely turn/river cards are to change which hand is best. Always pair texture with both ranges.',
      'zh-CN': '干/湿刻画当前听牌密度；静态/动态刻画转河牌改写最强牌的概率。必须结合双方范围一起解读。',
    },
  },
  {
    id: 'spr-geometric',
    term: { en: 'SPR & Geometric Bet Sizing', 'zh-CN': '筹码底池比 (SPR) 与几何尺度' },
    category: 'core_m3',
    moduleIds: ['S06', 'S08'],
    definition: {
      en: 'SPR = Effective Stack / Pot (pairwise min in multiway pots). Geometric sizing b = ((1 + 2·SPR)^(1/n) − 1) / 2 puts stacks all-in in equal pot fractions over n streets.',
      'zh-CN': 'SPR = 有效后手 / 底池（多人池按两两最小计算）。等比几何尺度 b = ((1 + 2·SPR)^(1/n) − 1) / 2 在 n 条街内等比例平滑打光。',
    },
  },
  {
    id: 'range-nut-advantage',
    term: { en: 'Range Advantage & Nut Advantage', 'zh-CN': '范围优势与坚果优势' },
    category: 'core_m3',
    moduleIds: ['S07'],
    definition: {
      en: 'Range advantage means higher average equity across your entire range on a board; nut advantage means holding a higher density of the very strongest combinations (sets, straights, flushes).',
      'zh-CN': '范围优势指整体范围在某牌面平均胜率更高；坚果优势指拥有更高密度的顶级成牌组合。',
    },
  },
  {
    id: 'shared-defense-burden',
    term: { en: 'Shared Defense Burden (Multiway)', 'zh-CN': '多人防守分摊 (Shared Defense Burden)' },
    category: 'core_m3',
    moduleIds: ['S10'],
    definition: {
      en: 'In multiway pots, defensive responsibility is split across multiple players, allowing each individual player to fold tighter while sharply reducing bluff fold equity.',
      'zh-CN': '多人底池中防守义务由多名玩家共同承担，每位玩家都应更紧地继续，同时大幅降低诈唬方的弃牌率。',
    },
  },
  {
    id: 'vpip-pfr-af',
    term: { en: 'VPIP, PFR & Aggression Factor (AF)', 'zh-CN': 'VPIP、PFR 与激进因子 (AF)' },
    category: 'core_m3',
    moduleIds: ['S11'],
    definition: {
      en: 'VPIP = voluntary preflop puts / dealt hands; PFR = preflop raises / dealt hands; AF = (postflop bets + raises) / postflop calls (∞ if calls = 0 and agg > 0). Always interpret with sample size.',
      'zh-CN': 'VPIP = 翻前主动入池 / 发牌手数；PFR = 翻前加注 / 发牌手数；AF = (翻后下注 + 加注) / 翻后跟注。必须结合样本量解读。',
    },
  },
  {
    id: 'variance-tilt',
    term: { en: 'Variance, Hand Independence & Tilt', 'zh-CN': '统计波动、手牌独立性与上头 (Tilt)' },
    category: 'core_m3',
    moduleIds: ['R01', 'R01-intro'],
    definition: {
      en: 'Short-term outcomes swing widely even on +EV decisions. Shuffled hands are independent (never “due”), and emotional tilt degrades decision quality if you chase losses.',
      'zh-CN': '即便正 EV 决策在短期也会大幅波动。每手洗牌彼此独立（绝无“该赢了”），上头追损会破坏决策质量。',
    },
  },
  {
    id: 'live-etiquette-single-chip',
    term: { en: 'Single-Chip Call & Binding Verbal Action', 'zh-CN': '单筹码跟注与口头宣告优先' },
    category: 'core_m3',
    moduleIds: ['F08'],
    definition: {
      en: 'In standard live rules (TDA / Robert’s Rules), tossing a single oversized chip silently facing a bet is a CALL; verbally announcing “raise” in turn before moving chips is binding.',
      'zh-CN': '主流线下规则中，面对下注沉默扔出一枚大面额筹码一律判为跟注；轮到你时先口头宣告“加注”具有约束力。',
    },
  },
  // --- Non-censored Reference Terms (REQ-PROD-04: freely readable, excluded from M1-M3 mandatory grading) ---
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
  {
    id: 'mixed-strategy-reference',
    term: { en: 'Mixed Strategy & Nash Equilibrium', 'zh-CN': '混合策略与纳什均衡' },
    category: 'reference_advanced',
    moduleIds: ['A02'],
    definition: {
      en: 'Taking two or more actions with the same hand at defined frequencies when their EVs are equal against an unexploitable opponent. Covered as an elective in A02.',
      'zh-CN': '当同一手牌采取两种或以上动作对抗不可剥削对手的期望值相等时，按特定频率混合执行。属于 A02 选修内容。',
    },
    caveat: {
      en: 'Reference preview only — not graded in Milestones 1–3.',
      'zh-CN': '仅作参考预览，不计入阶段一至三核心考核。',
    },
  },
  {
    id: 'ohh-v149-reference',
    term: { en: 'Open Hand History (OHH v1.4.9)', 'zh-CN': '开放手牌历史格式 (OHH v1.4.9)' },
    category: 'reference_advanced',
    moduleIds: ['A03'],
    definition: {
      en: 'An open JSON format for exchanging public poker hand histories (actions, board cards, pots, and revealed showdown cards). Covered in elective A03.',
      'zh-CN': '用于交换公开扑克牌谱（动作、公共牌、底池与摊牌底牌）的开放 JSON 格式。属于 A03 选修内容。',
    },
    caveat: {
      en: 'Public-history interchange only; never fabricates mucked cards or replaces InternalHandLog for deterministic replay.',
      'zh-CN': '仅用于公开牌谱交换，绝不捏造已盖底牌，也不替代带种子的内部确定性回放日志。',
    },
  },
  {
    id: 'dead-button-reference',
    term: { en: 'Dead Button (Tournament Rule)', 'zh-CN': '死按钮规则（锦标赛）' },
    category: 'reference_advanced',
    moduleIds: ['A01', 'F08'],
    definition: {
      en: 'A tournament button-movement rule where the dealer button can sit on an empty eliminated seat so that the Big Blind always advances strictly one seat per hand and no player skips paying blinds.',
      'zh-CN': '锦标赛按钮轮转规则：允许庄位停留在刚出局玩家的空位上，确保大盲每手严格顺移一位，无人能跳过盲注。',
    },
  },
];
