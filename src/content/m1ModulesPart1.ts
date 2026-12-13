import type { ShippedModuleContent } from './types';
import { CURRICULUM_VERSION } from './curriculumRegistry';

export const M1_MODULES_PART1: readonly ShippedModuleContent[] = [
  // =========================================================================
  // R01-intro: Onboarding — Play Chips & Outcome Bias
  // =========================================================================
  {
    moduleId: 'R01-intro',
    version: CURRICULUM_VERSION,
    objectives: [
      {
        id: 'R01-intro.play-chips',
        label: {
          en: 'Distinguish educational play chips from real money and guaranteed profit',
          'zh-CN': '明确区分教学虚拟筹码与真实金钱，理解扑克没有稳赚保证',
        },
      },
      {
        id: 'R01-intro.outcome-bias',
        label: {
          en: 'Separate decision quality from single-hand outcome (avoid outcome bias)',
          'zh-CN': '将决策质量与单手输赢结果分离（避免结果偏差）',
        },
      },
      {
        id: 'R01-intro.baseline-scope',
        label: {
          en: 'Recognize that our 6-player practice table is a teaching baseline, not universal poker law',
          'zh-CN': '理解本课程的 6 人练习桌是教学默认基准，而非所有牌局的统一规则',
        },
      },
    ],
    assumptions: [
      {
        en: 'TurnRiver uses zero-value play chips exclusively for skill practice — never real-money wagering.',
        'zh-CN': 'TurnRiver 仅使用无现实价值的虚拟教学筹码进行练习，不涉及任何真钱博弈。',
      },
      {
        en: 'Default examples use a 6-player practice table with 100-big-blind starting stacks, standard blinds, and no extra table fees.',
        'zh-CN': '默认示例采用 6 人练习桌、100 个大盲起始筹码、标准盲注、无额外前注或抽水。',
      },
    ],
    failureModes: [
      {
        en: 'Assuming a winning hand proves your decision was correct (results-oriented thinking).',
        'zh-CN': '因为赢下了某一手牌就认为当时的操作一定正确（结果导向思维）。',
      },
      {
        en: 'Treating play-chip chip totals as a measure of real-world skill or guaranteed profit.',
        'zh-CN': '把虚拟筹码盈亏当作真实盈利保证或唯一水平指标。',
      },
    ],
    explanation: [
      {
        en: 'Poker is a game of hidden information and probability. Even the best possible decision will still lose sometimes when an unlucky card appears.',
        'zh-CN': '德州扑克是不完全信息下的概率决策游戏。即使是最合理的决策，在单手牌中也经常会因为发牌波动而输掉底池。',
      },
      {
        en: 'In TurnRiver, every drill grades your decision using ONLY the public information visible when you act — never by whether you got lucky on the last card.',
        'zh-CN': '在 TurnRiver 中，所有评分只依据你做决策时可见的公开信息，绝不会因为你最后一张牌撞大运或遭遇爆冷而改变评价。',
      },
    ],
    workedExample: {
      id: 'we-r01-intro',
      title: {
        en: 'Worked Example: Good Call That Loses vs. Bad Call That Wins',
        'zh-CN': '示范案例：输掉的好跟注 vs. 赢下的坏跟注',
      },
      setup: {
        en: 'All chips are in the middle with one card left to come. You have an 80% chance to win, and your opponent has only 20%. The last card happens to be one of your opponent’s lucky cards, and you lose the pot.',
        'zh-CN': '所有筹码都已投入底池，只剩最后一张公共牌未发。你有 80% 胜率，对手只有 20%。最后一张牌恰好发出对手需要的牌，你输掉了底池。',
      },
      walkthrough: [
        {
          en: '1. Check what was knowable at decision time: putting chips in as an 80% favorite is strongly profitable in the long run.',
          'zh-CN': '1. 检查决策时可知信息：以 80% 胜率投入筹码在长期期望上大幅盈利。',
        },
        {
          en: '2. Observe the outcome: a 20% event happens 1 in every 5 times — losing here is normal luck swing, not a mistake.',
          'zh-CN': '2. 观察结果：20% 的小概率平均每 5 次就会发生 1 次，输掉这一手属于正常波动，而非操作失误。',
        },
      ],
      takeaway: {
        en: 'Evaluate decisions by process and information available at the time, never by hindsight.',
        'zh-CN': '评价决策要看当时的信息与逻辑，绝不能事后诸葛亮。',
      },
    },
    predictionPrompt: {
      id: 'pred-r01-intro',
      prompt: {
        en: 'A player calls a bet needing a 45% chance to win while holding only an 18% chance, then hits a lucky last card to win. How should a coach grade that call?',
        'zh-CN': '某玩家在需要 45% 胜率时仅凭 18% 胜率跟注，结果最后一张牌奇迹中牌赢池。教练应如何评价这次跟注？',
      },
      options: [
        { id: 'good', label: { en: 'Good decision — they won the pot', 'zh-CN': '好决策——因为赢下了底池' } },
        { id: 'bad', label: { en: 'Bad decision — their chance to win was far too low for the price, regardless of the lucky last card', 'zh-CN': '坏决策——胜率远低于跟注所需价格，幸运结果不改变决策质量' } },
      ],
      correctOptionId: 'bad',
      revealExplanation: {
        en: 'Correct! Winning 18% of the time when you need 45% loses chips rapidly over time. Crediting the call because of one lucky last card is textbook Outcome Bias.',
        'zh-CN': '正确！需要 45% 胜率却只有 18% 胜率，长期必亏。因单次好运而肯定错误跟注正是典型的结果偏差。',
      },
    },
    widgetKind: 'outcome_contrast',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'r01i-q1',
        moduleId: 'R01-intro',
        objectiveIds: ['R01-intro.outcome-bias'],
        fixtureId: 'r01i-fix-1',
        prompt: {
          en: 'You make a mathematically sound call as a 75% favorite, and lose when the river completes your opponent’s draw. Was your call a mistake?',
          'zh-CN': '你以 75% 胜率做出数学上合理的跟注，但河牌对手完成听牌导致你输池。这次跟注是失误吗？',
        },
        hint: {
          en: 'Ask whether the decision was profitable BEFORE the unseen river card was dealt.',
          'zh-CN': '思考在河牌尚未发出前，这个决策是否长期有利。',
        },
        inputType: 'choice',
        options: [
          { id: 'no', label: { en: 'No — a 75% favorite still loses 1 in 4 times; the decision remains sound', 'zh-CN': '不是——75% 胜率本就会输掉四分之一，决策依然正确' } },
          { id: 'yes', label: { en: 'Yes — losing the pot proves you should have folded', 'zh-CN': '是——输掉底池就说明应该弃牌' } },
        ],
        expectedOptionId: 'no',
        criticalTags: ['OUTCOME_BIAS'],
        feedbackByError: {
          yes: {
            en: 'Outcome bias trap: 75% does not mean 100%. Losing 25% of the time is built into the math and does not make the call wrong.',
            'zh-CN': '结果偏差陷阱：75% 不等于 100%，输掉 25% 是数学常态，不能倒推决策错误。',
          },
          default: {
            en: 'Judge decisions before the river is revealed, not after.',
            'zh-CN': '请依据河牌发出前的已知信息评价决策。',
          },
        },
        correctFeedback: {
          en: 'Exactly right — separating decision quality from short-term variance is the foundation of learning poker.',
          'zh-CN': '完全正确——把决策质量与短期波动分开，是学习扑克的第一块基石。',
        },
      },
      {
        kind: 'exact',
        itemId: 'r01i-q2',
        moduleId: 'R01-intro',
        objectiveIds: ['R01-intro.play-chips'],
        fixtureId: 'r01i-fix-2',
        prompt: {
          en: 'Which statement accurately describes the play chips used in TurnRiver?',
          'zh-CN': '关于 TurnRiver 中使用的筹码，哪项描述是准确的？',
        },
        hint: {
          en: 'TurnRiver is a free educational platform with zero real-money wagering.',
          'zh-CN': 'TurnRiver 是免费教育工具，不含任何真钱博弈。',
        },
        inputType: 'choice',
        options: [
          { id: 'edu', label: { en: 'They are zero-value educational units for learning rules and reasoning, not real money or guaranteed profit', 'zh-CN': '它们是无现实价值的教学单位，用于练习规则与推理，不代表真实金钱或稳赚保证' } },
          { id: 'cash', label: { en: 'Winning play chips here guarantees profit in real-money games', 'zh-CN': '在这里赢取虚拟筹码就能保证在真钱牌局中盈利' } },
        ],
        expectedOptionId: 'edu',
        criticalTags: ['PLAY_CHIPS_LITERACY'],
        feedbackByError: {
          cash: {
            en: 'Play-chip results never guarantee real-money profit, and TurnRiver does not offer real-money play or cash conversion.',
            'zh-CN': '虚拟筹码成绩绝不构成真钱盈利保证，本平台亦不提供真钱博弈或兑换。',
          },
          default: {
            en: 'Remember: play chips are strictly educational units.',
            'zh-CN': '请记住：虚拟筹码仅用于教学练习。',
          },
        },
        correctFeedback: {
          en: 'Correct — skill is measured by independent reasoning and transfer, never play-chip totals.',
          'zh-CN': '正确——学习成效看独立推理与迁移能力，而不是虚拟筹码总数。',
        },
      },
      {
        kind: 'exact',
        itemId: 'r01i-q3',
        moduleId: 'R01-intro',
        objectiveIds: ['R01-intro.outcome-bias'],
        fixtureId: 'r01i-fix-3',
        prompt: {
          en: 'Why must a poker drill grader ignore future undealt cards when scoring your turn decision?',
          'zh-CN': '为什么训练评分器在评价你的转牌决策时，必须忽略尚未发出的河牌？',
        },
        hint: {
          en: 'Did you know what the river card would be when you clicked Call or Fold?',
          'zh-CN': '在你按下跟注或弃牌的那一刻，你知道河牌会发什么吗？',
        },
        inputType: 'choice',
        options: [
          { id: 'info', label: { en: 'Because undealt cards are unknowable at decision time; grading on them rewards luck instead of sound reasoning', 'zh-CN': '因为未发出的牌在决策时不可知；按结果评分只会奖励运气而非正确推理' } },
          { id: 'speed', label: { en: 'Only to make the app load faster', 'zh-CN': '只是为了让网页加载更快' } },
        ],
        expectedOptionId: 'info',
        criticalTags: ['OUTCOME_BIAS'],
        feedbackByError: {
          default: {
            en: 'Sound grading is outcome-blind because you can only act on information available at decision time.',
            'zh-CN': '科学评分必须结果盲测，因为决策时只能依赖当下可见信息。',
          },
        },
        correctFeedback: {
          en: 'Spot on — outcome-blind grading prevents hindsight bias.',
          'zh-CN': '非常准确——结果盲测评分能彻底杜绝后见之明偏差。',
        },
      },
      {
        kind: 'exact',
        itemId: 'r01i-q4',
        moduleId: 'R01-intro',
        objectiveIds: ['R01-intro.baseline-scope'],
        fixtureId: 'r01i-fix-4',
        prompt: {
          en: 'TurnRiver’s default lessons use a 6-player practice table with 100 big blinds and no extra fees. What does this mean?',
          'zh-CN': 'TurnRiver 默认课程采用 6 人练习桌、100 个大盲起始筹码、无额外抽水或前注。这意味着什么？',
        },
        hint: {
          en: 'Do tournaments and 9-player live games always have the same rules and stack sizes?',
          'zh-CN': '锦标赛和 9 人线下桌的规则与筹码深度总是与 6 人练习桌相同吗？',
        },
        inputType: 'choice',
        options: [
          { id: 'baseline', label: { en: 'It is a clear teaching baseline — other formats (tournaments, extra fees, short stacks) change strategy', 'zh-CN': '这是明确声明的教学基线——其他赛制（锦标赛、前注、短码）会改变策略调整' } },
          { id: 'universal', label: { en: 'Every poker game worldwide uses 6 seats and 100 big blinds', 'zh-CN': '全世界所有扑克牌局都是 6 人、100 个大盲' } },
        ],
        expectedOptionId: 'baseline',
        criticalTags: [],
        feedbackByError: {
          default: {
            en: '6-max 100 BB cash is a clean teaching baseline, not a universal law for all poker formats.',
            'zh-CN': '6 人 100 BB 现金桌只是清晰的教学基线，并非所有扑克赛制的统一规则。',
          },
        },
        correctFeedback: {
          en: 'Correct — always note the format assumptions behind any poker example.',
          'zh-CN': '正确——分析任何扑克示例时都要先看清赛制前提。',
        },
      },
      {
        kind: 'exact',
        itemId: 'r01i-q5',
        moduleId: 'R01-intro',
        objectiveIds: ['R01-intro.play-chips'],
        fixtureId: 'r01i-fix-5',
        prompt: {
          en: 'What is the real measure of mastery in this learning studio?',
          'zh-CN': '在这个学习工作室中，真正衡量掌握程度的标准是什么？',
        },
        hint: {
          en: 'Think about independent transfer vs. streaks or play-chip counts.',
          'zh-CN': '对比“独立迁移推理能力”与“连胜/筹码总数”。',
        },
        inputType: 'choice',
        options: [
          { id: 'transfer', label: { en: 'Independent, unhinted reasoning that transfers accurately to unseen hands', 'zh-CN': '在无提示条件下，能将正确推理迁移到未见过的新手牌' } },
          { id: 'streak', label: { en: 'Logging in daily to keep a streak counter alive', 'zh-CN': '每天打卡维持连胜天数' } },
        ],
        expectedOptionId: 'transfer',
        criticalTags: [],
        feedbackByError: {
          default: {
            en: 'Mastery is measured by unhinted reasoning on novel hands, not streaks or session duration.',
            'zh-CN': '掌握度由无提示新题的独立推理检验，而非打卡连胜或在线时长。',
          },
        },
        correctFeedback: {
          en: 'Right — transfer to unseen hands proves you truly understand the rule or concept.',
          'zh-CN': '正确——能在陌生手牌中独立做对，才算真正掌握。',
        },
      },
      {
        kind: 'exact',
        itemId: 'r01i-q6',
        moduleId: 'R01-intro',
        objectiveIds: ['R01-intro.outcome-bias'],
        fixtureId: 'r01i-fix-6',
        prompt: {
          en: 'Two learners make the exact same fold decision on the last card against an opponent’s bet. Learner A’s opponent happened to be bluffing; Learner B’s opponent had the strongest possible hand. Before cards are shown, whose decision was better?',
          'zh-CN': '两位学习者在完全相同的公开局面下都在最后一张牌选择了弃牌。事后发现 A 的对手在诈唬，B 的对手拿了当前最强的牌。在亮牌前，谁的决策更好？',
        },
        hint: {
          en: 'Both learners had identical public information before the opponent showed.',
          'zh-CN': '在对手亮牌前，两位学习者看到的公开信息完全一致。',
        },
        inputType: 'choice',
        options: [
          { id: 'same', label: { en: 'Identical decision quality — both acted on the exact same public information', 'zh-CN': '决策质量完全相同——两人面对的是完全一致的公开信息' } },
          { id: 'b', label: { en: 'Learner B made a better decision because their opponent turned out to have the strongest hand', 'zh-CN': 'B 的决策更好，因为事后证明对手拿了最强的牌' } },
        ],
        expectedOptionId: 'same',
        criticalTags: ['OUTCOME_BIAS'],
        feedbackByError: {
          default: {
            en: 'Identical information + identical action = identical decision quality. Hidden cards revealed afterward cannot retroactively change how good the decision was.',
            'zh-CN': '信息相同且动作相同，决策质量必然相同。事后亮出的隐藏底牌不能倒推决策优劣。',
          },
        },
        correctFeedback: {
          en: 'Exactly! That is the core of outcome-blind poker thinking.',
          'zh-CN': '完全正确！这就是结果盲测思维的核心。',
        },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'r01i-rem-1',
        moduleId: 'R01-intro',
        objectiveIds: ['R01-intro.outcome-bias'],
        fixtureId: 'r01i-rem-fix-1',
        isRemediationPool: true,
        prompt: {
          en: '[Fresh Check] You fold a weak draw facing a huge bet that gave you terrible odds. The next card off the deck would have completed your draw. Does that mean folding was wrong?',
          'zh-CN': '[新题复测] 你面对极差赔率的超池下注弃掉了弱听牌，结果下一张牌恰好能让你成牌。这说明你弃牌错了吗？',
        },
        hint: {
          en: 'You could not see the next card when folding.',
          'zh-CN': '弃牌时你无法预知下一张牌。',
        },
        inputType: 'choice',
        options: [
          { id: 'no', label: { en: 'No — the fold was still right based on the odds available at decision time', 'zh-CN': '没有错——依据决策时的赔率，弃牌依然是正确选择' } },
          { id: 'yes', label: { en: 'Yes — seeing the card afterward proves you should have called', 'zh-CN': '错了——事后看到会中牌说明当初应该跟注' } },
        ],
        expectedOptionId: 'no',
        criticalTags: ['OUTCOME_BIAS'],
        feedbackByError: {
          default: {
            en: 'Never let a hindsight card override the odds you faced when deciding.',
            'zh-CN': '不要让事后看到的牌推翻决策当时的数学依据。',
          },
        },
        correctFeedback: {
          en: 'Great recovery — you cleared the Outcome Bias check!',
          'zh-CN': '很棒的纠正——你已通过结果偏差复测！',
        },
      },
      {
        kind: 'exact',
        itemId: 'r01i-rem-2',
        moduleId: 'R01-intro',
        objectiveIds: ['R01-intro.play-chips'],
        fixtureId: 'r01i-rem-fix-2',
        isRemediationPool: true,
        prompt: {
          en: '[Fresh Check] True or false: Play-chip practice here involves zero real-money wagering and makes no promise of financial profit.',
          'zh-CN': '[新题复测] 判断：本平台的虚拟筹码练习不涉及真钱博弈，也不承诺任何财务盈利。',
        },
        hint: {
          en: 'Recall TurnRiver’s educational contract.',
          'zh-CN': '回顾 TurnRiver 的纯教育定位。',
        },
        inputType: 'choice',
        options: [
          { id: 'true', label: { en: 'True', 'zh-CN': '正确' } },
          { id: 'false', label: { en: 'False', 'zh-CN': '错误' } },
        ],
        expectedOptionId: 'true',
        criticalTags: ['PLAY_CHIPS_LITERACY'],
        feedbackByError: {
          default: {
            en: 'TurnRiver is strictly play-chip and educational, with zero real-money stakes or profit promises.',
            'zh-CN': 'TurnRiver 严格限定为虚拟筹码教育工具，无真钱博弈与盈利承诺。',
          },
        },
        correctFeedback: {
          en: 'Cleared! Play-chip literacy check passed.',
          'zh-CN': '已通过筹码认知复测！',
        },
      },
    ],
  },

  // =========================================================================
  // F01: Cards, Pot & Objective
  // =========================================================================
  {
    moduleId: 'F01',
    version: CURRICULUM_VERSION,
    objectives: [
      {
        id: 'F01.deck-structure',
        label: {
          en: 'Identify the 52-card deck structure (13 ranks × 4 equal suits)',
          'zh-CN': '掌握 52 张牌组结构（13 种点数 × 4 种平等花色）',
        },
      },
      {
        id: 'F01.private-vs-public',
        label: {
          en: 'Distinguish private hole cards, shared community cards, and hidden deck cards',
          'zh-CN': '区分私人底牌、共享公共牌与未发暗牌',
        },
      },
      {
        id: 'F01.winning-paths',
        label: {
          en: 'Identify the two legal ways to win a pot (showdown or sole survivor)',
          'zh-CN': '掌握赢得底池的两种合法途径（摊牌获胜或唯一留存）',
        },
      },
    ],
    assumptions: [
      {
        en: 'Standard 52-card deck with no jokers; all four suits (♠ ♥ ♦ ♣) have identical ranking.',
        'zh-CN': '标准 52 张无大小王扑克牌；四种花色（♠ ♥ ♦ ♣）大小完全平等。',
      },
    ],
    failureModes: [
      {
        en: 'Assuming Spades beat Hearts or Diamonds (a common myth from other card games).',
        'zh-CN': '误以为黑桃大于红桃或方块（受其他纸牌游戏影响）。',
      },
      {
        en: 'Thinking you must always reach Showdown to win a hand.',
        'zh-CN': '误以为必须打到摊牌亮出大牌才能赢得底池。',
      },
    ],
    explanation: [
      {
        en: 'Texas Hold’em uses one standard 52-card deck: 13 ranks from 2 (lowest) to Ace (highest, and low in A-2-3-4-5), across 4 equally ranked suits.',
        'zh-CN': '德州扑克使用一副 52 张标准牌：13 种点数从 2（最小）到 A（最大，也可在 A-2-3-4-5 中作最小），共 4 种完全平等的花色。',
      },
      {
        en: 'Each seated player receives 2 private hole cards. Up to 5 shared community cards are dealt face-up in the center. You win the pot either by making the best 5-card hand at showdown OR by being the last player left when everyone else folds.',
        'zh-CN': '每位玩家发得 2 张私人底牌，牌桌中央最多发出 5 张共享公共牌。赢得底池只有两种方式：摊牌时凑出最强 5 张牌，或在其余对手全部弃牌后直接收池。',
      },
    ],
    workedExample: {
      id: 'we-f01',
      title: {
        en: 'Worked Example: Winning Without Showdown vs. At Showdown',
        'zh-CN': '示范案例：不摊牌收池 vs. 摊牌比牌',
      },
      setup: {
        en: 'You hold 7♣ 2♦ (a very weak hand) on the Flop. You bet 3 BB and your only opponent folds.',
        'zh-CN': '翻牌圈你手持 7♣ 2♦（很弱的牌），你下注 3 BB，唯一的对手选择了弃牌。',
      },
      cards: { hero: ['7c', '2d'], board: ['As', 'Kd', '9h'] },
      walkthrough: [
        {
          en: '1. Because every opponent folded, you are the sole live survivor in the hand.',
          'zh-CN': '1. 由于所有对手都已弃牌，你是本手牌唯一留存的玩家。',
        },
        {
          en: '2. The hand ends immediately: you win the entire pot without showing your 7♣ 2♦ and without dealing Turn or River.',
          'zh-CN': '2. 手牌立刻结束：你直接赢得全部底池，无需亮出 7♣ 2♦，也不会继续发转牌和河牌。',
        },
      ],
      takeaway: {
        en: 'You never need to reveal your hole cards when everyone else folds.',
        'zh-CN': '当其余对手全部弃牌时，你直接获胜且无需亮牌。',
      },
    },
    predictionPrompt: {
      id: 'pred-f01',
      prompt: {
        en: 'At Showdown on board Q♣ J♦ 9♠ 5♥ 2♣, Player A holds A♠ K♠ and Player B holds A♥ K♦. Both make the exact same Ace-high hand (A-K-Q-J-9). Who wins?',
        'zh-CN': '摊牌时公共牌为 Q♣ J♦ 9♠ 5♥ 2♣，玩家 A 持 A♠ K♠，玩家 B 持 A♥ K♦。双方最佳 5 张牌都是完全相同的 A 高牌（A-K-Q-J-9）。谁获胜？',
      },
      options: [
        { id: 'spades', label: { en: 'Player A — Spades outrank Hearts and Diamonds', 'zh-CN': '玩家 A——黑桃大于红桃和方块' } },
        { id: 'split', label: { en: 'Split pot — suits are strictly equal in Texas Hold’em', 'zh-CN': '平分底池——德州扑克中花色完全平等' } },
      ],
      correctOptionId: 'split',
      revealExplanation: {
        en: 'Correct! Suits never break ties in Texas Hold’em. Identical ranks of different suits split the pot.',
        'zh-CN': '正确！德州扑克中花色永远不用于打破平局，点数相同即平分底池。',
      },
    },
    widgetKind: 'deck_explorer',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'f01-q1',
        moduleId: 'F01',
        objectiveIds: ['F01.deck-structure'],
        fixtureId: 'f01-fix-1',
        prompt: {
          en: 'How many cards of each rank (for example, Kings) exist in a standard Hold’em deck?',
          'zh-CN': '标准德州扑克牌组中，每种点数（例如 K）有几张？',
        },
        hint: { en: 'One card per suit.', 'zh-CN': '每种花色各一张。' },
        inputType: 'choice',
        options: [
          { id: '4', label: { en: '4 (one in each suit: ♠ ♥ ♦ ♣)', 'zh-CN': '4 张（黑桃、红桃、方块、梅花各 1 张）' } },
          { id: '2', label: { en: '2 (one red, one black)', 'zh-CN': '2 张（一红一黑）' } },
          { id: '13', label: { en: '13', 'zh-CN': '13 张' } },
        ],
        expectedOptionId: '4',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'There are 4 suits, so every rank appears exactly 4 times (13 × 4 = 52).', 'zh-CN': '共有 4 种花色，每种点数恰好出现 4 次（13 × 4 = 52）。' },
        },
        correctFeedback: { en: 'Correct: 13 ranks × 4 suits = 52 unique cards.', 'zh-CN': '正确：13 点数 × 4 花色 = 52 张唯一扑克牌。' },
      },
      {
        kind: 'exact',
        itemId: 'f01-q2',
        moduleId: 'F01',
        objectiveIds: ['F01.deck-structure'],
        fixtureId: 'f01-fix-2',
        prompt: {
          en: 'At Showdown on board K♣ 9♦ 6♠ 4♥ 2♣, Player A holds A♠ J♠ and Player B holds A♣ J♥. Both make Ace-high (A-K-J-9-6). What is the result?',
          'zh-CN': '摊牌时公共牌为 K♣ 9♦ 6♠ 4♥ 2♣，玩家 A 持 A♠ J♠，玩家 B 持 A♣ J♥。双方最佳 5 张牌都是 A 高牌（A-K-J-9-6）。结果如何？',
        },
        hint: { en: 'Check whether suit order exists in Hold’em.', 'zh-CN': '回忆德州扑克是否存在花色大小顺序。' },
        inputType: 'choice',
        options: [
          { id: 'split', label: { en: 'Split pot — suits are completely equal', 'zh-CN': '平分底池——花色完全平等' } },
          { id: 'spades', label: { en: 'Player A wins because Spades are the highest suit', 'zh-CN': '玩家 A 胜，因为黑桃是最大花色' } },
        ],
        expectedOptionId: 'split',
        criticalTags: ['SUIT_EQUALITY'],
        feedbackByError: {
          spades: { en: 'In Texas Hold’em, suits never break ties. Spades and Clubs have identical rank.', 'zh-CN': '德州扑克中花色永不决胜，黑桃与梅花完全平等。' },
          default: { en: 'Suits are equal in NLHE.', 'zh-CN': '德州扑克花色平等。' },
        },
        correctFeedback: { en: 'Correct! Identical ranks in different suits always tie.', 'zh-CN': '正确！不同花色的相同点数永远平局。' },
      },
      {
        kind: 'exact',
        itemId: 'f01-q3',
        moduleId: 'F01',
        objectiveIds: ['F01.private-vs-public'],
        fixtureId: 'f01-fix-3',
        prompt: {
          en: 'How many private hole cards is each player dealt at the start of a Hold’em hand?',
          'zh-CN': '每手德州扑克开始时，每位玩家发到几张私人底牌？',
        },
        hint: { en: 'Hold’em uses 2 private cards + up to 5 board cards.', 'zh-CN': '德州扑克是 2 张底牌 + 最多 5 张公共牌。' },
        inputType: 'choice',
        options: [
          { id: '2', label: { en: '2 private hole cards', 'zh-CN': '2 张私人底牌' } },
          { id: '4', label: { en: '4 private hole cards', 'zh-CN': '4 张私人底牌' } },
          { id: '5', label: { en: '5 private hole cards', 'zh-CN': '5 张私人底牌' } },
        ],
        expectedOptionId: '2',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Texas Hold’em deals 2 private hole cards per player (Omaha deals 4).', 'zh-CN': '德州扑克每人发 2 张底牌（奥马哈才发 4 张）。' },
        },
        correctFeedback: { en: 'Correct — 2 private hole cards per player.', 'zh-CN': '正确——每人 2 张私人底牌。' },
      },
      {
        kind: 'exact',
        itemId: 'f01-q4',
        moduleId: 'F01',
        objectiveIds: ['F01.private-vs-public'],
        fixtureId: 'f01-fix-4',
        prompt: {
          en: 'During the Turn, which of the following is PUBLIC information available to every player?',
          'zh-CN': '在转牌圈，以下哪项是对所有玩家都公开的信息？',
        },
        hint: { en: 'Public info includes the board, pot size, stacks, and prior actions.', 'zh-CN': '公开信息包括公共牌、底池、后手与历史动作。' },
        inputType: 'choice',
        options: [
          { id: 'public', label: { en: 'The 4 community cards, current pot, chip stacks, and past actions', 'zh-CN': '4 张公共牌、当前底池、各座位后手与已发生的动作' } },
          { id: 'hidden', label: { en: 'Opponents’ hole cards and the upcoming River card', 'zh-CN': '对手的底牌与尚未发出的河牌' } },
        ],
        expectedOptionId: 'public',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Only the board, pot, stacks, and past actions are public; opponents’ hole cards and the undealt deck are hidden.', 'zh-CN': '只有公共牌、底池、后手与历史动作是公开的；对手底牌和未发牌堆都是隐藏信息。' },
        },
        correctFeedback: { en: 'Correct — distinguishing public vs. hidden information is vital for sound decisions.', 'zh-CN': '正确——分清公开与隐藏信息是理性决策的前提。' },
      },
      {
        kind: 'exact',
        itemId: 'f01-q5',
        moduleId: 'F01',
        objectiveIds: ['F01.winning-paths'],
        fixtureId: 'f01-fix-5',
        prompt: {
          en: 'On the Flop, everyone folds to your bet. Do you need to show your hole cards to win the pot?',
          'zh-CN': '翻牌圈你下注后其余对手全部弃牌。你需要亮出底牌才能赢下底池吗？',
        },
        hint: { en: 'You are the only live player left.', 'zh-CN': '你是唯一未弃牌的玩家。' },
        inputType: 'choice',
        options: [
          { id: 'no', label: { en: 'No — you win the pot immediately without showing your cards', 'zh-CN': '不需要——你直接赢得底池，无需亮牌' } },
          { id: 'yes', label: { en: 'Yes — you must prove you had at least One Pair', 'zh-CN': '需要——必须证明你至少有一对' } },
        ],
        expectedOptionId: 'no',
        criticalTags: ['WINNING_PATHS'],
        feedbackByError: {
          default: { en: 'When all opponents fold, the sole remaining player wins uncontested with no reveal required.', 'zh-CN': '当所有对手弃牌时，唯一留存玩家无条件直接收池，无需亮牌。' },
        },
        correctFeedback: { en: 'Correct — winning uncontested by folds is one of the two core paths to winning a pot.', 'zh-CN': '正确——让对手全部弃牌直接收池，是赢得底池的两大途径之一。' },
      },
      {
        kind: 'exact',
        itemId: 'f01-q6',
        moduleId: 'F01',
        objectiveIds: ['F01.winning-paths'],
        fixtureId: 'f01-fix-6',
        prompt: {
          en: 'If two players reach Showdown after the River betting round completes, how is the winner decided?',
          'zh-CN': '如果两名玩家在河牌下注结束后进入摊牌，如何决出胜者？',
        },
        hint: { en: 'Each player forms a 5-card hand from 7 total cards.', 'zh-CN': '每位玩家从 7 张可用牌中凑出最强 5 张。' },
        inputType: 'choice',
        options: [
          { id: 'best5', label: { en: 'The player who can make the highest-ranking 5-card poker hand from their 2 hole cards + 5 board cards wins', 'zh-CN': '能用自己的 2 张底牌 + 5 张公共牌凑出最强 5 张牌型者获胜' } },
          { id: 'chips', label: { en: 'The player who bet the most chips on the River automatically wins', 'zh-CN': '河牌圈下注最多的人自动获胜' } },
        ],
        expectedOptionId: 'best5',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'At showdown, only the highest-ranking 5-card poker hand matters.', 'zh-CN': '摊牌时只看最强 5 张成牌的牌力高低。' },
        },
        correctFeedback: { en: 'Correct — showdown compares each live player’s best 5-card hand.', 'zh-CN': '正确——摊牌严格比较每位留存玩家的最佳 5 张成牌。' },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'f01-rem-1',
        moduleId: 'F01',
        objectiveIds: ['F01.deck-structure'],
        fixtureId: 'f01-rem-fix-1',
        isRemediationPool: true,
        prompt: {
          en: '[Fresh Check] Comparing two separate hands, does a King-high Diamond Flush (K♦ Q♦ 9♦ 5♦ 2♦) rank higher than a King-high Club Flush (K♣ Q♣ 9♣ 5♣ 2♣)?',
          'zh-CN': '[新题复测] 比较两手独立的牌：点数完全相同（K-Q-9-5-2）的方块同花会比梅花同花牌力更高吗？',
        },
        hint: { en: 'Suits are equal in Hold’em.', 'zh-CN': '德州扑克花色完全平等。' },
        inputType: 'choice',
        options: [
          { id: 'no', label: { en: 'No — both hands have identical strength because suits are equal', 'zh-CN': '不会——花色完全平等，两手牌牌力完全相同' } },
          { id: 'yes', label: { en: 'Yes — Diamonds beat Clubs', 'zh-CN': '会——方块大于梅花' } },
        ],
        expectedOptionId: 'no',
        criticalTags: ['SUIT_EQUALITY'],
        feedbackByError: {
          default: { en: 'Suits never break ties in Hold’em.', 'zh-CN': '花色永远不用于打破平局。' },
        },
        correctFeedback: { en: 'Cleared! Suit equality confirmed.', 'zh-CN': '已通过花色平等复测！' },
      },
      {
        kind: 'exact',
        itemId: 'f01-rem-2',
        moduleId: 'F01',
        objectiveIds: ['F01.winning-paths'],
        fixtureId: 'f01-rem-fix-2',
        isRemediationPool: true,
        prompt: {
          en: '[Fresh Check] At the start of a hand, the first player bets 3 chips and all 5 other players fold. What happens to the pot?',
          'zh-CN': '[新题复测] 一手牌开始时，第一位行动的玩家下注 3 枚筹码，其余 5 位玩家全部弃牌。底池归谁？',
        },
        hint: { en: 'Sole survivor wins immediately.', 'zh-CN': '唯一留存者直接获胜。' },
        inputType: 'choice',
        options: [
          { id: 'utg', label: { en: 'That player wins the pot immediately without showing cards or dealing any shared cards', 'zh-CN': '该玩家直接赢得底池，无需亮牌，也不用再发公共牌' } },
          { id: 'flop', label: { en: 'Shared cards must still be dealt to verify they have a pair', 'zh-CN': '仍需发公共牌验证该玩家是否有对子' } },
        ],
        expectedOptionId: 'utg',
        criticalTags: ['WINNING_PATHS'],
        feedbackByError: {
          default: { en: 'When everyone folds, the sole survivor wins immediately.', 'zh-CN': '所有人弃牌后，唯一留存玩家立刻获胜。' },
        },
        correctFeedback: { en: 'Cleared! Winning paths confirmed.', 'zh-CN': '已通过获胜途径复测！' },
      },
    ],
  },

  // =========================================================================
  // F02: Hand Rankings
  // =========================================================================
  {
    moduleId: 'F02',
    version: CURRICULUM_VERSION,
    objectives: [
      {
        id: 'F02.nine-categories',
        label: {
          en: 'Order all 9 structural hand categories accurately (with Royal Flush as top Straight Flush)',
          'zh-CN': '准确排序 9 大结构牌型（并理解皇家同花顺是最大同花顺）',
        },
      },
      {
        id: 'F02.straight-boundaries',
        label: {
          en: 'Apply Ace-low wheel (A-2-3-4-5) and no-wraparound rules',
          'zh-CN': '掌握 A-2-3-4-5 最小顺子及禁止首尾相连规则',
        },
      },
      {
        id: 'F02.tie-breakers',
        label: {
          en: 'Compare hands within the same category (Full House trips first, Flush high card down to 5th)',
          'zh-CN': '正确比较同类牌型大小（葫芦先比三条、同花逐张比到第 5 张）',
        },
      },
    ],
    assumptions: [
      {
        en: 'Poker math uses 9 structural hand categories (High Card through Straight Flush); Royal Flush is the named top 4 of the 40 five-card Straight Flushes.',
        'zh-CN': '引擎与数学采用 9 大结构牌型；皇家同花顺是 40 种同花顺中最大的 4 种。',
      },
    ],
    failureModes: [
      {
        en: 'Ranking a Straight above a Flush, or Two Pair above Three of a Kind.',
        'zh-CN': '误把顺子排在同花之上，或把两对排在三条之上。',
      },
      {
        en: 'Thinking K-A-2-3-4 is a valid Straight, or comparing Full Houses by the pair before the trips.',
        'zh-CN': '误以为 K-A-2-3-4 是顺子，或比葫芦时先比对子而不是三条。',
      },
    ],
    explanation: [
      {
        en: 'From strongest to weakest, the 9 structural categories are: Straight Flush (led by Royal Flush A-K-Q-J-T), Four of a Kind, Full House, Flush, Straight, Three of a Kind, Two Pair, One Pair, and High Card.',
        'zh-CN': '从强到弱，9 大结构牌型依次为：同花顺（最大为皇家同花顺 A-K-Q-J-T）、四条、葫芦、同花、顺子、三条、两对、一对、高牌。',
      },
      {
        en: 'Within a Straight, Ace can play high (T-J-Q-K-A) or low (A-2-3-4-5, the 5-high wheel), but never wraps around (Q-K-A-2-3 is just Ace-high). Within a Full House, the Three-of-a-Kind rank is always compared before the Pair rank.',
        'zh-CN': '顺子中 A 可作最大（T-J-Q-K-A）或最小（A-2-3-4-5，5 高顺），但不可首尾相连（Q-K-A-2-3 只是 A 高牌）。葫芦比较时永远先比三条大小，再比对子。',
      },
    ],
    workedExample: {
      id: 'we-f02',
      title: {
        en: 'Worked Example: Full House Comparison (7s full of Aces vs. 8s full of 2s)',
        'zh-CN': '示范案例：葫芦比大小（777AA vs. 88822）',
      },
      setup: {
        en: 'Player A holds 7-7-7-A-A; Player B holds 8-8-8-2-2. Who wins?',
        'zh-CN': '玩家 A 是 7-7-7-A-A，玩家 B 是 8-8-8-2-2。谁获胜？',
      },
      walkthrough: [
        {
          en: '1. Both hands are Full Houses (category #7).',
          'zh-CN': '1. 双方都是葫芦（同属第 7 档牌型）。',
        },
        {
          en: '2. Compare the Trips portion first: 8-8-8 beats 7-7-7, so the Pair of Aces never even gets compared.',
          'zh-CN': '2. 先比三条部分：888 大于 777，因此不必再比较对子 A 与对子 2。',
        },
      ],
      takeaway: {
        en: 'For Full Houses, always compare Trips first, Pair second.',
        'zh-CN': '比葫芦永远先看三条，再看对子。',
      },
    },
    predictionPrompt: {
      id: 'pred-f02',
      prompt: {
        en: 'Which hand wins: 6-5-4-3-2 (6-high Straight) or A-2-3-4-5 (Wheel Straight)?',
        'zh-CN': '6-5-4-3-2（6 高顺子）与 A-2-3-4-5（最小顺子）谁更大？',
      },
      options: [
        { id: 'wheel', label: { en: 'A-2-3-4-5 because it contains an Ace', 'zh-CN': 'A-2-3-4-5，因为它包含 A' } },
        { id: 'sixhigh', label: { en: '6-5-4-3-2 because in A-2-3-4-5 the Ace plays low (5-high)', 'zh-CN': '6-5-4-3-2，因为在 A-2-3-4-5 中 A 当作 1，仅是 5 高顺' } },
      ],
      correctOptionId: 'sixhigh',
      revealExplanation: {
        en: 'Correct! In A-2-3-4-5, Ace plays as 1, making it a 5-high straight — the lowest possible straight.',
        'zh-CN': '正确！在 A-2-3-4-5 中 A 当作 1 使用，是 5 高顺子，也是所有顺子中最小的。',
      },
    },
    widgetKind: 'comparator_lab',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'f02-q1',
        moduleId: 'F02',
        objectiveIds: ['F02.nine-categories'],
        fixtureId: 'f02-fix-1',
        prompt: {
          en: 'Which category beats a Flush?',
          'zh-CN': '以下哪种牌型可以击败同花？',
        },
        hint: { en: 'Full House sits right above Flush.', 'zh-CN': '葫芦紧排在同花之上。' },
        inputType: 'choice',
        options: [
          { id: 'fh', label: { en: 'Full House', 'zh-CN': '葫芦' } },
          { id: 'st', label: { en: 'Straight', 'zh-CN': '顺子' } },
          { id: 'trips', label: { en: 'Three of a Kind', 'zh-CN': '三条' } },
        ],
        expectedOptionId: 'fh',
        criticalTags: ['CATEGORY_ORDER'],
        feedbackByError: {
          default: { en: 'Order from lower to higher: Trips < Straight < Flush < Full House.', 'zh-CN': '从低到高顺序：三条 < 顺子 < 同花 < 葫芦。' },
        },
        correctFeedback: { en: 'Correct — Full House > Flush > Straight > Trips.', 'zh-CN': '正确——葫芦 > 同花 > 顺子 > 三条。' },
      },
      {
        kind: 'exact',
        itemId: 'f02-q2',
        moduleId: 'F02',
        objectiveIds: ['F02.nine-categories'],
        fixtureId: 'f02-fix-2',
        prompt: {
          en: 'How does Royal Flush relate to the 9 structural hand categories?',
          'zh-CN': '皇家同花顺与 9 大结构牌型是什么关系？',
        },
        hint: { en: 'A-K-Q-J-T of one suit is both a Straight and a Flush.', 'zh-CN': '同花色 A-K-Q-J-T 本质上就是最大的同花顺。' },
        inputType: 'choice',
        options: [
          { id: 'topsf', label: { en: 'It is the named highest Straight Flush (A-K-Q-J-T suited)', 'zh-CN': '它是同花顺中最高的一档（同花色 A-K-Q-J-T）' } },
          { id: 'beats_nothing', label: { en: 'It ranks between Four of a Kind and Straight Flush', 'zh-CN': '它排在四条和同花顺之间' } },
        ],
        expectedOptionId: 'topsf',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Royal Flush is simply the top-ranked Straight Flush (A-high).', 'zh-CN': '皇家同花顺就是 A 高的最高级同花顺。' },
        },
        correctFeedback: { en: 'Correct — 4 of the 40 five-card Straight Flushes are Royal Flushes.', 'zh-CN': '正确——40 种 5 张同花顺中最高的 4 种就是皇家同花顺。' },
      },
      {
        kind: 'exact',
        itemId: 'f02-q3',
        moduleId: 'F02',
        objectiveIds: ['F02.straight-boundaries'],
        fixtureId: 'f02-fix-3',
        prompt: {
          en: 'What is the hand category of K♠ A♥ 2♦ 3♣ 4♠?',
          'zh-CN': 'K♠ A♥ 2♦ 3♣ 4♠ 属于什么牌型？',
        },
        hint: { en: 'Straights cannot wrap around Ace.', 'zh-CN': '顺子不可首尾相连。' },
        inputType: 'choice',
        options: [
          { id: 'hc', label: { en: 'High Card (Ace-high) — no wraparound straights exist', 'zh-CN': '高牌（A 高）——不存在首尾相连的顺子' } },
          { id: 'st', label: { en: 'Straight', 'zh-CN': '顺子' } },
        ],
        expectedOptionId: 'hc',
        criticalTags: ['STRAIGHT_WRAP'],
        feedbackByError: {
          st: { en: 'Wraparound sequences like K-A-2-3-4 are NOT straights in Texas Hold’em.', 'zh-CN': '像 K-A-2-3-4 这样首尾相连的序列在德州扑克中不是顺子。' },
          default: { en: 'No wraparound straights exist; K-A-2-3-4 is Ace-high.', 'zh-CN': '顺子不能绕过 A 首尾相连，这手牌只是 A 高牌。' },
        },
        correctFeedback: { en: 'Correct — only A-2-3-4-5 through T-J-Q-K-A are valid straights.', 'zh-CN': '正确——只有 A-2-3-4-5 到 T-J-Q-K-A 才是合法顺子。' },
      },
      {
        kind: 'exact',
        itemId: 'f02-q4',
        moduleId: 'F02',
        objectiveIds: ['F02.straight-boundaries'],
        fixtureId: 'f02-fix-4',
        prompt: {
          en: 'Compare A♠ 2♥ 3♦ 4♣ 5♠ against 2♠ 3♥ 4♦ 5♣ 6♠. Which wins?',
          'zh-CN': '比较 A♠ 2♥ 3♦ 4♣ 5♠ 与 2♠ 3♥ 4♦ 5♣ 6♠，哪手更大？',
        },
        hint: { en: 'Check the highest card of each straight.', 'zh-CN': '比较两个顺子的最高牌。' },
        inputType: 'choice',
        options: [
          { id: 'six', label: { en: '2-3-4-5-6 (6-high straight beats 5-high wheel)', 'zh-CN': '2-3-4-5-6（6 高顺大于 5 高顺）' } },
          { id: 'wheel', label: { en: 'A-2-3-4-5 (Ace makes it higher)', 'zh-CN': 'A-2-3-4-5（因为有 A 更大）' } },
        ],
        expectedOptionId: 'six',
        criticalTags: ['STRAIGHT_WRAP'],
        feedbackByError: {
          default: { en: 'In A-2-3-4-5, Ace counts as 1, so it is only a 5-high straight.', 'zh-CN': '在 A-2-3-4-5 中 A 计为 1，仅是 5 高顺，小于 6 高顺。' },
        },
        correctFeedback: { en: 'Correct — 6-high straight beats the 5-high wheel.', 'zh-CN': '正确——6 高顺击败 5 高最小顺。' },
      },
      {
        kind: 'exact',
        itemId: 'f02-q5',
        moduleId: 'F02',
        objectiveIds: ['F02.tie-breakers'],
        fixtureId: 'f02-fix-5',
        prompt: {
          en: 'Compare Full Houses: J-J-J-2-2 vs. T-T-T-A-A. Which wins?',
          'zh-CN': '比较两个葫芦：J-J-J-2-2 与 T-T-T-A-A，谁获胜？',
        },
        hint: { en: 'Compare the three-of-a-kind rank first.', 'zh-CN': '先比较三条点数。' },
        inputType: 'choice',
        options: [
          { id: 'jacks', label: { en: 'J-J-J-2-2 (Trips of Jacks beat Trips of Tens)', 'zh-CN': 'J-J-J-2-2（三条 J 大于三条 T）' } },
          { id: 'tens', label: { en: 'T-T-T-A-A (Aces are higher than Twos)', 'zh-CN': 'T-T-T-A-A（对子 A 大于对子 2）' } },
        ],
        expectedOptionId: 'jacks',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Full Houses are ranked by their Trips first (J > T), then Pair.', 'zh-CN': '葫芦先比三条（J > T），三条相同才比对子。' },
        },
        correctFeedback: { en: 'Correct — Jacks full beats Tens full regardless of the pair.', 'zh-CN': '正确——无论对子大小，三条 J 的葫芦都大于三条 T。' },
      },
      {
        kind: 'exact',
        itemId: 'f02-q6',
        moduleId: 'F02',
        objectiveIds: ['F02.tie-breakers'],
        fixtureId: 'f02-fix-6',
        prompt: {
          en: 'Compare Two Pair hands: K-K-2-2-A vs. Q-Q-J-J-A. Which wins?',
          'zh-CN': '比较两个两对：K-K-2-2-A 与 Q-Q-J-J-A，谁获胜？',
        },
        hint: { en: 'Compare the highest pair first.', 'zh-CN': '先比较较大的那一对。' },
        inputType: 'choice',
        options: [
          { id: 'kk', label: { en: 'K-K-2-2-A (highest pair is Kings > Queens)', 'zh-CN': 'K-K-2-2-A（最大对 K 大于 Q）' } },
          { id: 'qq', label: { en: 'Q-Q-J-J-A (second pair Jacks is much bigger than Twos)', 'zh-CN': 'Q-Q-J-J-A（第二对 J 远大于 2）' } },
        ],
        expectedOptionId: 'kk',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Two Pair compares the top pair first (K > Q); second pair only matters if top pairs tie.', 'zh-CN': '两对先比大对（K > Q），大对相同才比小对。' },
        },
        correctFeedback: { en: 'Correct — Kings up beats Queens up immediately on the top pair.', 'zh-CN': '正确——K 两对在第一对比较中直接胜出。' },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'f02-rem-1',
        moduleId: 'F02',
        objectiveIds: ['F02.nine-categories'],
        fixtureId: 'f02-rem-fix-1',
        isRemediationPool: true,
        prompt: {
          en: '[Fresh Check] Which hand is stronger: Three of a Kind (4-4-4-7-2) or Two Pair (A-A-K-K-Q)?',
          'zh-CN': '[新题复测] 哪手牌更强：三条（4-4-4-7-2）还是两对（A-A-K-K-Q）？',
        },
        hint: { en: 'Any Trips beats any Two Pair.', 'zh-CN': '任何三条都大于任何两对。' },
        inputType: 'choice',
        options: [
          { id: 'trips', label: { en: 'Three of a Kind (4-4-4-7-2)', 'zh-CN': '三条（4-4-4-7-2）' } },
          { id: 'twopair', label: { en: 'Two Pair (A-A-K-K-Q)', 'zh-CN': '两对（A-A-K-K-Q）' } },
        ],
        expectedOptionId: 'trips',
        criticalTags: ['CATEGORY_ORDER'],
        feedbackByError: {
          default: { en: 'Category always beats rank: even 2-2-2 beats A-A-K-K.', 'zh-CN': '大牌型永远压制小牌型，最小三条也大于最大两对。' },
        },
        correctFeedback: { en: 'Cleared! Category ordering confirmed.', 'zh-CN': '已通过牌型顺序复测！' },
      },
      {
        kind: 'exact',
        itemId: 'f02-rem-2',
        moduleId: 'F02',
        objectiveIds: ['F02.straight-boundaries'],
        fixtureId: 'f02-rem-fix-2',
        isRemediationPool: true,
        prompt: {
          en: '[Fresh Check] Is J-Q-K-A-2 a Straight?',
          'zh-CN': '[新题复测] J-Q-K-A-2 是顺子吗？',
        },
        hint: { en: 'Ace cannot sit in the middle of a straight.', 'zh-CN': 'A 不能夹在顺子中间。' },
        inputType: 'choice',
        options: [
          { id: 'no', label: { en: 'No — Ace cannot connect King and Two', 'zh-CN': '不是——A 不能连接 K 和 2' } },
          { id: 'yes', label: { en: 'Yes — five cards in a loop', 'zh-CN': '是——五张循环相连' } },
        ],
        expectedOptionId: 'no',
        criticalTags: ['STRAIGHT_WRAP'],
        feedbackByError: {
          default: { en: 'Straights never wrap around Ace.', 'zh-CN': '顺子不能绕过 A 首尾相连。' },
        },
        correctFeedback: { en: 'Cleared! Straight boundary rules confirmed.', 'zh-CN': '已通过顺子边界复测！' },
      },
    ],
  },

  // =========================================================================
  // F03: Best Five of Seven
  // =========================================================================
  {
    moduleId: 'F03',
    version: CURRICULUM_VERSION,
    objectives: [
      {
        id: 'F03.zero-one-two',
        label: {
          en: 'Form the best 5-card hand using 0, 1, or 2 hole cards',
          'zh-CN': '灵活使用 0、1 或 2 张底牌凑出最佳 5 张牌',
        },
      },
      {
        id: 'F03.kickers-and-fifth',
        label: {
          en: 'Resolve kickers and 5th-card flush/pair tiebreakers accurately',
          'zh-CN': '准确判定踢脚牌以及同花第 5 张决胜',
        },
      },
      {
        id: 'F03.counterfeit-and-board',
        label: {
          en: 'Recognize counterfeited pocket pairs and board-plays split pots',
          'zh-CN': '识别口袋对被公牌反超以及公牌平分底池',
        },
      },
    ],
    assumptions: [
      {
        en: 'Every showdown evaluation in F03 checks all 21 possible 5-card combinations from your 7 cards to find the single strongest hand.',
        'zh-CN': 'F03 中的每道摊牌题都会检查 7 张牌能组成的所有 21 种 5 张牌组合，找出唯一最强的成牌。',
      },
    ],
    failureModes: [
      {
        en: 'Assuming you MUST use both hole cards (this is Omaha, not Texas Hold’em!).',
        'zh-CN': '误以为必须使用全部 2 张底牌（那是奥马哈规则，不是德州扑克）。',
      },
      {
        en: 'Counting a 6th card as a kicker when 5 cards are already filled.',
        'zh-CN': '在 5 张牌已满的情况下错误地把第 6 张牌当成踢脚。',
      },
    ],
    explanation: [
      {
        en: 'In Texas Hold’em, your showdown hand is strictly the single strongest 5-card combination out of the 7 cards available (2 hole + 5 board). You may use 2 hole cards, 1 hole card, or 0 hole cards ("playing the board").',
        'zh-CN': '德州扑克的摊牌只看你从 7 张可用牌（2 底牌 + 5 公牌）中选出的最强 5 张牌。你可以用 2 张、1 张，甚至 0 张底牌（“打公牌”）。',
      },
      {
        en: 'Because only 5 cards count, a higher board pair can counterfeit a small pocket pair (e.g., 2-2 on A-A-K-K-9 plays A-A-K-K-9, NOT "three pairs"), and a 6th card never breaks a tie.',
        'zh-CN': '因为永远只取 5 张牌，公共牌出现两对大牌会让小口袋对失效（例如 2-2 在 A-A-K-K-9 牌面只能打 A-A-K-K-9，不存在“三对”），第 6 张牌也绝不参与比大小。',
      },
    ],
    workedExample: {
      id: 'we-f03',
      title: {
        en: 'Worked Example: Counterfeited Pocket Twos',
        'zh-CN': '示范案例：被公牌反超的口袋 22',
      },
      setup: {
        en: 'Board is A♠ A♥ K♦ K♣ 9♠. Hero holds 2♠ 2♥; Villain holds Q♣ 3♦. Who wins?',
        'zh-CN': '公共牌为 A♠ A♥ K♦ K♣ 9♠。Hero 拿 2♠ 2♥，对手拿 Q♣ 3♦。谁获胜？',
      },
      cards: {
        hero: ['2s', '2h'],
        villain: ['Qc', '3d'],
        board: ['As', 'Ah', 'Kd', 'Kc', '9s'],
      },
      walkthrough: [
        {
          en: '1. Hero’s best 5 cards are A-A-K-K-9 (0 hole cards used; 2-2 is lower than both board pairs and lower than the 9 kicker).',
          'zh-CN': '1. Hero 的最强 5 张牌是 A-A-K-K-9（使用 0 张底牌；2-2 既小于公牌两对，也小于 9 踢脚）。',
        },
        {
          en: '2. Villain’s best 5 cards are A-A-K-K-Q (1 hole card used: Q replaces the board’s 9).',
          'zh-CN': '2. 对手的最强 5 张牌是 A-A-K-K-Q（使用 1 张底牌 Q 替换了公牌 9）。',
        },
      ],
      takeaway: {
        en: 'Villain wins! Pocket 2-2 was completely counterfeited by the A-A-K-K board.',
        'zh-CN': '对手获胜！口袋 22 被 A-A-K-K 公共牌完全反超失效。',
      },
    },
    predictionPrompt: {
      id: 'pred-f03',
      prompt: {
        en: 'Board is A♥ K♥ Q♥ J♥ 9♣. Hero holds 6♥ 2♣; Villain holds 5♥ 2♦. Who wins?',
        'zh-CN': '公共牌为 A♥ K♥ Q♥ J♥ 9♣。Hero 拿 6♥ 2♣，对手拿 5♥ 2♦。谁获胜？',
      },
      options: [
        { id: 'hero', label: { en: 'Hero wins (A-K-Q-J-6 Flush beats A-K-Q-J-5 Flush)', 'zh-CN': 'Hero 胜（A-K-Q-J-6 同花大于 A-K-Q-J-5 同花）' } },
        { id: 'split', label: { en: 'Split pot — both have Ace-high Flush', 'zh-CN': '平分底池——双方都是 A 高同花' } },
      ],
      correctOptionId: 'hero',
      revealExplanation: {
        en: 'Correct! A Flush compares all 5 cards from highest to lowest. The first four hearts tie (A-K-Q-J), so Hero’s 6♥ beats Villain’s 5♥ on the 5th card.',
        'zh-CN': '正确！同花从大到小依次比较全部 5 张牌，前四张相同，Hero 的 6♥ 在第 5 张胜出。',
      },
    },
    widgetKind: 'comparator_lab',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'f03-q1',
        moduleId: 'F03',
        objectiveIds: ['F03.zero-one-two', 'F03.counterfeit-and-board'],
        fixtureId: 'f03-fix-1',
        prompt: {
          en: 'Board: A♠ K♠ Q♠ J♠ T♠. Hero: 2♣ 3♦. Villain: A♥ A♦. Who wins?',
          'zh-CN': '公共牌：A♠ K♠ Q♠ J♠ T♠。Hero：2♣ 3♦；对手：A♥ A♦。谁获胜？',
        },
        cards: { hero: ['2c', '3d'], villain: ['Ah', 'Ad'], board: ['As', 'Ks', 'Qs', 'Js', 'Ts'] },
        oracleCheck: { type: 'compare_two_hands', hero: ['2c', '3d'], villain: ['Ah', 'Ad'], board: ['As', 'Ks', 'Qs', 'Js', 'Ts'], expectedWinner: 'split' },
        hint: { en: 'Can either player improve upon the 5-card Royal Flush on the board?', 'zh-CN': '两位玩家能凑出比公牌皇家同花顺更大的 5 张牌吗？' },
        inputType: 'choice',
        options: [
          { id: 'hero', label: { en: 'Hero wins', 'zh-CN': 'Hero 胜' } },
          { id: 'villain', label: { en: 'Villain wins', 'zh-CN': '对手胜' } },
          { id: 'split', label: { en: 'Split pot (both play the board)', 'zh-CN': '平分底池（双方均打公牌）' } },
        ],
        expectedOptionId: 'split',
        criticalTags: ['BEST_FIVE_BOARD_PLAY'],
        feedbackByError: {
          villain: { en: 'Pocket Aces cannot be added as a 6th/7th card. Both players play the exact same 5-card Royal Flush.', 'zh-CN': '口袋 AA 不能作为第 6、7 张牌参与比较，双方都只取公牌 5 张皇家同花顺。' },
          default: { en: 'Both players share the exact 5-card Royal Flush on the board.', 'zh-CN': '双方共享公牌上的 5 张皇家同花顺，平分底池。' },
        },
        correctFeedback: { en: 'Correct — 0 hole cards used, split pot!', 'zh-CN': '正确——使用 0 张底牌，平分底池！' },
      },
      {
        kind: 'exact',
        itemId: 'f03-q2',
        moduleId: 'F03',
        objectiveIds: ['F03.kickers-and-fifth'],
        fixtureId: 'f03-fix-2',
        prompt: {
          en: 'Board: A♣ 9♠ 9♦ 4♥ 2♣. Hero: A♠ K♥. Villain: A♦ Q♣. Who wins?',
          'zh-CN': '公共牌：A♣ 9♠ 9♦ 4♥ 2♣。Hero：A♠ K♥；对手：A♦ Q♣。谁获胜？',
        },
        cards: { hero: ['As', 'Kh'], villain: ['Ad', 'Qc'], board: ['Ac', '9s', '9d', '4h', '2c'] },
        oracleCheck: { type: 'compare_two_hands', hero: ['As', 'Kh'], villain: ['Ad', 'Qc'], board: ['Ac', '9s', '9d', '4h', '2c'], expectedWinner: 'hero' },
        hint: { en: 'Both have A-A-9-9. Check the 5th card.', 'zh-CN': '双方都是 A-A-9-9 两对，看第 5 张踢脚。' },
        inputType: 'choice',
        options: [
          { id: 'hero', label: { en: 'Hero wins (King kicker beats Queen)', 'zh-CN': 'Hero 胜（K 踢脚大于 Q）' } },
          { id: 'villain', label: { en: 'Villain wins', 'zh-CN': '对手胜' } },
          { id: 'split', label: { en: 'Split pot', 'zh-CN': '平分底池' } },
        ],
        expectedOptionId: 'hero',
        criticalTags: ['KICKER_LOGIC'],
        feedbackByError: {
          default: { en: 'Hero plays A-A-9-9-K, beating Villain’s A-A-9-9-Q.', 'zh-CN': 'Hero 是 A-A-9-9-K，大于对手的 A-A-9-9-Q。' },
        },
        correctFeedback: { en: 'Correct — Hero’s King kicker breaks the Two Pair tie.', 'zh-CN': '正确——Hero 的 K 踢脚打破了两对平局。' },
      },
      {
        kind: 'exact',
        itemId: 'f03-q3',
        moduleId: 'F03',
        objectiveIds: ['F03.counterfeit-and-board'],
        fixtureId: 'f03-fix-3',
        prompt: {
          en: 'Board: A♠ A♥ K♦ K♣ 9♠. Hero: 2♠ 2♥. Villain: Q♣ 3♦. Who wins?',
          'zh-CN': '公共牌：A♠ A♥ K♦ K♣ 9♠。Hero：2♠ 2♥；对手：Q♣ 3♦。谁获胜？',
        },
        cards: { hero: ['2s', '2h'], villain: ['Qc', '3d'], board: ['As', 'Ah', 'Kd', 'Kc', '9s'] },
        oracleCheck: { type: 'compare_two_hands', hero: ['2s', '2h'], villain: ['Qc', '3d'], board: ['As', 'Ah', 'Kd', 'Kc', '9s'], expectedWinner: 'villain' },
        hint: { en: 'There is no such hand as Three Pair.', 'zh-CN': '德州扑克没有“三对”。' },
        inputType: 'choice',
        options: [
          { id: 'hero', label: { en: 'Hero wins', 'zh-CN': 'Hero 胜' } },
          { id: 'villain', label: { en: 'Villain wins (A-A-K-K-Q beats A-A-K-K-9)', 'zh-CN': '对手胜（A-A-K-K-Q 大于 A-A-K-K-9）' } },
          { id: 'split', label: { en: 'Split pot', 'zh-CN': '平分底池' } },
        ],
        expectedOptionId: 'villain',
        criticalTags: ['COUNTERFEIT'],
        feedbackByError: {
          hero: { en: 'Hero’s 2-2 is counterfeited — the best 5 cards are A-A-K-K-9, losing to Villain’s Q kicker.', 'zh-CN': 'Hero 的 22 被公牌反超失效，最佳 5 张是 A-A-K-K-9，输给对手的 Q 踢脚。' },
          default: { en: 'Villain plays A-A-K-K-Q vs. Hero’s A-A-K-K-9.', 'zh-CN': '对手打 A-A-K-K-Q，击败 Hero 的 A-A-K-K-9。' },
        },
        correctFeedback: { en: 'Correct — recognizing counterfeited pairs saves big river calls!', 'zh-CN': '正确——识破被反超的对子能避免河牌圈严重误判！' },
      },
      {
        kind: 'exact',
        itemId: 'f03-q4',
        moduleId: 'F03',
        objectiveIds: ['F03.kickers-and-fifth'],
        fixtureId: 'f03-fix-4',
        prompt: {
          en: 'Board: K♠ K♦ J♣ 8♥ 7♠. Hero: K♥ 4♣. Villain: K♣ 3♦. Who wins?',
          'zh-CN': '公共牌：K♠ K♦ J♣ 8♥ 7♠。Hero：K♥ 4♣；对手：K♣ 3♦。谁获胜？',
        },
        cards: { hero: ['Kh', '4c'], villain: ['Kc', '3d'], board: ['Ks', 'Kd', 'Jc', '8h', '7s'] },
        oracleCheck: { type: 'compare_two_hands', hero: ['Kh', '4c'], villain: ['Kc', '3d'], board: ['Ks', 'Kd', 'Jc', '8h', '7s'], expectedWinner: 'split' },
        hint: { en: 'List the exact 5 cards for each player: K-K-K plus the two highest remaining cards.', 'zh-CN': '列出双方的 5 张牌：三条 K 再加剩余最大的两张牌。' },
        inputType: 'choice',
        options: [
          { id: 'hero', label: { en: 'Hero wins (4 beats 3)', 'zh-CN': 'Hero 胜（4 大于 3）' } },
          { id: 'villain', label: { en: 'Villain wins', 'zh-CN': '对手胜' } },
          { id: 'split', label: { en: 'Split pot (both play K-K-K-J-8)', 'zh-CN': '平分底池（双方都是 K-K-K-J-8）' } },
        ],
        expectedOptionId: 'split',
        criticalTags: ['KICKER_LOGIC'],
        feedbackByError: {
          hero: { en: 'Neither the 4 nor the 3 enters the best 5 cards because J and 8 on the board are higher!', 'zh-CN': '4 和 3 都进不了最佳 5 张牌，因为公牌上的 J 和 8 更大！' },
          default: { en: 'Both players play K-K-K-J-8, so they split.', 'zh-CN': '双方最佳 5 张均为 K-K-K-J-8，平分底池。' },
        },
        correctFeedback: { en: 'Correct — the 4 and 3 never play when J and 8 are on the board.', 'zh-CN': '正确——公牌的 J 和 8 更大，底牌的 4 和 3 根本不参与比牌。' },
      },
      {
        kind: 'exact',
        itemId: 'f03-q5',
        moduleId: 'F03',
        objectiveIds: ['F03.zero-one-two'],
        fixtureId: 'f03-fix-5',
        prompt: {
          en: 'Board: 3♦ 4♣ 5♠ K♥ Q♦. Hero: A♠ 2♥. Villain: K♦ 9♣. Who wins?',
          'zh-CN': '公共牌：3♦ 4♣ 5♠ K♥ Q♦。Hero：A♠ 2♥；对手：K♦ 9♣。谁获胜？',
        },
        cards: { hero: ['As', '2h'], villain: ['Kd', '9c'], board: ['3d', '4c', '5s', 'Kh', 'Qd'] },
        oracleCheck: { type: 'compare_two_hands', hero: ['As', '2h'], villain: ['Kd', '9c'], board: ['3d', '4c', '5s', 'Kh', 'Qd'], expectedWinner: 'hero' },
        hint: { en: 'Check if Hero completed a 5-card wheel straight.', 'zh-CN': '看看 Hero 是否凑成了 A-2-3-4-5 顺子。' },
        inputType: 'choice',
        options: [
          { id: 'hero', label: { en: 'Hero wins (A-2-3-4-5 Straight beats Pair of Kings)', 'zh-CN': 'Hero 胜（A-2-3-4-5 顺子大于一对 K）' } },
          { id: 'villain', label: { en: 'Villain wins (Pair of Kings)', 'zh-CN': '对手胜（一对 K）' } },
          { id: 'split', label: { en: 'Split pot', 'zh-CN': '平分底池' } },
        ],
        expectedOptionId: 'hero',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Hero uses both hole cards (A-2) with 3-4-5 to make a Straight, beating Villain’s Pair of Kings.', 'zh-CN': 'Hero 用两张底牌 A-2 配合 3-4-5 凑成顺子，击败对手的一对 K。' },
        },
        correctFeedback: { en: 'Correct — Wheel Straight beats One Pair.', 'zh-CN': '正确——最小顺子轻松击败一对。' },
      },
      {
        kind: 'exact',
        itemId: 'f03-q6',
        moduleId: 'F03',
        objectiveIds: ['F03.zero-one-two', 'F03.kickers-and-fifth'],
        fixtureId: 'f03-fix-6',
        prompt: {
          en: 'Board: K♦ Q♠ Q♣ 7♠ 2♣. Hero: K♠ K♥. Villain: Q♦ 7♥. Who wins?',
          'zh-CN': '公共牌：K♦ Q♠ Q♣ 7♠ 2♣。Hero：K♠ K♥；对手：Q♦ 7♥。谁获胜？',
        },
        cards: { hero: ['Ks', 'Kh'], villain: ['Qd', '7h'], board: ['Kd', 'Qs', 'Qc', '7s', '2c'] },
        oracleCheck: { type: 'compare_two_hands', hero: ['Ks', 'Kh'], villain: ['Qd', '7h'], board: ['Kd', 'Qs', 'Qc', '7s', '2c'], expectedWinner: 'hero' },
        hint: { en: 'Both players have Full Houses — compare the Trips rank.', 'zh-CN': '双方都是葫芦，比较三条点数。' },
        inputType: 'choice',
        options: [
          { id: 'hero', label: { en: 'Hero wins (K-K-K-Q-Q beats Q-Q-Q-7-7)', 'zh-CN': 'Hero 胜（KKKQQ 大于 QQQ77）' } },
          { id: 'villain', label: { en: 'Villain wins', 'zh-CN': '对手胜' } },
          { id: 'split', label: { en: 'Split pot', 'zh-CN': '平分底池' } },
        ],
        expectedOptionId: 'hero',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Hero makes Kings full of Queens (K-K-K-Q-Q), beating Villain’s Queens full of Sevens.', 'zh-CN': 'Hero 凑成 K 带 Q 葫芦（KKKQQ），大于对手的 Q 带 7 葫芦。' },
        },
        correctFeedback: { en: 'Correct — Kings full beats Queens full.', 'zh-CN': '正确——三条 K 的葫芦大于三条 Q 的葫芦。' },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'f03-rem-1',
        moduleId: 'F03',
        objectiveIds: ['F03.zero-one-two', 'F03.counterfeit-and-board'],
        fixtureId: 'f03-rem-fix-1',
        isRemediationPool: true,
        prompt: {
          en: '[Fresh Check] Board: 9♠ 8♥ 7♦ 6♣ 5♠. Hero: A♣ A♦. Villain: 2♥ 3♣. Who wins?',
          'zh-CN': '[新题复测] 公共牌：9♠ 8♥ 7♦ 6♣ 5♠。Hero：A♣ A♦；对手：2♥ 3♣。谁获胜？',
        },
        cards: { hero: ['Ac', 'Ad'], villain: ['2h', '3c'], board: ['9s', '8h', '7d', '6c', '5s'] },
        oracleCheck: { type: 'compare_two_hands', hero: ['Ac', 'Ad'], villain: ['2h', '3c'], board: ['9s', '8h', '7d', '6c', '5s'], expectedWinner: 'split' },
        hint: { en: 'The board itself is a 9-high Straight.', 'zh-CN': '公共牌本身就是一个 9 高顺子。' },
        inputType: 'choice',
        options: [
          { id: 'hero', label: { en: 'Hero wins', 'zh-CN': 'Hero 胜' } },
          { id: 'villain', label: { en: 'Villain wins', 'zh-CN': '对手胜' } },
          { id: 'split', label: { en: 'Split pot (both play the 9-high Straight on the board)', 'zh-CN': '平分底池（双方均打公牌 9 高顺）' } },
        ],
        expectedOptionId: 'split',
        criticalTags: ['BEST_FIVE_BOARD_PLAY', 'COUNTERFEIT', 'KICKER_LOGIC'],
        feedbackByError: {
          default: { en: 'Neither player can beat the 9-8-7-6-5 Straight on the board, so they split.', 'zh-CN': '双方都无法超越公牌上的 9-8-7-6-5 顺子，平分底池。' },
        },
        correctFeedback: { en: 'Cleared! Best-five-of-seven confirmed.', 'zh-CN': '已通过七选五复测！' },
      },
    ],
  },
];
