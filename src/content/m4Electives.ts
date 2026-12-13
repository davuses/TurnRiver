import type { ShippedModuleContent } from './types';

/**
 * Milestone 4 Optional Electives (SPEC_V2 §5.1, §8.1):
 *   - A01: Tournament & ICM Bridge (mixed: exact ICM/ante + counterfactual bubble rubric)
 *   - A02: Equilibrium & Solver Bridge (rubric + 5-Archetype HUD contrast widget)
 *   - A03: Deep Hand Review (rubric + Deterministic Hand Replayer with OHH v1.4.9 codec)
 *
 * All items are strictly scoped to optional M4 electives and NEVER leak into M1-M3 core grading.
 */
export const M4_ELECTIVE_MODULES: readonly ShippedModuleContent[] = [
  {
    moduleId: 'A01',
    version: '2.0.0-m4',
    objectives: [
      {
        id: 'A01-OBJ-1',
        label: {
          en: 'Distinguish Chip EV from Prize-Pool Equity (ICM) and explain diminishing marginal chip value',
          'zh-CN': '区分筹码 EV 与奖金池权益 (ICM)，并解释筹码边际价值递减原理',
        },
      },
      {
        id: 'A01-OBJ-2',
        label: {
          en: 'Adjust calling and shoving thresholds under tournament bubble pressure, antes, and dead-button rules',
          'zh-CN': '在锦标赛泡沫压力、前注与死按钮规则下正确调整跟注与全下门槛',
        },
      },
    ],
    assumptions: [
      {
        en: 'ICM (Malmuth-Harville) approximates prize equity from stack proportions assuming equal skill and ignoring future blind positions.',
        'zh-CN': 'ICM（Malmuth-Harville 模型）根据筹码占比估算奖金权益，假设玩家水平相同且忽略未来盲注位置差异。',
      },
      {
        en: 'Unlike 100 BB cash games (where 1 chip = constant value and you can rebuy), tournament elimination ends all future prize equity.',
        'zh-CN': '与 100 BB 现金桌（筹码价值恒定且可随时补码）不同，锦标赛一旦出局即失去全部后续奖金权益。',
      },
    ],
    failureModes: [
      {
        en: 'Applying cash-game chip-EV call odds (e.g., calling a 50% flip for your tournament life) on a steep payout bubble.',
        'zh-CN': '在陡峭的奖励圈泡沫阶段直接套用现金桌筹码 EV 跟注赔率（例如为 50% 跑马押上锦标赛生命）。',
      },
      {
        en: 'Treating ICM as only meaning "play tight" — big stacks actually gain leverage to apply wider pressure against medium stacks.',
        'zh-CN': '误以为 ICM 只意味着“打得更紧”——实际上深码玩家反而获得了向中码施加更宽压力的筹码杠杆。',
      },
    ],
    explanation: [
      {
        en: 'In cash games, doubling your stack doubles its dollar value. In a multi-place tournament, your first chips are worth far more than your last chips: you can never win more than 1st place, so every extra chip you win adds less prize equity than losing those same chips costs.',
        'zh-CN': '在现金桌中，筹码翻倍意味着价值翻倍。但在多人奖励圈锦标赛中，你保命的底仓筹码远比额外赢来的筹码值钱：你最多只能拿第一名，因此赢下等量筹码带来的奖金增值小于输掉等量筹码造成的损失。',
      },
      {
        en: 'Tournaments also introduce escalating blinds, big-blind antes (expanding the dead money preflop), short effective stacks (10–30 BB), and the Dead-Button rule so every player pays blinds fairly even after eliminations.',
        'zh-CN': '锦标赛还引入了不断上涨的盲注、大盲前注（扩大翻前死钱）、较短的有效后手（10–30 BB）以及死按钮规则（确保有人出局时没人能跳过盲注）。',
      },
    ],
    workedExample: {
      id: 'A01-WE-1',
      title: {
        en: 'Exact 3-Player ICM Bubble: [6,000 / 2,000 / 2,000] for [$60 / $40 / $0]',
        'zh-CN': '精确三人 ICM 泡沫算例：[6,000 / 2,000 / 2,000] 争夺 [$60 / $40 / $0]',
      },
      setup: {
        en: 'Three players remain; top 2 get paid ($60 for 1st, $40 for 2nd, $0 for 3rd). Total chips = 10,000. P1 holds 6,000 (60% of chips); P2 and P3 each hold 2,000 (20% each).',
        'zh-CN': '场上剩 3 人，前 2 名进钱圈（冠军 $60、亚军 $40、季军 $0）。总筹码 10,000：P1 持 6,000（60%），P2 和 P3 各持 2,000（各 20%）。',
      },
      walkthrough: [
        {
          en: '1. P1 finishes 1st with prob 60% ($36) and 2nd with prob 0.2×(6/8) + 0.2×(6/8) = 30% ($12) → Total ICM equity = $48.00 (48% of prize pool, NOT 60%!).',
          'zh-CN': '1. P1 夺冠概率 60%（$36），亚军概率 0.2×(6/8) + 0.2×(6/8) = 30%（$12）→ 总 ICM 权益 = $48.00（占奖池 48%，而非 60%！）。',
        },
        {
          en: '2. P2 and P3 each own $26.00 of prize equity despite holding only 20% of the chips ($48 + $26 + $26 = $100).',
          'zh-CN': '2. P2 和 P3 虽然各自只有 20% 筹码，却各拥有 $26.00 的奖金权益（$48 + $26 + $26 = $100）。',
        },
        {
          en: '3. If P2 doubles through P1 to [4,000 / 4,000 / 2,000], P2 rises from $26.00 to $38.67 (+$12.67), whereas busting loses $26.00. A 50% chip-neutral flip is deeply -EV in prize money!',
          'zh-CN': '3. 若 P2 与 P1 跑马翻倍变为 [4,000 / 4,000 / 2,000]，P2 权益从 $26.00 升至 $38.67（+$12.67），但出局会损失 $26.00。50% 胜率的“筹码保本跑马”在奖金 EV 上严重亏损！',
        },
      ],
      takeaway: {
        en: 'Risk premium on the bubble means calling off your stack requires substantially more equity than raw chip pot odds suggest.',
        'zh-CN': '泡沫期的风险溢价意味着：押上全部筹码跟注所需的胜率远高于单纯的筹码底池赔率。',
      },
    },
    predictionPrompt: {
      id: 'A01-PRED-1',
      prompt: {
        en: 'In the 3-player bubble above ([6,000 / 2,000 / 2,000], payouts $60 / $40 / $0), why is P1’s prize equity $48 instead of $60?',
        'zh-CN': '在上述三人泡沫局（[6,000 / 2,000 / 2,000]，奖金 $60 / $40 / $0）中，为什么 P1 拥有 60% 筹码，奖金权益却只有 $48 而非 $60？',
      },
      options: [
        {
          id: 'a',
          label: {
            en: 'Because 1st place is capped at $60, while 2nd place still pays $40—chips exhibit diminishing marginal prize value',
            'zh-CN': '因为冠军奖金上限是 $60 而亚军仍有 $40，筹码的奖金边际价值递减',
          },
        },
        {
          id: 'b',
          label: {
            en: 'Because tournament rake automatically removes 20% of the big stack',
            'zh-CN': '因为锦标赛抽水会自动扣除深码玩家 20% 的筹码',
          },
        },
      ],
      correctOptionId: 'a',
      revealExplanation: {
        en: 'Even if P1 wins 100% of the chips, P1 can win at most $60 (not $100). Thus 60% of the chips yields $48 (48%) of the prize pool under ICM.',
        'zh-CN': '即便 P1 赢得全部筹码，最多也只能拿走 $60 冠军奖金（而非 $100）。因此 60% 筹码在 ICM 下只对应 $48（48%）奖金权益。',
      },
    },
    widgetKind: 'contrast_trainer',
    widgetPresetId: 'a01_icm_bubble_pressure',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'A01-EX-1',
        moduleId: 'A01',
        objectiveIds: ['A01-OBJ-1'],
        fixtureId: 'FIX-A01-ICM-3WAY',
        prompt: {
          en: 'Three players remain with stacks [6,000 / 2,000 / 2,000] (10,000 total) and payouts [$60 / $40 / $0]. What is the exact Malmuth-Harville ICM prize equity of the 6,000-chip leader?',
          'zh-CN': '三人泡沫局筹码为 [6,000 / 2,000 / 2,000]（总计 10,000），奖金为 [$60 / $40 / $0]。领跑者（6,000 筹码）的精确 Malmuth-Harville ICM 奖金权益是多少？',
        },
        hint: {
          en: 'Compute P(1st)×$60 + P(2nd)×$40 = 0.6×60 + [0.2×(6/8) + 0.2×(6/8)]×40.',
          'zh-CN': '计算 P(第1名)×$60 + P(第2名)×$40 = 0.6×60 + [0.2×(6/8) + 0.2×(6/8)]×40。',
        },
        inputType: 'choice',
        options: [
          { id: '48', label: { en: '$48.00 (48% of prize pool)', 'zh-CN': '$48.00（占奖池 48%）' } },
          { id: '60', label: { en: '$60.00 (60% of prize pool)', 'zh-CN': '$60.00（占奖池 60%）' } },
          { id: '36', label: { en: '$36.00 (36% of prize pool)', 'zh-CN': '$36.00（占奖池 36%）' } },
        ],
        expectedOptionId: '48',
        criticalTags: ['ICM_CHIP_VS_PRIZE'],
        feedbackByError: {
          '60': {
            en: 'Chip proportion (60%) equals prize equity ONLY in winner-take-all or cash games. With a $40 2nd prize, P1’s exact ICM equity is $48.00.',
            'zh-CN': '筹码占比等于奖金占比仅在“赢者通吃”或现金桌成立。存在 $40 亚军奖金时，P1 的精确 ICM 权益是 $48.00。',
          },
          default: {
            en: 'P(1st)=0.60 → $36; P(2nd)=0.30 → $12; total = $48.00.',
            'zh-CN': '夺冠期望 0.60×60=$36，亚军期望 0.30×40=$12，合计 $48.00。',
          },
        },
        correctFeedback: {
          en: 'Exact! $36 (1st) + $12 (2nd) = $48.00—clearly illustrating diminishing marginal value of tournament chips.',
          'zh-CN': '完全正确！$36（夺冠期望）+ $12（亚军期望）= $48.00，直观展示了锦标赛筹码的边际价值递减。',
        },
      },
      {
        kind: 'exact',
        itemId: 'A01-EX-2',
        moduleId: 'A01',
        objectiveIds: ['A01-OBJ-2'],
        fixtureId: 'FIX-A01-BUBBLE-REQ-EQ',
        prompt: {
          en: 'On the bubble, calling an all-in yields +$12.67 in prize equity if you win, or -$26.00 if you bust. What minimum win probability do you need to break even in prize EV?',
          'zh-CN': '泡沫期全下跟注：赢则奖金权益 +$12.67，输则出局 -$26.00。你在奖金 EV 上至少需要多少胜率才能打平？',
        },
        hint: {
          en: 'Set e × 12.67 − (1 − e) × 26.00 = 0 → e = 26.00 / (26.00 + 12.67).',
          'zh-CN': '令 e × 12.67 − (1 − e) × 26.00 = 0 → e = 26.00 / (26.00 + 12.67)。',
        },
        inputType: 'choice',
        options: [
          { id: '50', label: { en: '50.0% (chip-neutral)', 'zh-CN': '50.0%（筹码保本）' } },
          { id: '67', label: { en: '~67.2% (26 / 38.67)', 'zh-CN': '约 67.2%（26 / 38.67）' } },
          { id: '33', label: { en: '~32.8% (12.67 / 38.67)', 'zh-CN': '约 32.8%（12.67 / 38.67）' } },
        ],
        expectedOptionId: '67',
        criticalTags: ['ICM_BUBBLE_EQUITY'],
        feedbackByError: {
          '50': {
            en: '50% breaks even in chips, NOT in prize dollars! Because losing costs $26 while winning gains only $12.67, you need 26 / 38.67 ≈ 67.2%.',
            'zh-CN': '50% 只是筹码保本，不是奖金保本！因为输掉亏 $26 而赢下仅赚 $12.67，你需要 26 / 38.67 ≈ 67.2% 胜率。',
          },
          default: {
            en: 'Break-even win rate is Loss / (Gain + Loss) = 26.00 / (12.67 + 26.00) ≈ 67.2%.',
            'zh-CN': '盈亏平衡胜率为 损失 / (收益 + 损失) = 26.00 / (12.67 + 26.00) ≈ 67.2%。',
          },
        },
        correctFeedback: {
          en: 'Correct! That +17.2 percentage point gap above 50% is the bubble risk premium.',
          'zh-CN': '正确！高出 50% 的这 +17.2 个百分点正是泡沫风险溢价。',
        },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'A01-REM-1',
        moduleId: 'A01',
        objectiveIds: ['A01-OBJ-1'],
        fixtureId: 'FIX-A01-REM-ICM',
        isRemediationPool: true,
        prompt: {
          en: 'Fresh Check: In a 3-player winner-take-all ($100 / $0 / $0) vs. a 2-place payout ($60 / $40 / $0), in which format does a 60% chip stack equal 60% of the prize pool?',
          'zh-CN': '刷新复测：在三人赢者通吃（$100 / $0 / $0）与前二名分奖（$60 / $40 / $0）中，哪种赛制下 60% 筹码恰好等于 60% 奖池权益？',
        },
        hint: {
          en: 'Check when 1st place is the only paid spot.',
          'zh-CN': '思考何时只有第一名能拿奖金。',
        },
        inputType: 'choice',
        options: [
          { id: 'wta', label: { en: 'Winner-take-all ($100 / $0 / $0) only', 'zh-CN': '仅在赢者通吃（$100 / $0 / $0）赛制' } },
          { id: 'both', label: { en: 'Both formats equally', 'zh-CN': '两种赛制都一样' } },
        ],
        expectedOptionId: 'wta',
        criticalTags: ['ICM_CHIP_VS_PRIZE'],
        feedbackByError: {
          default: {
            en: 'Chip EV equals Prize EV only in cash games or winner-take-all payouts; multi-place payouts create ICM risk premiums.',
            'zh-CN': '仅现金桌或赢者通吃赛制中筹码 EV 等于奖金 EV；多人奖励圈会产生 ICM 风险溢价。',
          },
        },
        correctFeedback: {
          en: 'Cleared! Multi-place payouts are what separate Chip EV from Prize EV.',
          'zh-CN': '已清除误区！多人奖励结构正是造成筹码 EV 与奖金 EV 分离的根源。',
        },
      },
      {
        kind: 'exact',
        itemId: 'A01-REM-2',
        moduleId: 'A01',
        objectiveIds: ['A01-OBJ-2'],
        fixtureId: 'FIX-A01-REM-BUBBLE',
        isRemediationPool: true,
        prompt: {
          en: 'Fresh Check: If busting loses $20 in ICM equity while doubling gains $10, what minimum win probability breaks even?',
          'zh-CN': '刷新复测：若出局损失 $20 ICM 权益而翻倍仅增 $10，至少需要多少胜率才能在奖金 EV 上打平？',
        },
        hint: {
          en: 'Loss / (Gain + Loss) = 20 / (10 + 20).',
          'zh-CN': '损失 / (收益 + 损失) = 20 / (10 + 20)。',
        },
        inputType: 'choice',
        options: [
          { id: '667', label: { en: '66.7% (20 / 30)', 'zh-CN': '66.7%（20 / 30）' } },
          { id: '500', label: { en: '50.0%', 'zh-CN': '50.0%' } },
        ],
        expectedOptionId: '667',
        criticalTags: ['ICM_BUBBLE_EQUITY'],
        feedbackByError: {
          default: {
            en: '20 / (10 + 20) = 66.7% win probability is required.',
            'zh-CN': '需要 20 / (10 + 20) = 66.7% 的胜率。',
          },
        },
        correctFeedback: {
          en: 'Cleared! You accurately applied the ICM risk-premium formula.',
          'zh-CN': '已清除误区！你准确应用了 ICM 风险溢价公式。',
        },
      },
    ],
    rubricItems: [
      {
        kind: 'rubric',
        itemId: 'A01-RUB-1A',
        moduleId: 'A01',
        objectiveIds: ['A01-OBJ-1', 'A01-OBJ-2'],
        scenarioId: 'A01-SCEN-CASH',
        counterfactualVariantId: 'A01-RUB-1B',
        reviewStatus: 'author_verified',
        cards: { hero: ['Ah', 'Jd'] },
        prompt: {
          en: 'Variant A (Cash Game, 15 BB effective): BTN (wide 45% shove range) shoves 15 BB; you are in BB with AJo. You need ~47% equity to call profitably in chips. How should you evaluate this spot?',
          'zh-CN': '对照 A（现金桌，15 BB 有效后手）：BTN 以宽至 45% 的范围全下 15 BB，你在 BB 持 AJo，筹码底池赔率仅需约 47% 胜率。你应如何决策？',
        },
        assumptions: [
          {
            en: 'Cash game: 1 chip has constant dollar value; no payout bubble.',
            'zh-CN': '现金桌：每枚筹码价值恒定，无奖金泡沫压力。',
          },
        ],
        actionOptions: [
          { id: 'call_cash', label: { en: 'Call (+Chip EV = +Prize EV)', 'zh-CN': '跟注（+筹码 EV = +实际 EV）' } },
          { id: 'fold_cash', label: { en: 'Fold to preserve stack', 'zh-CN': '弃牌保命' } },
        ],
        acceptedAlternatives: ['call_cash'],
        reasoningOptions: [
          {
            id: 'cash_linear',
            label: {
              en: 'In cash games chip value is linear, and AJo comfortably exceeds 47% equity vs. a wide 45% shove range',
              'zh-CN': '现金桌筹码价值线性，AJo 对抗 45% 宽全下范围远超 47% 胜率门槛',
            },
            isCoreCriterion: true,
          },
          {
            id: 'fear_bust_cash',
            label: {
              en: 'Never risk your stack in a cash game without pocket Aces',
              'zh-CN': '现金桌没有 AA 绝不能全下冒险',
            },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
        ],
        requiredReasoningIds: ['cash_linear'],
        disqualifyingMisconceptionIds: ['fear_bust_cash'],
        hint: {
          en: 'Compare linear cash chip EV against AJo equity vs. a wide BTN shove.',
          'zh-CN': '在现金桌线性价值下对比 AJo 对宽全下范围的胜率。',
        },
        feedbackByAction: {
          call_cash: {
            en: 'Correct! Without ICM pressure, AJo is a clear +EV call against a wide 15 BB button shove.',
            'zh-CN': '正确！没有 ICM 压力时，AJo 面对 15 BB 按钮位宽全下是明显的正 EV 跟注。',
          },
          default: {
            en: 'Folding AJo here in a cash game gives up substantial positive EV because there is no bubble risk premium.',
            'zh-CN': '在没有泡沫风险溢价的现金桌弃掉 AJo 会白白放弃大量正期望值。',
          },
        },
        reasoningFeedback: {
          en: 'In cash games, Chip EV = Dollar EV; compare this directly to Variant B on the tournament bubble.',
          'zh-CN': '现金桌中筹码 EV 等于实际价值；请将其与对照 B 的锦标赛泡沫局直接对比。',
        },
      },
      {
        kind: 'rubric',
        itemId: 'A01-RUB-1B',
        moduleId: 'A01',
        objectiveIds: ['A01-OBJ-1', 'A01-OBJ-2'],
        scenarioId: 'A01-SCEN-BUBBLE',
        counterfactualVariantId: 'A01-RUB-1A',
        reviewStatus: 'author_verified',
        cards: { hero: ['Ah', 'Jd'] },
        prompt: {
          en: 'Variant B (Tournament Stone Bubble — same AJo, same 15 BB!): Chip leader (60 BB) shoves from BTN; another player has only 2 BB and is about to blind out. Calling requires ~66% equity under ICM. How does your decision change?',
          'zh-CN': '对照 B（锦标赛钱圈纯泡沫 —— 同样是 AJo 与 15 BB！）：深码领跑者（60 BB）从 BTN 全下，桌上另有一名仅剩 2 BB 的极短码即将被盲注吃光。ICM 下跟注需约 66% 胜率。决策如何变化？',
        },
        assumptions: [
          {
            en: 'Stone bubble with a 2 BB micro-stack seated elsewhere; busting forfeits a near-guaranteed min-cash.',
            'zh-CN': '钱圈纯泡沫且他位存在 2 BB 极短码；此刻出局将丧失几乎板上钉钉的最低奖金。',
          },
        ],
        actionOptions: [
          { id: 'fold_bubble', label: { en: 'Fold (ICM risk premium overrides chip EV)', 'zh-CN': '弃牌（ICM 风险溢价压倒筹码 EV）' } },
          { id: 'call_bubble', label: { en: 'Call because chip pot odds are 47%', 'zh-CN': '跟注，因为筹码底池赔率只要 47%' } },
        ],
        acceptedAlternatives: ['fold_bubble'],
        reasoningOptions: [
          {
            id: 'icm_overrides',
            label: {
              en: 'Busting before the 2 BB micro-stack destroys huge prize equity, so AJo fails the ~66% ICM call threshold',
              'zh-CN': '在 2 BB 极短码之前出局会损失巨大奖金权益，AJo 无法满足约 66% 的 ICM 跟注门槛',
            },
            isCoreCriterion: true,
          },
          {
            id: 'ignore_icm',
            label: {
              en: 'Cash-game pot odds always apply identically in tournaments',
              'zh-CN': '现金桌底池赔率在锦标赛中永远完全一样',
            },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
        ],
        requiredReasoningIds: ['icm_overrides'],
        disqualifyingMisconceptionIds: ['ignore_icm'],
        hint: {
          en: 'Notice the 2 BB micro-stack and the ~66% ICM equity requirement.',
          'zh-CN': '注意桌上 2 BB 的极短码以及约 66% 的 ICM 胜率要求。',
        },
        feedbackByAction: {
          fold_bubble: {
            en: 'Spot on! Identical cards and stack depth, completely opposite optimal action due to tournament ICM risk premium.',
            'zh-CN': '精准！完全相同的手牌与筹码深度，因锦标赛 ICM 风险溢价而得出截然相反的最优动作。',
          },
          default: {
            en: 'Calling off 15 BB with a 2 BB micro-stack on the bubble is a classic ICM punt—even when +Chip EV.',
            'zh-CN': '在有 2 BB 极短码的纯泡沫局全下接战是典型的 ICM 灾难——即便筹码 EV 为正。',
          },
        },
        reasoningFeedback: {
          en: 'Always verify whether Chip EV equals Prize EV before importing cash-game ranges into a tournament.',
          'zh-CN': '将现金桌范围套用到锦标赛前，务必先确认筹码 EV 是否等于奖金 EV。',
        },
      },
    ],
  },
  {
    moduleId: 'A02',
    version: '2.0.0-m4',
    objectives: [
      {
        id: 'A02-OBJ-1',
        label: {
          en: 'Explain Nash equilibrium, mixed strategies, and exploitability vs. exploitative adjustments',
          'zh-CN': '解释纳什均衡、混合策略、可剥削度，以及均衡与剥削式调整的权衡',
        },
      },
      {
        id: 'A02-OBJ-2',
        label: {
          en: 'State the strict assumptions and failure modes of MDF (Minimum Defense Frequency) and solver outputs',
          'zh-CN': '明确最小防守频率 (MDF) 与求解器输出的严格前提和失效场景',
        },
      },
    ],
    assumptions: [
      {
        en: 'MDF = P_prior / (P_prior + B) strictly describes a terminal polarized river toy model where the defender holds pure bluff-catchers.',
        'zh-CN': 'MDF = P_prior / (P_prior + B) 严格适用于终局河牌极化玩具模型（防守方仅持纯抓诈唬牌）。',
      },
      {
        en: 'Solver outputs are valid ONLY for their exact input tree (ranges, stack depth, rake, bet sizes); changing the opponent pool changes the highest-EV counter-strategy.',
        'zh-CN': '求解器输出仅在精确匹配的输入树（范围、后手、抽水、尺度）下有效；当对手池严重偏离均衡时，最高 EV 的应对是针对性剥削。',
      },
    ],
    failureModes: [
      {
        en: 'Blindly defending MDF on the river against an under-bluffing Nit (paying off pure value ranges).',
        'zh-CN': '面对严重缺乏诈唬的岩石型对手 (Nit) 盲目按 MDF 防守河牌（白白支付纯价值范围）。',
      },
      {
        en: 'Applying river MDF to multiway pots or flop c-bets where equity realization, position, and future streets break the toy model.',
        'zh-CN': '将河牌 MDF 生搬硬套到多人底池或翻牌 C-Bet，忽略了胜率实现、位置与后续街下注。',
      },
    ],
    explanation: [
      {
        en: 'An equilibrium (GTO) strategy minimizes your own exploitability so no opponent can profit by deviating against you. When two actions have identical EV at equilibrium, a solver mixes them at specific frequencies (a mixed strategy) to keep the opponent indifferent.',
        'zh-CN': '均衡（GTO）策略的核心目标是最小化自身可剥削度，使任何对手都无法通过偏离来占你便宜。当同一手牌两种动作在均衡下 EV 相等时，求解器会按特定频率混合执行（混合策略），使对手处于无差异状态。',
      },
      {
        en: 'However, equilibrium is a defensive baseline, not always the highest-EV strategy against imbalanced opponents. Use the 5-Archetype HUD Lab below to observe how Nit, Calling Station, TAG, LAG, and Maniac diverge—and notice how tiny samples (<40 hands) can disguise a player’s true tendencies!',
        'zh-CN': '但均衡只是防御基线，面对严重失衡的对手时未必是最高 EV 策略。使用下方的五类原型 HUD 实验室，观察岩石型、跟注站、紧凶、松凶与狂野型的统计差异——并留意小样本（<40 手）如何掩盖真实倾向！',
      },
    ],
    workedExample: {
      id: 'A02-WE-1',
      title: {
        en: 'River Pot-Sized Bet: MDF = 50% vs. Exploitative Over-Folding',
        'zh-CN': '河牌满池下注：MDF = 50% 对比 剥削式过度弃牌',
      },
      setup: {
        en: 'River pot is 100 BB. Villain bets 100 BB (full pot) with a polarized range. Pure bluff break-even α = 100 / 200 = 50%, so MDF = 1 − α = 50%.',
        'zh-CN': '河牌底池 100 BB，对手下注 100 BB（满池）。纯诈唬盈亏平衡点 α = 100 / 200 = 50%，因此 MDF = 1 − α = 50%。',
      },
      walkthrough: [
        {
          en: '1. Against a solver-balanced opponent (2 value combos per 1 bluff combo = 33.3% bluffs), calling a bluff-catcher breaks even (EV = 0), and defending 50% prevents Villain from profiting with any-two-card bluffs.',
          'zh-CN': '1. 对抗均衡对手（2 份价值配 1 份诈唬 = 33.3% 诈唬）时，抓诈唬跟注 EV = 0；防守 50% 可阻止对手用任意空气无限诈唬。',
        },
        {
          en: '2. Now suppose Villain is a Nit who only bluffs 5% of the time here. Calling a bluff-catcher now has EV = 0.05×200 − 0.95×100 = −85 BB!',
          'zh-CN': '2. 现在假设对手是此处仅诈唬 5% 的岩石型玩家。抓诈唬跟注的 EV 变为 0.05×200 − 0.95×100 = −85 BB！',
        },
        {
          en: '3. Against a known under-bluffer, folding 100% of pure bluff-catchers (violating MDF) beats defending 50%—you only lose if Villain notices and starts over-bluffing.',
          'zh-CN': '3. 面对已知严重少诈唬的对手，弃掉全部纯抓诈唬牌（主动打破 MDF）远胜盲目防守 50%——只有在对手察觉并反制过度诈唬时你才会被剥削。',
        },
      ],
      takeaway: {
        en: 'Use MDF to understand equilibrium pressure, never as a rigid obligation to pay off under-bluffing ranges.',
        'zh-CN': '用 MDF 理解均衡压力，但绝不要将其当成向纯价值范围买单的死板义务。',
      },
    },
    predictionPrompt: {
      id: 'A02-PRED-1',
      prompt: {
        en: 'Why does a solver sometimes bet 60% and check 40% with the exact same hand in equilibrium?',
        'zh-CN': '为什么求解器在均衡状态下有时会对完全相同的手牌采取 60% 下注、40% 过牌的混合策略？',
      },
      options: [
        {
          id: 'a',
          label: {
            en: 'Both actions have equal EV at equilibrium, and mixing preserves range balance so neither line is exploitable',
            'zh-CN': '两种动作在均衡下 EV 相等，混合频率可以保护两条线路的范围平衡，避免被对手剥削',
          },
        },
        {
          id: 'b',
          label: {
            en: 'Because the solver cannot tell which card is higher',
            'zh-CN': '因为求解器无法判断哪张牌更大',
          },
        },
      ],
      correctOptionId: 'a',
      revealExplanation: {
        en: 'At a Nash equilibrium, mixed actions share the same EV; mixing keeps both your betting and checking ranges protected against counter-exploitation.',
        'zh-CN': '在纳什均衡中，被混合的动作拥有相同的 EV；按比例混合能同时保护你的下注范围与过牌范围不被针对。',
      },
    },
    widgetKind: 'archetype_hud',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      {
        kind: 'rubric',
        itemId: 'A02-RUB-1A',
        moduleId: 'A02',
        objectiveIds: ['A02-OBJ-1', 'A02-OBJ-2'],
        scenarioId: 'A02-SCEN-MDF-BALANCED',
        counterfactualVariantId: 'A02-RUB-1B',
        reviewStatus: 'author_verified',
        cards: { hero: ['Ks', 'Qc'], board: ['Kd', '8h', '4s', '2c', '7d'] },
        prompt: {
          en: 'Variant A: River pot 100 BB. A sharp, balanced opponent bets 100 BB (full pot) with a polarized range (2 value : 1 bluff). You hold KQo (strong bluff-catcher with no flush-miss blockers). What is the best framework here?',
          'zh-CN': '对照 A：河牌底池 100 BB，一位敏锐且均衡的对手以极化范围（2 价值 : 1 诈唬）下注满池 100 BB。你持 KQo（强抓诈唬牌）。此处最合理的思路是什么？',
        },
        assumptions: [
          {
            en: 'Opponent is assumed balanced (33.3% bluffs at pot size) and capable of punishing over-folding.',
            'zh-CN': '假设对手范围均衡（满池尺度含 33.3% 诈唬）且会惩罚过度弃牌。',
          },
        ],
        actionOptions: [
          { id: 'call_top_bc', label: { en: 'Call (defend near top of bluff-catchers toward MDF)', 'zh-CN': '跟注（用靠前的抓诈唬牌防守以维持均衡压力）' } },
          { id: 'fold_always', label: { en: 'Always fold all one-pair hands on the river', 'zh-CN': '河牌永远弃掉所有单对' } },
        ],
        acceptedAlternatives: ['call_top_bc'],
        reasoningOptions: [
          {
            id: 'balanced_mdf',
            label: {
              en: 'Against a balanced opponent who bluffs at equilibrium frequency, defending strong bluff-catchers prevents auto-profit bluffs',
              'zh-CN': '对抗按均衡频率诈唬的对手时，用强抓诈唬牌防守可防止对手用任意空气自动盈利',
            },
            isCoreCriterion: true,
          },
          {
            id: 'mdf_universal_law',
            label: {
              en: 'You must always defend exact MDF on every street regardless of opponent tendencies',
              'zh-CN': '无论对手倾向如何、无论哪条街，都必须死守精确 MDF',
            },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
        ],
        requiredReasoningIds: ['balanced_mdf'],
        disqualifyingMisconceptionIds: ['mdf_universal_law'],
        hint: {
          en: 'Against a balanced opponent, KQo sits high enough in your bluff-catching range to defend.',
          'zh-CN': '对抗均衡对手时，KQo 在你的抓诈唬范围中排名靠前，适合用于防守。',
        },
        feedbackByAction: {
          call_top_bc: {
            en: 'Correct! Against a balanced river polar range, strong bluff-catchers belong in your defending region.',
            'zh-CN': '正确！对抗均衡河牌极化范围时，强抓诈唬牌应纳入防守区间。',
          },
          default: {
            en: 'Always folding one pair against a sharp balanced opponent lets them print money with every missed draw.',
            'zh-CN': '对抗敏锐的均衡对手总是弃掉单对，会让他们所有错失听牌都自动印钞。',
          },
        },
        reasoningFeedback: {
          en: 'Equilibrium defense matters when the opponent actually bluffs enough—now compare Variant B.',
          'zh-CN': '只有当对手确实有足够诈唬时均衡防守才有意义——接下来对比对照 B。',
        },
      },
      {
        kind: 'rubric',
        itemId: 'A02-RUB-1B',
        moduleId: 'A02',
        objectiveIds: ['A02-OBJ-1', 'A02-OBJ-2'],
        scenarioId: 'A02-SCEN-MDF-NIT',
        counterfactualVariantId: 'A02-RUB-1A',
        reviewStatus: 'author_verified',
        cards: { hero: ['Ks', 'Qc'], board: ['Kd', '8h', '4s', '2c', '7d'] },
        prompt: {
          en: 'Variant B (Same cards & pot!): Now Villain is a verified Nit over 400 hands (VPIP 12%, AF 0.9) who virtually never bluffs a pot-sized river bet. Should you still call to satisfy MDF = 50%?',
          'zh-CN': '对照 B（完全相同的手牌与底池！）：现在对手是 400 手样本确认的岩石型（VPIP 12%，AF 0.9），河牌满池下注几乎从不诈唬。你还要为了满足 MDF = 50% 而跟注吗？',
        },
        assumptions: [
          {
            en: 'Large 400-hand sample confirms extreme under-bluffing; Villain will not adapt to exploit your over-folding.',
            'zh-CN': '400 手较可靠样本确认对手严重少诈唬，且不会反制你的过度弃牌。',
          },
        ],
        actionOptions: [
          { id: 'exploit_fold', label: { en: 'Exploitative Fold (depart from MDF)', 'zh-CN': '剥削式弃牌（主动偏离 MDF）' } },
          { id: 'call_for_mdf', label: { en: 'Call anyway to stay unexploitable', 'zh-CN': '为了不可剥削仍然跟注' } },
        ],
        acceptedAlternatives: ['exploit_fold'],
        reasoningOptions: [
          {
            id: 'underbluff_exploit',
            label: {
              en: 'When Villain under-bluffs far below equilibrium, folding pure bluff-catchers maximizes EV even though it violates MDF',
              'zh-CN': '当对手诈唬频率远低于均衡时，弃掉纯抓诈唬牌能最大化 EV，即便这打破了 MDF',
            },
            isCoreCriterion: true,
          },
          {
            id: 'never_deviate',
            label: {
              en: 'Deviating from GTO is always a mistake even against extreme leaks',
              'zh-CN': '即便面对极端漏洞，偏离 GTO 也永远是错误的',
            },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
        ],
        requiredReasoningIds: ['underbluff_exploit'],
        disqualifyingMisconceptionIds: ['never_deviate'],
        hint: {
          en: 'If Villain bluffs 5% instead of 33%, calling a pot-sized bet is massively -EV.',
          'zh-CN': '如果对手只诈唬 5% 而非 33%，跟注满池下注是巨额负 EV。',
        },
        feedbackByAction: {
          exploit_fold: {
            en: 'Excellent! Equilibrium is a baseline; when reliable evidence shows extreme under-bluffing, exploitative folding wins far more.',
            'zh-CN': '出色！均衡是基准线；当可靠样本显示对手严重缺乏诈唬时，剥削式弃牌收益高得多。',
          },
          default: {
            en: 'Paying off a known Nit to "satisfy MDF" burns EV against a player who will never exploit your folds.',
            'zh-CN': '为了“满足 MDF”向已知岩石型买单，只会白白送钱给一个根本不会反剥削你的对手。',
          },
        },
        reasoningFeedback: {
          en: 'Understanding BOTH equilibrium (Variant A) and targeted exploitation (Variant B) is the bridge to advanced strategy.',
          'zh-CN': '同时理解均衡防守（对照 A）与针对性剥削（对照 B），才是通往进阶策略的桥梁。',
        },
      },
      {
        kind: 'rubric',
        itemId: 'A02-RUB-2',
        moduleId: 'A02',
        objectiveIds: ['A02-OBJ-1', 'A02-OBJ-2'],
        scenarioId: 'A02-SCEN-SOLVER-PROVENANCE',
        reviewStatus: 'author_verified',
        prompt: {
          en: 'You see a solver chart claiming "Bet 33% is +0.02 BB better than Check", with a Monte Carlo standard error of ±0.04 BB and solved for 100 BB rake-free HU—while your game is 6-max 40 BB with rake. How should you interpret this?',
          'zh-CN': '你看到一张求解器图表声称“下注 33% 比过牌高 +0.02 BB”，但其蒙特卡洛标准误为 ±0.04 BB，且求解前提是 100 BB 无抽水单挑——而你的牌局是 40 BB 6 人带抽水桌。你该如何解读？',
        },
        assumptions: [
          {
            en: 'Evaluating solver provenance, exact node match, and confidence intervals.',
            'zh-CN': '评估求解器出处、精确节点匹配以及置信区间。',
          },
        ],
        actionOptions: [
          { id: 'treat_inconclusive', label: { en: 'Treat as inconclusive / mismatched node (do not copy blindly)', 'zh-CN': '视为结论未定且节点不匹配（切勿盲目照搬）' } },
          { id: 'copy_blindly', label: { en: 'Always bet 33% because the chart says +0.02 BB', 'zh-CN': '永远下注 33%，因为图表写了 +0.02 BB' } },
        ],
        acceptedAlternatives: ['treat_inconclusive'],
        reasoningOptions: [
          {
            id: 'ci_and_mismatch',
            label: {
              en: 'Both overlapping confidence intervals (±0.04 > 0.02) and mismatched stack/rake/player-count assumptions invalidate treating +0.02 as a strict rule',
              'zh-CN': '置信区间重叠（±0.04 > 0.02）以及后手/抽水/人数假设不匹配，意味着不能将 +0.02 当成刚性法则',
            },
            isCoreCriterion: true,
          },
          {
            id: 'any_solver_exact',
            label: {
              en: 'Any solver output transfers universally to every stack depth and format',
              'zh-CN': '任何求解器输出都可以无条件套用到所有筹码深度和赛制',
            },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
        ],
        requiredReasoningIds: ['ci_and_mismatch'],
        disqualifyingMisconceptionIds: ['any_solver_exact'],
        hint: {
          en: 'Check both the error bar (±0.04 vs 0.02) and the mismatched game parameters.',
          'zh-CN': '同时检查误差棒（±0.04 对比 0.02）以及不匹配的牌局参数。',
        },
        feedbackByAction: {
          treat_inconclusive: {
            en: 'Exact! That is why TurnRiver’s modelEV contract requires exactMatchKey + externally_reviewed provenance + overlapping-CI inconclusive detection.',
            'zh-CN': '精准！这正是 TurnRiver 的 modelEV 契约强制要求精确节点匹配、外部审核出处与重叠置信区间判定为“未定”的原因。',
          },
          default: {
            en: 'A 0.02 BB difference inside a ±0.04 BB error bar on the wrong game tree is statistical noise, not strategic authority.',
            'zh-CN': '在错误的博弈树上、落在 ±0.04 BB 误差范围内的 0.02 BB 差距只是统计噪声，而非策略权威。',
          },
        },
        reasoningFeedback: {
          en: 'Good solver literacy means checking assumptions, node match, and uncertainty before acting on any number.',
          'zh-CN': '良好的求解器素养意味着在采纳任何数字前先核对前提假设、节点匹配度与不确定性。',
        },
      },
    ],
  },
  {
    moduleId: 'A03',
    version: '2.0.0-m4',
    objectives: [
      {
        id: 'A03-OBJ-1',
        label: {
          en: 'Separate observable public evidence from post-hoc inference during annotated hand review',
          'zh-CN': '在批注复盘中严格区分“决策时可见的公开证据”与“事后推断”',
        },
      },
      {
        id: 'A03-OBJ-2',
        label: {
          en: 'Test counterfactual branches and exchange public hand histories responsibly via OHH v1.4.9',
          'zh-CN': '通过反事实分支检验替代路线，并规范使用 OHH v1.4.9 公开牌谱交换格式',
        },
      },
    ],
    assumptions: [
      {
        en: 'Exact deterministic replay uses TurnRiver’s internal replay log (shuffle seed + actions); OHH v1.4.9 is a local public-history exchange format that never fabricates mucked/hidden cards.',
        'zh-CN': '精确确定性回放使用内置回放日志（洗牌种子+动作序列）；OHH v1.4.9 是本地公开牌谱交换格式，绝不捏造盖掉的隐藏底牌。',
      },
    ],
    failureModes: [
      {
        en: 'Reviewing a hand with X-ray turned on from step 0 and convincing yourself "I should have known they had a set" (hindsight bias).',
        'zh-CN': '从第 0 步就开启 X 光看穿对手底牌，事后诸葛亮地认为“我早该知道对手中了暗三”（后见之明偏差）。',
      },
      {
        en: 'Exporting or sharing hand histories that invent hidden opponent cards or assume external `.ohh` files replay bit-identically.',
        'zh-CN': '导出或导入牌谱时臆造未摊牌底牌，或误以为外部 `.ohh` 文件能与内部引擎逐比特完全一致回放。',
      },
    ],
    explanation: [
      {
        en: 'Effective hand review follows a disciplined protocol: (1) scrub the hand strictly in public PlayerObservation mode first—hiding Villain’s cards; (2) write down your range hypothesis and alternative lines (counterfactual branches) at the key decision node; (3) ONLY then toggle Post-Hand X-Ray to compare your range hypothesis against the actual showdown.',
        'zh-CN': '高效手牌复盘需遵循严谨流程：(1) 先在严格公开视角（隐藏对手底牌）下逐步回放；(2) 在关键决策节点写下范围假设与反事实替代路线；(3) 最后再开启复盘 X 光，将你的范围假设与真实摊牌对比。',
      },
      {
        en: 'Use the upgraded Deterministic Hand Replayer below to scrub hands, export valid OHH v1.4.9 public JSON locally, or paste/inspect any OHH v1.4.9 public history without uploading data off your device.',
        'zh-CN': '使用下方升级版确定性手牌回放器：逐步回放牌局、在本地导出标准 OHH v1.4.9 公开 JSON，或粘贴检验任意 OHH v1.4.9 公开牌谱（全部在本地浏览器处理，不上传服务器）。',
      },
    ],
    workedExample: {
      id: 'A03-WE-1',
      title: {
        en: 'Two-Pass Review Protocol: Blind Observation → Counterfactual Branch → X-Ray',
        'zh-CN': '两遍复盘法：盲视角观察 → 反事实分支 → 终局 X 光',
      },
      setup: {
        en: 'You review a hand where you called a river bet with top pair and lost to two pair. Instead of judging by the loss, you step through the turn and river.',
        'zh-CN': '你复盘一手河牌顶对跟注输给两对的牌。你不以输赢论英雄，而是逐步复核转牌与河牌。',
      },
      walkthrough: [
        {
          en: '1. Pass 1 (Blind Observation): Pause on the turn. List only public facts (stack depth, pot size, prior actions, board texture) and write down Villain’s plausible value and bluff combos.',
          'zh-CN': '1. 第一遍（盲视角）：停在转牌，仅列出公开事实（后手、底池、历史动作、牌面结构），写出对手合理的价值与诈唬组合。',
        },
        {
          en: '2. Counterfactual Branch: Ask "If I bet 50% on the turn instead of checking, which worse hands call and which better hands raise?"',
          'zh-CN': '2. 反事实分支：追问“如果我转牌下注 50% 而非过牌，哪些更弱牌会跟注、哪些更强牌会加注？”',
        },
        {
          en: '3. Pass 2 (X-Ray & OHH Export): Reveal showdown cards last. Verify whether Villain’s hand was already inside your Pass-1 range hypothesis, and export OHH v1.4.9 JSON if you want to archive or share the public line.',
          'zh-CN': '3. 第二遍（X 光与 OHH 导出）：最后才揭晓摊牌底牌，检验对手手牌是否原本就在你的第一遍范围假设中；如需归档或分享公开牌谱，可导出 OHH v1.4.9 JSON。',
        },
      ],
      takeaway: {
        en: 'Reviewing blind before enabling X-ray eliminates hindsight bias and improves your range-building skill.',
        'zh-CN': '先盲看复盘再开 X 光，能彻底消除后见之明偏差，真正提升范围构建能力。',
      },
    },
    predictionPrompt: {
      id: 'A03-PRED-1',
      prompt: {
        en: 'When exporting a hand where Villain folded on the turn to OHH v1.4.9 public JSON, what should happen to Villain’s hole cards?',
        'zh-CN': '将一手对手在转牌弃牌的牌局导出为 OHH v1.4.9 公开 JSON 时，对手的底牌应如何处理？',
      },
      options: [
        {
          id: 'a',
          label: {
            en: 'Omit them completely — never leak or fabricate unrevealed/mucked cards',
            'zh-CN': '完全省略 —— 绝不泄露或捏造未摊牌/盖掉的底牌',
          },
        },
        {
          id: 'b',
          label: {
            en: 'Insert the most likely hand Villain probably held',
            'zh-CN': '填入对手最可能拿到的猜测底牌',
          },
        },
      ],
      correctOptionId: 'a',
      revealExplanation: {
        en: 'Public hand history formats must record only revealed facts; hidden/mucked cards are strictly omitted.',
        'zh-CN': '公开牌谱格式只能记录已公开的事实；未摊牌或盖掉的底牌必须严格省略。',
      },
    },
    widgetKind: 'hand_replayer',
    widgetPresetId: 'm2-replay-potodds-02',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      {
        kind: 'rubric',
        itemId: 'A03-RUB-1A',
        moduleId: 'A03',
        objectiveIds: ['A03-OBJ-1'],
        scenarioId: 'A03-SCEN-EVIDENCE-FIRST',
        counterfactualVariantId: 'A03-RUB-1B',
        reviewStatus: 'author_verified',
        prompt: {
          en: 'Variant A: You open a saved hand to review a tough river call. Which review sequence best prevents hindsight bias?',
          'zh-CN': '对照 A：你打开一手存档牌局复盘艰难的河牌跟注。哪种复盘顺序最能防止后见之明偏差？',
        },
        assumptions: [
          {
            en: 'Goal is improving future real-time decisions under imperfect information.',
            'zh-CN': '目标是在不完全信息下提升未来实战决策质量。',
          },
        ],
        actionOptions: [
          { id: 'blind_then_xray', label: { en: 'Scrub in strict PlayerObservation first, form range hypothesis, then toggle X-Ray', 'zh-CN': '先在严格公开视角回放并建立范围假设，最后再开启 X 光' } },
          { id: 'xray_step0', label: { en: 'Turn on X-Ray at step 0 so you know what Villain has while reviewing', 'zh-CN': '从第 0 步就开启 X 光，看着对手底牌复盘' } },
        ],
        acceptedAlternatives: ['blind_then_xray'],
        reasoningOptions: [
          {
            id: 'separate_evidence',
            label: {
              en: 'Evaluating the decision using only information knowable at the time separates decision quality from realized outcomes',
              'zh-CN': '仅用决策当下可见的信息评估选择，才能把决策质量与既成结果分离开来',
            },
            isCoreCriterion: true,
          },
          {
            id: 'knowing_cards_helps',
            label: {
              en: 'Seeing Villain’s exact cards from preflop makes your river decision analysis more accurate',
              'zh-CN': '从翻前就知道对手精确底牌会让河牌决策分析更准确',
            },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
        ],
        requiredReasoningIds: ['separate_evidence'],
        disqualifyingMisconceptionIds: ['knowing_cards_helps'],
        hint: {
          en: 'At the table you never see Villain’s cards before calling—your review should replicate that constraint first.',
          'zh-CN': '实战跟注前你看不到对手底牌——复盘应先还原这一信息约束。',
        },
        feedbackByAction: {
          blind_then_xray: {
            en: 'Correct! Blind-first review trains the exact range-narrowing skill you actually use at the table.',
            'zh-CN': '正确！先盲看复盘才能训练实战中真正用到的范围缩窄能力。',
          },
          default: {
            en: 'Starting with X-ray contaminates your entire street-by-street range estimate with hindsight bias.',
            'zh-CN': '一开始就开 X 光会让后见之明偏差污染你整条街的范围估计。',
          },
        },
        reasoningFeedback: {
          en: 'Keep public evidence and post-hand reveals strictly separated.',
          'zh-CN': '严格区分公开证据与事后揭晓的底牌信息。',
        },
      },
      {
        kind: 'rubric',
        itemId: 'A03-RUB-1B',
        moduleId: 'A03',
        objectiveIds: ['A03-OBJ-1', 'A03-OBJ-2'],
        scenarioId: 'A03-SCEN-COUNTERFACTUAL-BRANCH',
        counterfactualVariantId: 'A03-RUB-1A',
        reviewStatus: 'author_verified',
        prompt: {
          en: 'Variant B: After completing Pass 1 of your review, you notice you checked back the turn and faced a tough river jam. How should you test a counterfactual branch ("What if I bet turn instead?")?',
          'zh-CN': '对照 B：完成第一遍盲看复盘后，你发现自己转牌随后过牌导致河牌面对艰难全下。你应如何检验反事实分支（“如果我转牌下注会怎样？”）？',
        },
        assumptions: [
          {
            en: 'Testing an unplayed alternative line without fabricating opponent hole cards.',
            'zh-CN': '在不臆造对手底牌的前提下检验未发生的替代路线。',
          },
        ],
        actionOptions: [
          { id: 'compare_ranges', label: { en: 'Model how Villain’s entire turn range responds (folds/calls/raises) and how river SPR changes', 'zh-CN': '推演对手整个转牌范围的应对（弃牌/跟注/加注）以及河牌 SPR 的变化' } },
          { id: 'assume_folds', label: { en: 'Assume Villain would have folded their exact two-pair hand', 'zh-CN': '直接假设对手会弃掉那手两对' } },
        ],
        acceptedAlternatives: ['compare_ranges'],
        reasoningOptions: [
          {
            id: 'range_response',
            label: {
              en: 'Counterfactual lines must be evaluated against Villain’s full plausible range, not a single convenient hand',
              'zh-CN': '反事实分支必须针对对手完整的合理范围来评估，而非针对某一张凑巧的手牌',
            },
            isCoreCriterion: true,
          },
          {
            id: 'single_hand_wish',
            label: {
              en: 'If a bet would have beaten the one hand Villain showed, it is automatically better',
              'zh-CN': '只要下注能赢下对手摊出的那一手牌，就必然是更好的路线',
            },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
        ],
        requiredReasoningIds: ['range_response'],
        disqualifyingMisconceptionIds: ['single_hand_wish'],
        hint: {
          en: 'Compare alternative lines across ranges, pot geometry, and future playability.',
          'zh-CN': '从对手整个范围、底池几何与后续可玩性角度对比替代路线。',
        },
        feedbackByAction: {
          compare_ranges: {
            en: 'Great! Range-level counterfactual branching turns every reviewed hand into transferable strategic insight.',
            'zh-CN': '很棒！基于范围的反事实分支推演能把每一手复盘都转化为可迁移的策略洞察。',
          },
          default: {
            en: 'Optimizing against a single revealed hand is overfitting, not sound hand review.',
            'zh-CN': '只针对对手摊出的那一手牌事后优化属于过拟合，不是科学的复盘。',
          },
        },
        reasoningFeedback: {
          en: 'Always test counterfactual branches against ranges and stack geometry.',
          'zh-CN': '务必针对范围与筹码底池比检验反事实分支。',
        },
      },
      {
        kind: 'rubric',
        itemId: 'A03-RUB-2',
        moduleId: 'A03',
        objectiveIds: ['A03-OBJ-2'],
        scenarioId: 'A03-SCEN-OHH-CONTRACT',
        reviewStatus: 'author_verified',
        prompt: {
          en: 'You import an external `.ohh` (OHH v1.4.9) file into TurnRiver’s local inspector. Which statement accurately describes what OHH guarantees?',
          'zh-CN': '你将一份外部 `.ohh`（OHH v1.4.9）文件导入 TurnRiver 本地检验器。哪项陈述准确描述了 OHH 的保证边界？',
        },
        assumptions: [
          {
            en: 'Local-only public hand-history exchange (no hidden cards or server uploads).',
            'zh-CN': '仅限本地的公开牌谱交换（不包含盖牌底牌，也不会上传服务器）。',
          },
        ],
        actionOptions: [
          { id: 'public_exchange_only', label: { en: 'Standardized local public-history summary; never fabricates mucked cards or claims bit-identical internal seed replay', 'zh-CN': '标准化的本地公开牌谱摘要；绝不捏造盖牌底牌，也不宣称与内部种子回放逐比特一致' } },
          { id: 'reconstruct_deck', label: { en: 'Automatically reconstructs the exact undealt deck order and folded opponent cards', 'zh-CN': '自动还原未发出牌堆的精确顺序以及所有弃牌对手的底牌' } },
        ],
        acceptedAlternatives: ['public_exchange_only'],
        reasoningOptions: [
          {
            id: 'honest_codec',
            label: {
              en: 'OHH is a public-history interchange format; bit-identical replay requires TurnRiver’s internal replay log with the original deck seed',
              'zh-CN': 'OHH 是公开牌谱交换格式；逐比特确定性回放需要带原始洗牌种子的内置回放日志',
            },
            isCoreCriterion: true,
          },
          {
            id: 'magic_deck',
            label: {
              en: 'Any JSON hand history contains hidden shuffle seeds for the entire deck',
              'zh-CN': '任何 JSON 牌谱都包含整副牌的隐藏随机种子',
            },
            isCoreCriterion: false,
            isDisqualifyingMisconception: true,
          },
        ],
        requiredReasoningIds: ['honest_codec'],
        disqualifyingMisconceptionIds: ['magic_deck'],
        hint: {
          en: 'Distinguish TurnRiver’s internal replay log (seed + actions) from OHH v1.4.9 (public interchange).',
          'zh-CN': '区分内置回放日志（种子+动作）与 OHH v1.4.9（公开交换格式）。',
        },
        feedbackByAction: {
          public_exchange_only: {
            en: 'Spot on! Keeping the internal replay log and OHH v1.4.9 clearly separated preserves both determinism and epistemic honesty.',
            'zh-CN': '完全正确！将内置回放日志与 OHH v1.4.9 职责分离，既保障了确定性回放又坚守了信息诚实原则。',
          },
          default: {
            en: 'External OHH files contain only public actions and revealed cards—never undealt decks or mucked hole cards.',
            'zh-CN': '外部 OHH 文件仅包含公开动作与已摊牌底牌，绝不包含未发牌堆或已盖底牌。',
          },
        },
        reasoningFeedback: {
          en: 'Use the internal replay log for deterministic engine replay and OHH v1.4.9 for local public-history exchange.',
          'zh-CN': '用内置回放日志进行引擎确定性回放，用 OHH v1.4.9 进行本地公开牌谱交换。',
        },
      },
    ],
  },
];
