import { ArrowRight, Award, BarChart3, BookOpen, Coins, Flame, Sparkles, Swords, Trophy, Users } from 'lucide-react';
import {
  BOT_ROSTER,
  PLAY_PRESETS,
  VENUE_BY_ID,
  type PlayPresetId,
  type VenueId,
} from '../data/botsAndVenues';
import { computeMatchLedgerSummary } from '../storage/matchRecords';
import type { ClubProfileState } from '../store/useClubStore';
import { useLocale } from '../i18n/LocaleContext';
import { BotAvatar } from '../components/ui/BotAvatar';
import { PokerCard } from '../components/ui/PokerCard';

const brooklynBg = VENUE_BY_ID.brooklyn.backdropUrl ?? './venues/brooklyn_loft.jpg';

export interface HomeViewProps {
  profile: ClubProfileState;
  onPlaySolo: (opts?: { preset?: PlayPresetId; venue?: VenueId; guided?: boolean }) => void;
  onOpenFriends: () => void;
  onOpenPuzzles: () => void;
  onOpenLearn: () => void;
  onOpenMyGame: () => void;
}

export function HomeView({
  profile,
  onPlaySolo,
  onOpenFriends,
  onOpenPuzzles,
  onOpenLearn,
  onOpenMyGame,
}: HomeViewProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const saved = profile.savedTable;
  const savedVenue = saved ? VENUE_BY_ID[saved.venueId] : null;
  const dailyCount = profile.dailySolvedSlots.length;
  const matchSummary = computeMatchLedgerSummary(profile.matchHistory);

  return (
    <div className="pb-24 lg:pb-16">
      {/* Full-bleed atmospheric lounge hero bleeding to y=0 */}
      <section className="relative -mt-16 min-h-[76vh] flex items-end overflow-hidden bg-[#0B111B]">
        <img
          src={brooklynBg}
          alt={
            isZh
              ? '布鲁克林黄昏扑克阁楼的暖色灯光与城市天际线'
              : 'Warm dusk Brooklyn poker loft overlooking the twilight city skyline'
          }
          width={1408}
          height={768}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover object-center scale-[1.01]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B111B] via-[#0B111B]/72 to-[#0B111B]/38"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B111B]/90 via-[#0B111B]/45 to-transparent"
        />

        <div className="relative z-10 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-24 sm:pt-32 pb-10 sm:pb-14 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <h1 className="font-display text-[clamp(2.4rem,6vw,4.6rem)] font-extrabold tracking-[-0.035em] text-white leading-[1.02]">
                {saved
                  ? isZh
                    ? '下一手牌正等着你。'
                    : 'Your next hand is waiting.'
                  : isZh
                  ? '自由德州，坐下就开局。'
                  : 'Free poker. Your way.'}
              </h1>
              <p className="text-base sm:text-lg text-[#C7D5E8] leading-relaxed max-w-[46ch]">
                {saved
                  ? isZh
                    ? '回到你的牌桌继续对局，邀请朋友开私局，或者挑战今天的趣味残局。'
                    : 'Jump back into your seat, host a private room with friends, or play a quick puzzle.'
                  : isZh
                  ? '单人畅打电脑牌友、一键开私局约好友、5 手牌轻松学会德州。免注册，直接发牌。'
                  : 'Play solo against lively bots, host a private room with friends, or learn in 5 real hands. No signup.'}
              </p>
            </div>

            {/* Decorative live fanned hole cards preview */}
            <div className="hidden md:flex items-center gap-2 pr-2" aria-hidden="true">
              <div className="-rotate-6 translate-y-1">
                <PokerCard card={{ rank: 'A', suit: 's' }} fourColor={profile.fourColorDeck} size="lg" />
              </div>
              <div className="rotate-6 -ml-4 -translate-y-1">
                <PokerCard
                  card={{ rank: 'K', suit: 'h' }}
                  fourColor={profile.fourColorDeck}
                  size="lg"
                  winner
                />
              </div>
            </div>
          </div>

          {/* 3 Tactile Primary Mode Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {/* Card 1: Play Solo */}
            <div className="club-panel club-card-gloss rounded-2xl p-6 flex flex-col justify-between gap-6 border-t-2 border-t-[#F2C45A]">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xl font-bold text-white">
                    {saved
                      ? isZh
                        ? '继续你的牌局'
                        : 'Continue Solo'
                      : isZh
                      ? '单人畅打'
                      : 'Play Solo'}
                  </h2>
                  <Coins className="w-5 h-5 text-[#F2C45A]" aria-hidden="true" />
                </div>
                <p className="text-sm text-[#B7C7DF] leading-relaxed">
                  {saved && savedVenue
                    ? isZh
                      ? `${savedVenue.nameZh} · 第 ${saved.handNumber} 手 · 桌上筹码 ${saved.stackChips.toLocaleString()}`
                      : `${savedVenue.nameEn} · Hand ${saved.handNumber} · ${saved.stackChips.toLocaleString()} chips`
                    : isZh
                    ? '按自己的节奏和 8 位性格牌友对局，随时暂停，免费筹码无压力。'
                    : 'Play at your own pace against 8 lively bot personalities. Zero timers, instant deal.'}
                </p>
              </div>
              <button
                type="button"
                data-testid="home-play-solo"
                onClick={() =>
                  saved
                    ? onPlaySolo({ preset: saved.presetId, venue: saved.venueId })
                    : onPlaySolo({ preset: 'welcome_6max', venue: profile.activeVenueId })
                }
                className="min-h-[48px] w-full px-5 py-3 rounded-xl font-bold text-[15px] bg-[#F2C45A] hover:bg-[#F7D177] text-[#111622] inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer shadow-[0_10px_24px_rgba(242,196,90,0.28)]"
              >
                <span>
                  {saved
                    ? isZh
                      ? '回到牌桌'
                      : 'Resume Table'
                    : isZh
                    ? '立即发牌'
                    : 'Deal Me In'}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Card 2: Play with Friends */}
            <div className="club-panel club-card-gloss rounded-2xl p-6 flex flex-col justify-between gap-6 border-t-2 border-t-[#E63E56]">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xl font-bold text-white">
                    {isZh ? '和朋友开局' : 'Play with Friends'}
                  </h2>
                  <Users className="w-5 h-5 text-[#F46B7E]" aria-hidden="true" />
                </div>
                <p className="text-sm text-[#B7C7DF] leading-relaxed">
                  {isZh
                    ? '10 秒建好 2 到 6 人私密牌桌，把链接发给朋友就能直接入座，还能用电脑补位。'
                    : 'Open a private 2 to 6 player table in seconds and share one link. Optional bots fill empty seats.'}
                </p>
              </div>
              <button
                type="button"
                data-testid="home-play-friends"
                onClick={onOpenFriends}
                className="min-h-[48px] w-full px-5 py-3 rounded-xl font-bold text-[15px] bg-[#C82641] hover:bg-[#D8314D] text-white inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer shadow-[0_10px_24px_rgba(200,38,65,0.28)]"
              >
                <span>{isZh ? '创建 / 加入房间' : 'Host or Join Room'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Card 3: Learn in 5 Hands */}
            <div className="club-panel club-card-gloss rounded-2xl p-6 flex flex-col justify-between gap-6 border-t-2 border-t-[#34D399]">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xl font-bold text-white">
                    {isZh ? '5 手牌轻松上手' : 'Learn in 5 Hands'}
                  </h2>
                  <BookOpen className="w-5 h-5 text-emerald-400" aria-hidden="true" />
                </div>
                <p className="text-sm text-[#B7C7DF] leading-relaxed">
                  {profile.guidedCompleted
                    ? isZh
                      ? '已完成新手 5 手牌！随时重温引导对局或查看牌型大小速查。'
                      : 'All 5 guided hands finished. Replay anytime or check quick hand rankings.'
                    : isZh
                    ? '直接在牌桌上打 5 手真牌，每手一句轻松小提示，不背枯燥规则也能秒懂。'
                    : 'Play 5 real hands with one friendly tip per hand right on the felt. Zero rulebook walls.'}
                </p>
              </div>
              <button
                type="button"
                data-testid="home-guided-hands"
                onClick={() => onPlaySolo({ preset: 'welcome_6max', venue: 'brooklyn', guided: true })}
                className="min-h-[48px] w-full px-5 py-3 rounded-xl font-bold text-[15px] bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/45 inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
              >
                <span>
                  {profile.guidedHandsDone > 0 && !profile.guidedCompleted
                    ? isZh
                      ? `继续引导 (${profile.guidedHandsDone}/5)`
                      : `Continue (${profile.guidedHandsDone}/5)`
                    : isZh
                    ? '开始 5 手引导'
                    : 'Play 5 Guided Hands'}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Below-the-Fold Club Highlights */}
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 space-y-14">
        {/* Quick Game Modes & Solo Cups */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                {isZh ? '挑一种你想玩的节奏' : 'Pick your table mood'}
              </h2>
              <p className="text-sm text-[#9BAEC8]">
                {isZh
                  ? '经典 6 人桌、1v1 单挑、极速冠军杯，还是刺激的全下或弃牌。'
                  : 'Relaxed 6-seat cash tables, heads-up duels, fast knockout cups, or pure All-In or Fold.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                data-testid="home-open-mygame"
                onClick={onOpenMyGame}
                className="text-sm font-semibold text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BarChart3 className="w-4 h-4" aria-hidden="true" />
                <span>
                  {profile.handsPlayed > 0
                    ? isZh
                      ? `我的战绩 (${profile.handsPlayed} 手)`
                      : `My Game (${profile.handsPlayed} hands)`
                    : isZh
                      ? '我的战绩与复盘'
                      : 'My Game Notebook'}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onOpenLearn}
                className="text-sm font-semibold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{isZh ? '查看牌型与基础指南' : 'Hand rankings & quick guide'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PLAY_PRESETS.filter((p) => p.id !== 'welcome_6max' && !p.matchKind).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onPlaySolo({ preset: preset.id, venue: profile.activeVenueId })}
                className="group text-left club-panel club-card-gloss rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-amber-300/45 cursor-pointer"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-white group-hover:text-amber-200 transition-colors">
                      {isZh ? preset.titleZh : preset.titleEn}
                    </h3>
                    {preset.format !== 'cash' && (
                      <Trophy className="w-4 h-4 text-[#F2C45A] shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-sm text-[#9BAEC8] leading-relaxed">
                    {isZh ? preset.descZh : preset.descEn}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-300 group-hover:text-amber-200">
                  <span>{isZh ? '入座开打' : 'Sit down'}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Expert Stakes & Rated Match Challenges */}
        <section
          data-testid="home-expert-stakes"
          aria-labelledby="expert-stakes-heading"
          className="space-y-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 id="expert-stakes-heading" className="text-2xl sm:text-3xl font-bold text-white">
                {isZh ? '大师级定级赛与淘汰对决' : 'Expert Stakes & Rated Matches'}
              </h2>
              <p className="text-sm text-[#9BAEC8]">
                {isZh
                  ? '直面大师级电脑，打一场真刀真枪的无补码 1v1 淘汰赛，或挑战 50/100 手定级赛记录你的 BB/100 成绩。'
                  : 'Test yourself against Expert AI in a zero-rebuy 1v1 freezeout or a fixed-length rated cash challenge logged to My Game.'}
              </p>
            </div>
            {matchSummary.totalMatches > 0 && (
              <button
                type="button"
                onClick={onOpenMyGame}
                className="text-sm font-semibold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Award className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isZh
                    ? `查看 ${matchSummary.totalMatches} 场赛果记录`
                    : `View ${matchSummary.totalMatches} match results`}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {/* Card 1: 1v1 Freezeout Duel */}
            <article className="club-panel club-card-gloss rounded-2xl p-6 border-t-2 border-t-[#F2C45A] flex flex-col justify-between gap-5">
              <header className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/35 text-xs font-bold text-amber-200">
                    <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isZh ? '1v1 · 100 BB · 无补码' : '1v1 · 100 BB · No Rebuys'}</span>
                  </span>
                  {matchSummary.freezeoutWins + matchSummary.freezeoutLosses > 0 && (
                    <span className="text-xs font-bold text-emerald-300 tabular-nums">
                      {isZh
                        ? `战绩 ${matchSummary.freezeoutWins} 胜 ${matchSummary.freezeoutLosses} 负`
                        : `Record ${matchSummary.freezeoutWins}W – ${matchSummary.freezeoutLosses}L`}
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-bold text-white">
                  {isZh ? '大师 1v1 淘汰赛' : 'Expert Freezeout Duel'}
                </h3>
              </header>
              <p className="text-sm text-[#B7C7DF] leading-relaxed">
                {isZh
                  ? '双方各持 100 BB 固定盲注展开一对一对决。没有补码、不能撤回，只有拿光对手全部筹码才能捧杯。'
                  : 'Start even at 100 BB with fixed blinds against Ace Sterling on Expert skill. No rebuys, no rewinds — take every chip to win.'}
              </p>
              <footer>
                <button
                  type="button"
                  data-testid="home-start-freezeout"
                  onClick={() => onPlaySolo({ preset: 'hu_freezeout', venue: profile.activeVenueId })}
                  className="min-h-[46px] w-full sm:w-auto px-5 py-2.5 rounded-xl font-bold text-sm bg-[#F2C45A] hover:bg-[#F7D177] text-[#111622] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_8px_20px_rgba(242,196,90,0.24)]"
                >
                  <Swords className="w-4 h-4" aria-hidden="true" />
                  <span>{isZh ? '开启 1v1 淘汰赛' : 'Start 1v1 Freezeout'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </footer>
            </article>

            {/* Card 2: Rated Cash Challenge (50 / 100 Hands) */}
            <article className="club-panel club-card-gloss rounded-2xl p-6 border-t-2 border-t-emerald-400 flex flex-col justify-between gap-5">
              <header className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-xs font-bold text-emerald-200">
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isZh ? '50 / 100 手 · BB/100 评分' : '50 or 100 Hands · BB/100 Rated'}</span>
                  </span>
                  {matchSummary.bestRatedBbPer100 !== null && (
                    <span className="text-xs font-bold text-amber-200 tabular-nums">
                      {isZh ? '最佳 ' : 'Best '}
                      {matchSummary.bestRatedBbPer100 > 0 ? '+' : ''}
                      {matchSummary.bestRatedBbPer100.toFixed(1)} BB/100
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-bold text-white">
                  {isZh ? '现金定级挑战' : 'Rated Cash Challenge'}
                </h3>
              </header>
              <p className="text-sm text-[#B7C7DF] leading-relaxed">
                {isZh
                  ? '打满固定 50 手或 100 手大师级现金局，实时追踪净大盲与每百手大盲成绩，完赛自动写入我的战绩。'
                  : 'Play a fixed 50-hand or 100-hand cash run against Expert AI with live Net BB and BB/100 tracking saved into My Game.'}
              </p>
              <footer className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="home-start-rated-50"
                  onClick={() => onPlaySolo({ preset: 'rated_cash_50', venue: profile.activeVenueId })}
                  className="min-h-[46px] flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-bold text-sm bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/45 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{isZh ? '50 手定级赛' : '50-Hand Rated'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid="home-start-rated-100"
                  onClick={() => onPlaySolo({ preset: 'rated_cash_100', venue: profile.activeVenueId })}
                  className="min-h-[46px] flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-bold text-sm bg-[#192840] hover:bg-[#233758] text-white border border-white/15 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{isZh ? '100 手马拉松' : '100-Hand Marathon'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </footer>
            </article>
          </div>
        </section>

        {/* Daily 3-Hand Puzzle Spotlight */}
        <section className="club-panel rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border-l-4 border-l-amber-400">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-amber-300">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
              <h2 className="text-xl sm:text-2xl font-bold text-white">
                {isZh ? '今日 3 手趣味谜题' : "Today's 3-Hand Puzzle"}
              </h2>
            </div>
            <p className="text-sm text-[#B7C7DF] leading-relaxed">
              {isZh
                ? `30 秒一手：谁赢底池？桌面最大成牌是什么？该跟注还是加注？每题都有一句大白话解析。（今日已完成 ${dailyCount}/3）`
                : `30 seconds per hand: spot who wins the pot, read the board, or choose Call vs. Raise with a 1-sentence plain-English takeaway. (${dailyCount}/3 solved today)`}
            </p>
          </div>
          <button
            type="button"
            data-testid="home-open-puzzles"
            onClick={onOpenPuzzles}
            className="min-h-[48px] px-6 py-3 rounded-xl font-bold text-[15px] bg-[#1D2D47] hover:bg-[#263B5C] text-white border border-amber-300/40 inline-flex items-center gap-2 shrink-0 transition-colors cursor-pointer"
          >
            <span>{isZh ? '去玩谜题' : 'Play Puzzles'}</span>
            <ArrowRight className="w-4 h-4 text-amber-300" aria-hidden="true" />
          </button>
        </section>

        {/* Meet the Table Regulars */}
        <section className="space-y-5">
          <div className="space-y-1">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              {isZh ? '认识你的牌桌常客' : 'Meet the table regulars'}
            </h2>
            <p className="text-sm text-[#9BAEC8]">
              {isZh
                ? '每位电脑牌友都有自己的脾气和打法，摸清他们的风格就能赢得更痛快。'
                : 'Every bot plays with its own personality, from friendly callers to bold late-night bluffers.'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
            {BOT_ROSTER.map((bot) => (
              <button
                key={bot.id}
                type="button"
                onClick={() => onPlaySolo({ preset: 'welcome_6max', venue: profile.activeVenueId })}
                className="text-left club-panel club-card-gloss rounded-2xl p-4 flex flex-col gap-3 hover:border-white/25 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <BotAvatar id={bot.id} name={isZh ? bot.nameZh : bot.nameEn} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {isZh ? bot.nameZh : bot.nameEn}
                    </p>
                    <p className="text-[13px] font-medium truncate" style={{ color: bot.accentColor }}>
                      {isZh ? bot.styleTagZh : bot.styleTagEn}
                    </p>
                  </div>
                </div>
                <p className="text-[13px] text-[#9BAEC8] leading-snug line-clamp-2">
                  “{isZh ? bot.quoteZh : bot.quoteEn}”
                </p>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
