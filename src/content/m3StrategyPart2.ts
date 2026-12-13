import type { RubricAssessmentItem, ShippedModuleContent } from './types';

function rubric(item: Omit<RubricAssessmentItem, 'kind' | 'reviewStatus'>): RubricAssessmentItem {
  return { ...item, kind: 'rubric', reviewStatus: 'author_verified' };
}

export const M3_STRATEGY_PART2_MODULES: readonly ShippedModuleContent[] = [
  // =========================================================================
  // S07 — Flop Play (Rubric, Widget 7)
  // =========================================================================
  {
    moduleId: 'S07',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'S07-O1',
        label: {
          en: 'Choose between c-betting, checking, delayed c-betting, and check-raising using range/nut advantage',
          'zh-CN': '结合范围优势与坚果优势在持续下注、过牌、延迟 C-Bet 与过牌加注之间做取舍',
        },
      },
      {
        id: 'S07-O2',
        label: {
          en: 'Adapt flop decisions on the same board when positions or preflop ranges change',
          'zh-CN': '在同一张翻牌面上根据位置与翻前范围变化动态调整策略',
        },
      },
    ],
    assumptions: [
      {
        en: 'Heads-up 100 BB single-raised pot baseline unless otherwise stated; no automatic texture-only c-bet recipe.',
        'zh-CN': '默认单挑 100 BB 单次加注底池；拒绝脱离范围的机械牌面 C-Bet 口诀。',
      },
    ],
    failureModes: [
      {
        en: 'Auto-c-betting 100% of hands OOP on low connected boards (e.g., 8♠ 7♦ 6♣) where the preflop caller holds more straights, two pairs, and sets.',
        'zh-CN': '在中小连张面（如 8♠ 7♦ 6♣）不利位无脑 100% 持续下注，撞上跟注者密集的顺子、两对与暗三。',
      },
    ],
    explanation: [
      {
        en: 'Flop strategy flows from two structural advantages: Range Advantage (whose overall range has higher average equity on this flop) and Nut Advantage (who holds more combinations of the strongest possible hands). On A♠ K♦ 4♣, a UTG opener enjoys massive range and nut advantage over a BB caller and can c-bet frequently for a small size. On 7♥ 6♥ 5♠, the BB caller connects far better with straights and two pairs, so the preflop aggressor should check far more often.',
        'zh-CN': '翻牌策略源于两项核心优势：范围优势（谁的整体范围在此牌面平均胜率更高）与坚果优势（谁拥有更多顶级成牌组合）。在 A♠ K♦ 4♣ 上，UTG 开池者相对大盲跟注者同时拥有巨大范围与坚果优势，可高频小额 C-Bet；而在 7♥ 6♥ 5♠ 上，大盲跟注者命中更多顺子与两对，翻前激进者应大幅提高过牌频率。',
      },
      {
        en: 'When checked through on the flop, delayed c-bets on the turn target capped ranges. Out of position as the BB caller, check-raising mixes strong value (sets, two pair) with high-equity draws on boards where BB holds strong nut combinations.',
        'zh-CN': '翻牌双方过牌后，转牌的延迟 C-Bet 可针对对手封顶范围施压；作为不利位大盲跟注者，在自身坚果密集的牌面上可用暗三/两对搭配强听牌构建过牌加注范围。',
      },
    ],
    workedExample: {
      id: 'S07-WE-1',
      title: {
        en: 'Worked Example: Same Board (7♣ 6♦ 5♠), Different Opener vs. Caller Roles',
        'zh-CN': '示例：同一牌面（7♣ 6♦ 5♠），UTG 开池者 vs. 大盲跟注者',
      },
      setup: {
        en: 'UTG opens, BB calls. Flop 7♣ 6♦ 5♠. UTG holds A♠ Q♠.',
        'zh-CN': 'UTG 开池，BB 跟注。翻牌 7♣ 6♦ 5♠。UTG 持 A♠ Q♠。',
      },
      cards: { hero: ['As', 'Qs'], board: ['7c', '6d', '5s'] },
      walkthrough: [
        { en: '1. BB has 98s, 84s, 76s, 65s, 55–77; UTG’s tight opening range misses most of these low connectors.', 'zh-CN': '1. 大盲范围里充满 98s、76s、65s、55–77，而紧手 UTG 开池范围大多错失小连张。' },
        { en: '2. Checking back A♠ Q♠ preserves equity without getting check-raised off live overcards.', 'zh-CN': '2. 用 A♠ Q♠ 过牌看转牌既能保留高张胜率，又避免被大盲过牌加注打走。' },
      ],
      takeaway: {
        en: 'Check frequently on boards that strongly favor the preflop caller’s range.',
        'zh-CN': '在明显有利于跟注者范围的翻牌面上，应主动提高过牌频率。',
      },
    },
    predictionPrompt: {
      id: 'S07-PRED-1',
      prompt: {
        en: 'UTG opens and BB calls. On which flop does UTG hold the CLEAREST range and nut advantage?',
        'zh-CN': 'UTG 开池，BB 跟注。以下哪张翻牌 UTG 的范围与坚果优势最明显？',
      },
      options: [
        { id: 'ak4', label: { en: 'A♠ K♦ 4♣ (UTG holds AA, KK, AK, AQ; BB usually 3-bets those)', 'zh-CN': 'A♠ K♦ 4♣（UTG 拥有 AA、KK、AK、AQ，大盲平跟范围缺少这些顶级牌）' } },
        { id: '765', label: { en: '7♥ 6♥ 5♠ (heavy low connected board favoring BB)', 'zh-CN': '7♥ 6♥ 5♠（低连张湿面，明显偏向大盲范围）' } },
      ],
      correctOptionId: 'ak4',
      revealExplanation: {
        en: 'On A♠ K♦ 4♣, UTG retains AA, KK, and AK while BB’s flatting range is capped below those premiums.',
        'zh-CN': '在 A♠ K♦ 4♣ 上，UTG 完整保留 AA/KK/AK，而大盲平跟范围顶端封顶。',
      },
    },
    widgetKind: 'contrast_trainer',
    widgetPresetId: 's07_flop_contrast',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      rubric({
        itemId: 'S07-RUB-1A',
        moduleId: 'S07',
        objectiveIds: ['S07-O1', 'S07-O2'],
        scenarioId: 's07-ak4-utg-cbet',
        counterfactualVariantId: 'S07-RUB-1B',
        prompt: {
          en: 'Variant A (High Board Range Advantage): You opened UTG with Q♠ J♠, BB called. Flop A♠ K♦ 4♣. BB checks to you. Choose your flop line.',
          'zh-CN': '变体 A（高牌面范围优势）：你 UTG 持 Q♠ J♠ 开池，大盲跟注。翻牌 A♠ K♦ 4♣，大盲过牌。选择翻牌动作。',
        },
        cards: { hero: ['Qs', 'Js'], board: ['As', 'Kd', '4c'] },
        assumptions: [
          { en: 'UTG vs. BB 100 BB single-raised pot; UTG holds massive range & nut advantage on AK4r.', 'zh-CN': 'UTG 对阵 BB 100 BB 单次加注池；UTG 在 AK4r 拥有压倒性范围与坚果优势。' },
        ],
        actionOptions: [
          { id: 'small_cbet', label: { en: 'Small c-bet (~25%–33% pot) leveraging range advantage + gutshot/backdoor', 'zh-CN': '小额持续下注（约 25%–33% 底池），利用范围优势与卡顺/后门花' } },
          { id: 'check_back', label: { en: 'Check back occasionally to realize gutshot equity', 'zh-CN': '偶尔过牌免费看转牌实现卡顺胜率' } },
          { id: 'shove_100bb', label: { en: 'Overbet shove 100 BB', 'zh-CN': '直接全下 100 BB' } },
        ],
        acceptedAlternatives: ['small_cbet', 'check_back'],
        reasoningOptions: [
          { id: 'range_adv_small', label: { en: 'On AK4r, UTG’s range advantage supports frequent small c-bets that fold out BB’s missed low cards cheaply', 'zh-CN': '在 AK4r 上 UTG 范围优势巨大，小额 C-Bet 可低成本逼弃大盲大量错失小牌' }, isCoreCriterion: true },
          { id: 'must_shove_gutshot', label: { en: 'Always shove 100 BB with a gutshot on the flop', 'zh-CN': '翻牌拿卡顺就必须全下 100 BB' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['range_adv_small'],
        disqualifyingMisconceptionIds: ['must_shove_gutshot'],
        hint: { en: 'Who has AA, KK, AK, AQ on A♠ K♦ 4♣?', 'zh-CN': 'A♠ K♦ 4♣ 上谁拥有所有 AA、KK、AK？' },
        feedbackByAction: {
          small_cbet: { en: 'Full credit—small c-betting leverages UTG’s huge range advantage while QJs has a gutshot to the nuts.', 'zh-CN': '满分——小额 C-Bet 充分利用 UTG 范围优势，且 QJs 带有坚果卡顺补牌。' },
          check_back: { en: 'Full credit—checking back occasionally is also defensible to realize equity cleanly.', 'zh-CN': '满分——偶尔过牌免费看转牌也是合理选择。' },
          shove_100bb: { en: 'Shoving 100 BB into a 6 BB pot risks massive stacks to win almost nothing.', 'zh-CN': '向 6 BB 底池全下 100 BB 风险回报比极差。' },
        },
        reasoningFeedback: { en: 'Range and nut advantage on AK4r make small high-frequency c-bets highly effective for UTG.', 'zh-CN': 'AK4r 上 UTG 的范围与坚果优势使小尺度高频 C-Bet 极具效率。' },
      }),
      rubric({
        itemId: 'S07-RUB-1B',
        moduleId: 'S07',
        objectiveIds: ['S07-O1', 'S07-O2'],
        scenarioId: 's07-765-utg-check',
        counterfactualVariantId: 'S07-RUB-1A',
        prompt: {
          en: 'Variant B (Low Connected Board vs. BB): Same UTG open with Q♠ J♠, BB calls, but flop is 7♥ 6♥ 5♠ (favors BB’s range). BB checks. Choose your flop line.',
          'zh-CN': '变体 B（低连张面面对大盲）：同样 UTG 持 Q♠ J♠ 开池，大盲跟注，但翻牌变为 7♥ 6♥ 5♠（极利于大盲范围）。大盲过牌。选择翻牌动作。',
        },
        cards: { hero: ['Qs', 'Js'], board: ['7h', '6h', '5s'] },
        assumptions: [
          { en: '765 two-tone strongly favors BB’s calling range (sets, two pairs, straights, combo draws).', 'zh-CN': '765 两张同花面极利于大盲跟注范围（暗三、两对、顺子、强听牌）。' },
        ],
        actionOptions: [
          { id: 'check_back', label: { en: 'Check back (respect BB’s nut/range advantage on 765)', 'zh-CN': '过牌（尊重对手在 765 牌面的范围与坚果优势）' } },
          { id: 'big_cbet_bluff', label: { en: 'Auto-c-bet 75% pot because you were the preflop raiser', 'zh-CN': '因为你是翻前加注者，机械持续下注 75% 底池' } },
        ],
        acceptedAlternatives: ['check_back'],
        reasoningOptions: [
          { id: 'bb_favored_check', label: { en: 'BB holds far more sets, two pairs, and straights on 765; checking back avoids walking into frequent check-raises with weak air', 'zh-CN': '大盲在 765 拥有更多暗三、两对与顺子，拿空气牌过牌可避免撞上高频过牌加注' }, isCoreCriterion: true },
          { id: 'always_cbet_pfr', label: { en: 'The preflop raiser should always c-bet 100% of flops', 'zh-CN': '翻前加注者应该在 100% 翻牌上持续下注' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['bb_favored_check'],
        disqualifyingMisconceptionIds: ['always_cbet_pfr'],
        hint: { en: 'Does UTG or BB connect better with 7♥ 6♥ 5♠?', 'zh-CN': 'UTG 还是 BB 更容易击中 7♥ 6♥ 5♠？' },
        feedbackByAction: {
          check_back: { en: 'Correct—checking back respects BB’s structural advantage on 765.', 'zh-CN': '正确——过牌尊重了大盲在 765 牌面的结构性优势。' },
          big_cbet_bluff: { en: 'Firing 75% pot with zero-draw QJs into BB’s strongest board texture leaks heavily.', 'zh-CN': '在最利于大盲的牌面上用无听牌的 QJs 重注诈唬会严重失血。' },
        },
        reasoningFeedback: { en: 'Counterfactual takeaway: identical hand and seats, yet switching AK4r → 765tt flips UTG from c-betting to checking back.', 'zh-CN': '对照结论：手牌与位置完全相同，仅牌面从 AK4r 变为 765 两花面就使策略从 C-Bet 反转为过牌。' },
      }),
      rubric({
        itemId: 'S07-RUB-2',
        moduleId: 'S07',
        objectiveIds: ['S07-O1'],
        scenarioId: 's07-bb-checkraise',
        prompt: {
          en: 'You defend BB with 6♦ 5♦ against a BTN open. Flop is 7♣ 6♠ 5♥. BTN c-bets 33% pot. Evaluate check-raising.',
          'zh-CN': '你大盲持 6♦ 5♦ 防守按钮位开池。翻牌 7♣ 6♠ 5♥，BTN 持续下注 33% 底池。评估过牌加注。',
        },
        cards: { hero: ['6d', '5d'], board: ['7c', '6s', '5h'] },
        assumptions: [
          { en: '100 BB single-raised pot; dynamic board where many turn cards (4, 8, 9, 7) change the nuts.', 'zh-CN': '100 BB 单次加注池；动态牌面，大量转牌（4、8、9、7）会改写坚果。' },
        ],
        actionOptions: [
          { id: 'check_raise_val', label: { en: 'Check-raise for value and protection on a dynamic board', 'zh-CN': '过牌加注拿价值并保护动态牌面上的两对' } },
          { id: 'call_mix', label: { en: 'Call occasionally to disguise strength', 'zh-CN': '偶尔跟注隐藏牌力' } },
          { id: 'fold', label: { en: 'Fold bottom two pair', 'zh-CN': '弃掉底两对' } },
        ],
        acceptedAlternatives: ['check_raise_val', 'call_mix'],
        reasoningOptions: [
          { id: 'dynamic_two_pair', label: { en: 'Two pair is very strong on 765r yet vulnerable to straight redraws, so check-raising builds the pot and charges draws', 'zh-CN': '两对在 765r 牌力极强但惧怕顺子听牌，过牌加注既做大底池又向听牌收费' }, isCoreCriterion: true },
          { id: 'never_checkraise', label: { en: 'Never check-raise OOP without a straight flush', 'zh-CN': '不利位没有同花顺绝不过牌加注' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['dynamic_two_pair'],
        disqualifyingMisconceptionIds: ['never_checkraise'],
        hint: { en: 'Two pair on 7-6-5 wants to build the pot now before a 4 or 8 freezes action.', 'zh-CN': '7-6-5 上的两对需要趁早做大底池，避免转牌出 4 或 8 冻结行动。' },
        feedbackByAction: {
          check_raise_val: { en: 'Full credit—check-raising 65s for value on 765r is a classic high-EV play.', 'zh-CN': '满分——在 765r 用 65s 过牌加注拿价值是经典高 EV 打法。' },
          call_mix: { en: 'Full credit—mixing in a call is acceptable, though check-raising is usually primary.', 'zh-CN': '满分——偶尔混入跟注亦可接受，不过过牌加注通常是主力路线。' },
          fold: { en: 'Folding gives up too much against a wide small-bet range that includes worse pairs and draws. Reconsider against a range dominated by straights and sets.', 'zh-CN': '面对含弱对和听牌的宽范围小注，弃掉两对损失太大。若对手主要持顺子和暗三，应重新判断。' },
        },
        reasoningFeedback: { en: 'Vulnerable strong hands on dynamic boards benefit from fast-playing via check-raise.', 'zh-CN': '动态牌面上偏脆弱的强牌适合通过过牌加注快打。' },
      }),
    ],
  },

  // =========================================================================
  // S08 — Turn Play (Rubric, Widget 7)
  // =========================================================================
  {
    moduleId: 'S08',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'S08-O1',
        label: {
          en: 'Re-evaluate hand strength and range funnels when a turn card shifts board texture (scare cards vs. bricks)',
          'zh-CN': '在转牌改变牌面结构（惊悚牌 vs. 无关白板）时重新评估牌力与范围漏斗',
        },
      },
      {
        id: 'S08-O2',
        label: {
          en: 'Decide between second-barreling and pot control while planning river SPR',
          'zh-CN': '结合河牌 SPR 规划在二次开火（Double Barrel）与控池过牌之间做决策',
        },
      },
    ],
    assumptions: [
      {
        en: 'By the turn, both ranges are narrowed by flop action and only 1 card remains to be dealt from 46 unseen cards (U = 46 for Hero + board).',
        'zh-CN': '进入转牌时双方范围已被翻牌行动过滤，且仅剩 1 张河牌待发（牌堆余下 46 张未知牌，U = 46）。',
      },
    ],
    failureModes: [
      {
        en: 'Firing a second barrel blindly on a turn card that completes the exact draws Villain called the flop with.',
        'zh-CN': '转牌恰好补齐对手翻牌跟注的听牌时，仍惯性盲目二次开火。',
      },
    ],
    explanation: [
      {
        en: 'The turn is the pivot street: pot size has doubled or tripled, ranges are much tighter than on the flop, and draws have roughly half the remaining equity they had on the flop (only 1 card to come). Every turn card either keeps the board static (“brick”) or shifts nut advantage (“scare card” completing flushes, straights, or pairing the board).',
        'zh-CN': '转牌是整手牌的转折街：底池已放大 2–3 倍、双方范围大幅收窄，且听牌仅剩 1 张牌的机会（成牌率减半）。每张转牌要么维持静态（白板），要么改写坚果归属（完成同花、顺子或公牌成对的惊悚牌）。',
      },
      {
        en: 'Before betting the turn, plan the river SPR: if you hold a strong polarized value hand or high-equity semi-bluff on a favorable turn, sizing up sets up a clean river shove; if you hold a medium one-pair hand on a draw-completing turn, checking controls the pot and preserves showdown equity.',
        'zh-CN': '转牌下注前先规划河牌 SPR：若转牌有利且持强价值牌或高胜率半诈唬，加大尺度可为河牌全下铺路；若转牌补齐听牌而你只持中等单对，过牌控池可保住摊牌价值。',
      },
    ],
    workedExample: {
      id: 'S08-WE-1',
      title: {
        en: 'Worked Example: Brick Turn (2♣) vs. Flush-Completing Turn (9♥)',
        'zh-CN': '示例：白板转牌（2♣）vs. 成花转牌（9♥）',
      },
      setup: {
        en: 'Hero c-bet flop with K♠ Q♦ on K♥ 8♥ 4♦, BB called. Compare Turn 2♣ vs. Turn 9♥.',
        'zh-CN': 'Hero 持 K♠ Q♦ 在 K♥ 8♥ 4♦ 翻牌 C-Bet，大盲跟注。对比转牌 2♣ 与 9♥。',
      },
      cards: { hero: ['Ks', 'Qd'], board: ['Kh', '8h', '4d', '9h'] },
      walkthrough: [
        { en: '1. On 2♣ (brick), KQ still dominates weaker Kx, 8x, and heart draws—betting for value and charging draws is strong.', 'zh-CN': '1. 转牌 2♣（白板）上，KQ 继续压制弱 Kx、8x 与红桃听牌，价值下注兼收费非常扎实。' },
        { en: '2. On 9♥ (3rd heart + straight card), BB’s calling range realizes many flushes and two pairs; checking back controls the pot.', 'zh-CN': '2. 转牌 9♥（第三张红桃兼连张）让大盲跟注范围兑现大量同花与两对，过牌控池更稳健。' },
      ],
      takeaway: {
        en: 'Update both ranges on every turn card before deciding to barrel or pot-control.',
        'zh-CN': '每发出一张转牌都要先更新双方范围，再决定二次开火还是控池。',
      },
    },
    predictionPrompt: {
      id: 'S08-PRED-1',
      prompt: {
        en: 'Why do pure flush draws lose roughly half their hit probability from flop to turn?',
        'zh-CN': '为什么纯同花听牌从翻牌到转牌，命中概率会减少近一半？',
      },
      options: [
        { id: 'one_card', label: { en: 'Only 1 card remains (9/46 ≈ 19.6%) instead of 2 cards to come (≈ 35.0%)', 'zh-CN': '仅剩 1 张发牌机会（9/46 ≈ 19.6%），而非翻牌时的 2 张机会（约 35.0%）' } },
        { id: 'fewer_outs', label: { en: 'Half of your flush outs disappear from the deck', 'zh-CN': '一半的同花补牌从牌堆里消失了' } },
      ],
      correctOptionId: 'one_card',
      revealExplanation: {
        en: 'You still have 9 outs, but only 1 remaining card (9/46 = 19.57%) instead of two chances.',
        'zh-CN': '补牌仍是 9 张，但发牌机会从两次减为一次（9/46 = 19.57%）。',
      },
    },
    widgetKind: 'contrast_trainer',
    widgetPresetId: 's08_turn_scare_card',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      rubric({
        itemId: 'S08-RUB-1A',
        moduleId: 'S08',
        objectiveIds: ['S08-O1', 'S08-O2'],
        scenarioId: 's08-turn-brick-barrel',
        counterfactualVariantId: 'S08-RUB-1B',
        prompt: {
          en: 'Variant A (Brick Turn): You c-bet flop with A♠ Q♦ on Q♥ 7♥ 3♣, BB called. Turn is 2♦ (complete brick). BB checks. Choose your action.',
          'zh-CN': '变体 A（白板转牌）：你持 A♠ Q♦ 在 Q♥ 7♥ 3♣ 翻牌 C-Bet，大盲跟注。转牌 2♦（纯白板），大盲过牌。选择动作。',
        },
        cards: { hero: ['As', 'Qd'], board: ['Qh', '7h', '3c', '2d'] },
        assumptions: [
          { en: '100 BB single-raised pot, IP; BB’s flop calling range includes weaker Qx, 7x, and heart draws.', 'zh-CN': '100 BB 单次加注池、有利位；大盲翻牌跟注范围含弱 Qx、7x 与红桃听牌。' },
        ],
        actionOptions: [
          { id: 'barrel_value', label: { en: 'Second-barrel (~66%–75% pot) for value & to charge heart draws', 'zh-CN': '二次开火（约 66%–75% 底池）拿价值并向红桃听牌收费' } },
          { id: 'check_back', label: { en: 'Check back to pot control', 'zh-CN': '过牌控池' } },
        ],
        acceptedAlternatives: ['barrel_value'],
        reasoningOptions: [
          { id: 'brick_value_charge', label: { en: '2♦ changes nothing—AQ still dominates weaker Qx and must charge heart draws before the river', 'zh-CN': '2♦ 未改变任何结构，AQ 继续压制弱 Qx 且应趁转牌向红桃听牌收费' }, isCoreCriterion: true },
          { id: 'give_free_river', label: { en: 'Always give flush draws a free river card to be polite', 'zh-CN': '应该总是让同花听牌免费看河牌' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['brick_value_charge'],
        disqualifyingMisconceptionIds: ['give_free_river'],
        hint: { en: 'Did 2♦ complete any draw? What worse hands call a turn bet?', 'zh-CN': '2♦ 补齐了任何听牌吗？哪些更差牌会跟注转牌？' },
        feedbackByAction: {
          barrel_value: { en: 'Correct—2♦ is a clean brick where AQ extracts strong value from weaker Qx and charges flush draws.', 'zh-CN': '正确——2♦ 是纯白板，AQ 可继续从弱 Qx 榨取价值并向听牌收费。' },
          check_back: { en: 'Checking back lets heart draws realize ~20% equity for free and misses clear value from KQ/QJ/QT.', 'zh-CN': '过牌会让红桃听牌免费实现约 20% 胜率，并错失对弱 Qx 的明显价值。' },
        },
        reasoningFeedback: { en: 'On brick turns, strong top pairs continue extracting value and denying free draw equity.', 'zh-CN': '在白板转牌上，强顶对继续价值下注并剥夺听牌免费看牌权。' },
      }),
      rubric({
        itemId: 'S08-RUB-1B',
        moduleId: 'S08',
        objectiveIds: ['S08-O1', 'S08-O2'],
        scenarioId: 's08-turn-flush-check',
        counterfactualVariantId: 'S08-RUB-1A',
        prompt: {
          en: 'Variant B (Flush-Completing Turn): Same A♠ Q♦ on Q♥ 7♥ 3♣ after BB called flop, but now the turn is 8♥ (completing all heart flushes and improving 87/Q8 two pairs). Hero holds zero hearts. BB checks.',
          'zh-CN': '变体 B（成花转牌）：同样 A♠ Q♦ 在 Q♥ 7♥ 3♣ 大盲跟注后，转牌发出 8♥（补齐所有红桃同花并加强 87/Q8 两对）。Hero 无红桃，大盲过牌。',
        },
        cards: { hero: ['As', 'Qd'], board: ['Qh', '7h', '3c', '8h'] },
        assumptions: [
          { en: '8♥ completes all heart flush draws and upgrades 87/Q8 two pairs in BB’s flop calling range; Hero holds no heart blocker.', 'zh-CN': '8♥ 补齐了大盲跟注范围里的所有红桃同花并提升了 87/Q8 两对组合；Hero 无红桃阻断牌。' },
        ],
        actionOptions: [
          { id: 'check_control', label: { en: 'Check back to control the pot and avoid check-raises', 'zh-CN': '过牌控池，避免撞上过牌加注' } },
          { id: 'big_barrel', label: { en: 'Bet 85% pot anyway for thin value', 'zh-CN': '仍下注 85% 底池拿薄价值' } },
        ],
        acceptedAlternatives: ['check_control'],
        reasoningOptions: [
          { id: 'scare_card_pot_control', label: { en: '8♥ heavily improves BB’s flop-calling range; checking back protects medium showdown value and avoids getting check-raised off equity', 'zh-CN': '8♥ 极大加强了大盲的翻牌跟注范围，过牌控池可保住中等摊牌价值并躲避过牌加注' }, isCoreCriterion: true },
          { id: 'ignore_turn_flush', label: { en: 'Flop top pair must always barrel 3 streets regardless of turn cards', 'zh-CN': '翻牌顶对无论转牌发什么都必须连打三条街' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['scare_card_pot_control'],
        disqualifyingMisconceptionIds: ['ignore_turn_flush'],
        hint: { en: 'How did 8♥ change the share of flushes and two pairs in BB’s range?', 'zh-CN': '8♥ 如何改变了大盲范围中同花与两对的比例？' },
        feedbackByAction: {
          check_control: { en: 'Correct—checking back on the 8♥ scare card keeps the pot manageable and protects your showdown value.', 'zh-CN': '正确——在 8♥ 惊悚牌面过牌控池能保护摊牌价值并防止底池失控。' },
          big_barrel: { en: 'Betting big on 8♥ without a heart gets called/raised mostly by flushes, sets, and two pairs.', 'zh-CN': '无红桃在 8♥ 上下重注只会留下对手的同花、暗三与两对。' },
        },
        reasoningFeedback: { en: 'Counterfactual takeaway: identical hand and flop, yet 2♦ (barrel) vs. 8♥ (pot-control check) completely changes the turn plan.', 'zh-CN': '对照结论：手牌与翻牌完全一致，转牌 2♦（二次开火）与 8♥（过牌控池）截然不同。' },
      }),
      rubric({
        itemId: 'S08-RUB-2',
        moduleId: 'S08',
        objectiveIds: ['S08-O2'],
        scenarioId: 's08-turn-spr-setup',
        prompt: {
          en: 'Turn pot is 20 BB, effective stack behind is 60 BB (turn SPR = 3.0). You hold the nut flush (A♠ K♠ on 9♠ 5♠ 2♦ 3♠) against a sticky caller. Which turn sizing sets up a smooth river all-in?',
          'zh-CN': '转牌底池 20 BB，有效后手 60 BB（转牌 SPR = 3.0）。你持坚果同花（A♠ K♠，公牌 9♠ 5♠ 2♦ 3♠）面对黏手跟注者。哪个转牌尺度能为河牌全下做好铺垫？',
        },
        cards: { hero: ['As', 'Ks'], board: ['9s', '5s', '2d', '3s'] },
        assumptions: [
          { en: '2 streets left (turn + river), SPR = 3.0; geometric fraction ≈ ((1 + 6)^0.5 − 1)/2 ≈ 82% pot.', 'zh-CN': '剩余 2 条街（转牌 + 河牌），SPR = 3.0；几何比例约 82% 底池。' },
        ],
        actionOptions: [
          { id: 'size_75_85', label: { en: 'Bet ~75%–85% pot (15–17 BB) leaving ~0.8×–0.9× pot for a clean river shove', 'zh-CN': '下注约 75%–85% 底池（15–17 BB），为河牌留下约 0.8–0.9 倍底池全下' } },
          { id: 'min_bet_2bb', label: { en: 'Min-bet 2 BB leaving 58 BB behind into 24 BB on river', 'zh-CN': '最小下注 2 BB，河牌面对 24 BB 底池剩 58 BB 后手' } },
        ],
        acceptedAlternatives: ['size_75_85'],
        reasoningOptions: [
          { id: 'geom_river_setup', label: { en: 'Sizing ~75%–85% pot on turn aligns with 2-street geometry so river is a comfortable <1× pot value shove', 'zh-CN': '转牌下注 75%–85% 底池契合 2 街几何，使河牌成为舒适的不足满池价值全下' }, isCoreCriterion: true },
          { id: 'ignore_river_spr', label: { en: 'Never think about river stack size on the turn', 'zh-CN': '转牌不需要考虑河牌剩余筹码比例' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['geom_river_setup'],
        disqualifyingMisconceptionIds: ['ignore_river_spr'],
        hint: { en: 'If you bet 16 BB into 20 BB and get called, river pot = 52 BB and stack behind = 44 BB.', 'zh-CN': '若向 20 BB 下注 16 BB 被跟注，河牌底池为 52 BB、后手剩 44 BB。' },
        feedbackByAction: {
          size_75_85: { en: 'Correct—planning river SPR on the turn maximizes value with nutted hands.', 'zh-CN': '正确——在转牌提前规划河牌 SPR 能让坚果牌拿满价值。' },
          min_bet_2bb: { en: 'Min-betting leaves an awkward 2.4× pot overbet on the river.', 'zh-CN': '最小下注会导致河牌被迫超池 2.4 倍，难以获得跟注。' },
        },
        reasoningFeedback: { en: 'Turn sizing is the bridge that sets up your ideal river SPR.', 'zh-CN': '转牌尺度是搭建理想河牌 SPR 的关键桥梁。' },
      }),
    ],
  },

  // =========================================================================
  // S09 — River Play (Rubric, Widget 7)
  // =========================================================================
  {
    moduleId: 'S09',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'S09-O1',
        label: {
          en: 'Apply terminal EV reasoning on the river (zero cards to come): thin value vs. bluff-catching vs. polarized bluffing',
          'zh-CN': '在河牌（无后续发牌）运用终局 EV 思维：薄价值、抓诈唬与极化诈唬',
        },
      },
      {
        id: 'S09-O2',
        label: {
          en: 'Use card removal (blockers) and opponent range composition to select river calls and bluffs',
          'zh-CN': '结合阻断牌与对手范围构成做出河牌跟注与诈唬决策',
        },
      },
    ],
    assumptions: [
      {
        en: 'With zero future cards to come, every river bet is strictly a value bet (beating >50% of Villain’s calling range) or a bluff (folding better hands)—there are no semi-bluffs or protection bets on the river.',
        'zh-CN': '河牌没有后续发牌，因此不存在半诈唬或保护性下注——每次下注要么为价值（领先对手跟注范围 >50%），要么为纯诈唬。',
      },
    ],
    failureModes: [
      {
        en: 'Betting a medium bluff-catcher “for protection” on the river when zero cards remain to outdraw you.',
        'zh-CN': '河牌已无发牌却仍以“保护手牌”为由用中等抓诈唬牌下注。',
      },
    ],
    explanation: [
      {
        en: 'On the river, hand values are frozen. Every decision is pure terminal EV: compare your hand against Villain’s calling range when betting (thin value requires >50% equity when called), or compare your hand against Villain’s betting range when facing a bet (calling requires equity > C / (P_elig + C)).',
        'zh-CN': '河牌一切牌力尘埃落定，所有决策都是纯粹的终局 EV：主动下注时对比对手的“跟注范围”（薄价值需领先对手跟注范围超过 50%）；面对下注时对比对手的“下注范围”（跟注需胜率高于 C / (P_elig + C)）。',
      },
      {
        en: 'Because no draws can improve, river ranges polarize cleanly: bet strong value and selected bluffs (preferring hands with zero showdown value that block Villain’s calls), and check medium bluff-catchers to showdown.',
        'zh-CN': '由于不再有听牌发育，河牌范围自然极化：用强价值牌与优质阻断诈唬牌下注，用中等抓诈唬牌过牌摊牌。',
      },
    ],
    workedExample: {
      id: 'S09-WE-1',
      title: {
        en: 'Worked Example: River Thin Value vs. Bluff-Catcher',
        'zh-CN': '示例：河牌薄价值下注 vs. 过牌摊牌',
      },
      setup: {
        en: 'River board J♠ 8♦ 4♣ 2♥ 5♠. Hero holds A♦ J♦ in position against a passive BB caller who checks.',
        'zh-CN': '河牌 J♠ 8♦ 4♣ 2♥ 5♠。Hero 有利位持 A♦ J♦，被动大盲过牌。',
      },
      cards: { hero: ['Ad', 'Jd'], board: ['Js', '8d', '4c', '2h', '5s'] },
      walkthrough: [
        { en: '1. Against a passive caller, KJ/QJ/JT/8x/99/TT will call a ~50% pot bet—Hero beats well over 50% of Villain’s calling range.', 'zh-CN': '1. 面对被动跟注者，KJ/QJ/JT/8x/99/TT 都会跟注约半池下注，Hero 领先对手跟注范围远超 50%。' },
        { en: '2. If Villain rarely check-raises as a bluff, Hero can value-bet cleanly and safely fold to a huge check-raise.', 'zh-CN': '2. 若对手极少河牌过牌加注诈唬，Hero 可放心拿薄价值并在遭遇重加注时果断弃牌。' },
      ],
      takeaway: {
        en: 'Value betting on the river is about beating >50% of Villain’s CALLING range, not their entire range.',
        'zh-CN': '河牌价值下注的关键是领先对手“跟注范围”的 50% 以上，而非整体范围。',
      },
    },
    predictionPrompt: {
      id: 'S09-PRED-1',
      prompt: {
        en: 'Why is “betting for protection” not a valid reason to bet on the river?',
        'zh-CN': '为什么“为了保护手牌”在河牌圈不是有效的下注理由？',
      },
      options: [
        { id: 'no_cards', label: { en: 'No more community cards will be dealt—no opponent can outdraw you', 'zh-CN': '不会再发任何公共牌——没有任何对手能反超你' } },
        { id: 'illegal', label: { en: 'Betting on the river is prohibited by NLHE rules', 'zh-CN': '德州规则禁止河牌下注' } },
      ],
      correctOptionId: 'no_cards',
      revealExplanation: {
        en: 'With zero cards to come, hands cannot improve. River bets must be justified by value (worse calls) or bluffing (better folds).',
        'zh-CN': '河牌不再发牌，不存在被反超风险，下注只能服务于价值或诈唬。',
      },
    },
    widgetKind: 'contrast_trainer',
    widgetPresetId: 's09_river_terminal',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      rubric({
        itemId: 'S09-RUB-1A',
        moduleId: 'S09',
        objectiveIds: ['S09-O1', 'S09-O2'],
        scenarioId: 's09-river-bluffcatch-call',
        counterfactualVariantId: 'S09-RUB-1B',
        prompt: {
          en: 'Variant A (Facing Polarized Aggressive Opponent): River is K♣ 9♠ 5♦ 2♣ 4♥. Pot P_prior = 100, Villain bets B = 50 (ReqEq = 25%). Villain bluffs all missed club draws and QJ/JT (~35% bluffs in betting range). You hold K♦ T♦ (bluff-catcher). Choose action.',
          'zh-CN': '变体 A（对抗激进极化对手）：河牌 K♣ 9♠ 5♦ 2♣ 4♥。底池 100，对手下注 50（需 25% 胜率）。对手会诈唬所有错失梅花与顺子听牌（下注范围约含 35% 诈唬）。你持 K♦ T♦。选择动作。',
        },
        cards: { hero: ['Kd', 'Td'], board: ['Kc', '9s', '5d', '2c', '4h'] },
        assumptions: [
          { en: 'Terminal river decision: ReqEq = 50 / (150 + 50) = 25.0%; Hero’s K♦ T♦ has no clubs (unblocks missed club bluffs) and beats ~35% of Villain’s betting range.', 'zh-CN': '河牌终局：所需胜率 25.0%；Hero 的 K♦ T♦ 不含梅花（不阻断错失梅花诈唬），领先对手约 35% 下注范围。' },
        ],
        actionOptions: [
          { id: 'call_bc', label: { en: 'Call (35% equity > 25% pot odds + good unblocking of missed clubs)', 'zh-CN': '跟注（35% 胜率 > 25% 赔率，且不阻断错失梅花诈唬）' } },
          { id: 'fold_bc', label: { en: 'Fold top pair', 'zh-CN': '弃掉顶对' } },
          { id: 'raise_bc', label: { en: 'Raise K♦ T♦ for value', 'zh-CN': '用 K♦ T♦ 加注拿价值' } },
        ],
        acceptedAlternatives: ['call_bc'],
        reasoningOptions: [
          { id: 'beats_req_eq', label: { en: 'Estimated 35% equity exceeds the 25% terminal call price, and holding no clubs leaves Villain’s missed flush bluffs intact', 'zh-CN': '35% 胜率高于 25% 终局跟注门槛，且无梅花完整保留了对手的错失同花诈唬' }, isCoreCriterion: true },
          { id: 'raise_bluffcatcher', label: { en: 'Always raise bluff-catchers to find out where you are', 'zh-CN': '总是用抓诈唬牌加注试探对手牌力' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['beats_req_eq'],
        disqualifyingMisconceptionIds: ['raise_bluffcatcher'],
        hint: { en: 'Compare 35% estimated equity against 25% required equity.', 'zh-CN': '比较 35% 胜率与 25% 所需胜率。' },
        feedbackByAction: {
          call_bc: { en: 'Correct—+EV bluff-catch (35% > 25%) with ideal non-club blockers.', 'zh-CN': '正确——正 EV 抓诈唬（35% > 25%），且无梅花阻断结构理想。' },
          fold_bc: { en: 'Folding 35% equity when you only need 25% forfeits clear terminal EV.', 'zh-CN': '只需 25% 胜率却弃掉 35% 胜率会直接放弃正 EV。' },
          raise_bc: { en: 'Raising a bluff-catcher folds out the bluffs you beat and gets called only by better hands.', 'zh-CN': '用抓诈唬牌加注会吓跑你赢的诈唬、只留下更强的价值牌。' },
        },
        reasoningFeedback: { en: 'River bluff-catching is pure terminal pot-odds math combined with blocker selection.', 'zh-CN': '河牌抓诈唬是纯粹的终局赔率数学与阻断牌筛选。' },
      }),
      rubric({
        itemId: 'S09-RUB-1B',
        moduleId: 'S09',
        objectiveIds: ['S09-O1', 'S09-O2'],
        scenarioId: 's09-river-bluffcatch-fold',
        counterfactualVariantId: 'S09-RUB-1A',
        prompt: {
          en: 'Variant B (Facing Ultra-Tight Passive Opponent): Same river K♣ 9♠ 5♦ 2♣ 4♥ and same K♦ T♦, but Villain bets 100% pot (ReqEq = 33.3%) and historically NEVER bluffs missed draws (<5% bluffs, almost always KQ/AK/sets/two pair). Choose action.',
          'zh-CN': '变体 B（对抗极紧被动对手）：同一河牌 K♣ 9♠ 5♦ 2♣ 4♥ 与 K♦ T♦，但对手满池下注（需 33.3% 胜率），且其几乎从不诈唬错失听牌（诈唬 <5%，几乎全为 KQ/AK/暗三/两对）。选择动作。',
        },
        cards: { hero: ['Kd', 'Td'], board: ['Kc', '9s', '5d', '2c', '4h'] },
        assumptions: [
          { en: 'ReqEq = 100 / 300 = 33.3%; against <5% bluffs, Hero’s K♦ T♦ has well under 10% equity.', 'zh-CN': '所需胜率 33.3%；面对不足 5% 诈唬的重注，K♦ T♦ 胜率远低于 10%。' },
        ],
        actionOptions: [
          { id: 'fold_exploit', label: { en: 'Fold (equity <10% is far below 33.3% terminal call price)', 'zh-CN': '弃牌（胜率不足 10%，远低于 33.3% 跟注门槛）' } },
          { id: 'call_anyway', label: { en: 'Call because you cannot fold top pair on the river', 'zh-CN': '跟注，河牌不能弃掉顶对' } },
        ],
        acceptedAlternatives: ['fold_exploit'],
        reasoningOptions: [
          { id: 'underbluffed_fold', label: { en: 'When an opponent severely under-bluffs relative to the 33.3% call price, folding a pure bluff-catcher is clearly +EV vs. calling', 'zh-CN': '当对手诈唬频率远低于 33.3% 门槛时，弃掉纯抓诈唬牌显著优于跟注' }, isCoreCriterion: true },
          { id: 'never_fold_tp_river', label: { en: 'Top pair is too strong to ever fold on the river', 'zh-CN': '顶对在河牌太强了绝不能弃' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['underbluffed_fold'],
        disqualifyingMisconceptionIds: ['never_fold_tp_river'],
        hint: { en: 'Compare <10% equity vs. 33.3% required equity.', 'zh-CN': '比较不足 10% 的胜率与 33.3% 所需胜率。' },
        feedbackByAction: {
          fold_exploit: { en: 'Correct—disciplined river folds against under-bluffing opponents save massive EV.', 'zh-CN': '正确——面对极少诈唬的对手果断河牌弃牌能省下大量 EV。' },
          call_anyway: { en: 'Calling with <10% equity when you need 33.3% is heavily −EV.', 'zh-CN': '需要 33.3% 胜率却以不足 10% 胜率跟注是严重的负 EV。' },
        },
        reasoningFeedback: { en: 'Counterfactual takeaway: identical hand and river, yet Villain’s bluffing frequency flips K♦ T♦ from clear call to clear fold.', 'zh-CN': '对照结论：同牌同河牌，对手诈唬频率差异让 K♦ T♦ 从清晰跟注反转为清晰弃牌。' },
      }),
      rubric({
        itemId: 'S09-RUB-2',
        moduleId: 'S09',
        objectiveIds: ['S09-O1'],
        scenarioId: 's09-river-thin-value',
        prompt: {
          en: 'River is Q♣ 7♦ 4♠ 2♥ 8♣. You hold K♣ Q♦ IP. A loose-passive caller checks to you. They call a 50% pot bet with QJ, QT, Q9, 8x, and 7x, and only rarely check-raise without two pair+. Best action?',
          'zh-CN': '河牌 Q♣ 7♦ 4♠ 2♥ 8♣。你有利位持 K♣ Q♦，松弱跟注者过牌。对手会用 QJ、QT、Q9、8x、7x 跟注半池，且无两对以上极少过牌加注。最佳动作？',
        },
        cards: { hero: ['Kc', 'Qd'], board: ['Qc', '7d', '4s', '2h', '8c'] },
        assumptions: [
          { en: 'Hero beats >75% of Villain’s calling range; low check-raise bluff threat.', 'zh-CN': 'Hero 领先对手跟注范围超过 75%，且遭遇过牌加注诈唬的风险极低。' },
        ],
        actionOptions: [
          { id: 'value_bet_half', label: { en: 'Value bet (~50%–66% pot)', 'zh-CN': '价值下注（约 50%–66% 底池）' } },
          { id: 'check_back_scared', label: { en: 'Check back out of fear of AQ or sets', 'zh-CN': '害怕对手有 AQ 或暗三而过牌' } },
        ],
        acceptedAlternatives: ['value_bet_half'],
        reasoningOptions: [
          { id: 'beats_over_50_calling', label: { en: 'KQ beats far more than 50% of Villain’s calling range (QJ/QT/Q9/8x/7x), making a value bet clearly +EV', 'zh-CN': 'KQ 领先对手跟注范围（QJ/QT/Q9/8x/7x）远超 50%，价值下注明显正 EV' }, isCoreCriterion: true },
          { id: 'only_bet_nuts_river', label: { en: 'Only bet the absolute nuts on the river', 'zh-CN': '河牌只有绝对坚果才能价值下注' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['beats_over_50_calling'],
        disqualifyingMisconceptionIds: ['only_bet_nuts_river'],
        hint: { en: 'Count how many worse Qx and pairs call compared to how many better hands exist.', 'zh-CN': '对比会跟注的更差 Qx/对子与更强牌的组合数。' },
        feedbackByAction: {
          value_bet_half: { en: 'Correct—missing thin river value against loose callers is one of the biggest winrate leaks.', 'zh-CN': '正确——面对松弱跟注者果断打薄价值是提升盈利的核心来源。' },
          check_back_scared: { en: 'Checking back KQ here leaves huge value on the table against worse Qx and pairs.', 'zh-CN': '这里过牌白白放弃了对大量更差 Qx 与对子的丰厚价值。' },
        },
        reasoningFeedback: { en: 'Whenever you beat >50% of Villain’s calling range and face little check-raise danger, bet for value.', 'zh-CN': '只要领先对手跟注范围超过 50% 且过牌加注威胁小，就应果断价值下注。' },
      }),
    ],
  },

  // =========================================================================
  // S10 — Multiway Play (Rubric, Widget 7)
  // =========================================================================
  {
    moduleId: 'S10',
    version: '2.0.0-m3',
    objectives: [
      {
        id: 'S10-O1',
        label: {
          en: 'Explain how multiway pots share the defense burden, reduce fold equity, and tighten value/bluff thresholds',
          'zh-CN': '理解多人底池中的防守分摊效应、弃牌率下降以及更紧的价值与诈唬门槛',
        },
      },
      {
        id: 'S10-O2',
        label: {
          en: 'Use relative position (players left to act behind you) to adjust multiway continuation and calling decisions',
          'zh-CN': '利用相对位置（身后尚未行动人数）调整多人底池的下注与跟注决策',
        },
      },
    ],
    assumptions: [
      {
        en: 'In a 3- or 4-way pot, every opponent holds an independent range—so the chance that AT LEAST ONE player hit a strong hand rises sharply.',
        'zh-CN': '在 3–4 人底池中每位对手都有独立范围，因此“至少一人击中强牌”的概率大幅上升。',
      },
    ],
    failureModes: [
      {
        en: 'Importing heads-up c-bet frequencies (e.g., 70%–80% range bets) into a 4-way flop.',
        'zh-CN': '把单挑 70%–80% 的高频范围 C-Bet 直接照搬到 4 人翻牌底池中。',
      },
    ],
    explanation: [
      {
        en: 'Multiway pots change poker math dramatically. First, fold equity drops: if each of 3 opponents folds 60% independently, all 3 fold only 0.6³ = 21.6% of the time! Second, defense burden is shared across all callers, so each individual player folds much tighter than in heads-up. Third, your value hands must be stronger to bet for value because more opponents means a much higher chance someone flopped two pair, a set, or a strong draw.',
        'zh-CN': '多人底池彻底改变博弈数学：首先，弃牌率锐减——若 3 位对手各自独立弃牌 60%，三人同时弃牌的概率仅为 0.6³ = 21.6%！其次，防守压力由多人分摊，每人单挑时的防守义务大幅减轻，只需用更强的牌继续；再次，价值下注门槛显著提高，因为人数越多，撞上两对、暗三或强听牌的概率越高。',
      },
      {
        en: 'Relative position also matters: being sandwiched between a bettor and two unacted players behind you is far worse than closing the action on the Button, because someone behind can still raise.',
        'zh-CN': '相对位置同样关键：夹在下注者与身后两位未行动玩家之间（三明治位），远不如在按钮位最后一个行动安全，因为身后玩家随时可能加注。',
      },
    ],
    workedExample: {
      id: 'S10-WE-1',
      title: {
        en: 'Worked Example: Heads-Up vs. 4-Way C-Bet with A♠ J♦ on T♣ 8♦ 5♠',
        'zh-CN': '示例：T♣ 8♦ 5♠ 牌面持 A♠ J♦ 在单挑 vs. 四人底池的对比',
      },
      setup: {
        en: 'Hero opened CO with A♠ J♦. Compare Heads-Up vs. BB vs. 4-Way (BTN, SB, BB all called). Flop T♣ 8♦ 5♠.',
        'zh-CN': 'Hero 在 CO 持 A♠ J♦ 开池。对比单挑大盲 vs. 四人底池（BTN、SB、BB 全部跟注）。翻牌 T♣ 8♦ 5♠。',
      },
      cards: { hero: ['As', 'Jd'], board: ['Tc', '8d', '5s'] },
      walkthrough: [
        { en: '1. Heads-Up IP vs. BB, a small c-bet can fold out many missed hands and build pressure with two overcards + backdoor straight.', 'zh-CN': '1. 单挑有利位对阵大盲时，小额 C-Bet 可打走大量错失牌，并附带两张高张与后门顺子。' },
        { en: '2. 4-Way with BTN still behind, at least one of three callers likely holds a pair or draw—checking avoids bloating a multiway pot with Ace-high.', 'zh-CN': '2. 四人底池且 BTN 在身后时，三名对手中极大概率有人击中对子或听牌，拿 A 高过牌是更稳健的选择。' },
      ],
      takeaway: {
        en: 'Tighten bluffs, tighten thin value, and check far more frequently in multiway pots.',
        'zh-CN': '多人底池中收紧诈唬、提高薄价值门槛，并显著增加过牌频率。',
      },
    },
    predictionPrompt: {
      id: 'S10-PRED-1',
      prompt: {
        en: 'If each of 3 opponents folds 50% of the time independently to your flop bluff, what is the chance ALL THREE fold?',
        'zh-CN': '若 3 位对手各自独立对你翻牌诈唬弃牌 50%，三人“全部弃牌”的概率是多少？',
      },
      options: [
        { id: 'eighth', label: { en: '12.5% (0.5 × 0.5 × 0.5)', 'zh-CN': '12.5%（0.5 × 0.5 × 0.5）' } },
        { id: 'half', label: { en: '50% (same as heads-up)', 'zh-CN': '50%（与单挑相同）' } },
      ],
      correctOptionId: 'eighth',
      revealExplanation: {
        en: '0.5³ = 12.5%. Multiway bluffs fail far more often because you must get through every opponent.',
        'zh-CN': '0.5³ = 12.5%。多人底池必须同时逼弃所有人，纯诈唬成功率急剧下降。',
      },
    },
    widgetKind: 'contrast_trainer',
    widgetPresetId: 's10_hu_vs_multiway',
    assessmentItems: [],
    remediationItems: [],
    rubricItems: [
      rubric({
        itemId: 'S10-RUB-1A',
        moduleId: 'S10',
        objectiveIds: ['S10-O1', 'S10-O2'],
        scenarioId: 's10-hu-cbet',
        counterfactualVariantId: 'S10-RUB-1B',
        prompt: {
          en: 'Variant A (Heads-Up IP): You open BTN with A♣ 9♣, only BB calls. Flop K♦ 7♣ 3♠. BB checks. Evaluate a small c-bet.',
          'zh-CN': '变体 A（单挑有利位）：你按钮位持 A♣ 9♣ 开池，仅大盲跟注。翻牌 K♦ 7♣ 3♠，大盲过牌。评估小额 C-Bet。',
        },
        cards: { hero: ['Ac', '9c'], board: ['Kd', '7c', '3s'] },
        assumptions: [
          { en: 'Heads-up 100 BB; BTN has strong range advantage on dry K73r.', 'zh-CN': '单挑 100 BB；按钮位在干燥 K73r 拥有显著范围优势。' },
        ],
        actionOptions: [
          { id: 'small_cbet', label: { en: 'Small c-bet (~33% pot) leveraging HU range advantage', 'zh-CN': '小额持续下注（约 33% 底池）利用单挑范围优势' } },
          { id: 'check_back', label: { en: 'Check back Ace-high to realize showdown value', 'zh-CN': '过牌保留 A 高摊牌价值' } },
        ],
        acceptedAlternatives: ['small_cbet', 'check_back'],
        reasoningOptions: [
          { id: 'hu_fold_equity', label: { en: 'Heads-up on dry K73r, BTN only needs 1 opponent to fold, so both small c-betting and checking back are sound', 'zh-CN': '单挑干燥 K73r 只需逼弃 1 位对手，小额 C-Bet 与过牌摊牌均合理' }, isCoreCriterion: true },
          { id: 'multiway_same', label: { en: 'Number of opponents never changes c-bet frequency', 'zh-CN': '对手人数多少不影响 C-Bet 频率' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['hu_fold_equity'],
        disqualifyingMisconceptionIds: ['multiway_same'],
        hint: { en: 'Only 1 opponent (BB) stands between you and the pot on dry K73r.', 'zh-CN': '单挑干燥面只需面对大盲一人。' },
        feedbackByAction: {
          small_cbet: { en: 'Full credit—small c-bet works well HU on K73r.', 'zh-CN': '满分——单挑 K73r 小额 C-Bet 效果很好。' },
          check_back: { en: 'Full credit—checking back Ace-high with backdoor flush is also solid.', 'zh-CN': '满分——带后门花的 A 高过牌摊牌同样稳健。' },
        },
        reasoningFeedback: { en: 'Heads-up pots give much higher fold equity and clearer equity realization.', 'zh-CN': '单挑底池具备更高的弃牌率与更清晰的胜率实现。' },
      }),
      rubric({
        itemId: 'S10-RUB-1B',
        moduleId: 'S10',
        objectiveIds: ['S10-O1', 'S10-O2'],
        scenarioId: 's10-4way-check',
        counterfactualVariantId: 'S10-RUB-1A',
        prompt: {
          en: 'Variant B (4-Way Pot, Same Board): You open UTG with A♣ 9♣, and CO, BTN, and BB ALL call (4-way). Flop K♦ 7♣ 3♠. BB checks to you with CO and BTN still left to act behind. Best line?',
          'zh-CN': '变体 B（四人底池，同牌面）：你 UTG 持 A♣ 9♣ 开池，CO、BTN、BB 全部跟注（四人池）。翻牌 K♦ 7♣ 3♠，大盲过牌，你身后还有 CO 和 BTN 未行动。最佳路线？',
        },
        cards: { hero: ['Ac', '9c'], board: ['Kd', '7c', '3s'] },
        assumptions: [
          { en: '4-way pot with 2 players still to act in position behind Hero; Ace-high has minimal multiway fold equity.', 'zh-CN': '四人底池且身后还有 2 人占位置优势；A 高在多人池中弃牌率极低。' },
        ],
        actionOptions: [
          { id: 'check_mw', label: { en: 'Check (shared defense burden + 2 players behind + low fold equity)', 'zh-CN': '过牌（多人防守分摊 + 身后两人未动 + 弃牌率低）' } },
          { id: 'cbet_4way', label: { en: 'C-bet 50% pot into 3 opponents with Ace-high', 'zh-CN': '拿 A 高对着 3 名对手持续下注 50% 底池' } },
        ],
        acceptedAlternatives: ['check_mw'],
        reasoningOptions: [
          { id: 'mw_tighten', label: { en: 'With 3 opponents (2 behind in position), someone likely holds Kx/7x/sets and bluffing Ace-high has very low fold equity', 'zh-CN': '面对 3 名对手（且 2 人在身后），极易有人中 Kx/7x/暗三，拿 A 高诈唬弃牌率极低' }, isCoreCriterion: true },
          { id: 'always_cbet_khigh', label: { en: 'Always c-bet every K-high flop regardless of how many players are in the pot', 'zh-CN': '无论底池几个人，见到 K 高翻牌都必须 C-Bet' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['mw_tighten'],
        disqualifyingMisconceptionIds: ['always_cbet_khigh'],
        hint: { en: 'Count how many opponents must fold—and notice CO and BTN still act behind you.', 'zh-CN': '算算需要逼弃多少人，且 CO 与 BTN 都在你身后。' },
        feedbackByAction: {
          check_mw: { en: 'Correct—checking Ace-high 4-way with two players behind avoids burning chips.', 'zh-CN': '正确——四人池且身后有人时，拿 A 高过牌可避免白白送筹码。' },
          cbet_4way: { en: 'Bluffing Ace-high into 3 opponents with 2 acting behind loses heavily over time.', 'zh-CN': '对着 3 名对手（含身后 2 人）用 A 高诈唬长期会严重亏损。' },
        },
        reasoningFeedback: { en: 'Counterfactual takeaway: identical hand and K73r board, yet 4-way + poor relative position flips the play to a clear check.', 'zh-CN': '对照结论：同牌同面，四人底池与不利相对位置让决策清晰转向过牌。' },
      }),
      rubric({
        itemId: 'S10-RUB-2',
        moduleId: 'S10',
        objectiveIds: ['S10-O2'],
        scenarioId: 's10-sandwich-seat',
        prompt: {
          en: '3-way flop Q♠ 9♦ 4♣: UTG bets 60% pot, you are in CO with J♦ 9♣ (second pair), and BTN is still left to act behind you. Why is calling here much worse than if you were on the BTN closing the action?',
          'zh-CN': '三人翻牌 Q♠ 9♦ 4♣：UTG 下注 60% 底池，你在 CO 持 J♦ 9♣（中对），按钮位（BTN）尚未行动。为什么这里跟注比你在按钮位结束行动时差得多？',
        },
        cards: { hero: ['Jd', '9c'], board: ['Qs', '9d', '4c'] },
        assumptions: [
          { en: 'UTG betting into 2 opponents already represents a tight value-heavy range; BTN behind can still raise or overcall with stronger hands.', 'zh-CN': 'UTG 面对两人下注本身范围已很强；身后的按钮位仍可能加注或用更强牌跟注。' },
        ],
        actionOptions: [
          { id: 'fold_sandwich', label: { en: 'Tighten/fold—sandwiched between a strong multiway bettor and an unacted BTN behind', 'zh-CN': '收紧弃牌——夹在强多人下注者与未行动的按钮位之间' } },
          { id: 'call_loose', label: { en: 'Always call second pair in the middle seat because BTN probably folds', 'zh-CN': '中间位拿中对总是跟注，假设 BTN 会弃牌' } },
        ],
        acceptedAlternatives: ['fold_sandwich'],
        reasoningOptions: [
          { id: 'relative_pos_risk', label: { en: 'In the middle seat you do not close action (BTN can raise) and UTG’s multiway bet is already stronger than a HU bet', 'zh-CN': '中间位无法结束行动（BTN 可能加注），且 UTG 在多人池主动下注本身牌力更强' }, isCoreCriterion: true },
          { id: 'btn_irrelevant', label: { en: 'Players left to act behind you do not affect your calling EV', 'zh-CN': '身后尚未行动的玩家不影响你的跟注 EV' }, isCoreCriterion: false, isDisqualifyingMisconception: true },
        ],
        requiredReasoningIds: ['relative_pos_risk'],
        disqualifyingMisconceptionIds: ['btn_irrelevant'],
        hint: { en: 'Think about what happens if you call and BTN raises with Q9 or 44.', 'zh-CN': '想想如果你跟注后 BTN 用 Q9 或 44 加注，你会陷入什么境地。' },
        feedbackByAction: {
          fold_sandwich: { en: 'Correct—respecting relative position and shared defense burden saves marginal calls.', 'zh-CN': '正确——尊重相对位置与多人防守分摊能避免边缘跟注失血。' },
          call_loose: { en: 'Calling in the sandwich seat faces both UTG’s tight multiway range and BTN’s uncapped range behind.', 'zh-CN': '三明治位跟注同时承受 UTG 强范围与身后未封顶 BTN 的双重夹击。' },
        },
        reasoningFeedback: { en: 'Relative position is a first-class factor in multiway pots.', 'zh-CN': '相对位置是多人底池中不可忽视的核心变量。' },
      }),
    ],
  },
];
