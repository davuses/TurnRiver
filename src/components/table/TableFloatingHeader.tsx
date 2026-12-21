import type { ReactNode } from 'react';
import {
  ArrowLeft,
  Box,
  ChevronDown,
  Expand,
  HelpCircle,
  Layers,
  Palette,
  Shrink,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useLocale } from '../../i18n/LocaleContext';

export interface TableFloatingHeaderProps {
  onBackToLobby?: () => void;
  switcherLabel: string;
  switcherSubLabel?: string;
  onOpenSwitcher?: () => void;
  hideStaticPillOnMobile?: boolean;
  tableViewMode: '2d' | '3d';
  onSetTableViewMode: (mode: '2d' | '3d') => void;
  onOpenSettings?: () => void;
  hasCustomSettings?: boolean;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  fourColorDeck?: boolean;
  onToggleFourColor?: () => void;
  onOpenTerms?: () => void;
  canUseFullscreen?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  centerBadge?: ReactNode;
  extraRight?: ReactNode;
}

export function TableFloatingHeader({
  onBackToLobby,
  switcherLabel,
  switcherSubLabel,
  onOpenSwitcher,
  hideStaticPillOnMobile = false,
  tableViewMode,
  onSetTableViewMode,
  onOpenSettings,
  hasCustomSettings = false,
  soundEnabled = true,
  onToggleSound,
  fourColorDeck = false,
  onToggleFourColor,
  onOpenTerms,
  canUseFullscreen = false,
  isFullscreen = false,
  onToggleFullscreen,
  centerBadge,
  extraRight,
}: TableFloatingHeaderProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  return (
    <div
      data-testid="table-floating-header"
      className="relative z-30 w-full shrink-0 px-1.5 sm:px-3.5 py-1.5 sm:py-2 flex items-center justify-between gap-1 sm:gap-2.5 pointer-events-none"
    >
      {/* Left Cluster: Back to Lobby + Table / Venue Switcher Pill */}
      <div
        className={`${
          !onBackToLobby && !onOpenSwitcher && hideStaticPillOnMobile ? 'hidden sm:flex' : 'flex'
        } items-center gap-1 sm:gap-2 min-w-0 flex-1 pointer-events-auto`}
      >
        {onBackToLobby && (
          <button
            type="button"
            data-testid="table-back-lobby"
            onClick={onBackToLobby}
            title={isZh ? '返回大厅' : 'Back to Lobby'}
            aria-label={isZh ? '返回大厅' : 'Back to Lobby'}
            className="club-pill min-h-[44px] min-w-[44px] px-2 sm:px-2.5 rounded-xl text-[#F5EFE6] hover:border-[#D9B36C]/55 hover:text-[#E7C787] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline text-xs font-semibold whitespace-nowrap">
              {isZh ? '大厅' : 'Lobby'}
            </span>
          </button>
        )}

        {onOpenSwitcher ? (
          <button
            type="button"
            data-testid="table-switcher-trigger"
            onClick={onOpenSwitcher}
            title={isZh ? '切换场馆与牌局模式' : 'Switch venue & game mode'}
            className="club-pill min-h-[44px] min-w-[44px] max-w-full px-2 sm:px-3.5 py-1 rounded-xl text-left inline-flex items-center gap-1 sm:gap-2 cursor-pointer transition-colors hover:border-[#D9B36C]/55 overflow-hidden"
          >
            <div className="min-w-0 flex flex-col justify-center">
              <span className="text-xs sm:text-[13px] font-bold text-[#F5EFE6] truncate leading-tight">
                {switcherLabel}
              </span>
              {switcherSubLabel && (
                <span className="hidden sm:block text-[11px] text-[#B8ABA0] truncate leading-tight">
                  {switcherSubLabel}
                </span>
              )}
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
          </button>
        ) : (
          <div
            className={`club-pill min-h-[40px] max-w-full px-2.5 sm:px-3.5 py-1 rounded-xl ${
              hideStaticPillOnMobile ? 'hidden sm:inline-flex' : 'inline-flex'
            } items-center gap-2 overflow-hidden`}
          >
            <div className="min-w-0 flex flex-col justify-center">
              <span className="text-xs sm:text-[13px] font-bold text-[#F5EFE6] truncate leading-tight">
                {switcherLabel}
              </span>
              {switcherSubLabel && (
                <span className="hidden sm:block text-[11px] text-[#B8ABA0] truncate leading-tight">
                  {switcherSubLabel}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Optional Center Badge (e.g., Match Pill or Friends Room Code / Timer) */}
      {centerBadge && (
        <div className="flex items-center justify-center min-w-0 shrink pointer-events-auto">
          {centerBadge}
        </div>
      )}

      {/* Right Cluster: 2D/3D Segmented Toggle + Utility Controls + Settings */}
      <div className="flex items-center justify-end gap-1 sm:gap-2 shrink-0 pointer-events-auto">
        {extraRight}

        {/* Secondary Desktop / Tablet Utilities (hidden on < sm/md so 390px mobile stays crisp) */}
        {onToggleFourColor && (
          <button
            type="button"
            onClick={onToggleFourColor}
            aria-pressed={fourColorDeck}
            title={isZh ? '切换四色牌面' : 'Toggle 4-color deck'}
            aria-label={isZh ? '切换四色牌面' : 'Toggle 4-color deck'}
            className={`hidden md:inline-flex min-h-[44px] min-w-[44px] px-2.5 rounded-xl border text-xs font-semibold items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              fourColorDeck
                ? 'bg-[#0F4D3A]/85 border-[#2EB886]/55 text-[#A7F3D0]'
                : 'club-pill text-[#B8ABA0] hover:text-[#F5EFE6] hover:border-[#D9B36C]/50'
            }`}
          >
            <Palette className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden xl:inline">{isZh ? '四色牌' : '4-Color'}</span>
          </button>
        )}

        {onToggleSound && (
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            title={
              soundEnabled
                ? isZh
                  ? '静音音效'
                  : 'Mute sound'
                : isZh
                  ? '开启音效'
                  : 'Enable sound'
            }
            aria-label={
              soundEnabled
                ? isZh
                  ? '静音音效'
                  : 'Mute sound'
                : isZh
                  ? '开启音效'
                  : 'Enable sound'
            }
            className="hidden sm:inline-flex club-pill min-h-[44px] min-w-[44px] rounded-xl text-[#F5EFE6] hover:border-[#D9B36C]/55 items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#B8ABA0]" aria-hidden="true" />
            )}
          </button>
        )}

        {onOpenTerms && (
          <button
            type="button"
            onClick={onOpenTerms}
            title={isZh ? '术语速查' : 'Poker words glossary'}
            aria-label={isZh ? '术语速查' : 'Poker words glossary'}
            className="hidden md:inline-flex club-pill min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-xs font-semibold text-[#E7C787] hover:border-[#D9B36C]/60 items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden xl:inline">{isZh ? '术语速查' : 'Words'}</span>
          </button>
        )}

        {canUseFullscreen && onToggleFullscreen && (
          <button
            type="button"
            data-testid="toggle-fullscreen-mode"
            onClick={onToggleFullscreen}
            aria-pressed={isFullscreen}
            title={
              isFullscreen
                ? isZh
                  ? '退出全屏'
                  : 'Exit fullscreen'
                : isZh
                  ? '浏览器全屏'
                  : 'Browser fullscreen'
            }
            aria-label={
              isFullscreen
                ? isZh
                  ? '退出全屏'
                  : 'Exit fullscreen'
                : isZh
                  ? '浏览器全屏'
                  : 'Browser fullscreen'
            }
            className="hidden sm:inline-flex club-pill min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-[#F5EFE6] hover:border-[#D9B36C]/55 items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            {isFullscreen ? (
              <Shrink className="w-3.5 h-3.5 shrink-0 text-[#D9B36C]" aria-hidden="true" />
            ) : (
              <Expand className="w-3.5 h-3.5 shrink-0 text-[#D9B36C]" aria-hidden="true" />
            )}
            <span className="hidden lg:inline">
              {isFullscreen ? (isZh ? '窗口' : 'Windowed') : isZh ? '全屏' : 'Fullscreen'}
            </span>
          </button>
        )}

        {/* 2D / 3D Segmented Toggle */}
        <div
          role="group"
          aria-label={isZh ? '牌桌视角切换' : 'Table view mode'}
          className="club-pill p-0.5 rounded-xl inline-flex items-center gap-0.5 shrink-0"
        >
          <button
            type="button"
            data-testid="toggle-view-2d"
            aria-pressed={tableViewMode === '2d'}
            onClick={() => onSetTableViewMode('2d')}
            className={`min-h-[44px] min-w-[44px] px-1.5 sm:px-2.5 rounded-[10px] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
              tableViewMode === '2d'
                ? 'bg-[#D9B36C] text-[#14100C] shadow-sm'
                : 'text-[#B8ABA0] hover:text-[#F5EFE6]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 hidden sm:block shrink-0" aria-hidden="true" />
            <span>2D</span>
          </button>
          <button
            type="button"
            data-testid="toggle-view-3d"
            aria-pressed={tableViewMode === '3d'}
            onClick={() => onSetTableViewMode('3d')}
            className={`min-h-[44px] min-w-[44px] px-1.5 sm:px-2.5 rounded-[10px] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
              tableViewMode === '3d'
                ? 'bg-[#D9B36C] text-[#14100C] shadow-sm'
                : 'text-[#B8ABA0] hover:text-[#F5EFE6]'
            }`}
          >
            <Box className="w-3.5 h-3.5 hidden sm:block shrink-0" aria-hidden="true" />
            <span>3D</span>
          </button>
        </div>

        {/* Settings Trigger */}
        {onOpenSettings && (
          <button
            type="button"
            data-testid="open-table-settings"
            onClick={onOpenSettings}
            title={isZh ? '牌桌与电脑设置' : 'Table & bot settings'}
            aria-label={isZh ? '牌桌与电脑设置' : 'Table & bot settings'}
            className={`relative min-h-[44px] min-w-[44px] px-2 sm:px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              hasCustomSettings
                ? 'bg-[#D9B36C]/18 border-[#D9B36C]/60 text-[#E7C787] backdrop-blur-md'
                : 'club-pill text-[#F5EFE6] hover:border-[#D9B36C]/55 hover:text-[#E7C787]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">{isZh ? '设置' : 'Settings'}</span>
            {hasCustomSettings && (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[#D9B36C] shrink-0"
              />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
