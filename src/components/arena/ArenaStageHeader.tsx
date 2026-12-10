import type { ReactNode } from 'react';
import {
  Box,
  ChevronDown,
  Expand,
  Eye,
  EyeOff,
  Gauge,
  GitBranch,
  Maximize2,
  Minimize2,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Settings2,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { UserPreferences } from '../../poker/types';
import {
  getSngBlindLevel,
  getSngTournamentStatus,
  isSngFormat,
  type PokerTableState,
  type TableSeat,
} from '../../poker/tableEngine';
import { formatChips, type ChipDisplayConfig } from '../../poker/currency';
import { useLocale } from '../../i18n/LocaleContext';
import type { MatchSetupTab } from './ArenaMatchSetupSheet';

export interface ArenaStageHeaderProps {
  theaterMode: boolean;
  theaterHudOpen: boolean;
  onToggleTheaterHud: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onToggleTheater: () => void;
  activeTable: PokerTableState;
  heroSeat: TableSeat;
  sngStatus: ReturnType<typeof getSngTournamentStatus>;
  configBadgeText: string;
  statusText: string;
  chipDisplay: ChipDisplayConfig;
  isFlashback: boolean;
  onExitFlashback: () => void;
  onCommitFlashback: () => void;
  onOpenMatchSetup: (tab?: MatchSetupTab) => void;
  onOpenPreferences: () => void;
  completedChallengeCount: number;
  totalChallengeCount: number;
  onToggleBlindRead: () => void;
  botSpeed: 'normal' | 'fast' | 'instant';
  botSpeedLabel: string;
  onCycleBotSpeed: () => void;
  onToggleFastFold: () => void;
  viewMode: '2d' | '3d';
  onChangeViewMode: (next: '2d' | '3d') => void;
  canManualTopUp: boolean;
  topUpDisabledReason?: string;
  onRebuy: () => void;
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  chipUnitToggleNode: ReactNode;
  formatSwitcherNode: ReactNode;
  difficultyPillNode: ReactNode;
  sessionPnlNode: ReactNode;
  heroMiniCardsNode: ReactNode;
  heroStrengthPillNode: ReactNode;
}

export function ArenaStageHeader({
  theaterMode,
  theaterHudOpen,
  onToggleTheaterHud,
  isFullscreen,
  onToggleFullscreen,
  onToggleTheater,
  activeTable,
  heroSeat,
  sngStatus,
  configBadgeText,
  statusText,
  chipDisplay,
  isFlashback,
  onExitFlashback,
  onCommitFlashback,
  onOpenMatchSetup,
  onOpenPreferences,
  completedChallengeCount,
  totalChallengeCount,
  onToggleBlindRead,
  botSpeed,
  botSpeedLabel,
  onCycleBotSpeed,
  onToggleFastFold,
  viewMode,
  onChangeViewMode,
  canManualTopUp,
  topUpDisabledReason,
  onRebuy,
  prefs,
  onUpdatePrefs,
  chipUnitToggleNode,
  formatSwitcherNode,
  difficultyPillNode,
  sessionPnlNode,
  heroMiniCardsNode,
  heroStrengthPillNode,
}: ArenaStageHeaderProps) {
  const { locale, t } = useLocale();
  const isSng = isSngFormat(activeTable.config.arenaFormat);
  const sngLevel = isSng
    ? getSngBlindLevel(activeTable.handNumber, activeTable.config.arenaFormat)
    : null;

  if (theaterMode) {
    return (
      <div className="border-b border-[#1B2823] bg-[#0A100E] shrink-0">
        <div className="flex items-center justify-between gap-1.5 lg:gap-3 px-2 py-1.5 lg:px-4 lg:py-2">
          {/* Left: Scrollable status, hero summary & desktop quick pills (never pushes Exit off-screen) */}
          <div className="relative min-w-0 flex-1">
            <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 lg:gap-2 overflow-x-auto pr-5 lg:pr-0">
              <span
                data-testid="arena-config-badge"
                className="px-2 py-1 text-[11px] lg:text-xs font-mono rounded-md bg-[#121D19] border border-[#253832] text-emerald-300 whitespace-nowrap shrink-0"
              >
                {sngLevel
                  ? `SNG Lv.${sngLevel.level} · ${sngStatus.aliveCount}/${activeTable.config.tableSize}`
                  : configBadgeText}
              </span>
              <span className="text-xs font-mono text-emerald-400 font-semibold whitespace-nowrap shrink-0">
                {statusText}
              </span>
              {heroMiniCardsNode}
              {heroStrengthPillNode}
              <span className="hidden lg:inline-flex shrink-0">{sessionPnlNode}</span>
              <span className="hidden xl:inline text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                {t('table.heroStack')}{' '}
                {formatChips(heroSeat.stackBb, chipDisplay, { compact: true })} ·{' '}
                {t('table.currentBet')}{' '}
                {formatChips(activeTable.currentBetBb, chipDisplay, { compact: true })}
              </span>

              {/* Desktop-only theater quick controls */}
              <div className="hidden lg:flex items-center gap-1.5 shrink-0 ml-1">
                {chipUnitToggleNode}
                {formatSwitcherNode}
                {difficultyPillNode}
                <button
                  type="button"
                  data-testid="theater-top-up"
                  onClick={onRebuy}
                  disabled={!canManualTopUp}
                  title={topUpDisabledReason}
                  className="min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-200 hover:bg-[#17231F] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden xl:inline">
                    {t('table.topUp')} {formatChips(activeTable.config.startingStackBb, chipDisplay)}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="toggle-blind-read"
                  onClick={onToggleBlindRead}
                  aria-pressed={activeTable.config.blindReadMode}
                  aria-label={
                    activeTable.config.blindReadMode
                      ? t('arena.revealStyles')
                      : t('arena.hideStyles')
                  }
                  className={`min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTable.config.blindReadMode
                      ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                      : 'bg-[#0E1513] border-[#1F2D28] text-slate-300 hover:text-white'
                  }`}
                >
                  {activeTable.config.blindReadMode ? (
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden xl:inline">
                    {activeTable.config.blindReadMode
                      ? t('arena.revealStyles')
                      : t('arena.hideStyles')}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="cycle-bot-speed"
                  onClick={onCycleBotSpeed}
                  title={t('arena.speedCycleTitle')}
                  aria-label={`${t('arena.botSpeed')}: ${botSpeedLabel}`}
                  className={`min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                    botSpeed === 'instant'
                      ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                      : botSpeed === 'fast'
                        ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                        : 'bg-[#0E1513] border-[#1F2D28] text-slate-400 hover:text-white'
                  }`}
                >
                  <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden xl:inline">{botSpeedLabel}</span>
                </button>
                <button
                  type="button"
                  data-testid="toggle-fast-fold"
                  onClick={onToggleFastFold}
                  aria-pressed={activeTable.config.fastFold}
                  aria-label={t('arena.fastFoldShort')}
                  className={`min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTable.config.fastFold
                      ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                      : 'bg-[#0E1513] border-[#1F2D28] text-slate-400 hover:text-white'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden xl:inline">{t('arena.fastFoldShort')}</span>
                </button>
              </div>
            </div>
            <div
              aria-hidden="true"
              className="lg:hidden pointer-events-none absolute inset-y-0 right-0 w-5 bg-gradient-to-l from-[#0A100E] to-transparent"
            />
          </div>

          {/* Right: Pinned Controls — HUD, Match, Prefs & Exit ALWAYS visible on mobile */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {isFlashback && (
              <>
                <button
                  type="button"
                  data-testid="theater-commit-flashback-btn"
                  onClick={onCommitFlashback}
                  className="min-h-[44px] lg:min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{t('arena.makeMainLine')}</span>
                </button>
                <button
                  type="button"
                  data-testid="theater-exit-flashback-btn"
                  onClick={onExitFlashback}
                  className="min-h-[44px] lg:min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-amber-400/20 border border-amber-400/50 text-amber-200 hover:bg-amber-400/30 inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>{t('arena.exitFlashback')}</span>
                </button>
              </>
            )}

            <button
              type="button"
              data-testid="theater-toggle-hud"
              aria-expanded={theaterHudOpen}
              aria-controls="theater-hud-drawer"
              aria-label={t('arena.toggleHudDrawer')}
              onClick={onToggleTheaterHud}
              className={`min-h-[44px] min-w-[44px] lg:min-h-[38px] lg:min-w-[38px] px-2 lg:px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                theaterHudOpen
                  ? 'bg-[#192823] border-emerald-500/50 text-white'
                  : 'bg-[#0E1513] border-[#1F2D28] text-slate-300 hover:text-white'
              }`}
            >
              {theaterHudOpen ? (
                <PanelRightClose className="w-4 h-4 lg:w-3.5 lg:h-3.5" aria-hidden="true" />
              ) : (
                <PanelRightOpen className="w-4 h-4 lg:w-3.5 lg:h-3.5" aria-hidden="true" />
              )}
              <span className="hidden md:inline">{t('arena.toggleHudDrawer')}</span>
            </button>

            <button
              type="button"
              data-testid="open-arena-setup"
              onClick={() => onOpenMatchSetup('format')}
              aria-label={t('arena.matchSetup')}
              className="min-h-[44px] min-w-[44px] lg:min-h-[38px] lg:min-w-[38px] px-2 lg:px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4 lg:w-3.5 lg:h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{t('arena.matchSetup')}</span>
            </button>

            <button
              type="button"
              data-testid="open-arena-prefs"
              onClick={onOpenPreferences}
              aria-label={t('arena.preferences')}
              className="min-h-[44px] min-w-[44px] lg:min-h-[38px] lg:min-w-[38px] px-2 lg:px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-200 hover:text-white hover:border-emerald-500/40 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings2 className="w-4 h-4 lg:w-3.5 lg:h-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">{t('arena.preferences')}</span>
            </button>

            <button
              type="button"
              data-testid="toggle-fullscreen-btn"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? t('arena.exitFullscreen') : t('arena.fullscreen')}
              className="hidden sm:inline-flex min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-200 hover:border-emerald-500/50 items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Expand className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">
                {isFullscreen ? t('arena.exitFullscreen') : t('arena.fullscreen')}
              </span>
            </button>

            <button
              type="button"
              data-testid="exit-theater-btn"
              onClick={onToggleTheater}
              aria-label={t('arena.exitTheater')}
              className="min-h-[44px] min-w-[44px] lg:min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#17231F] border border-[#293C35] text-slate-100 hover:bg-[#21332C] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Minimize2 className="w-4 h-4 lg:w-3.5 lg:h-3.5" aria-hidden="true" />
              <span className="hidden min-[390px]:inline">{t('arena.exitTheater')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5 sm:gap-2.5 border-b border-[#1F2D28] pb-2 sm:pb-3.5">
      {/* Row 1: Compact Mobile Match Pill + 3 Primary Triggers | Desktop Title + Primary Actions */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-3 min-w-0">
        {/* Left: Desktop Title + Tappable Match Setup Pill (flex-1 min-w-0 on mobile so zero overlap at 320px) */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
          <h1 className="hidden sm:block text-xl lg:text-2xl font-semibold text-white leading-tight whitespace-nowrap shrink-0">
            {t('table.title')}
          </h1>

          <button
            type="button"
            data-testid="open-arena-setup"
            onClick={() => onOpenMatchSetup('format')}
            aria-label={`${t('arena.matchSetup')}: ${configBadgeText}`}
            className="min-h-[44px] sm:min-h-[38px] min-w-0 flex-1 sm:flex-initial sm:max-w-[300px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#121D19] hover:bg-[#182722] border border-emerald-500/45 text-left inline-flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <SlidersHorizontal
                className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <span
                data-testid="arena-config-badge"
                className="text-xs font-mono font-semibold text-emerald-200 truncate"
              >
                {sngLevel
                  ? `SNG Lv.${sngLevel.level} · ${sngLevel.multiplier}x · ${sngStatus.aliveCount}/${activeTable.config.tableSize}`
                  : configBadgeText}
              </span>
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-emerald-400/80 shrink-0" aria-hidden="true" />
          </button>

          <p className="hidden xl:block text-xs text-slate-400 truncate">
            {locale === 'zh-CN'
              ? `${t('table.hand')} ${activeTable.handNumber} 手`
              : `${t('table.hand')} #${activeTable.handNumber}`}{' '}
            · {t('table.subtitleSuffix')}
          </p>
        </div>

        {/* Right: Challenges, Preferences & Theater Triggers (>=44x44px on mobile) */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            data-testid="open-arena-challenges"
            onClick={() => onOpenMatchSetup('challenges')}
            aria-label={`${t('arena.tabChallenges')} (${completedChallengeCount}/${totalChallengeCount})`}
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] px-2 sm:px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400/12 hover:bg-amber-400/20 border border-amber-400/40 text-amber-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trophy className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{t('arena.tabChallenges')}</span>
            <span className="font-mono text-[11px] tabular-nums">
              {completedChallengeCount}/{totalChallengeCount}
            </span>
          </button>

          <button
            type="button"
            data-testid="open-arena-prefs"
            onClick={onOpenPreferences}
            aria-label={t('arena.preferences')}
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] px-2 sm:px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0E1513] hover:bg-[#17231F] border border-[#243630] text-slate-200 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Settings2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{t('arena.preferences')}</span>
          </button>

          <button
            type="button"
            data-testid="enter-theater-btn"
            onClick={onToggleTheater}
            aria-label={t('arena.theaterMode')}
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] px-2 sm:px-3 py-1.5 text-xs font-medium rounded-lg bg-[#121D19] hover:bg-[#1D2D44] border border-emerald-500/40 text-emerald-300 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Maximize2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">{t('arena.theaterMode')}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Single-Row Scrollable Quick Strip (<sm) | Clean Desktop Quick-Action Toolbar (sm+) */}
      <div className="relative">
        <div className="no-scrollbar flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 overflow-x-auto sm:overflow-visible pr-6 sm:pr-0">
          {formatSwitcherNode}
          {difficultyPillNode}
          {sngLevel && (
            <button
              type="button"
              data-testid="arena-sng-badge"
              onClick={() => onOpenMatchSetup('format')}
              title={t('arena.matchSetup')}
              className="hidden sm:inline-flex min-h-[36px] items-center px-2.5 py-1 text-xs font-mono rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/45 text-amber-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              SNG Lv.{sngLevel.level} · {sngLevel.multiplier}x · {sngStatus.aliveCount}/
              {activeTable.config.tableSize}
            </button>
          )}
          <span className="hidden sm:inline-flex shrink-0">{sessionPnlNode}</span>

          {/* Consolidated 2D / 3D Switcher (single source of truth across mobile & desktop) */}
          <div
            role="group"
            data-testid="stage-view-toggle"
            aria-label={t('table.ariaVisualMode')}
            className="flex items-center gap-0.5 p-0 sm:p-0.5 bg-[#0E1513] border border-[#1F2D28] rounded-lg shrink-0"
          >
            <button
              type="button"
              data-testid="play-view-2d"
              aria-pressed={viewMode === '2d'}
              onClick={() => onChangeViewMode('2d')}
              className={`min-h-[44px] sm:min-h-[32px] min-w-[44px] sm:min-w-0 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === '2d'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="sm:hidden">2D</span>
              <span className="hidden sm:inline">{t('table.view2D')}</span>
            </button>
            <button
              type="button"
              data-testid="play-view-3d"
              aria-pressed={viewMode === '3d'}
              onClick={() => onChangeViewMode('3d')}
              className={`min-h-[44px] sm:min-h-[32px] min-w-[44px] sm:min-w-0 px-2.5 py-1 text-xs font-medium rounded-md inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === '3d'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Box className="w-3.5 h-3.5 hidden sm:inline" aria-hidden="true" />
              <span className="sm:hidden">3D</span>
              <span className="hidden sm:inline">{t('table.view3D')}</span>
            </button>
          </div>

          {/* Desktop-only Quick Controls (all available in Preferences Sheet on mobile) */}
          <div className="hidden sm:flex sm:flex-wrap items-center gap-2 sm:ml-auto">
            {chipUnitToggleNode}

            <button
              type="button"
              data-testid="toggle-blind-read"
              onClick={onToggleBlindRead}
              aria-pressed={activeTable.config.blindReadMode}
              className={`min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTable.config.blindReadMode
                  ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                  : 'bg-[#0E1513] border-[#1F2D28] text-slate-300 hover:text-white'
              }`}
            >
              {activeTable.config.blindReadMode ? (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {activeTable.config.blindReadMode
                  ? t('arena.revealStyles')
                  : t('arena.hideStyles')}
              </span>
            </button>

            <button
              type="button"
              data-testid="cycle-bot-speed"
              onClick={onCycleBotSpeed}
              title={t('arena.speedCycleTitle')}
              aria-label={`${t('arena.botSpeed')}: ${botSpeedLabel}`}
              className={`min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                botSpeed === 'instant'
                  ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                  : botSpeed === 'fast'
                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                    : 'bg-[#0E1513] border-[#1F2D28] text-slate-400 hover:text-white'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{botSpeedLabel}</span>
            </button>

            <button
              type="button"
              data-testid="toggle-fast-fold"
              onClick={onToggleFastFold}
              aria-pressed={activeTable.config.fastFold}
              className={`min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                activeTable.config.fastFold
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                  : 'bg-[#0E1513] border-[#1F2D28] text-slate-400 hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('arena.fastFoldShort')}</span>
            </button>

            <button
              type="button"
              onClick={onRebuy}
              disabled={!canManualTopUp}
              title={topUpDisabledReason}
              className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-200 hover:bg-[#17231F] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {t('table.topUp')} {formatChips(activeTable.config.startingStackBb, chipDisplay)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onUpdatePrefs({ fourColorDeck: !prefs.fourColorDeck })}
              aria-label={prefs.fourColorDeck ? t('common.fourColor') : t('common.twoColor')}
              className={`min-h-[36px] min-w-[36px] p-2 rounded-lg border inline-flex items-center justify-center cursor-pointer ${
                prefs.fourColorDeck
                  ? 'bg-[#172634] border-sky-500/40 text-sky-300'
                  : 'bg-[#0E1513] border-[#1F2D28] text-slate-400'
              }`}
            >
              <Palette className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
              aria-label={prefs.soundEnabled ? t('common.muteSound') : t('common.enableSound')}
              className="min-h-[36px] min-w-[36px] p-2 rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-300 hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              {prefs.soundEnabled ? (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Right-edge scroll cue on narrow mobile */}
        <div
          aria-hidden="true"
          className="sm:hidden pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-[#070B0A] to-transparent"
        />
      </div>
    </div>
  );
}
