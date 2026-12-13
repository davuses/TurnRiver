import { requiredEquityToCall, pureBluffBreakevenAlpha, terminalPureBluffEV } from '../domain/math';
const price = (100 * requiredEquityToCall(500, 200)).toFixed(2);
const alpha = (100 * pureBluffBreakevenAlpha(15, 20)).toFixed(1);
const bluffEV = terminalPureBluffEV(0.60 * 0.55, 20, 15).toFixed(2);
import type { RubricAssessmentItem, ShippedModuleContent } from './types';

function rubric(item: Omit<RubricAssessmentItem, 'kind' | 'reviewStatus'>): RubricAssessmentItem {
  return { ...item, kind: 'rubric', reviewStatus: 'author_verified' };
}

export const M3_STRATEGY_CAPSTONE_RISK_MODULES: readonly ShippedModuleContent[] = [
  // =========================================================================
  // S11 — Opponent Modeling & Exploits (Rubric, Widget 7)
  // =========================================================================
  {
    moduleId: 'S11',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'S11-O1',
        label: {
          en: 'Classify observed tendencies (tight/loose × passive/aggressive) and interpret VPIP/PFR/AF with sample-size humility',
          'zh-CN': '按紧/松 × 被动/激进分类观察到的倾向，并结合样本量不确定性解读 VPIP/PFR/AF',
        },
      },
      {
        id: 'S11-O2',
        label: {
          en: 'Make targeted exploitative adjustments without mind-reading or over-reacting to tiny samples',
          'zh-CN': '基于稳定证据做出针对性剥削调整，避免读心术或对极小样本过度反应',
        },
      },
    ],
    assumptions: [
      {
        en: 'Exact HUD definitions: VPIP = hands you voluntarily put chips in preflop ÷ eligible hands dealt; PFR = preflop raises ÷ eligible hands dealt; AF = (postflop bets + postflop raises) ÷ postflop calls (∞ when calls = 0 and aggression > 0; N/A when both = 0).',
        'zh-CN': '精确指标定义：VPIP = 翻前主动入池 / 有效发牌手数；PFR = 翻前加注 / 有效发牌手数；AF = (翻后下注 + 加注) / 翻后跟注（跟注为 0 时记 ∞ 或 N/A）。',
      },
      {
        en: 'Tiny samples (<30–40 hands) carry wide variance—never treat 10 hands of VPIP 60% as proof of a maniac.',
        'zh-CN': '极小样本（<30–40 手）波动极大——绝不可仅凭 10 手 60% VPIP 就断定对手是疯鱼。',
      },
    ],
    failureModes: [
      {
        en: 'Over-adjusting after 8 hands of card-distribution noise (“he raised 3 times in a row, so I will 4-bet shove 72o”).',
        'zh-CN': '仅看 8 手牌的发牌运气就极端调整（“他连加注 3 把，我要拿 72o 4-Bet 全下抓他”）。',
      },
      {
        en: 'Trying to bluff a loose-passive calling station or paying off a tight-passive nit’s huge river raise.',
        'zh-CN': '对着松弱跟注站硬诈唬，或对着紧弱玩家罕见的河牌重加注盲目买单。',
      },
    ],
    explanation: [
      {
        en: 'Opponent modeling starts with public evidence, never guesswork. Track two broad axes: how many hands they play (Tight vs. Loose, measured by VPIP) and how aggressively they bet/raise vs. call (Passive vs. Aggressive, measured by PFR and AF). Always check the sample size badge: 20 hands only hints at extreme leaks, whereas 150+ hands gives a much clearer picture of preflop habits.',
        'zh-CN': '对手建模始于公开证据而非臆测。观察两个核心维度：入池宽窄（紧/松，由 VPIP 反映）与主动程度（被动/激进，由 PFR 与 AF 反映）。务必同步查看样本量：20 手只能粗略察觉极端倾向，150+ 手才能更可靠地反映翻前习惯。',
      },
      {
        en: 'Targeted adjustments match the leak: (1) vs. Loose-Passive (high VPIP, low PFR/AF): value-bet wider and thinner, cut pure bluffs, and respect their rare big raises; (2) vs. Tight-Passive (low VPIP/PFR, high fold to bets): steal blinds wider and bluff selectively, while folding bluff-catchers to heavy pressure; (3) vs. Loose-Aggressive (high VPIP/PFR/AF): tighten preflop slightly, trap strong hands, and call down lighter with strong bluff-catchers.',
        'zh-CN': '针对性剥削要对症下药：（1）对松弱跟注站（高 VPIP、低 PFR/AF）：更宽更薄地价值下注、减少纯诈唬，并尊重其罕见重加注；（2）对紧弱型（低 VPIP/PFR、高弃牌率）：更宽偷盲并精准诈唬，面对重注果断弃掉抓诈唬牌；（3）对松凶型（高 VPIP/PFR/AF）：略收紧入池、用强牌诱导并放宽强抓诈唬牌的跟注。',
      },
    ],
    workedExample: {
      id: 'S11-WE-1',
      title: {
        en: 'Worked Example: Sample-Size Uncertainty on VPIP/PFR',
        'zh-CN': '示例：VPIP/PFR 的样本量不确定性',
      },
      setup: {
        en: 'Player A shows VPIP 50% / PFR 40% over 10 hands. Player B shows VPIP 48% / PFR 6% / AF 0.6 over 240 hands.',
        'zh-CN': '玩家 A 在 10 手牌内显示 VPIP 50% / PFR 40%；玩家 B 在 240 手牌内显示 VPIP 48% / PFR 6% / AF 0.6。',
      },
      walkthrough: [
        { en: '1. Player A’s 10-hand sample could easily be a tight regular who happened to be dealt 5 playable hands—treat as unconfirmed.', 'zh-CN': '1. 玩家 A 的 10 手样本很可能只是紧手碰巧连拿 5 手好牌——不可下定论。' },
        { en: '2. Player B’s 240-hand sample (48% VPIP, 6% PFR, 0.6 AF) is strong evidence of a Loose-Passive profile: widen thin value and reduce pure bluffs.', 'zh-CN': '2. 玩家 B 的 240 手数据（48% VPIP、6% PFR、0.6 AF）是强烈的松弱证据：可放宽薄价值并减少纯诈唬。' },
      ],
      takeaway: {
        en: 'Weight every exploit by how much evidence you actually have.',
        'zh-CN': '剥削幅度必须与你掌握的样本证据强度相匹配。',
      },
    },
    predictionPrompt: {
      id: 'S11-PRED-1',
      prompt: {
        en: 'Over 200 hands, Villain has VPIP 46%, PFR 7%, and AF 0.7 (Loose-Passive). Which single adjustment yields the highest EV?',
        'zh-CN': '200 手样本中对手 VPIP 46%、PFR 7%、AF 0.7（松弱型）。以下哪项单一调整最能提升 EV？',
      },
      options: [
        { id: 'value', label: { en: 'Value-bet wider/thinner, cut pure bluffs, and respect their rare big raises', 'zh-CN': '放宽薄价值下注、减少纯诈唬，并尊重其罕见大加注' } },
        { id: 'bluff_more', label: { en: 'Triple-barrel pure air more often to outplay them', 'zh-CN': '更频繁地用纯空气连开三枪诈唬' } },
      ],
      correctOptionId: 'value',
      revealExplanation: {
        en: 'Loose-passive players call too much and raise too little—punish that with thinner value bets and fewer bluffs.',
        'zh-CN': '松弱玩家跟注过多、加注极少——用更薄的价值下注与更少的纯诈唬精准惩罚。',
      },
    },
    widgetKind: 'contrast_trainer',
    widgetPresetId: 's11_opponent_exploit',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      rubric({
        itemId: 'S11-RUB-1A',
        moduleId: 'S11',
        objectiveIds: ['S11-O1', 'S11-O2'],
        scenarioId: 's11-vs-nit-raise',
        counterfactualVariantId: 'S11-RUB-1B',
        prompt: {
          en: 'A. A♠ K♦ on K♣ 9♦ 6♠ 2♥ 4♣. You bet 10 into 20 BB. A tight opponent check-raises to 30 BB. Call or fold?',
          'zh-CN': 'A. 你持 A♠ K♦，河牌 K♣ 9♦ 6♠ 2♥ 4♣。底池 20 BB，你下注 10 BB，紧手过牌加注到 30 BB。跟注还是弃牌？',
        },
        cards: { hero: ['As', 'Kd'], board: ['Kc', '9d', '6s', '2h', '4c'] },
        assumptions: [
          { en: 'In a training sample of 40 comparable opportunities, four raises included no bluffs. Model 10% bluffs and 90% better hands. The small sample leaves uncertainty.', 'zh-CN': '40 次相似机会中加注 4 次，均未见诈唬。本题假设诈唬占 10%，更强牌占 90%。小样本仍有不确定性。' },
        ],
        actionOptions: [
          { id: 'fold_nit', label: { en: 'Exploitative fold (respect the Nit’s heavily value-weighted river raise)', 'zh-CN': '剥削性弃牌（尊重紧弱玩家高度偏价值的河牌加注）' } },
          { id: 'call_station', label: { en: 'Call because AK is top pair top kicker', 'zh-CN': '跟注，因为 AK 是顶对顶踢脚' } },
        ],
        acceptedAlternatives: ['fold_nit'],
        reasoningOptions: [
          { id: 'nit_underbluffs_xr', label: { en: 'The modeled 10% bluff share falls short of the 25% price.', 'zh-CN': '假设的诈唬占比 10% 低于跟注门槛 25%。' }, isCoreCriterion: true },
          { id: 'never_fold_ak', label: { en: 'Never fold AK top pair to any river raise', 'zh-CN': '顶对顶踢脚 AK 面对任何河牌加注都不能弃' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['nit_underbluffs_xr'],
        disqualifyingMisconceptionIds: ['never_fold_ak'],
        hint: { en: 'Compare the bluff share with the cost of calling 20 BB.', 'zh-CN': '将诈唬占比与跟注 20 BB 的价格作比较。' },
        feedbackByAction: {
          fold_nit: { en: 'Folding saves 12 BB in expectation under this model.', 'zh-CN': '按该模型，弃牌平均可节省 12 BB。' },
          call_station: { en: 'Call EV = 10% × 80 − 20 = −12 BB.', 'zh-CN': '跟注 EV = 10% × 80 − 20 = −12 BB。' },
        },
        reasoningFeedback: { en: 'A global aggression statistic alone cannot establish river bluff frequency.', 'zh-CN': '整体激进度无法单独确定河牌诈唬频率。' },
      }),
      rubric({
        itemId: 'S11-RUB-1B',
        moduleId: 'S11',
        objectiveIds: ['S11-O1', 'S11-O2'],
        scenarioId: 's11-vs-lag-raise',
        counterfactualVariantId: 'S11-RUB-1A',
        prompt: {
          en: 'B. A♠ K♦ on K♣ 9♦ 6♠ 2♥ 4♣. You bet 10 into 20 BB. A loose opponent check-raises to 30 BB. Call or fold?',
          'zh-CN': 'B. 你持 A♠ K♦，河牌 K♣ 9♦ 6♠ 2♥ 4♣。底池 20 BB，你下注 10 BB，松手过牌加注到 30 BB。跟注还是弃牌？',
        },
        cards: { hero: ['As', 'Kd'], board: ['Kc', '9d', '6s', '2h', '4c'] },
        assumptions: [
          { en: 'In 40 comparable opportunities there were 12 raises, five shown bluffs. Model 40% bluffs and 60% better hands.', 'zh-CN': '40 次相似机会中加注 12 次，亮出 5 次诈唬。本题假设诈唬占 40%，更强牌占 60%。' },
        ],
        actionOptions: [
          { id: 'call_lag', label: { en: 'Call to catch frequent missed-draw bluffs', 'zh-CN': '跟注抓其高频错失听牌诈唬' } },
          { id: 'fold_lag', label: { en: 'Fold top pair top kicker', 'zh-CN': '弃掉顶对顶踢脚' } },
        ],
        acceptedAlternatives: ['call_lag'],
        reasoningOptions: [
          { id: 'lag_overbluffs', label: { en: 'The modeled 40% bluff share covers the 25% price.', 'zh-CN': '假设的诈唬占比 40% 超过跟注门槛 25%。' }, isCoreCriterion: true },
          { id: 'ignore_opponent', label: { en: 'Always take the exact same action against a Nit and a LAG', 'zh-CN': '对紧弱玩家与超激进玩家应永远采取完全相同的动作' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['lag_overbluffs'],
        disqualifyingMisconceptionIds: ['ignore_opponent'],
        hint: { en: 'How much of the 80 BB final pot must you win?', 'zh-CN': '最终底池 80 BB，你需要赢得多少份额？' },
        feedbackByAction: {
          call_lag: { en: 'Correct—calling down wider with strong bluff-catchers punishes over-bluffing LAGs.', 'zh-CN': '正确——用强抓诈唬牌放宽跟注可精准惩罚过度诈唬的松凶对手。' },
          fold_lag: { en: 'Folding TPTK here lets a hyper-aggressive player run over you with missed draws.', 'zh-CN': '在这里弃掉顶对顶踢脚会让松凶对手用错失听牌肆意收割。' },
        },
        reasoningFeedback: { en: 'The price stays at 20/80. Changing the assumed bluff share to 40% gives call EV +12 BB.', 'zh-CN': '价格仍为 20/80。将诈唬占比假设改成 40% 后，跟注 EV 为 +12 BB。' },
      }),
      rubric({
        itemId: 'S11-RUB-2',
        moduleId: 'S11',
        objectiveIds: ['S11-O1'],
        scenarioId: 's11-tiny-sample-humility',
        prompt: {
          en: 'A brand-new player sits down and raises 4 of their first 6 hands (VPIP 67%, PFR 67%, 6 hands). How should you treat this stat?',
          'zh-CN': '一名刚上桌的新玩家在前 6 手牌里加注了 4 次（VPIP 67%、PFR 67%，仅 6 手）。你应如何对待这项数据？',
        },
        assumptions: [
          { en: 'Sample size is only 6 hands (tiny reliability band).', 'zh-CN': '样本量仅有 6 手（极低置信区间）。' },
        ],
        actionOptions: [
          { id: 'baseline_wait', label: { en: 'Stay close to solid baseline play and wait for more evidence before making extreme exploits', 'zh-CN': '保持稳健基线打法，等待更多样本后再做大幅度剥削' } },
          { id: 'extreme_exploit', label: { en: 'Immediately 4-bet shove every Ace-high because 67% proves they are a maniac', 'zh-CN': '立即用所有 A 高 4-Bet 全下，因为 67% 已证明他是疯鱼' } },
        ],
        acceptedAlternatives: ['baseline_wait'],
        reasoningOptions: [
          { id: 'sample_noise', label: { en: '6 hands has massive variance; a tight player can easily get 4 good hands in a row, so stay near baseline', 'zh-CN': '6 手牌波动极大，紧手也可能连拿 4 手好牌，因此应保持接近基线策略' }, isCoreCriterion: true },
          { id: 'six_hands_proof', label: { en: '5–6 hands is enough to lock in a permanent opponent label', 'zh-CN': '5–6 手就足以永久给对手贴标签' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['sample_noise'],
        disqualifyingMisconceptionIds: ['six_hands_proof'],
        hint: { en: 'Think about binomial variance over just 6 hands.', 'zh-CN': '思考仅仅 6 手牌中的随机发牌波动。' },
        feedbackByAction: {
          baseline_wait: { en: 'Correct—sample-size humility prevents self-inflicted spew against card-distribution runs.', 'zh-CN': '正确——保持样本量敬畏可避免对着对手好牌潮胡乱剥削。' },
          extreme_exploit: { en: 'Over-reacting to a 6-hand heater is a classic trap.', 'zh-CN': '对 6 手好牌潮过度反应是典型陷阱。' },
        },
        reasoningFeedback: { en: 'Always pair HUD metrics with sample-size uncertainty.', 'zh-CN': '任何统计指标都必须结合样本量不确定性一起解读。' },
      }),
    ],
  },

  // =========================================================================
  // S12 — Integrated Decision Process & Capstone (Multi-Spot Unseen Transfer)
  // =========================================================================
  {
    moduleId: 'S12',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'S12-O1',
        label: {
          en: 'Execute the 6-step decision loop (observe → range hypothesis → legal options → price/goals → choose → review)',
          'zh-CN': '完整执行六步结构化决策循环（观察 → 范围假设 → 合法选项 → 赔率与目标 → 决策 → 复盘）',
        },
      },
      {
        id: 'S12-O2',
        label: {
          en: 'Transfer fundamentals across diverse unseen spots: position, SPR, draws, multiway pots, and opponent profiles',
          'zh-CN': '在多样化未知实战场景中迁移应用位置、SPR、听牌、多人底池与对手画像',
        },
      },
    ],
    assumptions: [
      {
        en: 'Capstone items integrate multiple concepts at once (position + pot odds + SPR + multiway + opponent profile) and accept all well-reasoned alternatives.',
        'zh-CN': '结业评估综合考查多项核心概念（位置 + 赔率 + SPR + 多人池 + 对手画像），所有推理充分的合理路线均可满分。',
      },
    ],
    failureModes: [
      {
        en: 'Tunnel vision on only your own two cards while skipping stack depth, number of players, pot odds, or Villain’s observed profile.',
        'zh-CN': '只盯着自己两张底牌做决定，跳过有效后手、底池人数、赔率与对手画像检查。',
      },
    ],
    explanation: [
      {
        en: 'Real poker combines rules, math, and strategy in one repeatable 6-step decision loop: (1) Observe public state (seats, stacks, SPR, board, prior actions); (2) Form a weighted range hypothesis for each opponent; (3) Check legal options and action sizes; (4) Evaluate price, equity/realization, and motive (value, bluff, semi-bluff, or pot control); (5) Choose the highest-EV line under your stated assumptions; (6) Review the decision outcome-blind afterward.',
        'zh-CN': '真实牌局将规则、数学与策略融为一套可复用的六步决策循环：（1）观察公开状态（位置、有效后手、SPR、牌面、历史动作）；（2）建立对手加权范围假设；（3）核对合法动作与尺度；（4）评估底池赔率、胜率实现与动作动机；（5）在前提下选择最高 EV 路线；（6）赛后坚持结果无关地复盘决策质量。',
      },
      {
        en: 'The Capstone below tests unseen transfer across four distinct dimensions: shallow vs. deep SPR, multiway vs. heads-up, draw realization, and opponent-driven river decisions.',
        'zh-CN': '下方结业评估覆盖四个不同维度的未知迁移场景：浅/深 SPR、多人/单挑、听牌胜率实现与对手驱动的河牌终局决策。',
      },
    ],
    workedExample: {
      id: 'S12-WE-1',
      title: {
        en: 'Worked Example: Walking the 6-Step Loop on a Turn Decision',
        'zh-CN': '示例：用六步决策循环拆解一道转牌决策',
      },
      setup: {
        en: 'BTN vs. BB, 100 BB. Hero holds J♠ T♠ on Q♠ 9♦ 4♣ 2♠ (pot 16 BB, effective 84 BB). BB checks.',
        'zh-CN': 'BTN 对阵 BB，100 BB。Hero 持 J♠ T♠，转牌 Q♠ 9♦ 4♣ 2♠（底池 16 BB，有效后手 84 BB），大盲过牌。',
      },
      cards: { hero: ['Js', 'Ts'], board: ['Qs', '9d', '4c', '2s'] },
      walkthrough: [
        { en: '1–2. Observe & Range: IP, turn SPR ≈ 5.25; BB’s flop call range is Qx, 9x, pairs, and draws.', 'zh-CN': '1–2. 观察与范围：有利位，转牌 SPR ≈ 5.25；大盲范围集中在 Qx、9x、对子与听牌。' },
        { en: '3–4. Options & Goals: Hero has 15 clean outs (8 straight + 7 remaining spades = 15/46 ≈ 32.6% next-card hit) with zero showdown value (J-high).', 'zh-CN': '3–4. 选项与目标：Hero 有 15 张干净补牌（8 张顺子 + 7 张其余黑桃 = 15/46 ≈ 32.6%），但无摊牌价值（J 高）。' },
        { en: '5–6. Choose & Review: Semi-bluffing ~66%–75% pot combines fold equity vs. weak pairs with massive backup equity when called, setting up a clean river SPR if we hit.', 'zh-CN': '5–6. 决策与复盘：半诈唬 66%–75% 底池兼具逼弃弱对的弃牌率与被跟注时的强后备胜率，且击中后河牌 SPR 舒适。' },
      ],
      takeaway: {
        en: 'A structured checklist keeps every street grounded in evidence instead of impulse.',
        'zh-CN': '结构化清单让每条街的决策都建立在证据与逻辑上，而非直觉冲动。',
      },
    },
    predictionPrompt: {
      id: 'S12-PRED-1',
      prompt: {
        en: 'In the 6-step decision loop, when should you evaluate whether your decision was good?',
        'zh-CN': '在六步决策循环中，应依据什么来复盘刚才的决策是否优秀？',
      },
      options: [
        { id: 'info', label: { en: 'Using only the public info, ranges, and odds available AT decision time (outcome-blind)', 'zh-CN': '仅依据决策当下可用的公开信息、范围假设与赔率（结果无关）' } },
        { id: 'result', label: { en: 'By whether you won or lost the pot at showdown', 'zh-CN': '依据摊牌最终是赢还是输' } },
      ],
      correctOptionId: 'info',
      revealExplanation: {
        en: 'Outcome-blind review separates decision skill from short-term runout variance.',
        'zh-CN': '结果无关复盘才能把决策质量与短期发牌波动彻底分开。',
      },
    },
    widgetKind: 'contrast_trainer',
    widgetPresetId: 's12_capstone_transfer',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      rubric({
        itemId: 'S12-CAP-1A',
        moduleId: 'S12',
        objectiveIds: ['S12-O1', 'S12-O2'],
        scenarioId: 's12-cap-draw-ip',
        counterfactualVariantId: 'S12-CAP-1B',
        prompt: {
          en: 'Capstone Spot 1A (IP Combo Draw, Deep 100 BB): You opened CO with 9♠ 8♠, BB called. Flop J♠ 7♠ 2♦ (pot 6 BB, effective 97 BB). BB checks. Choose your action and reasoning.',
          'zh-CN': '结业场景 1A（有利位强组合听牌，100 BB 深筹码）：你 CO 持 9♠ 8♠ 开池，大盲跟注。翻牌 J♠ 7♠ 2♦（底池 6 BB，有效 97 BB），大盲过牌。选择动作与推理。',
        },
        cards: { hero: ['9s', '8s'], board: ['Js', '7s', '2d'] },
        assumptions: [
          { en: 'Heads-up IP, 9♠ 8♠ has flush draw (9) + gutshot (3 clean Ts) = 12 outs plus backdoor/fold equity.', 'zh-CN': '单挑有利位，9♠ 8♠ 拥有同花听牌 + 卡顺（12 张补牌），且具备弃牌率。' },
        ],
        actionOptions: [
          { id: 'semibluff_bet', label: { en: 'Semi-bluff c-bet (~50%–75% pot) combining fold equity + 12 outs', 'zh-CN': '半诈唬持续下注（50%–75% 底池）结合弃牌率与 12 张补牌' } },
          { id: 'check_realize', label: { en: 'Check back occasionally to realize equity free and disguise turn hits', 'zh-CN': '偶尔过牌免费实现胜率并隐藏转牌成牌' } },
          { id: 'open_fold', label: { en: 'Check-fold to any turn bet', 'zh-CN': '放弃听牌' } },
        ],
        acceptedAlternatives: ['semibluff_bet', 'check_realize'],
        reasoningOptions: [
          { id: 'combo_draw_ip', label: { en: '12 outs + IP position makes semi-bluffing primary (and checking back occasionally viable) to build pots or win immediately', 'zh-CN': '12 张补牌叠加有利位使半诈唬成为主力路线（偶尔过牌亦可），兼具赢下底池与做大底池的双重收益' }, isCoreCriterion: true },
          { id: 'never_bet_draws', label: { en: 'Never bet without a made pair or better', 'zh-CN': '没做成对子前绝不下注' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['combo_draw_ip'],
        disqualifyingMisconceptionIds: ['never_bet_draws'],
        hint: { en: 'Count your clean outs (spades + non-spade Tens) and remember you act last.', 'zh-CN': '数清黑桃与非黑桃 T 的补牌数，并记住你拥有位置优势。' },
        feedbackByAction: {
          semibluff_bet: { en: 'Full credit—semi-bluffing 9♠ 8♠ builds the pot for when you hit while winning uncontested folds now.', 'zh-CN': '满分——半诈唬既能当下赢下弃牌，又能在击中时赢得更大底池。' },
          check_realize: { en: 'Full credit—checking back occasionally is also defensible to protect your check-back range.', 'zh-CN': '满分——偶尔过牌保护过牌范围并免费看转牌同样合理。' },
          open_fold: { en: '9♠ 8♠ has huge equity on J♠ 7♠ 2♦—never give it up passively.', 'zh-CN': '9♠ 8♠ 在 J♠ 7♠ 2♦ 胜率极高，绝不应消极放弃。' },
        },
        reasoningFeedback: { en: 'Combining fold equity + draw equity + IP position is a cornerstone of postflop play.', 'zh-CN': '将弃牌率、听牌胜率与位置优势结合是翻后打法的核心。' },
      }),
      rubric({
        itemId: 'S12-CAP-1B',
        moduleId: 'S12',
        objectiveIds: ['S12-O1', 'S12-O2'],
        scenarioId: 's12-cap-draw-multiway-short',
        counterfactualVariantId: 'S12-CAP-1A',
        prompt: {
          en: 'Capstone 1B. You hold 9♠ 8♠ on J♠ 7♠ 2♦. UTG shoves 200 into 100, CO calls all-in, and you close the action for 200. Compare two possible ranges.',
          'zh-CN': '结业场景 1B。你持 9♠ 8♠，翻牌 J♠ 7♠ 2♦。底池 100，UTG 全下 200，CO 全下跟注。你最后行动，需跟 200。比较两种范围。',
        },
        cards: { hero: ['9s', '8s'], board: ['Js', '7s', '2d'] },
        assumptions: [
          { en: 'Terminal 3-way all-in: ReqEq = 200 / (500 + 200) = 28.57%; 2 cards to come (no further betting); must weigh dirty outs vs. higher spade draws/sets.', 'zh-CN': '三人终局全下：需 200 / 700 = 28.57% 胜率；直达河牌无后续下注，但须警惕更高黑桃听牌与暗三造成的脏补牌。' },
        ],
        actionOptions: [
          { id: 'call_odds', label: { en: 'Call if the range model gives 35% three-way pot share', 'zh-CN': '若假设三人底池中有 35% 权益则跟注' } },
          { id: 'fold_dominated', label: { en: 'Fold if CO’s cold-call all-in is heavily weighted toward higher spade draws that dominate your flush draw', 'zh-CN': '若 CO 跟注全下高度偏向坚果同花听牌压制你的同花听牌，可弃牌' } },
          { id: 'sunk_cost_call', label: { en: 'Call only because you already put 3 BB in preflop', 'zh-CN': '因为翻前已经投了 3 BB，套池必须跟' } },
        ],
        acceptedAlternatives: ['call_odds', 'fold_dominated'],
        reasoningOptions: [
          { id: 'compare_eq_dirty', label: { en: 'Compare terminal call price (28.6%) against multiway equity adjusted for dirty outs (board-pairing vs. sets and higher flush domination)', 'zh-CN': '将终局跟注门槛（28.6%）与扣除脏补牌（公牌成对与更高同花压制）后的多人胜率对比' }, isCoreCriterion: true },
          { id: 'rule4_always_win', label: { en: '12 outs × 4 = 48% guaranteed win rate even 3-way against sets and nut flush draws', 'zh-CN': '12 × 4 = 48% 必胜率，三人池面对暗三与坚果花听牌也一样' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['compare_eq_dirty'],
        disqualifyingMisconceptionIds: ['rule4_always_win'],
        hint: { en: 'Both calling and folding can be right depending on whether Villain’s range includes dominating higher spades—just avoid sunk-cost or naive Rule-of-4 errors.', 'zh-CN': '跟注或弃牌取决于对手范围里是否充满更高黑桃压制——关键是正确权衡 28.6% 赔率与脏补牌。' },
        feedbackByAction: {
          call_odds: { en: 'At an assumed 35%, EV is +45 chips. Against J♣ J♥ and 7♥ 7♦ specifically, equity is 342/903 (37.87%).', 'zh-CN': '假设胜率 35%，EV 为 +45。特定对局 J♣ J♥ 与 7♥ 7♦ 下，权益为 342/903（37.87%）。' },
          fold_dominated: { en: 'Against J♣ J♥ and A♠ K♠ specifically, equity drops to 123/903 (13.62%).', 'zh-CN': '特定对局 J♣ J♥ 与 A♠ K♠ 下，权益降为 123/903（13.62%）。' },
          sunk_cost_call: { en: 'Prior preflop chips are sunk cost—never base a 200-chip call on 3 BB already in the pot.', 'zh-CN': '翻前投入的 3 BB 是沉没成本，绝不可作为跟注依据。' },
        },
        reasoningFeedback: { en: `Terminal price C / (P_elig + C) = 200 / 700 = ${price}%. Recheck the range if bigger draws are likely.`, 'zh-CN': `终局跟注门槛 C / (P_elig + C) = 200 / 700 = ${price}%。若可能有更高听牌，重新评估范围。` },
      }),
      rubric({
        itemId: 'S12-CAP-2',
        moduleId: 'S12',
        objectiveIds: ['S12-O1', 'S12-O2'],
        scenarioId: 's12-cap-river-blocker',
        prompt: {
          en: 'Capstone Spot 2 (River Terminal Decision + Blockers + Opponent Profile): River is Q♥ 9♥ 5♣ 2♥ 8♦ (pot 20 BB). Against a Tight-Passive opponent (200 hands: AF 0.7) who checks river, you hold A♥ 6♣ (Ace-high with nut heart blocker, zero showdown value). Choose your best line.',
          'zh-CN': '结业场景 2（河牌终局 + 阻断牌 + 对手画像）：河牌 Q♥ 9♥ 5♣ 2♥ 8♦（底池 20 BB）。面对 200 手紧弱型对手（AF 0.7）过牌，你持 A♥ 6♣（A 高、握有坚果红桃 A 阻断牌、无摊牌价值）。选择最佳路线。',
        },
        cards: { hero: ['Ah', '6c'], board: ['Qh', '9h', '5c', '2h', '8d'] },
        assumptions: [
          { en: 'After blockers, 60% of the checking range is one pair and 40% stronger. Against 15 BB, 55% of pairs fold. All stronger hands call. Checking loses at showdown (EV 0).', 'zh-CN': '扣除阻断牌后，过牌范围含 60% 单对和 40% 更强牌。面对 15 BB，单对中的 55% 弃牌，更强牌全跟。过牌摊牌必输（EV 为 0）。' },
        ],
        actionOptions: [
          { id: 'polar_bluff', label: { en: 'Bluff 15 BB with the nut-heart blocker', 'zh-CN': '凭坚果红桃阻断牌诈唬 15 BB' } },
          { id: 'check_lose', label: { en: 'Check back A-high and accept losing to any pair', 'zh-CN': '过牌摊牌，接受输给对手任意对子' } },
        ],
        acceptedAlternatives: ['check_lose'],
        reasoningOptions: [
          { id: 'blocker_plus_alpha', label: { en: 'Weight the one-pair folds across the entire checking range before comparing with the price.', 'zh-CN': '先计算单对弃牌在整个过牌范围中的占比，再与门槛比较。' }, isCoreCriterion: true },
          { id: 'bluff_for_protection', label: { en: 'Use the 55% fold rate for pairs directly because the blocker removes nut flushes.', 'zh-CN': '阻断坚果同花后，可直接使用单对的 55% 弃牌率。' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['blocker_plus_alpha'],
        disqualifyingMisconceptionIds: ['bluff_for_protection'],
        hint: { en: 'Out of 100 checks, how many hands fold?', 'zh-CN': '每 100 次过牌中，有多少手会弃牌？' },
        feedbackByAction: {
          polar_bluff: { en: '55% applies only to pairs. Just 33 of 100 hands fold.', 'zh-CN': '55% 只适用于单对，每 100 手中仅有 33 手弃牌。' },
          check_lose: { en: 'Checking earns 0 BB from this decision and beats a losing bluff.', 'zh-CN': '从当前决策算起，过牌 EV 为 0 BB，优于亏损诈唬。' },
        },
        reasoningFeedback: { en: `60% × 55% = 33% folds, below ${alpha}%. Bluff EV = 0.33 × 20 − 0.67 × 15 = ${bluffEV} BB. At 55% overall folds, betting wins instead.`, 'zh-CN': `60% × 55% = 33%，低于 ${alpha}%。诈唬 EV = 0.33 × 20 − 0.67 × 15 = ${bluffEV} BB。若整体弃牌率为 55%，下注才更好。` },
      }),
    ],
  },

  // =========================================================================
  // R01 — Risk Literacy & Variance (Full Module)
  // =========================================================================
  {
    moduleId: 'R01',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'R01-O1',
        label: {
          en: 'Explain statistical variance, hand independence (no “due” wins), and sample-size illusions',
          'zh-CN': '理解统计波动、手牌独立性（不存在“该轮到我赢了”）与短期样本错觉',
        },
      },
      {
        id: 'R01-O2',
        label: {
          en: 'Recognize tilt, loss chasing, and bankroll/stop-loss literacy while maintaining play-chip educational boundaries',
          'zh-CN': '识别上头（Tilt）与追损陷阱，建立止损与资金风险认知并坚守非真钱教学边界',
        },
      },
    ],
    assumptions: [
      {
        en: 'TurnRiver is strictly a play-chip educational platform—zero real-money wagering, deposits, or guaranteed profit claims.',
        'zh-CN': 'TurnRiver 严格定位为纯虚拟筹码教学平台——零真钱下注、零充值提现、绝不承诺盈利。',
      },
    ],
    failureModes: [
      {
        en: 'Gambler’s Fallacy: believing that losing 5 flips in a row makes you “due” to win the 6th.',
        'zh-CN': '赌徒谬误：以为连输 5 次跑马后第 6 次“该轮到自己赢了”。',
      },
      {
        en: 'Chasing losses / moving up stakes on tilt to “win it back fast”, which multiplies downside risk while decision quality is at its worst.',
        'zh-CN': '上头追损或升盲想“一把回本”，在决策质量最差时放大风险敞口。',
      },
    ],
    explanation: [
      {
        en: 'Even an objectively +EV decision loses frequently in the short run. If you get all-in as a 60% favorite 10 times, you will lose 4+ times roughly 62% of the time—and occasionally lose 7 or 8 in a row purely from variance! Because every freshly shuffled deck is statistically independent of prior hands, neither a cold streak nor a hot streak changes the odds of the next hand.',
        'zh-CN': '即便客观上是正 EV 的好决策，短期内也经常输掉底池。如果你以 60% 胜率全下 10 次，输掉 4 次及以上的概率高达约 62%，甚至纯粹因为波动而连输 7–8 次！由于每手洗牌后的牌堆彼此统计独立，连胜或连败都不会改变下一手牌的概率。',
      },
      {
        en: 'Emotional tilt—frustration after bad beats or overconfidence after heaters—degrades your 6-step decision loop. Healthy risk literacy means: (1) judging sessions by decision quality, never short-term chip results; (2) stepping away when emotions interfere with clear reasoning; (3) never chasing losses; and (4) recognizing that play-chip drills do not translate into real-money profit guarantees.',
        'zh-CN': '情绪上头（遭遇爆冷后的沮丧或连胜后的膨胀）会直接破坏你的六步决策循环。健康的风险认知包括：（1）以决策质量而非短期筹码输赢复盘；（2）情绪波动时果断暂停休息；（3）绝不追损；（4）牢记教学模拟筹码表现不等于真钱盈利保证。',
      },
    ],
    workedExample: {
      id: 'R01-WE-1',
      title: {
        en: 'Worked Example: Independence After 5 Consecutive Coin-Flip Losses',
        'zh-CN': '示例：连续输掉 5 次跑马后的独立性检验',
      },
      setup: {
        en: 'A learner lost 5 all-ins in a row as a 55% favorite. On hand 6, they get all-in as a 55% favorite again.',
        'zh-CN': '一名学习者以 55% 胜率连续输掉 5 次全下。第 6 手再次以 55% 胜率全下。',
      },
      walkthrough: [
        { en: '1. Probability of winning hand 6 is STILL exactly 55%—the deck has no memory of hands 1–5.', 'zh-CN': '1. 第 6 手获胜概率依然严格是 55%——牌堆对前 5 手没有任何记忆。' },
        { en: '2. Feeling frustrated and shoving a 25% underdog hand on hand 7 “to get even” turns variance into real −EV mistakes.', 'zh-CN': '2. 若因焦躁在第 7 手用 25% 劣势牌全下“想回本”，就会把正常波动变成真实的负 EV 错误。' },
      ],
      takeaway: {
        en: 'Cards have no memory; control your decision process, not the runout.',
        'zh-CN': '牌堆没有记忆；你能控制的只有决策质量，而非发牌结果。',
      },
    },
    predictionPrompt: {
      id: 'R01-PRED-1',
      prompt: {
        en: 'You lost 4 consecutive hands where you held AA vs. KK all-in preflop (~82% favorite each time). On the 5th time you get AA vs. KK all-in, what is your probability of winning?',
        'zh-CN': '你拿着 AA 对抗 KK 翻前全下（每次约 82% 胜率）已经连输 4 次。第 5 次再次 AA 全下对 KK，你的胜率是多少？',
      },
      options: [
        { id: 'same', label: { en: 'Still ~82% (each properly shuffled hand is statistically independent)', 'zh-CN': '依然约 82%（每次独立洗牌彼此统计独立）' } },
        { id: 'due', label: { en: 'Over 99% because you are mathematically “due” for a win', 'zh-CN': '超过 99%，因为数学上该轮到你赢了' } },
      ],
      correctOptionId: 'same',
      revealExplanation: {
        en: 'Each shuffled hand is independent; believing you are “due” is the Gambler’s Fallacy.',
        'zh-CN': '每次洗牌独立；以为“该轮到自己赢”是典型的赌徒谬误。',
      },
    },
    widgetKind: 'contrast_trainer',
    widgetPresetId: 'r01_variance_tilt',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      rubric({
        itemId: 'R01-RUB-1A',
        moduleId: 'R01',
        objectiveIds: ['R01-O1'],
        scenarioId: 'r01-heater-illusion',
        counterfactualVariantId: 'R01-RUB-1B',
        prompt: {
          en: 'Variant A (Short-Term Heater Illusion): Over 50 practice hands, a learner made three heavily −EV calls (e.g., calling 15% equity needing 35%), got lucky on the river all three times, and finished up +120 BB. How should they evaluate their session?',
          'zh-CN': '变体 A（短期好运错觉）：50 手练习中，学习者做了三次严重负 EV 跟注（需 35% 胜率却只有 15%），但河牌三次侥幸逆转，最终盈利 +120 BB。应如何评估这次练习？',
        },
        assumptions: [
          { en: '50 hands is a tiny sample dominated by runout variance; three −EV decisions were clearly identified.', 'zh-CN': '50 手是极小样本，由短期发牌波动主导；三次决策客观上均为严重负 EV。' },
        ],
        actionOptions: [
          { id: 'flag_leaks', label: { en: 'Review and fix the three −EV calls—winning on lucky rivers does not validate bad decisions', 'zh-CN': '复盘并修正那三次负 EV 跟注——河牌侥幸逆转不代表决策正确' } },
          { id: 'claim_mastery', label: { en: 'Conclude the calls were great because the session ended +120 BB', 'zh-CN': '认为跟注很棒，因为最终赢了 +120 BB' } },
        ],
        acceptedAlternatives: ['flag_leaks'],
        reasoningOptions: [
          { id: 'outcome_blind_heater', label: { en: 'Outcome bias hides real leaks during heaters; 50 hands proves nothing about long-term EV', 'zh-CN': '结果偏差会在好运期掩盖真实漏洞；50 手样本无法证明长期 EV' }, isCoreCriterion: true },
          { id: 'profit_proves_skill', label: { en: 'Any session ending in profit proves every decision was +EV', 'zh-CN': '只要盈利就证明每一步都是正 EV' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['outcome_blind_heater'],
        disqualifyingMisconceptionIds: ['profit_proves_skill'],
        hint: { en: 'Separate decision EV from realized river runouts.', 'zh-CN': '将决策 EV 与河牌发牌结果彻底分离。' },
        feedbackByAction: {
          flag_leaks: { en: 'Correct—catching −EV plays even when you win is the hallmark of disciplined study.', 'zh-CN': '正确——在赢钱时依然能揪出负 EV 漏洞，是理性复盘的核心标志。' },
          claim_mastery: { en: 'Treating +120 BB over 50 lucky hands as proof of good play is pure outcome bias.', 'zh-CN': '把 50 手好运带来的 +120 BB 当成实力证明是典型的结果偏差。' },
        },
        reasoningFeedback: { en: 'Always review decision quality independently of whether you won the pot.', 'zh-CN': '永远脱离底池输赢独立审视决策质量。' },
      }),
      rubric({
        itemId: 'R01-RUB-1B',
        moduleId: 'R01',
        objectiveIds: ['R01-O1', 'R01-O2'],
        scenarioId: 'r01-bad-beat-tilt',
        counterfactualVariantId: 'R01-RUB-1A',
        prompt: {
          en: 'Variant B (Bad-Beat Downswing & Tilt): Over 50 hands, a learner made solid +EV decisions (including getting all-in twice as an 80% favorite) yet lost both runouts and feels angry, tempted to shove marginal hands to “recover the lost chips.” Best response?',
          'zh-CN': '变体 B（遭遇爆冷与上头）：50 手中学习者做出了扎实的正 EV 决策（两次以 80% 胜率全下却均被河牌反超），感到愤怒并想用边缘牌全下“把筹码赢回来”。最佳应对？',
        },
        assumptions: [
          { en: 'Emotional frustration (tilt) is actively impairing rational evaluation.', 'zh-CN': '愤怒情绪（上头）正在干扰理性判断。' },
        ],
        actionOptions: [
          { id: 'pause_reset', label: { en: 'Take a break / stop the session and review hands calmly later—never chase losses on tilt', 'zh-CN': '暂停休息并稍后冷静复盘——绝不在上头时追损' } },
          { id: 'chase_losses', label: { en: 'Play looser and bigger to win the chips back immediately', 'zh-CN': '打得更松更大，立刻把输掉的筹码赢回来' } },
        ],
        acceptedAlternatives: ['pause_reset'],
        reasoningOptions: [
          { id: 'avoid_tilt_chase', label: { en: 'Losing two 80% favorites is normal variance (~4% chance), while chasing losses on tilt creates real self-inflicted −EV leaks', 'zh-CN': '连输两次 80% 优势属正常波动（约 4% 概率），但上头追损会制造真正的负 EV 失误' }, isCoreCriterion: true },
          { id: 'must_recover_now', label: { en: 'Never end a session while down chips; keep playing until even', 'zh-CN': '输着筹码绝不能下桌，必须打回本才停' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['avoid_tilt_chase'],
        disqualifyingMisconceptionIds: ['must_recover_now'],
        hint: { en: 'Does the deck care whether you “need to get even”?', 'zh-CN': '牌堆会在乎你“急着回本”吗？' },
        feedbackByAction: {
          pause_reset: { en: 'Correct—stepping away when tilted protects your decision quality.', 'zh-CN': '正确——察觉上头时果断暂停是保护决策质量的最佳习惯。' },
          chase_losses: { en: 'Chasing losses turns normal variance into compounding −EV errors.', 'zh-CN': '追损会把正常波动放大为雪球般的负 EV 失误。' },
        },
        reasoningFeedback: { en: 'Counterfactual takeaway: both heaters and downswings require the same discipline—judge decisions, not short-term chip totals.', 'zh-CN': '对照结论：无论顺风还是逆风，都需要同一种纪律——评价决策质量，而非短期筹码数字。' },
      }),
      rubric({
        itemId: 'R01-RUB-2',
        moduleId: 'R01',
        objectiveIds: ['R01-O2'],
        scenarioId: 'r01-play-chip-boundary',
        prompt: {
          en: 'A friend finishes TurnRiver’s fundamentals with 95% quiz accuracy and says “Now I can quit my job and guarantee steady monthly poker income.” What is the most accurate risk-literate response?',
          'zh-CN': '一位朋友以 95% 正确率完成基础课程后说：“我现在可以辞职靠打牌稳赚月收入了。”最符合风险认知的回应是什么？',
        },
        assumptions: [
          { en: 'Play-chip educational quizzes measure conceptual understanding, not live/online real-money profitability after rake, variance, and stronger opposition.', 'zh-CN': '虚拟筹码测验衡量的是概念理解，不等于扣除抽水、波动与更强对手后的真钱盈利保证。' },
        ],
        actionOptions: [
          { id: 'realistic_risk', label: { en: 'No—fundamentals teach sound reasoning, but poker involves heavy variance, rake, and no guaranteed income', 'zh-CN': '不行——课程培养理性决策框架，但扑克存在巨大波动与抽水，没有任何稳赚保证' } },
          { id: 'guarantee_profit', label: { en: 'Yes—95% on play-chip quizzes guarantees steady real-money profit', 'zh-CN': '可以——虚拟筹码测验 95% 就能保证真钱稳定盈利' } },
        ],
        acceptedAlternatives: ['realistic_risk'],
        reasoningOptions: [
          { id: 'no_profit_guarantee', label: { en: 'Play chips are not real money; real games involve variance, rake, emotional pressure, and zero profit guarantees', 'zh-CN': '教学筹码不等于真钱；真实牌局存在波动、抽水与心理压力，绝无稳赚承诺' }, isCoreCriterion: true },
          { id: 'quizzes_equal_income', label: { en: 'High quiz scores eliminate statistical variance', 'zh-CN': '高测验分数可以消除统计波动' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['no_profit_guarantee'],
        disqualifyingMisconceptionIds: ['quizzes_equal_income'],
        hint: { en: 'Recall our core safety rule: play chips ≠ money, and no course can guarantee profit.', 'zh-CN': '回想核心原则：虚拟筹码非真钱、无稳赚公式。' },
        feedbackByAction: {
          realistic_risk: { en: 'Correct—honest risk literacy is essential to responsible poker education.', 'zh-CN': '正确——诚实的风险认知是负责任扑克教育的基石。' },
          guarantee_profit: { en: 'No curriculum or strategy can guarantee real-money poker income.', 'zh-CN': '没有任何课程或策略能保证真钱扑克盈利。' },
        },
        reasoningFeedback: { en: 'Education builds clear thinking and risk awareness—never guaranteed profit.', 'zh-CN': '教学旨在建立理性思维与风险意识，绝非稳赚承诺。' },
      }),
    ],
  },
];
