import type { ShippedModuleContent } from './types';

export const M2_MODULES_PART1: readonly ShippedModuleContent[] = [
  // =========================================================================
  // F07 — All-Ins, Side Pots & Reopening
  // =========================================================================
  {
    moduleId: 'F07',
    version: '2.0.0-m2',
    objectives: [
      {
        id: 'F07-O1',
        label: {
          en: 'Separate uncalled-bet refunds from main and side pots',
          'zh-CN': '区分未跟注退回筹码与主池/边池分层',
        },
      },
      {
        id: 'F07-O2',
        label: {
          en: 'Account for folded dead money and clockwise odd-chip splits',
          'zh-CN': '正确核算弃牌死钱与顺时针零头筹码分配',
        },
      },
      {
        id: 'F07-O3',
        label: {
          en: 'Apply per-player cumulative full-increment reopening (TDA Rule 49)',
          'zh-CN': '运用按玩家累计满额加注的重开规则（TDA 49）',
        },
      },
    ],
    assumptions: [
      {
        en: 'Digital cash baseline (digital-nlhe-cash-v1): integer minor units, per-street uncalled refunds, clockwise odd-chip from button per pot.',
        'zh-CN': '数字现金桌基线（digital-nlhe-cash-v1）：整数筹码单位、每街即时退回未跟注部分、按底池从按钮左侧顺时针分配零头。',
      },
      {
        en: 'No-Limit reopening requires a full raise increment R since the player’s last voluntary action (no Fixed-Limit 50% rule).',
        'zh-CN': '无限注德州扑克重开加注需满足自上次主动行动以来净增量 ≥ R（不适用限注 50% 规则）。',
      },
    ],
    failureModes: [
      {
        en: 'Treating an uncalled overbet as part of the contested pot instead of refunding it first.',
        'zh-CN': '把无人跟注的超额下注误算进主池或边池，而忘记先退回。',
      },
      {
        en: 'Assuming any all-in automatically reopens betting for a player who already called a higher wager.',
        'zh-CN': '误以为只要有人全下，就一定能给已行动过的玩家重开加注权。',
      },
    ],
    explanation: [
      {
        en: 'In No-Limit Hold’em, a player can never win more from each opponent than they put into the pot themselves. When a short stack goes all-in and deeper stacks keep betting, chips split into a Main Pot (all live players eligible) and one or more Side Pots (only deeper live players eligible).',
        'zh-CN': '在无限注德州扑克中，每位玩家最多只能从每个对手那里赢得等于自身投入额的筹码。当短码全下而深码继续下注时，底池会分为主池（所有未弃牌玩家可争）与边池（仅更深筹码可争）。',
      },
      {
        en: 'Before slicing pots, any uncalled excess above the second-highest contributor is refunded immediately. Folded players’ chips ("dead money") stay in the pot layers up to their contribution level, but folded seats can never win any pot.',
        'zh-CN': '分层前，高于第二大投入额的未跟注筹码会立即退回。弃牌玩家的筹码（“死钱”）按其投入上限留在对应底池层中，但弃牌者永远无权赢池。',
      },
      {
        en: 'Odd chips in any split pot are awarded one chip at a time clockwise starting from the first live winner left of the Button, evaluated independently per pot. For short all-ins below the full raise increment R, already-acted players are reopened only if cumulative raises since their last voluntary action reach at least R (W - L_i >= R).',
        'zh-CN': '平分底池出现无法整除的零头筹码时，按每个底池独立计算，从按钮位左侧第一位并列赢家起顺时针逐枚派发。面对不足满额增量 R 的短全下，已行动玩家仅当自上次主动行动起的累计涨幅 W - L_i ≥ R 时才重开加注权。',
      },
    ],
    workedExample: {
      id: 'F07-WE1',
      title: {
        en: 'Dead Money + Uncalled Refund + Side Pot (FIX-POT-DEAD)',
        'zh-CN': '死钱、未跟注退回与边池拆解（FIX-POT-DEAD）',
      },
      setup: {
        en: 'Seat A puts in 200 and folds; Seat B goes all-in for 80; Seat C puts in 400 and is live.',
        'zh-CN': '座位 A 投入 200 后弃牌；座位 B 全下 80；座位 C 投入 400 且存活。',
      },
      walkthrough: [
        {
          en: '1. Second-highest contributor is Seat A (200), so Seat C’s uncalled 200 (400 - 200) is refunded immediately to C.',
          'zh-CN': '1. 第二大投入者为 A（200），因此 C 多出的 200（400 - 200）先直接退回给 C。',
        },
        {
          en: '2. Main Pot caps at B’s 80 across all three contributors: 80 (A) + 80 (B) + 80 (C) = 240. Eligible winners: B and C.',
          'zh-CN': '2. 主池按 B 的 80 封顶，三人各贡献 80：80+80+80 = 240，可争赢家为 B 和 C。',
        },
        {
          en: '3. Side Pot 1 covers 80→200 from A (120 dead money) + C (120) = 240. Only C is live above 80, so C wins Side Pot 1 uncontested.',
          'zh-CN': '3. 边池 1 收纳 80→200 区间：A 死钱 120 + C 投入 120 = 240，仅 C 存活，C 直接收下边池 1。',
        },
      ],
      takeaway: {
        en: 'Always refund uncalled excess first, then slice upward by live-player commitment levels while keeping folded dead money inside the layers.',
        'zh-CN': '先退回未跟注部分，再按存活玩家投入额由低到高切分底池，同时保留弃牌死钱。',
      },
    },
    predictionPrompt: {
      id: 'F07-P1',
      prompt: {
        en: 'In a 6-max hand, Seat 1 (BTN, 100) and Seat 3 (BB, 100) tie for a 251-chip Main Pot (SB folded 51). Who receives the extra 1 odd chip?',
        'zh-CN': '6 人桌中，1 号位按钮（100）与 3 号位大盲（100）平分 251 筹码的主池（小盲弃牌 51）。多出的 1 枚零头筹码归谁？',
      },
      options: [
        { id: 'bb', label: { en: 'Seat 3 (BB) gets 126; BTN gets 125', 'zh-CN': '3 号位大盲得 126，按钮位得 125' } },
        { id: 'btn', label: { en: 'Seat 1 (BTN) gets 126; BB gets 125', 'zh-CN': '1 号位按钮得 126，大盲位得 125' } },
        { id: 'house', label: { en: 'The extra 1 chip stays on the table for the next hand', 'zh-CN': '多余 1 枚留在桌上归下一手' } },
      ],
      correctOptionId: 'bb',
      revealExplanation: {
        en: 'Odd chips go clockwise starting from the first live winner left of the Button. Seat 3 (BB) is left of Seat 1 (BTN), so BB gets 126 and BTN gets 125.',
        'zh-CN': '零头筹码从按钮位左侧第一位存活赢家起顺时针分配。3 号位大盲在 1 号位按钮左侧，因此大盲得 126、按钮得 125。',
      },
    },
    widgetKind: 'sidepot_slicer',
    widgetPresetId: 'FIX-POT-DEAD',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'F07-Q1',
        moduleId: 'F07',
        objectiveIds: ['F07-O1'],
        fixtureId: 'FIX-POT-DEAD',
        prompt: {
          en: 'Seat A puts in 200 and folds. Seat B is all-in for 80. Seat C puts in 400 and stays live. How much is refunded to C before pots are built?',
          'zh-CN': 'A 投入 200 后弃牌，B 全下 80，C 投入 400 且未弃牌。构建底池前应先退回 C 多少筹码？',
        },
        hint: {
          en: 'Compare the highest contributor (400) against the second-highest contributor (200), including folded dead money.',
          'zh-CN': '比较最高投入（400）与第二高投入（200，包含弃牌者投入）。',
        },
        inputType: 'choice',
        options: [
          { id: '200', label: { en: '200 chips refunded to C', 'zh-CN': '退回 C 200 筹码' } },
          { id: '320', label: { en: '320 chips refunded to C', 'zh-CN': '退回 C 320 筹码' } },
          { id: '0', label: { en: '0 chips — all 400 stay in the pot', 'zh-CN': '0 筹码——全部 400 留在底池' } },
        ],
        expectedOptionId: '200',
        criticalTags: ['UNCALLED_REFUND'],
        feedbackByError: {
          '320': {
            en: 'Seat A matched up to 200 before folding, so only 400 - 200 = 200 is uncalled. The 80→200 slice with A’s dead money becomes Side Pot 1 for C.',
            'zh-CN': 'A 在弃牌前匹配了 200，因此未跟注部分是 400 - 200 = 200；80→200 区间与 A 的死钱组成 C 的边池。',
          },
          '0': {
            en: 'Nobody matched C above 200, so the uncalled 200 excess must be returned to C immediately.',
            'zh-CN': '无人匹配 C 超过 200 的部分，未跟注的 200 必须立即退还。',
          },
          default: {
            en: 'Uncalled excess equals highest contribution minus second-highest contribution: 400 - 200 = 200.',
            'zh-CN': '未跟注退回额等于最高投入减去第二高投入：400 - 200 = 200。',
          },
        },
        correctFeedback: {
          en: 'Correct! 200 is refunded immediately to C, leaving Main Pot 240 (B, C) and Side Pot 240 (C).',
          'zh-CN': '正确！先退回 C 200 筹码，剩余主池 240（B、C 可争）和边池 240（仅 C 可争）。',
        },
      },
      {
        kind: 'exact',
        itemId: 'F07-Q2',
        moduleId: 'F07',
        objectiveIds: ['F07-O1', 'F07-O2'],
        fixtureId: 'FIX-POT-CASCADE',
        prompt: {
          en: 'Contributions: P1=25 (All-In), P2=75 (Folded), P3=100 (Live), P4=100 (Live), P5=10 (Folded). What is the exact Main Pot size?',
          'zh-CN': '各座位投入：P1=25（全下）、P2=75（弃牌）、P3=100（存活）、P4=100（存活）、P5=10（弃牌）。主池总额是多少？',
        },
        hint: {
          en: 'Cap every contributor at the lowest live level (25): min(25,25)+min(75,25)+min(100,25)+min(100,25)+min(10,25).',
          'zh-CN': '按最低存活额 25 封顶累加所有人的贡献：25+25+25+25+10。',
        },
        inputType: 'choice',
        options: [
          { id: '110', label: { en: '110 chips', 'zh-CN': '110 筹码' } },
          { id: '75', label: { en: '75 chips (only live players)', 'zh-CN': '75 筹码（只算存活玩家）' } },
          { id: '125', label: { en: '125 chips (5 × 25)', 'zh-CN': '125 筹码（5 × 25）' } },
        ],
        expectedOptionId: '110',
        criticalTags: ['SIDE_POT_MATH'],
        feedbackByError: {
          '75': {
            en: 'Do not exclude folded dead money! P2 contributed 25 into the 0→25 layer and P5 contributed 10.',
            'zh-CN': '不能漏算弃牌死钱！P2 贡献了 25，P5 贡献了 10。',
          },
          '125': {
            en: 'P5 only put in 10 before folding, not 25, so the Main Pot is 25+25+25+25+10 = 110.',
            'zh-CN': 'P5 弃牌前只投入了 10 而非 25，所以主池为 25+25+25+25+10 = 110。',
          },
          default: {
            en: 'Sum min(contribution, 25) across all 5 seats: 25 + 25 + 25 + 25 + 10 = 110.',
            'zh-CN': '对 5 个座位分别取 min(投入, 25) 求和：25+25+25+25+10 = 110。',
          },
        },
        correctFeedback: {
          en: 'Spot on! Main Pot = 110 (P1, P3, P4 eligible) and Side Pot = 200 (P3, P4 eligible). Total = 310.',
          'zh-CN': '完全正确！主池 110（P1、P3、P4 可争），边池 200（P3、P4 可争），总计 310。',
        },
      },
      {
        kind: 'exact',
        itemId: 'F07-Q3',
        moduleId: 'F07',
        objectiveIds: ['F07-O2'],
        fixtureId: 'FIX-POT-ODD',
        prompt: {
          en: '6-seat table: Seat 1 (BTN) and Seat 3 (BB) tie for a 251-chip pot. How is the pot split?',
          'zh-CN': '6 人桌中，1 号位（BTN）和 3 号位（BB）平分 251 筹码底池，如何分配？',
        },
        hint: {
          en: '251 = 125 + 125 + 1 odd chip. The odd chip goes clockwise left of the Button.',
          'zh-CN': '251 = 125 + 125 + 1 枚零头。零头归按钮左侧最先遇到的赢家。',
        },
        inputType: 'choice',
        options: [
          { id: 'bb_126', label: { en: 'BB (Seat 3) wins 126, BTN (Seat 1) wins 125', 'zh-CN': 'BB（3号位）赢 126，BTN（1号位）赢 125' } },
          { id: 'btn_126', label: { en: 'BTN (Seat 1) wins 126, BB (Seat 3) wins 125', 'zh-CN': 'BTN（1号位）赢 126，BB（3号位）赢 125' } },
          { id: 'half', label: { en: '125.5 chips each', 'zh-CN': '每人 125.5 筹码' } },
        ],
        expectedOptionId: 'bb_126',
        criticalTags: ['ODD_CHIP'],
        feedbackByError: {
          btn_126: {
            en: 'The Button is always LAST in clockwise order left of the Button, so BB (Seat 3) gets the odd chip.',
            'zh-CN': '按钮位在按钮左侧顺时针顺序中排在最后，因此零头归大盲位（3 号位）。',
          },
          half: {
            en: 'Chip accounting uses exact indivisible integer units; fractional half-chips do not exist.',
            'zh-CN': '筹码采用不可再分的整数单位，不存在 0.5 枚筹码。',
          },
          default: {
            en: 'Clockwise left of Seat 1 reaches Seat 3 before Seat 1, so Seat 3 receives 126.',
            'zh-CN': '从 1 号位左侧顺时针先到 3 号位，因此 3 号位得 126。',
          },
        },
        correctFeedback: {
          en: 'Correct! Exact integer division gives 125 each, plus the odd chip to Seat 3 (first left of BTN).',
          'zh-CN': '正确！整除每人 125，多出 1 枚归按钮左侧首位的 3 号位。',
        },
      },
      {
        kind: 'exact',
        itemId: 'F07-Q4',
        moduleId: 'F07',
        objectiveIds: ['F07-O3'],
        fixtureId: 'FIX-TDA-49-EX1',
        prompt: {
          en: '50/100 Postflop: A bets 100, B goes all-in 125, C calls 125, D goes all-in 200, E calls 200. When action returns to A, may A raise?',
          'zh-CN': '50/100 翻后：A 下注 100，B 全下 125，C 跟注 125，D 全下 200，E 跟注 200。轮回 A 时，A 可以加注吗？',
        },
        hint: {
          en: 'Check W - L_A >= R: current wager W=200, A’s last voluntary level L_A=100, full increment R=100.',
          'zh-CN': '检查 W - L_A ≥ R：当前注额 W=200，A 上次主动行动 L_A=100，满额增量 R=100。',
        },
        inputType: 'choice',
        options: [
          { id: 'yes_300', label: { en: 'Yes — A faces a cumulative +100 (>= R=100), min raise-to 300', 'zh-CN': '可以——A 面对累计 +100（≥ R=100），最小加注至 300' } },
          { id: 'no_short', label: { en: 'No — neither B (+25) nor D (+75) was a full raise alone', 'zh-CN': '不行——B（+25）和 D（+75）单次都不足满额' } },
          { id: 'yes_275', label: { en: 'Yes — min raise-to 275 (200 + 75)', 'zh-CN': '可以——最小加注至 275（200 + 75）' } },
        ],
        expectedOptionId: 'yes_300',
        criticalTags: ['REOPENING_RULE'],
        feedbackByError: {
          no_short: {
            en: 'Under TDA Rule 49, multiple short all-ins combine cumulatively! A’s net increase is 200 - 100 = 100 >= R (100), reopening A.',
            'zh-CN': '根据 TDA 规则 49，多次短全下会累计计算！A 面对的净涨幅为 200 - 100 = 100 ≥ R，因此 A 重开加注权。',
          },
          yes_275: {
            en: 'Short all-ins NEVER shrink the full raise increment R. R stays 100, so min raise-to is 200 + 100 = 300.',
            'zh-CN': '短全下绝不会缩小满额增量 R。R 仍为 100，所以最小加注至 200 + 100 = 300。',
          },
          default: {
            en: 'W - L_A = 200 - 100 = 100 >= R (100), so A is reopened with min raise-to W + R = 300.',
            'zh-CN': 'W - L_A = 100 ≥ R，A 重开加注权且最小加注至 W + R = 300。',
          },
        },
        correctFeedback: {
          en: 'Exactly right! Cumulative short all-ins total +100 for A (>= R), reopening A with R preserved at 100 (min raise-to 300).',
          'zh-CN': '非常准确！多次短全下对 A 累计达到 +100（≥ R），重开 A 的加注权且 R 保持 100（最小加注至 300）。',
        },
      },
      {
        kind: 'exact',
        itemId: 'F07-Q5',
        moduleId: 'F07',
        objectiveIds: ['F07-O3'],
        fixtureId: 'FIX-TDA-49-EX1A',
        prompt: {
          en: 'Continuing the same hand (W=200, R=100): A merely calls 200, and action reaches C (who previously called 125). May C raise or shove all-in?',
          'zh-CN': '承接上一手（W=200, R=100）：若 A 只跟注 200，轮到先前跟注 125 的 C。C 可以加注或全下吗？',
        },
        hint: {
          en: 'Compute W - L_C = 200 - 125 = 75 and compare with R = 100.',
          'zh-CN': '计算 W - L_C = 200 - 125 = 75，并与 R = 100 比较。',
        },
        inputType: 'choice',
        options: [
          { id: 'no_closed', label: { en: 'No — 200 - 125 = 75 < 100; C can only fold or call 75 (even all-in is illegal)', 'zh-CN': '不行——200 - 125 = 75 < 100；C 只能弃牌或跟注 75（连全下都不合法）' } },
          { id: 'yes_allin', label: { en: 'C cannot min-raise, but C is always allowed to go all-in', 'zh-CN': 'C 不能最小加注，但随时都可以全下' } },
          { id: 'yes_reopened', label: { en: 'Yes — because A was reopened, everyone at the table is reopened', 'zh-CN': '可以——既然 A 重开了，全桌都重开' } },
        ],
        expectedOptionId: 'no_closed',
        criticalTags: ['REOPENING_RULE'],
        feedbackByError: {
          yes_allin: {
            en: 'Going all-in NEVER bypasses closed raise rights! When W - L_i < R, only fold or call is legal.',
            'zh-CN': '全下永远不能绕过关闭的加注权！当 W - L_i < R 时只能弃牌或跟注。',
          },
          yes_reopened: {
            en: 'Reopening is strictly per-player based on each seat’s own L_i. A called from 100→200 (+100), whereas C only faces 125→200 (+75 < 100).',
            'zh-CN': '重开是严格按玩家各自 L_i 独立判定的。A 面对 +100，而 C 只面对 +75 < 100。',
          },
          default: {
            en: 'Because 200 - 125 = 75 < R (100), C’s raise rights remain closed: fold or call 75 only.',
            'zh-CN': '因为 200 - 125 = 75 < R（100），C 的加注权保持关闭，仅能弃牌或跟注 75。',
          },
        },
        correctFeedback: {
          en: 'Correct! Reopening is per-player: C faces +75 (< 100), so C may only fold or call 75.',
          'zh-CN': '正确！重开按玩家单独判定：C 仅面对 +75（< 100），因此只能弃牌或跟注 75。',
        },
      },
      {
        kind: 'exact',
        itemId: 'F07-Q6',
        moduleId: 'F07',
        objectiveIds: ['F07-O1'],
        fixtureId: 'FIX-RUNOUT-PENDING',
        prompt: {
          en: 'Heads-up on the Flop: A (50 stack) shoves all-in for 50. B has 100 behind. What happens next?',
          'zh-CN': '单挑翻牌圈：A（后手 50）全下 50，B 还有 100 后手。接下来会发生什么？',
        },
        hint: {
          en: 'Can the dealer run out the Turn and River before B decides whether to call or fold?',
          'zh-CN': '在 B 决定跟注还是弃牌之前，荷官可以提前发转牌和河牌吗？',
        },
        inputType: 'choice',
        options: [
          { id: 'b_acts', label: { en: 'Action pauses for B to fold or call 50 (no raise since A has 0 behind); board runs out only if B calls', 'zh-CN': '等待 B 弃牌或跟注 50（A 已无后手不可加注）；仅当 B 跟注后才跑完公共牌' } },
          { id: 'instant_runout', label: { en: 'Both hands flip immediately and Turn/River deal automatically', 'zh-CN': '双方立即亮牌并自动发完转牌和河牌' } },
          { id: 'b_raise', label: { en: 'B may raise to 100 to isolate A', 'zh-CN': 'B 可以加注到 100' } },
        ],
        expectedOptionId: 'b_acts',
        criticalTags: ['ALLIN_RUNOUT'],
        feedbackByError: {
          instant_runout: {
            en: 'Never run out the board while a player still faces a pending call! B still has the right to fold.',
            'zh-CN': '当还有玩家尚未决定跟注或弃牌时，绝不能提前跑完公共牌！',
          },
          b_raise: {
            en: 'No opponent has chips left behind to contest a raise, so B cannot make a phantom raise—only fold or call 50.',
            'zh-CN': '没有任何对手还有剩余筹码可以对抗加注，因此 B 不能做无效加注，只能弃牌或跟注 50。',
          },
          default: {
            en: 'B must first choose fold or call 50. Only if B calls do hands table and run out.',
            'zh-CN': 'B 必须先选择弃牌或跟注 50，只有跟注后才亮牌跑完公共牌。',
          },
        },
        correctFeedback: {
          en: 'Correct! No premature runout (R02): B acts first (fold/call 50), and hands table only after B calls.',
          'zh-CN': '正确！绝不提前跑牌（R02）：B 先行动（弃牌或跟注 50），跟注后才亮牌发完公共牌。',
        },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'F07-R1',
        moduleId: 'F07',
        objectiveIds: ['F07-O1', 'F07-O2', 'F07-O3'],
        fixtureId: 'FIX-TDA-49-OPEN-SHORT',
        isRemediationPool: true,
        prompt: {
          en: 'Remediation: 50/100 Postflop. A checks (L_A=0), B shoves short all-in for 50, C folds. May A raise?',
          'zh-CN': '巩固题：50/100 翻后，A 过牌（L_A=0），B 短码全下 50，C 弃牌。A 可以加注吗？',
        },
        hint: {
          en: 'Check W - L_A = 50 - 0 = 50 against R = 100, and check if any opponent has chips left behind.',
          'zh-CN': '检查 W - L_A = 50 - 0 = 50 与 R = 100，并确认是否还有对手有剩余筹码。',
        },
        inputType: 'choice',
        options: [
          { id: 'no', label: { en: 'No — 50 < R (100) and B has 0 behind; A can only fold or call 50', 'zh-CN': '不行——50 < R（100）且 B 已无后手；A 只能弃牌或跟注 50' } },
          { id: 'yes', label: { en: 'Yes — A may raise to 150', 'zh-CN': '可以——A 可以加注至 150' } },
        ],
        expectedOptionId: 'no',
        criticalTags: ['UNCALLED_REFUND', 'SIDE_POT_MATH', 'ODD_CHIP', 'REOPENING_RULE', 'ALLIN_RUNOUT'],
        feedbackByError: {
          default: {
            en: 'Both rules block a raise here: W - L_A = 50 < R (100), and B has no chips left behind.',
            'zh-CN': '两条规则都禁止加注：W - L_A = 50 < R（100），且 B 已无后手筹码。',
          },
        },
        correctFeedback: {
          en: 'Great recovery! A may only fold or call 50.',
          'zh-CN': '巩固成功！A 只能弃牌或跟注 50。',
        },
      },
    ],
  },

  // =========================================================================
  // M01 — Starting Hand Notation & Combos
  // =========================================================================
  {
    moduleId: 'M01',
    version: '2.0.0-m2',
    objectives: [
      {
        id: 'M01-O1',
        label: {
          en: 'Decode starting-hand notation (AA, AKs, AKo) and 169 classes / 1,326 combos',
          'zh-CN': '掌握起手牌记法（AA、AKs、AKo）以及 169 牌类 / 1,326 组合结构',
        },
      },
      {
        id: 'M01-O2',
        label: {
          en: 'Apply 6 / 4 / 12 base combo weights and card removal (blockers)',
          'zh-CN': '运用 6 / 4 / 12 基础组合权重与阻断牌（卡张移除）计算',
        },
      },
      {
        id: 'M01-O3',
        label: {
          en: 'Recognize hand domination (e.g., AK vs AQ) and why offsuit cells outweigh suited cells 3:1',
          'zh-CN': '识别手牌压制关系（如 AK 压制 AQ）及非同花与同花 3:1 的数量差异',
        },
      },
    ],
    assumptions: [
      {
        en: 'Standard 52-card deck: C(52, 2) = 1,326 equally likely 2-card starting hands before any cards are revealed.',
        'zh-CN': '标准 52 张牌组：发牌前共有 C(52, 2) = 1,326 种等概率两张起手牌组合。',
      },
    ],
    failureModes: [
      {
        en: 'Treating every cell on a 13×13 starting-hand grid as equally probable (ignoring 6 vs. 4 vs. 12 weights).',
        'zh-CN': '把 13×13 起手牌矩阵中的每个格子当成等概率（忽略 6 / 4 / 12 权重差异）。',
      },
      {
        en: 'Forgetting to subtract combinations blocked by your own hole cards or visible board cards.',
        'zh-CN': '计算对手组合数时忘记扣除自己手牌和公共牌已占用的阻断牌。',
      },
    ],
    explanation: [
      {
        en: 'Every two-card starting hand falls into one of 169 classes: 13 pocket pairs (e.g., AA, 6 combos each = 78), 78 suited non-pairs (e.g., AKs, 4 combos each = 312), and 78 offsuit non-pairs (e.g., AKo, 12 combos each = 936). Total = 78 + 312 + 936 = 1,326 combos.',
        'zh-CN': '所有两张起手牌可归为 169 个类别：13 种口袋对（如 AA，各 6 组 = 78）、78 种同花非对（如 AKs，各 4 组 = 312）、78 种非同花非对（如 AKo，各 12 组 = 936），总计 1,326 种组合。',
      },
      {
        en: 'Because an offsuit hand has 12 combos while a suited hand has only 4, AKo is dealt 3× as often as AKs, and twice as often as AA (6 combos). Never assume every grid cell has equal weight!',
        'zh-CN': '由于非同花有 12 种组合而同花只有 4 种，发到 AKo 的频率是 AKs 的 3 倍，也是 AA（6 组）的 2 倍。切勿把 13×13 矩阵的每个格子当成同等权重！',
      },
      {
        en: 'Card removal (blockers) shrinks available combos immediately: holding A♠ removes 3 of the 6 AA combos (leaving only 3: A♥A♦, A♥A♣, A♦A♣), cuts AKs from 4 to 3, and cuts AKo from 12 to 9. Also watch for domination: AK dominates AQ (sharing the Ace with a stronger kicker), leaving AQ roughly a 3:1 underdog preflop.',
        'zh-CN': '阻断牌（Card Removal）会立即减少对手组合数：当你持有 A♠ 时，对手的 AA 从 6 组骤减至 3 组（仅剩 A♥A♦、A♥A♣、A♦A♣），AKs 从 4 减至 3，AKo 从 12 减至 9。同时要理解“压制”（如 AK 压制 AQ）：共享大牌但踢脚落后时，翻前通常处于约 1:3 的劣势。',
      },
    ],
    workedExample: {
      id: 'M01-WE1',
      title: {
        en: 'Counting Blocked AA and AK Combos When Holding A♠ K♠',
        'zh-CN': '手持 A♠ K♠ 时核算对手剩余的 AA 与 AK 组合',
      },
      setup: {
        en: 'Hero holds A♠ K♠ preflop. How many combos of AA, AKs, and AKo can Villain still hold?',
        'zh-CN': '翻前 Hero 持有 A♠ K♠，对手还可能持有多少组 AA、AKs 和 AKo？',
      },
      cards: { hero: ['As', 'Ks'] },
      walkthrough: [
        {
          en: '1. AA needs 2 of the remaining 3 Aces (♥, ♦, ♣): C(3, 2) = 3 combos (cut in half from 6!).',
          'zh-CN': '1. AA 需从剩余 3 张 A（♥、♦、♣）中任选 2 张：C(3, 2) = 3 组（直接减半！）。',
        },
        {
          en: '2. AKs needs a matching suit among ♥, ♦, ♣ (♠ is blocked): 3 combos (down from 4).',
          'zh-CN': '2. AKs 只能在 ♥、♦、♣ 中凑同花（♠ 被占）：剩余 3 组（原 4 组）。',
        },
        {
          en: '3. AKo picks 1 of 3 remaining Aces × 1 of 3 remaining Kings, minus the 3 suited pairs = 9 - 3 = 6 combos (down from 12!).',
          'zh-CN': '3. AKo 从 3 张 A × 3 张 K 中排除 3 组同花 = 9 - 3 = 6 组（从 12 组直接减半！）。',
        },
      ],
      takeaway: {
        en: 'Holding A♠ K♠ cuts Villain’s total AA+KK+AK combos dramatically—from 28 down to 15.',
        'zh-CN': '持有 A♠ K♠ 能把对手的 AA+KK+AK 总组合从 28 组大幅压缩到 15 组。',
      },
    },
    predictionPrompt: {
      id: 'M01-P1',
      prompt: {
        en: 'Without knowing any dead cards, which hand class has the MOST starting combinations?',
        'zh-CN': '在没有任何已知死牌的情况下，以下哪种起手牌类的组合数最多？',
      },
      options: [
        { id: 'ako', label: { en: 'AKo (12 combos)', 'zh-CN': 'AKo（12 种组合）' } },
        { id: 'aa', label: { en: 'AA (6 combos)', 'zh-CN': 'AA（6 种组合）' } },
        { id: 'aks', label: { en: 'AKs (4 combos)', 'zh-CN': 'AKs（4 种组合）' } },
      ],
      correctOptionId: 'ako',
      revealExplanation: {
        en: 'Every offsuit non-pair has 12 combos (4 × 3), every pocket pair has 6 combos, and every suited non-pair has 4 combos.',
        'zh-CN': '所有非同花非对都有 12 组（4×3），口袋对有 6 组，同花非对有 4 组。',
      },
    },
    widgetKind: 'hand_replayer',
    widgetPresetId: 'm2-replay-position-03',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'M01-Q1',
        moduleId: 'M01',
        objectiveIds: ['M01-O1'],
        fixtureId: 'M01-TOTAL-COMBOS',
        prompt: {
          en: 'How many total distinct 2-card starting hand combinations exist in a 52-card Hold’em deck?',
          'zh-CN': '一副 52 张标准扑克牌中，共有多少种不同的两张起手牌组合？',
        },
        hint: {
          en: 'Compute C(52, 2) = (52 × 51) / 2.',
          'zh-CN': '计算 C(52, 2) = (52 × 51) / 2。',
        },
        inputType: 'choice',
        options: [
          { id: '1326', label: { en: '1,326 combos (across 169 classes)', 'zh-CN': '1,326 种组合（归为 169 类）' } },
          { id: '169', label: { en: '169 combos', 'zh-CN': '169 种组合' } },
          { id: '2652', label: { en: '2,652 combos', 'zh-CN': '2,652 种组合' } },
        ],
        expectedOptionId: '1326',
        criticalTags: ['COMBO_COUNT'],
        feedbackByError: {
          '169': {
            en: '169 is the number of suit-abstracted hand classes (the 13×13 grid), not individual 2-card combos.',
            'zh-CN': '169 是忽略花色后的起手牌类别数（13×13 网格），不是具体组合数。',
          },
          '2652': {
            en: '52 × 51 = 2,652 counts card order (AsKs ≠ KsAs); divide by 2 since hole-card order does not matter: 1,326.',
            'zh-CN': '52 × 51 = 2,652 把顺序算重了；底牌不计顺序，需除以 2 得到 1,326。',
          },
          default: {
            en: 'C(52, 2) = (52 × 51) / 2 = 1,326.',
            'zh-CN': 'C(52, 2) = (52 × 51) / 2 = 1,326。',
          },
        },
        correctFeedback: {
          en: 'Correct! 78 pair combos + 312 suited combos + 936 offsuit combos = 1,326 total.',
          'zh-CN': '正确！78 组口袋对 + 312 组同花 + 936 组非同花 = 1,326 组。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M01-Q2',
        moduleId: 'M01',
        objectiveIds: ['M01-O2'],
        fixtureId: 'M01-BLOCKER-AA',
        prompt: {
          en: 'Hero holds A♠ 7♦ preflop. How many combinations of pocket Aces (AA) can Villain hold?',
          'zh-CN': '翻前 Hero 持有 A♠ 7♦，对手最多还有多少种口袋 A（AA）组合？',
        },
        cards: { hero: ['As', '7d'] },
        hint: {
          en: '3 Aces remain unseen; count pairs of 2 from 3: C(3, 2).',
          'zh-CN': '牌堆中还剩 3 张未知 A，从中选 2 张：C(3, 2)。',
        },
        inputType: 'choice',
        options: [
          { id: '3', label: { en: '3 combos', 'zh-CN': '3 种组合' } },
          { id: '5', label: { en: '5 combos', 'zh-CN': '5 种组合' } },
          { id: '6', label: { en: '6 combos', 'zh-CN': '6 种组合' } },
        ],
        expectedOptionId: '3',
        criticalTags: ['BLOCKER_MATH'],
        feedbackByError: {
          '5': {
            en: 'Removing 1 Ace does not subtract 1 combo—it removes all 3 combos containing A♠ (A♠A♥, A♠A♦, A♠A♣), leaving 3!',
            'zh-CN': '移除 1 张 A 不是减 1 组，而是去掉所有含 A♠ 的 3 组，仅剩 3 组！',
          },
          '6': {
            en: '6 is the unblocked count. Holding A♠ blocks half of Villain’s AA combos, leaving 3.',
            'zh-CN': '6 是无阻断时的组合数。手持 A♠ 直接阻断了一半，仅剩 3 组。',
          },
          default: {
            en: 'With 3 Aces left, C(3, 2) = 3 remaining AA combos.',
            'zh-CN': '剩余 3 张 A 时，C(3, 2) = 3 组 AA。',
          },
        },
        correctFeedback: {
          en: 'Correct! One Ace blocker cuts AA from 6 combos down to 3 (a 50% reduction).',
          'zh-CN': '正确！一张 A 阻断牌就能把 AA 从 6 组减半到 3 组。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M01-Q3',
        moduleId: 'M01',
        objectiveIds: ['M01-O2'],
        fixtureId: 'M01-BLOCKER-AKO',
        prompt: {
          en: 'Hero holds A♠ K♠. How many offsuit AKo combinations remain in the deck?',
          'zh-CN': 'Hero 持有 A♠ K♠ 时，牌堆中还剩多少种非同花 AKo 组合？',
        },
        cards: { hero: ['As', 'Ks'] },
        hint: {
          en: '3 Aces × 3 Kings = 9 total AK combos left; 3 of those 9 are suited (♥, ♦, ♣).',
          'zh-CN': '剩余 3 张 A × 3 张 K = 9 组 AK，其中 3 组为同花（♥、♦、♣）。',
        },
        inputType: 'choice',
        options: [
          { id: '6', label: { en: '6 combos of AKo', 'zh-CN': '6 组 AKo' } },
          { id: '9', label: { en: '9 combos of AKo', 'zh-CN': '9 组 AKo' } },
          { id: '10', label: { en: '10 combos of AKo', 'zh-CN': '10 组 AKo' } },
        ],
        expectedOptionId: '6',
        criticalTags: ['BLOCKER_MATH'],
        feedbackByError: {
          '9': {
            en: '9 is the total remaining AK combos (3 AKs + 6 AKo). Subtract the 3 suited combos to get 6 AKo.',
            'zh-CN': '9 是剩余 AK 总组合（3 组 AKs + 6 组 AKo），减去 3 组同花得 6 组 AKo。',
          },
          default: {
            en: '3 remaining Aces × 3 remaining Kings = 9 total AK combos; minus 3 suited = 6 offsuit AKo.',
            'zh-CN': '3 张 A × 3 张 K = 9 组 AK，减去 3 组同花 = 6 组 AKo。',
          },
        },
        correctFeedback: {
          en: 'Right! 6 AKo + 3 AKs = 9 total AK combos remaining.',
          'zh-CN': '正确！剩余 6 组 AKo 和 3 组 AKs，共 9 组 AK。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M01-Q4',
        moduleId: 'M01',
        objectiveIds: ['M01-O1', 'M01-O3'],
        fixtureId: 'M01-WEIGHT-RATIO',
        prompt: {
          en: 'Before seeing any cards, how many times more likely is a player to be dealt KQo than KQs?',
          'zh-CN': '发牌前，一名玩家发到 KQo 的概率是发到 KQs 的几倍？',
        },
        hint: {
          en: 'Compare offsuit combos (12) against suited combos (4).',
          'zh-CN': '比较非同花组合数（12）与同花组合数（4）。',
        },
        inputType: 'choice',
        options: [
          { id: '3x', label: { en: '3 times more likely (12 vs. 4)', 'zh-CN': '3 倍（12 组对比 4 组）' } },
          { id: '2x', label: { en: '2 times more likely (8 vs. 4)', 'zh-CN': '2 倍（8 组对比 4 组）' } },
          { id: '1x', label: { en: 'Equally likely (1 cell each on the 13×13 grid)', 'zh-CN': '等概率（在 13×13 网格中各占一格）' } },
        ],
        expectedOptionId: '3x',
        criticalTags: ['GRID_WEIGHT_BIAS'],
        feedbackByError: {
          '1x': {
            en: 'Common misconception! Grid cells are not equal-weight: offsuit cells have 12 combos while suited cells have only 4.',
            'zh-CN': '常见误区！13×13 网格各格权重并不相等：非同花有 12 组，同花只有 4 组。',
          },
          default: {
            en: '12 offsuit combos / 4 suited combos = 3×.',
            'zh-CN': '12 组非同花 / 4 组同花 = 3 倍。',
          },
        },
        correctFeedback: {
          en: 'Correct! Every offsuit non-pair is 3× as frequent as its suited counterpart.',
          'zh-CN': '正确！任何非同花非对的出现频率都是对应同花牌的 3 倍。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M01-Q5',
        moduleId: 'M01',
        objectiveIds: ['M01-O3'],
        fixtureId: 'M01-DOMINATION',
        prompt: {
          en: 'Why is A♠ Q♦ considered "dominated" by A♥ K♣ preflop?',
          'zh-CN': '为什么翻前称 A♠ Q♦ 被 A♥ K♣ “压制”（Dominated）？',
        },
        cards: { hero: ['As', 'Qd'], villain: ['Ah', 'Kc'] },
        hint: {
          en: 'Think about what happens when an Ace flops vs. when a Queen flops.',
          'zh-CN': '思考翻牌发出 A 时与发出 Q 时的胜负格局。',
        },
        inputType: 'choice',
        options: [
          { id: 'shared_high', label: { en: 'Both share the Ace, so pairing the Ace still loses to AK’s King kicker; AQ relies mostly on hitting a Q', 'zh-CN': '双方共享 A，翻出 A 时 AQ 仍输给 AK 的 K 踢脚；AQ 主要只能指望击中 Q' } },
          { id: 'suit_rank', label: { en: 'Hearts and Clubs outrank Spades and Diamonds', 'zh-CN': '红桃和梅花比黑桃和方块大' } },
          { id: 'zero_outs', label: { en: 'AQ has 0% chance to win preflop', 'zh-CN': 'AQ 翻前胜率为 0%' } },
        ],
        expectedOptionId: 'shared_high',
        criticalTags: ['DOMINATION'],
        feedbackByError: {
          suit_rank: {
            en: 'All four suits are strictly equal in NLHE.',
            'zh-CN': '德州扑克中四种花色完全平等。',
          },
          zero_outs: {
            en: 'AQ still wins ~25% of the time (hitting a Q, straight, or flush), but being dominated is a severe equity disadvantage.',
            'zh-CN': 'AQ 仍有约 25% 胜率（中 Q、顺子或同花），但被压制会造成严重胜率劣势。',
          },
          default: {
            en: 'Shared high card + inferior kicker means pairing the Ace fails to help AQ win.',
            'zh-CN': '共享高牌但踢脚落后，导致中 A 也无法反超对手。',
          },
        },
        correctFeedback: {
          en: 'Correct! Domination occurs when two hands share a rank and one holds a strictly stronger kicker.',
          'zh-CN': '正确！当两手牌共享高张且一方踢脚更强时，弱踢脚一方即处于被压制状态。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M01-Q6',
        moduleId: 'M01',
        objectiveIds: ['M01-O1', 'M01-O2'],
        fixtureId: 'M01-RANGE-SUM',
        prompt: {
          en: 'With no dead cards, how many total combos are in the range "QQ+, AKs" (AA, KK, QQ, AKs)?',
          'zh-CN': '在无死牌前提下，范围 "QQ+, AKs"（AA、KK、QQ、AKs）共有多少种组合？',
        },
        hint: {
          en: 'Add 3 pocket pairs (3 × 6) + 1 suited hand class (4).',
          'zh-CN': '将 3 个口袋对（3 × 6）加上 1 个同花类（4）。',
        },
        inputType: 'choice',
        options: [
          { id: '22', label: { en: '22 combos (6 + 6 + 6 + 4)', 'zh-CN': '22 种组合（6 + 6 + 6 + 4）' } },
          { id: '24', label: { en: '24 combos', 'zh-CN': '24 种组合' } },
          { id: '34', label: { en: '34 combos', 'zh-CN': '34 种组合' } },
        ],
        expectedOptionId: '22',
        criticalTags: ['COMBO_COUNT'],
        feedbackByError: {
          '34': {
            en: '34 would include AKo (+12). The notation AKs specifies suited combos only (4).',
            'zh-CN': '34 多算了 AKo（+12）。AKs 仅表示同花组合（4 组）。',
          },
          default: {
            en: 'AA(6) + KK(6) + QQ(6) + AKs(4) = 22 combos.',
            'zh-CN': 'AA(6) + KK(6) + QQ(6) + AKs(4) = 22 组。',
          },
        },
        correctFeedback: {
          en: 'Correct! 18 pair combos + 4 suited combos = 22 combos (~1.66% of 1,326).',
          'zh-CN': '正确！18 组对子 + 4 组同花 = 22 组（约占 1,326 的 1.66%）。',
        },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'M01-R1',
        moduleId: 'M01',
        objectiveIds: ['M01-O1', 'M01-O2', 'M01-O3'],
        fixtureId: 'M01-REM-KK',
        isRemediationPool: true,
        prompt: {
          en: 'Remediation: On a flop of K♣ 8♦ 3♠, how many combos of pocket Kings (KK) can Villain hold?',
          'zh-CN': '巩固题：翻牌面为 K♣ 8♦ 3♠，对手还可能持有多少种口袋 K（KK）组合？',
        },
        cards: { board: ['Kc', '8d', '3s'] },
        hint: {
          en: 'One King is on the board, leaving 3 Kings unseen: C(3, 2).',
          'zh-CN': '公共牌已有一张 K，还剩 3 张未知 K：C(3, 2)。',
        },
        inputType: 'choice',
        options: [
          { id: '3', label: { en: '3 combos', 'zh-CN': '3 种组合' } },
          { id: '6', label: { en: '6 combos', 'zh-CN': '6 种组合' } },
        ],
        expectedOptionId: '3',
        criticalTags: ['COMBO_COUNT', 'BLOCKER_MATH', 'GRID_WEIGHT_BIAS', 'DOMINATION'],
        feedbackByError: {
          default: {
            en: 'With K♣ on the board, only 3 Kings remain, giving C(3, 2) = 3 combos of KK.',
            'zh-CN': '公共牌占了 K♣ 后只剩 3 张 K，因此仅剩 C(3, 2) = 3 组 KK。',
          },
        },
        correctFeedback: {
          en: 'Solid! Board cards act as blockers just like your own hole cards.',
          'zh-CN': '掌握扎实！公共牌与底牌一样会产生阻断效应。',
        },
      },
    ],
  },

  // =========================================================================
  // M02 — Outs, Draws & Dirty Outs
  // =========================================================================
  {
    moduleId: 'M02',
    version: '2.0.0-m2',
    objectives: [
      {
        id: 'M02-O1',
        label: {
          en: 'Count exact outs for flush draws, OESDs, gutshots, and combo draws without double-counting',
          'zh-CN': '准确计算同花听牌、两头顺、卡顺与复合听牌补牌且不重复计数',
        },
      },
      {
        id: 'M02-O2',
        label: {
          en: 'Distinguish clean outs from dirty outs (cards that improve Hero yet still lose to Villain)',
          'zh-CN': '区分干净补牌与脏补牌（使 Hero 成牌但同时让对手更强的牌）',
        },
      },
    ],
    assumptions: [
      {
        en: 'An "out" is an unseen card that improves your hand; a "clean out" actually wins the pot against the opponent’s hand/range.',
        'zh-CN': '“补牌”（Out）指能提升牌力的未知牌；“干净补牌”才真正能击败对手的牌或范围。',
      },
    ],
    failureModes: [
      {
        en: 'Double-counting overlapping cards in combo draws (e.g., counting 9 + 8 = 17 instead of 15 for a flush draw + OESD).',
        'zh-CN': '复合听牌时重复计算重叠牌（如把同花+两头顺错算成 9+8=17 而非 15 张）。',
      },
      {
        en: 'Assuming every card that completes your draw wins the hand (ignoring flush-completing or board-pairing dirty outs).',
        'zh-CN': '误以为只要凑成听牌就能赢（忽略同时帮对手凑成同花或葫芦的脏补牌）。',
      },
    ],
    explanation: [
      {
        en: 'Common draw counts (unblocked): Flush draw = 9 outs (13 cards of that suit minus 4 visible); Open-Ended Straight Draw (OESD) = 8 outs (4 on each end); Gutshot (inside straight draw) = 4 outs; Pocket pair to a set = 2 outs.',
        'zh-CN': '常见听牌基础补牌数：同花听牌 = 9 张（13 减已见 4 张）；两头顺（OESD）= 8 张（两端各 4 张）；卡顺 = 4 张；口袋对中暗三 = 2 张。',
      },
      {
        en: 'For combo draws, ALWAYS subtract overlapping cards! A Flush Draw (9) + OESD (8) shares 2 straight-flush cards, so it has 9 + 8 - 2 = 15 outs (not 17).',
        'zh-CN': '计算复合听牌时务必扣除重叠牌！同花听牌（9）+ 两头顺（8）有 2 张既是同花又是顺子的重叠牌，所以总计 9 + 8 - 2 = 15 张（不是 17 张）。',
      },
      {
        en: 'Improving is NOT the same as winning! If you hold 9♦ 8♦ on 7♣ 6♠ 2♠ (an 8-out OESD) against Villain’s A♠ 7♠, the 5♠ and T♠ complete your straight—but they also give Villain the Ace-high flush! Those 2 cards are dirty outs, reducing your clean straight outs from 8 to 6.',
        'zh-CN': '成牌不等于赢牌！假设你持 9♦ 8♦，翻牌 7♣ 6♠ 2♠（8 张两头顺听牌），对手持 A♠ 7♠。5♠ 与 T♠ 虽然帮你凑成顺子，却同时帮对手凑成 A 高同花！这两张就是“脏补牌”，你真正的干净顺子补牌只有 6 张。',
      },
    ],
    workedExample: {
      id: 'M02-WE1',
      title: {
        en: 'Dirty Straight Outs Against a Flush Draw (9♦ 8♦ vs A♠ 7♠ on 7♣ 6♠ 2♠)',
        'zh-CN': '面对同花听牌时的脏补牌拆解（9♦ 8♦ 对 A♠ 7♠，牌面 7♣ 6♠ 2♠）',
      },
      setup: {
        en: 'Hero holds 9♦ 8♦ (OESD) facing Villain’s A♠ 7♠ (Top Pair + Nut Flush Draw) on 7♣ 6♠ 2♠.',
        'zh-CN': 'Hero 持 9♦ 8♦（两头顺听牌），面对对手 A♠ 7♠（顶对 + 坚果同花听牌），翻牌 7♣ 6♠ 2♠。',
      },
      cards: { hero: ['9d', '8d'], villain: ['As', '7s'], board: ['7c', '6s', '2s'] },
      walkthrough: [
        {
          en: '1. Raw OESD cards are any 5 (4 cards) or T (4 cards) = 8 straight-completing cards.',
          'zh-CN': '1. 表面两头顺补牌为任意 5（4 张）和任意 T（4 张），共 8 张。',
        },
        {
          en: '2. Inspect 5♠ and T♠: both give Hero a straight, yet complete Villain’s Ace-high spade flush → 2 DIRTY outs.',
          'zh-CN': '2. 逐张检查 5♠ 与 T♠：它们让 Hero 成顺子，却同时让对手成 A 高黑桃同花 → 2 张脏补牌。',
        },
        {
          en: '3. Only the 6 non-spade 5s and Ts (5♣, 5♦, 5♥, T♣, T♦, T♥) are clean winning straight outs.',
          'zh-CN': '3. 仅非黑桃的 6 张（5♣、5♦、5♥、T♣、T♦、T♥）才是干净的获胜顺子补牌。',
        },
      ],
      takeaway: {
        en: 'Always ask: "If this card hits, what stronger hand could it also complete for my opponent?"',
        'zh-CN': '数补牌时永远先问：“这张牌掉下来时，会不会同时帮对手凑成更大的牌？”',
      },
    },
    predictionPrompt: {
      id: 'M02-P1',
      prompt: {
        en: 'Hero holds J♥ T♥ on 9♥ 8♣ 2♥ (Flush Draw + OESD). How many total cards complete either a flush or a straight?',
        'zh-CN': 'Hero 持 J♥ T♥，翻牌 9♥ 8♣ 2♥（同花听牌 + 两头顺）。共有多少张牌能完成同花或顺子？',
      },
      options: [
        { id: '15', label: { en: '15 outs (9 + 8 - 2 overlapping ♥)', 'zh-CN': '15 张（9 + 8 - 2 张重叠红桃）' } },
        { id: '17', label: { en: '17 outs (9 + 8)', 'zh-CN': '17 张（9 + 8）' } },
        { id: '13', label: { en: '13 outs', 'zh-CN': '13 张' } },
      ],
      correctOptionId: '15',
      revealExplanation: {
        en: '9 hearts + 8 straight cards (Q/7) minus the 2 overlapping cards (Q♥ and 7♥) = 15 outs.',
        'zh-CN': '9 张红桃 + 8 张顺子牌（Q/7）减去重叠的 Q♥ 和 7♥ = 15 张补牌。',
      },
    },
    widgetKind: 'outs_lab',
    widgetPresetId: 'dirty_oesd',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'M02-Q1',
        moduleId: 'M02',
        objectiveIds: ['M02-O1'],
        fixtureId: 'M02-FLUSH-OUTS',
        prompt: {
          en: 'Hero holds A♠ 9♠ on K♠ 5♠ 2♦. How many unseen cards complete Hero’s flush on the turn?',
          'zh-CN': 'Hero 持 A♠ 9♠，翻牌 K♠ 5♠ 2♦。转牌有多少张未知牌能帮 Hero 凑成同花？',
        },
        cards: { hero: ['As', '9s'], board: ['Ks', '5s', '2d'] },
        hint: {
          en: 'There are 13 spades in the deck; subtract the 4 spades already visible.',
          'zh-CN': '牌组共 13 张黑桃，减去已可见的 4 张。',
        },
        inputType: 'choice',
        options: [
          { id: '9', label: { en: '9 outs', 'zh-CN': '9 张补牌' } },
          { id: '10', label: { en: '10 outs', 'zh-CN': '10 张补牌' } },
          { id: '8', label: { en: '8 outs', 'zh-CN': '8 张补牌' } },
        ],
        expectedOptionId: '9',
        criticalTags: ['OUT_COUNTING'],
        feedbackByError: {
          default: {
            en: '13 spades total - 4 visible spades (A♠, 9♠, K♠, 5♠) = 9 flush outs.',
            'zh-CN': '13 张黑桃减去已见的 4 张（A♠、9♠、K♠、5♠）= 9 张同花补牌。',
          },
        },
        correctFeedback: {
          en: 'Correct! A standard 4-to-a-flush draw always has 9 unseen cards of that suit.',
          'zh-CN': '正确！标准四张同花听牌共有 9 张该花色的未知补牌。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M02-Q2',
        moduleId: 'M02',
        objectiveIds: ['M02-O1'],
        fixtureId: 'M02-COMBO-OVERLAP',
        prompt: {
          en: 'Hero holds Q♦ J♦ on T♦ 9♣ 3♦ (Flush Draw + OESD). How many unique outs complete a flush or straight?',
          'zh-CN': 'Hero 持 Q♦ J♦，翻牌 T♦ 9♣ 3♦（同花听牌 + 两头顺）。不重复计数共有多少张同花/顺子补牌？',
        },
        cards: { hero: ['Qd', 'Jd'], board: ['Td', '9c', '3d'] },
        hint: {
          en: 'Count 9 diamonds + 8 straight cards (K/8), then subtract K♦ and 8♦ counted twice.',
          'zh-CN': '9 张方块 + 8 张顺子牌（K/8），再扣除被重复计数的 K♦ 与 8♦。',
        },
        inputType: 'choice',
        options: [
          { id: '15', label: { en: '15 unique outs', 'zh-CN': '15 张不重复补牌' } },
          { id: '17', label: { en: '17 outs', 'zh-CN': '17 张补牌' } },
          { id: '12', label: { en: '12 outs', 'zh-CN': '12 张补牌' } },
        ],
        expectedOptionId: '15',
        criticalTags: ['DOUBLE_COUNT_OUTS'],
        feedbackByError: {
          '17': {
            en: 'You double-counted K♦ and 8♦! Subtract the 2 overlapping cards: 9 + 8 - 2 = 15.',
            'zh-CN': '你把 K♦ 和 8♦ 重复计算了！扣除 2 张重叠牌：9 + 8 - 2 = 15。',
          },
          default: {
            en: '9 diamonds + 8 straight cards - 2 overlapping (K♦, 8♦) = 15 outs.',
            'zh-CN': '9 张方块 + 8 张顺子牌 - 2 张重叠（K♦、8♦）= 15 张补牌。',
          },
        },
        correctFeedback: {
          en: 'Spot on! Always deduplicate overlapping outs in combo draws.',
          'zh-CN': '准确无误！复合听牌务必去重。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M02-Q3',
        moduleId: 'M02',
        objectiveIds: ['M02-O1'],
        fixtureId: 'M02-GUTSHOT',
        prompt: {
          en: 'Hero holds K♣ Q♣ on A♦ T♠ 4♥. How many cards complete Hero’s gutshot straight draw?',
          'zh-CN': 'Hero 持 K♣ Q♣，翻牌 A♦ T♠ 4♥。有多少张牌能完成卡顺听牌？',
        },
        cards: { hero: ['Kc', 'Qc'], board: ['Ad', 'Ts', '4h'] },
        hint: {
          en: 'Only one rank fills the gap between A-K-Q-?-T.',
          'zh-CN': 'A-K-Q-?-T 中间只有一个缺口点数。',
        },
        inputType: 'choice',
        options: [
          { id: '4', label: { en: '4 outs (the four Jacks)', 'zh-CN': '4 张（四张 J）' } },
          { id: '8', label: { en: '8 outs (Jacks or Nines)', 'zh-CN': '8 张（J 或 9）' } },
          { id: '3', label: { en: '3 outs', 'zh-CN': '3 张' } },
        ],
        expectedOptionId: '4',
        criticalTags: ['OUT_COUNTING'],
        feedbackByError: {
          '8': {
            en: 'A Nine only gives K-Q-T-9 (missing a Jack). Only the 4 Jacks complete A-K-Q-J-T.',
            'zh-CN': '9 无法凑成顺子（仍缺 J）。只有四张 J 能凑成 A-K-Q-J-T。',
          },
          default: {
            en: 'A gutshot needs one specific rank (J), giving 4 outs.',
            'zh-CN': '卡顺只缺一个点数（J），共 4 张补牌。',
          },
        },
        correctFeedback: {
          en: 'Correct! A single gutshot has 4 outs.',
          'zh-CN': '正确！单一卡顺有 4 张补牌。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M02-Q4',
        moduleId: 'M02',
        objectiveIds: ['M02-O2'],
        fixtureId: 'M02-DIRTY-FLUSH',
        prompt: {
          en: 'Hero holds 9♦ 8♦ on 7♣ 6♠ 2♠ facing Villain’s A♠ 7♠. Why are 5♠ and T♠ classified as dirty outs?',
          'zh-CN': 'Hero 持 9♦ 8♦，翻牌 7♣ 6♠ 2♠，对手持 A♠ 7♠。为什么 5♠ 和 T♠ 属于脏补牌？',
        },
        cards: { hero: ['9d', '8d'], villain: ['As', '7s'], board: ['7c', '6s', '2s'] },
        hint: {
          en: 'Compare Hero’s completed hand against Villain’s completed hand if 5♠ or T♠ lands.',
          'zh-CN': '如果掉出 5♠ 或 T♠，对比 Hero 和对手各自的成牌。',
        },
        inputType: 'choice',
        options: [
          { id: 'villain_flush', label: { en: 'They complete Hero’s straight, but simultaneously complete Villain’s Ace-high flush', 'zh-CN': '它们帮 Hero 凑成顺子，却同时帮对手凑成 A 高同花' } },
          { id: 'board_tie', label: { en: 'They force a split pot on the board', 'zh-CN': '它们会导致公共牌平分底池' } },
          { id: 'no_improve', label: { en: 'They do not make a straight for Hero', 'zh-CN': '它们不能帮 Hero 凑成顺子' } },
        ],
        expectedOptionId: 'villain_flush',
        criticalTags: ['DIRTY_OUTS'],
        feedbackByError: {
          default: {
            en: '5♠ and T♠ make Hero a straight, yet Villain makes an Ace-high spade flush—so Hero still loses!',
            'zh-CN': '5♠ 和 T♠ 虽然让 Hero 成顺子，但对手会同时做成 A 高黑桃同花，Hero 仍然落败！',
          },
        },
        correctFeedback: {
          en: 'Exactly! Dirty outs improve your hand category while still losing to a stronger opponent upgrade.',
          'zh-CN': '完全正确！脏补牌会提升你的牌型，但同时让对手升级为更大的牌型。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M02-Q5',
        moduleId: 'M02',
        objectiveIds: ['M02-O2'],
        fixtureId: 'M02-DIRTY-BOARDFULLHOUSE',
        prompt: {
          en: 'Hero holds A♥ 5♥ (Nut Flush Draw) on K♥ 8♥ 8♣ facing Villain’s K♦ K♠ (Full House). How many clean outs does Hero have to win?',
          'zh-CN': 'Hero 持 A♥ 5♥（坚果同花听牌），翻牌 K♥ 8♥ 8♣，面对对手 K♦ K♠（葫芦）。Hero 有几张干净补牌可以反超获胜？',
        },
        cards: { hero: ['Ah', '5h'], villain: ['Kd', 'Ks'], board: ['Kh', '8h', '8c'] },
        hint: {
          en: 'Does an Ace-high flush beat a Full House (Kings full of Eights)?',
          'zh-CN': 'A 高同花能打败葫芦（三条 K 带一对 8）吗？',
        },
        inputType: 'choice',
        options: [
          { id: '0', label: { en: '0 clean outs — Hero is drawing dead on the turn (flush loses to Full House)', 'zh-CN': '0 张干净补牌——转牌已听死（同花输给葫芦）' } },
          { id: '9', label: { en: '9 clean outs (any heart wins)', 'zh-CN': '9 张干净补牌（任意红桃即赢）' } },
          { id: '3', label: { en: '3 clean outs (the remaining Aces)', 'zh-CN': '3 张干净补牌（剩余的 A）' } },
        ],
        expectedOptionId: '0',
        criticalTags: ['DIRTY_OUTS'],
        feedbackByError: {
          '9': {
            en: 'Full House beats Flush! Every single heart is a dirty out against K♦ K♠ on K♥ 8♥ 8♣.',
            'zh-CN': '葫芦大于同花！在 K♥ 8♥ 8♣ 面对 K♦ K♠ 时，所有红桃都是无效的脏补牌。',
          },
          default: {
            en: 'Neither a flush nor Ace-high two pair beats Kings full of Eights; Hero has 0 single-card winning outs (needs runner-runner 8-8 or A-A).',
            'zh-CN': '单张同花或两对都无法击败 K 带 8 葫芦，单张转牌干净补牌为 0（仅极少数两张连中组合）。',
          },
        },
        correctFeedback: {
          en: 'Correct! On a paired board, flush draws can be drawing dead against full houses—a crucial dirty-out lesson.',
          'zh-CN': '正确！在公对牌面上，同花听牌面对葫芦可能完全听死，这是脏补牌的经典案例。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M02-Q6',
        moduleId: 'M02',
        objectiveIds: ['M02-O1'],
        fixtureId: 'M02-FD-OVERCARDS',
        prompt: {
          en: 'Hero holds A♥ K♥ on 9♥ 4♥ 2♣ facing Villain’s Q♠ Q♦. Counting 9 hearts + 3 non-heart Aces + 3 non-heart Kings, how many clean 1-card outs win on the turn?',
          'zh-CN': 'Hero 持 A♥ K♥，翻牌 9♥ 4♥ 2♣，面对对手 Q♠ Q♦。计入 9 张红桃 + 3 张非红桃 A + 3 张非红桃 K，转牌有多少张干净补牌？',
        },
        cards: { hero: ['Ah', 'Kh'], villain: ['Qs', 'Qd'], board: ['9h', '4h', '2c'] },
        hint: {
          en: 'Verify that none of those 15 cards give Villain a set (Q♥ is a heart—wait! Does Q♥ beat Hero’s flush?).',
          'zh-CN': '核查这 15 张牌里有没有让对手反超的（Q♥ 会让对手中暗三，但 Hero 中了同花，同花大于三条！）。',
        },
        inputType: 'choice',
        options: [
          { id: '15', label: { en: '15 clean outs (even Q♥ makes Hero’s flush > Villain’s set)', 'zh-CN': '15 张干净补牌（连 Q♥ 也是 Hero 同花大于对手三条）' } },
          { id: '14', label: { en: '14 clean outs (Q♥ gives Villain a set)', 'zh-CN': '14 张（Q♥ 让对手中三条）' } },
          { id: '9', label: { en: '9 outs (only the hearts)', 'zh-CN': '9 张（只有红桃）' } },
        ],
        expectedOptionId: '15',
        criticalTags: ['OUT_COUNTING'],
        feedbackByError: {
          '14': {
            en: 'Good instinct to check Q♥, but on an unpaired flop (9♥ 4♥ 2♣), Q♥ gives Hero an Ace-high Flush which beats Villain’s Three of a Kind!',
            'zh-CN': '检查 Q♥ 的意识很好！但翻牌没有公对，Q♥ 让 Hero 做成 A 高同花，大于对手的三条 Q！',
          },
          default: {
            en: '9 hearts + 3 Aces (♠♦♣) + 3 Kings (♠♦♣) = 15 clean turn outs.',
            'zh-CN': '9 张红桃 + 3 张 A（♠♦♣）+ 3 张 K（♠♦♣）= 15 张干净转牌补牌。',
          },
        },
        correctFeedback: {
          en: 'Correct! All 15 outs win on the turn (though note Villain still has river full-house redraws if Q♥ hits on the turn).',
          'zh-CN': '正确！15 张补牌全部在转牌反超领先（若转牌掉 Q♥，对手河牌仍有葫芦反听）。',
        },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'M02-R1',
        moduleId: 'M02',
        objectiveIds: ['M02-O1', 'M02-O2'],
        fixtureId: 'M02-REM-COMBO',
        isRemediationPool: true,
        prompt: {
          en: 'Remediation: Hero holds 8♣ 7♣ on 6♣ 5♦ 2♣ (Flush Draw + OESD). How many unique outs complete a flush or straight?',
          'zh-CN': '巩固题：Hero 持 8♣ 7♣，翻牌 6♣ 5♦ 2♣（同花听牌 + 两头顺）。去重后共有多少张补牌？',
        },
        cards: { hero: ['8c', '7c'], board: ['6c', '5d', '2c'] },
        hint: {
          en: '9 clubs + 8 straight cards (9/4) minus 9♣ and 4♣ = ?',
          'zh-CN': '9 张梅花 + 8 张顺子牌（9/4）减去 9♣ 和 4♣ = ？',
        },
        inputType: 'choice',
        options: [
          { id: '15', label: { en: '15 outs', 'zh-CN': '15 张补牌' } },
          { id: '17', label: { en: '17 outs', 'zh-CN': '17 张补牌' } },
        ],
        expectedOptionId: '15',
        criticalTags: ['OUT_COUNTING', 'DOUBLE_COUNT_OUTS', 'DIRTY_OUTS'],
        feedbackByError: {
          default: {
            en: '9 + 8 - 2 overlapping (9♣, 4♣) = 15 unique outs.',
            'zh-CN': '9 + 8 - 2 张重叠牌（9♣、4♣）= 15 张不重复补牌。',
          },
        },
        correctFeedback: {
          en: 'Great! 15 unique outs without double-counting.',
          'zh-CN': '很好！15 张去重后的补牌。',
        },
      },
    ],
  },

  // =========================================================================
  // M03 — Conditional Probability & Shortcuts
  // =========================================================================
  {
    moduleId: 'M03',
    version: '2.0.0-m2',
    objectives: [
      {
        id: 'M03-O1',
        label: {
          en: 'Use the exact unseen-card denominator U (47 on flop, 46 on turn, 45 when 1 villain hand is known)',
          'zh-CN': '准确确定未知牌分母 U（翻牌 47、转牌 46、已知 1 家手牌时为 45）',
        },
      },
      {
        id: 'M03-O2',
        label: {
          en: 'Apply Rule of 2 and Adjusted Rule of 4 and know when 2-card odds do NOT automatically apply',
          'zh-CN': '掌握二法则与修正四法则，并明确双张概率的适用前提与误区',
        },
      },
    ],
    assumptions: [
      {
        en: 'Exact formulas p_next = k/U and p_2card = 1 - ((U-k)(U-k-1))/(U(U-1)) compute HIT probability only, not win probability or equity.',
        'zh-CN': '精确公式 p_next = k/U 与 p_2card 仅计算“击中概率”，并不等同于最终获胜胜率。',
      },
    ],
    failureModes: [
      {
        en: 'Using U=47 after Villain’s 2 hole cards are already revealed (known villain cards reduce U to 45).',
        'zh-CN': '对手已亮牌后仍用 U=47 计算（已知对手 2 张牌后未知牌数降为 45）。',
      },
      {
        en: 'Using raw 4k% for big combo draws (e.g., 15×4=60% overstates the exact 54.12% by +5.88 pp) or assuming a flop call is automatically -EV if 1-card odds miss.',
        'zh-CN': '大复合听牌仍用未修正的 4k%（15×4=60% 比精确值 54.12% 高估 +5.88 百分点），或误以为翻牌不能直接用四法则就一定亏 EV。',
      },
    ],
    explanation: [
      {
        en: 'The exact probability of hitting one of k fixed clean outs on the next card is k / U, where U is the count of UNSEEN cards. On the flop with only your 2 cards and 3 board cards known, U = 52 - 5 = 47 (9 outs → 9/47 = 19.15%). On the turn, U = 52 - 6 = 46 (9 outs → 9/46 = 19.57%). If 1 villain’s 2 hole cards are ALSO known (e.g., all-in runout), U = 52 - 7 = 45 (9/45 = 20.00%)!',
        'zh-CN': '下一张牌击中 k 张固定干净补牌的精确概率为 k / U，其中 U 是未知牌总数。翻牌圈仅知自己 2 张 + 3 张公牌时 U = 47（9 张补牌为 19.15%）；转牌圈 U = 46（19.57%）；若对手 2 张牌也已亮出，则 U = 45（9/45 = 20.00%）。',
      },
      {
        en: 'With 2 cards to come (flop to river, assuming you see BOTH cards without folding), exact hit probability is 1 - [(U-k)(U-k-1)] / [U(U-1)] (for 9 outs at U=47: 34.97%). Mental shortcuts: Rule of 2 (2k% for 1 card) and Adjusted Rule of 4 (4k% for k <= 8; 4k - (k - 8)% for k > 8, keeping max error within 1.16 pp up to k=21!).',
        'zh-CN': '翻牌到河牌还有两张牌（前提是必定看到河牌）时，精确击中率为 1 - [(U-k)(U-k-1)] / [U(U-1)]（U=47、9 补牌为 34.97%）。心算口诀：单张用“二法则”（2k%）；两张用“修正四法则”（k ≤ 8 时 4k%，k > 8 时 4k - (k - 8)%，在 k ≤ 21 范围内最大误差仅 1.16 百分点）。',
      },
      {
        en: 'Crucial nuance (R08): 2-card odds apply directly when you are ALL-IN on the flop. When stacks remain behind, you might face a turn bet if you miss—YET a non-all-in flop call can still be +EV thanks to free turn check-throughs or implied odds when you hit.',
        'zh-CN': '关键辨析（R08）：双张概率直接适用于翻牌全下场景。若仍有后手筹码，转牌未中可能再次面对下注——但非全下跟注未必就亏，因为对手转牌可能过牌送免费牌，或你击中后赢得额外隐含筹码。',
      },
    ],
    workedExample: {
      id: 'M03-WE1',
      title: {
        en: '15-Out Combo Draw: Exact vs. Raw 4k vs. Adjusted Rule of 4 (U=47)',
        'zh-CN': '15 张复合听牌：精确值 vs 未修正 4k vs 修正四法则（U=47）',
      },
      setup: {
        en: 'Hero flops a 15-out flush + OESD combo draw (unknown villain hand → U = 47). Compare 2-card hit probability shortcuts.',
        'zh-CN': 'Hero 翻牌击中 15 张同花+两头顺听牌（未知对手手牌 → U = 47），对比三种双张击中率计算。',
      },
      walkthrough: [
        {
          en: '1. Exact 2-card probability: 1 - (32 × 31) / (47 × 46) = 1 - 992 / 2162 = 54.12%.',
          'zh-CN': '1. 精确双张概率：1 - (32 × 31) / (47 × 46) = 54.12%。',
        },
        {
          en: '2. Raw Rule of 4 (4 × 15 = 60%): overshoots by +5.88 percentage points!',
          'zh-CN': '2. 未修正四法则（4 × 15 = 60%）：高估了 +5.88 个百分点！',
        },
        {
          en: '3. Adjusted Rule of 4: 4(15) - (15 - 8) = 60 - 7 = 53% (within -1.12 pp of exact).',
          'zh-CN': '3. 修正四法则：4×15 - (15 - 8) = 53%（仅差 -1.12 百分点）。',
        },
      ],
      takeaway: {
        en: 'With 47 unseen and 9–21 fixed outs, subtract (k − 8) percentage points from 4k%. The estimate can err either way. For 20 outs it gives 68% vs. 67.53% exact.',
        'zh-CN': '47 张未知牌、有 9–21 张固定补牌时，从 4k% 减去 (k − 8) 个百分点。估计值可能偏高或偏低，例如 20 张时为 68%，精确值 67.53%。',
      },
    },
    predictionPrompt: {
      id: 'M03-P1',
      prompt: {
        en: 'Hero holds 9 flush outs on the flop. Villain is ALL-IN and has tabled their 2 hole cards (neither is Hero’s flush suit). What is the exact unseen denominator U?',
        'zh-CN': '翻牌圈 Hero 有 9 张同花补牌，对手已全下并亮出 2 张非该花色的底牌。此时精确的未知牌分母 U 是多少？',
      },
      options: [
        { id: '45', label: { en: 'U = 45 (52 - 2 Hero - 3 Board - 2 Villain)', 'zh-CN': 'U = 45（52 - 己方2 - 公牌3 - 对手2）' } },
        { id: '47', label: { en: 'U = 47 (always 47 on the flop)', 'zh-CN': 'U = 47（翻牌永远是 47）' } },
        { id: '46', label: { en: 'U = 46', 'zh-CN': 'U = 46' } },
      ],
      correctOptionId: '45',
      revealExplanation: {
        en: 'Seven cards are visible (2 Hero + 3 Board + 2 Villain), leaving 52 - 7 = 45 unseen cards (9/45 = 20.00% on the turn).',
        'zh-CN': '已有 7 张牌公开可见，剩余未知牌为 52 - 7 = 45 张（转牌精确命中率 9/45 = 20.00%）。',
      },
    },
    widgetKind: 'outs_lab',
    widgetPresetId: 'flush_draw_flop',
    assessmentItems: [
      {
        kind: 'exact',
        itemId: 'M03-Q1',
        moduleId: 'M03',
        objectiveIds: ['M03-O1'],
        fixtureId: 'M03-U47-NEXT',
        prompt: {
          en: 'On the flop (unknown villain hand, U=47), what is the exact probability of hitting a 9-out flush draw on the turn card alone?',
          'zh-CN': '翻牌圈未知对手手牌（U=47）时，9 张同花补牌仅在转牌击中的精确概率是多少？',
        },
        hint: {
          en: 'Compute 9 / 47.',
          'zh-CN': '计算 9 / 47。',
        },
        inputType: 'choice',
        options: [
          { id: '19.15', label: { en: '19.15% (9 / 47)', 'zh-CN': '19.15%（9 / 47）' } },
          { id: '19.57', label: { en: '19.57% (9 / 46)', 'zh-CN': '19.57%（9 / 46）' } },
          { id: '34.97', label: { en: '34.97%', 'zh-CN': '34.97%' } },
        ],
        expectedOptionId: '19.15',
        criticalTags: ['UNSEEN_DENOMINATOR'],
        feedbackByError: {
          '19.57': {
            en: '9/46 = 19.57% is the turn-to-river probability (U=46). On the flop with unknown villain cards, U = 47.',
            'zh-CN': '9/46 = 19.57% 是转牌到河牌的概率（U=46）。翻牌未知对手牌时 U = 47。',
          },
          '34.97': {
            en: '34.97% is the 2-card (flop-to-river) probability. The question asked for the turn card alone.',
            'zh-CN': '34.97% 是两张牌（翻牌到河牌）的累计概率，本题问的是单张转牌。',
          },
          default: {
            en: 'With 2 Hero cards + 3 flop cards seen, U = 47 and p_next = 9/47 = 19.15%.',
            'zh-CN': '已见己方 2 张 + 翻牌 3 张，U = 47，p_next = 9/47 = 19.15%。',
          },
        },
        correctFeedback: {
          en: 'Correct! 9/47 ≈ 19.15% (Rule of 2 gives 18%, just -1.15 pp off).',
          'zh-CN': '正确！9/47 ≈ 19.15%（二法则估算 18%，仅差 -1.15 百分点）。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M03-Q2',
        moduleId: 'M03',
        objectiveIds: ['M03-O1'],
        fixtureId: 'M03-U46-TURN',
        prompt: {
          en: 'On the turn (unknown villain hand, U=46), what is the exact probability of hitting a 9-out flush draw on the river?',
          'zh-CN': '转牌圈未知对手手牌（U=46）时，9 张同花补牌在河牌击中的精确概率是多少？',
        },
        hint: {
          en: 'Compute 9 / 46.',
          'zh-CN': '计算 9 / 46。',
        },
        inputType: 'choice',
        options: [
          { id: '19.57', label: { en: '19.57% (9 / 46)', 'zh-CN': '19.57%（9 / 46）' } },
          { id: '19.15', label: { en: '19.15% (9 / 47)', 'zh-CN': '19.15%（9 / 47）' } },
          { id: '36.00', label: { en: '36.00%', 'zh-CN': '36.00%' } },
        ],
        expectedOptionId: '19.57',
        criticalTags: ['UNSEEN_DENOMINATOR'],
        feedbackByError: {
          '36.00': {
            en: 'On the turn only 1 card remains (the river), so never use Rule of 4!',
            'zh-CN': '转牌圈只剩 1 张河牌，绝不能用四法则！',
          },
          default: {
            en: 'With 2 Hero cards + 4 board cards seen, U = 46 and 9/46 = 19.57%.',
            'zh-CN': '已见己方 2 张 + 公共牌 4 张，U = 46，9/46 = 19.57%。',
          },
        },
        correctFeedback: {
          en: 'Correct! 9/46 ≈ 19.57%.',
          'zh-CN': '正确！9/46 ≈ 19.57%。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M03-Q3',
        moduleId: 'M03',
        objectiveIds: ['M03-O1'],
        fixtureId: 'M03-U45-KNOWN-VILLAIN',
        prompt: {
          en: 'On the flop, Hero and Villain are all-in and Villain’s 2 hole cards are revealed (neither blocks Hero’s 9 flush outs). What is Hero’s exact turn-only hit rate?',
          'zh-CN': '翻牌圈全下亮牌，对手 2 张底牌均未阻断 Hero 的 9 张同花补牌。转牌单张精确命中率是多少？',
        },
        hint: {
          en: '7 cards are known (2 Hero + 2 Villain + 3 Flop), so U = 45.',
          'zh-CN': '共已知 7 张牌（2+2+3），所以 U = 45。',
        },
        inputType: 'choice',
        options: [
          { id: '20.00', label: { en: '20.00% (9 / 45)', 'zh-CN': '20.00%（9 / 45）' } },
          { id: '19.15', label: { en: '19.15% (9 / 47)', 'zh-CN': '19.15%（9 / 47）' } },
          { id: '18.00', label: { en: '18.00% (9 / 50)', 'zh-CN': '18.00%（9 / 50）' } },
        ],
        expectedOptionId: '20.00',
        criticalTags: ['UNSEEN_DENOMINATOR'],
        feedbackByError: {
          '19.15': {
            en: 'Once Villain’s 2 hole cards are known, they are removed from the unseen deck! U drops from 47 to 45.',
            'zh-CN': '对手 2 张牌已知后必须从未知牌堆中扣除，U 从 47 降为 45。',
          },
          default: {
            en: '52 - 7 = 45 unseen cards, so 9 / 45 = 20.00%.',
            'zh-CN': '52 - 7 = 45 张未知牌，9 / 45 = 20.00%。',
          },
        },
        correctFeedback: {
          en: 'Exact! Knowing Villain’s 2 cards shrinks U to 45, giving 9/45 = 20.00%.',
          'zh-CN': '精确无误！已知对手两张牌后 U=45，命中率为 9/45 = 20.00%。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M03-Q4',
        moduleId: 'M03',
        objectiveIds: ['M03-O2'],
        fixtureId: 'M03-ADJUSTED-R4',
        prompt: {
          en: 'Using the Adjusted Rule of 4 (4k - (k - 8)% for k > 8), what is the 2-card estimate for a 15-out combo draw?',
          'zh-CN': '使用修正四法则（k > 8 时 4k - (k - 8)%），15 张复合听牌的双张命中率估算值是多少？',
        },
        hint: {
          en: 'Compute 4 × 15 - (15 - 8).',
          'zh-CN': '计算 4 × 15 - (15 - 8)。',
        },
        inputType: 'choice',
        options: [
          { id: '53', label: { en: '53% (exact is 54.12%)', 'zh-CN': '53%（精确值 54.12%）' } },
          { id: '60', label: { en: '60% (4 × 15)', 'zh-CN': '60%（4 × 15）' } },
          { id: '45', label: { en: '45%', 'zh-CN': '45%' } },
        ],
        expectedOptionId: '53',
        criticalTags: ['RULE_OF_4_OVERESTIMATE'],
        feedbackByError: {
          '60': {
            en: '60% is the unadjusted 4k% rule, which overstates exact 54.12% by +5.88 pp! Subtract (15 - 8) = 7 to get 53%.',
            'zh-CN': '60% 是未修正四法则，比精确值 54.12% 高估 +5.88 百分点！减去 (15-8)=7 得 53%。',
          },
          default: {
            en: '4(15) - (15 - 8) = 60 - 7 = 53%.',
            'zh-CN': '4×15 - (15 - 8) = 60 - 7 = 53%。',
          },
        },
        correctFeedback: {
          en: 'Correct! Adjusted Rule of 4 gives 53%, staying within ~1.1 pp of exact 54.12%.',
          'zh-CN': '正确！修正四法则估算 53%，与精确值 54.12% 误差仅约 1.1 百分点。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M03-Q5',
        moduleId: 'M03',
        objectiveIds: ['M03-O2'],
        fixtureId: 'M03-R4-NUANCE',
        prompt: {
          en: 'Hero calls a flop bet with a 9-out flush draw while both players still have 80 BB behind (NOT all-in). Which statement is accurate?',
          'zh-CN': '翻牌圈双方仍有 80 BB 后手（未全下），Hero 持 9 张同花听牌面对下注。以下哪项表述最准确？',
        },
        hint: {
          en: 'Does non-all-in mean you automatically get both cards free, or that calling is automatically -EV?',
          'zh-CN': '未全下是否意味着必定免费看两张，或者是否意味着跟注就一定亏 EV？',
        },
        inputType: 'choice',
        options: [
          { id: 'nuanced', label: { en: 'You cannot blindly assume 2-card all-in odds (you may face a turn bet), yet calling can still be +EV via free turns or implied odds', 'zh-CN': '不能盲目直接套用双张全下概率（转牌可能再遇下注），但借助免费看牌或隐含赔率仍可能 +EV' } },
          { id: 'always_r4', label: { en: 'Always use 35% (Rule of 4) on the flop regardless of remaining stacks', 'zh-CN': '无论剩多少后手，翻牌永远直接按 35%（四法则）算' } },
          { id: 'always_fold', label: { en: 'If 1-card odds (19.15%) are below pot odds, a flop draw call is always a mathematical fold', 'zh-CN': '只要单张概率（19.15%）低于底池赔率，翻牌听牌就必定是数学弃牌' } },
        ],
        expectedOptionId: 'nuanced',
        criticalTags: ['RULE_OF_4_MISUSE'],
        feedbackByError: {
          always_r4: {
            en: 'Rule of 4 assumes seeing both turn and river with no additional cost. With 80 BB behind, a large turn bet can force you off your equity.',
            'zh-CN': '四法则假设零额外成本看到河牌。有 80 BB 后手时，转牌大额下注可能逼你弃牌。',
          },
          always_fold: {
            en: 'Too rigid! Even when 1-card hit rate is below immediate pot odds, Villain may check the turn or pay you off on the river when you hit.',
            'zh-CN': '过于死板！即便单张命中率低于即时赔率，转牌可能免费过牌，命中后也可能赢得额外隐含筹码。',
          },
          default: {
            en: '2-card odds require seeing both cards; non-all-in flop calls depend on future betting, free cards, and implied odds.',
            'zh-CN': '双张概率需要看到两张牌；非全下翻牌跟注取决于后续行动、免费牌与隐含赔率。',
          },
        },
        correctFeedback: {
          en: 'Spot on! You avoided both extremes: blind Rule-of-4 overuse AND ignoring future realization/implied odds.',
          'zh-CN': '非常精准！既避免了盲用四法则，也避免了忽略后续胜率实现与隐含赔率。',
        },
      },
      {
        kind: 'exact',
        itemId: 'M03-Q6',
        moduleId: 'M03',
        objectiveIds: ['M03-O1'],
        fixtureId: 'M03-SET-FLOP',
        prompt: {
          en: 'Holding a pocket pair (e.g., 7♠ 7♦), what is the exact probability of flopping a set or better (trips, full house, or quads) on the 3-card flop?',
          'zh-CN': '手持口袋对（如 7♠ 7♦）时，翻牌三张牌中击中暗三或更强牌型（三条、葫芦、四条）的精确概率是多少？',
        },
        cards: { hero: ['7s', '7d'] },
        hint: {
          en: '1 - C(48, 3) / C(50, 3) = 2,304 / 19,600.',
          'zh-CN': '计算 1 - C(48, 3) / C(50, 3) = 2,304 / 19,600。',
        },
        inputType: 'choice',
        options: [
          { id: '11.76', label: { en: '11.76% (~1 in 8.5 flops)', 'zh-CN': '11.76%（约每 8.5 次翻牌中 1 次）' } },
          { id: '19.15', label: { en: '19.15%', 'zh-CN': '19.15%' } },
          { id: '4.00', label: { en: '4.00%', 'zh-CN': '4.00%' } },
        ],
        expectedOptionId: '11.76',
        criticalTags: ['SET_PROBABILITY'],
        feedbackByError: {
          default: {
            en: '1 - (48×47×46)/(50×49×48) = 2,304 / 19,600 ≈ 11.76% (hit probability, not guaranteed win rate).',
            'zh-CN': '1 - (48×47×46)/(50×49×48) = 2,304 / 19,600 ≈ 11.76%（击中概率，非必胜率）。',
          },
        },
        correctFeedback: {
          en: 'Correct! 11.76% exact flop set-or-better hit probability.',
          'zh-CN': '正确！翻牌击中暗三或更强牌型的精确概率为 11.76%。',
        },
      },
    ],
    remediationItems: [
      {
        kind: 'exact',
        itemId: 'M03-R1',
        moduleId: 'M03',
        objectiveIds: ['M03-O1', 'M03-O2'],
        fixtureId: 'M03-REM-R4',
        isRemediationPool: true,
        prompt: {
          en: 'Remediation: Using Adjusted Rule of 4, what is the 2-card hit estimate for a 12-out draw (flush draw + gutshot)?',
          'zh-CN': '巩固题：使用修正四法则，12 张补牌（同花听牌 + 卡顺）的双张命中率估算值是多少？',
        },
        hint: {
          en: '4(12) - (12 - 8) = 48 - 4.',
          'zh-CN': '4×12 - (12 - 8) = 48 - 4。',
        },
        inputType: 'choice',
        options: [
          { id: '44', label: { en: '44% (exact is 44.96%)', 'zh-CN': '44%（精确值 44.96%）' } },
          { id: '48', label: { en: '48% (4 × 12)', 'zh-CN': '48%（4 × 12）' } },
        ],
        expectedOptionId: '44',
        criticalTags: ['UNSEEN_DENOMINATOR', 'RULE_OF_4_OVERESTIMATE', 'RULE_OF_4_MISUSE', 'SET_PROBABILITY'],
        feedbackByError: {
          default: {
            en: 'For k = 12 > 8, Adjusted Rule of 4 is 4(12) - (12 - 8) = 44%.',
            'zh-CN': '当 k = 12 > 8 时，修正四法则为 4×12 - (12 - 8) = 44%。',
          },
        },
        correctFeedback: {
          en: 'Nice! 44% is within 1 pp of the exact 44.96%.',
          'zh-CN': '很好！44% 与精确值 44.96% 相差不到 1 个百分点。',
        },
      },
    ],
  },
];
