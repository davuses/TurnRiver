import type { CanonicalModuleId, CurriculumRegistryEntry } from './types';

export const CURRICULUM_VERSION = '2.0.0-m4';

const DEFAULT_SOURCES = [
  'SPEC_V2.md (digital-nlhe-cash-v1)',
  'Poker TDA Rules 2026 v1.1 (reference)',
  "Robert's Rules of Poker v11 §14 (reference)",
];
const DEFAULT_LICENSE = 'CC-BY-4.0 / TurnRiver Educational';
const UPDATED_AT = '2026-12-09';

export const CURRICULUM_REGISTRY: readonly CurriculumRegistryEntry[] = [
  {
    id: 'R01-intro',
    version: CURRICULUM_VERSION,
    milestone: 'M1',
    track: 'onboarding',
    title: {
      en: 'Onboarding: Play Chips & Outcome Bias',
      'zh-CN': '启航导读：筹码非真钱与结果偏差',
    },
    summary: {
      en: 'Play chips are not real money, no decision guarantees profit, and winning a hand does not prove a play was good.',
      'zh-CN': '教学筹码不等于真实金钱；扑克没有稳赚公式；赢下一手牌并不代表你的决策一定正确。',
    },
    prerequisites: [],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'F01',
    version: CURRICULUM_VERSION,
    milestone: 'M1',
    track: 'foundations',
    title: {
      en: 'Cards, Pot & Objective',
      'zh-CN': '牌组、底池与获胜目标',
    },
    summary: {
      en: '52-card deck, equal suits, hole cards vs. community cards, public vs. hidden info, and the two ways to win a pot.',
      'zh-CN': '52 张标准牌、花色平等、底牌与公共牌、公开与隐藏信息，以及赢得底池的两种方式。',
    },
    prerequisites: [],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'F02',
    version: CURRICULUM_VERSION,
    milestone: 'M1',
    track: 'foundations',
    title: {
      en: 'Hand Rankings',
      'zh-CN': '牌力等级与比较规则',
    },
    summary: {
      en: '9 structural hand categories (with Royal Flush as the top Straight Flush), A-5 wheel straight, no wraparound, equal suits.',
      'zh-CN': '9 种结构牌型（皇家同花顺为最大同花顺）、A-2-3-4-5 最小顺子、不可首尾相连、花色无大小之分。',
    },
    prerequisites: ['F01'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'F03',
    version: CURRICULUM_VERSION,
    milestone: 'M1',
    track: 'foundations',
    title: {
      en: 'Best Five of Seven',
      'zh-CN': '七选五最佳成牌与摊牌',
    },
    summary: {
      en: 'Combine 0, 1, or 2 hole cards with the board to make the best 5-card hand; master kickers, counterfeiting, board plays, and split pots.',
      'zh-CN': '用 0、1 或 2 张底牌配合公共牌凑出最强 5 张牌；掌握踢脚、公牌反超、公牌平分与分池。',
    },
    prerequisites: ['F02'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'F04',
    version: CURRICULUM_VERSION,
    milestone: 'M1',
    track: 'foundations',
    title: {
      en: 'Table, Seats & Positions',
      'zh-CN': '牌桌座位与行动顺序',
    },
    summary: {
      en: 'BTN, SB, BB, UTG, HJ, CO; clockwise button rotation; Heads-Up BTN=SB exception; exact preflop and postflop turn order.',
      'zh-CN': '按钮位、大小盲、枪口/劫持/关煞位；顺时针轮转；单挑局按钮即小盲例外；翻前与翻后精确顺序。',
    },
    prerequisites: ['F01'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'F05',
    version: CURRICULUM_VERSION,
    milestone: 'M1',
    track: 'foundations',
    title: {
      en: 'Hand Lifecycle',
      'zh-CN': '一手牌的完整流程',
    },
    summary: {
      en: 'Follow a full hand from blinds and deal through Preflop, Flop, Turn, River, and Showdown, including street completion.',
      'zh-CN': '从盲注与发牌开始，完整走通翻前、翻牌、转牌、河牌与摊牌，并理解每条街何时结束。',
    },
    prerequisites: ['F04'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'F06',
    version: CURRICULUM_VERSION,
    milestone: 'M1',
    track: 'foundations',
    title: {
      en: 'Legal Actions & Sizing Mechanics',
      'zh-CN': '合法动作与加注尺度规则',
    },
    summary: {
      en: 'Check vs. call, BB option, bet vs. raise, amount to call, raise-to vs. raise-by, minimum full raises, and short-BB bring-in basics.',
      'zh-CN': '过牌与跟注、大盲过牌权、下注与加注、跟注额、加注至与加注幅、最小合法加注以及短大盲补齐基础。',
    },
    prerequisites: ['F05'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  // --- Milestone 2 Shipped Modules (F07, M01..M05, S01) ---
  {
    id: 'F07',
    version: CURRICULUM_VERSION,
    milestone: 'M2',
    track: 'foundations',
    title: { en: 'All-Ins, Side Pots & Reopening', 'zh-CN': '全下、边池与重开加注' },
    summary: { en: 'Effective stacks, uncalled refunds, dead money, main/side pots, odd chips, and cumulative reopening.', 'zh-CN': '有效后手、未跟注退回、死钱、主边池、零头筹码与重开加注规则。' },
    prerequisites: ['F03', 'F06'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'F08',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'foundations',
    title: { en: 'Formats, Stack Depth & Live Etiquette', 'zh-CN': '赛制、筹码深度与线下礼仪' },
    summary: { en: 'Cash vs. tournament, antes, acting in turn, verbal declarations, single-chip call, and house-rule differences.', 'zh-CN': '现金桌与锦标赛、前注、口头宣告、单筹码跟注规则与赌场规则差异。' },
    prerequisites: ['F05', 'F07'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'M01',
    version: CURRICULUM_VERSION,
    milestone: 'M2',
    track: 'math',
    title: { en: 'Starting Hand Notation & Combos', 'zh-CN': '起手牌记法与组合数' },
    summary: { en: '169 classes, 1,326 combos (6/4/12), domination preview, and basic card removal.', 'zh-CN': '169 种起手牌类、1,326 组合权重（6/4/12）、压制关系与阻断牌基础。' },
    prerequisites: ['F02'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'M02',
    version: CURRICULUM_VERSION,
    milestone: 'M2',
    track: 'math',
    title: { en: 'Outs, Draws & Dirty Outs', 'zh-CN': '补牌、听牌与脏补牌' },
    summary: { en: 'Flush draws, OESD, gutshots, overcards, overlapping/dirty outs, and improving vs. winning.', 'zh-CN': '同花听牌、两头顺、卡顺、高张与脏补牌，区分成牌与真正获胜。' },
    prerequisites: ['F03'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'M03',
    version: CURRICULUM_VERSION,
    milestone: 'M2',
    track: 'math',
    title: { en: 'Conditional Probability & Shortcuts', 'zh-CN': '条件概率与二四法则' },
    summary: { en: 'Exact unseen denominators (47/46/45), 1-card vs. 2-card odds, Rule of 2 and Adjusted Rule of 4.', 'zh-CN': '未知牌分母（47/46/45）、单张与双张概率、二法则与修正四法则。' },
    prerequisites: ['M02'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'M04',
    version: CURRICULUM_VERSION,
    milestone: 'M2',
    track: 'math',
    title: { en: 'Equity & Pot Share', 'zh-CN': '胜率与底池份额' },
    summary: { en: 'Win/tie/loss, HU and multiway pot share, hand vs. range, blockers, and sampling uncertainty.', 'zh-CN': '胜/平/负、单挑与多人底池份额、手牌对范围、阻断牌与抽样误差。' },
    prerequisites: ['M01', 'M03'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'M05',
    version: CURRICULUM_VERSION,
    milestone: 'M2',
    track: 'math',
    title: { en: 'Pot Odds & Terminal Call Price', 'zh-CN': '底池赔率与终局跟注价格' },
    summary: { en: 'Pot you can win vs. pot before bet, your call size, break-even win rate, and avoiding the denominator trap.', 'zh-CN': '可赢底池与下注前底池区分、跟注额、盈亏平衡胜率与避开漏算分母陷阱。' },
    prerequisites: ['M03', 'F06'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'M06',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'math',
    title: { en: 'Expected Value, Sunk Cost & Fold Equity', 'zh-CN': '期望值、沉没成本与弃牌率' },
    summary: { en: 'Incremental EV, sunk-cost fallacy, fold baseline 0, pure-bluff break-even alpha, and terminal semi-bluff toy model.', 'zh-CN': '增量 EV、沉没成本谬误、弃牌基准为 0、纯诈唬盈亏平衡点与半诈唬模型。' },
    prerequisites: ['M05'],
    assessmentKind: 'exact',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'deterministic_rule',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'M07',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'math',
    title: { en: 'Future Betting, Implied Odds & Realization', 'zh-CN': '后续下注、隐含赔率与胜率实现' },
    summary: { en: 'Conditional implied winnings W, set-mining 11.76% hit rate vs. heuristic, reverse implied odds, and equity realization.', 'zh-CN': '条件隐含盈利、暗三命中率与经验法则、反向隐含赔率与胜率实现。' },
    prerequisites: ['M06'],
    assessmentKind: 'mixed',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'S01',
    version: CURRICULUM_VERSION,
    milestone: 'M2',
    track: 'strategy',
    title: { en: 'Position & Initiative', 'zh-CN': '位置优势与主动权' },
    summary: { en: 'IP vs. OOP, acting last, information advantage, and why late positions widen ranges.', 'zh-CN': '有利位与不利位、后手信息优势，以及为什么后位可以放宽起手范围。' },
    prerequisites: ['F04', 'F06'],
    assessmentKind: 'rubric',
    shipped: true,
    bypassableByPlacement: true,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'S02',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'strategy',
    title: { en: 'Ranges & Card Removal', 'zh-CN': '范围思维与阻断效应' },
    summary: { en: 'Weighted combos, linear vs. polarized ranges, street-by-street range funnel, and card removal.', 'zh-CN': '加权组合、线性与极化范围、逐街范围漏斗与阻断牌更新。' },
    prerequisites: ['M01', 'M04', 'S01'],
    assessmentKind: 'mixed',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'S03',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'strategy',
    title: { en: 'Preflop Decisions', 'zh-CN': '翻前决策框架' },
    summary: { en: 'Open-raising vs. open-limping in 6-max cash, isolation, 3-bet/4-bet, BB defense, and squeeze basics.', 'zh-CN': '6 人桌翻前开池、平跟溜入的代价、隔离加注、3-Bet 与大盲防守。' },
    prerequisites: ['S01', 'M01'],
    assessmentKind: 'rubric',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'S04',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'strategy',
    title: { en: 'Board Texture & Relative Strength', 'zh-CN': '牌面结构与相对牌力' },
    summary: { en: 'Two-axis texture (Dry/Wet x Static/Dynamic), postflop hand buckets, nuts, and relative strength.', 'zh-CN': '双轴牌面结构（干湿 x 静动态）、翻后牌力分桶与相对强弱。' },
    prerequisites: ['F03', 'M02'],
    assessmentKind: 'rubric',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'S05',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'strategy',
    title: { en: 'Reasons to Bet & Checking Strong Hands', 'zh-CN': '下注动机与强牌过牌' },
    summary: { en: 'Value, bluff, semi-bluff, protection, and why checking strong hands can outperform betting.', 'zh-CN': '价值、诈唬、半诈唬、保护与强牌过牌控池/诱导的原因。' },
    prerequisites: ['S04', 'M05'],
    assessmentKind: 'rubric',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'S06',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'strategy',
    title: { en: 'Bet Sizing & Stack Geometry (SPR)', 'zh-CN': '下注尺度与筹码底池比' },
    summary: { en: 'Pot fractions, elasticity, effective stacks, SPR zones, and geometric sizing.', 'zh-CN': '底池比例、对手弹性、有效后手、SPR 区间与几何尺度。' },
    prerequisites: ['S05', 'M05'],
    assessmentKind: 'mixed',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'S07',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'strategy',
    title: { en: 'Flop Play', 'zh-CN': '翻牌圈策略' },
    summary: { en: 'C-betting, checking, delayed c-bets, check-raises, range/nut advantage, and contrast pairs.', 'zh-CN': '持续下注、过牌、延迟 C-Bet、过牌加注与范围/坚果优势对照。' },
    prerequisites: ['S03', 'S04', 'S05', 'S06'],
    assessmentKind: 'rubric',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'S08',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'strategy',
    title: { en: 'Turn Play', 'zh-CN': '转牌圈策略' },
    summary: { en: 'Scare cards, barreling vs. pot control, redraws, updating range funnels, and river SPR planning.', 'zh-CN': '惊悚牌、二次开火与控池、重构范围漏斗与河牌 SPR 规划。' },
    prerequisites: ['S07', 'M07'],
    assessmentKind: 'rubric',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'S09',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'strategy',
    title: { en: 'River Play', 'zh-CN': '河牌圈策略' },
    summary: { en: 'Thin value, bluff-catchers, missed draws, polarized bets, blockers, and terminal EV.', 'zh-CN': '薄价值、抓诈唬、错失听牌、极化下注、阻断牌与终局 EV。' },
    prerequisites: ['S08'],
    assessmentKind: 'rubric',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'S10',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'strategy',
    title: { en: 'Multiway Play', 'zh-CN': '多人底池策略' },
    summary: { en: 'Shared defense burden, relative position, tightened value/bluff thresholds, and HU contrasts.', 'zh-CN': '多人防守分摊、相对位置、更紧的价值与诈唬门槛。' },
    prerequisites: ['S07'],
    assessmentKind: 'rubric',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'S11',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'strategy',
    title: { en: 'Opponent Modeling & Exploits', 'zh-CN': '对手建模与剥削调整' },
    summary: { en: 'Tight/loose x passive/aggressive tendencies, VPIP/PFR/AF with sample uncertainty, targeted adjustments.', 'zh-CN': '紧松与被动激进分类、统计指标样本不确定性与针对性调整。' },
    prerequisites: ['S03', 'S09'],
    assessmentKind: 'rubric',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'S12',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'strategy',
    title: { en: 'Integrated Decision Process & Capstone', 'zh-CN': '综合决策循环与结业评估' },
    summary: { en: 'Structured loop (observe -> range hypothesis -> legal options -> price/goals -> choose -> review) and multi-spot unseen transfer capstone.', 'zh-CN': '六步结构化决策流程与多场景未知实战结业评估。' },
    prerequisites: ['S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10', 'S11', 'R01'],
    assessmentKind: 'rubric',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'R01',
    version: CURRICULUM_VERSION,
    milestone: 'M3',
    track: 'risk',
    title: { en: 'Risk Literacy & Variance', 'zh-CN': '风险认知与波动管理' },
    summary: { en: 'Statistical variance, hand independence, sample-size illusions, tilt, loss chasing, and bankroll literacy.', 'zh-CN': '统计波动、手牌独立性、样本错觉、上头控制与资金认知。' },
    prerequisites: ['R01-intro', 'M06'],
    assessmentKind: 'rubric',
    shipped: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'A01',
    version: CURRICULUM_VERSION,
    milestone: 'M4',
    track: 'electives',
    title: { en: 'Tournament & ICM Bridge', 'zh-CN': '锦标赛与 ICM 进阶桥梁' },
    summary: { en: 'Short stacks, antes, chip EV vs. prize EV, ICM bubble pressure, and dead-button policy.', 'zh-CN': '短码、前注、筹码 EV 与奖金 EV 差异、ICM 泡沫压力与死按钮规则。' },
    prerequisites: ['F08', 'S12'],
    assessmentKind: 'mixed',
    shipped: true,
    optional: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'A02',
    version: CURRICULUM_VERSION,
    milestone: 'M4',
    track: 'electives',
    title: { en: 'Equilibrium & Solver Bridge', 'zh-CN': '均衡理论与求解器桥梁' },
    summary: { en: 'Mixed strategies, exploitability, MDF caveats, and equilibrium vs. exploitative play.', 'zh-CN': '混合策略、可剥削度、MDF 适用前提，以及均衡与剥削的权衡。' },
    prerequisites: ['S12'],
    assessmentKind: 'rubric',
    shipped: true,
    optional: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'A03',
    version: CURRICULUM_VERSION,
    milestone: 'M4',
    track: 'electives',
    title: { en: 'Deep Hand Review', 'zh-CN': '深度手牌复盘方法' },
    summary: { en: 'Annotated replay, counterfactual branching, hypothesis testing, and OHH v1.4.9 public history.', 'zh-CN': '批注回放、反事实分支对比、假设检验以及 OHH v1.4.9 公开牌谱。' },
    prerequisites: ['S12'],
    assessmentKind: 'rubric',
    shipped: true,
    optional: true,
    bypassableByPlacement: false,
    provenanceTag: 'illustrative',
    reviewStatus: 'author_verified',
    sources: DEFAULT_SOURCES,
    license: DEFAULT_LICENSE,
    updatedAt: UPDATED_AT,
  },
];

export const REGISTRY_BY_ID: Readonly<Record<CanonicalModuleId, CurriculumRegistryEntry>> =
  Object.fromEntries(CURRICULUM_REGISTRY.map((entry) => [entry.id, entry])) as Record<
    CanonicalModuleId,
    CurriculumRegistryEntry
  >;

export const M1_MODULE_IDS: readonly CanonicalModuleId[] = [
  'R01-intro',
  'F01',
  'F02',
  'F03',
  'F04',
  'F05',
  'F06',
] as const;

export const M2_MODULE_IDS: readonly CanonicalModuleId[] = [
  'F07',
  'M01',
  'M02',
  'M03',
  'M04',
  'M05',
  'S01',
] as const;

export const M3_MODULE_IDS: readonly CanonicalModuleId[] = [
  'F08',
  'M06',
  'M07',
  'S02',
  'S03',
  'S04',
  'S05',
  'S06',
  'S07',
  'S08',
  'S09',
  'S10',
  'S11',
  'S12',
  'R01',
] as const;

export const M4_MODULE_IDS: readonly CanonicalModuleId[] = [
  'A01',
  'A02',
  'A03',
] as const;

export interface LearningPathStage {
  id: 'stage1' | 'stage2' | 'stage3' | 'stage4';
  title: { en: string; 'zh-CN': string };
  subtitle: { en: string; 'zh-CN': string };
  accent: 'emerald' | 'sky' | 'amber' | 'violet';
  moduleIds: readonly CanonicalModuleId[];
}

export const LEARNING_PATH_STAGES: readonly LearningPathStage[] = [
  {
    id: 'stage1',
    title: { en: 'Stage 1: Learn the Rules', 'zh-CN': '阶段一：掌握规则' },
    subtitle: { en: 'Play your first hand with confidence', 'zh-CN': '看懂牌桌，自信打完第一手牌' },
    accent: 'emerald',
    moduleIds: ['F01', 'F02', 'F03', 'F04', 'F05', 'F06', 'R01-intro'],
  },
  {
    id: 'stage2',
    title: { en: 'Stage 2: Core Table Habits', 'zh-CN': '阶段二：核心牌桌习惯' },
    subtitle: { en: 'Position, starting hands, draws & pot odds', 'zh-CN': '位置、起手牌、听牌与底池赔率' },
    accent: 'sky',
    moduleIds: ['S01', 'M01', 'S03', 'M02', 'M03', 'M05', 'S04'],
  },
  {
    id: 'stage3',
    title: { en: 'Stage 3: Postflop & Math Mastery', 'zh-CN': '阶段三：翻后策略与数学精通' },
    subtitle: { en: 'Street-by-street play, EV, ranges & capstone', 'zh-CN': '逐街实战、期望值、范围思维与结业' },
    accent: 'amber',
    moduleIds: ['S05', 'M04', 'M06', 'M07', 'S02', 'S06', 'S07', 'S08', 'S09', 'S10', 'S11', 'R01', 'S12'],
  },
  {
    id: 'stage4',
    title: { en: 'Stage 4: Special Rules & Advanced', 'zh-CN': '阶段四：特殊规则与进阶选修' },
    subtitle: { en: 'Side pots, live etiquette & elective bridges', 'zh-CN': '边池、线下礼仪与高阶桥梁' },
    accent: 'violet',
    moduleIds: ['F07', 'F08', 'A01', 'A02', 'A03'],
  },
] as const;

export const LEARNING_PATH_ORDER: readonly CanonicalModuleId[] = LEARNING_PATH_STAGES.flatMap(
  (s) => s.moduleIds
);

export const CORE_SHIPPED_MODULE_IDS: readonly CanonicalModuleId[] = CURRICULUM_REGISTRY.filter(
  (m) => m.shipped && !m.optional
).map((m) => m.id);

export const SHIPPED_MODULE_IDS: readonly CanonicalModuleId[] = CURRICULUM_REGISTRY.filter(
  (m) => m.shipped
).map((m) => m.id);

export const CANONICAL_31_IDS: readonly CanonicalModuleId[] = CURRICULUM_REGISTRY.filter(
  (m) => m.id !== 'R01-intro'
).map((m) => m.id);

export interface DagValidationResult {
  valid: boolean;
  errors: string[];
  topologicalOrder: CanonicalModuleId[];
}

/**
 * Validates that every prerequisite references a known module ID and the curriculum graph is a DAG.
 */
export function validateCurriculumDag(
  entries: readonly CurriculumRegistryEntry[] = CURRICULUM_REGISTRY
): DagValidationResult {
  const errors: string[] = [];
  const byId = new Map<CanonicalModuleId, CurriculumRegistryEntry>();
  for (const entry of entries) {
    if (byId.has(entry.id)) {
      errors.push(`Duplicate module ID: ${entry.id}`);
    }
    byId.set(entry.id, entry);
  }

  for (const entry of entries) {
    for (const prereq of entry.prerequisites) {
      if (!byId.has(prereq)) {
        errors.push(`Module ${entry.id} references unknown prerequisite ${prereq}`);
      }
      if (prereq === entry.id) {
        errors.push(`Module ${entry.id} cannot depend on itself`);
      }
    }
  }

  // Kahn's algorithm for cycle detection & topological order
  const inDegree = new Map<CanonicalModuleId, number>();
  const dependents = new Map<CanonicalModuleId, CanonicalModuleId[]>();
  for (const entry of entries) {
    inDegree.set(entry.id, 0);
    dependents.set(entry.id, []);
  }
  for (const entry of entries) {
    for (const prereq of entry.prerequisites) {
      if (!byId.has(prereq)) continue;
      inDegree.set(entry.id, (inDegree.get(entry.id) ?? 0) + 1);
      dependents.get(prereq)?.push(entry.id);
    }
  }

  const queue: CanonicalModuleId[] = [];
  for (const entry of entries) {
    if ((inDegree.get(entry.id) ?? 0) === 0) {
      queue.push(entry.id);
    }
  }

  const topologicalOrder: CanonicalModuleId[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topologicalOrder.push(id);
    for (const dep of dependents.get(id) ?? []) {
      const nextDeg = (inDegree.get(dep) ?? 1) - 1;
      inDegree.set(dep, nextDeg);
      if (nextDeg === 0) {
        queue.push(dep);
      }
    }
  }

  if (topologicalOrder.length !== entries.length) {
    errors.push(
      `Cycle detected in curriculum prerequisites (visited ${topologicalOrder.length} of ${entries.length} modules)`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    topologicalOrder,
  };
}
