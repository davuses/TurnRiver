import type { ShippedModuleContent } from './types';
import { CURRICULUM_VERSION } from './curriculumRegistry';

export const M1_MODULES_PART2: readonly ShippedModuleContent[] = [
  // =========================================================================
  // F04: Table, Seats & Positions
  // =========================================================================
  {
    moduleId: 'F04',
    version: CURRICULUM_VERSION,
    objectives: [
      {
        id: 'F04.sixmax-seats',
        label: {
          en: 'Identify all 6-max seat names clockwise (BTN, SB, BB, UTG, HJ, CO)',
          'zh-CN': '按顺时针识别 6 人桌全部座位名称（BTN、SB、BB、UTG、HJ、CO）',
        },
      },
      {
        id: 'F04.action-order',
        label: {
          en: 'Predict exact first-to-act and last-to-act seats on preflop and postflop streets',
          'zh-CN': '准确预测翻前与翻后各条街的先手与最后行动座位',
        },
      },
      {
        id: 'F04.headsup-exception',
        label: {
          en: 'Apply the Heads-Up (2-player) BTN=SB exception accurately',
          'zh-CN': '准确应用单挑（2 人）局 BTN=SB 例外规则',
        },
      },
    ],
    assumptions: [
      {
        en: 'Teaching baseline is 6-handed cash NLHE with clockwise moving button; Heads-Up (2 seats) uses the BTN=SB rule.',
        'zh-CN': '教学默认采用 6 人现金桌与顺时针移动按钮；单挑（2 人）适用 BTN=SB 例外。',
      },
    ],
    failureModes: [
      {
        en: 'Confusing preflop order (starts at UTG, ends at BB) with postflop order (starts at SB, ends at BTN).',
        'zh-CN': '混淆翻前顺序（UTG 先、BB 后）与翻后顺序（SB 先、BTN 后）。',
      },
      {
        en: 'Thinking the Button acts last preflop in Heads-Up.',
        'zh-CN': '误以为单挑局中按钮位在翻前也是最后行动。',
      },
    ],
    explanation: [
      {
        en: 'In a 6-handed game, seats rotate clockwise from the Dealer Button: BTN → SB → BB → UTG → HJ → CO. After every hand, the Button moves one seat clockwise.',
        'zh-CN': '在 6 人桌中，从按钮位顺时针依次为：BTN → SB → BB → UTG → HJ → CO。每手牌结束后，按钮位顺时针移动一格。',
      },
      {
        en: 'Preflop action starts left of the Big Blind (UTG) and ends at BB. Postflop (Flop, Turn, River), action starts at the first live player clockwise left of the Button (SB if still in) and ends at BTN. In 2-player Heads-Up, BTN posts the Small Blind, acts FIRST preflop, and acts LAST postflop.',
        'zh-CN': '翻前从大盲左侧（UTG）先行动、大盲最后行动。翻后（翻牌/转牌/河牌）从按钮位左侧第一位未弃牌者（若 SB 在池中则为 SB）先动、按钮位最后动。单挑局中按钮位下小盲，翻前先动、翻后最后动。',
      },
    ],
    workedExample: {
      id: 'we-f04',
      title: {
        en: 'Worked Example: Who Acts First on the Flop When SB Folds?',
        'zh-CN': '示范案例：小盲弃牌后，翻牌圈谁先行动？',
      },
      setup: {
        en: '6-max hand: UTG folds, HJ raises to 3 BB, CO folds, BTN calls 3 BB, SB folds, BB calls 3 BB. Remaining players: BB, HJ, BTN.',
        'zh-CN': '6 人桌：UTG 弃牌，HJ 加注至 3 BB，CO 弃牌，BTN 跟注，SB 弃牌，BB 跟注。进入翻牌圈的存活玩家：BB、HJ、BTN。',
      },
      walkthrough: [
        {
          en: '1. Start at BTN and scan clockwise for the first remaining live seat.',
          'zh-CN': '1. 从按钮位（BTN）顺时针寻找第一位仍在池中的玩家。',
        },
        {
          en: '2. SB folded, so the first live seat left of BTN is BB. Action order on the Flop is: BB → HJ → BTN.',
          'zh-CN': '2. SB 已弃牌，因此按钮左侧第一位留存者是 BB。翻牌圈行动顺序为：BB → HJ → BTN。',
        },
      ],
      takeaway: {
        en: 'Postflop always starts at the first live seat clockwise from BTN — never skip BB just because SB folded.',
        'zh-CN': '翻后永远从按钮位顺时针第一位留存者开始行动。',
      },
    },
    predictionPrompt: {
      id: 'pred-f04',
      prompt: {
        en: 'In a Heads-Up (2-player) hand, Seat 0 is BTN/SB and Seat 1 is BB. Who acts FIRST on the Flop?',
        'zh-CN': '单挑（2 人）局中，座位 0 是 BTN/SB，座位 1 是 BB。翻牌圈谁先行动？',
      },
      options: [
        { id: 'bb', label: { en: 'Seat 1 (BB) acts first postflop; Seat 0 (BTN/SB) acts last', 'zh-CN': '座位 1（BB）翻后先动；座位 0（BTN/SB）翻后最后动' } },
        { id: 'btn', label: { en: 'Seat 0 (BTN/SB) acts first on both preflop and postflop', 'zh-CN': '座位 0（BTN/SB）翻前翻后都先动' } },
      ],
      correctOptionId: 'bb',
      revealExplanation: {
        en: 'Correct! In Heads-Up, BTN/SB acts first preflop, and BB acts first on Flop, Turn, and River.',
        'zh-CN': '正确！单挑局中 BTN/SB 翻前先动，但翻牌/转牌/河牌都由 BB 先动、BTN/SB 后动。',
      },
    },
    widgetKind: 'guided_table',
    widgetPresetId: 'f04_positions',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'f04-q1',
        moduleId: 'F04',
        objectiveIds: ['F04.sixmax-seats'],
        fixtureId: 'f04-fix-1',
        prompt: {
          en: 'In a 6-max game, which seat sits immediately clockwise (to the left) of the Big Blind?',
          'zh-CN': '在 6 人桌中，紧邻大盲位顺时针（左侧）的是哪个座位？',
        },
        hint: { en: 'This seat is first to act preflop.', 'zh-CN': '这个座位翻前第一个行动。' },
        inputType: 'choice',
        options: [
          { id: 'utg', label: { en: 'UTG (Under the Gun)', 'zh-CN': 'UTG（枪口位）' } },
          { id: 'co', label: { en: 'CO (Cutoff)', 'zh-CN': 'CO（关煞位）' } },
          { id: 'btn', label: { en: 'BTN (Button)', 'zh-CN': 'BTN（按钮位）' } },
        ],
        expectedOptionId: 'utg',
        criticalTags: ['POSITION_ORDER'],
        feedbackByError: {
          default: { en: 'Clockwise order is BTN → SB → BB → UTG → HJ → CO.', 'zh-CN': '顺时针顺序为 BTN → SB → BB → UTG → HJ → CO。' },
        },
        correctFeedback: { en: 'Correct — UTG sits immediately left of BB.', 'zh-CN': '正确——UTG 紧邻 BB 左侧。' },
      },
      {
        kind: 'exact',
        itemId: 'f04-q2',
        moduleId: 'F04',
        objectiveIds: ['F04.sixmax-seats'],
        fixtureId: 'f04-fix-2',
        prompt: {
          en: 'Which seat sits immediately to the right of the Button in a 6-max game?',
          'zh-CN': '在 6 人桌中，紧邻按钮位右侧（前一位）的是哪个座位？',
        },
        hint: { en: 'It is the second-latest position at the table.', 'zh-CN': '它是全桌倒数第二个位置。' },
        inputType: 'choice',
        options: [
          { id: 'co', label: { en: 'CO (Cutoff)', 'zh-CN': 'CO（关煞位）' } },
          { id: 'sb', label: { en: 'SB (Small Blind)', 'zh-CN': 'SB（小盲位）' } },
          { id: 'hj', label: { en: 'HJ (Hijack)', 'zh-CN': 'HJ（劫持位）' } },
        ],
        expectedOptionId: 'co',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Cutoff (CO) sits immediately to the right of BTN; SB sits to the left of BTN.', 'zh-CN': 'CO 在 BTN 右侧，SB 在 BTN 左侧。' },
        },
        correctFeedback: { en: 'Correct — CO sits right before BTN.', 'zh-CN': '正确——CO 紧邻 BTN 之前。' },
      },
      {
        kind: 'exact',
        itemId: 'f04-q3',
        moduleId: 'F04',
        objectiveIds: ['F04.action-order'],
        fixtureId: 'f04-fix-3',
        prompt: {
          en: 'In a 6-max hand, UTG and CO are the only two players left on the Flop. Who acts first?',
          'zh-CN': '6 人桌进入翻牌圈时，场上只剩 UTG 和 CO 两位玩家。谁先行动？',
        },
        hint: { en: 'Scan clockwise starting from BTN: SB (folded) → BB (folded) → UTG → HJ (folded) → CO.', 'zh-CN': '从按钮位顺时针扫描：SB(弃) → BB(弃) → UTG → HJ(弃) → CO。' },
        inputType: 'choice',
        options: [
          { id: 'utg', label: { en: 'UTG acts first; CO acts last (in position)', 'zh-CN': 'UTG 先动；CO 最后动（有利位置）' } },
          { id: 'co', label: { en: 'CO acts first; UTG acts last', 'zh-CN': 'CO 先动；UTG 最后动' } },
        ],
        expectedOptionId: 'utg',
        criticalTags: ['POSITION_ORDER'],
        feedbackByError: {
          default: { en: 'Clockwise from BTN, UTG is reached before CO, so UTG acts first postflop.', 'zh-CN': '从 BTN 顺时针先经过 UTG 再到 CO，因此翻后 UTG 先行动。' },
        },
        correctFeedback: { en: 'Correct — UTG is out of position (first to act) against CO.', 'zh-CN': '正确——UTG 相对 CO 处于不利位置，先行动。' },
      },
      {
        kind: 'exact',
        itemId: 'f04-q4',
        moduleId: 'F04',
        objectiveIds: ['F04.action-order'],
        fixtureId: 'f04-fix-4',
        prompt: {
          en: 'On the Turn, SB, BB, and BTN are still in the hand. What is the exact Turn action order?',
          'zh-CN': '转牌圈场上还剩 SB、BB、BTN 三人。准确的行动顺序是？',
        },
        hint: { en: 'Start immediately left of BTN and move clockwise.', 'zh-CN': '从 BTN 顺时针左侧第一位开始。' },
        inputType: 'choice',
        options: [
          { id: 'sb_bb_btn', label: { en: 'SB → BB → BTN', 'zh-CN': 'SB → BB → BTN' } },
          { id: 'btn_sb_bb', label: { en: 'BTN → SB → BB', 'zh-CN': 'BTN → SB → BB' } },
          { id: 'bb_sb_btn', label: { en: 'BB → SB → BTN', 'zh-CN': 'BB → SB → BTN' } },
        ],
        expectedOptionId: 'sb_bb_btn',
        criticalTags: ['POSITION_ORDER'],
        feedbackByError: {
          default: { en: 'Postflop always proceeds clockwise from left of BTN: SB → BB → BTN.', 'zh-CN': '翻后永远从 BTN 左侧顺时针开始：SB → BB → BTN。' },
        },
        correctFeedback: { en: 'Correct — BTN acts last on every postflop street.', 'zh-CN': '正确——BTN 在翻后每条街都最后行动。' },
      },
      {
        kind: 'exact',
        itemId: 'f04-q5',
        moduleId: 'F04',
        objectiveIds: ['F04.headsup-exception'],
        fixtureId: 'f04-fix-5',
        prompt: {
          en: 'In a Heads-Up (2-player) hand, who posts the Small Blind and who acts FIRST preflop?',
          'zh-CN': '单挑（2 人）局中，谁下小盲？翻前谁第一个行动？',
        },
        hint: { en: 'Remember the Heads-Up BTN=SB exception.', 'zh-CN': '回忆单挑局的 BTN=SB 例外。' },
        inputType: 'choice',
        options: [
          { id: 'btn_both', label: { en: 'The Button posts the Small Blind AND acts first preflop', 'zh-CN': '按钮位下小盲，且翻前第一个行动' } },
          { id: 'bb_first', label: { en: 'The Big Blind acts first preflop', 'zh-CN': '大盲位翻前先行动' } },
        ],
        expectedOptionId: 'btn_both',
        criticalTags: ['HEADSUP_ORDER'],
        feedbackByError: {
          default: { en: 'In 2-player Hold’em, BTN = SB and acts first preflop (then last postflop).', 'zh-CN': '单挑局中 BTN 即 SB，翻前先动、翻后最后动。' },
        },
        correctFeedback: { en: 'Correct — Heads-Up BTN=SB acts first preflop and last postflop.', 'zh-CN': '正确——单挑局 BTN=SB 翻前先动、翻后最后动。' },
      },
      {
        kind: 'exact',
        itemId: 'f04-q6',
        moduleId: 'F04',
        objectiveIds: ['F04.sixmax-seats', 'F04.action-order'],
        fixtureId: 'f04-fix-6',
        prompt: {
          en: 'After Hand #1 finishes, Seat 2 was the Button. Who becomes the Button on Hand #2 (assuming all 6 seats are active)?',
          'zh-CN': '第 1 手牌中座位 2 是按钮位。若 6 个座位都在玩，第 2 手牌谁成为按钮位？',
        },
        hint: { en: 'The button moves one seat clockwise each hand.', 'zh-CN': '每手牌按钮位顺时针移动一格。' },
        inputType: 'choice',
        options: [
          { id: 'seat3', label: { en: 'Seat 3 (who was Small Blind on Hand #1)', 'zh-CN': '座位 3（上一手的小盲位）' } },
          { id: 'seat1', label: { en: 'Seat 1 (who was Cutoff on Hand #1)', 'zh-CN': '座位 1（上一手的关煞位）' } },
        ],
        expectedOptionId: 'seat3',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'The button rotates clockwise to the previous Small Blind (Seat 3).', 'zh-CN': '按钮位顺时针移至上一手的小盲位（座位 3）。' },
        },
        correctFeedback: { en: 'Correct — clockwise rotation guarantees every seat pays blinds fairly.', 'zh-CN': '正确——顺时针轮转保证每个座位公平分担盲注。' },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'f04-rem-1',
        moduleId: 'F04',
        objectiveIds: ['F04.action-order', 'F04.headsup-exception'],
        fixtureId: 'f04-rem-fix-1',
        isRemediationPool: true,
        prompt: {
          en: '[Fresh Check] In Heads-Up, BTN/SB calls preflop and BB checks. Who acts first on the Flop?',
          'zh-CN': '[新题复测] 单挑局中 BTN/SB 翻前平跟，BB 过牌。翻牌圈谁先行动？',
        },
        hint: { en: 'BTN always acts last postflop.', 'zh-CN': 'BTN 翻后永远最后行动。' },
        inputType: 'choice',
        options: [
          { id: 'bb', label: { en: 'BB acts first on the Flop', 'zh-CN': 'BB 翻牌圈先行动' } },
          { id: 'btn', label: { en: 'BTN/SB acts first on the Flop', 'zh-CN': 'BTN/SB 翻牌圈先行动' } },
        ],
        expectedOptionId: 'bb',
        criticalTags: ['POSITION_ORDER', 'HEADSUP_ORDER'],
        feedbackByError: {
          default: { en: 'In Heads-Up, BB acts first on every postflop street (Flop, Turn, River).', 'zh-CN': '单挑局翻后每条街均由 BB 先动。' },
        },
        correctFeedback: { en: 'Cleared! Position & Heads-Up order confirmed.', 'zh-CN': '已通过位置与单挑顺序复测！' },
      },
    ],
  },

  // =========================================================================
  // F05: Hand Lifecycle
  // =========================================================================
  {
    moduleId: 'F05',
    version: CURRICULUM_VERSION,
    objectives: [
      {
        id: 'F05.street-sequence',
        label: {
          en: 'Sequence all phases of a hand from blinds through Showdown',
          'zh-CN': '准确排序从下盲注到摊牌的完整手牌阶段',
        },
      },
      {
        id: 'F05.street-closure',
        label: {
          en: 'Determine exactly when a betting street closes vs. stays open',
          'zh-CN': '准确判断一条下注街何时结束、何时仍须继续行动',
        },
      },
      {
        id: 'F05.early-termination',
        label: {
          en: 'Recognize early hand termination (all fold) vs. Showdown',
          'zh-CN': '区分全员弃牌提前结束与打到河牌摊牌',
        },
      },
    ],
    assumptions: [
      {
        en: 'Standard digital cash NLHE lifecycle: Blinds → Deal (2 hole) → Preflop → Flop (3) → Turn (1) → River (1) → Showdown.',
        'zh-CN': '标准线上现金德扑流程：盲注 → 发底牌(2) → 翻前 → 翻牌(3) → 转牌(1) → 河牌(1) → 摊牌。',
      },
    ],
    failureModes: [
      {
        en: 'Closing preflop early before BB gets their voluntary check/raise option.',
        'zh-CN': '误以为大家补齐 1 BB 后不等大盲行动就发翻牌。',
      },
      {
        en: 'Dealing remaining streets when only one player is left after everyone else folds.',
        'zh-CN': '误以为对手全部弃牌后仍需把剩余公共牌发完。',
      },
    ],
    explanation: [
      {
        en: 'Every hand follows a deterministic loop: forced blinds are posted, 2 private hole cards are dealt to each active player, then up to four betting rounds occur — Preflop (0 board cards), Flop (3), Turn (1), and River (1).',
        'zh-CN': '每手牌遵循严格的阶段循环：先下强制盲注，每人发 2 张暗底牌，随后依次进行最多四轮下注——翻前（0 张公牌）、翻牌（3 张）、转牌（1 张）、河牌（1 张）。',
      },
      {
        en: 'A betting round closes ONLY when every active player with chips has acted voluntarily on that street and matched the current wager (or folded/gone all-in). If at any moment only 1 live player remains, the hand ends immediately without dealing further cards.',
        'zh-CN': '只有当所有仍有后手的活跃玩家都在本街自主行动并匹配当前下注额（或弃牌/全下）时，本街才结束。若中途只剩 1 名存活玩家，手牌立刻结束，不再发后续公共牌。',
      },
    ],
    workedExample: {
      id: 'we-f05',
      title: {
        en: 'Worked Example: Tracking Street Closure After a Re-Raise',
        'zh-CN': '示范案例：再加注后何时才算本街结束？',
      },
      setup: {
        en: 'On the Flop (3-way: BB, HJ, BTN): BB checks, HJ bets 2 BB, BTN raises to 6 BB. Who still owes an action before the Turn can be dealt?',
        'zh-CN': '3 人翻牌圈（BB、HJ、BTN）：BB 过牌，HJ 下注 2 BB，BTN 加注至 6 BB。在发转牌前，还有谁必须行动？',
      },
      walkthrough: [
        {
          en: '1. BTN’s raise to 6 BB resets the current wager to 6 BB and puts every other active player back in the pending queue.',
          'zh-CN': '1. BTN 加注至 6 BB 将本街目标额提高至 6 BB，其他所有活跃玩家都重新进入待行动队列。',
        },
        {
          en: '2. BB (currently 0) and HJ (currently 2 BB) must both act clockwise (BB first, then HJ). Only after both call 6 BB or fold does the Turn deal.',
          'zh-CN': '2. BB（已投 0）与 HJ（已投 2 BB）必须按顺时针依次表态（先 BB 后 HJ），两者均跟注至 6 BB 或弃牌后才会发转牌。',
        },
      ],
      takeaway: {
        en: 'A bet or raise always re-queues every other active seat to respond before the street can close.',
        'zh-CN': '任何下注或加注都会让其余活跃座位重新表态，全员匹配或弃牌后本街才会结束。',
      },
    },
    predictionPrompt: {
      id: 'pred-f05',
      prompt: {
        en: 'On the Turn (heads-up: BB vs. BTN), BB checks and BTN bets 4 BB. What is the ONLY way the River is dealt next?',
        'zh-CN': '单挑转牌圈（BB 对 BTN），BB 过牌，BTN 下注 4 BB。接下来什么情况才会发河牌？',
      },
      options: [
        { id: 'call', label: { en: 'BB calls 4 BB (matching BTN’s bet so both have acted and matched)', 'zh-CN': 'BB 跟注 4 BB（双方均已表态并匹配当前下注额）' } },
        { id: 'fold', label: { en: 'BB folds (then River is dealt anyway)', 'zh-CN': 'BB 弃牌（仍会发出河牌）' } },
      ],
      correctOptionId: 'call',
      revealExplanation: {
        en: 'Correct! If BB calls 4 BB, the Turn closes and the River is dealt. If BB folds, BTN wins immediately and no River is dealt.',
        'zh-CN': '正确！BB 跟注 4 BB 后转牌结束发河牌；若 BB 弃牌，BTN 直接赢池，不再发河牌。',
      },
    },
    widgetKind: 'guided_table',
    widgetPresetId: 'f05_lifecycle',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'f05-q1',
        moduleId: 'F05',
        objectiveIds: ['F05.street-sequence'],
        fixtureId: 'f05-fix-1',
        prompt: {
          en: 'How many total community cards are visible on the board during the Turn betting round?',
          'zh-CN': '在转牌圈下注阶段，牌桌上一共可见几张公共牌？',
        },
        hint: { en: 'Flop (3) + Turn (1).', 'zh-CN': '翻牌 3 张 + 转牌 1 张。' },
        inputType: 'choice',
        options: [
          { id: '4', label: { en: '4 community cards', 'zh-CN': '4 张公共牌' } },
          { id: '3', label: { en: '3 community cards', 'zh-CN': '3 张公共牌' } },
          { id: '5', label: { en: '5 community cards', 'zh-CN': '5 张公共牌' } },
        ],
        expectedOptionId: '4',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Flop deals 3, Turn adds 1 (total 4), River adds 1 (total 5).', 'zh-CN': '翻牌 3 张、转牌第 4 张、河牌第 5 张。' },
        },
        correctFeedback: { en: 'Correct — 4 community cards are on the board on the Turn.', 'zh-CN': '正确——转牌圈共有 4 张公共牌。' },
      },
      {
        kind: 'exact',
        itemId: 'f05-q2',
        moduleId: 'F05',
        objectiveIds: ['F05.street-sequence'],
        fixtureId: 'f05-fix-2',
        prompt: {
          en: 'When are the Small Blind and Big Blind posted?',
          'zh-CN': '小盲注和大盲注在什么时间点投入？',
        },
        hint: { en: 'They are forced bets that seed the pot before cards are dealt.', 'zh-CN': '它们是发牌前强制投入的起始底池。' },
        inputType: 'choice',
        options: [
          { id: 'before_deal', label: { en: 'Before hole cards are dealt (start of the hand)', 'zh-CN': '在发底牌之前（每手牌最开始）' } },
          { id: 'after_flop', label: { en: 'After the Flop is dealt', 'zh-CN': '在发完翻牌之后' } },
        ],
        expectedOptionId: 'before_deal',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Blinds are forced posts placed before hole cards are dealt.', 'zh-CN': '盲注是发底牌前必须投入的强制下注。' },
        },
        correctFeedback: { en: 'Correct — forced blinds seed the pot before any cards are dealt.', 'zh-CN': '正确——盲注在发牌前率先建立底池。' },
      },
      {
        kind: 'exact',
        itemId: 'f05-q3',
        moduleId: 'F05',
        objectiveIds: ['F05.street-closure'],
        fixtureId: 'f05-fix-3',
        prompt: {
          en: 'On the Flop (3 players: SB, BB, BTN), SB checks and BB checks. Can the Turn be dealt now?',
          'zh-CN': '3 人翻牌圈（SB、BB、BTN），SB 过牌、BB 过牌。现在可以发转牌了吗？',
        },
        hint: { en: 'Has BTN acted on the Flop yet?', 'zh-CN': 'BTN 在翻牌圈行动过了吗？' },
        inputType: 'choice',
        options: [
          { id: 'no', label: { en: 'No — BTN has not acted yet and may still Check or Bet', 'zh-CN': '不行——BTN 尚未行动，仍可选择过牌或下注' } },
          { id: 'yes', label: { en: 'Yes — two checks automatically end the street', 'zh-CN': '可以——连续两次过牌自动结束本街' } },
        ],
        expectedOptionId: 'no',
        criticalTags: ['STREET_CLOSURE'],
        feedbackByError: {
          default: { en: 'Every active seat must act before a street closes. BTN still owes an action.', 'zh-CN': '每位活跃玩家都必须表态后本街才结束，BTN 尚未行动。' },
        },
        correctFeedback: { en: 'Correct — only after BTN also checks does the Flop close.', 'zh-CN': '正确——必须等 BTN 也过牌后翻牌圈才结束。' },
      },
      {
        kind: 'exact',
        itemId: 'f05-q4',
        moduleId: 'F05',
        objectiveIds: ['F05.street-closure'],
        fixtureId: 'f05-fix-4',
        prompt: {
          en: 'Preflop, everyone folds to SB who completes to 1 BB. Why does the Flop NOT deal immediately?',
          'zh-CN': '翻前其余人弃牌，SB 补齐至 1 BB。为什么不会立刻发翻牌？',
        },
        hint: { en: 'Was BB’s 1 BB blind a voluntary action?', 'zh-CN': '大盲的 1 BB 是自主行动还是强制盲注？' },
        inputType: 'choice',
        options: [
          { id: 'bb_opt', label: { en: 'Because BB has not had a voluntary turn yet — BB gets to Check or Raise', 'zh-CN': '因为大盲尚未自主行动——BB 仍拥有过牌或加注权' } },
          { id: 'sb_again', label: { en: 'Because SB must act twice before the Flop', 'zh-CN': '因为 SB 翻前必须行动两次' } },
        ],
        expectedOptionId: 'bb_opt',
        criticalTags: ['STREET_CLOSURE'],
        feedbackByError: {
          default: { en: 'Forced blinds do not count as voluntary actions; BB always gets an option when action reaches them unraised.', 'zh-CN': '强制盲注不算自主行动，无人加注时大盲一定有表态权。' },
        },
        correctFeedback: { en: 'Correct — BB’s option must be resolved before the Flop deals.', 'zh-CN': '正确——必须先完成大盲的表态才会发翻牌。' },
      },
      {
        kind: 'exact',
        itemId: 'f05-q5',
        moduleId: 'F05',
        objectiveIds: ['F05.early-termination'],
        fixtureId: 'f05-fix-5',
        prompt: {
          en: 'On the Turn, Player A bets 5 BB and Player B (the only opponent) folds. What happens next?',
          'zh-CN': '转牌圈 A 下注 5 BB，唯一对手 B 弃牌。接下来发生什么？',
        },
        hint: { en: 'Only one live player remains.', 'zh-CN': '场上只剩一名存活玩家。' },
        inputType: 'choice',
        options: [
          { id: 'end', label: { en: 'Hand ends immediately; Player A wins the pot without dealing the River or showing cards', 'zh-CN': '手牌立刻结束；A 直接赢得底池，不发河牌也不亮牌' } },
          { id: 'river', label: { en: 'The River is still dealt for curiosity before awarding the pot', 'zh-CN': '先发完河牌再把底池给 A' } },
        ],
        expectedOptionId: 'end',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Single-survivor hands terminate immediately without running out remaining streets.', 'zh-CN': '只剩一人时手牌立即结束，绝不再发剩余公共牌。' },
        },
        correctFeedback: { en: 'Correct — single survivor wins immediately.', 'zh-CN': '正确——唯一留存者立刻收池。' },
      },
      {
        kind: 'exact',
        itemId: 'f05-q6',
        moduleId: 'F05',
        objectiveIds: ['F05.street-closure', 'F05.early-termination'],
        fixtureId: 'f05-fix-6',
        prompt: {
          en: 'On the River (heads-up), BB checks and BTN checks behind. What happens next?',
          'zh-CN': '单挑河牌圈，BB 过牌，BTN 随后过牌。接下来发生什么？',
        },
        hint: { en: 'The River is the final betting street and 2 players remain live.', 'zh-CN': '河牌是最后一条下注街，且仍有 2 名玩家存活。' },
        inputType: 'choice',
        options: [
          { id: 'showdown', label: { en: 'Proceed to Showdown — both live players compare their best 5-card hands', 'zh-CN': '进入摊牌——双方亮牌比较各自的最佳 5 张成牌' } },
          { id: 'split', label: { en: 'Automatic split pot because nobody bet on the River', 'zh-CN': '河牌无人下注所以自动平分底池' } },
        ],
        expectedOptionId: 'showdown',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Checking through the River still goes to Showdown to award the pot to the best 5-card hand.', 'zh-CN': '河牌双方过牌仍需摊牌比大小，由最强 5 张牌赢得底池。' },
        },
        correctFeedback: { en: 'Correct — River closure with 2+ live players leads directly to Showdown.', 'zh-CN': '正确——河牌结束且仍有 2 人以上存活时直接进入摊牌。' },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'f05-rem-1',
        moduleId: 'F05',
        objectiveIds: ['F05.street-closure'],
        fixtureId: 'f05-rem-fix-1',
        isRemediationPool: true,
        prompt: {
          en: '[Fresh Check] On the Flop (heads-up), BB bets 3 BB and BTN raises to 9 BB. Can the Turn be dealt now?',
          'zh-CN': '[新题复测] 单挑翻牌圈，BB 下注 3 BB，BTN 加注至 9 BB。现在能发转牌了吗？',
        },
        hint: { en: 'BB has only put in 3 BB facing 9 BB.', 'zh-CN': 'BB 只投入了 3 BB，面对 9 BB 尚未回应。' },
        inputType: 'choice',
        options: [
          { id: 'no', label: { en: 'No — BB must still respond (Fold, Call 6 BB more, or Re-raise)', 'zh-CN': '不能——BB 必须先回应（弃牌、补齐 6 BB 跟注或再加注）' } },
          { id: 'yes', label: { en: 'Yes — both players already acted once on the Flop', 'zh-CN': '可以——双方都已在翻牌圈行动过一次' } },
        ],
        expectedOptionId: 'no',
        criticalTags: ['STREET_CLOSURE'],
        feedbackByError: {
          default: { en: 'A street never closes while any active player faces an unmatched wager.', 'zh-CN': '只要有活跃玩家尚未匹配当前下注额，本街就不会结束。' },
        },
        correctFeedback: { en: 'Cleared! Street closure logic confirmed.', 'zh-CN': '已通过下注轮结束逻辑复测！' },
      },
    ],
  },

  // =========================================================================
  // F06: Legal Actions & Sizing Mechanics
  // =========================================================================
  {
    moduleId: 'F06',
    version: CURRICULUM_VERSION,
    objectives: [
      {
        id: 'F06.check-vs-call',
        label: {
          en: 'Distinguish Check (0 owed) vs. Call (positive owed) and Bet (first wager) vs. Raise (increasing an existing wager)',
          'zh-CN': '准确区分过牌与跟注、以及首次下注（Bet）与加注（Raise）',
        },
      },
      {
        id: 'F06.raise-to-and-min',
        label: {
          en: 'Compute exact amount to call, raise-to vs. raise-by, and minimum legal full raises',
          'zh-CN': '准确计算需跟注额、加注至与加注幅以及最小合法完整加注',
        },
      },
      {
        id: 'F06.short-bb-and-freefold',
        label: {
          en: 'Apply short-BB bring-in basics and distinguish rules legality from the free-fold UI safeguard',
          'zh-CN': '掌握短大盲仍按标准大盲补齐的基础规则，区分规则合法性与免费弃牌 UI 保护',
        },
      },
    ],
    assumptions: [
      {
        en: 'Ruleset digital-nlhe-cash-v1: blinds 0.5/1 BB (50/100 minor units), minimum full raise increment never shrinks below 1 BB or the last full raise increment.',
        'zh-CN': '采用 digital-nlhe-cash-v1 规则集：盲注 0.5/1 BB，最小完整加注增量不低于 1 BB 或前一次完整加注增量。',
      },
    ],
    failureModes: [
      {
        en: 'Confusing "call amount" (incremental chips owed) with "total street commitment" (raise-to).',
        'zh-CN': '混淆“需再投入的跟注额”与“本街总投入额（加注至）”。',
      },
      {
        en: 'Doubling the total wager instead of adding the previous raise increment (e.g., thinking 1 BB → 3 BB requires min-raising to 6 BB instead of 5 BB).',
        'zh-CN': '把最小再加注误算为“总额翻倍”（例如 1→3 BB 后误以为最小加注至 6 BB 而非 5 BB）。',
      },
    ],
    explanation: [
      {
        en: 'You can CHECK only when you owe 0 chips to match the current street wager; otherwise you must FOLD, CALL (pay the incremental difference), or RAISE. When no wager exists postflop, the first wager is a BET (minimum 1 BB unless all-in for less); increasing an existing wager is a RAISE.',
        'zh-CN': '仅当本街欠补额为 0 时才能过牌（Check）；否则只能弃牌、跟注（补齐差额）或加注。翻后尚无人下注时的首次投入叫下注（Bet，最低 1 BB 或全下）；在已有下注上提高额度叫加注（Raise）。',
      },
      {
        en: 'Minimum full raise = current wager + last full raise increment. Preflop blinds start the increment at 1 BB (so opening min-raise is 1 + 1 = 2 BB). If UTG raises from 1 BB to 3 BB (+2 BB increment), the minimum 3-bet is 3 + 2 = 5 BB (NOT 6 BB!). And if BB is all-in for only 0.3 BB while other players still have chips, the preflop bring-in stays 1 BB (nominal BB).',
        'zh-CN': '最小完整加注 = 当前最高下注额 + 上一次完整加注增量。翻前初始增量为 1 BB（最小开池加注至 2 BB）。若 UTG 从 1 BB 加注至 3 BB（增量 +2 BB），则最小再加注至 3 + 2 = 5 BB（不是 6 BB！）。若大盲短码全下仅 0.3 BB 且仍有其他活跃对手，翻前跟注门槛依然按标准 1 BB 计算。',
      },
    ],
    workedExample: {
      id: 'we-f06',
      title: {
        en: 'Worked Example: Raise-To vs. Raise-By & Incremental Call',
        'zh-CN': '示范案例：加注至、加注幅与增量跟注额',
      },
      setup: {
        en: 'Blinds 0.5 / 1 BB. UTG raises to 3.5 BB. Everyone folds to SB (who already posted 0.5 BB).',
        'zh-CN': '盲注 0.5 / 1 BB。UTG 加注至 3.5 BB，其余人弃牌轮到已放 0.5 BB 的小盲 SB。',
      },
      walkthrough: [
        {
          en: '1. Incremental amount to call for SB = 3.5 − 0.5 = 3.0 BB (SB’s 0.5 BB blind already counts toward the 3.5 BB street total).',
          'zh-CN': '1. SB 需补齐的跟注额 = 3.5 − 0.5 = 3.0 BB（SB 已放的 0.5 BB 计入本街总额）。',
        },
        {
          en: '2. UTG raised from 1.0 BB to 3.5 BB, so the raise-by increment is +2.5 BB. SB’s minimum legal raise-TO is 3.5 + 2.5 = 6.0 BB (requiring 5.5 BB additional chips from SB’s stack).',
          'zh-CN': '2. UTG 从 1.0 BB 加注至 3.5 BB，加注幅为 +2.5 BB。因此 SB 最小合法“加注至”为 3.5 + 2.5 = 6.0 BB（从后手再投入 5.5 BB）。',
        },
      ],
      takeaway: {
        en: 'Always track total street commitment (raise-to) separately from incremental chips needed from your stack.',
        'zh-CN': '务必分清“本街总投入额（加注至）”与“从后手再补齐的增量筹码”。',
      },
    },
    predictionPrompt: {
      id: 'pred-f06',
      prompt: {
        en: 'On the Flop, BB bets 4 BB into a 6 BB pot. BTN wants to make the minimum legal raise. What is BTN’s minimum raise-TO amount?',
        'zh-CN': '翻牌圈底池 6 BB，BB 下注 4 BB。BTN 想做最小合法加注，最小“加注至”是多少？',
      },
      options: [
        { id: '8bb', label: { en: '8 BB (4 BB wager + 4 BB full bet increment = 8 BB)', 'zh-CN': '8 BB（4 BB 当前额 + 4 BB 下注增量 = 8 BB）' } },
        { id: '5bb', label: { en: '5 BB (just 1 BB more than 4 BB)', 'zh-CN': '5 BB（只需比 4 BB 多 1 BB）' } },
      ],
      correctOptionId: '8bb',
      revealExplanation: {
        en: 'Correct! BB’s opening bet of 4 BB set the full raise increment to 4 BB, so the minimum raise-to is 4 + 4 = 8 BB.',
        'zh-CN': '正确！BB 的 4 BB 首次下注将完整增量设为 4 BB，因此最小加注至 4 + 4 = 8 BB。',
      },
    },
    widgetKind: 'guided_table',
    widgetPresetId: 'f06_sizing',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'f06-q1',
        moduleId: 'F06',
        objectiveIds: ['F06.check-vs-call'],
        fixtureId: 'f06-fix-1',
        prompt: {
          en: 'On the Flop, BB bets 2 BB. Action is on BTN. Is "Check" a legal action for BTN?',
          'zh-CN': '翻牌圈 BB 下注 2 BB，轮到 BTN。BTN 可以选择“过牌（Check）”吗？',
        },
        hint: { en: 'Check is legal ONLY when owed === 0.', 'zh-CN': '只有当欠补额为 0 时才能过牌。' },
        inputType: 'choice',
        options: [
          { id: 'no', label: { en: 'No — BTN faces a 2 BB bet and must Fold, Call 2 BB, or Raise to at least 4 BB', 'zh-CN': '不行——BTN 面对 2 BB 下注，只能弃牌、跟注 2 BB 或至少加注至 4 BB' } },
          { id: 'yes', label: { en: 'Yes — BTN can Check to see the Turn for free', 'zh-CN': '可以——BTN 可以过牌免费看转牌' } },
        ],
        expectedOptionId: 'no',
        criticalTags: ['LEGAL_ACTION'],
        feedbackByError: {
          default: { en: 'Once a bet is live on the street, Check is illegal; you must Fold, Call, or Raise.', 'zh-CN': '一旦本街已有下注，就不能过牌，只能弃牌、跟注或加注。' },
        },
        correctFeedback: { en: 'Correct — Check is only legal when facing 0 to call.', 'zh-CN': '正确——只有面对 0 欠补额时才能过牌。' },
      },
      {
        kind: 'exact',
        itemId: 'f06-q2',
        moduleId: 'F06',
        objectiveIds: ['F06.raise-to-and-min'],
        fixtureId: 'f06-fix-2',
        prompt: {
          en: 'Blinds 0.5 / 1 BB. UTG raises to 3 BB, and CO calls 3 BB. Action reaches BB (who posted 1 BB). How many ADDITIONAL chips must BB put in to Call?',
          'zh-CN': '盲注 0.5 / 1 BB。UTG 加注至 3 BB，CO 跟注 3 BB，轮到已放 1 BB 的 BB。BB 跟注需要再投入多少筹码？',
        },
        hint: { en: 'Subtract BB’s already-posted 1 BB from the 3 BB wager.', 'zh-CN': '用 3 BB 减去 BB 已经投入的 1 BB。' },
        inputType: 'choice',
        options: [
          { id: '2bb', label: { en: '2 BB additional (bringing BB’s total street commitment to 3 BB)', 'zh-CN': '再投入 2 BB（使本街总投入达到 3 BB）' } },
          { id: '3bb', label: { en: '3 BB additional (making 4 BB total)', 'zh-CN': '再投入 3 BB（总共 4 BB）' } },
        ],
        expectedOptionId: '2bb',
        criticalTags: ['LEGAL_ACTION'],
        feedbackByError: {
          default: { en: 'Your blind already counts toward your preflop street commitment: 3 BB − 1 BB = 2 BB additional.', 'zh-CN': '盲注计入本街已投额：3 BB − 1 BB = 需再补 2 BB。' },
        },
        correctFeedback: { en: 'Correct — BB only pays the incremental 2 BB difference.', 'zh-CN': '正确——BB 只需补齐 2 BB 差额。' },
      },
      {
        kind: 'exact',
        itemId: 'f06-q3',
        moduleId: 'F06',
        objectiveIds: ['F06.raise-to-and-min'],
        fixtureId: 'f06-fix-3',
        prompt: {
          en: 'Blinds 0.5 / 1 BB. UTG raises to 2.5 BB. What is the minimum legal 3-bet (raise-TO) for HJ?',
          'zh-CN': '盲注 0.5 / 1 BB。UTG 加注至 2.5 BB，HJ 的最小合法再加注（加注至）是多少？',
        },
        hint: { en: 'Increment was 2.5 − 1.0 = +1.5 BB. Add +1.5 BB to 2.5 BB.', 'zh-CN': '前一次增量为 2.5 − 1.0 = +1.5 BB，再加 1.5 BB 到 2.5 BB 上。' },
        inputType: 'choice',
        options: [
          { id: '4bb', label: { en: '4.0 BB (2.5 + 1.5 = 4.0 BB)', 'zh-CN': '4.0 BB（2.5 + 1.5 = 4.0 BB）' } },
          { id: '5bb', label: { en: '5.0 BB (2.5 × 2)', 'zh-CN': '5.0 BB（2.5 × 2）' } },
          { id: '3.5bb', label: { en: '3.5 BB (2.5 + 1.0)', 'zh-CN': '3.5 BB（2.5 + 1.0）' } },
        ],
        expectedOptionId: '4bb',
        criticalTags: ['MIN_RAISE_MATH'],
        feedbackByError: {
          '5bb': { en: 'Do not double the total wager! Add the raise-by increment (+1.5 BB) to 2.5 BB → 4.0 BB.', 'zh-CN': '不要把总额直接翻倍！用 2.5 BB 加上前次增量 +1.5 BB = 4.0 BB。' },
          default: { en: 'Min raise-to = currentWager (2.5) + lastIncrement (1.5) = 4.0 BB.', 'zh-CN': '最小加注至 = 当前额(2.5) + 上次增量(1.5) = 4.0 BB。' },
        },
        correctFeedback: { en: 'Correct — 2.5 + 1.5 = 4.0 BB.', 'zh-CN': '正确——2.5 + 1.5 = 4.0 BB。' },
      },
      {
        kind: 'exact',
        itemId: 'f06-q4',
        moduleId: 'F06',
        objectiveIds: ['F06.check-vs-call'],
        fixtureId: 'f06-fix-4',
        prompt: {
          en: 'On the Flop, nobody has wagered yet (current wager = 0). BB puts in 3 BB. Is this action a BET or a RAISE?',
          'zh-CN': '翻牌圈尚无人投入筹码（当前额为 0），BB 投入 3 BB。这个动作叫“下注（Bet）”还是“加注（Raise）”？',
        },
        hint: { en: 'The first wager on a postflop street is always a Bet.', 'zh-CN': '翻后每条街的第一次投入永远叫下注（Bet）。' },
        inputType: 'choice',
        options: [
          { id: 'bet', label: { en: 'Bet (opening wager on a street with no prior wager)', 'zh-CN': '下注 Bet（本街尚无下注时的首次投入）' } },
          { id: 'raise', label: { en: 'Raise (because there is already a pot from preflop)', 'zh-CN': '加注 Raise（因为翻前已经形成了底池）' } },
        ],
        expectedOptionId: 'bet',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'Each new postflop street starts at 0 wager, so the first wager is a Bet, not a Raise.', 'zh-CN': '翻后每条街都从 0 重新开始，首次投入叫下注（Bet）。' },
        },
        correctFeedback: { en: 'Correct — first wager on a postflop street is a Bet; increasing it is a Raise.', 'zh-CN': '正确——翻后首次投入叫 Bet，在 Bet 之上提高才叫 Raise。' },
      },
      {
        kind: 'exact',
        itemId: 'f06-q5',
        moduleId: 'F06',
        objectiveIds: ['F06.short-bb-and-freefold'],
        fixtureId: 'f06-fix-5',
        prompt: {
          en: 'Blinds are 0.5 / 1 BB (50 / 100 chips). BB only had 0.3 BB (30 chips) left and is all-in for the blind. UTG (100 BB stack) acts first preflop with other full-stack players still behind. How much must UTG put in to Call?',
          'zh-CN': '盲注 0.5 / 1 BB。BB 只剩 0.3 BB 全下盲注，UTG（100 BB）先动且身后仍有满码对手。UTG 想平跟需要投入多少？',
        },
        hint: { en: 'Nominal Big Blind bring-in still applies while other active players can contest.', 'zh-CN': '只要还有其他活跃对手可竞争，翻前门槛仍按标准大盲计算。' },
        inputType: 'choice',
        options: [
          { id: '1bb', label: { en: '1.0 BB (nominal Big Blind bring-in; min-raise is 2.0 BB)', 'zh-CN': '1.0 BB（按标准大盲补齐；最小加注至 2.0 BB）' } },
          { id: '0.3bb', label: { en: '0.3 BB (matching BB’s short all-in)', 'zh-CN': '0.3 BB（只需跟齐大盲的短码）' } },
        ],
        expectedOptionId: '1bb',
        criticalTags: ['SHORT_BB_BRINGIN'],
        feedbackByError: {
          default: { en: 'Even when BB is short all-in, the preflop bring-in remains the nominal 1 BB (and min-raise 2 BB) while other active seats remain.', 'zh-CN': '即便大盲短码全下，只要桌上还有其他活跃玩家，翻前跟注门槛仍是标准 1 BB，最小加注仍为 2 BB。' },
        },
        correctFeedback: { en: 'Correct — nominal BB bring-in prevents a short blind from shrinking the preflop stakes.', 'zh-CN': '正确——标准大盲补齐规则确保短码大盲不会缩小全桌翻前门槛。' },
      },
      {
        kind: 'exact',
        itemId: 'f06-q6',
        moduleId: 'F06',
        objectiveIds: ['F06.short-bb-and-freefold'],
        fixtureId: 'f06-fix-6',
        prompt: {
          en: 'When you can Check for free (0 owed), TurnRiver hides the Fold button in guided beginner drills. Why?',
          'zh-CN': '当你能够免费过牌（欠补额为 0）时，TurnRiver 在引导练习中会隐藏弃牌按钮。原因是什么？',
        },
        hint: { en: 'Separate rules legality from UI ergonomics.', 'zh-CN': '区分“规则是否允许”与“教学界面防误触保护”。' },
        inputType: 'choice',
        options: [
          { id: 'ui_guard', label: { en: 'It is a teaching UI safeguard against accidental misclicks — checking for free strictly dominates folding', 'zh-CN': '这是防止新手误触的教学 UI 保护——免费过牌严格优于放弃底池权益' } },
          { id: 'illegal', label: { en: 'Because folding out of turn or folding for free is illegal in all live poker rooms', 'zh-CN': '因为所有线下扑克室都严禁免费弃牌' } },
        ],
        expectedOptionId: 'ui_guard',
        criticalTags: [],
        feedbackByError: {
          default: { en: 'In live rules a player could technically muck for free, so hiding/confirming free fold is explicitly a UI teaching safeguard.', 'zh-CN': '规则上玩家确实可以主动放弃，因此隐藏或二次确认免费弃牌是明确标注的教学界面保护。' },
        },
        correctFeedback: { en: 'Correct — we clearly separate rules legality from helpful beginner UI safeguards.', 'zh-CN': '正确——清晰区分规则本身与防误触的教学界面保护。' },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'f06-rem-1',
        moduleId: 'F06',
        objectiveIds: ['F06.raise-to-and-min'],
        fixtureId: 'f06-rem-fix-1',
        isRemediationPool: true,
        prompt: {
          en: '[Fresh Check] Blinds 0.5 / 1 BB. CO raises to 4 BB. What is BTN’s minimum legal 3-bet (raise-TO)?',
          'zh-CN': '[新题复测] 盲注 0.5 / 1 BB。CO 加注至 4 BB，BTN 的最小合法再加注（加注至）是多少？',
        },
        hint: { en: 'CO raised by +3 BB (from 1 to 4). Add +3 BB to 4 BB.', 'zh-CN': 'CO 的加注幅是 +3 BB（1→4），因此 4 + 3 = 7 BB。' },
        inputType: 'choice',
        options: [
          { id: '7bb', label: { en: '7 BB (4 + 3 = 7 BB)', 'zh-CN': '7 BB（4 + 3 = 7 BB）' } },
          { id: '8bb', label: { en: '8 BB (4 × 2)', 'zh-CN': '8 BB（4 × 2）' } },
          { id: '5bb', label: { en: '5 BB (4 + 1)', 'zh-CN': '5 BB（4 + 1）' } },
        ],
        expectedOptionId: '7bb',
        criticalTags: ['MIN_RAISE_MATH', 'LEGAL_ACTION', 'SHORT_BB_BRINGIN'],
        feedbackByError: {
          default: { en: 'Raise increment from 1 BB to 4 BB is +3 BB, so min raise-to is 4 + 3 = 7 BB.', 'zh-CN': '从 1 BB 到 4 BB 增量为 +3 BB，最小再加注至 4 + 3 = 7 BB。' },
        },
        correctFeedback: { en: 'Cleared! Minimum full raise mechanics confirmed.', 'zh-CN': '已通过最小加注机制复测！' },
      },
    ],
  },
];
