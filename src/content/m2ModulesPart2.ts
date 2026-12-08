import type { ShippedModuleContent } from './types';

export const M2_MODULES_PART2: readonly ShippedModuleContent[] = [
  // =========================================================================
  // M04 — Equity & Pot Share
  // =========================================================================
  {
    moduleId: 'M04',
    version: '2.0.0-m2',
    objectives: [
      {
        id: 'M04-O1',
        label: {
          en: 'Compute pot-share equity from win and tie probabilities (HU and multiway)',
          'zh-CN': '根据胜率与平局率计算单挑及多人底池份额（Equity）',
        },
      },
      {
        id: 'M04-O2',
        label: {
          en: 'Distinguish hand-vs-hand from hand-vs-range equity and interpret Monte Carlo confidence intervals',
          'zh-CN': '区分手牌对手牌与手牌对范围胜率，并理解蒙特卡洛抽样误差与置信区间',
        },
      },
    ],
    assumptions: [
      {
        en: 'Pot-share equity assumes all live hands reach showdown with no further betting or folds.',
        'zh-CN': '底池份额胜率假设所有存活手牌均进入摊牌，不含后续下注或弃牌率。',
      },
      {
        en: 'Exact enumeration runs when workload fits the device budget; larger spaces use seeded Monte Carlo with explicit N and 95% CI.',
        'zh-CN': '计算量在预算内时执行精确穷举；更大空间采用确定性种子蒙特卡洛，并明确标注样本量 N 与 95% 置信区间。',
      },
    ],
    failureModes: [
      {
        en: 'Adding 100% of tie probability instead of 1/m of tie probability (e.g., 1/2 in HU, 1/3 in 3-way ties).',
        'zh-CN': '把平局概率按 100% 而不是 1/m（单挑 1/2、三人 1/3）计入底池份额。',
      },
      {
        en: 'Treating a 169×169 class-average lookup table as "exact" for specific suits (AsKs vs QsJs differs from AsKs vs QhJh).',
        'zh-CN': '把 169×169 牌类均值表误当成具体花色的精确值（A♠K♠ 对 Q♠J♠ 与 A♠K♠ 对 Q♥J♥ 胜率不同）。',
      },
    ],
    explanation: [
      {
        en: 'Equity is your expected share of the pot if the hand runs straight to showdown. Heads-up: Equity = P(win) + 0.5 × P(tie). In a multiway pot, an m-way tie contributes 1/m of the pot to each tied player, so all players’ equities always sum to exactly 100%.',
        'zh-CN': '胜率（Equity）指若直接摊牌你能分得的期望底池份额。单挑时 Equity = 净胜率 + 0.5 × 平局率；多人底池中 m 人平局每人分得 1/m，所有存活玩家的胜率之和永远严格等于 100%。',
      },
      {
        en: 'In real play, you rarely know an opponent’s exact 2 cards—instead you evaluate your hand against a RANGE of plausible hands (weighted by combo counts and adjusted for card removal/blockers).',
        'zh-CN': '实战中你几乎不可能知道对手确切两张牌，而是用自己的手牌对抗对手的“可能范围”（按组合权重加权，并扣除阻断牌）。',
      },
      {
        en: 'Know the difference between exact enumeration (zero sampling error, e.g., 44 turn runouts or 990 flop runouts for known HU hands) and Monte Carlo sampling (reports sample count N and ±1.96×SE 95% CI). Sampling error shrinks with more samples N, whereas model error (assigning the wrong opponent range) does NOT!',
        'zh-CN': '分清精确穷举（零抽样误差，如单挑转牌 44 种、翻牌 990 种发牌）与蒙特卡洛抽样（展示样本量 N 与 ±1.96×SE 的 95% 置信区间）。增大样本量 N 只能减小抽样误差，无法修正“对手范围假设错误”带来的模型误差！',
      },
    ],
    workedExample: {
      id: 'M04-WE1',
      title: {
        en: 'Heads-Up & 3-Way Tie Shares',
        'zh-CN': '单挑与三人平局底池份额计算',
      },
      setup: {
        en: 'Heads-up: Hero wins 40% of runouts, ties 20%, and loses 40%. What is Hero’s pot-share equity?',
        'zh-CN': '单挑局：Hero 40% 净胜、20% 平局、40% 落败。Hero 的底池份额胜率是多少？',
      },
      walkthrough: [
        {
          en: '1. Win share = 40%.',
          'zh-CN': '1. 净胜份额 = 40%。',
        },
        {
          en: '2. Tie share = 0.5 × 20% = 10% (each player receives half the pot on ties).',
          'zh-CN': '2. 平局份额 = 0.5 × 20% = 10%（平局双方各分一半底池）。',
        },
        {
          en: '3. Total Equity = 40% + 10% = 50%. Notice Villain also has 40% + 10% = 50% (sum = 100%).',
          'zh-CN': '3. 总胜率 = 40% + 10% = 50%，对手同样为 50%（总和恰好 100%）。',
        },
      ],
      takeaway: {
        en: 'Always inspect Win% and Tie% separately—two hands with 50% equity can behave very differently if one chops frequently!',
        'zh-CN': '永远分开看净胜率与平局率——同样 50% 胜率，高平局率与高胜负波动的手牌实战表现截然不同。',
      },
    },
    predictionPrompt: {
      id: 'M04-P1',
      prompt: {
        en: 'On a river board of A♠ K♠ Q♠ J♠ T♠ (Royal Flush on board), 3 live players reach showdown. What is each player’s exact equity?',
        'zh-CN': '河牌公共牌为 A♠ K♠ Q♠ J♠ T♠（桌面皇家同花顺），3 名存活玩家摊牌。每人的精确底池份额是多少？',
      },
      options: [
        { id: '33.33', label: { en: '33.33% each (0% win, 100% 3-way tie → 1/3 share)', 'zh-CN': '每人 33.33%（0% 净胜，100% 三人平分 → 1/3 份额）' } },
        { id: '50.00', label: { en: '50% each', 'zh-CN': '每人 50%' } },
        { id: '0', label: { en: '0% each because nobody wins outright', 'zh-CN': '每人 0%，因为没人独赢' } },
      ],
      correctOptionId: '33.33',
      revealExplanation: {
        en: 'A 3-way tie awards 1/3 (33.33%) of the pot to each live player; 3 × 33.33% = 100%.',
        'zh-CN': '三人平分底池每人分得 1/3（33.33%），三人合计正好 100%。',
      },
    },
    widgetKind: 'outs_lab',
    widgetPresetId: 'ak_vs_qq_turn',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'M04-Q1',
        moduleId: 'M04',
        objectiveIds: ['M04-O1'],
        fixtureId: 'M04-HU-TIE-SHARE',
        prompt: {
          en: 'Heads-up: Hero wins 35% of runouts, ties 10%, and loses 55%. What is Hero’s exact pot-share equity?',
          'zh-CN': '单挑中 Hero 净胜 35%、平局 10%、落败 55%。Hero 的精确底池份额胜率是多少？',
        },
        hint: {
          en: 'Use Equity = P(win) + 0.5 × P(tie).',
          'zh-CN': '代入 Equity = 净胜率 + 0.5 × 平局率。',
        },
        inputType: 'choice',
        options: [
          { id: '40', label: { en: '40% (35% + 0.5 × 10%)', 'zh-CN': '40%（35% + 0.5 × 10%）' } },
          { id: '45', label: { en: '45% (35% + 10%)', 'zh-CN': '45%（35% + 10%）' } },
          { id: '35', label: { en: '35% (ignore ties)', 'zh-CN': '35%（忽略平局）' } },
        ],
        expectedOptionId: '40',
        criticalTags: ['TIE_EQUITY_MATH'],
        feedbackByError: {
          '45': {
            en: 'A tie only awards HALF the pot heads-up, not 100%! 35% + 5% = 40%.',
            'zh-CN': '单挑平局只分得一半底池，不能按 100% 累加！35% + 5% = 40%。',
          },
          '35': {
            en: 'Ignoring ties undercounts your pot share; 10% ties add +5% equity.',
            'zh-CN': '忽略平局会低估底池份额；10% 平局贡献 +5% 胜率。',
          },
          default: {
            en: '35% + 0.5 × 10% = 40%.',
            'zh-CN': '35% + 0.5 × 10% = 40%。',
          },
        },
        correctFeedback: {
          en: 'Correct! 35% win + 5% tie share = 40% equity (Villain has 55% + 5% = 60%).',
          'zh-CN': '正确！35% 净胜 + 5% 平局份额 = 40% 胜率（对手为 60%）。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M04-Q2',
        moduleId: 'M04',
        objectiveIds: ['M04-O1'],
        fixtureId: 'M04-MULTIWAY-SUM',
        prompt: {
          en: 'In a 3-way all-in pot with no side pots, Player A has 48% equity and Player B has 29% equity. What MUST Player C’s equity be?',
          'zh-CN': '三人无边池全下，玩家 A 胜率 48%，玩家 B 胜率 29%。玩家 C 的胜率必定是多少？',
        },
        hint: {
          en: 'Pot shares across all live players in a single pot always sum to 100%.',
          'zh-CN': '同一底池中所有存活玩家的底池份额总和必然为 100%。',
        },
        inputType: 'choice',
        options: [
          { id: '23', label: { en: '23% (100% - 48% - 29%)', 'zh-CN': '23%（100% - 48% - 29%）' } },
          { id: '33', label: { en: '33%', 'zh-CN': '33%' } },
          { id: 'unknown', label: { en: 'Cannot know without tie frequency', 'zh-CN': '不知道平局率就无法确定' } },
        ],
        expectedOptionId: '23',
        criticalTags: ['EQUITY_SUM'],
        feedbackByError: {
          default: {
            en: 'Even with ties, pot shares partition 100% of the pot: 100% - 48% - 29% = 23%.',
            'zh-CN': '即便存在平局，底池份额总和仍严格等于 100%：100% - 48% - 29% = 23%。',
          },
        },
        correctFeedback: {
          en: 'Correct! Equity is an expected pot share, so live players’ shares always sum to 100%.',
          'zh-CN': '正确！胜率即期望底池份额，所有存活玩家之和恒为 100%。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M04-Q3',
        moduleId: 'M04',
        objectiveIds: ['M04-O2'],
        fixtureId: 'M04-SUIT-EXACTNESS',
        prompt: {
          en: 'Why should an equity tool NEVER label a preflop 169×169 class-average table ("AKs vs QJs") as "exact" for A♠ K♠ vs Q♠ J♠?',
          'zh-CN': '为什么胜率工具绝不能把 169×169 牌类均值（“AKs 对 QJs”）标榜为 A♠ K♠ 对 Q♠ J♠ 的“精确值”？',
        },
        cards: { hero: ['As', 'Ks'], villain: ['Qs', 'Js'] },
        hint: {
          en: 'Compare A♠ K♠ vs Q♠ J♠ (both spades: QJs cannot make an independent flush!) against A♠ K♠ vs Q♥ J♥.',
          'zh-CN': '对比 A♠ K♠ 对 Q♠ J♠（同为黑桃，Q♠J♠ 无法独立做成同花！）与 A♠ K♠ 对 Q♥ J♥。',
        },
        inputType: 'choice',
        options: [
          { id: 'suit_overlap', label: { en: 'Specific suit overlap changes real equity (A♠K♠ dominates Q♠J♠’s spade flush draws, unlike Q♥J♥)', 'zh-CN': '具体花色重叠会改变真实胜率（A♠K♠ 压制了 Q♠J♠ 的黑桃同花听牌，与 Q♥J♥ 不同）' } },
          { id: 'spades_win', label: { en: 'Spades outrank Hearts in Texas Hold’em', 'zh-CN': '德州扑克里黑桃比红桃大' } },
          { id: 'table_ok', label: { en: 'It actually IS exact because all suited combos have identical equity', 'zh-CN': '其实是精确的，因为所有同花组合胜率都一样' } },
        ],
        expectedOptionId: 'suit_overlap',
        criticalTags: ['CLASS_AVERAGE_TRAP'],
        feedbackByError: {
          default: {
            en: 'When both hands share spades (A♠K♠ vs Q♠J♠), any 3-spade board gives Hero the higher flush—so its equity differs significantly from A♠K♠ vs Q♥J♥!',
            'zh-CN': '当双方同为黑桃（A♠K♠ 对 Q♠J♠）时，掉出三张黑桃 Hero 永远做更大同花，因此其真实胜率明显高于对阵 Q♥J♥！',
          },
        },
        correctFeedback: {
          en: 'Spot on! Suit-sharing changes flush domination, so class averages are never exact for specific suits.',
          'zh-CN': '精准！花色重叠会改变同花压制关系，牌类均值不能冒充具体花色的精确胜率。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M04-Q4',
        moduleId: 'M04',
        objectiveIds: ['M04-O2'],
        fixtureId: 'M04-MC-CI',
        prompt: {
          en: 'A Monte Carlo simulation runs N = 10,000 samples and reports Hero equity = 42.3% ± 1.0% (95% CI). What does "± 1.0%" measure?',
          'zh-CN': '蒙特卡洛模拟运行 N = 10,000 次样本，报告 Hero 胜率为 42.3% ± 1.0%（95% 置信区间）。这里的“± 1.0%”衡量的是什么？',
        },
        hint: {
          en: 'Distinguish random sampling uncertainty from whether your guessed Villain range is right.',
          'zh-CN': '区分随机抽样误差与你假设的对手范围是否准确。',
        },
        inputType: 'choice',
        options: [
          { id: 'sampling_only', label: { en: 'Sampling uncertainty only—not whether your assumed Villain range is accurate', 'zh-CN': '仅衡量随机抽样不确定性，不代表你假设的对手范围一定准确' } },
          { id: 'model_guarantee', label: { en: 'A guarantee that your real-world EV is within ±1% regardless of Villain’s true range', 'zh-CN': '保证实战真实 EV 误差在 ±1% 以内，与对手真实范围无关' } },
          { id: 'rake', label: { en: 'House rake deducted from the pot', 'zh-CN': '赌场从底池抽取的抽水' } },
        ],
        expectedOptionId: 'sampling_only',
        criticalTags: ['SAMPLING_VS_MODEL_ERROR'],
        feedbackByError: {
          default: {
            en: 'A 95% CI reflects only Monte Carlo sampling variance for the inputs you gave—if your Villain range assumption is off, model error can be much larger!',
            'zh-CN': '95% 置信区间只反映当前输入下的抽样波动；如果你给对手设定的范围不准，模型误差可能大得多！',
          },
        },
        correctFeedback: {
          en: 'Correct! Never confuse low sampling error with certainty about an opponent’s true range.',
          'zh-CN': '正确！切勿把很小的抽样误差误当成对对手真实范围的绝对把握。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M04-Q5',
        moduleId: 'M04',
        objectiveIds: ['M04-O1'],
        fixtureId: 'M04-TURN-EXACT-15-44',
        prompt: {
          en: 'On the turn (9♥ 4♥ 2♣ 6♦), Hero holds A♥ K♥ against Villain’s Q♠ Q♦. With 15 clean river outs out of 44 unseen cards and 0 ties, what is Hero’s exact equity?',
          'zh-CN': '转牌面 9♥ 4♥ 2♣ 6♦，Hero 持 A♥ K♥ 对阵对手 Q♠ Q♦。44 张未知牌中有 15 张干净赢牌且无平局，Hero 的精确胜率是多少？',
        },
        cards: { hero: ['Ah', 'Kh'], villain: ['Qs', 'Qd'], board: ['9h', '4h', '2c', '6d'] },
        hint: {
          en: 'Compute 15 / 44.',
          'zh-CN': '计算 15 / 44。',
        },
        inputType: 'choice',
        options: [
          { id: '34.09', label: { en: '34.09% (15 / 44)', 'zh-CN': '34.09%（15 / 44）' } },
          { id: '32.61', label: { en: '32.61% (15 / 46)', 'zh-CN': '32.61%（15 / 46）' } },
          { id: '65.91', label: { en: '65.91%', 'zh-CN': '65.91%' } },
        ],
        expectedOptionId: '34.09',
        criticalTags: ['UNSEEN_DENOMINATOR'],
        feedbackByError: {
          '32.61': {
            en: 'Villain’s 2 hole cards are known (Qs Qd), so unseen cards on the turn are 52 - 8 = 44 (not 46).',
            'zh-CN': '对手 2 张牌已知，转牌未知牌为 52 - 8 = 44（不是 46）。',
          },
          '65.91': {
            en: '65.91% (29/44) is Villain’s equity, not Hero’s.',
            'zh-CN': '65.91%（29/44）是对手 Q♠Q♦ 的胜率，不是 Hero 的。',
          },
          default: {
            en: '15 clean river outs / 44 unseen cards = 34.09%.',
            'zh-CN': '15 张干净河牌补牌 / 44 张未知牌 = 34.09%。',
          },
        },
        correctFeedback: {
          en: 'Exact! 15/44 = 34.09% exact turn equity (verified by exhaustive 44-card enumeration).',
          'zh-CN': '精确！15/44 = 34.09%（经 44 张牌精确穷举验证）。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M04-Q6',
        moduleId: 'M04',
        objectiveIds: ['M04-O2'],
        fixtureId: 'M04-EXACT-VS-MC',
        prompt: {
          en: 'Which equity calculation is small enough for instant EXACT enumeration (zero sampling error) on a standard device?',
          'zh-CN': '以下哪项胜率计算的计算量足够小，可在普通设备上瞬间完成零误差的“精确穷举”？',
        },
        hint: {
          en: 'Compare 990 flop runouts (known 2-way hands) vs. 1,712,304 preflop runouts or multiway full ranges.',
          'zh-CN': '对比翻牌已知双方手牌（990 种发牌）与翻前（171 万种发牌）或多人宽范围。',
        },
        inputType: 'choice',
        options: [
          { id: 'flop_known', label: { en: 'Known 2-way hands on the flop (990 exact runouts)', 'zh-CN': '翻牌圈已知双方手牌（990 种精确发牌）' } },
          { id: 'preflop_4way_ranges', label: { en: '4-way wide preflop ranges (billions of joint tuples × runouts)', 'zh-CN': '四人翻前宽范围（数十亿组合 × 发牌）' } },
          { id: 'never_exact', label: { en: 'Equity can never be computed exactly', 'zh-CN': '胜率永远无法精确计算' } },
        ],
        expectedOptionId: 'flop_known',
        criticalTags: ['WORKLOAD_DISPATCH'],
        feedbackByError: {
          default: {
            en: 'Known 2-way flop hands have only C(45, 2) = 990 runouts—easily enumerated exactly in <5 ms!',
            'zh-CN': '翻牌已知双方手牌仅有 C(45, 2) = 990 种发牌，不到 5 毫秒即可精确穷举！',
          },
        },
        correctFeedback: {
          en: 'Correct! Workload-based dispatch runs exact enumeration for small spaces (river/turn/flop known hands) and seeded MC with CI for huge spaces.',
          'zh-CN': '正确！按计算量调度：小空间（河/转/翻牌已知手牌）跑精确穷举，超大空间跑带置信区间的蒙特卡洛。',
        },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'M04-R1',
        moduleId: 'M04',
        objectiveIds: ['M04-O1', 'M04-O2'],
        fixtureId: 'M04-REM-TIE',
        isRemediationPool: true,
        prompt: {
          en: 'Remediation: Heads-up, Hero wins 20% and ties 60% of runouts. What is Hero’s pot-share equity?',
          'zh-CN': '巩固题：单挑中 Hero 净胜 20%、平局 60%。Hero 的底池份额胜率是多少？',
        },
        hint: {
          en: '20% + 0.5 × 60%.',
          'zh-CN': '20% + 0.5 × 60%。',
        },
        inputType: 'choice',
        options: [
          { id: '50', label: { en: '50%', 'zh-CN': '50%' } },
          { id: '80', label: { en: '80%', 'zh-CN': '80%' } },
        ],
        expectedOptionId: '50',
        criticalTags: ['TIE_EQUITY_MATH', 'EQUITY_SUM', 'CLASS_AVERAGE_TRAP', 'SAMPLING_VS_MODEL_ERROR', 'WORKLOAD_DISPATCH', 'UNSEEN_DENOMINATOR'],
        feedbackByError: {
          default: {
            en: '20% + 0.5 × 60% = 20% + 30% = 50%.',
            'zh-CN': '20% + 0.5 × 60% = 50%。',
          },
        },
        correctFeedback: {
          en: 'Correct! 20% win + 30% tie share = 50% equity.',
          'zh-CN': '正确！20% 净胜 + 30% 平局份额 = 50%。',
        },
      },
    ],
  },

  // =========================================================================
  // M05 — Pot Odds & Terminal Call Price
  // =========================================================================
  {
    moduleId: 'M05',
    version: '2.0.0-m2',
    objectives: [
      {
        id: 'M05-O1',
        label: {
          en: 'Distinguish P_prior, P_elig, incremental call C, and P_final = P_elig + C without denominator omission',
          'zh-CN': '准确区分先前底池 P_prior、可赢底池 P_elig、增量跟注 C 与终局底池 P_final = P_elig + C',
        },
      },
      {
        id: 'M05-O2',
        label: {
          en: 'Calculate required equity ReqEq = C / (P_elig + C), recall key pot-fraction benchmarks, and evaluate terminal call EV',
          'zh-CN': '计算所需胜率 ReqEq = C / (P_elig + C)、熟记常见尺度基准并判断终局跟注 EV',
        },
      },
    ],
    assumptions: [
      {
        en: 'Canonical variables (SPEC_V2 D09): P_prior = pot before facing bet; P_elig = eligible pot BEFORE Hero’s call C; P_final = P_elig + C.',
        'zh-CN': '统一变量约定（SPEC_V2 D09）：P_prior 为对手下注前底池；P_elig 为 Hero 跟注前可赢底池；P_final = P_elig + C。',
      },
      {
        en: 'Direct pot-odds comparison (Equity >= ReqEq) is strictly exact only for TERMINAL calls (river or all-in, zero rake, no future betting).',
        'zh-CN': '直接比较胜率与底池赔率仅在“终局跟注”（河牌或全下、无抽水、无后续下注）时严格精确。',
      },
    ],
    failureModes: [
      {
        en: 'Denominator omission trap: computing C / P_elig instead of C / (P_elig + C) (forgetting to include Hero’s own call in the final pot!).',
        'zh-CN': '漏算分母陷阱：错算成 C / P_elig 而忘记把 Hero 自己的跟注额 C 加入终局底池！',
      },
      {
        en: 'Including uncallable opponent overbet chips (when Hero is short-stacked) inside P_elig.',
        'zh-CN': 'Hero 短码时把无法跟注到的对手超额下注误算进 P_elig。',
      },
    ],
    explanation: [
      {
        en: 'When facing a bet, your required break-even equity for a terminal call is ReqEq = C / (P_elig + C), where C is your actual incremental call and P_elig is the eligible pot BEFORE your call. Never forget to add C to the denominator—your call becomes part of the final pot you win!',
        'zh-CN': '面对下注做终局跟注时，盈亏平衡所需胜率为 ReqEq = C / (P_elig + C)，其中 C 为你的实际增量跟注额，P_elig 为你跟注前的可赢底池。切勿漏加分母中的 C——你的跟注额也是赢下后终局底池的一部分！',
      },
      {
        en: 'For a single matched heads-up bet B = b × P_prior (so P_elig = P_prior + B and C = B), ReqEq simplifies to b / (1 + 2b). Key exact benchmarks: 1/4 pot → 16.67%; 1/3 pot → 20.00% (note 0.33 gives 19.88%); 1/2 pot → 25.00%; 2/3 pot → 28.57%; 3/4 pot → 30.00%; 1× pot → 33.33%; 2× pot → 40.00%.',
        'zh-CN': '单挑面对单次全额匹配下注 B = b × P_prior 时，简化为 b / (1 + 2b)。核心精确基准：1/4 池 → 16.67%；1/3 池 → 20.00%（注意 0.33 为 19.88%）；1/2 池 → 25.00%；2/3 池 → 28.57%；3/4 池 → 30.00%；满池 → 33.33%；2 倍超池 → 40.00%。',
      },
      {
        en: 'Terminal calling EV (with folding as the 0 baseline): EV_call = e × (P_elig + C) - C. If Hero is short-stacked and calls all-in for less than Villain’s bet, P_elig only includes the matched portion of Villain’s bet (the uncallable excess is refunded to Villain).',
        'zh-CN': '终局跟注期望值（以弃牌 0 为基准）：EV_call = e × (P_elig + C) - C。若 Hero 短码全下少于对手下注额，P_elig 仅包含对手被匹配的部分（超额未跟注部分退还对手）。',
      },
    ],
    workedExample: {
      id: 'M05-WE1',
      title: {
        en: 'Half-Pot Bet: Avoiding the Denominator-Omission Trap',
        'zh-CN': '半池下注：避开漏算分母陷阱',
      },
      setup: {
        en: 'On the river, P_prior = 100. Villain bets B = 50 (half pot). Hero faces C = 50.',
        'zh-CN': '河牌圈先前底池 P_prior = 100，对手下注 B = 50（半池），Hero 需跟注 C = 50。',
      },
      walkthrough: [
        {
          en: '1. P_elig = P_prior + B = 100 + 50 = 150 (eligible pot BEFORE Hero’s call).',
          'zh-CN': '1. P_elig = P_prior + B = 100 + 50 = 150（跟注前可赢底池）。',
        },
        {
          en: '2. Move Hero’s call C = 50 into the pot → P_final = 150 + 50 = 200.',
          'zh-CN': '2. 将 Hero 的跟注额 C = 50 计入终局底池 → P_final = 150 + 50 = 200。',
        },
        {
          en: '3. ReqEq = 50 / 200 = 25.00% (NOT 50 / 150 = 33.33%!). If Hero has 30% equity, EV_call = 0.30 × 200 - 50 = +10.',
          'zh-CN': '3. 所需胜率 = 50 / 200 = 25.00%（绝不是 50 / 150 = 33.33%！）。若胜率为 30%，EV_call = 0.30 × 200 - 50 = +10。',
        },
      ],
      takeaway: {
        en: 'A half-pot bet always lays 3:1 (25% required equity), and a full-pot bet always lays 2:1 (33.33%).',
        'zh-CN': '半池下注永远给 3:1 赔率（需 25% 胜率），满池下注永远给 2:1 赔率（需 33.33% 胜率）。',
      },
    },
    predictionPrompt: {
      id: 'M05-P1',
      prompt: {
        en: 'River: P_prior = 100. Villain bets 100 (full pot). What exact equity does Hero need to break even on a call?',
        'zh-CN': '河牌圈先前底池 100，对手下注 100（满池）。Hero 跟注盈亏平衡需要多少精确胜率？',
      },
      options: [
        { id: '33.33', label: { en: '33.33% (100 / 300)', 'zh-CN': '33.33%（100 / 300）' } },
        { id: '50.00', label: { en: '50.00% (100 / 200)', 'zh-CN': '50.00%（100 / 200）' } },
        { id: '25.00', label: { en: '25.00%', 'zh-CN': '25.00%' } },
      ],
      correctOptionId: '33.33',
      revealExplanation: {
        en: 'P_elig = 100 + 100 = 200; adding Hero’s call C = 100 gives P_final = 300, so ReqEq = 100 / 300 = 33.33%.',
        'zh-CN': 'P_elig = 200，加上 Hero 跟注 100 后终局底池 P_final = 300，所需胜率 = 100 / 300 = 33.33%。',
      },
    },
    widgetKind: 'pot_odds_workbench',
    widgetPresetId: 'half_pot_river',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'M05-Q1',
        moduleId: 'M05',
        objectiveIds: ['M05-O1', 'M05-O2'],
        fixtureId: 'M05-THIRD-POT',
        prompt: {
          en: 'River: P_prior = 90. Villain bets exactly 1/3 pot (30). What is Hero’s required break-even equity?',
          'zh-CN': '河牌圈先前底池 90，对手精确下注 1/3 池（30）。Hero 跟注所需盈亏平衡胜率是多少？',
        },
        hint: {
          en: 'P_elig = 90 + 30 = 120; P_final = 120 + 30 = 150; compute 30 / 150.',
          'zh-CN': 'P_elig = 120，P_final = 150，计算 30 / 150。',
        },
        inputType: 'choice',
        options: [
          { id: '20.00', label: { en: '20.00% (30 / 150)', 'zh-CN': '20.00%（30 / 150）' } },
          { id: '25.00', label: { en: '25.00% (30 / 120)', 'zh-CN': '25.00%（30 / 120）' } },
          { id: '33.33', label: { en: '33.33% (30 / 90)', 'zh-CN': '33.33%（30 / 90）' } },
        ],
        expectedOptionId: '20.00',
        criticalTags: ['DENOMINATOR_OMISSION'],
        feedbackByError: {
          '25.00': {
            en: 'Denominator-omission trap! 30 / 120 forgot to include Hero’s own 30 call in P_final (120 + 30 = 150 → 20.00%).',
            'zh-CN': '踩中漏算分母陷阱！30/120 忘记把自己的 30 跟注额加入终局底池（120+30=150 → 20.00%）。',
          },
          '33.33': {
            en: '30/90 is simply the bet fraction (1/3 pot), not pot odds! Required equity is 30 / (90 + 30 + 30) = 20.00%.',
            'zh-CN': '30/90 只是下注尺度比例，不是底池赔率！所需胜率 = 30 / (90+30+30) = 20.00%。',
          },
          default: {
            en: 'ReqEq = 30 / (90 + 30 + 30) = 30 / 150 = 20.00%.',
            'zh-CN': 'ReqEq = 30 / (90 + 30 + 30) = 30 / 150 = 20.00%。',
          },
        },
        correctFeedback: {
          en: 'Correct! Exact 1/3 pot bet always requires 20.00% equity (4:1 odds).',
          'zh-CN': '正确！精确 1/3 池下注永远只需 20.00% 胜率（4:1 赔率）。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M05-Q2',
        moduleId: 'M05',
        objectiveIds: ['M05-O1', 'M05-O2'],
        fixtureId: 'M05-TWO-THIRDS-POT',
        prompt: {
          en: 'River: P_prior = 60. Villain bets 2/3 pot (40). What is Hero’s required break-even equity?',
          'zh-CN': '河牌圈先前底池 60，对手下注 2/3 池（40）。Hero 跟注所需胜率是多少？',
        },
        hint: {
          en: 'Compute 40 / (60 + 40 + 40).',
          'zh-CN': '计算 40 / (60 + 40 + 40)。',
        },
        inputType: 'choice',
        options: [
          { id: '28.57', label: { en: '28.57% (40 / 140)', 'zh-CN': '28.57%（40 / 140）' } },
          { id: '40.00', label: { en: '40.00% (40 / 100)', 'zh-CN': '40.00%（40 / 100）' } },
          { id: '33.33', label: { en: '33.33%', 'zh-CN': '33.33%' } },
        ],
        expectedOptionId: '28.57',
        criticalTags: ['DENOMINATOR_OMISSION'],
        feedbackByError: {
          '40.00': {
            en: 'You divided C / P_elig (40 / 100) and omitted Hero’s call C from the denominator! 40 / 140 = 28.57%.',
            'zh-CN': '你算成了 C / P_elig（40/100），漏加了分母里的跟注额 C！40/140 = 28.57%。',
          },
          default: {
            en: 'P_final = 60 + 40 + 40 = 140, so ReqEq = 40 / 140 = 28.57%.',
            'zh-CN': 'P_final = 60 + 40 + 40 = 140，因此 ReqEq = 40 / 140 = 28.57%。',
          },
        },
        correctFeedback: {
          en: 'Exact! A 2/3 pot bet requires 28.57% equity.',
          'zh-CN': '精确！2/3 池下注需要 28.57% 胜率。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M05-Q3',
        moduleId: 'M05',
        objectiveIds: ['M05-O1'],
        fixtureId: 'M05-SHORT-STACK-CAP',
        prompt: {
          en: 'River: P_prior = 100. Villain shoves 200, but Hero only has 50 chips left. What are Hero’s actual P_elig and required equity?',
          'zh-CN': '河牌圈先前底池 100，对手全下 200，但 Hero 仅剩 50 筹码。Hero 的实际可赢底池 P_elig 与所需胜率是多少？',
        },
        hint: {
          en: 'Villain’s uncallable 150 is refunded; only 50 of Villain’s bet enters P_elig (100 + 50 = 150).',
          'zh-CN': '对手无法被跟注的 150 会退回，仅 50 进入 P_elig（100 + 50 = 150）。',
        },
        inputType: 'choice',
        options: [
          { id: '150_25', label: { en: 'P_elig = 150, C = 50 → ReqEq = 25.00% (50 / 200)', 'zh-CN': 'P_elig = 150，C = 50 → 所需胜率 25.00%（50 / 200）' } },
          { id: '300_14', label: { en: 'P_elig = 300, C = 50 → ReqEq = 14.29% (50 / 350)', 'zh-CN': 'P_elig = 300，C = 50 → 所需胜率 14.29%（50 / 350）' } },
          { id: '300_40', label: { en: 'ReqEq = 40.00% (200 / 500)', 'zh-CN': '所需胜率 40.00%（200 / 500）' } },
        ],
        expectedOptionId: '150_25',
        criticalTags: ['SHORT_STACK_CAP'],
        feedbackByError: {
          '300_14': {
            en: 'Hero cannot win Villain’s uncallable 150! Only the matched 50 counts in P_elig (100 + 50 = 150).',
            'zh-CN': 'Hero 赢不到对手无法被跟注的 150！只有被匹配的 50 才计入 P_elig（100+50=150）。',
          },
          default: {
            en: 'Cap Villain’s bet at Hero’s stack (50): P_elig = 100 + 50 = 150, P_final = 200, ReqEq = 50/200 = 25%.',
            'zh-CN': '按 Hero 后手 50 封顶：P_elig = 150，P_final = 200，ReqEq = 50/200 = 25%。',
          },
        },
        correctFeedback: {
          en: 'Spot on! Short-stack calls cap P_elig to matched chips only.',
          'zh-CN': '准确！短码全下跟注时，P_elig 严格只计入可匹配的筹码。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M05-Q4',
        moduleId: 'M05',
        objectiveIds: ['M05-O2'],
        fixtureId: 'M05-TERMINAL-EV',
        prompt: {
          en: 'River terminal call: P_elig = 150, C = 50 (P_final = 200). If Hero’s equity against Villain’s betting range is 35%, what is EV_call (with fold = 0)?',
          'zh-CN': '河牌终局跟注：P_elig = 150，C = 50（P_final = 200）。若 Hero 对对手下注范围有 35% 胜率，EV_call 是多少（弃牌 = 0）？',
        },
        hint: {
          en: 'EV_call = 0.35 × 200 - 50.',
          'zh-CN': '代入 EV_call = 0.35 × 200 - 50。',
        },
        inputType: 'choice',
        options: [
          { id: '+20', label: { en: '+20 chips (+EV call)', 'zh-CN': '+20 筹码（+EV 跟注）' } },
          { id: '+2.5', label: { en: '+2.5 chips', 'zh-CN': '+2.5 筹码' } },
          { id: '-20', label: { en: '-20 chips (-EV fold)', 'zh-CN': '-20 筹码（-EV 弃牌）' } },
        ],
        expectedOptionId: '+20',
        criticalTags: ['TERMINAL_EV_MATH'],
        feedbackByError: {
          '+2.5': {
            en: 'You multiplied 0.35 × 150 instead of 0.35 × P_final (200)! 0.35 × 200 - 50 = 70 - 50 = +20.',
            'zh-CN': '你把 0.35 乘以了 150 而非 P_final（200）！0.35 × 200 - 50 = +20。',
          },
          default: {
            en: 'EV_call = 0.35 × (150 + 50) - 50 = 70 - 50 = +20 chips.',
            'zh-CN': 'EV_call = 0.35 × (150 + 50) - 50 = +20 筹码。',
          },
        },
        correctFeedback: {
          en: 'Correct! 35% > 25% required equity yields +20 chips EV compared to folding (0).',
          'zh-CN': '正确！35% > 25% 所需胜率，相比弃牌（0）净赚 +20 筹码期望值。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M05-Q5',
        moduleId: 'M05',
        objectiveIds: ['M05-O2'],
        fixtureId: 'M05-OVERBET-2X',
        prompt: {
          en: 'River: Villain makes a 2× pot overbet (bets 200 into P_prior = 100). What exact equity does Hero need to call?',
          'zh-CN': '河牌圈对手做 2 倍超池下注（先前底池 100，下注 200）。Hero 跟注需要多少精确胜率？',
        },
        hint: {
          en: 'C = 200, P_elig = 300, P_final = 500 → 200 / 500.',
          'zh-CN': 'C = 200，P_elig = 300，P_final = 500 → 200 / 500。',
        },
        inputType: 'choice',
        options: [
          { id: '40.00', label: { en: '40.00% (200 / 500)', 'zh-CN': '40.00%（200 / 500）' } },
          { id: '66.67', label: { en: '66.67% (200 / 300)', 'zh-CN': '66.67%（200 / 300）' } },
          { id: '50.00', label: { en: '50.00%', 'zh-CN': '50.00%' } },
        ],
        expectedOptionId: '40.00',
        criticalTags: ['DENOMINATOR_OMISSION'],
        feedbackByError: {
          '66.67': {
            en: 'Remember to add your own 200 call to P_final (300 + 200 = 500)! Even an infinite overbet never requires > 50% equity HU.',
            'zh-CN': '别忘了把自己的 200 跟注额加进终局底池（300+200=500）！单挑中再大的超池下注所需胜率也永远低于 50%。',
          },
          default: {
            en: '200 / (100 + 200 + 200) = 200 / 500 = 40.00%.',
            'zh-CN': '200 / (100 + 200 + 200) = 200 / 500 = 40.00%。',
          },
        },
        correctFeedback: {
          en: 'Correct! A 2× pot overbet requires 40.00% equity (and no single HU bet ever requires ≥ 50%).',
          'zh-CN': '正确！2 倍超池下注需要 40.00% 胜率（单挑任意尺度的终局跟注所需胜率恒小于 50%）。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M05-Q6',
        moduleId: 'M05',
        objectiveIds: ['M05-O1', 'M05-O2'],
        fixtureId: 'M05-FUTURE-WARNING',
        prompt: {
          en: 'When is comparing raw Equity directly against C / (P_elig + C) NOT sufficient by itself to decide whether to call?',
          'zh-CN': '在什么情况下，仅仅拿裸胜率直接对比 C / (P_elig + C) 还不足以做出完整跟注决策？',
        },
        hint: {
          en: 'Think about streets where significant stacks remain behind for future betting.',
          'zh-CN': '思考翻牌或转牌仍有较深后手筹码、后续还能继续下注的情况。',
        },
        inputType: 'choice',
        options: [
          { id: 'future_betting', label: { en: 'On early streets with deep stacks behind (future betting affects equity realization & implied odds)', 'zh-CN': '翻牌/转牌仍有较深后手时（后续下注会显著影响胜率实现与隐含赔率）' } },
          { id: 'river_hu', label: { en: 'Facing a river all-in heads-up with zero rake', 'zh-CN': '河牌单挑面对无抽水全下时' } },
          { id: 'flop_allin', label: { en: 'Facing a flop all-in that closes all betting', 'zh-CN': '翻牌面对终结所有下注的全下时' } },
        ],
        expectedOptionId: 'future_betting',
        criticalTags: ['TERMINAL_ASSUMPTION'],
        feedbackByError: {
          default: {
            en: 'Terminal spots (river or all-in closing betting) have zero future action, so Equity >= ReqEq is exact. Deep-stack early streets require accounting for future betting.',
            'zh-CN': '河牌或终结下注的全下没有后续行动，直接比赔率即精确；深筹码前几街则必须考虑后续下注。',
          },
        },
        correctFeedback: {
          en: 'Correct! Direct pot-odds comparison is exact for terminal decisions; deep-stack early streets bring implied odds and realization into play.',
          'zh-CN': '正确！终局决策可直接对比底池赔率，深筹码前几街则需结合隐含赔率与胜率实现。',
        },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'M05-R1',
        moduleId: 'M05',
        objectiveIds: ['M05-O1', 'M05-O2'],
        fixtureId: 'M05-REM-3QUARTER',
        isRemediationPool: true,
        prompt: {
          en: 'Remediation: River P_prior = 80. Villain bets 3/4 pot (60). What is Hero’s required break-even equity?',
          'zh-CN': '巩固题：河牌先前底池 80，对手下注 3/4 池（60）。Hero 跟注所需胜率是多少？',
        },
        hint: {
          en: 'P_elig = 80 + 60 = 140; P_final = 140 + 60 = 200; compute 60 / 200.',
          'zh-CN': 'P_elig = 140，P_final = 200，计算 60 / 200。',
        },
        inputType: 'choice',
        options: [
          { id: '30.00', label: { en: '30.00% (60 / 200)', 'zh-CN': '30.00%（60 / 200）' } },
          { id: '42.86', label: { en: '42.86% (60 / 140)', 'zh-CN': '42.86%（60 / 140）' } },
        ],
        expectedOptionId: '30.00',
        criticalTags: ['DENOMINATOR_OMISSION', 'SHORT_STACK_CAP', 'TERMINAL_EV_MATH', 'TERMINAL_ASSUMPTION'],
        feedbackByError: {
          default: {
            en: '60 / (80 + 60 + 60) = 60 / 200 = 30.00%.',
            'zh-CN': '60 / (80 + 60 + 60) = 60 / 200 = 30.00%。',
          },
        },
        correctFeedback: {
          en: 'Clean recovery! 3/4 pot always requires 30.00% equity.',
          'zh-CN': '巩固成功！3/4 池永远需要 30.00% 胜率。',
        },
      },
    ],
  },

  // =========================================================================
  // S01 — Position & Initiative (First Rubric Strategy Module — M2)
  // =========================================================================
  {
    moduleId: 'S01',
    version: '2.0.0-m2',
    objectives: [
      {
        id: 'S01-O1',
        label: {
          en: 'Explain why acting last (In Position / IP) improves information, pot control, and equity realization',
          'zh-CN': '阐明后位行动（有利位 IP）为何带来信息优势、控池权与更高胜率实现',
        },
      },
      {
        id: 'S01-O2',
        label: {
          en: 'Adjust opening and continuation choices across positions (UTG vs. BTN) and distinguish position from initiative',
          'zh-CN': '根据座位（UTG 对 BTN）调整起手与持续策略，并区分位置优势与主动权',
        },
      },
    ],
    assumptions: [
      {
        en: 'Illustrative teaching baseline (author-verified, not externally audited): 6-max cash, 100 BB effective stacks, 0.5/1 BB blinds, no ante, no rake.',
        'zh-CN': '教学示例基线（作者自检验证，未经外部审计）：6 人现金桌、100 BB 有效后手、0.5/1 BB 盲注、无前注、无抽水。',
      },
      {
        en: 'Strategy decisions are graded via conditional reasoning rubrics: multiple defensible lines may earn full credit when assumptions are respected.',
        'zh-CN': '策略题采用条件推理评分标准：在符合前提假设时，多条合理路线均可获得满分。',
      },
    ],
    failureModes: [
      {
        en: 'Playing the exact same marginal hand (e.g., K9o or 76s) identically from UTG and the Button.',
        'zh-CN': '把同一手边缘牌（如 K9o、76s）在枪口位（UTG）和按钮位（BTN）一视同仁地打。',
      },
      {
        en: 'Confusing preflop initiative ("I raised preflop, so I must always bet") with positional advantage.',
        'zh-CN': '把翻前主动权（“我翻前加注了所以翻后必须下注”）与位置优势混为一谈。',
      },
    ],
    explanation: [
      {
        en: 'Position (acting last on flop, turn, and river) is the single strongest structural advantage in NLHE. When you are In Position (IP, especially on the Button), you see what your opponents do BEFORE risking chips—allowing you to take free cards with draws, control pot size with medium pairs, and value-bet or bluff with far more precision.',
        'zh-CN': '位置（在翻牌、转牌、河牌最后行动）是德州扑克最核心的结构性优势。身处有利位（IP，尤其是按钮位）时，你总能在投入筹码前先看到对手动作——既能用听牌免费看牌、用中等对子控池，也能更精准地打价值或诈唬。',
      },
      {
        en: 'Because fewer players remain behind you on the Button (only SB and BB) AND you are guaranteed IP postflop, late positions can profitably open much wider ranges than early positions (UTG has 5 players left to act behind and will often play Out of Position).',
        'zh-CN': '按钮位身后只剩大小盲两人，且翻后必定保有位置优势，因此后位可以比前位明显放宽开池范围（UTG 身后有 5 人未行动且翻后常处于不利位 OOP）。',
      },
      {
        en: 'Initiative (being the last preflop aggressor) gives you a range advantage on many boards, but initiative is temporary—position lasts every single street! Even when you raised preflop from UTG and get called by BTN, you are still OOP on the flop and should check a meaningful portion of your range rather than auto-betting.',
        'zh-CN': '主动权（翻前最后加注者）在很多牌面赋予你范围优势，但主动权是暂时的，位置优势却贯穿翻后每一条街！即便你从 UTG 翻前加注并被 BTN 跟注，翻后你依然处于不利位（OOP），应合理过牌一部分牌而非机械持续下注。',
      },
    ],
    workedExample: {
      id: 'S01-WE1',
      title: {
        en: 'Same Hand (K♠ 9♦), Two Seats: UTG vs. BTN (6-Max 100 BB)',
        'zh-CN': '同一手牌（K♠ 9♦），两个位置：UTG 对比 BTN（6 人桌 100 BB）',
      },
      setup: {
        en: 'Unopened 6-max cash pot, 100 BB effective stacks. Compare holding K♠ 9♦ in UTG vs. on the Button.',
        'zh-CN': '6 人现金桌无人加注底池，100 BB 有效后手。对比手持 K♠ 9♦ 在 UTG 与 BTN 的决策差异。',
      },
      cards: { hero: ['Ks', '9d'] },
      walkthrough: [
        {
          en: '1. From UTG: 5 players still act behind you (high risk of running into AK/KQ/KJ that dominate K9o) and you will be OOP against CO/BTN callers → Fold is standard.',
          'zh-CN': '1. 在 UTG：身后还有 5 人未行动（极易撞上压制 K9o 的 AK/KQ/KJ），且翻后常处于不利位 → 标准弃牌。',
        },
        {
          en: '2. From BTN (folded to you): Only SB and BB remain behind, and you are guaranteed IP on every postflop street → Opening (e.g., 2.5 BB) becomes clearly profitable against typical blinds.',
          'zh-CN': '2. 在 BTN（前面全弃）：身后仅剩大小盲，且翻后稳居有利位 → 面对常规盲注开池加注（如 2.5 BB）明显有利可图。',
        },
      ],
      takeaway: {
        en: 'Hand value is never static—position transforms the exact same two cards from a clear fold into a profitable open.',
        'zh-CN': '起手牌价值从不是静态的——位置变化足以让完全相同的两张牌从清晰弃牌变成盈利开池。',
      },
    },
    predictionPrompt: {
      id: 'S01-P1',
      prompt: {
        en: 'Why does acting last (IP) let a drawing hand realize MORE equity than acting first (OOP)?',
        'zh-CN': '为什么在有利位（IP）最后行动时，听牌能比不利位（OOP）实现更高比例的胜率？',
      },
      options: [
        { id: 'free_card', label: { en: 'When Villain checks, Hero can check back to see the next card for free instead of facing a bet', 'zh-CN': '对手过牌时，Hero 可随后过牌免费看下一张牌，减少被迫弃牌丢掉胜率的次数' } },
        { id: 'more_outs', label: { en: 'Acting last adds extra outs to the deck', 'zh-CN': '后位行动会在牌堆里凭空多出补牌' } },
        { id: 'bigger_pot', label: { en: 'IP players automatically win split pots', 'zh-CN': '有利位玩家自动赢得平分底池' } },
      ],
      correctOptionId: 'free_card',
      revealExplanation: {
        en: 'The deck never changes, but IP control lets you check back for free cards when checked to and extract extra value when you hit.',
        'zh-CN': '牌堆不会改变，但有利位让你在对手过牌时免费看牌，击中时又能更从容地拿价值。',
      },
    },
    widgetKind: 'hand_replayer',
    widgetPresetId: 'm2-replay-position-03',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      {
        kind: 'rubric',
        itemId: 'S01-RUB-1A',
        moduleId: 'S01',
        objectiveIds: ['S01-O1', 'S01-O2'],
        scenarioId: 'S01-K9O-UTG',
        counterfactualVariantId: 'S01-RUB-1B',
        reviewStatus: 'author_verified',
        prompt: {
          en: 'Scenario A (UTG): 6-max cash, 100 BB effective, unopened pot. You are FIRST to act in UTG with K♠ 9♦. Choose your action AND the core reasoning.',
          'zh-CN': '场景 A（枪口位 UTG）：6 人现金桌、100 BB 有效后手、无人入池。你在 UTG 首位行动持 K♠ 9♦。请选择动作并勾选核心理由。',
        },
        cards: { hero: ['Ks', '9d'] },
        assumptions: [
          { en: '6-max cash, 100 BB effective stacks, no ante, unopened pot.', 'zh-CN': '6 人现金桌，100 BB 有效后手，无前注，无人入池。' },
          { en: '5 players remain to act behind UTG.', 'zh-CN': 'UTG 身后仍有 5 名玩家未行动。' },
        ],
        actionOptions: [
          { id: 'fold', label: { en: 'Fold', 'zh-CN': '弃牌 (Fold)' } },
          { id: 'open_raise', label: { en: 'Open-raise to 2.5 BB', 'zh-CN': '开池加注至 2.5 BB' } },
          { id: 'open_limp', label: { en: 'Open-limp 1 BB', 'zh-CN': '平跟溜入 1 BB' } },
        ],
        acceptedAlternatives: ['fold'],
        reasoningOptions: [
          {
            id: 'five_behind',
            label: { en: '5 players remain behind, creating high risk of domination (AK/KQ/KJ) and playing OOP postflop', 'zh-CN': '身后还有 5 人未行动，极易被 AK/KQ/KJ 压制且翻后常打不利位' },
            isCoreCriterion: true,
          },
          {
            id: 'always_play_kings',
            label: { en: 'Any King-high hand is strong enough to play from every seat', 'zh-CN': '任何带 K 的起手牌在任何位置都值得玩' },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
          {
            id: 'same_as_btn',
            label: { en: 'UTG and BTN should open the exact same starting hands', 'zh-CN': 'UTG 和 BTN 应该使用完全相同的开池范围' },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
        ],
        requiredReasoningIds: ['five_behind'],
        disqualifyingMisconceptionIds: ['always_play_kings', 'same_as_btn'],
        hint: {
          en: 'Count how many players still act behind UTG and consider what happens when a better King calls or 3-bets.',
          'zh-CN': '数一下 UTG 身后还有几人未行动，思考被更强 K 跟注或 3-Bet 后的处境。',
        },
        feedbackByAction: {
          fold: {
            en: 'Disciplined fold! K9o is too easily dominated with 5 players behind and poor postflop position.',
            'zh-CN': '很有纪律的弃牌！身后有 5 人且翻后位置不佳时，K9o 极易被压制。',
          },
          open_raise: {
            en: 'Opening K9o from UTG in 6-max 100 BB leaks chips against 5 players behind who wake up with stronger Kings and pocket pairs.',
            'zh-CN': '6 人桌 100 BB 在 UTG 开池 K9o 面对身后 5 人容易撞上更强 K 和口袋对，长期失血。',
          },
          open_limp: {
            en: 'Open-limping K9o UTG invites cheap multiway pots OOP with a dominated hand.',
            'zh-CN': 'UTG 平跟溜入 K9o 会让你拿着易被压制的牌在不利位陷入多人底池。',
          },
        },
        reasoningFeedback: {
          en: 'Core takeaway: Early position requires tighter, less dominated hands because many players remain behind and you often play OOP.',
          'zh-CN': '核心要点：前位身后人数多且翻后常处于不利位，因此必须收紧范围、避开易被压制的牌。',
        },
      },
      {
        kind: 'rubric',
        itemId: 'S01-RUB-1B',
        moduleId: 'S01',
        objectiveIds: ['S01-O1', 'S01-O2'],
        scenarioId: 'S01-K9O-BTN',
        counterfactualVariantId: 'S01-RUB-1A',
        reviewStatus: 'author_verified',
        prompt: {
          en: 'Counterfactual Variant B (BTN): Same 6-max 100 BB table, same K♠ 9♦—but now action folds to you on the BUTTON (only SB and BB left). Choose your action AND reasoning.',
          'zh-CN': '对照变体 B（按钮位 BTN）：同一 6 人桌 100 BB、完全相同的 K♠ 9♦——但现在前面全弃，轮到按钮位（仅剩大小盲）。请选择动作并勾选核心理由。',
        },
        cards: { hero: ['Ks', '9d'] },
        assumptions: [
          { en: '6-max cash, 100 BB effective stacks; UTG, HJ, and CO all folded.', 'zh-CN': '6 人现金桌 100 BB 有效后手；UTG、HJ、CO 均已弃牌。' },
          { en: 'Hero is on the Button (guaranteed IP postflop against SB/BB).', 'zh-CN': 'Hero 在按钮位（翻后面对大小盲稳居有利位 IP）。' },
        ],
        actionOptions: [
          { id: 'open_raise', label: { en: 'Open-raise (e.g., 2.2–2.5 BB)', 'zh-CN': '开池加注（如 2.2–2.5 BB）' } },
          { id: 'fold', label: { en: 'Fold (tighter baseline)', 'zh-CN': '弃牌' } },
          { id: 'open_limp', label: { en: 'Open-limp 1 BB', 'zh-CN': '平跟溜入 1 BB' } },
        ],
        acceptedAlternatives: ['open_raise'],
        reasoningOptions: [
          {
            id: 'only_blinds_ip',
            label: { en: 'Only 2 blinds remain behind and Hero guarantees In-Position advantage on every postflop street', 'zh-CN': '身后只剩大小盲两人，且翻后每条街都稳居有利位（IP）' },
            isCoreCriterion: true,
          },
          {
            id: 'cards_stronger',
            label: { en: 'K9o mathematically makes more flushes on the Button than in UTG', 'zh-CN': 'K9o 在按钮位发牌时数学上更容易中同花' },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
        ],
        requiredReasoningIds: ['only_blinds_ip'],
        disqualifyingMisconceptionIds: ['cards_stronger'],
        hint: {
          en: 'Compare how many opponents remain behind you on the Button vs. UTG, and who acts last postflop.',
          'zh-CN': '对比按钮位与 UTG 身后剩余对手人数，以及翻后谁最后行动。',
        },
        feedbackByAction: {
          open_raise: {
            en: 'Nice adjustment! With only two blinds left and guaranteed postflop position, opening K9o on the Button is clearly profitable.',
            'zh-CN': '出色的位置调整！仅剩两盲且稳握翻后位置优势时，按钮位开池 K9o 明显有利可图。',
          },
          fold: {
            en: 'Folding K9o on an unopened Button passes up a profitable steal + IP postflop spot against typical blinds.',
            'zh-CN': '按钮位无人入池直接弃掉 K9o 过于保守，放弃了有利位偷盲和翻后控盘机会。',
          },
          open_limp: {
            en: 'Open-limping gives BB a free flop and forfeits fold equity and initiative.',
            'zh-CN': '按钮位平跟溜入会白送大盲免费看翻牌，同时放弃弃牌率与主动权。',
          },
        },
        reasoningFeedback: {
          en: 'Notice how changing ONLY your seat (UTG → BTN) flipped the right decision—same cards, completely different positional risk/reward.',
          'zh-CN': '注意：仅改变座位（UTG → BTN）就完全改变了最优决策——牌完全一样，位置带来的风险收益截然不同。',
        },
      },
      {
        kind: 'rubric',
        itemId: 'S01-RUB-2',
        moduleId: 'S01',
        objectiveIds: ['S01-O1', 'S01-O2'],
        scenarioId: 'S01-OOP-INITIATIVE',
        reviewStatus: 'author_verified',
        prompt: {
          en: 'You raised preflop from UTG with A♦ Q♣ and BTN called. Flop is 8♠ 7♠ 6♦ (very connected, favors caller’s middle pairs/suited connectors). You act FIRST (OOP). Which line(s) and reasoning are sound?',
          'zh-CN': '你用 A♦ Q♣ 从 UTG 翻前加注，BTN 跟注。翻牌 8♠ 7♠ 6♦（高度连接，偏向跟注者的中对与同花连张）。你率先行动（OOP）。以下哪种路线与理由合理？',
        },
        cards: { hero: ['Ad', 'Qc'], board: ['8s', '7s', '6d'] },
        assumptions: [
          { en: 'UTG (Hero, OOP with preflop initiative) vs. BTN (IP caller), 100 BB deep.', 'zh-CN': 'UTG（Hero，不利位但有翻前主动权）对 BTN（有利位跟注者），100 BB 后手。' },
          { en: 'Both checking and a small selective c-bet can be defended depending on plan, though checking OOP is frequently preferred on 8-7-6 two-tone.', 'zh-CN': '在 8-7-6 双花牌面上，不利位过牌通常是首选；谨慎的小尺度策略在特定计划下也可讨论，但绝非“必须无脑持续下注”。' },
        ],
        actionOptions: [
          { id: 'check', label: { en: 'Check (respect OOP + connected board)', 'zh-CN': '过牌（尊重不利位与连接牌面）' } },
          { id: 'small_cbet', label: { en: 'Small c-bet (1/3 pot) with plan to fold to raises', 'zh-CN': '小尺度持续下注（1/3 池，遇加注弃牌）' } },
          { id: 'pot_cbet', label: { en: 'Full-pot c-bet because I have preflop initiative', 'zh-CN': '满池持续下注，因为我有翻前主动权' } },
        ],
        // Multiple equally supported lines (SPEC_V2 REQ-ASSESS-01)
        acceptedAlternatives: ['check', 'small_cbet'],
        reasoningOptions: [
          {
            id: 'position_persists',
            label: { en: 'Preflop initiative does NOT override being OOP on a board that hits the IP caller’s range heavily', 'zh-CN': '翻前主动权不能抵消在偏向对手的牌面上处于不利位（OOP）的劣势' },
            isCoreCriterion: true,
          },
          {
            id: 'must_always_cbet',
            label: { en: 'The preflop raiser should ALWAYS bet 100% of flops regardless of board or position', 'zh-CN': '翻前加注者无论什么牌面和位置，翻牌都必须 100% 持续下注' },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
        ],
        requiredReasoningIds: ['position_persists'],
        disqualifyingMisconceptionIds: ['must_always_cbet'],
        hint: {
          en: 'Does preflop initiative mean you must fire a big bet OOP into a 8-7-6 two-tone board?',
          'zh-CN': '拥有翻前主动权是否意味着必须在 8-7-6 双花牌面的不利位打大额持续下注？',
        },
        feedbackByAction: {
          check: {
            en: 'Strong choice! Checking OOP on 8♠7♠6♦ protects your range and avoids bloating a pot where BTN holds position and many two-pair/straight/draw combos.',
            'zh-CN': '很稳健的选择！在 8♠7♠6♦ 不利位过牌能控池并避免被有利位对手的大量两对、顺子与听牌惩罚。',
          },
          small_cbet: {
            en: 'Acceptable alternative when kept small and disciplined—as long as you recognize checking is often higher-control OOP and never auto-bet large.',
            'zh-CN': '小尺度且有纪律的备选路线可以接受——前提是清楚不利位过牌控池的价值，而非盲目大额持续下注。',
          },
          pot_cbet: {
            en: 'Firing full-pot OOP with A-high air into 8♠7♠6♦ bloats the pot against a range that connects far better with this board.',
            'zh-CN': '拿着 A 高空气在 8♠7♠6♦ 不利位打满池，会把底池做大并撞上对手高度契合该牌面的范围。',
          },
        },
        reasoningFeedback: {
          en: 'Remember: Initiative is temporary, but position lasts every street. Both checking (preferred) and a disciplined small probe avoid the "always c-bet" trap.',
          'zh-CN': '记住：主动权是暂时的，位置优势贯穿全场。无论是过牌（首选）还是有节制的小注，核心都是摒弃“翻前加注就必须无脑持续下注”的误区。',
        },
      },
      {
        kind: 'rubric',
        itemId: 'S01-RUB-3',
        moduleId: 'S01',
        objectiveIds: ['S01-O1'],
        scenarioId: 'S01-IP-POT-CONTROL',
        reviewStatus: 'author_verified',
        prompt: {
          en: 'You called on the Button (IP) with J♠ T♠. Flop is J♦ 8♣ 3♥ (Top Pair, medium kicker). The preflop raiser (OOP) checks to you. Which action(s) and reasoning make sense?',
          'zh-CN': '你在按钮位（IP）用 J♠ T♠ 跟注。翻牌 J♦ 8♣ 3♥（顶对中等踢脚）。翻前加注者（OOP）对你过牌。以下哪种选择与理由合理？',
        },
        cards: { hero: ['Js', 'Ts'], board: ['Jd', '8c', '3h'] },
        assumptions: [
          { en: 'Hero is IP on the Button with Top Pair (J♦ J♠ T♠) after OOP checks.', 'zh-CN': 'Hero 在按钮位有利位持顶对，不利位对手已过牌。' },
        ],
        actionOptions: [
          { id: 'bet_value', label: { en: 'Bet ~1/3 to 1/2 pot for value & protection', 'zh-CN': '下注约 1/3–1/2 池获取薄价值并保护牌力' } },
          { id: 'check_back', label: { en: 'Check back for pot control on a dry board', 'zh-CN': '随后过牌控池（干牌面保留中等牌力）' } },
          { id: 'overbet_shove', label: { en: 'Overbet shove 10× pot to "protect against overcards"', 'zh-CN': '10 倍超池全下以“防高张反超”' } },
        ],
        acceptedAlternatives: ['bet_value', 'check_back'],
        reasoningOptions: [
          {
            id: 'ip_flexibility',
            label: { en: 'Acting last after OOP checks lets Hero choose between thin value-betting or checking back to control pot size', 'zh-CN': '对手过牌后，有利位允许 Hero 自主决定打薄价值还是随后过牌控池' },
            isCoreCriterion: true,
          },
          {
            id: 'shove_to_protect',
            label: { en: 'Shoving 10× pot with one pair guarantees worse hands call and better hands fold', 'zh-CN': '拿一对全下 10 倍底池能保证更差牌跟注、更好牌弃牌' },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
        ],
        requiredReasoningIds: ['ip_flexibility'],
        disqualifyingMisconceptionIds: ['shove_to_protect'],
        hint: {
          en: 'Notice how position gives you TWO good options after Villain checks—neither requires a huge overbet.',
          'zh-CN': '注意对手过牌后，有利位给了你两种合理的控盘选项，都不需要荒谬的超池全下。',
        },
        feedbackByAction: {
          bet_value: {
            en: 'Good line! Betting ~1/3–1/2 pot IP gets value from worse pairs/draws and denies free equity to overcards like KQ/AQ.',
            'zh-CN': '好路线！有利位下注 1/3–1/2 池可以向更差对子/听牌拿价值，同时拒绝给 KQ/AQ 等高张免费牌。',
          },
          check_back: {
            en: 'Equally defensible! Checking back IP controls pot size with a medium-kicker top pair and keeps Villain’s bluffs in on the turn.',
            'zh-CN': '同样合理！有利位随后过牌能控池保护中等踢脚顶对，并在转牌诱使对手诈唬。',
          },
          overbet_shove: {
            en: 'Shoving 10× pot folds out almost everything you beat and gets called only by stronger hands (sets, AJ, KJ, overpairs).',
            'zh-CN': '10 倍超池全下只会赶走所有比你差的牌，被更强牌（暗三、AJ、KJ、超对）稳稳跟注。',
          },
        },
        reasoningFeedback: {
          en: 'Position gives you flexible pot control: both a modest value bet and a check-back are valid depending on opponent tendencies.',
          'zh-CN': '位置赋予你灵活的控池权：根据对手倾向，适度价值下注与随后过牌控池都是成立的路线。',
        },
      },
    ],
  },
];
