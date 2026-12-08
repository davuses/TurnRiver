import type { ExactAssessmentItem, RubricAssessmentItem, ShippedModuleContent } from './types';

function exact(item: Omit<ExactAssessmentItem, 'kind' | 'inputType'>): ExactAssessmentItem {
  return { ...item, kind: 'exact', inputType: 'choice' };
}

function rubric(item: Omit<RubricAssessmentItem, 'kind' | 'reviewStatus'>): RubricAssessmentItem {
  return { ...item, kind: 'rubric', reviewStatus: 'author_verified' };
}

export const M3_STRATEGY_PART1_MODULES: readonly ShippedModuleContent[] = [
  // =========================================================================
  // S02 — Ranges & Card Removal (Mixed: Exact + Rubric, Widget 6)
  // =========================================================================
  {
    moduleId: 'S02',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'S02-O1',
        label: {
          en: 'Count weighted starting-hand combos and adjust them for visible blockers on a 13×13 grid',
          'zh-CN': '在 13×13 范围矩阵上计算加权组合数并根据可见阻断牌更新组合计数',
        },
      },
      {
        id: 'S02-O2',
        label: {
          en: 'Distinguish linear (merged) vs. polarized ranges and trace a street-by-street range funnel',
          'zh-CN': '区分线性范围与极化范围，并逐街追踪范围收窄漏斗',
        },
      },
    ],
    assumptions: [
      {
        en: 'Range construction uses the 1,326-combo baseline (6 per pair, 4 per suited, 12 per offsuit) minus dead cards.',
        'zh-CN': '范围构建以 1,326 组合为基线（口袋对 6 组、同花 4 组、非同花 12 组），再扣除可见死牌。',
      },
      {
        en: 'Opponent range models are hypotheses updated by observed public actions—never mind-reading.',
        'zh-CN': '对手范围是基于公开行动不断更新的假设，而非读心术。',
      },
    ],
    failureModes: [
      {
        en: 'Treating every cell on a 13×13 matrix as equally likely (offsuit AKo has 3× as many combos as suited AKs, and 2× as many as AA).',
        'zh-CN': '把 13×13 矩阵里的每个格子当成等概率（AKo 的组合数是 AKs 的 3 倍、是 AA 的 2 倍）。',
      },
      {
        en: 'Putting an opponent on a single exact hand (“he has AK”) instead of a weighted range of hands.',
        'zh-CN': '把对手锁定在单一具体手牌（“他一定是 AK”），而不是加权的手牌范围。',
      },
    ],
    explanation: [
      {
        en: 'Strong players think in ranges—weighted sets of starting hands—rather than guessing one exact two-card hand. On a 13×13 matrix, pairs sit on the diagonal (6 combos), suited hands above (4 combos), and offsuit hands below (12 combos). Because visible cards cannot appear in an opponent’s hand, holding A♠ cuts Villain’s AA combos from 6 to 3 and AKo from 12 to 9.',
        'zh-CN': '成熟的牌手用“范围”（加权手牌集合）而非单手牌思考。在 13×13 矩阵中，对角线为口袋对（6 组）、右上方为同花（4 组）、左下方为非同花（12 组）。由于已露出的牌不可能在对手手中，你手握 A♠ 会让对手的 AA 从 6 组降至 3 组、AKo 从 12 组降至 9 组。',
      },
      {
        en: 'Every voluntary action narrows a range like a funnel: preflop open → flop call → turn call removes hands that would have folded or raised earlier. A linear (merged) range includes top hands plus contiguous medium-strong hands (typical of calling or value-heavy 3-bets), whereas a polarized range pairs very strong value hands with bluffs while checking or folding medium-strength bluff-catchers.',
        'zh-CN': '每一次主动行动都像漏斗一样收窄范围：翻前开池 → 翻牌跟注 → 转牌跟注会逐层筛除已弃牌或加注的组合。线性范围包含最强牌及连续的中强牌（常见于跟注或偏价值 3-Bet）；极化范围则由极强价值牌与诈唬牌组成，中等牌力往往过牌或弃牌。',
      },
    ],
    workedExample: {
      id: 'S02-WE-1',
      title: {
        en: 'Worked Example: Blocker Impact on {AA, KK, AKs, AKo}',
        'zh-CN': '示例：阻断牌对 {AA, KK, AKs, AKo} 范围的影响',
      },
      setup: {
        en: 'Suppose Villain’s 4-bet range is {AA, KK, AKs, AKo} = 6 + 6 + 4 + 12 = 28 baseline combos. Now Hero holds A♠ Q♠.',
        'zh-CN': '假设对手 4-Bet 范围为 {AA, KK, AKs, AKo}，基线共 6 + 6 + 4 + 12 = 28 组合。现在 Hero 持 A♠ Q♠。',
      },
      walkthrough: [
        { en: '1. Hero’s A♠ removes 3 AA combos (6 → 3), 1 AKs combo (4 → 3), and 3 AKo combos (12 → 9).', 'zh-CN': '1. Hero 的 A♠ 移除了 3 组 AA（6 → 3）、1 组 AKs（4 → 3）与 3 组 AKo（12 → 9）。' },
        { en: '2. KK is unaffected (still 6 combos). Total available combos drop from 28 to 3 + 6 + 3 + 9 = 21 (−25%).', 'zh-CN': '2. KK 不受影响（仍为 6 组）。对手总组合数从 28 降至 21（减少 25%）。' },
      ],
      takeaway: {
        en: 'Card removal shifts both total range size and the ratio of value to bluffs.',
        'zh-CN': '阻断效应既减少总组合数，也改变价值牌与诈唬牌的比例。',
      },
    },
    predictionPrompt: {
      id: 'S02-PRED-1',
      prompt: {
        en: 'Before card removal, which single cell on the 13×13 grid contains MORE combinations: AA, AKs, or AKo?',
        'zh-CN': '在扣除阻断牌之前，13×13 矩阵中哪一个格子的组合数最多：AA、AKs 还是 AKo？',
      },
      options: [
        { id: 'ako', label: { en: 'AKo (12 combos — 2× AA and 3× AKs)', 'zh-CN': 'AKo（12 组 —— 是 AA 的 2 倍、AKs 的 3 倍）' } },
        { id: 'aa', label: { en: 'AA (pairs have the most combos)', 'zh-CN': 'AA（对子组合最多）' } },
        { id: 'equal', label: { en: 'All three cells have equal weight', 'zh-CN': '三个格子组合数相同' } },
      ],
      correctOptionId: 'ako',
      revealExplanation: {
        en: 'AKo has 12 combos (4×3), AA has 6 (C(4,2)), and AKs has 4. Never assume equal visual cells have equal frequency.',
        'zh-CN': 'AKo 有 12 组，AA 有 6 组，AKs 仅有 4 组。切勿把视觉等大的格子当成等概率。',
      },
    },
    widgetKind: 'range_painter',
    widgetPresetId: 's02_blocker_audit',
    assessmentItems: [
      exact({
        itemId: 'S02-Q1',
        moduleId: 'S02',
        objectiveIds: ['S02-O1'],
        fixtureId: 's02-combo-weights',
        prompt: {
          en: 'A range consists of 100% QQ, 100% AQs, and 50% AQo (no dead cards). How many weighted combos is that?',
          'zh-CN': '某范围包含 100% QQ、100% AQs 与 50% AQo（无死牌）。加权组合数是多少？',
        },
        hint: { en: 'QQ = 6, AQs = 4, 50% of AQo (12) = 6.', 'zh-CN': 'QQ = 6，AQs = 4，50% AQo = 6。' },
        options: [
          { id: 'a', label: { en: '16 weighted combos (6 + 4 + 6)', 'zh-CN': '16 组加权组合（6 + 4 + 6）' } },
          { id: 'b', label: { en: '22 combos', 'zh-CN': '22 组' } },
          { id: 'c', label: { en: '2.5 combos', 'zh-CN': '2.5 组' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['EQUAL_CELL_WEIGHT'],
        feedbackByError: { default: { en: '6 (QQ) + 4 (AQs) + 0.5 × 12 (AQo) = 16 weighted combos.', 'zh-CN': '6（QQ）+ 4（AQs）+ 0.5 × 12（AQo）= 16 组。' } },
        correctFeedback: { en: 'Correct—weighted combos multiply each class’s available combos by its frequency.', 'zh-CN': '正确——加权组合数等于每类可用组合数乘以权重。' },
      }),
      exact({
        itemId: 'S02-Q2',
        moduleId: 'S02',
        objectiveIds: ['S02-O1'],
        fixtureId: 's02-blocker-board',
        prompt: {
          en: 'Board is K♠ 7♦ 2♣ and Hero holds K♥ Q♥. How many KK combos remain possible for Villain?',
          'zh-CN': '公牌 K♠ 7♦ 2♣，Hero 持 K♥ Q♥。对手手里最多还剩几组 KK？',
        },
        hint: { en: 'Two Kings (K♠ and K♥) are dead, leaving only K♦ and K♣.', 'zh-CN': '已有两张 K（K♠ 与 K♥）可见，仅剩 K♦ 与 K♣。' },
        options: [
          { id: 'a', label: { en: '1 combo (K♦ K♣ only)', 'zh-CN': '1 组（仅剩 K♦ K♣）' } },
          { id: 'b', label: { en: '3 combos', 'zh-CN': '3 组' } },
          { id: 'c', label: { en: '6 combos', 'zh-CN': '6 组' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['EQUAL_CELL_WEIGHT'],
        feedbackByError: { default: { en: 'With 2 Kings visible, only C(2,2) = 1 combo of KK remains (down from 6).', 'zh-CN': '可见两张 K 时，仅剩 C(2,2) = 1 组 KK（从 6 组大幅减少）。' } },
        correctFeedback: { en: 'Correct—two dead Kings cut KK from 6 combos down to 1.', 'zh-CN': '正确——两张死 K 使 KK 从 6 组锐减至 1 组。' },
      }),
      exact({
        itemId: 'S02-Q3',
        moduleId: 'S02',
        objectiveIds: ['S02-O2'],
        fixtureId: 's02-polar-vs-linear',
        prompt: {
          en: 'Which description matches a POLARIZED river betting range?',
          'zh-CN': '哪项描述符合“极化（Polarized）”河牌下注范围？',
        },
        hint: { en: 'Think of two poles: very strong value hands + bluffs, skipping medium bluff-catchers.', 'zh-CN': '两极分化：极强价值牌 + 诈唬牌，跳过中等摊牌牌力。' },
        options: [
          { id: 'a', label: { en: 'Very strong value hands paired with bluffs, while medium-strength hands check to reach showdown', 'zh-CN': '由极强价值牌与诈唬牌组成，中等牌力选择过牌进入摊牌' } },
          { id: 'b', label: { en: 'Every single pair and high card in descending order with zero bluffs', 'zh-CN': '按牌力从高到低包含所有对子与高牌，不含诈唬' } },
          { id: 'c', label: { en: 'Only pocket pairs 22 through 77', 'zh-CN': '只包含 22 到 77 的小口袋对' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['RANGE_SHAPE'],
        feedbackByError: { default: { en: 'A polarized range combines strong value hands and bluffs, leaving medium-strength hands in the checking/calling line.', 'zh-CN': '极化范围由强价值牌与诈唬组成，中等牌力留在过牌/跟注线中。' } },
        correctFeedback: { en: 'Correct—polarized bets maximize pressure while letting medium hands realize showdown value cheaply.', 'zh-CN': '正确——极化下注既能施加最大压力，又让中等牌力低成本摊牌。' },
      }),
      exact({
        itemId: 'S02-Q4',
        moduleId: 'S02',
        objectiveIds: ['S02-O2'],
        fixtureId: 's02-range-funnel',
        prompt: {
          en: 'A tight opponent calls a UTG open on the Button, then calls a large 75% pot c-bet on A♠ K♦ 8♣. How should your range hypothesis update on the turn?',
          'zh-CN': '一名紧手在按钮位跟注 UTG 开池，并在 A♠ K♦ 8♣ 翻牌跟注 75% 底池持续下注。转牌时应如何更新对其范围的假设？',
        },
        hint: { en: 'Remove hands that would 3-bet preflop (most AA/KK) and hands that would fold flop (missed low cards).', 'zh-CN': '剔除翻前大概率 3-Bet 的顶端牌以及翻牌会弃掉的空气牌。' },
        options: [
          { id: 'a', label: { en: 'Narrow the funnel: discount pure air that folded flop and discount preflop 3-bets, focusing on Ax, Kx, 88, and draws', 'zh-CN': '收窄范围漏斗：排除翻牌会弃的空气牌与翻前 3-Bet 牌，聚焦于 Ax、Kx、88 与听牌' } },
          { id: 'b', label: { en: 'Keep all 1,326 starting hands equally weighted', 'zh-CN': '保持全部 1,326 组起手牌权重不变' } },
          { id: 'c', label: { en: 'Assume Villain holds exactly A♦ J♦ and nothing else', 'zh-CN': '断定对手只可能持有 A♦ J♦' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['RANGE_SHAPE'],
        feedbackByError: { default: { en: 'Each public action filters Villain’s range—removing hands inconsistent with preflop calling and flop calling.', 'zh-CN': '每次公开动作都在过滤范围，逐步剔除与历史动作不符的组合。' } },
        correctFeedback: { en: 'Correct—street-by-street funneling keeps your range model realistic.', 'zh-CN': '正确——逐街收窄漏斗让范围假设更贴近真实对局。' },
      }),
    ],
    remediationItems: [
      exact({
        itemId: 'S02-REM-1',
        moduleId: 'S02',
        objectiveIds: ['S02-O1', 'S02-O2'],
        fixtureId: 's02-rem-combos',
        isRemediationPool: true,
        prompt: {
          en: 'Fresh Check: Holding A♦ 5♦ on a Q♠ 9♣ 2♥ board, how many combos of AA remain in Villain’s range?',
          'zh-CN': '新题复测：你在 Q♠ 9♣ 2♥ 牌面持 A♦ 5♦，对手手里还剩几组 AA？',
        },
        hint: { en: '3 Aces remain unseen: C(3,2) = 3.', 'zh-CN': '未知牌中剩 3 张 A：C(3,2) = 3。' },
        options: [
          { id: 'a', label: { en: '3 combos (down from 6)', 'zh-CN': '3 组（从 6 组减半）' } },
          { id: 'b', label: { en: '6 combos', 'zh-CN': '6 组' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['EQUAL_CELL_WEIGHT', 'RANGE_SHAPE'],
        feedbackByError: { default: { en: 'Your A♦ removes 3 of the 6 AA combos, leaving 3.', 'zh-CN': '你的 A♦ 移除了 6 组 AA 中的 3 组，仅剩 3 组。' } },
        correctFeedback: { en: 'Cleared! One Ace blocker cuts AA combos in half.', 'zh-CN': '复测通过！一张 A 阻断牌将对手 AA 组合数减半。' },
      }),
    ],
    rubricItems: [
      rubric({
        itemId: 'S02-RUB-1A',
        moduleId: 'S02',
        objectiveIds: ['S02-O1', 'S02-O2'],
        scenarioId: 's02-blocker-bluff-yes',
        counterfactualVariantId: 'S02-RUB-1B',
        prompt: {
          en: 'Variant A (Nut Flush Blocker): River board is K♠ 9♠ 4♦ 2♠ 7♣. You hold A♠ 5♥ (missed straight, hold the Ace of spades). Evaluate selecting this hand as a river bluff candidate.',
          'zh-CN': '变体 A（坚果同花阻断牌）：河牌 K♠ 9♠ 4♦ 2♠ 7♣。你持 A♠ 5♥（未成牌，但握有黑桃 A）。评估将其作为河牌诈唬候选牌。',
        },
        cards: { hero: ['As', '5h'], board: ['Ks', '9s', '4d', '2s', '7c'] },
        assumptions: [
          { en: 'Heads-up river; Villain’s calling range is heavily weighted toward flushes and Kx.', 'zh-CN': '单挑河牌；对手跟注范围高度集中在同花与 Kx。' },
          { en: 'Hero has zero showdown value with Ace-high.', 'zh-CN': 'Hero 的 A 高牌几乎没有摊牌胜率。' },
        ],
        actionOptions: [
          { id: 'bluff_candidate', label: { en: 'Strong bluff candidate (A♠ blocks nut flushes)', 'zh-CN': '优质诈唬候选（A♠ 阻断对手坚果同花）' } },
          { id: 'value_bet', label: { en: 'Bet for thin value expecting worse to call', 'zh-CN': '为薄价值下注，期待更差牌跟注' } },
        ],
        acceptedAlternatives: ['bluff_candidate'],
        reasoningOptions: [
          { id: 'blocks_nut_flush', label: { en: 'A♠ removes all Ace-high flush combos from Villain’s calling range while Hero has no showdown value', 'zh-CN': 'A♠ 移除了对手跟注范围里所有 A 高同花组合，且 Hero 本身缺乏摊牌价值' }, isCoreCriterion: true },
          { id: 'suits_dont_block', label: { en: 'Card removal does not change Villain’s flush combos', 'zh-CN': '阻断牌不会改变对手的同花组合数' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['blocks_nut_flush'],
        disqualifyingMisconceptionIds: ['suits_dont_block'],
        hint: { en: 'Which single card makes the unbeatable Ace-high spade flush impossible for Villain?', 'zh-CN': '哪一张牌让对手彻底不可能拿到 A 高坚果黑桃同花？' },
        feedbackByAction: {
          bluff_candidate: { en: 'Strong choice—holding A♠ directly removes Villain’s nut flushes and improves bluff fold equity.', 'zh-CN': '选择精准——A♠ 直接移除对手所有坚果同花，显著提升诈唬成功率。' },
          value_bet: { en: 'A-high on a 3-spade King-high board will almost never be called by worse.', 'zh-CN': '三张黑桃的 K 高牌面上，A 高几乎不会被更差的牌跟注。' },
        },
        reasoningFeedback: { en: 'Blocking the top of Villain’s calling range (nut flushes) makes A♠ 5♥ a textbook bluff candidate.', 'zh-CN': '阻断对手跟注范围顶端（坚果同花）使 A♠ 5♥ 成为经典的诈唬候选。' },
      }),
      rubric({
        itemId: 'S02-RUB-1B',
        moduleId: 'S02',
        objectiveIds: ['S02-O1', 'S02-O2'],
        scenarioId: 's02-blocker-bluff-no',
        counterfactualVariantId: 'S02-RUB-1A',
        prompt: {
          en: 'Variant B (No Blocker, Same Board): Same river K♠ 9♠ 4♦ 2♠ 7♣, but now you hold J♦ T♦ (zero spades, blocks missed JT straight draws that would fold anyway). Compare as a bluff candidate.',
          'zh-CN': '变体 B（无阻断牌，同牌面）：同一河牌 K♠ 9♠ 4♦ 2♠ 7♣，但你改持 J♦ T♦（无黑桃，反而阻断对手本就会弃牌的 JT 错失顺子听牌）。对比作为诈唬候选。',
        },
        cards: { hero: ['Jd', 'Td'], board: ['Ks', '9s', '4d', '2s', '7c'] },
        assumptions: [
          { en: 'Same heads-up river; Villain calls with flushes and folds missed straight draws.', 'zh-CN': '同一单挑河牌；对手用同花跟注、弃掉错失顺子听牌。' },
        ],
        actionOptions: [
          { id: 'give_up', label: { en: 'Prefer giving up (poor blockers: unblocks flushes, blocks Villain folds)', 'zh-CN': '倾向放弃（阻断牌不利：未阻断同花，反阻断对手弃牌范围）' } },
          { id: 'bluff_best', label: { en: 'Even better bluff than A♠ 5♥', 'zh-CN': '比 A♠ 5♥ 更好的诈唬牌' } },
        ],
        acceptedAlternatives: ['give_up'],
        reasoningOptions: [
          { id: 'poor_blockers', label: { en: 'J♦ T♦ leaves all of Villain’s spade flushes intact while blocking missed draws Villain would fold', 'zh-CN': 'J♦ T♦ 未能移除任何黑桃同花，却阻断了对手本会弃牌的错失听牌' }, isCoreCriterion: true },
          { id: 'all_bluffs_equal', label: { en: 'All missed hands are equally good bluffs', 'zh-CN': '所有没中的空气牌诈唬效果完全一样' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['poor_blockers'],
        disqualifyingMisconceptionIds: ['all_bluffs_equal'],
        hint: { en: 'Compare which hands in Villain’s range J♦ T♦ removes (calls vs. folds).', 'zh-CN': '对比 J♦ T♦ 移除的是对手的跟注牌还是弃牌牌。' },
        feedbackByAction: {
          give_up: { en: 'Spot on—bluff selection favors hands that block Villain’s calls and unblock Villain’s folds.', 'zh-CN': '判断到位——选择诈唬牌应优先阻断对手跟注范围、保留对手弃牌范围。' },
          bluff_best: { en: 'Without a spade blocker, Villain holds a higher share of flushes compared to Variant A.', 'zh-CN': '缺少黑桃阻断牌时，对手持有同花的比例明显高于变体 A。' },
        },
        reasoningFeedback: { en: 'Counterfactual takeaway: identical board and zero showdown value, yet card removal flips A♠ 5♥ (good bluff) vs. J♦ T♦ (give up).', 'zh-CN': '对照结论：牌面与摊牌价值完全相同，仅阻断牌差异就决定了诈唬与放弃的取舍。' },
      }),
    ],
  },

  // =========================================================================
  // S03 — Preflop Decisions (Rubric, Widget 6)
  // =========================================================================
  {
    moduleId: 'S03',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'S03-O1',
        label: {
          en: 'Explain why open-raising outperforms default open-limping in 6-max 100 BB cash (and note exceptions)',
          'zh-CN': '解释为何 6 人 100 BB 现金桌默认开池加注优于平跟溜入（并说明例外场景）',
        },
      },
      {
        id: 'S03-O2',
        label: {
          en: 'Apply isolation raises, 3-betting, BB defense, and squeeze logic under explicit assumptions',
          'zh-CN': '在明确前提下运用隔离加注、3-Bet、大盲防守与挤压加注（Squeeze）框架',
        },
      },
      {
        id: 'S03-O3',
        label: {
          en: 'Avoid oversizing premium hands (10× AA) against elastic calling ranges',
          'zh-CN': '面对弹性跟注范围时避免用强牌过度超额加注（如 10× AA）',
        },
      },
    ],
    assumptions: [
      {
        en: 'Illustrative baseline: 6-max cash, 100 BB effective stacks, 0.5/1 BB blinds, no ante, no rake—never universal solver law.',
        'zh-CN': '教学示例基线：6 人现金桌、100 BB 有效后手、0.5/1 BB 盲注、无前注无抽水——非普适求解器铁律。',
      },
      {
        en: 'Exceptions exist: SB complete/limp strategies, high-ante tournaments, or ultra-passive multiway live games can legitimately include limps.',
        'zh-CN': '存在明确例外：小盲补齐策略、高前注锦标赛或极度被动的线下多人桌中，平跟可能具备合理性。',
      },
    ],
    failureModes: [
      {
        en: 'Default open-limping first-in from UTG/CO/BTN in 6-max cash: surrenders fold equity, invites cheap multiway pots, and caps your perceived range.',
        'zh-CN': '在 6 人现金桌前位/中后位默认平跟溜入（Open-Limp）：放弃弃牌率、招致多人便宜看翻牌并暴露范围上限。',
      },
      {
        en: 'Open-raising AA to 10 BB while raising other hands to 2.5 BB: alerts observant opponents and folds out dominated hands that would have paid 2.5–3 BB.',
        'zh-CN': '拿 AA 突然开池 10 BB 而其他牌开 2.5 BB：向对手泄露牌力并吓跑本会用弱牌跟注的筹码。',
      },
    ],
    explanation: [
      {
        en: 'In 6-max 100 BB cash games, entering an unopened pot with an open-raise (typically 2.2–3 BB) achieves three goals at once: it can win the blinds immediately without seeing a flop, it builds a pot with your strongest hands while thinning the field to heads-up, and it disguises your hand strength inside one consistent range.',
        'zh-CN': '在 6 人 100 BB 现金桌中，无人入池时选择开池加注（通常 2.2–3 BB）一举三得：有机会直接赢下盲注、用强牌做大底池并减少对手人数、同时用统一尺度隐藏手牌真实强度。',
      },
      {
        en: 'When facing action, adjust to position and pot odds: isolate weak limpers with a larger raise (e.g., 3.5–4 BB + 1 BB per limper) to play heads-up in position; 3-bet for value and selected playable bluffs; defend the Big Blind wider against late-position opens because you already have 1 BB invested and close preflop action; and squeeze when an opener faces one or more flat-callers whose ranges are capped.',
        'zh-CN': '面对已有行动时应结合位置与赔率：用较大加注隔离弱平跟者（如 3.5–4 BB 加每位平跟者 1 BB）以争取单挑有利位；用价值牌与具可玩性的牌进行 3-Bet；大盲位因已投入 1 BB 且结束翻前行动，面对后位小额开池防守更宽；当开池后有人平跟封顶范围时，可考虑挤压加注（Squeeze）。',
      },
    ],
    workedExample: {
      id: 'S03-WE-1',
      title: {
        en: 'Worked Example: CO Open-Raise vs. Open-Limp with A♦ J♦',
        'zh-CN': '示例：关煞位（CO）持 A♦ J♦ 开池加注 vs. 平跟溜入',
      },
      setup: {
        en: '6-max 100 BB cash. Folds to Hero in CO with A♦ J♦.',
        'zh-CN': '6 人 100 BB 现金桌。前面全弃，CO 位 Hero 持 A♦ J♦。',
      },
      cards: { hero: ['Ad', 'Jd'] },
      walkthrough: [
        { en: '1. Open-raising to 2.5 BB wins 1.5 BB immediately when BTN/SB/BB fold, and plays a heads-up pot with initiative when called.', 'zh-CN': '1. 开池加注至 2.5 BB 时，若 BTN/SB/BB 全弃可直接赢下 1.5 BB；被跟注后也享有单挑主动权。' },
        { en: '2. Open-limping 1 BB gives BB a free flop with any two cards and invites BTN/SB to over-limp, shrinking A♦ J♦’s multiway equity.', 'zh-CN': '2. 平跟 1 BB 会让大盲免费看翻牌并诱使 BTN/SB 低价跟入，大幅稀释 A♦ J♦ 在多人底池的胜率。' },
      ],
      takeaway: {
        en: 'In standard 6-max cash, raise first in rather than open-limping from UTG through BTN.',
        'zh-CN': '常规 6 人现金桌从 UTG 到 BTN 无人入池时，默认用开池加注替代平跟溜入。',
      },
    },
    predictionPrompt: {
      id: 'S03-PRED-1',
      prompt: {
        en: '6-max 100 BB cash against observant opponents who fold most non-premium hands to huge opens. You pick up A♠ A♥ on the Button. Why is a 2.5 BB open generally better than 10 BB?',
        'zh-CN': '6 人 100 BB 现金桌，对手面对超大开池会弃掉大部分非顶级牌。你在按钮位拿到 A♠ A♥。为什么开 2.5 BB 通常优于开 10 BB？',
      },
      options: [
        { id: 'standard', label: { en: '2.5 BB keeps dominated hands (KQ, AJ, 99) in Villain’s elastic calling range and disguises your strength', 'zh-CN': '2.5 BB 能留住对手弹性范围里被压制的牌（KQ、AJ、99）并隐藏牌力' } },
        { id: 'tenx', label: { en: '10 BB is always better because you never want anyone to call AA', 'zh-CN': '10 BB 总是更好，因为拿 AA 不想让人跟注' } },
      ],
      correctOptionId: 'standard',
      revealExplanation: {
        en: 'With AA you WANT dominated hands to put money in. Against elastic opponents, 10× folds out all the hands you crush while telegraphing your exact holding.',
        'zh-CN': '拿 AA 正需要被压制的牌跟注入池。面对弹性对手，10× 会吓跑所有你稳压的牌并暴露手牌。',
      },
    },
    widgetKind: 'range_painter',
    widgetPresetId: 's03_preflop_open',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      rubric({
        itemId: 'S03-RUB-1A',
        moduleId: 'S03',
        objectiveIds: ['S03-O1'],
        scenarioId: 's03-open-raise-vs-limp',
        counterfactualVariantId: 'S03-RUB-1B',
        prompt: {
          en: 'Variant A (6-Max 100 BB Cash, Unopened CO): Folds to you in CO with K♠ Q♠. Choose your preflop line.',
          'zh-CN': '变体 A（6 人 100 BB 现金桌，CO 无人入池）：前面全弃，你在 CO 持 K♠ Q♠。选择翻前路线。',
        },
        cards: { hero: ['Ks', 'Qs'] },
        assumptions: [
          { en: '6-max 100 BB cash, no ante, standard opponents behind.', 'zh-CN': '6 人 100 BB 现金桌，无前注，后位为常规对手。' },
        ],
        actionOptions: [
          { id: 'open_raise', label: { en: 'Open-raise (~2.5 BB)', 'zh-CN': '开池加注（约 2.5 BB）' } },
          { id: 'open_limp', label: { en: 'Open-limp (1 BB)', 'zh-CN': '平跟溜入（1 BB）' } },
          { id: 'fold', label: { en: 'Fold', 'zh-CN': '弃牌' } },
        ],
        acceptedAlternatives: ['open_raise'],
        reasoningOptions: [
          { id: 'fold_eq_thin', label: { en: 'Open-raising builds the pot with a strong suited broadway, generates fold equity, and avoids giving BB a free flop', 'zh-CN': '开池加注既能用强同花高张做大底池、获取弃牌率，又避免让大盲免费看翻牌' }, isCoreCriterion: true },
          { id: 'limp_cheap', label: { en: 'Always limp strong hands to see a cheap multiway flop', 'zh-CN': '强牌总是应该平跟以便低价看多人翻牌' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['fold_eq_thin'],
        disqualifyingMisconceptionIds: ['limp_cheap'],
        hint: { en: 'Think about fold equity, pot building, and denying BB a free flop.', 'zh-CN': '思考弃牌率、做大底池以及不给大盲免费看牌的机会。' },
        feedbackByAction: {
          open_raise: { en: 'Correct—raising first in from CO with KQs is standard in 6-max cash.', 'zh-CN': '正确——6 人现金桌 CO 位持 KQs 开池加注是标准选择。' },
          open_limp: { en: 'Open-limping surrenders initiative and invites cheap multiway calls.', 'zh-CN': '平跟溜入放弃了主动权，并招致廉价多人跟注。' },
          fold: { en: 'KQs is far too strong to fold unopened in the Cutoff.', 'zh-CN': 'KQs 在关煞位无人入池时牌力过强，不应弃牌。' },
        },
        reasoningFeedback: { en: 'In default 6-max cash, raising first in beats open-limping for fold equity, range disguise, and thinning the field.', 'zh-CN': '默认 6 人现金桌中，开池加注在弃牌率、隐藏范围和减少对手数方面全面优于平跟溜入。' },
      }),
      rubric({
        itemId: 'S03-RUB-1B',
        moduleId: 'S03',
        objectiveIds: ['S03-O2'],
        scenarioId: 's03-bb-defense',
        counterfactualVariantId: 'S03-RUB-1A',
        prompt: {
          en: 'Variant B (BB Defense Facing 2.2 BB BTN Open): You are in the BB (already posted 1 BB) with K♠ 7♠. BTN opens to 2.2 BB, SB folds. Incremental call is 1.2 BB into P_elig = 3.7 BB.',
          'zh-CN': '变体 B（大盲位面对 BTN 2.2 BB 开池）：你在大盲（已投 1 BB）持 K♠ 7♠。BTN 开 2.2 BB，SB 弃牌。只需增量跟注 1.2 BB 争夺 P_elig = 3.7 BB。',
        },
        cards: { hero: ['Ks', '7s'] },
        assumptions: [
          { en: 'BTN opens wide (~40%+), Hero closes preflop action, ReqEq = 1.2 / 4.9 ≈ 24.5%.', 'zh-CN': 'BTN 开池较宽（约 40%+），Hero 结束翻前行动，直接赔率约 1.2 / 4.9 ≈ 24.5%。' },
        ],
        actionOptions: [
          { id: 'defend_call', label: { en: 'Call to defend BB (favorable price + closes action)', 'zh-CN': '跟注防守大盲（优质赔率 + 结束翻前行动）' } },
          { id: 'three_bet_light', label: { en: '3-bet as a mixed/blocker defense', 'zh-CN': '作为混合/阻断牌 3-Bet 防守' } },
          { id: 'fold', label: { en: 'Fold K7s', 'zh-CN': '弃掉 K7s' } },
        ],
        acceptedAlternatives: ['defend_call', 'three_bet_light'],
        reasoningOptions: [
          { id: 'bb_price_wide_btn', label: { en: 'Calling only 1.2 BB to close action against a wide BTN range gives favorable pot odds for a suited King', 'zh-CN': '面对宽泛的 BTN 范围只需补 1.2 BB 且直接看翻牌，同花 K 的底池赔率非常划算' }, isCoreCriterion: true },
          { id: 'never_defend_oop', label: { en: 'Never defend BB without a top-5% hand because you are OOP', 'zh-CN': '因为大盲不利位，非前 5% 起手牌一律弃牌' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['bb_price_wide_btn'],
        disqualifyingMisconceptionIds: ['never_defend_oop'],
        hint: { en: 'Check the discounted price (1.2 BB into 3.7 BB) and that nobody can squeeze behind you.', 'zh-CN': '看折扣后的跟注价格（1.2 BB 争 3.7 BB）以及无人能在身后挤压加注。' },
        feedbackByAction: {
          defend_call: { en: 'Full credit—defending K7s by calling is a high-EV BB defense against a 2.2 BB BTN open.', 'zh-CN': '满分——面对 BTN 2.2 BB 开池，大盲跟注防守 K7s 是高 EV 选择。' },
          three_bet_light: { en: 'Full credit—an occasional K7s 3-bet using the King blocker is also a defensible line.', 'zh-CN': '满分——偶尔利用 K 阻断牌用 K7s 进行 3-Bet 也是合理路线。' },
          fold: { en: 'Folding K7s facing 1.2 BB over-folds the Big Blind and lets BTN print profit.', 'zh-CN': '面对 1.2 BB 弃掉 K7s 会过度弃牌，让 BTN 无成本偷盲获利。' },
        },
        reasoningFeedback: { en: 'Discounted call price + closing action + wide BTN range justify much wider BB defense than earlier seats.', 'zh-CN': '折扣价格 + 结束翻前行动 + BTN 宽范围共同支撑大盲更宽的防守频率。' },
      }),
      rubric({
        itemId: 'S03-RUB-2',
        moduleId: 'S03',
        objectiveIds: ['S03-O3'],
        scenarioId: 's03-aa-sizing-elastic',
        prompt: {
          en: 'Range-Elasticity Check: You hold A♥ A♦ UTG (100 BB cash) against observant opponents who call 2.5 BB with ~12% of hands but fold everything except KK/QQ/AK to a 10 BB open. Best open size?',
          'zh-CN': '范围弹性检验：你在 100 BB 现金桌 UTG 持 A♥ A♦，对手面对 2.5 BB 会跟注约 12% 牌，但面对 10 BB 只会留 KK/QQ/AK。最佳开池尺度？',
        },
        cards: { hero: ['Ah', 'Ad'] },
        assumptions: [
          { en: 'Explicit opponent calling model: elastic to open size (folds dominated hands to 10 BB).', 'zh-CN': '明确对手模型：对开池尺度高度弹性（面对 10 BB 弃掉所有被压制中等牌）。' },
        ],
        actionOptions: [
          { id: 'normal_open', label: { en: 'Standard open (2.5–3 BB) to keep dominated hands calling', 'zh-CN': '标准开池（2.5–3 BB）留住被压制手牌跟注' } },
          { id: 'oversize_10bb', label: { en: 'Open to 10 BB to “protect AA”', 'zh-CN': '开池 10 BB“保护 AA”' } },
        ],
        acceptedAlternatives: ['normal_open'],
        reasoningOptions: [
          { id: 'elastic_value', label: { en: 'Against an elastic opponent model, standard sizing extracts more value from dominated hands and protects range balance', 'zh-CN': '面对弹性对手模型，标准尺度能从被压制牌榨取更多价值并保持范围平衡' }, isCoreCriterion: true },
          { id: 'scare_everyone', label: { en: 'Making everyone fold preflop is the highest-EV outcome for AA', 'zh-CN': '让所有人在翻前弃牌是 AA 最高 EV 的结果' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['elastic_value'],
        disqualifyingMisconceptionIds: ['scare_everyone'],
        hint: { en: 'AA dominates 99–JJ and AQ/AJ—do you want them to fold or pay?', 'zh-CN': 'AA 全面压制 99–JJ 与 AQ/AJ——你希望它们弃牌还是付费入池？' },
        feedbackByAction: {
          normal_open: { en: 'Correct—standard sizing maximizes value against elastic opponents and keeps your UTG range disguised.', 'zh-CN': '正确——面对弹性对手，标准尺度既能最大化价值又隐藏了 UTG 范围。' },
          oversize_10bb: { en: 'Oversizing to 10 BB folds out the exact dominated hands that pay off AA under this opponent model.', 'zh-CN': '在此对手模型下，10 BB 超额开池会把本该给 AA 买单的被压制牌全吓跑。' },
        },
        reasoningFeedback: { en: 'Sizing always depends on how Villain’s range responds (elasticity): size up only against inelastic callers, not observant elastic folds.', 'zh-CN': '尺度选择取决于对手范围的弹性：只对无弹性跟注站加码，而不对敏感弃牌者暴露牌力。' },
      }),
    ],
  },

  // =========================================================================
  // S04 — Board Texture & Relative Strength (Rubric, Widget 7)
  // =========================================================================
  {
    moduleId: 'S04',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'S04-O1',
        label: {
          en: 'Classify boards on two axes: Dry/Wet (draw density) and Static/Dynamic (turn/river nut-changing potential)',
          'zh-CN': '用双轴模型分类牌面：干/湿（听牌密度）× 静态/动态（转河牌改写坚果的潜力）',
        },
      },
      {
        id: 'S04-O2',
        label: {
          en: 'Evaluate relative hand strength across postflop buckets rather than absolute hand category alone',
          'zh-CN': '按翻后相对牌力分桶（怪兽/强价值/抓诈唬/听牌/空气）而非绝对牌型评估手牌',
        },
      },
    ],
    assumptions: [
      {
        en: 'Two-axis texture describes board structure—it is NOT a rigid “always bet dry, always check wet” recipe (SPEC_V2 R09).',
        'zh-CN': '双轴牌面结构用于分析胜率变化与范围互动，绝不是“干面必打、湿面必过”的死板公式。',
      },
    ],
    failureModes: [
      {
        en: 'Confusing absolute hand rank with relative strength: a bare top pair is strong on K♠ 7♦ 2♣ rainbow, but fragile on J♥ T♥ 9♣ 4-way.',
        'zh-CN': '混淆绝对牌型与相对牌力：顶对在 K♠ 7♦ 2♣ 彩虹单挑面很强，但在 J♥ T♥ 9♣ 四人底池中却非常脆弱。',
      },
    ],
    explanation: [
      {
        en: 'Evaluate every flop along two independent axes: (1) Dry vs. Wet measures how many flush and straight draws exist right now; (2) Static vs. Dynamic measures how likely the best hand today is to change on the turn or river. K♠ 7♦ 2♣ is Dry & Static; J♥ T♥ 9♠ is Wet & Dynamic; A♠ 8♠ 3♠ (monotone) is Wet yet relatively Static for whoever already holds a flush.',
        'zh-CN': '用两条独立坐标轴评估翻牌：（1）干/湿衡量当前同花与顺子听牌的密集度；（2）静态/动态衡量当前最强牌在转/河牌被反超的概率。K♠ 7♦ 2♣ 属干且静态；J♥ T♥ 9♠ 属湿且动态；A♠ 8♠ 3♠ 单花面听牌多但对已成同花而言相对静态。',
      },
      {
        en: 'Absolute hand categories (like “One Pair”) mean nothing without board texture and opponent ranges. Group your hand by its functional bucket: monsters (want to play for stacks), medium value/bluff-catchers (prefer pot control), strong draws (semi-bluff or call), and low-equity air.',
        'zh-CN': '脱离牌面与范围谈“一对”没有意义。应按功能分桶定位手牌：怪兽牌（愿打大底池）、中等价值/抓诈唬牌（倾向控池）、强听牌（半诈唬或跟注）与低胜率空气牌。',
      },
    ],
    workedExample: {
      id: 'S04-WE-1',
      title: {
        en: 'Worked Example: Same Top Pair (K♦ Q♣) on Two Textures',
        'zh-CN': '示例：同一手顶对（K♦ Q♣）在两种牌面上的相对牌力',
      },
      setup: {
        en: 'Hero holds K♦ Q♣. Compare Board 1 (K♠ 7♣ 2♦ rainbow, heads-up) vs. Board 2 (K♥ J♥ T♥ monotone connected, 3-way).',
        'zh-CN': 'Hero 持 K♦ Q♣。对比牌面 1（K♠ 7♣ 2♦ 彩虹单挑）与牌面 2（K♥ J♥ T♥ 单花连张三人池）。',
      },
      cards: { hero: ['Kd', 'Qc'], board: ['Kh', 'Jh', 'Th'] },
      walkthrough: [
        { en: '1. On K♠ 7♣ 2♦ (Dry & Static), KQ is a clear strong value hand—very few turn cards complete draws.', 'zh-CN': '1. 在 K♠ 7♣ 2♦（干且静态）上，KQ 是清晰的强价值牌，极少转牌会改写局势。' },
        { en: '2. On K♥ J♥ T♥ (Wet & Dynamic 3-way), KQ without a heart is downgraded to a fragile bluff-catcher facing flushes, straights, two pairs, and sets.', 'zh-CN': '2. 在 K♥ J♥ T♥（湿且动态三人池）上，无红桃的 KQ 降级为脆弱的抓诈唬牌，面对大量同花、顺子、两对与暗三。' },
      ],
      takeaway: {
        en: 'Relative hand strength depends on board texture, opponent ranges, and number of players.',
        'zh-CN': '相对牌力由牌面结构、对手范围与玩家人数共同决定。',
      },
    },
    predictionPrompt: {
      id: 'S04-PRED-1',
      prompt: {
        en: 'Which flop is BEST classified as Wet & Dynamic?',
        'zh-CN': '以下哪组翻牌最符合“湿润且动态（Wet & Dynamic）”？',
      },
      options: [
        { id: 'wet_dyn', label: { en: 'J♥ T♥ 8♠ (flush draw + numerous straight draws + overcard danger)', 'zh-CN': 'J♥ T♥ 8♠（同花听牌 + 大量顺子听牌 + 高张风险）' } },
        { id: 'dry_stat', label: { en: 'A♠ 7♦ 2♣ (rainbow, disconnected)', 'zh-CN': 'A♠ 7♦ 2♣（彩虹、不相连）' } },
      ],
      correctOptionId: 'wet_dyn',
      revealExplanation: {
        en: 'J♥ T♥ 8♠ has dense straight/flush draws and dozens of turn cards that can change the best hand.',
        'zh-CN': 'J♥ T♥ 8♠ 同时充满顺子与同花听牌，大量转牌都会彻底改变最强牌归属。',
      },
    },
    widgetKind: 'contrast_trainer',
    widgetPresetId: 's04_texture_contrast',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      rubric({
        itemId: 'S04-RUB-1A',
        moduleId: 'S04',
        objectiveIds: ['S04-O1', 'S04-O2'],
        scenarioId: 's04-dry-static',
        counterfactualVariantId: 'S04-RUB-1B',
        prompt: {
          en: 'Variant A (Dry & Static HU): You open BTN with A♦ T♦, BB calls. Flop is A♠ 7♣ 2♦. Classify your hand’s relative strength and plan.',
          'zh-CN': '变体 A（干且静态单挑）：你 BTN 持 A♦ T♦ 开池，BB 跟注。翻牌 A♠ 7♣ 2♦。评估相对牌力与计划。',
        },
        cards: { hero: ['Ad', 'Td'], board: ['As', '7c', '2d'] },
        assumptions: [
          { en: 'Heads-up 100 BB, BTN vs. BB wide calling range.', 'zh-CN': '单挑 100 BB，BTN 对抗宽泛的大盲跟注范围。' },
        ],
        actionOptions: [
          { id: 'strong_value', label: { en: 'Strong top pair (value bet or controlled value across streets)', 'zh-CN': '强顶对（可价值下注或分街控池拿价值）' } },
          { id: 'check_back_pot_control', label: { en: 'Check back occasionally for pot control / deception', 'zh-CN': '偶尔过牌控池或隐藏牌力' } },
          { id: 'fold_to_check', label: { en: 'Treat as weak air and give up', 'zh-CN': '视作空气牌直接放弃' } },
        ],
        acceptedAlternatives: ['strong_value', 'check_back_pot_control'],
        reasoningOptions: [
          { id: 'dry_static_at', label: { en: 'On dry, static A72r against a wide BB range, AT beats many weaker Ax and pairs with low draw danger', 'zh-CN': '在干燥静态的 A72 彩虹面面对宽大盲范围，AT 压制大量弱 Ax 与中对，听牌威胁极低' }, isCoreCriterion: true },
          { id: 'always_shove_tp', label: { en: 'Top pair is always the nuts regardless of board texture', 'zh-CN': '无论牌面如何，顶对永远是坚果' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['dry_static_at'],
        disqualifyingMisconceptionIds: ['always_shove_tp'],
        hint: { en: 'How many draws exist on A♠ 7♣ 2♦?', 'zh-CN': '观察 A♠ 7♣ 2♦ 上有多少听牌？' },
        feedbackByAction: {
          strong_value: { en: 'Full credit—AT is a comfortable value hand on dry A72r vs. BB.', 'zh-CN': '满分——在干燥 A72r 面对大盲，AT 是稳健的价值牌。' },
          check_back_pot_control: { en: 'Full credit—checking back occasionally to protect your checking range and induce bluffs is also sound.', 'zh-CN': '满分——偶尔过牌控池并保护过牌范围也是合理路线。' },
          fold_to_check: { en: 'Giving up top pair decent kicker on A72r throws away substantial equity.', 'zh-CN': '在 A72r 放弃中强踢脚顶对会白白浪费大量胜率。' },
        },
        reasoningFeedback: { en: 'Dry static boards keep equity distributions stable across streets.', 'zh-CN': '干且静态的牌面让跨街胜率分布保持稳定。' },
      }),
      rubric({
        itemId: 'S04-RUB-1B',
        moduleId: 'S04',
        objectiveIds: ['S04-O1', 'S04-O2'],
        scenarioId: 's04-wet-dynamic',
        counterfactualVariantId: 'S04-RUB-1A',
        prompt: {
          en: 'Variant B (Wet & Dynamic 3-Way): Same A♦ T♦, but now 3-way on A♥ Q♥ J♥ and SB leads full pot. How has A♦ T♦’s relative strength changed?',
          'zh-CN': '变体 B（湿润动态三人池）：同样 A♦ T♦，但现在是三人底池，牌面 A♥ Q♥ J♥ 且小盲主动满池下注。A♦ T♦ 的相对牌力有何变化？',
        },
        cards: { hero: ['Ad', 'Td'], board: ['Ah', 'Qh', 'Jh'] },
        assumptions: [
          { en: '3-way pot, monotone connected board, Hero holds zero hearts, SB bets 100% pot.', 'zh-CN': '三人底池、单花连张面，Hero 无红桃，小盲领先满池下注。' },
        ],
        actionOptions: [
          { id: 'cautious_fold', label: { en: 'Downgraded to marginal/weak—fold facing a 3-way full-pot lead without a heart', 'zh-CN': '降级为边缘/弱牌——三人池无红桃面对满池领先下注可弃牌' } },
          { id: 'raise_stacks', label: { en: 'Raise to get 100 BB in immediately because you have top pair', 'zh-CN': '立即加注打光 100 BB，因为你有顶对' } },
        ],
        acceptedAlternatives: ['cautious_fold'],
        reasoningOptions: [
          { id: 'downgraded_wet', label: { en: 'Monotone AQJ heavily favors flushes, straights (KT), and two pairs—naked AT without a heart is heavily downgraded', 'zh-CN': '单花 AQJ 牌面充斥同花、顺子（KT）与两对，无红桃的裸 AT 相对牌力大幅下降' }, isCoreCriterion: true },
          { id: 'never_fold_top_pair', label: { en: 'Never fold top pair on the flop', 'zh-CN': '翻牌圈绝不弃掉顶对' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['downgraded_wet'],
        disqualifyingMisconceptionIds: ['never_fold_top_pair'],
        hint: { en: 'Count how many better hands (flushes, KT straights, AQ/AJ/QJ, sets) exist on A♥ Q♥ J♥.', 'zh-CN': '数一数 A♥ Q♥ J♥ 上有多少更强的成牌（同花、KT 顺子、两对、暗三）。' },
        feedbackByAction: {
          cautious_fold: { en: 'Correct—relative strength plummeted on monotone AQJ 3-way without a heart.', 'zh-CN': '正确——无红桃的 AT 在三人单花 AQJ 面上相对牌力骤降。' },
          raise_stacks: { en: 'Piling 100 BB in with naked AT here isolates you against flushes, straights, and two pairs.', 'zh-CN': '此时用裸 AT 打光 100 BB 只会被同花、顺子与两对全面压制。' },
        },
        reasoningFeedback: { en: 'Counterfactual takeaway: identical hand (A♦ T♦), yet board texture + multiway action flips it from strong value to a fold.', 'zh-CN': '对照结论：同一手 A♦ T♦，牌面结构与人数变化使其从强价值牌变为弃牌。' },
      }),
      rubric({
        itemId: 'S04-RUB-2',
        moduleId: 'S04',
        objectiveIds: ['S04-O1'],
        scenarioId: 's04-no-auto-recipe',
        prompt: {
          en: 'Why does SPEC_V2 warn against the simplified rule “always c-bet 100% on dry boards and always check wet boards”?',
          'zh-CN': '为什么课程警告不要死记“干面 100% 持续下注、湿面永远过牌”的机械口诀？',
        },
        assumptions: [
          { en: 'Board texture interacts with both players’ ranges and positions.', 'zh-CN': '牌面结构必须结合双方范围与位置共同分析。' },
        ],
        actionOptions: [
          { id: 'range_interaction', label: { en: 'Because range advantage and position matter—a dry low board (7♣ 4♦ 2♠) can favor the BB caller more than an early opener', 'zh-CN': '因为范围优势与位置同样关键——干燥小牌面（7♣ 4♦ 2♠）往往更有利于大盲跟注者而非前位开池者' } },
          { id: 'recipe_always_true', label: { en: 'Actually that recipe is always optimal regardless of ranges', 'zh-CN': '其实这个口诀在任何范围下都是最优的' } },
        ],
        acceptedAlternatives: ['range_interaction'],
        reasoningOptions: [
          { id: 'ranges_plus_texture', label: { en: 'Strategy depends on how each player’s range connects with the texture, not texture labels in isolation', 'zh-CN': '策略取决于双方范围与牌面的契合度，而非孤立的干湿标签' }, isCoreCriterion: true },
          { id: 'ignore_ranges', label: { en: 'You only need to look at the 3 flop cards and ignore preflop positions', 'zh-CN': '只需看三张翻牌，无需考虑翻前位置与范围' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['ranges_plus_texture'],
        disqualifyingMisconceptionIds: ['ignore_ranges'],
        hint: { en: 'Who holds more sets and two pairs on 6♠ 5♦ 2♣: a tight UTG opener or a wide BB caller?', 'zh-CN': '在 6♠ 5♦ 2♣ 上，紧手 UTG 开池者还是宽范围 BB 跟注者拥有更多暗三和两对？' },
        feedbackByAction: {
          range_interaction: { en: 'Exactly right—texture is one input alongside range advantage, nut advantage, and position.', 'zh-CN': '非常准确——牌面结构只是输入之一，必须结合范围优势、坚果优势与位置。' },
          recipe_always_true: { en: 'Auto-c-betting every dry low board into a BB range full of sets and two pairs is a classic leak.', 'zh-CN': '在干燥小牌面上无脑对充满两对暗三的大盲范围持续下注是典型漏洞。' },
        },
        reasoningFeedback: { en: 'Never separate board texture from the two ranges contesting the pot.', 'zh-CN': '切勿脱离双方范围孤立地套用牌面口诀。' },
      }),
    ],
  },

  // =========================================================================
  // S05 — Reasons to Bet & Checking Strong Hands (Rubric, Widget 7)
  // =========================================================================
  {
    moduleId: 'S05',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'S05-O1',
        label: {
          en: 'Identify overlapping motives for betting: value, bluff, semi-bluff, and equity denial/protection',
          'zh-CN': '辨析下注的复合动机：价值、诈唬、半诈唬与权益剥夺（保护）',
        },
      },
      {
        id: 'S05-O2',
        label: {
          en: 'Explain when checking medium-strong or trap hands outperforms betting',
          'zh-CN': '理解何时用中等强牌或强牌过牌控池/诱导优于直接下注',
        },
      },
    ],
    assumptions: [
      {
        en: 'Betting motives often overlap (e.g., betting a medium pair can both extract thin value from draws and deny free equity to overcards).',
        'zh-CN': '下注动机常常重叠（例如中等对子下注既可能从听牌拿薄价值，也能剥夺高张免费看牌的胜率）。',
      },
    ],
    failureModes: [
      {
        en: '“Static aggression”: always betting whenever you have a pair or always bluffing whenever you miss, ignoring whether worse hands call or better hands fold.',
        'zh-CN': '“静态激进”：只要有对子就必打、只要没中就必诈唬，而不问更差牌会不会跟或更强牌会不会弃。',
      },
    ],
    explanation: [
      {
        en: 'Every bet should answer a clear question: how does putting chips in improve my EV over checking? Value bets aim to get called by worse hands; bluffs aim to fold out better hands; semi-bluffs combine fold equity with backup outs; and protection (equity denial) prevents opponents from realizing live overcard/draw equity for free.',
        'zh-CN': '每次下注都要回答：往底池投入筹码如何比过牌带来更高 EV？价值下注期待更差牌跟注；诈唬期待更强牌弃牌；半诈唬结合弃牌率与补牌；权益剥夺（保护）则阻止对手免费实现高张或弱听牌胜率。',
      },
      {
        en: 'Checking strong or medium-strong hands is often superior when (1) your hand is a clear bluff-catcher that only gets called by better and folds out worse (“way ahead / way behind”), (2) you hold a monster that heavily blocks Villain’s continuing range, or (3) checking induces bluffs from an aggressive opponent.',
        'zh-CN': '在以下情况中，强牌或中强牌过牌往往更优：（1）处于“遥遥领先或遥遥落后”局面，下注只会吓跑更差牌、留下更强牌；（2）手握强牌且严重阻断对手继续范围；（3）过牌可诱导激进对手主动诈唬。',
      },
    ],
    workedExample: {
      id: 'S05-WE-1',
      title: {
        en: 'Worked Example: Checking Back Q♠ Q♦ on A♣ 8♦ 3♠',
        'zh-CN': '示例：A♣ 8♦ 3♠ 牌面持 Q♠ Q♦ 过牌控池',
      },
      setup: {
        en: 'Heads-up, Hero opened BTN with Q♠ Q♦, BB called. Flop A♣ 8♦ 3♠. BB checks.',
        'zh-CN': '单挑，Hero 按钮位持 Q♠ Q♦ 开池，大盲跟注。翻牌 A♣ 8♦ 3♠，大盲过牌。',
      },
      cards: { hero: ['Qs', 'Qd'], board: ['Ac', '8d', '3s'] },
      walkthrough: [
        { en: '1. Against a large bet, most worse hands fold while Ax happily calls—classic way-ahead / way-behind.', 'zh-CN': '1. 若大额下注，多数更差牌会弃牌，而所有 Ax 都会轻松跟注——典型的“遥遥领先或遥遥落后”。' },
        { en: '2. Checking back keeps BB’s bluffs and weaker pairs in the pot while controlling pot size against Ax.', 'zh-CN': '2. 过牌既能留住对手的诈唬与更弱对子，又能在面对 Ax 时控制底池大小。' },
      ],
      takeaway: {
        en: 'Checking is an active strategic weapon, not weakness.',
        'zh-CN': '过牌是主动的战略武器，绝非软弱。',
      },
    },
    predictionPrompt: {
      id: 'S05-PRED-1',
      prompt: {
        en: 'On the river you hold second pair on a dry board. If you bet big, Villain folds all weaker hands and calls only with top pair or better. Should you bet or check?',
        'zh-CN': '河牌干燥面你持中对。若你大额下注，对手会弃掉所有更差牌，只用顶对及以上跟注。你应下注还是过牌？',
      },
      options: [
        { id: 'check', label: { en: 'Check—betting isolates you against better hands and folds out worse', 'zh-CN': '过牌——下注只会把更差牌打跑、留下更强牌' } },
        { id: 'bet', label: { en: 'Bet big anyway to be aggressive', 'zh-CN': '照样大额下注以保持激进' } },
      ],
      correctOptionId: 'check',
      revealExplanation: {
        en: 'When worse hands fold and better hands call, betting burns EV. Check to realize your showdown value.',
        'zh-CN': '当更差牌全弃、更强牌全跟时，下注是在主动亏损 EV。过牌即可兑现摊牌价值。',
      },
    },
    widgetKind: 'contrast_trainer',
    widgetPresetId: 's05_bet_vs_check',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      rubric({
        itemId: 'S05-RUB-1A',
        moduleId: 'S05',
        objectiveIds: ['S05-O1'],
        scenarioId: 's05-river-vs-station',
        counterfactualVariantId: 'S05-RUB-1B',
        prompt: {
          en: 'Variant A (vs. Passive Calling Station): River is K♠ 9♦ 6♣ 2♠ 4♥. You hold Q♥ J♥ (missed straight, Queen-high). Opponent calls down with any pair. Choose your action.',
          'zh-CN': '变体 A（对抗被动跟注站）：河牌 K♠ 9♦ 6♣ 2♠ 4♥。你持 Q♥ J♥（错失顺子，Q 高）。对手拿任何对子都会跟注到底。选择动作。',
        },
        cards: { hero: ['Qh', 'Jh'], board: ['Ks', '9d', '6c', '2s', '4h'] },
        assumptions: [
          { en: 'Explicit opponent profile: Passive Calling Station (rarely folds any pair on river).', 'zh-CN': '明确对手画像：被动跟注站（河牌几乎不弃任何对子）。' },
        ],
        actionOptions: [
          { id: 'check_giveup', label: { en: 'Check / give up (bluffing lacks fold equity vs. calling station)', 'zh-CN': '过牌放弃（对抗跟注站缺乏弃牌率）' } },
          { id: 'bluff_pot', label: { en: 'Bluff full pot because you missed', 'zh-CN': '因为听牌没中，满池诈唬' } },
        ],
        acceptedAlternatives: ['check_giveup'],
        reasoningOptions: [
          { id: 'no_fold_eq', label: { en: 'A pure bluff needs fold equity > α; against a calling station who calls any pair, bluffing is −EV', 'zh-CN': '纯诈唬需要弃牌率高于 α；对抗任何对子都跟注的对手，诈唬是负 EV' }, isCoreCriterion: true },
          { id: 'always_bluff_missed', label: { en: 'You must always bluff missed draws on the river', 'zh-CN': '河牌听牌落空就必须诈唬' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['no_fold_eq'],
        disqualifyingMisconceptionIds: ['always_bluff_missed'],
        hint: { en: 'Can a bluff profit if Villain refuses to fold better hands?', 'zh-CN': '如果对手不弃更强牌，纯诈唬能盈利吗？' },
        feedbackByAction: {
          check_giveup: { en: 'Correct—respecting low fold equity against a calling station saves chips.', 'zh-CN': '正确——面对跟注站克制诈唬可以省下大量筹码。' },
          bluff_pot: { en: 'Bluffing into a calling station who never folds pairs burns chips.', 'zh-CN': '对着不弃对子的跟注站诈唬只会白白送筹码。' },
        },
        reasoningFeedback: { en: 'Bluffing is only profitable when actual fold equity exceeds your sizing’s break-even α.', 'zh-CN': '只有当真实弃牌率超过尺度对应的平衡点 α 时，纯诈唬才盈利。' },
      }),
      rubric({
        itemId: 'S05-RUB-1B',
        moduleId: 'S05',
        objectiveIds: ['S05-O1'],
        scenarioId: 's05-river-vs-folder',
        counterfactualVariantId: 'S05-RUB-1A',
        prompt: {
          en: 'Variant B (vs. Tight Folder, Same River): Identical river K♠ 9♦ 6♣ 2♠ 4♥ and same Q♥ J♥, but now Villain is a Tight-Passive Folder who folds 60%+ of one-pair hands to a 75% pot bet.',
          'zh-CN': '变体 B（对抗紧弱弃牌者，同河牌）：同样河牌 K♠ 9♦ 6♣ 2♠ 4♥ 与 Q♥ J♥，但对手是紧弱型玩家，面对 75% 底池下注会弃掉 60% 以上的单对牌。',
        },
        cards: { hero: ['Qh', 'Jh'], board: ['Ks', '9d', '6c', '2s', '4h'] },
        assumptions: [
          { en: 'Explicit opponent profile: Tight-Passive Folder (folds >60% vs. 75% pot; α for 75% pot is 42.9%).', 'zh-CN': '明确对手画像：紧弱弃牌者（面对 75% 底池弃牌率 >60%，远超平衡点 α = 42.9%）。' },
        ],
        actionOptions: [
          { id: 'bluff_75', label: { en: 'Bluff ~75% pot (observed fold equity > 42.9% α)', 'zh-CN': '诈唬约 75% 底池（弃牌率远超 42.9% 平衡点）' } },
          { id: 'check_giveup', label: { en: 'Check and lose at showdown', 'zh-CN': '过牌并在摊牌落败' } },
        ],
        acceptedAlternatives: ['bluff_75'],
        reasoningOptions: [
          { id: 'exceeds_alpha', label: { en: 'Against an opponent folding 60%+ to a bet needing 42.9% folds, bluffing is strongly +EV', 'zh-CN': '面对弃牌率超 60% 的对手，75% 底池诈唬只需 42.9% 弃牌率即可大幅盈利' }, isCoreCriterion: true },
          { id: 'never_bluff', label: { en: 'Never bluff on the river because you might get called', 'zh-CN': '河牌绝不诈唬，因为万一被跟注就输了' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['exceeds_alpha'],
        disqualifyingMisconceptionIds: ['never_bluff'],
        hint: { en: 'Compare Villain’s 60%+ fold frequency to α = 0.75 / 1.75 = 42.9%.', 'zh-CN': '比较对手 60%+ 的弃牌率与 α = 0.75 / 1.75 = 42.9%。' },
        feedbackByAction: {
          bluff_75: { en: 'Correct—when fold equity clearly exceeds α, bluffing a zero-showdown hand prints EV.', 'zh-CN': '正确——当弃牌率明显高于 α 时，用无摊牌价值的牌诈唬能稳定获利。' },
          check_giveup: { en: 'Checking Q-high concedes a pot where Villain folds well above the 42.9% threshold.', 'zh-CN': '过牌放弃会错失对手高频弃牌带来的明显正 EV。' },
        },
        reasoningFeedback: { en: 'Counterfactual takeaway (Misconception #9): identical cards and board, yet changing Villain’s profile flips the optimal line from give-up to bluff.', 'zh-CN': '对照结论（误区 #9）：底牌与牌面完全一致，仅对手画像改变就使最优策略从放弃反转为诈唬。' },
      }),
      rubric({
        itemId: 'S05-RUB-2',
        moduleId: 'S05',
        objectiveIds: ['S05-O2'],
        scenarioId: 's05-check-strong-trap',
        prompt: {
          en: 'You flop top full house (A♠ A♦ on A♥ K♣ K♦) in position against an aggressive opponent who loves to bluff when checked to. Why can checking back flop outperform betting?',
          'zh-CN': '你在有利位翻牌击中顶级葫芦（A♠ A♦，公牌 A♥ K♣ K♦），对手十分激进且见你过牌就爱诈唬。为何翻牌过牌可能优于直接下注？',
        },
        cards: { hero: ['As', 'Ad'], board: ['Ah', 'Kc', 'Kd'] },
        assumptions: [
          { en: 'Board is completely locked up; Hero holds two Aces (heavily blocking Ax continuing hands).', 'zh-CN': '牌面彻底锁定；Hero 手握两张 A，严重阻断对手持有 Ax 跟注的组合。' },
        ],
        actionOptions: [
          { id: 'check_induce', label: { en: 'Check back to let Villain catch up or bluff on turn/river', 'zh-CN': '过牌诱导对手转河牌诈唬或击中第二大牌' } },
          { id: 'small_bet', label: { en: 'Small bet (25%–33% pot) to build pot against Kx/pairs', 'zh-CN': '小额下注（25%–33% 底池）对抗 Kx 或对子做大底池' } },
          { id: 'overbet_jam', label: { en: 'Shove 10× pot immediately for “protection”', 'zh-CN': '立即全下 10 倍底池“保护手牌”' } },
        ],
        acceptedAlternatives: ['check_induce', 'small_bet'],
        reasoningOptions: [
          { id: 'blocks_continues_no_draws', label: { en: 'Hero needs virtually zero protection and blocks Ax, so slow-playing or tiny sizing keeps Villain’s bluffs and weaker hands in', 'zh-CN': 'Hero 几乎无需保护且阻断了 Ax，慢打或极小尺度才能留住对手的诈唬与弱牌' }, isCoreCriterion: true },
          { id: 'must_protect_full_house', label: { en: 'Aces full of Kings is vulnerable and must shove to deny equity', 'zh-CN': 'A 葫芦很脆弱，必须全下剥夺对手胜率' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['blocks_continues_no_draws'],
        disqualifyingMisconceptionIds: ['must_protect_full_house'],
        hint: { en: 'How many hands can outdraw Aces full of Kings, and how many hands can call a huge flop bet?', 'zh-CN': '几乎没有牌能反超 A 葫芦，大额下注只会吓跑所有对手的诈唬。' },
        feedbackByAction: {
          check_induce: { en: 'Full credit—checking back locks in Villain’s bluffs and gives them room to turn a pair.', 'zh-CN': '满分——过牌能完美诱使激进对手在转河牌开火或击中次强牌。' },
          small_bet: { en: 'Full credit—a tiny bet can also keep wide ranges calling while starting pot growth.', 'zh-CN': '满分——极小尺度下注也能留住宽范围并开始做大底池。' },
          overbet_jam: { en: 'Shoving 10× pot folds out everything except quads/Kx and wastes your invulnerable monster.', 'zh-CN': '直接全下 10 倍底池会吓跑几乎所有非坚果牌，浪费了极强牌的盈利潜力。' },
        },
        reasoningFeedback: { en: 'Strong hands that need no protection and block Villain’s calls are prime candidates for checking or small sizing.', 'zh-CN': '无需保护且阻断对手跟注范围的怪兽牌，最适合过牌诱导或小尺度慢打。' },
      }),
    ],
  },

  // =========================================================================
  // S06 — Bet Sizing & Stack Geometry (SPR) (Mixed: Exact SPR + Rubric)
  // =========================================================================
  {
    moduleId: 'S06',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'S06-O1',
        label: {
          en: 'Compute Stack-to-Pot Ratio (SPR) including pairwise minimum stack in multiway pots and geometric sizing',
          'zh-CN': '计算筹码底池比（SPR，含多人底池两两最小有效后手）与等比几何下注尺度',
        },
      },
      {
        id: 'S06-O2',
        label: {
          en: 'Choose bet sizes using range elasticity, board dynamics, and SPR heuristics without rigid auto-stack-off rules',
          'zh-CN': '结合范围弹性、牌面动态与 SPR 区间选择下注尺度，避免机械全下口诀',
        },
      },
    ],
    assumptions: [
      {
        en: 'Geometric sizing formula b = ((1 + 2·SPR)^(1/n) − 1) / 2 assumes heads-up, equal pot fractions across n streets, no raises, and no rake.',
        'zh-CN': '几何尺度公式 b = ((1 + 2·SPR)^(1/n) − 1) / 2 假设单挑、n 条街等比例下注、无加注且无抽水。',
      },
      {
        en: '5-band SPR zones (0–2, 2–4, 4–9, 9–13, 13+) are heuristic planning guides, never automatic stack-off mandates.',
        'zh-CN': '五段 SPR 区间（0–2、2–4、4–9、9–13、13+）是规划参考，绝非无脑全下指令。',
      },
    ],
    failureModes: [
      {
        en: 'Using your own 200 BB stack to compute SPR when your sole opponent only has 40 BB left (effective stack is min(200, 40) = 40 BB).',
        'zh-CN': '对手仅剩 40 BB 却按自己的 200 BB 计算 SPR（有效后手应为 min(200, 40) = 40 BB）。',
      },
      {
        en: 'Using tiny 25% pot bets across 3 streets at SPR 13 and realizing on the river you still have 8× pot behind with the nuts.',
        'zh-CN': 'SPR = 13 时连续三条街小额下注，到河牌手握坚果却发现后手还剩 8 倍底池打不完。',
      },
    ],
    explanation: [
      {
        en: 'Stack-to-Pot Ratio (SPR) = Effective Stack / Current Pot. Low SPR (0–4, common in 3-bet/4-bet pots) compresses future leverage so strong one-pair hands often commit comfortably, while high SPR (9–13+, single-raised deep pots) favors hands that can make straights, flushes, sets, and nutted combinations.',
        'zh-CN': '筹码底池比 SPR = 有效后手 / 当前底池。低 SPR（0–4，常见于 3-Bet/4-Bet 底池）压缩了后续操作空间，强单对更容易打光；高 SPR（9–13+，深筹码单次加注池）则更偏爱能做成暗三、顺子、同花的坚果潜力牌。',
      },
      {
        en: 'Geometric sizing tells you the equal pot fraction b needed to get stacks all-in smoothly over n remaining streets: b = ((1 + 2·SPR)^(1/n) − 1) / 2. For example, SPR = 4 over 2 streets requires 100% pot twice (1 + 2(4) = 9, √9 = 3, (3−1)/2 = 1.0); SPR = 4 over 3 streets requires ~54.0% pot three times; SPR = 13 over 3 streets requires 100% pot three times.',
        'zh-CN': '等比几何尺度给出在剩余 n 条街内平滑打光有效后手所需的每街底池比例：b = ((1 + 2·SPR)^(1/n) − 1) / 2。例如 SPR = 4 分 2 街打光需每街 100% 底池；分 3 街需每街约 54.0%；SPR = 13 分 3 街打光需每街 100% 底池。',
      },
    ],
    workedExample: {
      id: 'S06-WE-1',
      title: {
        en: 'Worked Example: SPR = 4 Across 2 Streets vs. 3 Streets',
        'zh-CN': '示例：SPR = 4 分 2 街与分 3 街的几何尺度',
      },
      setup: {
        en: 'Flop pot is 20 BB; effective stack behind is 80 BB, so SPR = 80 / 20 = 4.0.',
        'zh-CN': '翻牌底池 20 BB；剩余有效后手 80 BB，故 SPR = 80 / 20 = 4.0。',
      },
      walkthrough: [
        { en: '1. Over 2 streets (n = 2): bet 100% pot (20 BB → pot 60 BB, stack 60 BB) then shove 100% pot (60 BB). Geometric fraction = 100%.', 'zh-CN': '1. 分 2 街（n = 2）：首街满池 20 BB（底池变 60 BB、剩 60 BB），次街全下满池 60 BB。几何比例 = 100%。' },
        { en: '2. Over 3 streets (n = 3): ((1 + 8)^(1/3) − 1) / 2 ≈ 54.0% pot on flop, turn, and river.', 'zh-CN': '2. 分 3 街（n = 3）：((1 + 8)^(1/3) − 1) / 2 ≈ 54.0% 底池，翻牌、转牌、河牌均下 54% 底池即可恰好打光。' },
      ],
      takeaway: {
        en: 'Plan sizing across streets using SPR rather than picking random numbers on each street.',
        'zh-CN': '用 SPR 统筹多街下注尺度，而非每条街随手拍数字。',
      },
    },
    predictionPrompt: {
      id: 'S06-PRED-1',
      prompt: {
        en: 'Pot is 25 BB. Hero has 150 BB behind and Villain has 50 BB behind. What is the heads-up SPR?',
        'zh-CN': '底池 25 BB。Hero 后手 150 BB，对手后手 50 BB。单挑 SPR 是多少？',
      },
      options: [
        { id: 'two', label: { en: 'SPR = 2.0 (effective stack 50 / pot 25)', 'zh-CN': 'SPR = 2.0（有效后手 50 / 底池 25）' } },
        { id: 'six', label: { en: 'SPR = 6.0 (150 / 25)', 'zh-CN': 'SPR = 6.0（150 / 25）' } },
      ],
      correctOptionId: 'two',
      revealExplanation: {
        en: 'Effective stack is min(150, 50) = 50 BB, so SPR = 50 / 25 = 2.0.',
        'zh-CN': '有效后手为 min(150, 50) = 50 BB，故 SPR = 50 / 25 = 2.0。',
      },
    },
    widgetKind: 'contrast_trainer',
    widgetPresetId: 's06_spr_geometry',
    assessmentItems: [
      exact({
        itemId: 'S06-Q1',
        moduleId: 'S06',
        objectiveIds: ['S06-O1'],
        fixtureId: 's06-spr-eff',
        prompt: {
          en: 'Flop pot is 10 BB. Hero has 120 BB, Villain A has 40 BB, Villain B has 80 BB. What is Hero’s pairwise SPR against Villain A?',
          'zh-CN': '翻牌底池 10 BB。Hero 后手 120 BB，对手 A 后手 40 BB，对手 B 后手 80 BB。Hero 对阵对手 A 的两两 SPR 是多少？',
        },
        hint: { en: 'Pairwise effective stack with A is min(120, 40) = 40 BB.', 'zh-CN': '与对手 A 的两两有效后手为 min(120, 40) = 40 BB。' },
        options: [
          { id: 'a', label: { en: '4.0 (40 / 10)', 'zh-CN': '4.0（40 / 10）' } },
          { id: 'b', label: { en: '12.0 (120 / 10)', 'zh-CN': '12.0（120 / 10）' } },
          { id: 'c', label: { en: '8.0 (80 / 10)', 'zh-CN': '8.0（80 / 10）' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['SPR_EFFECTIVE_STACK'],
        feedbackByError: { default: { en: 'Pairwise effective stack between Hero and Villain A is min(120, 40) = 40 BB; 40 / 10 = 4.0.', 'zh-CN': 'Hero 与对手 A 的有效后手为 min(120, 40) = 40 BB，SPR = 40 / 10 = 4.0。' } },
        correctFeedback: { en: 'Correct—always use pairwise minimum effective stack in multiway pots.', 'zh-CN': '正确——多人底池中须按两两最小有效后手计算 SPR。' },
      }),
      exact({
        itemId: 'S06-Q2',
        moduleId: 'S06',
        objectiveIds: ['S06-O1'],
        fixtureId: 's06-geom-13',
        prompt: {
          en: 'Heads-up flop with SPR = 13. What equal pot-fraction bet across 3 streets (flop, turn, river) puts stacks all-in smoothly?',
          'zh-CN': '单挑翻牌 SPR = 13。在翻牌、转牌、河牌连续 3 条街等比例下注，每街下多少倍底池恰好打光？',
        },
        hint: { en: '((1 + 2×13)^(1/3) − 1) / 2 = (27^(1/3) − 1) / 2.', 'zh-CN': '计算 ((1 + 2×13)^(1/3) − 1) / 2 = (3 − 1) / 2。' },
        options: [
          { id: 'a', label: { en: '100% pot on each of the 3 streets', 'zh-CN': '每条街 100% 满池' } },
          { id: 'b', label: { en: '50% pot on each of the 3 streets', 'zh-CN': '每条街 50% 半池' } },
          { id: 'c', label: { en: '33% pot on each of the 3 streets', 'zh-CN': '每条街 33% 底池' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['SPR_EFFECTIVE_STACK'],
        feedbackByError: { default: { en: '1 + 2(13) = 27; cube root is 3; (3 − 1) / 2 = 1.0 = 100% pot per street.', 'zh-CN': '1 + 2×13 = 27，开立方得 3，(3 − 1) / 2 = 1.0，即每街 100% 满池。' } },
        correctFeedback: { en: 'Correct—SPR 13 is the exact 3-street full-pot geometric benchmark.', 'zh-CN': '正确——SPR = 13 正是 3 街满池的几何基准点。' },
      }),
    ],
    remediationItems: [
      exact({
        itemId: 'S06-REM-1',
        moduleId: 'S06',
        objectiveIds: ['S06-O1'],
        fixtureId: 's06-rem-spr',
        isRemediationPool: true,
        prompt: {
          en: 'Fresh Check: Pot is 15 BB, Hero has 90 BB, Villain has 60 BB. What is the effective SPR?',
          'zh-CN': '新题复测：底池 15 BB，Hero 90 BB，对手 60 BB。有效 SPR 是多少？',
        },
        hint: { en: 'min(90, 60) / 15.', 'zh-CN': 'min(90, 60) / 15。' },
        options: [
          { id: 'a', label: { en: '4.0 (60 / 15)', 'zh-CN': '4.0（60 / 15）' } },
          { id: 'b', label: { en: '6.0 (90 / 15)', 'zh-CN': '6.0（90 / 15）' } },
        ],
        expectedOptionId: 'a',
        criticalTags: ['SPR_EFFECTIVE_STACK'],
        feedbackByError: { default: { en: 'Effective stack is 60 BB, so SPR = 60 / 15 = 4.0.', 'zh-CN': '有效后手为 60 BB，故 SPR = 60 / 15 = 4.0。' } },
        correctFeedback: { en: 'Cleared! Effective stack always caps SPR.', 'zh-CN': '复测通过！有效后手决定 SPR 上限。' },
      }),
    ],
    rubricItems: [
      rubric({
        itemId: 'S06-RUB-1A',
        moduleId: 'S06',
        objectiveIds: ['S06-O2'],
        scenarioId: 's06-low-spr-commit',
        counterfactualVariantId: 'S06-RUB-1B',
        prompt: {
          en: 'Variant A (Low SPR = 2.5 in 3-Bet Pot): You 3-bet A♠ K♦, Villain calls. Flop K♠ 8♣ 3♦ (pot 24 BB, effective stack 60 BB, SPR = 2.5). Evaluate your sizing and commitment plan.',
          'zh-CN': '变体 A（3-Bet 低底池比 SPR = 2.5）：你用 A♠ K♦ 3-Bet，对手跟注。翻牌 K♠ 8♣ 3♦（底池 24 BB，有效后手 60 BB，SPR = 2.5）。评估尺度与承诺计划。',
        },
        cards: { hero: ['As', 'Kd'], board: ['Ks', '8c', '3d'] },
        assumptions: [
          { en: '3-bet pot, dry K83r, SPR = 2.5 (low SPR zone).', 'zh-CN': '3-Bet 底池，干燥 K83r，SPR = 2.5（低 SPR 区间）。' },
        ],
        actionOptions: [
          { id: 'small_to_commit', label: { en: 'Bet ~33%–50% pot planning a clean 2- or 3-street value commitment', 'zh-CN': '下注约 33%–50% 底池，规划 2–3 街平滑拿满价值' } },
          { id: 'fold_to_any_bet', label: { en: 'Plan to fold top pair top kicker at SPR 2.5 on K83r', 'zh-CN': '在 SPR 2.5 的 K83r 上计划弃掉顶对顶踢脚' } },
        ],
        acceptedAlternatives: ['small_to_commit'],
        reasoningOptions: [
          { id: 'low_spr_tptk', label: { en: 'At SPR 2.5 on dry K83r, TPTK has very high equity and smaller flop sizing easily sets up turn/river stacks', 'zh-CN': 'SPR 2.5 的干燥 K83r 上顶对顶踢脚胜率极高，翻牌小尺度即可轻松铺垫转河牌打光' }, isCoreCriterion: true },
          { id: 'spr_irrelevant', label: { en: 'SPR has no effect on top-pair commitment', 'zh-CN': 'SPR 对顶对是否愿意打光没有影响' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['low_spr_tptk'],
        disqualifyingMisconceptionIds: ['spr_irrelevant'],
        hint: { en: 'Notice how little money (2.5× pot) remains behind relative to your TPTK strength.', 'zh-CN': '后手仅剩 2.5 倍底池，翻牌小尺度已足够在转河牌打光。' },
        feedbackByAction: {
          small_to_commit: { en: 'Correct—low SPR lets you bet smaller on the flop while still getting stacks in cleanly.', 'zh-CN': '正确——低 SPR 允许翻牌用更小尺度留住对手范围，同时依然能平滑打光。' },
          fold_to_any_bet: { en: 'TPTK on K83r at SPR 2.5 is far too strong to plan on folding.', 'zh-CN': 'SPR 2.5 时 K83r 的顶对顶踢脚太强，不应轻易计划弃牌。' },
        },
        reasoningFeedback: { en: 'Low SPR compresses stacks so strong one-pair hands play comfortably for value.', 'zh-CN': '低 SPR 压缩后手深度，使强单对可以稳健地追求多街价值。' },
      }),
      rubric({
        itemId: 'S06-RUB-1B',
        moduleId: 'S06',
        objectiveIds: ['S06-O2'],
        scenarioId: 's06-deep-spr-caution',
        counterfactualVariantId: 'S06-RUB-1A',
        prompt: {
          en: 'Variant B (Deep SPR = 18): Same A♠ K♦ on K♠ 8♣ 3♦, but single-raised pot (pot 6 BB, effective stack 108 BB, SPR = 18) and a tight opponent check-raises big on the turn and shoves river. Should you auto-stack-off with one pair?',
          'zh-CN': '变体 B（深筹码 SPR = 18）：同样 A♠ K♦ 在 K♠ 8♣ 3♦，但为单次加注池（底池 6 BB，有效后手 108 BB，SPR = 18），紧手在转牌大额过牌加注并河牌全下。应无脑用单对打光吗？',
        },
        cards: { hero: ['As', 'Kd'], board: ['Ks', '8c', '3d'] },
        assumptions: [
          { en: 'Deep SPR = 18; tight opponent shows heavy multi-street aggression.', 'zh-CN': '深筹码 SPR = 18；紧手展示强烈的多街激进动作。' },
        ],
        actionOptions: [
          { id: 'pot_control_caution', label: { en: 'Exercise caution / be willing to fold one pair against deep-stack heavy pressure', 'zh-CN': '保持谨慎，深筹码面对紧手重压时愿意弃掉单对' } },
          { id: 'auto_stackoff', label: { en: 'Always stack off 108 BB with top pair top kicker', 'zh-CN': '拿到顶对顶踢脚永远打光 108 BB' } },
        ],
        acceptedAlternatives: ['pot_control_caution'],
        reasoningOptions: [
          { id: 'deep_spr_onepair', label: { en: 'At SPR 18, playing for 100+ BB usually puts one pair against sets and two pairs; SPR heuristics are not auto-stack-off laws', 'zh-CN': '在 SPR 18 打光 100+ BB 时单对常撞上暗三与两对，应重视深筹码风险' }, isCoreCriterion: true },
          { id: 'tptk_always_nuts', label: { en: 'Top pair top kicker is worth 108 BB regardless of SPR', 'zh-CN': '无论 SPR 多高，顶对顶踢脚都值得打光 108 BB' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['deep_spr_onepair'],
        disqualifyingMisconceptionIds: ['tptk_always_nuts'],
        hint: { en: 'Compare risking 60 BB into 24 BB (SPR 2.5) vs. risking 108 BB into 6 BB (SPR 18).', 'zh-CN': '对比向 24 BB 底池冒 60 BB 风险（SPR 2.5）与向 6 BB 底池冒 108 BB 风险（SPR 18）。' },
        feedbackByAction: {
          pot_control_caution: { en: 'Correct—at SPR 18, one pair is a medium-pot hand rather than an automatic 100+ BB stack-off.', 'zh-CN': '正确——SPR 18 时单对适合打中等底池，而非自动打光 100+ BB。' },
          auto_stackoff: { en: 'Stacking off 18× pot with one pair against a tight check-raise/shove line is a major deep-stack leak.', 'zh-CN': '在 18 倍底池深度面对紧手重压用单对打光是典型的深筹码漏洞。' },
        },
        reasoningFeedback: { en: 'Counterfactual takeaway: identical hand and flop, yet SPR 2.5 vs. SPR 18 completely changes commitment thresholds.', 'zh-CN': '对照结论：同牌同面，SPR 从 2.5 升至 18 会彻底改变底池承诺门槛。' },
      }),
    ],
  },
];
