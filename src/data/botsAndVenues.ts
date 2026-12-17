import type { ArenaFormat, ArenaSize, BotArchetype, BotDifficulty } from '../poker/tableEngine';

const BASE_URL =
  (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
const brooklynBg = `${BASE_URL}venues/brooklyn_loft.jpg`;
const tokyoBg = `${BASE_URL}venues/tokyo_neon.jpg`;
const montecarloBg = `${BASE_URL}venues/montecarlo_velvet.jpg`;

export type BotId = 'sam' | 'tex' | 'mei' | 'rico' | 'nora' | 'viktor' | 'chloe' | 'ace';

export interface BotCharacter {
  id: BotId;
  nameEn: string;
  nameZh: string;
  nicknameEn: string;
  nicknameZh: string;
  cityEn: string;
  cityZh: string;
  styleTagEn: string;
  styleTagZh: string;
  styleHintEn: string;
  styleHintZh: string;
  bioEn: string;
  bioZh: string;
  quoteEn: string;
  quoteZh: string;
  archetype: BotArchetype;
  accentColor: string;
}

export const BOT_ROSTER: BotCharacter[] = [
  {
    id: 'sam',
    nameEn: 'Sunny Sam',
    nameZh: '阳光山姆',
    nicknameEn: 'Home-Game Host',
    nicknameZh: '局主老好人',
    cityEn: 'Brooklyn',
    cityZh: '布鲁克林',
    styleTagEn: 'Friendly caller',
    styleTagZh: '爱看翻牌',
    styleHintEn: 'Likes seeing flops and rarely pulls wild bluffs. Great opponent for warming up.',
    styleHintZh: '喜欢看翻牌，很少疯狂诈唬，非常适合用来热身和拿价值。',
    bioEn: 'Brings the snacks and plays for the stories. Calls a little too often with pair hands.',
    bioZh: '自带零食的局主，拿到对子就舍不得放手，很容易被你的大牌拿到价值。',
    quoteEn: 'Let us see a flop, friend!',
    quoteZh: '先看张翻牌再说嘛！',
    archetype: 'Calling Station',
    accentColor: '#34D399',
  },
  {
    id: 'tex',
    nameEn: 'Tex Torres',
    nameZh: '老德克',
    nicknameEn: 'Low & Slow',
    nicknameZh: '慢火老手',
    cityEn: 'Austin',
    cityZh: '奥斯汀',
    styleTagEn: 'Patient trapper',
    styleTagZh: '耐心埋伏',
    styleHintEn: 'Waits for solid hands and bets big when he connects. Respect his late raises.',
    styleHintZh: '没好牌不轻易出手，一旦在后面街加注通常牌力很硬。',
    bioEn: 'Barbecue pitmaster who treats big hands like brisket: never rushes the heat.',
    bioZh: '烤肉大师，打大牌和慢烤一样绝不心急，经常悄悄设下陷阱。',
    quoteEn: 'Can not rush the good stuff.',
    quoteZh: '好牌得慢慢炖，急不得。',
    archetype: 'Tight-Aggressive',
    accentColor: '#F59E0B',
  },
  {
    id: 'mei',
    nameEn: 'Mei Lin',
    nameZh: '林梅',
    nicknameEn: 'Cool Head',
    nicknameZh: '冷静派',
    cityEn: 'Taipei',
    cityZh: '台北',
    styleTagEn: 'Balanced & sharp',
    styleTagZh: '均衡老练',
    styleHintEn: 'Mixes strong bets with well-timed pressure. Hard to read, fair to battle.',
    styleHintZh: '价值下注与施压搭配得当，风格稳健，是练手的最佳对手。',
    bioEn: 'Architect by day, calm card player by night. Never tilts after a bad beat.',
    bioZh: '白天画建筑图纸，晚上打德州从不上头，就算被逆转也能保持微笑。',
    quoteEn: 'Every chip tells a story.',
    quoteZh: '每一枚筹码都在讲故事。',
    archetype: 'Balanced Reg',
    accentColor: '#10B981',
  },
  {
    id: 'rico',
    nameEn: 'Rico Blaze',
    nameZh: '里科',
    nicknameEn: 'Firestarter',
    nicknameZh: '节奏大师',
    cityEn: 'Miami',
    cityZh: '迈阿密',
    styleTagEn: 'Bold bluffer',
    styleTagZh: '爱施压诈唬',
    styleHintEn: 'Loves raising pots and bluffing scary cards. Hold on when you catch a strong pair.',
    styleHintZh: '最爱抢底池和借惊悚牌诈唬。手里有好牌时别轻易被他吓跑。',
    bioEn: 'Plays fast, raises loud, and keeps every table awake past midnight.',
    bioZh: '打法奔放、最爱制造戏剧性，只要有他在，牌桌永远不会冷场。',
    quoteEn: 'Too hot for you?',
    quoteZh: '这把火力够不够旺？',
    archetype: 'Maniac',
    accentColor: '#F43F5E',
  },
  {
    id: 'nora',
    nameEn: 'Nora Vance',
    nameZh: '诺拉',
    nicknameEn: 'The Vault',
    nicknameZh: '铁壁女士',
    cityEn: 'Chicago',
    cityZh: '芝加哥',
    styleTagEn: 'Cautious & tight',
    styleTagZh: '极度谨慎',
    styleHintEn: 'Folds most hands and only enters with premium cards. Steal her blinds, beware her raises.',
    styleHintZh: '大部分牌都会弃掉，只玩顶级起手牌。平时敢抢她盲注，但她反击时要当心。',
    bioEn: 'Patience is her superpower. When Nora pushes chips in, she usually has the goods.',
    bioZh: '耐心是她的秘密武器。只要诺拉往底池里推筹码，手里多半是真家伙。',
    quoteEn: 'I can wait all night.',
    quoteZh: '我可以等上一整晚。',
    archetype: 'Tight Nit',
    accentColor: '#A855F7',
  },
  {
    id: 'viktor',
    nameEn: 'Viktor K.',
    nameZh: '维克多',
    nicknameEn: 'Ice Pressure',
    nicknameZh: '冷面压制',
    cityEn: 'Prague',
    cityZh: '布拉格',
    styleTagEn: 'Relentless pressure',
    styleTagZh: '持续施压',
    styleHintEn: 'Attacks weak checks across every round. Do not fold good hands to a single bet.',
    styleHintZh: '只要你示弱过牌，他就会连续开火。拿强牌时可以抓他的偷鸡。',
    bioEn: 'Former chess club captain who treats every pot like an endgame.',
    bioZh: '前国际象棋俱乐部队长，把每一手德州都当成残局来步步紧逼。',
    quoteEn: 'Your move.',
    quoteZh: '轮到你落子了。',
    archetype: 'Loose-Aggressive',
    accentColor: '#38BDF8',
  },
  {
    id: 'chloe',
    nameEn: 'Chloe Park',
    nameZh: '克洛伊',
    nicknameEn: 'Night Owl',
    nicknameZh: '夜猫子',
    cityEn: 'Seoul',
    cityZh: '首尔',
    styleTagEn: 'Tricky & creative',
    styleTagZh: '灵活多变',
    styleHintEn: 'Switches gears quickly from quiet calls to big river bets.',
    styleHintZh: '节奏切换极快，前面悄悄跟注，河牌常常突然发力。',
    bioEn: 'Music producer who reads table rhythm better than anyone at the felt.',
    bioZh: '音乐制作人，对牌桌节奏极其敏感，总能踩准关键节点出手。',
    quoteEn: 'Watch the river.',
    quoteZh: '小心最后一张河牌。',
    archetype: 'Loose-Aggressive',
    accentColor: '#60A5FA',
  },
  {
    id: 'ace',
    nameEn: 'Ace Sterling',
    nameZh: '王牌斯特林',
    nicknameEn: 'Velvet Boss',
    nicknameZh: '丝绒老板',
    cityEn: 'Monte Carlo',
    cityZh: '蒙特卡洛',
    styleTagEn: 'High-roller pro',
    styleTagZh: '高额桌高手',
    styleHintEn: 'Disciplined, fearless, and tough to bluff. Beat him to claim the high-roller crown.',
    styleHintZh: '纪律严明、敢打敢拼，想骗过他可不容易。击败他就是全场冠军。',
    bioEn: 'Thirty years at private high-stakes tables and still plays every hand sharp.',
    bioZh: '三十年私局高额桌传奇，每一手都滴水不漏。',
    quoteEn: 'Show me your best hand.',
    quoteZh: '亮出你最好的牌吧。',
    archetype: 'Balanced Reg',
    accentColor: '#F2C45A',
  },
];

export const BOT_BY_ID: Record<BotId, BotCharacter> = Object.fromEntries(
  BOT_ROSTER.map((b) => [b.id, b])
) as Record<BotId, BotCharacter>;

export type VenueId = 'brooklyn' | 'tokyo' | 'montecarlo';

export interface VenueSpec {
  id: VenueId;
  nameEn: string;
  nameZh: string;
  subtitleEn: string;
  subtitleZh: string;
  blindsLabel: string;
  bigBlindChips: number;
  startingChips: number;
  unlockChips: number;
  feltClass: string;
  railClass: string;
  accentHex: string;
  backdropUrl?: string;
  botIds: BotId[];
}

export const VENUES: VenueSpec[] = [
  {
    id: 'brooklyn',
    nameEn: 'Brooklyn Loft',
    nameZh: '布鲁克林阁楼',
    subtitleEn: 'Warm dusk home game · Relaxed pace',
    subtitleZh: '黄昏私局阁楼 · 轻松上手',
    blindsLabel: '10 / 20',
    bigBlindChips: 20,
    startingChips: 2000,
    unlockChips: 0,
    feltClass: 'felt-brooklyn',
    railClass: 'table-wood-rail',
    accentHex: '#34D399',
    backdropUrl: brooklynBg,
    botIds: ['sam', 'tex', 'mei', 'rico', 'nora'],
  },
  {
    id: 'tokyo',
    nameEn: 'Tokyo Neon Lounge',
    nameZh: '东京霓虹会所',
    subtitleEn: 'Midnight skyline · Sharper regulars',
    subtitleZh: '雨夜高空会所 · 节奏更快',
    blindsLabel: '25 / 50',
    bigBlindChips: 50,
    startingChips: 5000,
    unlockChips: 11000,
    feltClass: 'felt-tokyo',
    railClass: 'table-neon-rail',
    accentHex: '#38BDF8',
    backdropUrl: tokyoBg,
    botIds: ['chloe', 'mei', 'viktor', 'rico', 'tex'],
  },
  {
    id: 'montecarlo',
    nameEn: 'Monte Carlo Velvet',
    nameZh: '蒙特卡洛丝绒厅',
    subtitleEn: 'Grand salon · High-roller bosses',
    subtitleZh: '豪华丝绒沙龙 · 高手云集',
    blindsLabel: '50 / 100',
    bigBlindChips: 100,
    startingChips: 10000,
    unlockChips: 15000,
    feltClass: 'felt-montecarlo',
    railClass: 'table-velvet-rail',
    accentHex: '#F2C45A',
    backdropUrl: montecarloBg,
    botIds: ['ace', 'viktor', 'mei', 'chloe', 'tex'],
  },
];

export const VENUE_BY_ID: Record<VenueId, VenueSpec> = Object.fromEntries(
  VENUES.map((v) => [v.id, v])
) as Record<VenueId, VenueSpec>;

export type MatchKind = 'hu_freezeout' | 'rated_cash_50' | 'rated_cash_100';

export type PlayPresetId =
  | 'welcome_6max'
  | 'heads_up'
  | 'cup_sprint_3'
  | 'cup_champ_6'
  | 'allin_fold'
  | 'hu_freezeout'
  | 'rated_cash_50'
  | 'rated_cash_100';

export interface PlayPresetSpec {
  id: PlayPresetId;
  titleEn: string;
  titleZh: string;
  descEn: string;
  descZh: string;
  tableSize: ArenaSize;
  format: ArenaFormat;
  difficulty: BotDifficulty;
  startingStackBb: 50 | 100;
  botIds: BotId[];
  allInOrFold?: boolean;
  matchKind?: MatchKind;
  ratedHandsTarget?: 50 | 100;
}

export const PLAY_PRESETS: PlayPresetSpec[] = [
  {
    id: 'welcome_6max',
    titleEn: 'Classic 6-Seat Table',
    titleZh: '经典 6 人桌',
    descEn: 'Relaxed full-ring game against 5 lively personalities. Jump in anytime.',
    descZh: '5 位性格鲜明的电脑牌友，随时开打、随时暂停。',
    tableSize: 6,
    format: 'cash',
    difficulty: 'relaxed',
    startingStackBb: 100,
    botIds: ['sam', 'tex', 'mei', 'rico', 'nora'],
  },
  {
    id: 'heads_up',
    titleEn: 'Heads-Up Duel',
    titleZh: '1v1 单挑决斗',
    descEn: 'Fast 1-on-1 battle where you play almost every hand.',
    descZh: '快节奏一对一对决，几乎每手牌都能直接过招。',
    tableSize: 2,
    format: 'cash',
    difficulty: 'balanced',
    startingStackBb: 100,
    botIds: ['tex'],
  },
  {
    id: 'cup_sprint_3',
    titleEn: 'City Sprint Cup',
    titleZh: '3 人极速杯',
    descEn: '5-minute 3-player knockout cup with rising blinds and a trophy finish.',
    descZh: '5 分钟 3 人淘汰杯赛，盲注递增，赢下全部筹码夺冠。',
    tableSize: 3,
    format: 'sng_turbo_3',
    difficulty: 'balanced',
    startingStackBb: 50,
    botIds: ['rico', 'mei'],
  },
  {
    id: 'cup_champ_6',
    titleEn: 'Club Championship Cup',
    titleZh: '6 人锦标杯',
    descEn: 'Outlast 5 regulars to lift the club trophy and earn a big bankroll bonus.',
    descZh: '击败 5 位牌桌常客，捧起俱乐部冠军奖杯并赢取筹码奖励。',
    tableSize: 6,
    format: 'sng_6max',
    difficulty: 'sharp',
    startingStackBb: 50,
    botIds: ['sam', 'tex', 'chloe', 'viktor', 'ace'],
  },
  {
    id: 'allin_fold',
    titleEn: 'All-In or Fold',
    titleZh: '全下或弃牌',
    descEn: 'Pure adrenaline: two choices, instant showdowns, zero waiting.',
    descZh: '极致爽快：只有全下和弃牌两个选择，秒速摊牌！',
    tableSize: 4,
    format: 'cash',
    difficulty: 'relaxed',
    startingStackBb: 50,
    botIds: ['rico', 'sam', 'chloe'],
    allInOrFold: true,
  },
  {
    id: 'hu_freezeout',
    titleEn: 'Expert Freezeout Duel',
    titleZh: '大师 1v1 淘汰赛',
    descEn: '1v1 100 BB showdown with zero rebuys against Expert AI. Take every chip to win.',
    descZh: '100 BB 无补码一对一淘汰赛，直面大师电脑，赢光对手全部筹码才算胜。',
    tableSize: 2,
    format: 'hu_freezeout',
    difficulty: 'expert',
    startingStackBb: 100,
    botIds: ['ace'],
    matchKind: 'hu_freezeout',
  },
  {
    id: 'rated_cash_50',
    titleEn: '50-Hand Rated Cash',
    titleZh: '50 手现金定级赛',
    descEn: 'Fixed 50-hand Expert session tracking Net BB & BB/100 into your match ledger.',
    descZh: '50 手固定局数大师挑战，全程统计净大盲与每百手成绩并载入战绩簿。',
    tableSize: 2,
    format: 'cash',
    difficulty: 'expert',
    startingStackBb: 100,
    botIds: ['ace'],
    matchKind: 'rated_cash_50',
    ratedHandsTarget: 50,
  },
  {
    id: 'rated_cash_100',
    titleEn: '100-Hand Rated Cash',
    titleZh: '100 手现金定级赛',
    descEn: 'Full 100-hand Expert marathon for a sharper BB/100 benchmark score.',
    descZh: '100 手完整定级马拉松，测出你在大师牌桌上的真实每百手大盲成绩。',
    tableSize: 2,
    format: 'cash',
    difficulty: 'expert',
    startingStackBb: 100,
    botIds: ['ace'],
    matchKind: 'rated_cash_100',
    ratedHandsTarget: 100,
  },
];

export const PLAY_PRESET_BY_ID: Record<PlayPresetId, PlayPresetSpec> = Object.fromEntries(
  PLAY_PRESETS.map((p) => [p.id, p])
) as Record<PlayPresetId, PlayPresetSpec>;
