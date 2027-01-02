import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Coins,
  Flame,
  Layers,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import {
  BOT_ROSTER,
  PLAY_PRESETS,
  VENUES,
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

const VENUE_SALON_META: Record<
  VenueId,
  {
    feltLabelEn: string;
    feltLabelZh: string;
    vibeEn: string;
    vibeZh: string;
    swatchDot: string;
  }
> = {
  brooklyn: {
    feltLabelEn: 'Emerald Felt',
    feltLabelZh: '祖母绿绒桌',
    vibeEn: 'Warm dusk home game · Relaxed pace',
    vibeZh: '黄昏私局阁楼 · 轻松节奏',
    swatchDot: '#2EB886',
  },
  tokyo: {
    feltLabelEn: 'Slate-Indigo Felt',
    feltLabelZh: '靛蓝绒桌',
    vibeEn: 'Midnight skyline · Sharper regulars',
    vibeZh: '深夜高空视界 · 牌风更锐利',
    swatchDot: '#60A5FA',
  },
  montecarlo: {
    feltLabelEn: 'Oxblood Felt',
    feltLabelZh: '酒红丝绒桌',
    vibeEn: 'Grand velvet salon · High-roller bosses',
    vibeZh: '经典丝绒沙龙 · 高额桌常客',
    swatchDot: '#D9B36C',
  },
};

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
  const activeVenueId: VenueId = saved?.venueId ?? profile.activeVenueId ?? 'brooklyn';
  const featuredVenue = VENUE_BY_ID[activeVenueId] ?? VENUE_BY_ID.brooklyn;
  const featuredSalon = VENUE_SALON_META[featuredVenue.id];
  const dailyCount = profile.dailySolvedSlots.length;
  const matchSummary = computeMatchLedgerSummary(profile.matchHistory);
  const displayStack = saved ? saved.stackChips : featuredVenue.startingChips;
  const hasFreezeoutRecord = matchSummary.freezeoutWins + matchSummary.freezeoutLosses > 0;
  const secondaryStatLabel =
    matchSummary.bestRatedBbPer100 !== null
      ? isZh
        ? '最佳定级'
        : 'Best Rated'
      : hasFreezeoutRecord
        ? isZh
          ? '1v1 淘汰'
          : 'Freezeout'
        : isZh
          ? '俱乐部筹码'
          : 'Bankroll';
  const secondaryStatValue =
    matchSummary.bestRatedBbPer100 !== null
      ? `${matchSummary.bestRatedBbPer100 > 0 ? '+' : ''}${matchSummary.bestRatedBbPer100.toFixed(1)}`
      : hasFreezeoutRecord
        ? `${matchSummary.freezeoutWins}W–${matchSummary.freezeoutLosses}L`
        : profile.bankrollChips.toLocaleString();

  const tableModes = PLAY_PRESETS.filter((p) => p.id !== 'welcome_6max' && !p.matchKind);

  return (
    <div className="pb-24 lg:pb-16 bg-[#0D0B0A] text-[#F5EFE6]">
      {/* 1. Atmospheric Editorial Hero Lobby (bleeding seamlessly under the minimal top bar) */}
      <section className="relative -mt-16 overflow-hidden bg-[#0D0B0A] border-b border-[#D9B36C]/15">
        <img
          src={brooklynBg}
          alt={
            isZh
              ? '萨维尔沙龙黄昏扑克阁楼的暖色灯光与城市天际线'
              : 'Warm twilight private poker salon overlooking the city skyline'
          }
          width={1408}
          height={768}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover object-center scale-[1.02] opacity-65"
        />
        {/* Deep obsidian editorial scrims for ultra-high WCAG 2.2 AA contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0D0B0A]/78 via-[#0D0B0A]/56 to-[#0D0B0A]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0D0B0A]/95 via-[#0D0B0A]/74 to-[#0D0B0A]/30"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(60% 55% at 76% 36%, rgba(217, 179, 108, 0.12) 0%, rgba(13, 11, 10, 0) 70%)',
          }}
        />

        <div className="relative z-10 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-24 sm:pt-28 lg:pt-32 pb-10 sm:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Editorial Column */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-[#161210]/90 border border-[#D9B36C]/30 max-w-full">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-[#D9B36C] shrink-0"
                />
                <span className="text-xs font-semibold uppercase tracking-[0.08em] sm:tracking-[0.12em] text-[#E7C787] truncate">
                  {isZh
                    ? '私人俱乐部牌室 · 免注册即刻开局'
                    : "Private Members' Room · No Signup Required"}
                </span>
              </div>

              <div className="space-y-4">
                <h1 className="font-display text-[clamp(2.35rem,5.4vw,4.35rem)] font-bold tracking-[-0.03em] text-[#F5EFE6] leading-[1.03]">
                  {saved
                    ? isZh
                      ? '下一手牌正等着你。'
                      : 'Your next hand is waiting.'
                    : isZh
                      ? '请入座。好牌已发在桌面。'
                      : 'Take your seat. Cards are in the air.'}
                </h1>
                <p className="text-base sm:text-[17px] text-[#DDD2C4] leading-relaxed max-w-[50ch]">
                  {saved
                    ? isZh
                      ? '回到你的保留座位继续对局，或开一间私密好友牌室，也可以先做几道 30 秒趣味残局热身。'
                      : 'Step right back into your reserved seat, host a private table with friends, or warm up with a quick daily hand.'
                    : isZh
                      ? '与 8 位性格迥异的俱乐部牌友按自己节奏对局，10 秒邀请好友开私局，或通过 5 手真牌引导轻松上手。'
                      : 'Play solo against eight distinctive house regulars, open a private room with friends in seconds, or learn naturally across five guided hands.'}
                </p>
              </div>

              {/* Primary Action Cluster */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
                <button
                  type="button"
                  data-testid="home-play-solo"
                  onClick={() =>
                    saved
                      ? onPlaySolo({ preset: saved.presetId, venue: saved.venueId })
                      : onPlaySolo({ preset: 'welcome_6max', venue: profile.activeVenueId })
                  }
                  className="min-h-[48px] px-6 py-3 rounded-xl font-bold text-[15px] bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer shadow-[0_10px_28px_rgba(217,179,108,0.28)]"
                >
                  <Coins className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {saved
                      ? isZh
                        ? '回到牌桌'
                        : 'Resume Table'
                      : isZh
                        ? '立即发牌'
                        : 'Deal Me In'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  data-testid="home-play-friends"
                  onClick={onOpenFriends}
                  className="min-h-[48px] px-5 py-3 rounded-xl font-bold text-[15px] bg-[#1F1915]/95 hover:bg-[#2A221C] text-[#F5EFE6] border border-[#D9B36C]/45 hover:border-[#D9B36C]/75 inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
                >
                  <Users className="w-4 h-4 text-[#D9B36C] shrink-0" aria-hidden="true" />
                  <span>{isZh ? '创建 / 加入房间' : 'Host or Join Room'}</span>
                </button>

                <button
                  type="button"
                  data-testid="home-guided-hands"
                  onClick={() =>
                    onPlaySolo({ preset: 'welcome_6max', venue: 'brooklyn', guided: true })
                  }
                  className="min-h-[48px] px-5 py-3 rounded-xl font-semibold text-[15px] bg-[#0E4D3A]/45 hover:bg-[#0E4D3A]/65 text-[#A7F3D0] border border-[#2EB886]/50 hover:border-[#2EB886]/80 inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-[#6EE7B7] shrink-0" aria-hidden="true" />
                  <span>
                    {profile.guidedHandsDone > 0 && !profile.guidedCompleted
                      ? isZh
                        ? `继续引导 (${profile.guidedHandsDone}/5)`
                        : `Continue (${profile.guidedHandsDone}/5)`
                      : isZh
                        ? '开始 5 手引导'
                        : 'Play 5 Guided Hands'}
                  </span>
                </button>
              </div>

              {/* Direct Club Cup Entry Strip (above the fold on Desktop & Mobile) */}
              <div
                data-testid="home-club-cup-entry"
                className="rounded-2xl bg-[#161210]/90 border border-[#D9B36C]/32 px-3.5 py-3 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 backdrop-blur-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-9 h-9 rounded-xl bg-[#2B2214] border border-[#D9B36C]/45 text-[#E7C787] flex items-center justify-center shrink-0"
                  >
                    <Trophy className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#F5EFE6] leading-tight">
                      {isZh ? '俱乐部杯赛' : 'Club Cup'}
                    </p>
                    <p className="text-xs text-[#CBBFB2] leading-snug mt-0.5 truncate">
                      {profile.cupsWon > 0
                        ? isZh
                          ? `盲注递增 · 已夺 ${profile.cupsWon} 冠`
                          : `Rising blinds · ${profile.cupsWon} won`
                        : isZh
                          ? '盲注递增 · 淘汰夺冠'
                          : 'Rising blinds · Knockout trophy'}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="home-start-cup-sprint"
                    onClick={() => onPlaySolo({ preset: 'cup_sprint_3', venue: activeVenueId })}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-[13px] font-bold bg-[#1F1915] hover:bg-[#2B221A] text-[#F5EFE6] border border-[#D9B36C]/40 hover:border-[#D9B36C]/75 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#D9B36C] focus-visible:outline-offset-2"
                  >
                    <span>{isZh ? '3人极速杯' : '3-Seat Sprint'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="home-start-cup-champ"
                    onClick={() => onPlaySolo({ preset: 'cup_champ_6', venue: activeVenueId })}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-[13px] font-bold bg-[#2B2214] hover:bg-[#3A2D19] text-[#E7C787] border border-[#D9B36C]/55 hover:border-[#D9B36C] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#D9B36C] focus-visible:outline-offset-2"
                  >
                    <span>{isZh ? '6人锦标杯' : '6-Seat Cup'}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Active Table / Live Seat Preview Card */}
            <aside
              aria-label={isZh ? '当前牌桌座位预览' : 'Active table seat preview'}
              className="lg:col-span-5"
            >
              <div className="club-panel rounded-2xl overflow-hidden border-t-2 border-t-[#D9B36C]/75">
                {/* Card Header: Venue & Seat Status */}
                <div className="px-5 pt-5 pb-4 flex items-start justify-between gap-3 border-b border-[#D9B36C]/15">
                  <div className="min-w-0 space-y-1">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#D9B36C]">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: saved ? '#2EB886' : '#D9B36C' }}
                      />
                      <span>
                        {saved
                          ? isZh
                            ? `进行中 · 第 ${saved.handNumber} 手`
                            : `Reserved Seat · Hand ${saved.handNumber}`
                          : isZh
                            ? '当前牌室 · 虚位以待'
                            : 'Open Seat · Ready to Deal'}
                      </span>
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6] truncate">
                      {isZh ? featuredVenue.nameZh : featuredVenue.nameEn}
                    </h2>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-xs uppercase tracking-[0.1em] text-[#B8ABA0]">
                      {isZh ? '盲注' : 'Blinds'}
                    </p>
                    <p className="font-mono text-sm sm:text-base font-semibold text-[#E7C787] tabular-nums">
                      {featuredVenue.blindsLabel}
                    </p>
                  </div>
                </div>

                {/* Recessed Velvet Felt Preview with Fanned Linen-Ivory Hole Cards */}
                <div className="p-4 sm:p-5">
                  <div
                    className={`${featuredVenue.feltClass} rounded-xl px-4 py-5 sm:py-6 flex items-center justify-between gap-4 relative overflow-hidden`}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2 rounded-[10px] border border-[#D9B36C]/22"
                    />
                    <div className="space-y-1.5 relative z-10 min-w-0">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#F5EFE6]/85">
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: featuredSalon.swatchDot }}
                        />
                        {isZh ? featuredSalon.feltLabelZh : featuredSalon.feltLabelEn}
                      </span>
                      <p className="text-xs text-[#DDD2C4]">
                        {saved
                          ? isZh
                            ? '桌上记分牌'
                            : 'Table Stack'
                          : isZh
                            ? '初始记分牌'
                            : 'Starting Stack'}
                      </p>
                      <p className="font-mono text-2xl sm:text-[26px] font-bold text-[#F5EFE6] tabular-nums tracking-tight">
                        {displayStack.toLocaleString()}
                      </p>
                    </div>

                    {/* Fanned Warm Linen-Ivory A♠ K♥ */}
                    <div
                      className="flex items-center shrink-0 pr-1 pt-1"
                      aria-hidden="true"
                    >
                      <div className="-rotate-6 translate-y-1">
                        <PokerCard
                          card={{ rank: 'A', suit: 's' }}
                          fourColor={profile.fourColorDeck}
                          size="md"
                        />
                      </div>
                      <div className="rotate-6 -ml-4 -translate-y-1">
                        <PokerCard
                          card={{ rank: 'K', suit: 'h' }}
                          fourColor={profile.fourColorDeck}
                          size="md"
                          winner
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3 Crisp Tabular Micro-Stats */}
                <div className="grid grid-cols-3 divide-x divide-[#D9B36C]/15 border-t border-[#D9B36C]/15 bg-[#110D0B]/75">
                  <div className="px-3.5 py-3 text-center">
                    <p className="text-xs font-medium text-[#B8ABA0] truncate">
                      {isZh ? '今日谜题' : 'Daily Puzzles'}
                    </p>
                    <p className="font-mono text-sm sm:text-[15px] font-bold text-[#F5EFE6] tabular-nums mt-0.5">
                      {dailyCount}/3
                    </p>
                  </div>
                  <div className="px-3.5 py-3 text-center">
                    <p className="text-xs font-medium text-[#B8ABA0] truncate">
                      {secondaryStatLabel}
                    </p>
                    <p className="font-mono text-sm sm:text-[15px] font-bold text-[#E7C787] tabular-nums mt-0.5 truncate">
                      {secondaryStatValue}
                    </p>
                  </div>
                  <div className="px-3.5 py-3 text-center">
                    <p className="text-xs font-medium text-[#B8ABA0] truncate">
                      {isZh ? '牌桌视图' : 'AI & View'}
                    </p>
                    <p className="font-mono text-sm sm:text-[15px] font-bold text-[#A7F3D0] tabular-nums mt-0.5 inline-flex items-center justify-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-[#2EB886] shrink-0" aria-hidden="true" />
                      <span>2D · 3D</span>
                    </p>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* Below-the-Fold Savile Salon Lobby Directory */}
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-12 space-y-12 sm:space-y-14">
        {/* 2. Horizontal 3-Venue Room Strip */}
        <section aria-labelledby="club-rooms-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D9B36C]">
                {isZh ? '三间私人沙龙' : 'Three Private Salons'}
              </p>
              <h2
                id="club-rooms-heading"
                className="font-display text-2xl sm:text-3xl font-bold text-[#F5EFE6]"
              >
                {isZh ? '选择你的俱乐部牌室' : 'Choose your room'}
              </h2>
            </div>
            <p className="text-sm text-[#B8ABA0]">
              {isZh
                ? '轻点任意房间，直接入座开局。'
                : 'Select any salon to take a seat immediately.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {VENUES.map((venue) => {
              const salon = VENUE_SALON_META[venue.id];
              const isSelected = venue.id === activeVenueId;
              return (
                <button
                  key={venue.id}
                  type="button"
                  data-testid={`home-venue-${venue.id}`}
                  onClick={() => onPlaySolo({ preset: 'welcome_6max', venue: venue.id })}
                  className={`group relative text-left rounded-2xl overflow-hidden min-h-[172px] p-5 flex flex-col justify-between gap-4 border transition-[border-color,box-shadow,transform] duration-200 cursor-pointer bg-[#161210] ${
                    isSelected
                      ? 'border-[#D9B36C]/70 ring-1 ring-[#D9B36C]/35 shadow-[0_14px_34px_rgba(4,3,2,0.62)]'
                      : 'border-[#D9B36C]/22 hover:border-[#D9B36C]/55 shadow-[0_12px_28px_rgba(4,3,2,0.5)]'
                  }`}
                >
                  {venue.backdropUrl && (
                    <img
                      src={venue.backdropUrl}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 w-full h-full object-cover object-center opacity-52 group-hover:opacity-65 group-hover:scale-[1.03] transition-[transform,opacity] duration-300"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0B0A]/96 via-[#0D0B0A]/68 to-[#0D0B0A]/32"
                  />

                  {/* Top Row: Felt Swatch & Blinds */}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#110D0B]/90 border border-[#D9B36C]/25 text-xs font-semibold text-[#F5EFE6]">
                      <span
                        aria-hidden="true"
                        className={`w-3 h-3 rounded-full ${venue.feltClass} border border-[#D9B36C]/50 shrink-0`}
                      />
                      <span>{isZh ? salon.feltLabelZh : salon.feltLabelEn}</span>
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#E7C787] tabular-nums px-2.5 py-1 rounded-full bg-[#110D0B]/90 border border-[#D9B36C]/25">
                      {venue.blindsLabel}
                    </span>
                  </div>

                  {/* Bottom Row: Room Name & Action */}
                  <div className="relative z-10 flex items-end justify-between gap-3 pt-2">
                    <div className="min-w-0 space-y-1">
                      <h3 className="font-display text-xl font-bold text-[#F5EFE6] group-hover:text-[#E7C787] transition-colors truncate">
                        {isZh ? venue.nameZh : venue.nameEn}
                      </h3>
                      <p className="text-xs sm:text-[13px] text-[#DDD2C4] truncate">
                        {isZh ? salon.vibeZh : salon.vibeEn}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#D9B36C] group-hover:text-[#E7C787] shrink-0">
                      <span>{isZh ? '入座' : 'Enter'}</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Compact Table Modes & Utility Strip */}
        <section aria-labelledby="table-modes-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D9B36C]">
                {isZh ? '牌桌节奏' : 'House Formats'}
              </p>
              <h2
                id="table-modes-heading"
                className="font-display text-2xl sm:text-3xl font-bold text-[#F5EFE6]"
              >
                {isZh ? '挑一种你想玩的节奏' : 'Pick your table pace'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <button
                type="button"
                data-testid="home-open-mygame"
                onClick={onOpenMyGame}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#161210] hover:bg-[#1F1915] border border-[#2EB886]/40 text-sm font-semibold text-[#A7F3D0] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <BarChart3 className="w-4 h-4 text-[#2EB886]" aria-hidden="true" />
                <span>
                  {profile.handsPlayed > 0
                    ? isZh
                      ? `我的战绩 (${profile.handsPlayed} 手)`
                      : `My Game (${profile.handsPlayed} hands)`
                    : isZh
                      ? '我的战绩与复盘'
                      : 'My Game Notebook'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onOpenLearn}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#161210] hover:bg-[#1F1915] border border-[#D9B36C]/30 text-sm font-semibold text-[#E7C787] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>{isZh ? '牌型与基础指南' : 'Hand rankings & guide'}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {tableModes.map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={`home-mode-${preset.id}`}
                onClick={() => onPlaySolo({ preset: preset.id, venue: activeVenueId })}
                className="group text-left club-panel club-card-gloss rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[#D9B36C]/50 cursor-pointer"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#D9B36C] tabular-nums">
                      {isZh
                        ? `${preset.tableSize} 人桌 · ${preset.startingStackBb} BB`
                        : `${preset.tableSize}-Seat · ${preset.startingStackBb} BB`}
                    </span>
                    {preset.format !== 'cash' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#2B2214] border border-[#D9B36C]/40 text-xs font-bold text-[#E7C787] shrink-0 whitespace-nowrap">
                        <Trophy className="w-3 h-3 text-[#D9B36C] shrink-0" aria-hidden="true" />
                        <span>{isZh ? '淘汰杯赛' : 'Knockout Cup'}</span>
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#F5EFE6] group-hover:text-[#E7C787] transition-colors">
                    {isZh ? preset.titleZh : preset.titleEn}
                  </h3>
                  <p className="text-[13px] text-[#B8ABA0] leading-relaxed">
                    {isZh ? preset.descZh : preset.descEn}
                  </p>
                </div>

                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D9B36C] group-hover:text-[#E7C787]">
                  <span>{isZh ? '入座开打' : 'Sit down'}</span>
                  <ArrowRight
                    className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* 4. Expert Stakes & Rated Match Challenges */}
        <section
          data-testid="home-expert-stakes"
          aria-labelledby="expert-stakes-heading"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D9B36C]">
                {isZh ? '大师级挑战' : 'High-Table Challenges'}
              </p>
              <h2
                id="expert-stakes-heading"
                className="font-display text-2xl sm:text-3xl font-bold text-[#F5EFE6]"
              >
                {isZh ? '大师级定级赛与淘汰对决' : 'Expert Stakes & Rated Matches'}
              </h2>
            </div>

            {matchSummary.totalMatches > 0 && (
              <button
                type="button"
                onClick={onOpenMyGame}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#161210] hover:bg-[#1F1915] border border-[#D9B36C]/30 text-sm font-semibold text-[#E7C787] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Award className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
                <span>
                  {isZh
                    ? `查看 ${matchSummary.totalMatches} 场赛果记录`
                    : `View ${matchSummary.totalMatches} match results`}
                </span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {/* Expert 1v1 Freezeout Duel */}
            <article className="club-panel rounded-2xl p-5 sm:p-6 border-t-2 border-t-[#D9B36C] flex flex-col justify-between gap-5">
              <header className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#D9B36C]/14 border border-[#D9B36C]/35 font-mono text-xs font-semibold text-[#E7C787] tabular-nums">
                    <Swords className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
                    <span>{isZh ? '1v1 · 100 BB · 无补码' : '1v1 · 100 BB · No Rebuys'}</span>
                  </span>
                  {hasFreezeoutRecord && (
                    <span className="font-mono text-xs font-semibold text-[#A7F3D0] tabular-nums">
                      {isZh
                        ? `战绩 ${matchSummary.freezeoutWins} 胜 ${matchSummary.freezeoutLosses} 负`
                        : `Record ${matchSummary.freezeoutWins}W – ${matchSummary.freezeoutLosses}L`}
                    </span>
                  )}
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6]">
                  {isZh ? '大师 1v1 淘汰赛' : 'Expert Freezeout Duel'}
                </h3>
              </header>

              <p className="text-sm text-[#DDD2C4] leading-relaxed">
                {isZh
                  ? '双方各持 100 BB 固定盲注展开一对一对决。没有补码、不能撤回，只有拿光对手全部筹码才能捧杯。'
                  : 'Start even at 100 BB with fixed blinds against Ace Sterling on Expert skill. No rebuys, no rewinds — take every chip to win.'}
              </p>

              <footer>
                <button
                  type="button"
                  data-testid="home-start-freezeout"
                  onClick={() => onPlaySolo({ preset: 'hu_freezeout', venue: activeVenueId })}
                  className="min-h-[46px] w-full sm:w-auto px-5 py-2.5 rounded-xl font-bold text-sm bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_8px_22px_rgba(217,179,108,0.24)]"
                >
                  <Swords className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isZh ? '开启 1v1 淘汰赛' : 'Start 1v1 Freezeout'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </footer>
            </article>

            {/* Rated Cash Challenge (50 / 100 Hands) */}
            <article className="club-panel rounded-2xl p-5 sm:p-6 border-t-2 border-t-[#2EB886] flex flex-col justify-between gap-5">
              <header className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0E4D3A]/45 border border-[#2EB886]/45 font-mono text-xs font-semibold text-[#A7F3D0] tabular-nums">
                    <Flame className="w-3.5 h-3.5 text-[#6EE7B7]" aria-hidden="true" />
                    <span>
                      {isZh ? '50 / 100 手 · BB/100 评分' : '50 or 100 Hands · BB/100 Rated'}
                    </span>
                  </span>
                  {matchSummary.bestRatedBbPer100 !== null && (
                    <span className="font-mono text-xs font-semibold text-[#E7C787] tabular-nums">
                      {isZh ? '最佳 ' : 'Best '}
                      {matchSummary.bestRatedBbPer100 > 0 ? '+' : ''}
                      {matchSummary.bestRatedBbPer100.toFixed(1)} BB/100
                    </span>
                  )}
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6]">
                  {isZh ? '现金定级挑战' : 'Rated Cash Challenge'}
                </h3>
              </header>

              <p className="text-sm text-[#DDD2C4] leading-relaxed">
                {isZh
                  ? '打满固定 50 手或 100 手大师级现金局，实时追踪净大盲与每百手大盲成绩，完赛自动写入我的战绩。'
                  : 'Play a fixed 50-hand or 100-hand cash run against Expert AI with live Net BB and BB/100 tracking saved into My Game.'}
              </p>

              <footer className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="home-start-rated-50"
                  onClick={() => onPlaySolo({ preset: 'rated_cash_50', venue: activeVenueId })}
                  className="min-h-[46px] flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-bold text-sm bg-[#0E4D3A]/55 hover:bg-[#0E4D3A]/75 text-[#A7F3D0] border border-[#2EB886]/50 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{isZh ? '50 手定级赛' : '50-Hand Rated'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid="home-start-rated-100"
                  onClick={() => onPlaySolo({ preset: 'rated_cash_100', venue: activeVenueId })}
                  className="min-h-[46px] flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-bold text-sm bg-[#1F1915] hover:bg-[#2A221C] text-[#F5EFE6] border border-[#D9B36C]/35 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{isZh ? '100 手马拉松' : '100-Hand Marathon'}</span>
                  <ArrowRight className="w-4 h-4 text-[#D9B36C] shrink-0" aria-hidden="true" />
                </button>
              </footer>
            </article>
          </div>
        </section>

        {/* 5. Daily 3-Hand Puzzle Spotlight */}
        <section
          aria-labelledby="daily-puzzle-heading"
          className="club-panel rounded-2xl p-5 sm:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border-l-2 border-l-[#D9B36C]"
        >
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#D9B36C]">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>{isZh ? '每日精选' : 'Daily Salon Set'}</span>
              </span>
              {/* 3-slot daily progress pills */}
              <div
                className="inline-flex items-center gap-1.5"
                aria-label={
                  isZh ? `今日已完成 ${dailyCount} / 3 题` : `${dailyCount} of 3 daily puzzles solved`
                }
              >
                {[0, 1, 2].map((slot) => (
                  <span
                    key={slot}
                    aria-hidden="true"
                    className={`h-2 w-6 rounded-full transition-colors ${
                      slot < dailyCount
                        ? 'bg-[#D9B36C]'
                        : 'bg-[#110D0B] border border-[#D9B36C]/30'
                    }`}
                  />
                ))}
                <span className="font-mono text-xs font-semibold text-[#E7C787] tabular-nums ml-1">
                  {dailyCount}/3
                </span>
              </div>
            </div>

            <h2
              id="daily-puzzle-heading"
              className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6]"
            >
              {isZh ? '今日 3 手趣味谜题' : "Today's 3-Hand Puzzle"}
            </h2>
            <p className="text-sm text-[#DDD2C4] leading-relaxed">
              {isZh
                ? '30 秒一手：谁赢底池？桌面最大成牌是什么？该跟注还是加注？每题都有一句大白话解析。'
                : '30 seconds per hand: spot who wins the pot, read the board, or choose Call vs. Raise with a 1-sentence plain-English takeaway.'}
            </p>
          </div>

          <button
            type="button"
            data-testid="home-open-puzzles"
            onClick={onOpenPuzzles}
            className="min-h-[48px] w-full md:w-auto px-6 py-3 rounded-xl font-bold text-[15px] bg-[#1F1915] hover:bg-[#2A221C] text-[#F5EFE6] border border-[#D9B36C]/45 hover:border-[#D9B36C]/75 inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
          >
            <span>{isZh ? '去玩谜题' : 'Play Puzzles'}</span>
            <ArrowRight className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
          </button>
        </section>

        {/* 6. Club Roster Strip */}
        <section aria-labelledby="club-roster-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D9B36C]">
                {isZh ? '俱乐部常客' : 'House Roster'}
              </p>
              <h2
                id="club-roster-heading"
                className="font-display text-2xl sm:text-3xl font-bold text-[#F5EFE6]"
              >
                {isZh ? '认识你的牌桌常客' : 'Meet the table regulars'}
              </h2>
            </div>
            <p className="text-sm text-[#B8ABA0]">
              {isZh
                ? '8 位性格牌友各有脾气，摸清风格就能赢得更痛快。'
                : 'Eight distinct personalities — from friendly callers to late-night bluffers.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {BOT_ROSTER.map((bot) => (
              <button
                key={bot.id}
                type="button"
                onClick={() => onPlaySolo({ preset: 'welcome_6max', venue: activeVenueId })}
                className="group text-left club-panel club-card-gloss rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-[#D9B36C]/45 hover:ring-1 hover:ring-[#D9B36C]/35 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <BotAvatar id={bot.id} name={isZh ? bot.nameZh : bot.nameEn} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#F5EFE6] group-hover:text-[#E7C787] transition-colors truncate">
                        {isZh ? bot.nameZh : bot.nameEn}
                      </p>
                      <span className="text-xs font-semibold text-[#D9B36C] opacity-75 group-hover:opacity-100 transition-opacity inline-flex items-center gap-0.5 shrink-0">
                        <span>{isZh ? '开局' : 'Play'}</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#DDD2C4] flex items-center gap-1.5 truncate mt-0.5">
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: bot.accentColor }}
                      />
                      <span className="truncate">{isZh ? bot.styleTagZh : bot.styleTagEn}</span>
                    </p>
                  </div>
                </div>
                <p className="text-[13px] text-[#B8ABA0] leading-snug line-clamp-2 italic">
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
