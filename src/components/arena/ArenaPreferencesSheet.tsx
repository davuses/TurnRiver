import { useEffect, useRef, type ReactNode } from 'react';
import {
  Box,
  Calculator,
  Dices,
  DollarSign,
  Eye,
  EyeOff,
  Gauge,
  GraduationCap,
  Palette,
  RefreshCw,
  Settings2,
  Spade,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { CoachMode, UserPreferences } from '../../poker/types';
import { isSngFormat, type PokerTableState } from '../../poker/tableEngine';
import {
  formatChips,
  type ChipDisplayConfig,
  type ChipDisplayUnit,
} from '../../poker/currency';
import { useLocale } from '../../i18n/LocaleContext';
import type { TranslationKey } from '../../i18n/translations';

export interface ArenaPreferencesSheetProps {
  open: boolean;
  onClose: () => void;
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  activeTable: PokerTableState;
  chipDisplay: ChipDisplayConfig;
  onChangeChipUnit: (next: ChipDisplayUnit) => void;
  viewMode: '2d' | '3d';
  onChangeViewMode: (next: '2d' | '3d') => void;
  botSpeed: 'normal' | 'fast' | 'instant';
  onChangeBotSpeed: (next: 'normal' | 'fast' | 'instant') => void;
  onToggleBlindRead: () => void;
  onToggleFastFold: () => void;
  mathTutorEnabled: boolean;
  onToggleMathTutor: () => void;
  canManualTopUp: boolean;
  topUpDisabledReason?: string;
  onRebuy: () => void;
}

const COACH_MODES: CoachMode[] = ['off', 'after_hand', 'live'];
const BOT_SPEEDS: Array<'normal' | 'fast' | 'instant'> = ['normal', 'fast', 'instant'];

interface SwitchRowProps {
  testId?: string;
  checked: boolean;
  disabled?: boolean;
  onClick: () => void;
  icon: ReactNode;
  title: ReactNode;
  description: string;
  accent?: 'emerald' | 'amber' | 'sky';
}

function PreferenceSwitchRow({
  testId,
  checked,
  disabled = false,
  onClick,
  icon,
  title,
  description,
  accent = 'emerald',
}: SwitchRowProps) {
  const pillColor =
    accent === 'amber'
      ? checked
        ? 'bg-amber-400'
        : 'bg-[#21322C]'
      : accent === 'sky'
        ? checked
          ? 'bg-sky-400'
          : 'bg-[#21322C]'
        : checked
          ? 'bg-emerald-500'
          : 'bg-[#21322C]';

  const cardHighlight =
    checked && !disabled
      ? accent === 'amber'
        ? 'bg-amber-400/10 border-amber-400/45'
        : accent === 'sky'
          ? 'bg-sky-500/10 border-sky-400/45'
          : 'bg-emerald-500/10 border-emerald-400/45'
      : 'bg-[#111917] border-[#22332D] hover:border-slate-500';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked && !disabled}
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      className={`w-full min-h-[52px] flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${cardHighlight}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <span className="mt-0.5 shrink-0">{icon}</span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white leading-snug">{title}</p>
          <p className="text-[11px] text-slate-400 leading-snug mt-0.5">{description}</p>
        </div>
      </div>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${pillColor}`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked && !disabled ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

export function ArenaPreferencesSheet({
  open,
  onClose,
  prefs,
  onUpdatePrefs,
  activeTable,
  chipDisplay,
  onChangeChipUnit,
  viewMode,
  onChangeViewMode,
  botSpeed,
  onChangeBotSpeed,
  onToggleBlindRead,
  onToggleFastFold,
  mathTutorEnabled,
  onToggleMathTutor,
  canManualTopUp,
  topUpDisabledReason,
  onRebuy,
}: ArenaPreferencesSheetProps) {
  const { t } = useLocale();
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Native close event & Safari light-dismiss fallback for closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleNativeClose = () => {
      onClose();
    };
    dialog.addEventListener('close', handleNativeClose);

    const needsLightDismissFallback = !('closedBy' in HTMLDialogElement.prototype);
    if (!needsLightDismissFallback) {
      return () => {
        dialog.removeEventListener('close', handleNativeClose);
      };
    }

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [onClose]);

  const coachMode: CoachMode = prefs.coachMode ?? 'after_hand';
  const rngEnabled = Boolean(prefs.rngEnabled);
  const autoTopUp = Boolean(prefs.autoTopUp);
  const isSng = isSngFormat(activeTable.config.arenaFormat);
  const cardStyle = prefs.cardStyle ?? 'classic';

  return (
    <dialog
      ref={dialogRef}
      data-testid="arena-preferences-sheet"
      aria-labelledby="arena-prefs-title"
      {...({ closedby: 'any' } as Record<string, unknown>)}
      className="hidden open:flex flex-col fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none max-h-[88dvh] sm:inset-0 sm:m-auto sm:w-[min(92vw,28rem)] sm:max-h-[86dvh] bg-[#0E1513] text-[#F2F4F1] border border-[#243630] border-b-0 sm:border-b rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-2xl p-0 backdrop:bg-black/70 backdrop:backdrop-blur-[2px]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4 border-b border-[#1B2823] bg-[#0A100E] shrink-0">
        <div className="flex items-start gap-2.5 min-w-0">
          <Settings2 className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h1 id="arena-prefs-title" className="text-base font-semibold text-white leading-tight">
              {t('arena.preferences')}
            </h1>
            <p className="text-xs text-emerald-300/85 mt-0.5 leading-snug">
              {t('arena.preferencesSubtitle')}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="close-arena-prefs"
          onClick={onClose}
          aria-label={t('common.close')}
          className="min-h-[44px] min-w-[44px] -mr-1.5 -mt-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#17231F] inline-flex items-center justify-center cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Live Preference Groups */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4 space-y-5">
        {/* Group A: Coaching & Assists */}
        <section className="space-y-2.5" aria-labelledby="pref-group-coach">
          <h2
            id="pref-group-coach"
            className="text-[11px] font-mono font-semibold uppercase tracking-wider text-emerald-300/90"
          >
            {t('arena.prefGroupCoach')}
          </h2>

          {/* Coach Mode Segmented Control */}
          <fieldset className="border-0 p-3 m-0 rounded-xl bg-[#0A100E] border border-[#1F2D28]">
            <legend className="text-xs font-semibold text-slate-200 mb-2 inline-flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              {t('arena.coachMode')}
            </legend>
            <div className="grid grid-cols-3 gap-1.5">
              {COACH_MODES.map((mode) => {
                const active = coachMode === mode;
                const labelKey: TranslationKey =
                  mode === 'off'
                    ? 'arena.coachOff'
                    : mode === 'after_hand'
                      ? 'arena.coachAfter'
                      : 'arena.coachLive';
                return (
                  <button
                    key={mode}
                    type="button"
                    data-testid={`setup-coach-${mode}`}
                    aria-pressed={active}
                    onClick={() => onUpdatePrefs({ coachMode: mode })}
                    className={`min-h-[44px] px-2 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                        : 'bg-[#111917] border-[#22332D] text-slate-300 hover:text-white'
                    }`}
                  >
                    {t(labelKey)}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <PreferenceSwitchRow
            testId="pref-blind-read"
            checked={activeTable.config.blindReadMode}
            onClick={onToggleBlindRead}
            accent="amber"
            icon={
              activeTable.config.blindReadMode ? (
                <Eye className="w-4 h-4 text-amber-300" aria-hidden="true" />
              ) : (
                <EyeOff className="w-4 h-4 text-slate-400" aria-hidden="true" />
              )
            }
            title={t('arena.blindRead')}
            description={t('arena.blindReadDesc')}
          />

          <PreferenceSwitchRow
            testId="setup-rng-toggle"
            checked={rngEnabled}
            onClick={() => onUpdatePrefs({ rngEnabled: !rngEnabled })}
            accent="amber"
            icon={
              <Dices
                className={`w-4 h-4 ${rngEnabled ? 'text-amber-300' : 'text-slate-400'}`}
                aria-hidden="true"
              />
            }
            title={t('arena.rngToggle')}
            description={t('arena.rngDesc')}
          />

          <PreferenceSwitchRow
            testId="pref-math-tutor"
            checked={mathTutorEnabled}
            onClick={onToggleMathTutor}
            accent="sky"
            icon={
              <Calculator
                className={`w-4 h-4 ${mathTutorEnabled ? 'text-sky-300' : 'text-slate-400'}`}
                aria-hidden="true"
              />
            }
            title={t('arena.mathTutorToggle')}
            description={t('arena.mathTutorTitle')}
          />
        </section>

        {/* Group B: Table Display & Pace */}
        <section className="space-y-2.5 pt-1 border-t border-[#1B2823]" aria-labelledby="pref-group-table">
          <h2
            id="pref-group-table"
            className="text-[11px] font-mono font-semibold uppercase tracking-wider text-emerald-300/90 pt-2"
          >
            {t('arena.prefGroupTable')}
          </h2>

          {/* View Mode & Chip Unit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <fieldset className="border-0 p-3 m-0 rounded-xl bg-[#0A100E] border border-[#1F2D28]">
              <legend className="text-xs font-semibold text-slate-200 mb-2 inline-flex items-center gap-1.5">
                <Box className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                {t('table.ariaVisualMode')}
              </legend>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="pref-view-2d"
                  aria-pressed={viewMode === '2d'}
                  onClick={() => onChangeViewMode('2d')}
                  className={`min-h-[44px] px-2 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    viewMode === '2d'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-[#111917] border-[#22332D] text-slate-300 hover:text-white'
                  }`}
                >
                  {t('table.view2D')}
                </button>
                <button
                  type="button"
                  data-testid="pref-view-3d"
                  aria-pressed={viewMode === '3d'}
                  onClick={() => onChangeViewMode('3d')}
                  className={`min-h-[44px] px-2 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    viewMode === '3d'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-[#111917] border-[#22332D] text-slate-300 hover:text-white'
                  }`}
                >
                  {t('table.view3D')}
                </button>
              </div>
            </fieldset>

            <fieldset className="border-0 p-3 m-0 rounded-xl bg-[#0A100E] border border-[#1F2D28]">
              <legend className="text-xs font-semibold text-slate-200 mb-2 inline-flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                {t('arena.chipUnit')}
              </legend>
              <div className="grid grid-cols-2 gap-1.5">
                {(['bb', 'usd'] as ChipDisplayUnit[]).map((unit) => {
                  const active = chipDisplay.unit === unit;
                  return (
                    <button
                      key={unit}
                      type="button"
                      data-testid={`setup-unit-${unit}`}
                      aria-pressed={active}
                      onClick={() => onChangeChipUnit(unit)}
                      className={`min-h-[44px] px-2 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-[#111917] border-[#22332D] text-slate-300 hover:text-white'
                      }`}
                    >
                      {unit === 'bb' ? t('arena.unitBb') : t('arena.unitUsd')}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>

          {/* Bot Pace */}
          <fieldset className="border-0 p-3 m-0 rounded-xl bg-[#0A100E] border border-[#1F2D28]">
            <legend className="text-xs font-semibold text-slate-200 mb-2 inline-flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              {t('arena.botSpeed')}
            </legend>
            <div className="grid grid-cols-3 gap-1.5">
              {BOT_SPEEDS.map((spd) => {
                const active = botSpeed === spd;
                const labelKey: TranslationKey =
                  spd === 'instant'
                    ? 'arena.speedInstant'
                    : spd === 'fast'
                      ? 'arena.speedFast'
                      : 'arena.speedNormal';
                return (
                  <button
                    key={spd}
                    type="button"
                    data-testid={`pref-speed-${spd}`}
                    aria-pressed={active}
                    onClick={() => onChangeBotSpeed(spd)}
                    className={`min-h-[44px] px-2 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? spd === 'instant'
                          ? 'bg-amber-400/20 border-amber-400 text-amber-200 font-semibold'
                          : 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                        : 'bg-[#111917] border-[#22332D] text-slate-300 hover:text-white'
                    }`}
                  >
                    {t(labelKey)}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 3D Card Style (only when 3D view is active) */}
          {viewMode === '3d' && (
            <fieldset className="border-0 p-3 m-0 rounded-xl bg-[#0A100E] border border-[#1F2D28]">
              <legend className="text-xs font-semibold text-slate-200 mb-2 inline-flex items-center gap-1.5">
                <Spade className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                {t('arena.cardFaceStyle')}
              </legend>
              <div className="grid grid-cols-2 gap-1.5">
                {(['classic', 'jumbo'] as const).map((styleId) => {
                  const active = cardStyle === styleId;
                  return (
                    <button
                      key={styleId}
                      type="button"
                      data-testid={`pref-card-style-${styleId}`}
                      aria-pressed={active}
                      onClick={() => onUpdatePrefs({ cardStyle: styleId })}
                      className={`min-h-[44px] px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-400/20 border-amber-400 text-amber-200 font-semibold'
                          : 'bg-[#111917] border-[#22332D] text-slate-300 hover:text-white'
                      }`}
                    >
                      {styleId === 'jumbo' ? t('studio3d.cardJumbo') : t('studio3d.cardClassic')}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {/* Fast-Fold */}
          <PreferenceSwitchRow
            testId="pref-fast-fold"
            checked={activeTable.config.fastFold}
            onClick={onToggleFastFold}
            accent="emerald"
            icon={
              <Zap
                className={`w-4 h-4 ${
                  activeTable.config.fastFold ? 'text-emerald-300' : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
            }
            title={t('arena.fastFold')}
            description={t('arena.fastFoldDesc')}
          />

          {/* Auto Top-Up + Manual Top-Up */}
          <div className="space-y-2">
            <PreferenceSwitchRow
              testId="setup-auto-top-up"
              checked={autoTopUp}
              disabled={isSng}
              onClick={() => onUpdatePrefs({ autoTopUp: !autoTopUp })}
              accent="sky"
              icon={
                <RefreshCw
                  className={`w-4 h-4 ${!isSng && autoTopUp ? 'text-sky-300' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
              }
              title={
                <>
                  {t('arena.autoTopUp')}
                  {isSng && (
                    <span className="ml-1.5 text-[10px] font-normal text-amber-300/80">
                      ({t('arena.cashOnlyNote')})
                    </span>
                  )}
                </>
              }
              description={t('arena.autoTopUpDesc')}
            />
            <button
              type="button"
              data-testid="pref-manual-top-up"
              disabled={!canManualTopUp}
              title={topUpDisabledReason}
              onClick={onRebuy}
              className="w-full min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#141E1B] hover:bg-[#1F2F29] border border-[#283B34] text-slate-200 disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {t('table.topUp')} {formatChips(activeTable.config.startingStackBb, chipDisplay)}
              </span>
            </button>
          </div>

          {/* 4-Color Deck & Audio */}
          <PreferenceSwitchRow
            testId="pref-four-color"
            checked={prefs.fourColorDeck}
            onClick={() => onUpdatePrefs({ fourColorDeck: !prefs.fourColorDeck })}
            accent="sky"
            icon={
              <Palette
                className={`w-4 h-4 ${prefs.fourColorDeck ? 'text-sky-300' : 'text-slate-400'}`}
                aria-hidden="true"
              />
            }
            title={t('arena.fourColorDeck')}
            description={t('arena.fourColorDeckDesc')}
          />

          <PreferenceSwitchRow
            testId="pref-sound-enabled"
            checked={prefs.soundEnabled}
            onClick={() => onUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
            accent="emerald"
            icon={
              prefs.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" aria-hidden="true" />
              )
            }
            title={t('arena.soundEffects')}
            description={t('arena.soundEffectsDesc')}
          />
        </section>
      </div>

      {/* Sticky Footer */}
      <div className="flex items-center justify-end px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3.5 border-t border-[#1B2823] bg-[#0A100E] shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] px-5 py-2 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer"
        >
          {t('common.close')}
        </button>
      </div>
    </dialog>
  );
}
