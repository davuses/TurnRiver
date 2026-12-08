import type { Card, DrillModule } from './types';

export type FundamentalsLessonId =
  | 'how_holdem_works'
  | 'five_actions'
  | 'hand_ladder'
  | 'hand_rankings'
  | 'position_power'
  | 'matrix_basics'
  | 'pot_odds_2_4'
  | 'board_texture_cbet'
  | 'player_archetypes';

export interface LocalizedText {
  en: string;
  'zh-CN': string;
}

export interface LessonQuestionOption {
  id: string;
  label: LocalizedText;
}

export interface LessonQuestion {
  id: string;
  prompt: LocalizedText;
  board?: Card[];
  heroCards?: [Card, Card];
  villainCards?: [Card, Card];
  options: LessonQuestionOption[];
  correctOptionId: string;
  hint: LocalizedText;
  explanation: LocalizedText;
}

export interface FundamentalsLesson {
  id: FundamentalsLessonId;
  order: number;
  durationMin: number;
  targetModule: DrillModule;
  title: LocalizedText;
  subtitle: LocalizedText;
  summary: LocalizedText;
  keyTakeaways: LocalizedText[];
  questions: LessonQuestion[];
}

export const FUNDAMENTALS_LESSONS: FundamentalsLesson[] = [
  {
    id: 'how_holdem_works',
    order: 1,
    durationMin: 2,
    targetModule: 'table',
    title: {
      en: 'How a Hand Works (Blinds, 2+5 Cards & Streets)',
      'zh-CN': '零基础入门：盲注、底牌与四条街流程',
    },
    subtitle: {
      en: 'Start here · From your 2 private cards to the 5 shared board cards',
      'zh-CN': '从零开始 · 看懂 2 张底牌 + 5 张公共牌如何推进一整手牌',
    },
    summary: {
      en: 'Every hand of Texas Hold’em starts with two forced bets—the Small Blind (SB) and Big Blind (BB)—so there is always a pot to fight for. Each player gets 2 private hole cards for Preflop betting, then 5 shared community cards are dealt across three postflop streets: Flop (3 cards), Turn (1 card), and River (1 card).',
      'zh-CN': '每一手德州扑克都从两笔强制盲注开始——小盲（SB）与大盲（BB），保证底池里始终有筹码可争夺。每人先发 2 张私有底牌进行翻前下注，随后分三条翻后街发出 5 张公共牌：翻牌（3 张）、转牌（1 张）与河牌（1 张）。',
    },
    keyTakeaways: [
      {
        en: 'You win a pot in two ways: either make the best 5-card hand at showdown, or get everyone else to fold.',
        'zh-CN': '赢得底池只有两种方式：摊牌时亮出最强 5 张牌，或在之前让所有对手弃牌。',
      },
      {
        en: 'You combine your 2 private cards with the 5 shared board cards—you may use 2, 1, or even 0 of your hole cards.',
        'zh-CN': '用你的 2 张底牌和 5 张公共牌凑出最强 5 张牌——可以用 2 张、1 张，甚至 0 张底牌。',
      },
      {
        en: 'The Dealer Button (D) rotates clockwise by one seat after every hand so everyone pays blinds equally. Action moves clockwise: in 3+ player games, preflop starts left of the Big Blind (UTG) and postflop starts with the first active player left of the Button; in Heads-Up, the Button posts the Small Blind and acts first preflop, then last postflop.',
        'zh-CN': '庄家按钮（D）每手牌顺时针移动一格，确保大家轮流公平支付盲注。行动按顺时针推进：3 人及以上牌桌，翻前从大盲左侧（枪口位 UTG）先动，翻后从按钮位左侧第一位未弃牌玩家先动；2 人单挑时，按钮位即小盲，翻前先动、翻后后动。',
      },
    ],
    questions: [
      {
        id: 'hw-q1',
        prompt: {
          en: 'How many shared community cards are dealt face-up on the Flop?',
          'zh-CN': '翻牌圈（Flop）会一次性发出几张明面的公共牌？',
        },
        options: [
          { id: '1', label: { en: '1 card', 'zh-CN': '1 张' } },
          { id: '3', label: { en: '3 cards', 'zh-CN': '3 张' } },
          { id: '5', label: { en: '5 cards', 'zh-CN': '5 张' } },
        ],
        correctOptionId: '3',
        hint: {
          en: '5 community cards are split across Flop, Turn (1), and River (1). Subtract 2 from 5!',
          'zh-CN': '5 张公共牌分成翻牌、转牌（1 张）和河牌（1 张），5 减 2 就知道翻牌发几张。',
        },
        explanation: {
          en: 'The Flop deals 3 community cards at once, followed by 1 card on the Turn and 1 final card on the River (5 total).',
          'zh-CN': '翻牌圈一次发 3 张公共牌，随后转牌发第 4 张、河牌发第 5 张。',
        },
      },
      {
        id: 'hw-q2',
        prompt: {
          en: 'Must you always use both of your private hole cards to make your final 5-card hand?',
          'zh-CN': '组成最终的 5 张成牌时，必须同时用到手里的两张底牌吗？',
        },
        options: [
          { id: 'yes', label: { en: 'Yes, always both cards', 'zh-CN': '必须两张全用' } },
          { id: 'no', label: { en: 'No — any best 5 from the 7 cards', 'zh-CN': '不必——7 张牌里任选最强 5 张' } },
          { id: 'only_river', label: { en: 'Only on the River', 'zh-CN': '仅河牌圈可以只用一张' } },
        ],
        correctOptionId: 'no',
        hint: {
          en: 'Think about a board that already shows a Royal Flush—you can use 2, 1, or even 0 hole cards.',
          'zh-CN': '想想如果 5 张公共牌本身就凑成了顺子或同花，你可以用 2 张、1 张甚至 0 张底牌。',
        },
        explanation: {
          en: 'In Texas Hold’em, your best 5-card hand can use 2, 1, or 0 of your hole cards (using 0 hole cards is known as “playing the board”).',
          'zh-CN': '德州扑克只看 7 张牌里的最强 5 张，可以使用 2 张、1 张或 0 张底牌。',
        },
      },
    ],
  },
  {
    id: 'five_actions',
    order: 2,
    durationMin: 2,
    targetModule: 'table',
    title: {
      en: 'Your 5 Actions (Check, Bet, Call, Raise & Fold)',
      'zh-CN': '认识五个核心按钮：过牌、下注、跟注、加注与弃牌',
    },
    subtitle: {
      en: 'What each button means, when Check is legal, and how Call math works',
      'zh-CN': '什么时候能免费过牌、面对加注要补多少筹码',
    },
    summary: {
      en: 'When it is your turn, your legal options depend on whether you currently face an unmatched bet. If no unmatched bet is facing you, you can Check (pass for free) or Bet—or, in the Big Blind preflop after limpers, Check or Raise. If you face a bet or raise, you can Fold, Call (match the bet, or go All-In if short), or Raise.',
      'zh-CN': '轮到你行动时，可选按钮取决于你是否面对尚未跟平的下注。如果当前无需补齐差额，你可以过牌（免费看下一张）或主动下注（翻前大盲位在无人加注时可过牌或加注）；如果面对下注或加注，你可以弃牌、跟注（补齐差额，筹码不足时可全下）或加注。',
    },
    keyTakeaways: [
      {
        en: 'Check is free, but only legal when no bet is facing you (including in the Big Blind preflop if nobody raised).',
        'zh-CN': '过牌不花筹码，但只有在无人下注时才合法（包括翻前没人加注时的大盲位）。',
      },
      {
        en: 'Calling only pays the difference: if you already put in $2 (Big Blind) and someone raises to $6, calling costs $4 more.',
        'zh-CN': '跟注只需补差额：例如你大盲已投 $2，对手加注到 $6，你只需再补 $4 即可跟注。',
      },
      {
        en: 'Folding forfeits the chips already in the pot, but saves every chip still in your stack—good players fold most hands! A betting round ends once every remaining player has had a chance to act and either matched the highest bet or gone all-in (any full raise must increase the bet by at least the last full bet or raise increment, unless going all-in).',
        'zh-CN': '弃牌会放弃已投入底池的筹码，但能保住剩余筹码——优秀玩家大部分手牌都会果断弃牌！当所有未弃牌玩家都已获得行动机会，且要么跟平最高下注额、要么已全下时本轮结束（完整加注的增量至少需等于上一次完整下注或加注增量，筹码不足全下除外）。',
      },
      {
        en: 'All-In & Side Pots: You can never be forced to fold just because you have fewer chips—going All-In locks your chance to win the main pot (matching your stack from each caller), while extra chips between deeper players go into a separate side pot.',
        'zh-CN': '全下与边池：筹码少于对手时绝不会被逼弃牌——全下（All-In）可争夺与你等额的主池，其余深筹码玩家多出的部分会自动进入独立的边池。',
      },
      {
        en: 'Why "bb" instead of "$"? Poker trainers measure stacks and bets in Big Blinds (bb) so strategy works at any stake—if the Big Blind is $2, then 2.5bb = $5 and 100bb = $200.',
        'zh-CN': '为什么常用 “bb” 而不是 “$”？训练工具统一以大盲（bb）计量筹码和下注，便于跨级别通用——如果大盲是 $2，那么 2.5bb = $5，100bb = $200。',
      },
    ],
    questions: [
      {
        id: 'fa-q1',
        prompt: {
          en: 'You posted the $2 Big Blind. An opponent raises to $6. How much more do you pay to Call?',
          'zh-CN': '你在大盲位已投入 $2，对手加注到 $6，此时你点“跟注”需要再投入多少？',
        },
        options: [
          { id: '4', label: { en: '$4 more (match $6 total)', 'zh-CN': '再补 $4（凑足 $6）' } },
          { id: '6', label: { en: '$6 more ($8 total)', 'zh-CN': '再投 $6（共 $8）' } },
          { id: '2', label: { en: '$2 more', 'zh-CN': '再投 $2' } },
        ],
        correctOptionId: '4',
        hint: {
          en: 'Your $2 Big Blind is already in front of you on this street—you only pay the difference up to $6.',
          'zh-CN': '你本轮已经投了 $2 大盲注，跟注只需要补齐到 $6 的差额即可。',
        },
        explanation: {
          en: 'Your $2 blind already counts toward this street’s bet, so matching $6 only costs $4 more.',
          'zh-CN': '你已投入的 $2 大盲算作本轮已下注额，因此只需再补 $4 就能跟平 $6。',
        },
      },
      {
        id: 'fa-q2',
        prompt: {
          en: 'On the Flop, your opponent bets $10 into a $15 pot. Can you click Check?',
          'zh-CN': '翻牌圈底池 $15，对手率先下注 $10，此时你可以点击“过牌”吗？',
        },
        options: [
          { id: 'yes', label: { en: 'Yes, Check is always available', 'zh-CN': '可以，随时都能过牌' } },
          { id: 'no', label: { en: 'No — you must Fold, Call $10, or Raise', 'zh-CN': '不行——必须弃牌、跟注 $10 或加注' } },
          { id: 'only_pair', label: { en: 'Only if you have a pair', 'zh-CN': '只有拿到对子才能过牌' } },
        ],
        correctOptionId: 'no',
        hint: {
          en: 'Check means passing for $0—ask yourself whether anyone has already put a bet in on this street.',
          'zh-CN': '过牌意味着免费看牌——先看本条街是否已经有人下注。',
        },
        explanation: {
          en: 'Once a bet is on the table, Check is unavailable. To stay in the hand you must at least Call the $10 bet.',
          'zh-CN': '一旦有人下注，过牌按钮就会消失；想继续留在底池至少要跟注 $10。',
        },
      },
    ],
  },
  {
    id: 'hand_ladder',
    order: 3,
    durationMin: 2,
    targetModule: 'table',
    title: {
      en: 'The 10 Poker Hands (High Card → Royal Flush)',
      'zh-CN': '十种成牌大小阶梯（高牌 → 皇家同花顺）',
    },
    subtitle: {
      en: 'Memorize the complete ranking ladder before learning kicker tiebreakers',
      'zh-CN': '先熟记完整的 10 级牌型大小，再进阶学习踢脚与摊牌细节',
    },
    summary: {
      en: 'All Texas Hold’em hands fall into 10 categories ranked from rarest (#1 Royal Flush) to most common (#10 High Card). A common beginner mistake is confusing Straight vs. Flush—remember: a Flush always beats a Straight, and a Full House always beats a Flush.',
      'zh-CN': '德州扑克所有成牌分为 10 个等级，从最稀有的 #1 皇家同花顺到最常见的 #10 高牌。新手最容易记混顺子与同花——牢记：任何同花都大于顺子，任何葫芦都大于同花。',
    },
    keyTakeaways: [
      {
        en: 'Suits (♠ ♥ ♦ ♣) have equal value in Hold’em—a Spade flush does NOT beat an equal-rank Heart flush.',
        'zh-CN': '德州扑克四种花色完全平等——黑桃同花并不会因为花色而赢过同等大小的红桃同花。',
      },
      {
        en: 'Memorize the middle battleground: Three of a Kind < Straight < Flush < Full House.',
        'zh-CN': '牢记实战最常碰撞的中段顺序：三条 < 顺子 < 同花 < 葫芦。',
      },
      {
        en: 'A Straight needs 5 consecutive ranks (A-2-3-4-5 is the lowest); a Flush needs 5 cards of the same suit.',
        'zh-CN': '顺子是 5 张连续点数（A-2-3-4-5 最小）；同花是 5 张相同花色，点数不必连续。',
      },
    ],
    questions: [
      {
        id: 'hl-q1',
        prompt: {
          en: 'Which hand wins at showdown: a 9-high Flush or an Ace-high Straight?',
          'zh-CN': '摊牌时，9 高同花与 A 高顺子谁更大？',
        },
        options: [
          { id: 'flush', label: { en: '9-high Flush wins', 'zh-CN': '9 高同花赢' } },
          { id: 'straight', label: { en: 'Ace-high Straight wins', 'zh-CN': 'A 高顺子赢' } },
          { id: 'split', label: { en: 'Split pot', 'zh-CN': '平分底池' } },
        ],
        correctOptionId: 'flush',
        hint: {
          en: 'Check the 10-tier ladder above: rank #5 beats rank #6 regardless of the high card.',
          'zh-CN': '对照上面的十级牌型图谱：无论最大张点数是多少，第 5 级牌型永远击败第 6 级。',
        },
        explanation: {
          en: 'Even the lowest Flush beats the highest Straight (A-K-Q-J-10) because a Flush is rarer.',
          'zh-CN': '哪怕是最小的同花也一定击败最大的 A-K-Q-J-10 顺子，因为同花更稀有。',
        },
      },
      {
        id: 'hl-q2',
        prompt: {
          en: 'Which hand ranks higher: Three of a Kind or Two Pair?',
          'zh-CN': '三条与两对，哪一种牌型更大？',
        },
        options: [
          { id: 'two_pair', label: { en: 'Two Pair', 'zh-CN': '两对' } },
          { id: 'trips', label: { en: 'Three of a Kind', 'zh-CN': '三条' } },
          { id: 'equal', label: { en: 'Depends on the suits', 'zh-CN': '取决于花色' } },
        ],
        correctOptionId: 'trips',
        hint: {
          en: 'Suits never break ties, and hitting three of the same rank is rarer than making two separate pairs.',
          'zh-CN': '花色从不决定大小；凑齐三张同点数比凑出两对更稀有。',
        },
        explanation: {
          en: 'Three of a Kind (#7) always beats Two Pair (#8), even Three Twos beats Aces and Kings.',
          'zh-CN': '三条永远大于两对，哪怕是三条 2 也能轻松击败 AA-KK 两对。',
        },
      },
    ],
  },
  {
    id: 'hand_rankings',
    order: 4,
    durationMin: 2,
    targetModule: 'table',
    title: {
      en: 'Kicker Traps & Showdown Puzzles',
      'zh-CN': '踢脚陷阱与 10 道经典摊牌谜题',
    },
    subtitle: {
      en: 'Best 5-card hand wins · Why kickers & board pairs change everything',
      'zh-CN': '五张最佳成牌决胜 · 踢脚与公共牌对子如何逆转胜负',
    },
    summary: {
      en: 'In Hold’em, every player builds the single strongest 5-card hand from 7 cards (2 hole + 5 board). A common beginner mistake is overlooking kickers or board pairs when both players make the same pair.',
      'zh-CN': '德州扑克中，双方用 2 张底牌 + 5 张公共牌凑出最强的 5 张成牌。新手常见的失误，是和对手凑出同一个对子却忽略踢脚大小，或没注意公共牌成对把自己的两对反超。',
    },
    keyTakeaways: [
      {
        en: 'Always count exactly 5 cards: a 6th card never plays, so a board pair can counterfeit a smaller pocket pair.',
        'zh-CN': '始终只算最强的 5 张牌：第 6 张牌无效，公共牌出现更高对子可能让小口袋对失效。',
      },
      {
        en: 'Top pair with a weak kicker (like Ace-Six of different suits facing heavy pressure) is a classic domination trap.',
        'zh-CN': '顶对配弱踢脚（例如不同花色的 A-6 面对连续重注）是最经典的被压制陷阱。',
      },
      {
        en: 'Split (Chopped) Pots: When two players share the exact same best 5-card ranks at showdown (for example, both playing the same board straight or pair + same kickers), they split the pot equally—suits never break a tie.',
        'zh-CN': '平分底池（Split Pot）：摊牌时若双方最强 5 张牌的点数完全相同（例如都共用牌面顺子或同对子同踢脚），则均分底池——花色永远不用于打破平局。',
      },
      {
        en: 'Flushes always beat straights, and a full house beats any flush.',
        'zh-CN': '同花一定大于顺子，葫芦一定大于任何同花。',
      },
    ],
    questions: [
      {
        id: 'hr-q1',
        prompt: {
          en: 'Hero holds A♠ K♦ and Villain holds A♥ J♣ on A♣ 9♠ 9♦ 4♣ 2♥. Who wins?',
          'zh-CN': '公共牌 A♣ 9♠ 9♦ 4♣ 2♥，我方 A♠ K♦ 对上对手 A♥ J♣，谁赢？',
        },
        board: [
          { rank: 'A', suit: 'c' },
          { rank: '9', suit: 's' },
          { rank: '9', suit: 'd' },
          { rank: '4', suit: 'c' },
          { rank: '2', suit: 'h' },
        ],
        heroCards: [
          { rank: 'A', suit: 's' },
          { rank: 'K', suit: 'd' },
        ],
        villainCards: [
          { rank: 'A', suit: 'h' },
          { rank: 'J', suit: 'c' },
        ],
        options: [
          { id: 'hero', label: { en: 'Hero wins (King kicker)', 'zh-CN': '我方赢（K 踢脚更大）' } },
          { id: 'split', label: { en: 'Split pot (both have Two Pair)', 'zh-CN': '平分底池（双方都是两对）' } },
          { id: 'villain', label: { en: 'Villain wins (Jack kicker)', 'zh-CN': '对手赢（J 踢脚）' } },
        ],
        correctOptionId: 'hero',
        hint: {
          en: 'Both players share A-A-9-9—compare the 5th card (kicker) each player brings from their hand.',
          'zh-CN': '双方都有 A-A-9-9 两对，只看各自能带上的第 5 张单牌（踢脚）谁更大。',
        },
        explanation: {
          en: 'Both players make Aces and Nines, so the 5th card (kicker) breaks the tie: Hero plays A-A-9-9-K, beating Villain’s A-A-9-9-J.',
          'zh-CN': '双方都组成 AA99 两对，第 5 张牌决定胜负：我方是 A-A-9-9-K，压制对手的 A-A-9-9-J。',
        },
      },
      {
        id: 'hr-q2',
        prompt: {
          en: 'Board runs out Q♠ Q♦ 8♣ 8♥ 3♠. Hero holds 5♣ 5♦ and Villain holds A♥ 4♦. Who wins?',
          'zh-CN': '公共牌 Q♠ Q♦ 8♣ 8♥ 3♠，我方拿 5♣ 5♦，对手拿 A♥ 4♦，谁赢？',
        },
        board: [
          { rank: 'Q', suit: 's' },
          { rank: 'Q', suit: 'd' },
          { rank: '8', suit: 'c' },
          { rank: '8', suit: 'h' },
          { rank: '3', suit: 's' },
        ],
        heroCards: [
          { rank: '5', suit: 'c' },
          { rank: '5', suit: 'd' },
        ],
        villainCards: [
          { rank: 'A', suit: 'h' },
          { rank: '4', suit: 'd' },
        ],
        options: [
          { id: 'hero', label: { en: 'Hero wins (Three Pair)', 'zh-CN': '我方赢（三对）' } },
          { id: 'villain', label: { en: 'Villain wins (Q-Q-8-8-A)', 'zh-CN': '对手赢（Q-Q-8-8-A）' } },
          { id: 'split', label: { en: 'Split pot', 'zh-CN': '平分底池' } },
        ],
        correctOptionId: 'villain',
        hint: {
          en: 'Only 5 cards can ever play! After Q-Q-8-8 from the board, there is room for just ONE 5th card.',
          'zh-CN': '最终成牌永远只有 5 张！公共牌已经占了 Q-Q-8-8 四张，只剩 1 个位置比最高单张。',
        },
        explanation: {
          en: 'There is no “Three Pair” in poker! Both players use Q-Q-8-8 from the board, and Villain’s Ace kicker beats Hero’s 5.',
          'zh-CN': '德州扑克没有“三对”！双方都用牌面的 Q-Q-8-8，对手的 A 踢脚轻松击败我方的 5。',
        },
      },
    ],
  },
  {
    id: 'position_power',
    order: 5,
    durationMin: 2,
    targetModule: 'preflop',
    title: {
      en: 'Position Is King (UTG → BTN)',
      'zh-CN': '位置为王（UTG → BTN）',
    },
    subtitle: {
      en: 'Why the Button plays ~3× more hands than Under the Gun',
      'zh-CN': '为什么按钮位（BTN）能打的手牌数量是枪口位（UTG）的近 3 倍',
    },
    summary: {
      en: 'Acting last on the flop, turn, and river lets you see your opponent’s action before risking chips. That information edge means you should play tight from UTG and open dramatically wider from CO and BTN.',
      'zh-CN': '在翻牌、转牌、河牌最后行动，意味着你可以先看对手表态再决定是否投入筹码。这种信息优势决定了枪口位必须打紧，而 CO 与按钮位（BTN）可以大幅放宽开池。',
    },
    keyTakeaways: [
      {
        en: '6-max seat order clockwise: UTG (Under the Gun) → HJ (Hijack) → CO (Cutoff) → BTN (Button) → SB (Small Blind) → BB (Big Blind). Stick to ~13–17% strong hands from UTG at 100bb (exact thresholds vary with stack depth, open size, and rake).',
        'zh-CN': '6 人桌顺时针位置顺序：UTG（枪口位）→ HJ → CO → BTN（按钮位）→ SB（小盲）→ BB（大盲）。100bb 筹码下 UTG 身后还有 5 人未行动，开池范围应控制在约 13%–17% 的强牌（具体阈值会随有效筹码、开池尺度与抽水变化）。',
      },
      {
        en: 'BTN acts last on every postflop street and can profitably open ~42–45% of hands at 100bb when folded to.',
        'zh-CN': 'BTN 翻后每条街都最后行动，100bb 无人开池时可盈利开池约 42%–45% 的起手牌。',
      },
      {
        en: 'Avoid open-limping: raising first-in (RFI) builds pots with strong hands and wins the blinds uncontested.',
        'zh-CN': '尽量避免率先平跟（Open-Limp）：主动加注入池既能拿价值，也有机会直接收下盲注。',
      },
    ],
    questions: [
      {
        id: 'pos-q1',
        prompt: {
          en: 'Everyone folds to you on the Button (BTN) with K♠ 8♠ at 100bb. What is the standard play?',
          'zh-CN': '100bb 筹码，前面全部弃牌，你在按钮位（BTN）拿到 K♠ 8♠，标准打法是？',
        },
        heroCards: [
          { rank: 'K', suit: 's' },
          { rank: '8', suit: 's' },
        ],
        options: [
          { id: 'raise', label: { en: 'Raise to 2.5bb (RFI)', 'zh-CN': '加注开池至 2.5bb' } },
          { id: 'limp', label: { en: 'Limp 1bb to see a cheap flop', 'zh-CN': '平跟 1bb 便宜看翻牌' } },
          { id: 'fold', label: { en: 'Fold (too weak)', 'zh-CN': '直接弃牌（牌力太弱）' } },
        ],
        correctOptionId: 'raise',
        hint: {
          en: 'BTN opens ~42% of hands in our 100bb chart (including all suited Kings) and prefers raising first-in over limping.',
          'zh-CN': '在 100bb 参考表中 BTN 开池约 42% 的起手牌（含所有同花 K），且标准打法是主动加注入池而非平跟。',
        },
        explanation: {
          en: 'With only the blinds left to act and guaranteed postflop position, K♠ 8♠ (suited King-Eight) is a clear, profitable Button open-raise.',
          'zh-CN': '身后只剩大小盲且翻后稳居有位置，同花 K♠ 8♠ 在 BTN 是非常标准的盈利开池加注牌。',
        },
      },
      {
        id: 'pos-q2',
        prompt: {
          en: 'Which seat has the biggest positional disadvantage after the flop?',
          'zh-CN': '翻后哪个位置最不利？',
        },
        options: [
          { id: 'btn', label: { en: 'Button (BTN)', 'zh-CN': '按钮位（BTN）' } },
          { id: 'sb', label: { en: 'Small Blind (SB)', 'zh-CN': '小盲位（SB）' } },
          { id: 'co', label: { en: 'Cutoff (CO)', 'zh-CN': 'CO 位' } },
        ],
        correctOptionId: 'sb',
        hint: {
          en: 'Postflop action always starts immediately to the left of the Button—who is forced to act first every street?',
          'zh-CN': '翻后行动总是从按钮左手第一位开始——谁每条街都必须最先表态？',
        },
        explanation: {
          en: 'The Small Blind acts first on every postflop street against every other seat at the table, so it should play tight and mostly 3-bet (re-raise) or fold vs opens.',
          'zh-CN': '小盲位翻后面对桌上任何位置都必须最先行动，因此面对开池应以紧手 3-Bet（翻前再加注）或弃牌为主。',
        },
      },
    ],
  },
  {
    id: 'matrix_basics',
    order: 6,
    durationMin: 2,
    targetModule: 'preflop',
    title: {
      en: 'Reading a 13×13 Range Matrix',
      'zh-CN': '看懂 13×13 起手牌范围矩阵',
    },
    subtitle: {
      en: 'Pairs on the diagonal · Suited above · Offsuit below (6 / 4 / 12 combos)',
      'zh-CN': '对角线是对子 · 右上方是同花 · 左下方是杂色（6 / 4 / 12 组合）',
    },
    summary: {
      en: 'Every serious poker study tool summarizes all 1,326 starting hands into a 13×13 grid of 169 hand classes. Learning its geometry takes 60 seconds and immediately unlocks preflop range charts and hand reading.',
      'zh-CN': '所有现代扑克训练工具都会把 1,326 种具体起手牌压缩进 13×13 的 169 格矩阵。花 1 分钟看懂它的排布规律，就能立刻上手翻前范围表与多街读牌。',
    },
    keyTakeaways: [
      {
        en: 'Diagonal = Pocket Pairs (6 combos each). Upper-right = Suited hands (4 combos). Lower-left = Offsuit hands (12 combos).',
        'zh-CN': '对角线 = 口袋对（每格 6 组合）；右上方 = 同花牌（每格 4 组合）；左下方 = 杂色牌（每格 12 组合）。',
      },
      {
        en: 'Suited hands realize far more equity than offsuit hands because of flush potential and smoother playability.',
        'zh-CN': '同花牌因为有成同花潜力与更好的翻后可玩性，能比同牌面杂色牌实现高得多的权益。',
      },
      {
        en: 'Hands like KJo or QTo look pretty, but from UTG they are easily dominated by AK, KQ, AQ, and AJ.',
        'zh-CN': '像 KJo、QTo 看似大牌，但在 UTG 开池极易被 AK、KQ、AQ、AJ 压制踢脚。',
      },
    ],
    questions: [
      {
        id: 'mat-q1',
        prompt: {
          en: 'How many exact starting combinations make up A♠ K♠ / A♥ K♥ / A♦ K♦ / A♣ K♣ (AKs) vs AKo?',
          'zh-CN': 'AK 同花（AKs）与 AK 杂色（AKo）分别包含多少种具体牌型组合？',
        },
        options: [
          { id: '4-12', label: { en: '4 suited combos · 12 offsuit combos', 'zh-CN': '4 种同花组合 · 12 种杂色组合' } },
          { id: '6-6', label: { en: '6 suited combos · 6 offsuit combos', 'zh-CN': '6 种同花组合 · 6 种杂色组合' } },
          { id: '4-6', label: { en: '4 suited combos · 6 offsuit combos', 'zh-CN': '4 种同花组合 · 6 种杂色组合' } },
        ],
        correctOptionId: '4-12',
        hint: {
          en: 'There are 4 suits total for suited hands, and 4 × 3 mismatched-suit pairs for offsuit hands.',
          'zh-CN': '同花有 4 种花色；杂色则是 4 种 A 花色 × 3 种不同 K 花色。',
        },
        explanation: {
          en: 'There are 4 suits for AKs (4 combos) and 4 × 3 = 12 mismatched-suit pairs for AKo. Pocket pairs have 6 combos.',
          'zh-CN': '同花共有 4 种花色（4 组合），杂色有 4 × 3 = 12 组合，而口袋对则是 6 组合。',
        },
      },
      {
        id: 'mat-q2',
        prompt: {
          en: 'In a standard 6-max 100bb UTG RFI chart, which hand is a cleaner open?',
          'zh-CN': '在标准 6 人桌 100bb 的 UTG 开池矩阵里，哪一手更适合开池？',
        },
        options: [
          { id: 'kjs', label: { en: 'KJs (upper-right suited)', 'zh-CN': 'KJs（右上方同花）' } },
          { id: 'kto', label: { en: 'KTo (lower-left offsuit)', 'zh-CN': 'KTo（左下方杂色）' } },
          { id: 'q9o', label: { en: 'Q9o (lower-left offsuit)', 'zh-CN': 'Q9o（左下方杂色）' } },
        ],
        correctOptionId: 'kjs',
        hint: {
          en: 'Check the UTG matrix above: suited broadways (upper-right) open cleanly, while weak offsuit hands fold.',
          'zh-CN': '对照上方 UTG 矩阵：右上方的同花大牌适合开池，而左下方的弱杂色牌在前位应弃牌。',
        },
        explanation: {
          en: 'KJs has flush equity and strong broadway connectivity, making it a clear UTG open, while offsuit KTo and Q9o are folds from early position.',
          'zh-CN': 'KJs 兼具同花听牌与顺子连接性，是清晰的 UTG 开池牌；而杂色 KTo、Q9o 在前位应直接弃牌。',
        },
      },
    ],
  },
  {
    id: 'pot_odds_2_4',
    order: 7,
    durationMin: 2,
    targetModule: 'math',
    title: {
      en: 'Pot Odds & The Rule of 2 and 4',
      'zh-CN': '底池赔率与“四二法则（Rule of 2 and 4）”',
    },
    subtitle: {
      en: 'Estimate draw hit odds in 3 seconds and compare against pot odds',
      'zh-CN': '3 秒心算听牌命中率，直接对照底池赔率判断是否划算',
    },
    summary: {
      en: 'Compare your chance of winning (showdown equity) against the call price (pot odds). For clean draws, multiply outs by 4 on the flop to estimate hitting by the river (assuming you see both cards, e.g., all-in or check-down), or by 2 on the turn for one card left.',
      'zh-CN': '每一次跟注本质上是在比较你的摊牌权益与所需支付的底池赔率。面对干净补牌，翻牌圈把补牌数乘 4 可估算看到转牌和河牌两张牌（如全下或一路过牌）时的命中率，转牌圈剩一张牌则乘 2。',
    },
    keyTakeaways: [
      {
        en: 'Required Equity = Call ÷ (Pot Before Call + Call). Half-pot bet needs 25%; full-pot bet needs 33.3%.',
        'zh-CN': '所需权益 = 跟注额 ÷（跟注前底池 + 跟注额）。半池下注需 25%，满池下注需 33.3%。',
      },
      {
        en: 'Flush draw = 9 outs (~36% across two cards on flop, ~19.6% exact / ~18% Rule of 2 on turn). Open-ended straight draw = 8 outs (~32% flop-to-river, ~17.4% exact / ~16% Rule of 2 on turn).',
        'zh-CN': '同花听牌有 9 张补牌（翻牌看两张约 36%，转牌单张精确 19.6%／乘 2 约 18%）；两头顺听牌有 8 张补牌（翻牌看两张约 32%，转牌单张精确 17.4%／乘 2 约 16%）。',
      },
      {
        en: 'A pure 9-out turn flush draw hits 9/46 = 19.6% of the time—just shy of a 33% pot bet (20.0% needed) and far below a full-pot bet (33.3% needed), so calling larger turn bets relies on implied odds or extra outs.',
        'zh-CN': '转牌纯 9 张补牌同花听牌单张命中率为 9/46 = 19.6%——略低于 1/3 池下注所需（20.0%），更远低于满池下注（33.3%），面对较大转牌下注需要隐含赔率或额外补牌支撑。',
      },
    ],
    questions: [
      {
        id: 'po-q1',
        prompt: {
          en: 'The pot is 20bb and Villain bets 10bb (50% pot). What minimum equity do you need to call?',
          'zh-CN': '底池 20bb，对手下注 10bb（半池），你至少需要多少权益才能直接跟注？',
        },
        options: [
          { id: '20', label: { en: '20%', 'zh-CN': '20%' } },
          { id: '25', label: { en: '25%', 'zh-CN': '25%' } },
          { id: '33', label: { en: '33.3%', 'zh-CN': '33.3%' } },
        ],
        correctOptionId: '25',
        hint: {
          en: 'Final pot after your call = 20 + 10 + 10 = 40bb. Divide your 10bb call by 40bb!',
          'zh-CN': '你跟注后的总底池是 20 + 10 + 10 = 40bb，用跟注额 10bb 除以 40bb 即可。',
        },
        explanation: {
          en: 'You call 10bb to win a final pot of 20 + 10 + 10 = 40bb. 10 ÷ 40 = 25%. Memorize: 50% pot = 25% required equity.',
          'zh-CN': '支付 10bb 争夺 20 + 10 + 10 = 40bb 的总底池，10 ÷ 40 = 25%。记住基准：半池下注 = 25% 权益门槛。',
        },
      },
      {
        id: 'po-q2',
        prompt: {
          en: 'On the turn you hold a clean 9-out flush draw (no pair). About how often will you hit on the river?',
          'zh-CN': '转牌圈你持有干净的 9 张补牌同花听牌，河牌击中同花的概率大约是多少？',
        },
        heroCards: [
          { rank: 'A', suit: 's' },
          { rank: 'J', suit: 's' },
        ],
        board: [
          { rank: '9', suit: 's' },
          { rank: '5', suit: 's' },
          { rank: '2', suit: 'd' },
          { rank: 'K', suit: 'c' },
        ],
        options: [
          { id: '18', label: { en: '~18–20% (9 outs × 2)', 'zh-CN': '约 18%–20%（9 补牌 × 2）' } },
          { id: '36', label: { en: '~36% (9 outs × 4)', 'zh-CN': '约 36%（9 补牌 × 4）' } },
          { id: '9', label: { en: '~9%', 'zh-CN': '约 9%' } },
        ],
        correctOptionId: '18',
        hint: {
          en: 'You are on the Turn with only ONE card (the River) left to come—multiply outs by 2, not 4.',
          'zh-CN': '现在已经在转牌圈，只剩最后 1 张河牌未发——补牌数应乘以 2，而不是乘以 4。',
        },
        explanation: {
          en: 'Only 1 card remains on the turn, so use the Rule of 2: 9 × 2 = 18% (exact math is 9 / 46 = 19.6%).',
          'zh-CN': '转牌只剩 1 张河牌，应用乘 2 法则：9 × 2 = 18%（精确值为 9 ÷ 46 = 19.6%）。',
        },
      },
    ],
  },
  {
    id: 'board_texture_cbet',
    order: 8,
    durationMin: 2,
    targetModule: 'postflop',
    title: {
      en: 'Dry vs. Wet Boards & C-Betting',
      'zh-CN': '干燥面、动态面与持续下注（C-Bet）',
    },
    subtitle: {
      en: 'Match your flop bet size and frequency to who owns the board',
      'zh-CN': '根据牌面结构与范围优势，决定小额高频下注还是过牌控池',
    },
    summary: {
      en: 'As the preflop raiser, you shouldn’t blindly bet 75% pot on every flop. High, disconnected (“dry”) boards favor your big-card range for cheap 33% c-bets, while low, connected (“wet”) boards hit the Big Blind hard and call for more checking.',
      'zh-CN': '作为翻前加注者，绝不能每个翻牌都盲目打 3/4 池。高牌且分散的“干燥面”更利好加注者范围，适合 33% 小额高频持续下注；而低连、同花听牌多的“动态面”更利好大盲防守范围，应更多过牌。',
    },
    keyTakeaways: [
      {
        en: 'Dry high boards (K♠ 7♦ 2♣ “rainbow” — three different suits): the preflop raiser holds more AK, KQ, KK—bet small (25–33% pot) at high frequency.',
        'zh-CN': '高张干燥面（如 K♠ 7♦ 2♣ “彩虹面”——三种不同花色）：翻前加注者拥有更多 AK、KQ、KK，适合用 25%–33% 小尺度高频持续下注。',
      },
      {
        en: 'Wet low connected boards (9♥ 8♥ 6♣): BB holds tons of two pair, straights, and combo draws—check often and size up when betting.',
        'zh-CN': '低张动态面（如 9♥ 8♥ 6♣）：大盲拥有大量两对、顺子与组合听牌，加注者应提高过牌频率，下注时用更大尺度。',
      },
      {
        en: 'Small bets force opponents to fold weak air cheaply while letting you keep pressure on with your whole range.',
        'zh-CN': '小尺度下注成本低，既能低价逼弃对手空气牌，又能保持整体范围的施压连贯性。',
      },
    ],
    questions: [
      {
        id: 'bt-q1',
        prompt: {
          en: 'You raised BTN and BB called. Flop is K♠ 7♦ 2♣ rainbow and BB checks. What sizing fits your range best?',
          'zh-CN': '你 BTN 开池，BB 跟注。翻牌 K♠ 7♦ 2♣ 彩虹面，BB 过牌。最符合范围优势的持续下注尺度是？',
        },
        board: [
          { rank: 'K', suit: 's' },
          { rank: '7', suit: 'd' },
          { rank: '2', suit: 'c' },
        ],
        options: [
          { id: 'small', label: { en: 'Small ~33% pot high-frequency c-bet', 'zh-CN': '约 33% 底池的高频小额持续下注' } },
          { id: 'overbet', label: { en: '150% pot overbet with your entire range', 'zh-CN': '全范围 150% 超池下注' } },
          { id: 'never', label: { en: 'Never c-bet without a set', 'zh-CN': '没有暗三条绝不持续下注' } },
        ],
        correctOptionId: 'small',
        hint: {
          en: 'When your range dominates a dry, high-card board, a cheap bet lets you pressure BB’s entire range.',
          'zh-CN': '当你对高张干燥面拥有压倒性范围优势时，小额高频下注成本最低、施压最稳。',
        },
        explanation: {
          en: 'On K72 rainbow, BTN has a massive range and nut advantage. A 33% pot c-bet puts immediate pressure on BB’s wide defending range at minimal risk.',
          'zh-CN': 'K72 彩虹面 BTN 拥有压倒性范围与坚果优势，33% 小额持续下注能以极低成本给大盲宽范围制造巨大压力。',
        },
      },
      {
        id: 'bt-q2',
        prompt: {
          en: 'Why should the preflop raiser check back more often on 9♥ 8♥ 6♣ than on A♠ 7♦ 2♣?',
          'zh-CN': '为什么翻前加注者在 9♥ 8♥ 6♣ 牌面上，应比 A♠ 7♦ 2♣ 更频繁地过牌？',
        },
        board: [
          { rank: '9', suit: 'h' },
          { rank: '8', suit: 'h' },
          { rank: '6', suit: 'c' },
        ],
        options: [
          { id: 'bb_hits', label: { en: 'BB connects heavily with straights, two pairs, and draws', 'zh-CN': '大盲防守范围在此牌面击中了大量顺子、两对与听牌' } },
          { id: 'no_aces', label: { en: 'Because there is no Ace on the board', 'zh-CN': '仅仅因为牌面上没有 A' } },
          { id: 'always_check', label: { en: 'Because you should never bet flush-draw boards', 'zh-CN': '因为有同花听牌的牌面永远不能下注' } },
        ],
        correctOptionId: 'bb_hits',
        hint: {
          en: 'Think about which player holds more medium suited connectors like 98s, 86s, T7s, and 75s preflop.',
          'zh-CN': '想一想谁翻前防守范围里有更多 98s、86s、T7s、75s 这类中低连张。',
        },
        explanation: {
          en: 'BB defends lots of suited connectors and medium gappers (T7s, 98s, 75s, 86s) that smash 986 two-tone, erasing the preflop raiser’s automatic c-bet advantage.',
          'zh-CN': '大盲防守了大量中低连张与同花牌（T7s、98s、75s、86s），在 986 双同花牌面命中率极高，因此加注者不能再无脑全范围持续下注。',
        },
      },
    ],
  },
  {
    id: 'player_archetypes',
    order: 9,
    durationMin: 2,
    targetModule: 'table',
    title: {
      en: 'Spotting Player Types (HUD Basics)',
      'zh-CN': '识别对手类型（HUD 基础）',
    },
    subtitle: {
      en: 'Decode VPIP & PFR in seconds to exploit Stations, Nits, and Maniacs',
      'zh-CN': '通过 VPIP 与 PFR 快速看穿跟注站、紧弱玩家与激进型对手',
    },
    summary: {
      en: 'You don’t need a database of 50 stats to crush real opponents. Just two numbers—VPIP (how often they put money in preflop) and PFR (how often they raise)—tell you almost everything you need to adjust.',
      'zh-CN': '实战中不需要死记几十项数据，只看两个核心指标——VPIP（主动入池率）与 PFR（翻前加注率）——就能立刻摸清对手底细并制定针对策略。',
    },
    keyTakeaways: [
      {
        en: 'Calling Station (high VPIP ~48%, low PFR ~10%): Stop bluffing them—value bet thinner and larger!',
        'zh-CN': '跟注站（高 VPIP 约 48%、低 PFR 约 10%）：减少纯诈唬，拿着中强成牌放心做更薄、更大的价值下注。',
      },
      {
        en: 'Tight Nit (low VPIP ~14%, low PFR ~11%): Steal their blinds relentlessly, and fold medium hands when they suddenly raise big.',
        'zh-CN': '紧弱型 Nit（低 VPIP 约 14%、低 PFR 约 11%）：积极偷他们的盲注；一旦他们突然大幅加注，尊重其极强的牌力。',
      },
      {
        en: 'Maniac / LAG (high VPIP & high PFR): Tighten your bluffs, widen your bluff-catchers, and let them hang themselves. On the Bot Arena HUD, also glance at 3B (3-Bet %, how often they re-raise preflop) and AF (Aggression Factor, bets & raises vs. calls).',
        'zh-CN': '激进型（Maniac）/ 松凶（LAG）（高 VPIP 且高 PFR）：减少无谓诈唬，放宽抓诈唬范围，让对手自己把筹码送进底池。在 AI 对练的 HUD 中，还可留意 3B（翻前再加注率）与 AF（激进因子：下注加注与跟注的比值）。',
      },
    ],
    questions: [
      {
        id: 'arch-q1',
        prompt: {
          en: 'Over 200+ hands, an opponent’s HUD shows VPIP 49% / PFR 10% and high WTSD (classic passive Calling Station). You miss your flush draw on the river. Best adjustment?',
          'zh-CN': '超过 200 手样本中，对手 HUD 显示 VPIP 49% / PFR 10% 且摊牌率（WTSD）偏高（典型被动跟注站）。河牌你听同花落空，最佳调整是？',
        },
        options: [
          { id: 'giveup', label: { en: 'Give up — don’t bluff players who hate folding', 'zh-CN': '果断放弃——不要去诈唬不爱弃牌的对手' } },
          { id: 'triple', label: { en: 'Triple-barrel all-in to force a fold', 'zh-CN': '全下强行逼迫对方弃牌' } },
          { id: 'minbet', label: { en: 'Min-bet 1bb as a bluff', 'zh-CN': '最小下注 1bb 尝试诈唬' } },
        ],
        correctOptionId: 'giveup',
        hint: {
          en: 'A pure river bluff only makes money if your opponent folds often enough—will a Calling Station fold?',
          'zh-CN': '河牌纯诈唬想盈利必须依赖对手弃牌率——跟注站会乖乖弃牌吗？',
        },
        explanation: {
          en: 'Bluffs only profit when opponents fold often enough. Against Calling Stations, save your chips on missed draws and punish them with big value bets when you hit.',
          'zh-CN': '诈唬盈利的前提是对手有足够弃牌率。面对跟注站，听牌落空就省下筹码，成牌时用大额价值下注赢回来。',
        },
      },
      {
        id: 'arch-q2',
        prompt: {
          en: 'Over 200+ hands, a Tight Nit (VPIP 13% / PFR 11% / 3-Bet 2%) 3-bets your CO open from the Button. What does their range look like?',
          'zh-CN': '超过 200 手样本中，一位紧弱型对手（VPIP 13% / PFR 11% / 3-Bet 2%）在按钮位 3-Bet 你的 CO 开池，他的范围大概率是什么？',
        },
        options: [
          { id: 'premium', label: { en: 'Heavily weighted to QQ+, AK — fold marginal hands', 'zh-CN': '高度集中在 QQ+、AK 等超强牌——果断弃掉边缘牌' } },
          { id: 'anytwo', label: { en: 'Random suited trash and weak bluff combos', 'zh-CN': '大量随机同花垃圾牌与松散诈唬' } },
          { id: 'pairs_only', label: { en: 'Only small pocket pairs 22–55', 'zh-CN': '只有 22–55 小口袋对' } },
        ],
        correctOptionId: 'premium',
        hint: {
          en: 'Someone who only enters 13% of pots preflop almost never re-raises without top-tier strength.',
          'zh-CN': '翻前只玩 13% 起手牌的玩家，突然再加注（3-Bet）时通常只拿着最顶端的超强牌。',
        },
        explanation: {
          en: 'Nits rarely light 3-bet. Respect their aggression by folding dominated broadways like KJo/ATo and continuing mostly with strong hands or good implied-odds pairs.',
          'zh-CN': '紧弱型玩家极少轻率 3-Bet。面对其反加应果断弃掉 KJo、ATo 等易被压制的大牌，只用强牌或合适赔率的手牌继续。',
        },
      },
    ],
  },
];
