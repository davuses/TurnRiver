import type { ReactNode } from 'react';
import {
  Box,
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

export interface ArenaStageHeaderProps {
  theaterMode: boolean;
  theaterHudOpen: boolean;
  onToggleTheaterHud: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onToggleTheater: () => void;
  optionsOpen: boolean;
  onToggleOptions: () => void;
  activeTable: PokerTableState;
  heroSeat: TableSeat;
  sngStatus: ReturnType<typeof getSngTournamentStatus>;
  configBadgeText: string;
  statusText: string;
  chipDisplay: ChipDisplayConfig;
  isFlashback: boolean;
  onExitFlashback: () => void;
  onCommitFlashback: () => void;
  onOpenSetup: () => void;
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
  optionsOpen,
  onToggleOptions,
  activeTable,
  heroSeat,
  sngStatus,
  configBadgeText,
  statusText,
  chipDisplay,
  isFlashback,
  onExitFlashback,
  onCommitFlashback,
  onOpenSetup,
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

  if (theaterMode) {
    return (
      <div className="relative border-b border-[#1B2823] bg-[#0A100E] shrink-0">
        <div className="no-scrollbar flex flex-nowrap lg:flex-wrap items-center justify-between gap-2 lg:gap-2.5 px-2.5 py-1.5 pr-8 lg:px-4 lg:py-2.5 lg:pr-4 overflow-x-auto lg:overflow-visible">
          <div className="flex flex-nowrap lg:flex-wrap items-center gap-1.5 lg:gap-2.5 shrink-0">
            <span
              data-testid="arena-config-badge"
              className="px-2 py-0.5 text-[11px] lg:text-xs font-mono rounded-md bg-[#121D19] border border-[#253832] text-emerald-300 whitespace-nowrap shrink-0"
            >
              {configBadgeText}
            </span>
            <span className="text-xs font-mono text-emerald-400 font-semibold whitespace-nowrap shrink-0">
              {statusText}
            </span>
            {heroMiniCardsNode}
            {heroStrengthPillNode}
            {sessionPnlNode}
            <span className="hidden lg:inline text-xs font-mono tabular-nums text-slate-400">
              {t('table.heroStack')}{' '}
              {formatChips(heroSeat.stackBb, chipDisplay, { compact: true })} ·{' '}
              {t('table.currentBet')}{' '}
              {formatChips(activeTable.currentBetBb, chipDisplay, { compact: true })}
            </span>
          </div>

          <div className="flex flex-nowrap lg:flex-wrap items-center gap-1.5 lg:gap-2 shrink-0">
            {isFlashback && (
              <>
                <button
                  type="button"
                  data-testid="theater-commit-flashback-btn"
                  onClick={onCommitFlashback}
                  className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('arena.makeMainLine')}</span>
                </button>
                <button
                  type="button"
                  data-testid="theater-exit-flashback-btn"
                  onClick={onExitFlashback}
                  className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-amber-400/20 border border-amber-400/50 text-amber-200 hover:bg-amber-400/30 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>{t('arena.exitFlashback')}</span>
                </button>
              </>
            )}
            {chipUnitToggleNode}

            <button
              type="button"
              data-testid="theater-top-up"
              onClick={onRebuy}
              disabled={!canManualTopUp}
              title={topUpDisabledReason}
              className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-200 hover:bg-[#17231F] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">
                {t('table.topUp')} {formatChips(activeTable.config.startingStackBb, chipDisplay)}
              </span>
            </button>

            <button
              type="button"
              data-testid="theater-toggle-hud"
              aria-expanded={theaterHudOpen}
              aria-controls="theater-hud-drawer"
              onClick={onToggleTheaterHud}
              className={`min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                theaterHudOpen
                  ? 'bg-[#192823] border-emerald-500/50 text-white'
                  : 'bg-[#0E1513] border-[#1F2D28] text-slate-300 hover:text-white'
              }`}
            >
              {theaterHudOpen ? (
                <PanelRightClose className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <PanelRightOpen className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{t('arena.toggleHudDrawer')}</span>
            </button>

            <button
              type="button"
              data-testid="open-arena-setup"
              onClick={onOpenSetup}
              aria-label={t('arena.configure')}
              className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('arena.configure')}</span>
            </button>

            {formatSwitcherNode}
            {difficultyPillNode}

            <button
              type="button"
              data-testid="toggle-blind-read"
              onClick={onToggleBlindRead}
              aria-pressed={activeTable.config.blindReadMode}
              aria-label={
                activeTable.config.blindReadMode ? t('arena.revealStyles') : t('arena.hideStyles')
              }
              className={`min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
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
              <span className="hidden md:inline">
                {activeTable.config.blindReadMode ? t('arena.revealStyles') : t('arena.hideStyles')}
              </span>
            </button>

            <button
              type="button"
              data-testid="cycle-bot-speed"
              onClick={onCycleBotSpeed}
              title={t('arena.speedCycleTitle')}
              aria-label={`${t('arena.botSpeed')}: ${botSpeedLabel}`}
              className={`min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                botSpeed === 'instant'
                  ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                  : botSpeed === 'fast'
                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                    : 'bg-[#0E1513] border-[#1F2D28] text-slate-400 hover:text-white'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{botSpeedLabel}</span>
            </button>

            <button
              type="button"
              data-testid="toggle-fast-fold"
              onClick={onToggleFastFold}
              aria-pressed={activeTable.config.fastFold}
              aria-label={t('arena.fastFoldShort')}
              className={`min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                activeTable.config.fastFold
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                  : 'bg-[#0E1513] border-[#1F2D28] text-slate-400 hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{t('arena.fastFoldShort')}</span>
            </button>

            <button
              type="button"
              data-testid="toggle-fullscreen-btn"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? t('arena.exitFullscreen') : t('arena.fullscreen')}
              className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-200 hover:border-emerald-500/50 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Expand className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {isFullscreen ? t('arena.exitFullscreen') : t('arena.fullscreen')}
              </span>
            </button>

            <button
              type="button"
              data-testid="exit-theater-btn"
              onClick={onToggleTheater}
              className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#17231F] border border-[#293C35] text-slate-100 hover:bg-[#21332C] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('arena.exitTheater')}</span>
            </button>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="lg:hidden pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#0A100E] via-[#0A100E]/80 to-transparent"
        />
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2.5 sm:gap-3 border-b border-[#1F2D28] pb-3 sm:pb-4">
      <div className="space-y-1.5 min-w-0 flex-1 sm:flex-none">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-base sm:text-2xl font-semibold text-white leading-tight">
            {t('table.title')}
          </h1>
          <span
            data-testid="arena-config-badge"
            className="inline-block max-w-full truncate px-2 sm:px-2.5 py-0.5 text-[11px] sm:text-xs font-mono rounded-md bg-[#121D19] border border-[#253832] text-emerald-300 whitespace-nowrap"
          >
            {configBadgeText}
          </span>
          {formatSwitcherNode}
          {difficultyPillNode}
          {isSngFormat(activeTable.config.arenaFormat) &&
            (() => {
              const lvl = getSngBlindLevel(
                activeTable.handNumber,
                activeTable.config.arenaFormat
              );
              return (
                <button
                  type="button"
                  data-testid="arena-sng-badge"
                  onClick={onOpenSetup}
                  title={t('arena.configure')}
                  className="px-2 py-0.5 text-xs font-mono rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/45 text-amber-200 cursor-pointer whitespace-nowrap"
                >
                  SNG Lv.{lvl.level} · {lvl.multiplier}x · {sngStatus.aliveCount}/
                  {activeTable.config.tableSize}
                </button>
              );
            })()}
          {sessionPnlNode}
        </div>
        <p className="hidden sm:block text-xs text-slate-400">
          {locale === 'zh-CN'
            ? `${t('table.hand')} ${activeTable.handNumber} 手`
            : `${t('table.hand')} #${activeTable.handNumber}`}{' '}
          · {t('table.subtitleSuffix')}
        </p>
      </div>

      {/* <640px: primary buttons join the title row and secondary controls collapse into a strip */}
      <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
        {/* Open Configure Arena Modal */}
        <button
          type="button"
          data-testid="open-arena-setup"
          onClick={onOpenSetup}
          aria-label={t('arena.configure')}
          className="min-h-[38px] min-w-[38px] px-2.5 sm:px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{t('arena.configure')}</span>
        </button>

        {/* Theater / Fullscreen Mode Button */}
        <button
          type="button"
          data-testid="enter-theater-btn"
          onClick={onToggleTheater}
          aria-label={t('arena.theaterMode')}
          className="min-h-[38px] min-w-[38px] px-2.5 sm:px-3 py-2 text-xs font-medium rounded-lg bg-[#121D19] hover:bg-[#1D2D44] border border-emerald-500/40 text-emerald-300 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{t('arena.theaterMode')}</span>
        </button>

        {/* Compact Options toggle (hidden on sm+, where the strip is always visible) */}
        <button
          type="button"
          data-testid="toggle-arena-options"
          onClick={onToggleOptions}
          aria-expanded={optionsOpen}
          aria-controls="arena-options-strip"
          aria-label={t('arena.optionsAria')}
          className={`sm:hidden min-h-[38px] min-w-[38px] px-2.5 py-2 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
            optionsOpen
              ? 'bg-[#192823] border-emerald-500/50 text-white'
              : 'bg-[#0E1513] border-[#1F2D28] text-slate-300'
          }`}
        >
          <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('arena.optionsToggle')}</span>
        </button>

        <div
          id="arena-options-strip"
          className={`${optionsOpen ? 'flex' : 'hidden'} w-full basis-full flex-wrap items-center gap-2 sm:contents`}
        >
          {/* Quick Live BB / $ Chip Unit Toggle */}
          {chipUnitToggleNode}

          {/* Blind Read Quick Toggle */}
          <button
            type="button"
            data-testid="toggle-blind-read"
            onClick={onToggleBlindRead}
            aria-pressed={activeTable.config.blindReadMode}
            className={`px-3 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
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
              {activeTable.config.blindReadMode ? t('arena.revealStyles') : t('arena.hideStyles')}
            </span>
          </button>

          {/* Bot Pace Quick Cycle (Normal / Fast / Instant) */}
          <button
            type="button"
            data-testid="cycle-bot-speed"
            onClick={onCycleBotSpeed}
            title={t('arena.speedCycleTitle')}
            aria-label={`${t('arena.botSpeed')}: ${botSpeedLabel}`}
            className={`px-2.5 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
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

          {/* Fast-Fold Quick Toggle */}
          <button
            type="button"
            data-testid="toggle-fast-fold"
            onClick={onToggleFastFold}
            aria-pressed={activeTable.config.fastFold}
            className={`px-2.5 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              activeTable.config.fastFold
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                : 'bg-[#0E1513] border-[#1F2D28] text-slate-400 hover:text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('arena.fastFoldShort')}</span>
          </button>

          {/* 3D / 2D Switcher */}
          <div
            role="group"
            aria-label={t('table.ariaVisualMode')}
            className="flex items-center gap-1 p-1 bg-[#0E1513] border border-[#1F2D28] rounded-lg"
          >
            <button
              type="button"
              data-testid="play-view-3d"
              onClick={() => onChangeViewMode('3d')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === '3d'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Box className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('table.view3D')}</span>
            </button>
            <button
              type="button"
              data-testid="play-view-2d"
              onClick={() => onChangeViewMode('2d')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === '2d'
                  ? 'bg-[#1E2E28] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t('table.view2D')}
            </button>
          </div>

          <button
            type="button"
            onClick={onRebuy}
            disabled={!canManualTopUp}
            title={topUpDisabledReason}
            className="px-2.5 py-2 text-xs font-medium rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-200 hover:bg-[#17231F] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
            className={`min-h-[38px] min-w-[38px] p-2 rounded-lg border inline-flex items-center justify-center cursor-pointer ${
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
            className="min-h-[38px] min-w-[38px] p-2 rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-300 hover:text-white inline-flex items-center justify-center cursor-pointer"
          >
            {prefs.soundEnabled ? (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-500" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
