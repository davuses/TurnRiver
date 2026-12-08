import type { ExactAssessmentItem, RubricAssessmentItem, ShippedModuleContent } from './types';

function exact(item: Omit<ExactAssessmentItem, 'kind' | 'inputType'>): ExactAssessmentItem {
  return { ...item, kind: 'exact', inputType: 'choice' };
}

function rubric(item: Omit<RubricAssessmentItem, 'kind' | 'reviewStatus'>): RubricAssessmentItem {
  return { ...item, kind: 'rubric', reviewStatus: 'author_verified' };
}

export const M3_FOUNDATIONS_MATH_MODULES: readonly ShippedModuleContent[] = [
  // =========================================================================
  // F08 — Formats, Stack Depth & Live Etiquette
  // =========================================================================
  {
    moduleId: 'F08',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'F08-O1',
        label: {
          en: 'Distinguish cash-game structures from tournament blinds, antes, and stack depth',
          'zh-CN': '区分现金桌与锦标赛的盲注增长、前注（Ante）与筹码深度差异',
        },
      },
      {
        id: 'F08-O2',
        label: {
          en: 'Apply live-room etiquette: acting in turn, binding verbal declarations, and single-chip calls',
          'zh-CN': '掌握线下牌桌礼仪：按顺序行动、口头宣告优先与单筹码跟注规则',
        },
      },
      {
        id: 'F08-O3',
        label: {
          en: 'Recognize house-rule differences (e.g., short postflop completion, live showdowns)',
          'zh-CN': '识别不同扑克室的本地规则差异（如翻后短全下补齐与摊牌礼仪）',
        },
      },
    ],
    assumptions: [
      {
        en: 'TurnRiver’s default engine uses digital-nlhe-cash-v1 (6-max cash, 100 BB, no ante, no rake) as a teaching baseline—not a universal casino rulebook.',
        'zh-CN': 'TurnRiver 默认采用 digital-nlhe-cash-v1（6 人现金桌、100 BB、无前注、无抽水）作为教学基线，不代表所有线下娱乐场细则。',
      },
      {
        en: 'Live etiquette rules below reference Poker TDA 2026 v1.1 and Robert’s Rules of Poker v11; always confirm local house rules before sitting down.',
        'zh-CN': '下方线下礼仪参考 Poker TDA 2026 v1.1 与 Robert’s Rules v11；实际线下游戏前请以当地扑克室规则为准。',
      },
    ],
    failureModes: [
      {
        en: 'Tossing one oversized chip silently expecting a raise—under standard live rules, a single silent oversized chip is a CALL unless you verbally declare “raise” first.',
        'zh-CN': '不发声地扔出一枚大面额筹码以为是加注——按主流线下规则，未口头宣告“Raise”的单枚大筹码会被判为跟注（Call）。',
      },
      {
        en: 'Assuming 100 BB cash strategy transfers unchanged to a 15 BB tournament with Big Blind Ante.',
        'zh-CN': '误以为 100 BB 现金桌策略可以直接照搬到带大盲前注的 15 BB 锦标赛中。',
      },
    ],
    explanation: [
      {
        en: 'In cash games, blinds stay fixed, players may top up or leave between hands, and chips represent direct stack units. In tournaments, blinds escalate on a clock, antes (often Big Blind Ante) enlarge the preflop pot, stacks shrink in BB terms, and losing your last chip eliminates you.',
        'zh-CN': '现金桌盲注固定、牌手可在两手牌之间补码或离桌；锦标赛盲注随时间上涨、常设前注（如大盲前注 BB Ante）放大底池、筹码按 BB 计不断变浅，输光即淘汰。',
      },
      {
        en: 'Live poker adds human mechanics that digital buttons handle automatically: always act in turn, protect your hole cards, announce raises clearly before moving chips (verbal declarations in turn are binding), avoid string bets (adding chips in multiple motions without announcing), and know that silently tossing a single oversized chip facing a bet is ruled a call.',
        'zh-CN': '线下德州需要自行遵守动作礼仪：按顺序行动、保护好底牌、先口头宣告再推筹码（轮到你时的口头宣告具有约束力）、禁止分批推筹码（String Bet），且面对下注时沉默扔出一枚大面额筹码一律视为跟注。',
      },
    ],
    workedExample: {
      id: 'F08-WE-1',
      title: {
        en: 'Worked Example: Single Oversized Chip vs. Verbal Raise',
        'zh-CN': '示例：单枚大面额筹码 vs. 口头宣告加注',
      },
      setup: {
        en: 'Live 1/2 cash game. Opponent bets 15. Hero silently tosses a single 100 chip across the betting line without speaking.',
        'zh-CN': '线下 1/2 现金桌。对手下注 15。Hero 一言不发地将一枚 100 面额的筹码扔过下注线。',
      },
      walkthrough: [
        {
          en: '1. Because Hero did not verbally declare “raise” before releasing the single oversized chip, the dealer rules it a CALL of 15 and returns 85 in change.',
          'zh-CN': '1. 由于 Hero 释放单枚大面额筹码前未口头宣告“加注”，荷官会判为跟注 15 并找零 85。',
        },
        {
          en: '2. If Hero had first said “Raise to 45” (or “Raise”) and then placed the 100 chip, the verbal declaration is binding and the raise stands.',
          'zh-CN': '2. 若 Hero 先口头说“Raise to 45”再放 100 筹码，口头宣告生效，加注成立。',
        },
      ],
      takeaway: {
        en: 'Speak clearly before touching chips in live games—verbal declarations in turn prevent single-chip and string-bet accidents.',
        'zh-CN': '线下游戏先清晰口头宣告再动筹码，可彻底避免单筹码误判与分批下注违规。',
      },
    },
    predictionPrompt: {
      id: 'F08-PRED-1',
      prompt: {
        en: 'In a live game, Opponent bets 20. You silently drop one 100 chip in front of you. What is the standard ruling?',
        'zh-CN': '线下牌局中对手下注 20，你沉默地放出一枚 100 筹码。主流规则会如何判定？',
      },
      options: [
        { id: 'call', label: { en: 'A CALL of 20 (single silent oversized chip rule)', 'zh-CN': '跟注 20（单枚大筹码默认跟注规则）' } },
        { id: 'raise', label: { en: 'A raise to 100', 'zh-CN': '加注至 100' } },
        { id: 'allin', label: { en: 'Automatic all-in', 'zh-CN': '自动全下' } },
      ],
      correctOptionId: 'call',
      revealExplanation: {
        en: 'Under both TDA 2026 and Robert’s Rules of Poker, a single silent oversized chip facing a bet is a call unless you verbally declare a raise first.',
        'zh-CN': '根据 TDA 2026 与 Robert’s Rules，面对下注时未口头宣告的单枚大面额筹码一律判为跟注。',
      },
    },
    widgetKind: 'hand_replayer',
    widgetPresetId: 'm2-replay-sidepot-01',
    assessmentItems: [
      exact({
        itemId: 'F08-Q1',
        moduleId: 'F08',
        objectiveIds: ['F08-O1'],
        fixtureId: 'f08-cash-vs-mtt',
        prompt: {
          en: 'Which structural difference best separates a standard cash game from a tournament?',
          'zh-CN': '哪项结构差异最准确地区分了常规现金桌与锦标赛？',
        },
        hint: {
          en: 'Think about blinds, antes, and whether you can leave or rebuy between hands.',
          'zh-CN': '对比盲注是否上涨、能否随时离桌/补码。',
        },
        options: [
          { id: 'a', label: { en: 'Cash blinds stay fixed and you can top up/leave between hands; tournament blinds escalate and busting eliminates you', 'zh-CN': '现金桌盲注固定且可随时补码/离桌；锦标赛盲注上涨且输光即淘汰' } },
          { id: 'b', label: { en: 'Tournaments use 4 hole cards while cash uses 2', 'zh-CN': '锦标赛发 4 张底牌而现金桌发 2 张' } },
          { id: 'c', label: { en: 'Suits have ranking order in tournaments', 'zh-CN': '锦标赛中花色分大小' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['FORMATS_ANTE'],
        feedbackByError: {
          default: { en: 'Both formats use standard NLHE hand rules; the structural differences are escalating blinds/antes, survival/elimination, and stack depth.', 'zh-CN': '两者牌型规则相同，核心区别在于盲注上涨、前注、淘汰机制与筹码深度变化。' },
        },
        correctFeedback: { en: 'Correct—cash games have fixed blinds and flexible rebuys, while tournaments escalate blinds/antes with elimination.', 'zh-CN': '正确——现金桌盲注固定可补码离桌，锦标赛盲注递增且输光淘汰。' },
      }),
      exact({
        itemId: 'F08-Q2',
        moduleId: 'F08',
        objectiveIds: ['F08-O1'],
        fixtureId: 'f08-bb-ante',
        prompt: {
          en: 'How does adding a Big Blind Ante (1 BB) change the starting pot before preflop action begins?',
          'zh-CN': '加入 1 BB 的大盲前注（BB Ante）后，翻前行动开始前的初始底池有何变化？',
        },
        hint: {
          en: 'Add SB (0.5 BB) + BB (1 BB) + BB Ante (1 BB).',
          'zh-CN': '计算小盲 0.5 BB + 大盲 1 BB + 大盲前注 1 BB。',
        },
        options: [
          { id: 'a', label: { en: 'Starting pot increases from 1.5 BB to 2.5 BB, creating more dead money to contest', 'zh-CN': '初始底池从 1.5 BB 增至 2.5 BB，增加了更多可争夺的死钱' } },
          { id: 'b', label: { en: 'Starting pot stays 1.5 BB because antes are returned after the flop', 'zh-CN': '初始底池仍为 1.5 BB，前注会在翻牌后退回' } },
          { id: 'c', label: { en: 'It raises the minimum legal open to 4 BB', 'zh-CN': '它会把最小合法开池提高到 4 BB' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['FORMATS_ANTE'],
        feedbackByError: {
          default: { en: 'A 1 BB ante adds 1 BB of dead money directly to the pot (1.5 BB -> 2.5 BB) without changing the live wager to call (still 1 BB).', 'zh-CN': '1 BB 前注直接为底池增加 1 BB 死钱（1.5 BB -> 2.5 BB），但跟注额仍为 1 BB。' },
        },
        correctFeedback: { en: 'Correct—antes add dead money to the pot, improving pot odds and increasing the incentive to contest pots.', 'zh-CN': '正确——前注增加底池死钱，改善赔率并提高争夺底池的动力。' },
      }),
      exact({
        itemId: 'F08-Q3',
        moduleId: 'F08',
        objectiveIds: ['F08-O2'],
        fixtureId: 'f08-single-chip',
        prompt: {
          en: 'Facing a 30 bet in a live room, a player silently puts a single 500 chip across the line. What is the ruling?',
          'zh-CN': '线下牌桌面对 30 的下注，一名玩家沉默地将一枚 500 筹码推过线。应如何判定？',
        },
        hint: {
          en: 'Single oversized chip without a verbal raise declaration.',
          'zh-CN': '回忆单枚大面额筹码规则。',
        },
        options: [
          { id: 'a', label: { en: 'A CALL of 30', 'zh-CN': '跟注 30' } },
          { id: 'b', label: { en: 'A raise to 500', 'zh-CN': '加注至 500' } },
          { id: 'c', label: { en: 'An illegal fold', 'zh-CN': '违规弃牌' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['SINGLE_CHIP_RULE'],
        feedbackByError: {
          default: { en: 'A single silent oversized chip facing a bet is ruled a call under standard TDA and Robert’s Rules.', 'zh-CN': '按主流规则，未口头宣告加注的单枚大筹码判为跟注。' },
        },
        correctFeedback: { en: 'Correct—always declare “raise” verbally before tossing a single oversized chip.', 'zh-CN': '正确——若想用大面额筹码加注，务必先口头宣告“Raise”。' },
      }),
      exact({
        itemId: 'F08-Q4',
        moduleId: 'F08',
        objectiveIds: ['F08-O2'],
        fixtureId: 'f08-verbal-binding',
        prompt: {
          en: 'When it is your turn to act live, you say “Raise to 60” and then realize you only grabbed 40 in chips. What applies?',
          'zh-CN': '线下轮到你行动时，你口头说“加注至 60”，但手里只拿出 40 筹码。规则如何处理？',
        },
        hint: {
          en: 'Verbal declarations in turn are binding.',
          'zh-CN': '轮到你行动时的口头宣告具有约束力。',
        },
        options: [
          { id: 'a', label: { en: 'Your verbal declaration in turn is binding—you must put in 60 total', 'zh-CN': '轮到你时的口头宣告生效——你必须补足至 60' } },
          { id: 'b', label: { en: 'Only the chips in your hand count, so it becomes 40', 'zh-CN': '只算手里的筹码，改为 40' } },
          { id: 'c', label: { en: 'Your hand is declared dead immediately', 'zh-CN': '你的手牌立即作废' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['LIVE_VERBAL_BINDING'],
        feedbackByError: {
          default: { en: 'In-turn verbal declarations are binding; the player must complete the announced 60 wager.', 'zh-CN': '轮到你时的口头宣告具有约束力，必须按宣告金额补足至 60。' },
        },
        correctFeedback: { en: 'Correct—verbal action in turn is binding in standard live poker rooms.', 'zh-CN': '正确——按顺序做出的口头宣告在主流线下扑克室具有约束力。' },
      }),
      exact({
        itemId: 'F08-Q5',
        moduleId: 'F08',
        objectiveIds: ['F08-O2'],
        fixtureId: 'f08-string-bet',
        prompt: {
          en: 'What is a “string bet” in live poker, and why is it prohibited?',
          'zh-CN': '线下扑克中的“分批下注（String Bet）”指什么？为何被禁止？',
        },
        hint: {
          en: 'Think about reading an opponent’s reaction between two chip motions.',
          'zh-CN': '思考分两次推筹码时偷看对手反应的不公平优势。',
        },
        options: [
          { id: 'a', label: { en: 'Adding chips in multiple unannounced motions, which could let a player angle-shoot based on opponent reactions', 'zh-CN': '未宣告而分多次往底池添筹码，防止玩家借观察对手反应进行不当试探' } },
          { id: 'b', label: { en: 'Betting on flop, turn, and river in the same hand', 'zh-CN': '在同一手牌的翻牌、转牌、河牌连续下注' } },
          { id: 'c', label: { en: 'Posting both SB and BB in heads-up', 'zh-CN': '单挑局同时下大小盲' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['LIVE_VERBAL_BINDING'],
        feedbackByError: {
          default: { en: 'A string bet is moving chips in multiple unannounced motions on one turn; it is prohibited to prevent angle-shooting.', 'zh-CN': 'String Bet 指单次行动中未先口头宣告而分批推入筹码，规则禁止该行为以防止试探对手反应。' },
        },
        correctFeedback: { en: 'Correct—either announce your total wager verbally first or push all chips in one clean forward motion.', 'zh-CN': '正确——要么先口头报出总额，要么一次性平稳推出全部筹码。' },
      }),
      exact({
        itemId: 'F08-Q6',
        moduleId: 'F08',
        objectiveIds: ['F08-O3'],
        fixtureId: 'f08-house-rule-short-open',
        prompt: {
          en: 'On the flop (BB = 100), a short stack shoves all-in for 50. In digital-nlhe-cash-v1 / TDA, an unacted player’s min raise-to is 150. Why should live players still check house rules?',
          'zh-CN': '翻牌圈（BB = 100）短码全下 50。在 digital-nlhe-cash-v1 / TDA 中未行动玩家的最小加注至为 150。为何线下玩家仍需确认本地规则？',
        },
        hint: {
          en: 'Some live cash rooms allow "completing" a short opening bet to 1 full BB (100).',
          'zh-CN': '部分线下现金桌允许将短额开池“补齐”至 1 BB（100）。',
        },
        options: [
          { id: 'a', label: { en: 'Some live cash rooms permit “completing” to 1 full BB (100) instead of W + R (150), so local house rules govern live edge cases', 'zh-CN': '部分线下现金桌允许“补齐”至 1 BB（100）而非 W + R（150），边缘细则以当地扑克室为准' } },
          { id: 'b', label: { en: 'Because TurnRiver’s digital ruleset is illegal everywhere', 'zh-CN': '因为数字规则集在所有地方都无效' } },
          { id: 'c', label: { en: 'Because short all-ins are always refunded before anyone can call', 'zh-CN': '因为短全下总是直接退回' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['FORMATS_ANTE'],
        feedbackByError: {
          default: { en: 'TurnRiver follows TDA/online W + R = 150, while noting that some live cash rooms use a "complete to 1 BB" house rule.', 'zh-CN': 'TurnRiver 遵循 TDA/线上通用的 W + R = 150，同时明确提示部分线下现金桌存在“补齐至 1 BB”的本地规则。' },
        },
        correctFeedback: { en: 'Correct—knowing which rules are universal and which vary by room keeps you sharp both online and live.', 'zh-CN': '正确——分清通用规则与场地差异，能让你在线上线下都游刃有余。' },
      }),
    ],
    remediationItems: [
      exact({
        itemId: 'F08-REM-1',
        moduleId: 'F08',
        objectiveIds: ['F08-O2'],
        fixtureId: 'f08-rem-single-chip',
        isRemediationPool: true,
        prompt: {
          en: 'Fresh Check: Facing a 25 bet live, you want to raise to 75 using a single 100 chip. What must you do first?',
          'zh-CN': '新题复测：线下面对 25 下注，你想用一枚 100 筹码加注至 75。你必须先做什么？',
        },
        hint: { en: 'Speak before releasing the single chip.', 'zh-CN': '在放筹码前先开口宣告。' },
        options: [
          { id: 'a', label: { en: 'Verbally announce “Raise to 75” before placing the 100 chip', 'zh-CN': '先口头宣告“加注至 75”，再放下 100 筹码' } },
          { id: 'b', label: { en: 'Toss the 100 chip silently and wave your hand', 'zh-CN': '沉默扔出 100 筹码并挥手示意' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['SINGLE_CHIP_RULE', 'LIVE_VERBAL_BINDING'],
        feedbackByError: { default: { en: 'Always announce “Raise to 75” verbally before releasing a single oversized chip.', 'zh-CN': '务必先口头宣告“加注至 75”，再放下单枚大筹码。' } },
        correctFeedback: { en: 'Cleared! Verbalizing your raise first prevents single-chip call rulings.', 'zh-CN': '复测通过！先口头宣告加注即可避免被判跟注。' },
      }),
      exact({
        itemId: 'F08-REM-2',
        moduleId: 'F08',
        objectiveIds: ['F08-O1'],
        fixtureId: 'f08-rem-ante',
        isRemediationPool: true,
        prompt: {
          en: 'Fresh Check: Why does a 15 BB tournament stack with a BB Ante play very differently from a 100 BB cash game?',
          'zh-CN': '新题复测：为什么带大盲前注的 15 BB 锦标赛与 100 BB 现金桌打法截然不同？',
        },
        hint: { en: 'Compare stack-to-pot ratio and elimination risk.', 'zh-CN': '对比筹码底池比与淘汰风险。' },
        options: [
          { id: 'a', label: { en: 'Bigger preflop dead money plus shallow stacks compress SPR and make survival/shove-fold thresholds dominant', 'zh-CN': '更大的翻前死钱与浅筹码压缩了 SPR，推挤与淘汰压力成为主导因素' } },
          { id: 'b', label: { en: 'Because flushes beat full houses in tournaments', 'zh-CN': '因为锦标赛同花大于葫芦' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['FORMATS_ANTE'],
        feedbackByError: { default: { en: 'Shallow stacks, antes, and elimination risk fundamentally change preflop and postflop thresholds.', 'zh-CN': '浅筹码、前注与淘汰风险会从根本上改变翻前与翻后门槛。' } },
        correctFeedback: { en: 'Cleared! Always anchor strategy to format, blinds/antes, and effective stack depth.', 'zh-CN': '复测通过！始终结合赛制、前注与有效后手制定策略。' },
      }),
    ],
  },

  // =========================================================================
  // M06 — Expected Value, Sunk Cost & Fold Equity
  // =========================================================================
  {
    moduleId: 'M06',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'M06-O1',
        label: {
          en: 'Compute incremental calling EV with fold baseline = 0 and reject sunk-cost thinking',
          'zh-CN': '以弃牌基准 EV = 0 计算增量跟注期望值，彻底摒弃沉没成本谬误',
        },
      },
      {
        id: 'M06-O2',
        label: {
          en: 'Compute pure-bluff break-even fold equity alpha = B / (P_prior + B) in terminal toy models',
          'zh-CN': '在终局简化模型中计算纯诈唬盈亏平衡弃牌率 α = B / (P_prior + B)',
        },
      },
      {
        id: 'M06-O3',
        label: {
          en: 'Combine fold equity and showdown equity in the terminal semi-bluff toy model',
          'zh-CN': '在终局半诈唬模型中结合弃牌率与摊牌胜率评估 EV',
        },
      },
    ],
    assumptions: [
      {
        en: 'Terminal EV formulas assume zero rake and no further betting after the current decision (single caller or all fold).',
        'zh-CN': '终局 EV 公式假设零抽水且当前决策后不再有后续下注（要么全弃，要么单人跟注直达摊牌）。',
      },
      {
        en: 'Pure-bluff α and terminal semi-bluff EV are simplified toy models—they do NOT automatically generalize to multiway or multi-street pots with raises.',
        'zh-CN': '纯诈唬 α 与终局半诈唬 EV 均属简化玩具模型，不可直接套用于含加注的多人或多街底池。',
      },
    ],
    failureModes: [
      {
        en: 'Sunk-Cost Fallacy: “I already put 60 BB into the pot, so I am pot-committed and must call.” Chips already in the center belong to the pot, never to you—fold is always 0 incremental EV.',
        'zh-CN': '沉没成本谬误：“我已经投了 60 BB，套池了必须跟。”已进底池的筹码不再属于你——此刻弃牌的增量 EV 永远是 0。',
      },
      {
        en: 'Conflating a winning -EV call with a good decision (Outcome Bias).',
        'zh-CN': '把一次侥幸赢下的 -EV 跟注当成好决策（结果偏差）。',
      },
    ],
    explanation: [
      {
        en: 'Expected Value (EV) measures your average chip gain or loss from THIS decision point forward. Because chips already committed belong to the pot, folding always has incremental EV = 0. Calling a terminal bet C to contest P_elig has EV_call = e × (P_elig + C) − C. Even if you invested 80 BB earlier, a −5 BB call is still worse than folding (0 BB).',
        'zh-CN': '期望值（EV）衡量从“当前这一步”往后的平均筹码盈亏。之前投入的筹码已成沉没成本，因此此刻弃牌的增量 EV 恒为 0。终局跟注增量 C 争夺可赢底池 P_elig 的公式为 EV_call = e × (P_elig + C) − C。哪怕前面已投入 80 BB，做 −5 BB 的跟注依然不如 0 BB 的弃牌。',
      },
      {
        en: 'When betting as a pure bluff of size B into P_prior with 0% equity when called (terminal toy model), your EV is f × P_prior − (1 − f) × B, which breaks even at fold frequency α = B / (P_prior + B). A half-pot bluff (B = 0.5P) needs α = 0.5 / 1.5 = 33.33% folds; a full-pot bluff needs 50.00%. When your bluff also has equity e when called (terminal semi-bluff), EV = f × P_prior + (1 − f) × [e × (P_prior + 2B) − B].',
        'zh-CN': '在终局玩具模型中，向 P_prior 底池纯诈唬 B（被跟注后胜率为 0%）时，EV = f × P_prior − (1 − f) × B，盈亏平衡所需弃牌率为 α = B / (P_prior + B)。半池诈唬需 33.33% 弃牌率，满池需 50.00%。若被跟注后仍有胜率 e（终局半诈唬），EV = f × P_prior + (1 − f) × [e × (P_prior + 2B) − B]。',
      },
    ],
    workedExample: {
      id: 'M06-WE-1',
      title: {
        en: 'Worked Example: Half-Pot Pure Bluff & Sunk-Cost Trap',
        'zh-CN': '示例：半池纯诈唬 α 与沉没成本陷阱',
      },
      setup: {
        en: 'River pot P_prior = 100. Hero has missed draw (0% equity if called) and considers bluffing B = 50. Opponent folds 40% of the time (f = 0.40).',
        'zh-CN': '河牌底池 P_prior = 100。Hero 听牌落空（被跟注胜率 0%），考虑诈唬 B = 50。假设对手弃牌率 f = 40%。',
      },
      walkthrough: [
        {
          en: '1. Break-even fold equity: α = 50 / (100 + 50) = 50 / 150 = 33.33%.',
          'zh-CN': '1. 盈亏平衡弃牌率：α = 50 / (100 + 50) = 33.33%。',
        },
        {
          en: '2. Expected value: EV = 0.40 × 100 − 0.60 × 50 = 40 − 30 = +10 chips (+0.10 BB at 100=1 BB).',
          'zh-CN': '2. 期望值：EV = 0.40 × 100 − 0.60 × 50 = 40 − 30 = +10 筹码。',
        },
        {
          en: '3. Notice that chips Hero put in on earlier streets do NOT appear in the formula—only current P_prior and incremental B matter.',
          'zh-CN': '3. 注意前面几条街的投入不进入公式——只有当前底池 P_prior 与本次增量下注 B 决定 EV。',
        },
      ],
      takeaway: {
        en: 'Ignore sunk chips; compare every action’s incremental EV against Fold = 0.',
        'zh-CN': '忘记沉没筹码；将每个动作的增量 EV 与“弃牌 = 0”直接对比。',
      },
    },
    predictionPrompt: {
      id: 'M06-PRED-1',
      prompt: {
        en: 'You already put 70 BB into a pot. On the river, Villain shoves your last 30 BB into a 140 BB pot (P_elig = 170 BB, C = 30 BB). You know your exact equity is 10%. Should you call because you already put 70 BB in?',
        'zh-CN': '你已向底池投入 70 BB。河牌对手全下你剩余 30 BB，使可赢底池 P_elig = 170 BB，跟注额 C = 30 BB。假设你确切胜率仅 10%，是否因已投入 70 BB 而必须跟注？',
      },
      options: [
        { id: 'fold', label: { en: 'No—Fold (EV = 0). Calling has EV = 0.10 × 200 − 30 = −10 BB; the 70 BB is sunk.', 'zh-CN': '不——应弃牌（EV = 0）。跟注 EV = 0.10 × 200 − 30 = −10 BB；那 70 BB 已是沉没成本。' } },
        { id: 'call', label: { en: 'Yes—you are pot committed after putting 70 BB in.', 'zh-CN': '是——投入 70 BB 后已经套池必须跟注。' } },
      ],
      correctOptionId: 'fold',
      revealExplanation: {
        en: 'ReqEq = 30 / (170 + 30) = 15%. With 10% equity, calling loses 10 BB on average compared to folding (0 BB). Past chips never justify a −EV call.',
        'zh-CN': '所需胜率 = 30 / 200 = 15%。10% 胜率跟注平均再亏 10 BB，而弃牌亏损为 0。沉没成本从不构成跟注理由。',
      },
    },
    widgetKind: 'pot_odds_workbench',
    widgetPresetId: 'm05_half_pot',
    assessmentItems: [
      exact({
        itemId: 'M06-Q1',
        moduleId: 'M06',
        objectiveIds: ['M06-O1'],
        fixtureId: 'm06-terminal-ev-pos',
        prompt: {
          en: 'River all-in: P_elig = 150, Hero incremental call C = 50, Hero equity e = 30%. What is Hero’s incremental EV_call?',
          'zh-CN': '河牌全下：P_elig = 150，Hero 增量跟注 C = 50，胜率 e = 30%。Hero 的增量 EV_call 是多少？',
        },
        hint: { en: 'EV_call = e × (P_elig + C) − C = 0.30 × 200 − 50.', 'zh-CN': '套用 EV_call = e × (P_elig + C) − C。' },
        options: [
          { id: 'a', label: { en: '+10 chips', 'zh-CN': '+10 筹码' } },
          { id: 'b', label: { en: '−5 chips', 'zh-CN': '−5 筹码' } },
          { id: 'c', label: { en: '+60 chips', 'zh-CN': '+60 筹码' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['FOLD_BASELINE_ZERO'],
        feedbackByError: { default: { en: '0.30 × (150 + 50) − 50 = 60 − 50 = +10 chips.', 'zh-CN': '0.30 × (150 + 50) − 50 = 60 − 50 = +10 筹码。' } },
        correctFeedback: { en: 'Correct—+10 chips vs. Fold = 0.', 'zh-CN': '正确——比弃牌（0）高出 +10 筹码。' },
      }),
      exact({
        itemId: 'M06-Q2',
        moduleId: 'M06',
        objectiveIds: ['M06-O1'],
        fixtureId: 'm06-sunk-cost',
        prompt: {
          en: 'Hero invested 400 chips on flop/turn. On the river, folding leaves Hero with 200 chips remaining. What is the incremental EV of folding right now?',
          'zh-CN': 'Hero 在翻牌和转牌共投入 400 筹码。河牌弃牌后 Hero 还剩 200 筹码。此刻弃牌的增量 EV 是多少？',
        },
        hint: { en: 'Prior chips are already in the pot.', 'zh-CN': '之前投入的筹码已归底池所有。' },
        options: [
          { id: 'a', label: { en: '0 chips (prior 400 is sunk cost)', 'zh-CN': '0 筹码（之前的 400 为沉没成本）' } },
          { id: 'b', label: { en: '−400 chips', 'zh-CN': '−400 筹码' } },
          { id: 'c', label: { en: '+200 chips', 'zh-CN': '+200 筹码' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['SUNK_COST', 'FOLD_BASELINE_ZERO'],
        feedbackByError: { default: { en: 'From the current decision node forward, folding always has incremental EV = 0; the earlier 400 is sunk.', 'zh-CN': '从当前节点往后算，弃牌增量 EV 恒为 0，之前的 400 属于沉没成本。' } },
        correctFeedback: { en: 'Correct—setting Fold = 0 eliminates sunk-cost traps cleanly.', 'zh-CN': '正确——以弃牌 = 0 为基准可以彻底避开沉没成本陷阱。' },
      }),
      exact({
        itemId: 'M06-Q3',
        moduleId: 'M06',
        objectiveIds: ['M06-O2'],
        fixtureId: 'm06-alpha-half-pot',
        prompt: {
          en: 'In a terminal river toy model, Hero makes a pure bluff of B = 50 into P_prior = 100 (0% equity if called). What exact fold frequency α breaks even?',
          'zh-CN': '终局河牌模型中，Hero 向 P_prior = 100 的底池纯诈唬 B = 50（被跟注 0% 胜率）。盈亏平衡所需弃牌率 α 是多少？',
        },
        hint: { en: 'α = B / (P_prior + B).', 'zh-CN': '公式：α = B / (P_prior + B)。' },
        options: [
          { id: 'a', label: { en: '33.33% (50 / 150)', 'zh-CN': '33.33%（50 / 150）' } },
          { id: 'b', label: { en: '50.00% (50 / 100)', 'zh-CN': '50.00%（50 / 100）' } },
          { id: 'c', label: { en: '25.00% (50 / 200)', 'zh-CN': '25.00%（50 / 200）' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['PURE_BLUFF_ALPHA'],
        feedbackByError: { default: { en: 'Risk 50 to win 100: α = 50 / (100 + 50) = 1/3 = 33.33%. (25% is the caller’s pot odds, not the bluffer’s α!)', 'zh-CN': '冒 50 的风险赢 100：α = 50 / (100 + 50) = 33.33%（注意 25% 是跟注方的底池赔率，不是诈唬方的 α）。' } },
        correctFeedback: { en: 'Correct—a half-pot pure bluff needs Villain to fold > 33.33% of the time.', 'zh-CN': '正确——半池纯诈唬需要对手弃牌率超过 33.33%。' },
      }),
      exact({
        itemId: 'M06-Q4',
        moduleId: 'M06',
        objectiveIds: ['M06-O2'],
        fixtureId: 'm06-alpha-full-pot',
        prompt: {
          en: 'In the same terminal river toy model, Hero bluffs full pot: B = 100 into P_prior = 100. What fold frequency α breaks even?',
          'zh-CN': '同一终局河牌模型中，Hero 满池诈唬：向 P_prior = 100 下注 B = 100。盈亏平衡弃牌率 α 是多少？',
        },
        hint: { en: 'α = 100 / (100 + 100).', 'zh-CN': '计算 100 / (100 + 100)。' },
        options: [
          { id: 'a', label: { en: '50.00% (100 / 200)', 'zh-CN': '50.00%（100 / 200）' } },
          { id: 'b', label: { en: '33.33% (100 / 300)', 'zh-CN': '33.33%（100 / 300）' } },
          { id: 'c', label: { en: '66.67% (200 / 300)', 'zh-CN': '66.67%（200 / 300）' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['PURE_BLUFF_ALPHA'],
        feedbackByError: { default: { en: 'Full-pot pure bluff risks 100 to win 100, so α = 100 / 200 = 50.00%.', 'zh-CN': '满池纯诈唬冒 100 风险赢 100，故 α = 100 / 200 = 50.00%。' } },
        correctFeedback: { en: 'Correct—larger bluffs demand higher fold equity to break even.', 'zh-CN': '正确——更大的诈唬尺度要求更高的弃牌率才能盈亏平衡。' },
      }),
      exact({
        itemId: 'M06-Q5',
        moduleId: 'M06',
        objectiveIds: ['M06-O3'],
        fixtureId: 'm06-semibluff-ev',
        prompt: {
          en: 'Terminal semi-bluff shove: P_prior = 100, Hero shoves B = 100. Villain folds f = 40% of the time; when called (60%), Hero has e = 30% showdown equity. What is EV?',
          'zh-CN': '终局半诈唬全下：P_prior = 100，Hero 全下 B = 100。对手 40% 弃牌；被跟注（60%）时 Hero 有 30% 胜率。EV 是多少？',
        },
        hint: { en: 'EV = 0.40 × 100 + 0.60 × [0.30 × (100 + 200) − 100].', 'zh-CN': '套用 EV = 0.40 × 100 + 0.60 × [0.30 × 300 − 100]。' },
        options: [
          { id: 'a', label: { en: '+34 chips (fold equity +40, called branch −6)', 'zh-CN': '+34 筹码（弃牌分支 +40，被跟注分支 −6）' } },
          { id: 'b', label: { en: '−20 chips (because 40% < 50% pure-bluff alpha)', 'zh-CN': '−20 筹码（因为 40% 小于纯诈唬的 50%）' } },
          { id: 'c', label: { en: '+90 chips', 'zh-CN': '+90 筹码' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['PURE_BLUFF_ALPHA'],
        feedbackByError: { default: { en: '0.40 × 100 = +40; when called, 0.30 × 300 − 100 = −10, weighted by 0.60 gives −6. Total EV = +34.', 'zh-CN': '弃牌得 0.40 × 100 = +40；被跟注时 0.30 × 300 − 100 = −10，乘以 60% 得 −6。合计 +34。' } },
        correctFeedback: { en: 'Correct—backup showdown equity lets a semi-bluff profit even when fold equity alone is below pure-bluff α.', 'zh-CN': '正确——后备摊牌胜率让半诈唬即便弃牌率低于纯诈唬 α 也能大幅盈利。' },
      }),
      exact({
        itemId: 'M06-Q6',
        moduleId: 'M06',
        objectiveIds: ['M06-O1', 'M06-O3'],
        fixtureId: 'm06-toy-model-boundary',
        prompt: {
          en: 'Why must learners NOT apply the terminal semi-bluff formula blindly to a 3-way flop bet with deep stacks behind?',
          'zh-CN': '为什么不能把终局半诈唬公式直接照搬到深筹码三人翻牌圈下注中？',
        },
        hint: { en: 'Check the toy model assumptions: single caller, no raises, no future streets.', 'zh-CN': '对照玩具模型前提：单人跟注、无加注、无后续街。' },
        options: [
          { id: 'a', label: { en: 'Multiway pots require multiple opponents to fold and deep stacks allow raises and future betting that change realized equity', 'zh-CN': '多人底池需要多位对手同时弃牌，且深筹码存在反加与后续下注，会改变实际胜率实现' } },
          { id: 'b', label: { en: 'Because EV formulas only work on odd-numbered chips', 'zh-CN': '因为 EV 公式只适用于奇数筹码' } },
          { id: 'c', label: { en: 'Because fold equity is always 0% on the flop', 'zh-CN': '因为翻牌圈弃牌率永远是 0%' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['SUNK_COST'],
        feedbackByError: { default: { en: 'The terminal toy model assumes either everyone folds or one caller goes straight to showdown—multiway raises and future streets break that simplification.', 'zh-CN': '终局模型假设全弃或单人跟注直达摊牌；多人反加与后续下注打破了这一简化前提。' } },
        correctFeedback: { en: 'Correct—knowing a formula’s assumptions is just as important as computing it.', 'zh-CN': '正确——清楚公式的适用边界与会算公式同样重要。' },
      }),
    ],
    remediationItems: [
      exact({
        itemId: 'M06-REM-1',
        moduleId: 'M06',
        objectiveIds: ['M06-O1'],
        fixtureId: 'm06-rem-sunk',
        isRemediationPool: true,
        prompt: {
          en: 'Fresh Check: You invested 50 BB earlier and now face a 10 BB river bet into P_elig = 110 BB (ReqEq = 10/120 = 8.33%). Your hand has 0% equity against Villain’s range. Best action?',
          'zh-CN': '新题复测：你前面已投入 50 BB，河牌面对 10 BB 下注（P_elig = 110 BB，需 8.33% 胜率），但你的牌对对手范围胜率为 0%。最佳动作？',
        },
        hint: { en: 'Compare EV_call = −10 BB against Fold = 0 BB.', 'zh-CN': '比较跟注 EV = −10 BB 与弃牌 EV = 0 BB。' },
        options: [
          { id: 'a', label: { en: 'Fold (0 BB > −10 BB; prior 50 BB is sunk)', 'zh-CN': '弃牌（0 BB > −10 BB；前 50 BB 是沉没成本）' } },
          { id: 'b', label: { en: 'Call because the pot is huge', 'zh-CN': '跟注，因为底池很大' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['SUNK_COST', 'FOLD_BASELINE_ZERO'],
        feedbackByError: { default: { en: 'With 0% equity, calling loses 10 BB every time while folding loses 0 from here.', 'zh-CN': '0% 胜率跟注必亏 10 BB，而弃牌增量盈亏为 0。' } },
        correctFeedback: { en: 'Cleared! Sunk chips never turn a −EV call into a +EV call.', 'zh-CN': '复测通过！沉没筹码永远不会把负 EV 跟注变成正 EV。' },
      }),
      exact({
        itemId: 'M06-REM-2',
        moduleId: 'M06',
        objectiveIds: ['M06-O2'],
        fixtureId: 'm06-rem-alpha',
        isRemediationPool: true,
        prompt: {
          en: 'Fresh Check: Pure river bluff of B = 25 into P_prior = 75 (1/3 pot). What fold frequency α breaks even?',
          'zh-CN': '新题复测：河牌向 P_prior = 75 纯诈唬 B = 25（1/3 底池）。盈亏平衡弃牌率 α 是多少？',
        },
        hint: { en: 'α = 25 / (75 + 25).', 'zh-CN': '计算 25 / (75 + 25)。' },
        options: [
          { id: 'a', label: { en: '25.00% (25 / 100)', 'zh-CN': '25.00%（25 / 100）' } },
          { id: 'b', label: { en: '33.33% (25 / 75)', 'zh-CN': '33.33%（25 / 75）' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['PURE_BLUFF_ALPHA'],
        feedbackByError: { default: { en: 'α = 25 / (75 + 25) = 25 / 100 = 25.00%.', 'zh-CN': 'α = 25 / (75 + 25) = 25.00%。' } },
        correctFeedback: { en: 'Cleared! 1/3-pot pure bluff breaks even at 25% fold frequency.', 'zh-CN': '复测通过！1/3 底池纯诈唬只需 25% 弃牌率即可盈亏平衡。' },
      }),
    ],
  },

  // =========================================================================
  // M07 — Future Betting, Implied Odds & Equity Realization (Mixed)
  // =========================================================================
  {
    moduleId: 'M07',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'M07-O1',
        label: {
          en: 'Compute simplified conditional implied winnings W = C(1−p)/p − P_elig with its assumptions',
          'zh-CN': '计算简化条件隐含盈利 W = C(1−p)/p − P_elig 并理解其前提条件',
        },
      },
      {
        id: 'M07-O2',
        label: {
          en: 'Distinguish exact 11.76% flop set-or-better probability from the 15×–20× set-mining heuristic',
          'zh-CN': '区分精确的 11.76% 翻牌中暗三及以上概率与 15×–20× 买暗三经验法则',
        },
      },
      {
        id: 'M07-O3',
        label: {
          en: 'Evaluate reverse implied odds and equity realization across stack depth and position',
          'zh-CN': '结合筹码深度与位置评估反向隐含赔率与胜率实现',
        },
      },
    ],
    assumptions: [
      {
        en: 'W = C(1−p)/p − P_elig is conditional average net winnings AFTER hitting and winning, assuming 0 extra losses when missing and no adverse redraws.',
        'zh-CN': 'W = C(1−p)/p − P_elig 表示“击中且获胜时”需额外赢取的平均净筹码，假设未中不再亏损且无被反超情况。',
      },
      {
        en: '11.76% (2,304 / 19,600) is exact flop set-or-better hit rate; seeking 15×–20× call in effective stacks is an illustrative heuristic, never a rigid law.',
        'zh-CN': '11.76%（2,304 / 19,600）是精确的翻牌命中率；15×–20× 有效筹码法则是教学经验参考，而非刚性定律。',
      },
    ],
    failureModes: [
      {
        en: 'Assuming implied odds exist when stacks are shallow (effective stack < W means you literally cannot win enough chips even if Villain pays off 100% of the time).',
        'zh-CN': '在浅筹码时幻想隐含赔率（当有效后手小于 W 时，即便对手 100% 买单你也赢不到足够筹码）。',
      },
      {
        en: 'Ignoring reverse implied odds with dominated hands (e.g., KJo facing an early-position 3-bet) where hitting top pair loses big pots to AK/KQ.',
        'zh-CN': '忽视被压制手牌（如 KJo 面对前位 3-Bet）的反向隐含赔率：击中顶对反而在大底池输给 AK/KQ。',
      },
    ],
    explanation: [
      {
        en: 'When chips remain behind after your call, immediate pot odds tell only part of the story. Implied odds estimate how much extra you must win on future streets when you hit (W = C × (1 − p) / p − P_elig). Conversely, reverse implied odds measure how much extra you stand to lose when you make a second-best hand.',
        'zh-CN': '当跟注后仍有剩余后手时，即时底池赔率只是故事的一半。隐含赔率衡量击中后需在后续街额外赢回多少（W = C × (1 − p) / p − P_elig）；反向隐含赔率则衡量做成“第二大牌”时可能额外亏损多少。',
      },
      {
        en: 'A pocket pair flops a set or better exactly 1 − C(48,3)/C(50,3) = 11.76% (~7.5-to-1 against). Because you will not always get paid—and sometimes lose set-over-set—many players use a 15×–20× effective-stack heuristic as a starting point, adjusted for position and opponent willingness to pay off. Position also boosts equity realization: acting last lets you see free cards and control pot size.',
        'zh-CN': '口袋对在翻牌击中暗三或更强的精确概率为 11.76%（约 7.5 比 1 落空）。由于击中后对手未必买单且偶尔遭遇大暗三撞小暗三，玩家常以 15×–20× 跟注额的有效后手作为经验参考。位置同样显著提升胜率实现（Equity Realization）：后位更容易免费看牌并控制底池。',
      },
    ],
    workedExample: {
      id: 'M07-WE-1',
      title: {
        en: 'Worked Example: Conditional Implied Winnings W = 61.11',
        'zh-CN': '示例：条件隐含盈利 W = 61.11',
      },
      setup: {
        en: 'Flop pot P_prior = 100. Villain bets B = 50 (so P_elig = 150, C = 50). Hero has 9 clean flush outs on the flop (U = 47, p = 9/47 ≈ 19.15%).',
        'zh-CN': '翻牌底池 P_prior = 100。对手下注 B = 50（故 P_elig = 150，C = 50）。Hero 持 9 张干净同花补牌（U = 47，单张命中率 p = 9/47 ≈ 19.15%）。',
      },
      walkthrough: [
        {
          en: '1. Immediate pot odds require 50 / (150 + 50) = 25.00%, higher than 19.15% next-card hit rate.',
          'zh-CN': '1. 即时赔率要求 50 / 200 = 25.00%，高于下一张牌 19.15% 的命中率。',
        },
        {
          en: '2. Required extra net winnings conditional on hitting turn and winning: W = 50 × (38/9) − 150 = 211.11 − 150 = 61.11 chips.',
          'zh-CN': '2. 击中转牌且获胜时需额外赢取：W = 50 × (38/9) − 150 = 61.11 筹码。',
        },
        {
          en: '3. If Villain only has 40 chips behind, even 100% payoff cannot reach 61.11 (unless Hero also realizes equity via free river cards).',
          'zh-CN': '3. 若对手后手仅剩 40 筹码，即便 100% 买单也不够 61.11（除非还能通过免费河牌实现胜率）。',
        },
      ],
      takeaway: {
        en: 'Always check remaining effective stacks before invoking implied odds.',
        'zh-CN': '用隐含赔率找借口跟注前，先看剩余有效后手够不够赢回 W。',
      },
    },
    predictionPrompt: {
      id: 'M07-PRED-1',
      prompt: {
        en: 'You hold 5♠ 5♦. What is the exact probability of flopping a set or better (trips, full house, or quads)?',
        'zh-CN': '你持 5♠ 5♦。翻牌击中暗三或更强（暗三、葫芦或四条）的精确概率是多少？',
      },
      options: [
        { id: 'a', label: { en: '11.76% (about 1 in 8.5 flops)', 'zh-CN': '11.76%（约每 8.5 次翻牌中 1 次）' } },
        { id: 'b', label: { en: '25.00% (1 in 4 flops)', 'zh-CN': '25.00%（每 4 次翻牌中 1 次）' } },
        { id: 'c', label: { en: '4.00% (1 in 25 flops)', 'zh-CN': '4.00%（每 25 次翻牌中 1 次）' } },
      ],
      correctOptionId: 'a',
      revealExplanation: {
        en: '1 − C(48,3)/C(50,3) = 2,304 / 19,600 = 11.76%. Remember this is hit probability, not guaranteed win probability.',
        'zh-CN': '1 − C(48,3)/C(50,3) = 2,304 / 19,600 = 11.76%。注意这是命中率，不等于必胜率。',
      },
    },
    widgetKind: 'pot_odds_workbench',
    widgetPresetId: 'm05_half_pot',
    assessmentItems: [
      exact({
        itemId: 'M07-Q1',
        moduleId: 'M07',
        objectiveIds: ['M07-O1'],
        fixtureId: 'm07-implied-w',
        prompt: {
          en: 'P_prior = 100, Villain bets B = 50 (P_elig = 150, C = 50). With p = 9/47 next-card hit probability, what is the simplified conditional implied winnings W needed to break even?',
          'zh-CN': 'P_prior = 100，对手下注 B = 50（P_elig = 150，C = 50）。单张命中率 p = 9/47，盈亏平衡所需条件隐含盈利 W 约为多少？',
        },
        hint: { en: 'W = 50 × (38 / 9) − 150.', 'zh-CN': '计算 50 × (38 / 9) − 150。' },
        options: [
          { id: 'a', label: { en: '61.11 chips', 'zh-CN': '61.11 筹码' } },
          { id: 'b', label: { en: '11.11 chips', 'zh-CN': '11.11 筹码' } },
          { id: 'c', label: { en: '150.00 chips', 'zh-CN': '150.00 筹码' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['IMPLIED_ODDS_MATH'],
        feedbackByError: { default: { en: 'W = C(1−p)/p − P_elig = 50 × (38/9) − 150 = 211.11 − 150 = 61.11 chips.', 'zh-CN': 'W = 50 × (38/9) − 150 = 61.11 筹码。' } },
        correctFeedback: { en: 'Correct—61.11 extra chips on average when you hit and win.', 'zh-CN': '正确——击中且获胜时平均还需额外赢回 61.11 筹码。' },
      }),
      exact({
        itemId: 'M07-Q2',
        moduleId: 'M07',
        objectiveIds: ['M07-O2'],
        fixtureId: 'm07-set-prob',
        prompt: {
          en: 'Which statement accurately distinguishes mathematical fact from heuristic in set mining?',
          'zh-CN': '哪项表述准确区分了买暗三中的数学事实与经验法则？',
        },
        hint: { en: 'Exact probability vs. 15x–20x stack heuristic.', 'zh-CN': '区分精确命中率与 15×–20× 后手经验法则。' },
        options: [
          { id: 'a', label: { en: '11.76% flop set-or-better hit rate is mathematical fact; 15×–20× effective stacks is a flexible starting heuristic', 'zh-CN': '11.76% 翻牌命中暗三及以上是数学事实；15×–20× 有效后手是灵活的经验起点' } },
          { id: 'b', label: { en: '20× effective stacks guarantees positive EV against any opponent', 'zh-CN': '20× 有效后手对任何对手都保证正 EV' } },
          { id: 'c', label: { en: '11.76% is your exact win rate whenever you call preflop with a pair', 'zh-CN': '11.76% 是口袋对翻前跟注的精确胜率' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['SET_MINING_HEURISTIC'],
        feedbackByError: { default: { en: '11.76% is exact hit probability (not win probability), while 15×–20× is a context-dependent heuristic.', 'zh-CN': '11.76% 是精确命中率而非胜率，15×–20× 则是依赖对手与位置的经验法则。' } },
        correctFeedback: { en: 'Correct—keep exact math and heuristics clearly separated.', 'zh-CN': '正确——始终区分精确数学与经验法则。' },
      }),
      exact({
        itemId: 'M07-Q3',
        moduleId: 'M07',
        objectiveIds: ['M07-O3'],
        fixtureId: 'm07-reverse-implied',
        prompt: {
          en: 'Which hand suffers the MOST severe reverse implied odds when calling a tight UTG 3-bet out of position?',
          'zh-CN': '在不利位跟注紧手 UTG 的 3-Bet 时，哪手牌面临最严重的反向隐含赔率？',
        },
        hint: { en: 'Think about dominated offsuit broadways that make second-best top pairs.', 'zh-CN': '思考容易被 AK/AQ/KK 压制的非同花高张。' },
        options: [
          { id: 'a', label: { en: 'KJo (dominated by AK, KQ, AA, KK, JJ when it makes top pair)', 'zh-CN': 'KJo（击中顶对时容易被 AK、KQ、AA、KK、JJ 压制）' } },
          { id: 'b', label: { en: 'AA (strongest starting hand)', 'zh-CN': 'AA（最强起手牌）' } },
          { id: 'c', label: { en: '65s (clarity: rarely makes dominated top pair, wins big when disguised)', 'zh-CN': '65s（牌力清晰，很少做成被压制的顶对）' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['REVERSE_IMPLIED'],
        feedbackByError: { default: { en: 'KJo frequently flops a dominated top pair that loses large pots to AK, KQ, and overpairs.', 'zh-CN': 'KJo 翻牌击中顶对时常被 AK、KQ 或超对压制，容易在大底池亏损。' } },
        correctFeedback: { en: 'Correct—dominated offsuit broadways carry heavy reverse implied odds against tight ranges.', 'zh-CN': '正确——被压制的非同花高张面对紧范围时反向隐含赔率极高。' },
      }),
      exact({
        itemId: 'M07-Q4',
        moduleId: 'M07',
        objectiveIds: ['M07-O3'],
        fixtureId: 'm07-realization',
        prompt: {
          en: 'Why does a suited connector (e.g., 8♠ 7♠) typically realize MORE of its raw equity on the Button (IP) than in the Small Blind (OOP)?',
          'zh-CN': '为什么同花连张（如 8♠ 7♠）在按钮位（IP）通常比在小盲位（OOP）实现更高比例的原始胜率？',
        },
        hint: { en: 'Acting last lets you check back to see free cards and avoid being forced off equity.', 'zh-CN': '后位可以免费看牌并更少被迫弃掉有效胜率。' },
        options: [
          { id: 'a', label: { en: 'Acting last lets IP check back for free turn/river cards and extract more value when hitting', 'zh-CN': '后位可以过牌免费看转/河牌，并在击中时更有效地榨取价值' } },
          { id: 'b', label: { en: 'The deck deals more spades to the Button', 'zh-CN': '按钮位发到黑桃的概率更高' } },
          { id: 'c', label: { en: 'Small Blind is not allowed to make straights', 'zh-CN': '小盲位不能做成顺子' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['REVERSE_IMPLIED'],
        feedbackByError: { default: { en: 'Position improves equity realization through free cards, pot control, and better bet-sizing visibility.', 'zh-CN': '位置通过免费看牌、控池和信息优势显著提升胜率实现。' } },
        correctFeedback: { en: 'Correct—raw equity is only realized when you reach showdown or force folds profitably.', 'zh-CN': '正确——原始胜率只有到达摊牌或成功逼弃对手时才能真正兑现。' },
      }),
    ],
    remediationItems: [
      exact({
        itemId: 'M07-REM-1',
        moduleId: 'M07',
        objectiveIds: ['M07-O1', 'M07-O2', 'M07-O3'],
        fixtureId: 'm07-rem-all',
        isRemediationPool: true,
        prompt: {
          en: 'Fresh Check: Your draw needs W = 80 chips of extra implied winnings on the turn, but Villain only has 35 chips left behind. Can implied odds alone justify calling?',
          'zh-CN': '新题复测：你的听牌需要转牌额外赢回 W = 80 筹码，但对手后手仅剩 35 筹码。仅靠隐含赔率能支持跟注吗？',
        },
        hint: { en: 'You cannot win more chips than the effective stack behind.', 'zh-CN': '你不可能赢得超过对手剩余有效后手的筹码。' },
        options: [
          { id: 'a', label: { en: 'No—remaining effective stack (35) is smaller than required W (80)', 'zh-CN': '不能——剩余有效后手（35）小于所需的 W（80）' } },
          { id: 'b', label: { en: 'Yes—implied odds always cover any call', 'zh-CN': '能——隐含赔率总能补足缺口' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['IMPLIED_ODDS_MATH', 'SET_MINING_HEURISTIC', 'REVERSE_IMPLIED'],
        feedbackByError: { default: { en: 'Implied winnings are strictly capped by remaining effective stacks.', 'zh-CN': '隐含盈利严格受限于剩余有效后手。' } },
        correctFeedback: { en: 'Cleared! Effective stack behind caps your maximum possible implied winnings.', 'zh-CN': '复测通过！剩余有效后手是隐含赔率的硬上限。' },
      }),
    ],
    rubricItems: [
      rubric({
        itemId: 'M07-RUB-1A',
        moduleId: 'M07',
        objectiveIds: ['M07-O2', 'M07-O3'],
        scenarioId: 'm07-setmine-deep',
        counterfactualVariantId: 'M07-RUB-1B',
        prompt: {
          en: 'Variant A (Deep 100 BB, IP): UTG opens to 2.5 BB (100 BB effective). You hold 4♣ 4♦ on the Button. Evaluate calling to set-mine.',
          'zh-CN': '变体 A（100 BB 深筹码，有利位）：UTG 开池 2.5 BB（有效后手 100 BB）。你在按钮位持 4♣ 4♦。评估跟注买暗三。',
        },
        cards: { hero: ['4c', '4d'] },
        assumptions: [
          { en: '6-max cash, 100 BB effective stacks (40× the 2.5 BB call).', 'zh-CN': '6 人现金桌，100 BB 有效后手（跟注额 2.5 BB 的 40 倍）。' },
          { en: 'Hero has Button position (IP) against a single raiser.', 'zh-CN': 'Hero 拥有按钮位有利位置，面对单人开池。' },
        ],
        actionOptions: [
          { id: 'call_ip', label: { en: 'Call in position (40× stack depth + IP realization)', 'zh-CN': '有利位跟注（40× 后手深度 + 位置实现）' } },
          { id: 'fold', label: { en: 'Fold immediately', 'zh-CN': '直接弃牌' } },
        ],
        acceptedAlternatives: ['call_ip'],
        reasoningOptions: [
          { id: 'deep_implied', label: { en: '40× effective stacks comfortably exceeds the 15×–20× heuristic and IP boosts equity realization', 'zh-CN': '40× 有效后手远超 15×–20× 经验门槛，且按钮位提升胜率实现' }, isCoreCriterion: true },
          { id: 'guaranteed_set', label: { en: '44 flops a set over 40% of the time', 'zh-CN': '44 翻牌中暗三的概率超过 40%' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['deep_implied'],
        disqualifyingMisconceptionIds: ['guaranteed_set'],
        hint: { en: 'Check stack-to-call ratio (100 / 2.5 = 40×) and your Button position.', 'zh-CN': '计算后手与跟注比（100 / 2.5 = 40×）并结合按钮位。' },
        feedbackByAction: {
          call_ip: { en: 'Well reasoned—deep stacks (40×) + Button position make calling a strong implied-odds play.', 'zh-CN': '判断准确——40× 深筹码叠加按钮位，跟注买暗三具备良好隐含赔率。' },
          fold: { en: 'Folding 44 on the Button at 100 BB vs. 2.5 BB gives up a profitable deep-stack IP call.', 'zh-CN': '在 100 BB 按钮位面对 2.5 BB 弃掉 44 会错过盈利的深筹码隐含赔率机会。' },
        },
        reasoningFeedback: { en: 'Set-or-better hit rate is 11.76%; calling relies on deep stacks (40×) and IP realization.', 'zh-CN': '翻牌中暗三及以上概率为 11.76%；跟注依赖 40× 深后手与按钮位胜率实现。' },
      }),
      rubric({
        itemId: 'M07-RUB-1B',
        moduleId: 'M07',
        objectiveIds: ['M07-O2', 'M07-O3'],
        scenarioId: 'm07-setmine-short',
        counterfactualVariantId: 'M07-RUB-1A',
        prompt: {
          en: 'Variant B (Shallow 16 BB, OOP): Same 4♣ 4♦, but now you are in the SB facing a 3 BB open with only 16 BB effective (~5.3× call). Evaluate calling to set-mine.',
          'zh-CN': '变体 B（16 BB 浅筹码，不利位）：同样 4♣ 4♦，但你在小盲位面对 3 BB 开池，有效后手仅 16 BB（约 5.3× 跟注额）。评估跟注买暗三。',
        },
        cards: { hero: ['4c', '4d'] },
        assumptions: [
          { en: 'Effective stack is only 16 BB (~5.3× the 3 BB open).', 'zh-CN': '有效后手仅 16 BB（约 3 BB 开池的 5.3 倍）。' },
          { en: 'Hero is OOP in the SB with BB still left to act.', 'zh-CN': 'Hero 处于小盲不利位且大盲尚未行动。' },
        ],
        actionOptions: [
          { id: 'fold', label: { en: 'Fold (insufficient implied odds at 5.3× OOP)', 'zh-CN': '弃牌（5.3× 不利位缺乏隐含赔率）' } },
          { id: 'call_setmine', label: { en: 'Call strictly to flop a set', 'zh-CN': '单纯跟注博翻牌中暗三' } },
        ],
        acceptedAlternatives: ['fold'],
        reasoningOptions: [
          { id: 'shallow_no_implied', label: { en: 'At 5.3× effective stacks OOP, you cannot win enough when hitting 11.76% to justify calling to set-mine', 'zh-CN': '5.3× 浅后手且在不利位，仅 11.76% 命中率无法赢回足够筹码支持买暗三' }, isCoreCriterion: true },
          { id: 'always_call_pairs', label: { en: 'Always call any pocket pair regardless of stack depth', 'zh-CN': '无论筹码多浅，拿到口袋对都应该跟注' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['shallow_no_implied'],
        disqualifyingMisconceptionIds: ['always_call_pairs'],
        hint: { en: 'Compare 5.3× effective stacks against the 7.5-to-1 odds of missing a set.', 'zh-CN': '对比 5.3× 有效后手与 7.5 比 1 的落空概率。' },
        feedbackByAction: {
          fold: { en: 'Correct—when effective stacks drop to ~5× call OOP, calling purely to set-mine is unprofitable.', 'zh-CN': '正确——当不利位有效后手仅约 5× 跟注额时，单纯跟注买暗三是亏损的。' },
          call_setmine: { en: 'You miss a set ~88.24% of the time and can only win ~5× your call when you hit—implied odds do not cover the deficit.', 'zh-CN': '约 88.24% 翻牌落空，而击中时最多只赢约 5× 跟注额，隐含赔率严重不足。' },
        },
        reasoningFeedback: { en: 'Counterfactual takeaway: the exact same hand (44) flips from profitable call (40× IP) to clear fold (5.3× OOP) when stack depth and position change.', 'zh-CN': '对照结论：同一手 44，随有效筹码与位置从 40× IP 变为 5.3× OOP，策略随之反转。' },
      }),
    ],
  },
];
