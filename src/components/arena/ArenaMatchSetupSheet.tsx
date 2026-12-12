import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  Bot,
  ChevronDown,
  Layers,
  Play,
  SlidersHorizontal,
  Split,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  ALL_BOT_ARCHETYPES,
  buildPresetConfig,
  isSngFormat,
  POSITIONS_BY_SIZE,
  resizeConfigArchetypes,
  type ArenaConfig,
  type ArenaFormat,
  type ArenaSize,
  type BotArchetype,
  type BotDifficulty,
  type HeroPositionLock,
  type PoolPresetId,
} from '../../poker/tableEngine';
import type { UserPreferences } from '../../poker/types';
import { ARENA_CHALLENGES, type ArenaChallengeSpec } from '../../poker/arenaChallenges';
import {
  CASH_STAKES_LIST,
  DEFAULT_CHIP_DISPLAY,
  formatChips,
  getCashStakes,
  type CashStakesId,
  type ChipDisplayConfig,
} from '../../poker/currency';
import type { SessionChallengeItem } from './SessionGraphSvg';
import { useLocale } from '../../i18n/LocaleContext';
import { translateArchetype, type TranslationKey } from '../../i18n/translations';

export type MatchSetupTab = 'format' | 'opponents' | 'challenges';

export interface ArenaMatchSetupSheetProps {
  open: boolean;
  initialTab?: MatchSetupTab;
  config: ArenaConfig;
  chipDisplay?: ChipDisplayConfig;
  sngWins?: number;
  sngPlayed?: number;
  completedChallengeIds?: string[];
  sessionChallenges?: SessionChallengeItem[];
  onSelectChallenge?: (spec: ArenaChallengeSpec) => void;
  onClose: () => void;
  onApply: (next: ArenaConfig, prefsPatch?: Partial<UserPreferences>) => void;
}

const PRESET_LIST: Exclude<PoolPresetId, 'custom'>[] = [
  'mixed',
  'microstakes',
  'reg_wars',
  'lag_chaos',
  'heads_up',
];

const TABLE_SIZES: ArenaSize[] = [2, 3, 4, 6];
const STACK_OPTIONS: (50 | 100 | 200)[] = [50, 100, 200];
const ANTE_OPTIONS: (0 | 0.1 | 0.25)[] = [0, 0.1, 0.25];
const TAB_ORDER: MatchSetupTab[] = ['format', 'opponents', 'challenges'];

function normalizeDraftConfig(config: ArenaConfig): ArenaConfig {
  return {
    ...config,
    botArchetypes: [...config.botArchetypes],
    anteBb: config.anteBb ?? 0,
    straddleEnabled: Boolean(config.straddleEnabled),
    runItTwiceEnabled: Boolean(config.runItTwiceEnabled),
  };
}

export function ArenaMatchSetupSheet({
  open,
  initialTab = 'format',
  config,
  chipDisplay = DEFAULT_CHIP_DISPLAY,
  sngWins = 0,
  sngPlayed = 0,
  completedChallengeIds = [],
  sessionChallenges,
  onSelectChallenge,
  onClose,
  onApply,
}: ArenaMatchSetupSheetProps) {
  const { locale, t } = useLocale();
  const [activeTab, setActiveTab] = useState<MatchSetupTab>(initialTab);
  const [draft, setDraft] = useState<ArenaConfig>(() => normalizeDraftConfig(config));
  const [draftStakesId, setDraftStakesId] = useState<CashStakesId>(chipDisplay.stakesId);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const tabRefs = useRef<Partial<Record<MatchSetupTab, HTMLButtonElement | null>>>({});

  // Sync draft & requested tab whenever sheet opens
  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setDraft(normalizeDraftConfig(config));
      setDraftStakesId(chipDisplay.stakesId);
    }
  }, [open, initialTab, config, chipDisplay.stakesId]);

  // Sync native <dialog> top-layer modal state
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

  const draftDisplay: ChipDisplayConfig = {
    unit: chipDisplay.unit,
    stakesId: draftStakesId,
  };

  const availableLocks: HeroPositionLock[] = ['ROTATE', 'BTN', 'BB', 'CO'].filter(
    (loc): loc is HeroPositionLock =>
      loc === 'ROTATE' || POSITIONS_BY_SIZE[draft.tableSize].includes(loc as 'BTN' | 'BB' | 'CO')
  );

  const isSngDraft = isSngFormat(draft.arenaFormat);
  const activeAnte = draft.anteBb ?? 0;

  const handleSelectSize = (size: ArenaSize) => {
    const nextArchetypes = resizeConfigArchetypes(draft.botArchetypes, size);
    const validLock: HeroPositionLock =
      !isSngDraft &&
      draft.heroPositionLock !== 'ROTATE' &&
      POSITIONS_BY_SIZE[size].includes(draft.heroPositionLock)
        ? draft.heroPositionLock
        : 'ROTATE';
    const nextFormat: ArenaFormat = isSngDraft
      ? size === 3
        ? 'sng_turbo_3'
        : size === 6
          ? 'sng_6max'
          : 'cash'
      : 'cash';
    setDraft({
      ...draft,
      arenaFormat: nextFormat,
      tableSize: size,
      poolPreset: 'custom',
      botArchetypes: nextArchetypes,
      heroPositionLock: validLock,
      straddleEnabled: isSngFormat(nextFormat) ? false : draft.straddleEnabled,
    });
  };

  const handleSelectPreset = (preset: Exclude<PoolPresetId, 'custom'>) => {
    setDraft(
      normalizeDraftConfig({
        ...buildPresetConfig(preset, draft),
        arenaFormat: 'cash',
      })
    );
  };

  const handleChangeSeatArchetype = (botIdx: number, arch: BotArchetype) => {
    const next = [...draft.botArchetypes];
    next[botIdx] = arch;
    setDraft({
      ...draft,
      poolPreset: 'custom',
      botArchetypes: next,
    });
  };

  const handleQuickLaunchSng = (fmt: 'sng_turbo_3' | 'sng_6max') => {
    const size: ArenaSize = fmt === 'sng_turbo_3' ? 3 : 6;
    const stackBb = fmt === 'sng_turbo_3' ? 50 : 100;
    onApply({
      ...draft,
      arenaFormat: fmt,
      tableSize: size,
      startingStackBb: stackBb,
      botArchetypes: resizeConfigArchetypes(draft.botArchetypes, size),
      heroPositionLock: 'ROTATE',
      straddleEnabled: false,
    });
    onClose();
  };

  const handleApplyMatch = () => {
    const nextSbBb =
      chipDisplay.unit === 'usd' ? getCashStakes(draftStakesId).sbBb : 0.5;
    const prefsPatch: Partial<UserPreferences> | undefined =
      draftStakesId !== chipDisplay.stakesId ? { cashStakesId: draftStakesId } : undefined;
    onApply(
      {
        ...draft,
        sbBb: nextSbBb,
        anteBb: draft.anteBb ?? 0,
        straddleEnabled: Boolean(draft.straddleEnabled),
        runItTwiceEnabled: Boolean(draft.runItTwiceEnabled),
      },
      prefsPatch
    );
    onClose();
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = TAB_ORDER.indexOf(activeTab);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const nextIdx =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? TAB_ORDER.length - 1
            : e.key === 'ArrowRight'
              ? (idx + 1) % TAB_ORDER.length
              : (idx - 1 + TAB_ORDER.length) % TAB_ORDER.length;
      const nextTab = TAB_ORDER[nextIdx];
      setActiveTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  const challengeRows =
    sessionChallenges ??
    ARENA_CHALLENGES.map((spec) => ({
      spec,
      current: completedChallengeIds.includes(spec.id) ? 1 : 0,
      target: 1,
      completed: completedChallengeIds.includes(spec.id),
    }));

  return (
    <dialog
      ref={dialogRef}
      data-testid="arena-match-setup-sheet"
      aria-labelledby="arena-match-setup-title"
      {...({ closedby: 'any' } as Record<string, unknown>)}
      className="hidden open:flex flex-col fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none max-h-[88dvh] sm:inset-0 sm:m-auto sm:w-[min(92vw,42rem)] sm:max-h-[86dvh] bg-[#0E1513] text-[#F2F4F1] border border-[#243630] border-b-0 sm:border-b rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-2xl p-0 backdrop:bg-black/75 backdrop:backdrop-blur-[2px]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4 border-b border-[#1B2823] bg-[#0A100E] shrink-0">
        <div className="flex items-start gap-2.5 min-w-0">
          <SlidersHorizontal
            className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h1 id="arena-match-setup-title" className="text-base font-semibold text-white leading-tight">
              {t('arena.matchSetup')}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5 leading-snug">
              {t('arena.matchSetupSub')}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="close-match-setup"
          onClick={onClose}
          aria-label={t('common.close')}
          className="min-h-[44px] min-w-[44px] -mr-1.5 -mt-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#17231F] inline-flex items-center justify-center cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Single-Row Accessible Tablist (WCAG 1.4.1 non-color bottom-border indicator) */}
      <div
        role="tablist"
        aria-label={t('arena.matchSetup')}
        onKeyDown={handleTabKeyDown}
        className="flex flex-nowrap items-stretch border-b border-[#1B2823] bg-[#0A100E] px-2 sm:px-4 overflow-x-auto no-scrollbar shrink-0"
      >
        {(
          [
            { id: 'format' as MatchSetupTab, label: t('arena.tabFormat') },
            { id: 'opponents' as MatchSetupTab, label: t('arena.tabOpponents') },
            {
              id: 'challenges' as MatchSetupTab,
              label: `${t('arena.tabChallenges')} (${completedChallengeIds.length}/${ARENA_CHALLENGES.length})`,
            },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              id={`match-setup-tab-${tab.id}`}
              type="button"
              role="tab"
              data-testid={`match-tab-${tab.id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] flex-1 px-2.5 sm:px-3 text-xs font-semibold whitespace-nowrap border-b-[3px] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                selected
                  ? 'border-emerald-400 text-emerald-300 bg-emerald-500/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.id === 'challenges' && (
                <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
        {/* TAB 1: FORMAT & TABLE (Core setup above the fold) */}
        <div
          role="tabpanel"
          aria-labelledby="match-setup-tab-format"
          hidden={activeTab !== 'format'}
          className="space-y-4"
        >
          {/* Game Format */}
          <fieldset className="border-0 p-0 m-0">
            <legend className="text-xs font-semibold text-slate-200 mb-2 inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              {t('arena.formatTitle')}
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'cash' as ArenaFormat, label: t('arena.formatCash'), sub: t('arena.formatCashSub') },
                  { id: 'sng_turbo_3' as ArenaFormat, label: t('arena.formatSng3'), sub: t('arena.formatSng3Sub') },
                  { id: 'sng_6max' as ArenaFormat, label: t('arena.formatSng6'), sub: t('arena.formatSng6Sub') },
                ]
              ).map((fmt) => {
                const active = (draft.arenaFormat ?? 'cash') === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    data-testid={`format-${fmt.id}`}
                    aria-pressed={active}
                    onClick={() => {
                      if (fmt.id === 'sng_turbo_3') {
                        setDraft({
                          ...draft,
                          arenaFormat: 'sng_turbo_3',
                          tableSize: 3,
                          startingStackBb: 50,
                          botArchetypes: resizeConfigArchetypes(draft.botArchetypes, 3),
                          heroPositionLock: 'ROTATE',
                          straddleEnabled: false,
                        });
                      } else if (fmt.id === 'sng_6max') {
                        setDraft({
                          ...draft,
                          arenaFormat: 'sng_6max',
                          tableSize: 6,
                          startingStackBb: 100,
                          botArchetypes: resizeConfigArchetypes(draft.botArchetypes, 6),
                          heroPositionLock: 'ROTATE',
                          straddleEnabled: false,
                        });
                      } else {
                        setDraft({ ...draft, arenaFormat: 'cash' });
                      }
                    }}
                    className={`min-h-[44px] px-3 py-2 text-left rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500/15 border-amber-400 text-amber-100'
                        : 'bg-[#111917] border-[#22332D] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <span className="text-xs font-semibold block">{fmt.label}</span>
                    <span className="text-[11px] text-slate-400 block mt-0.5">{fmt.sub}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Table Size & Starting Stack */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <fieldset className="border-0 p-0 m-0">
              <legend className="text-xs font-semibold text-slate-200 mb-2">
                {t('arena.tableSize')}
              </legend>
              <div className="grid grid-cols-2 gap-1.5">
                {TABLE_SIZES.map((sz) => {
                  const active = draft.tableSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      data-testid={`table-size-${sz}`}
                      aria-pressed={active}
                      onClick={() => handleSelectSize(sz)}
                      className={`min-h-[44px] px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-semibold'
                          : 'bg-[#111917] border-[#22332D] text-slate-300 hover:text-white'
                      }`}
                    >
                      {t(`arena.size${sz}` as TranslationKey)}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="border-0 p-0 m-0">
              <legend className="text-xs font-semibold text-slate-200 mb-2">
                {t('arena.startingStack')}
              </legend>
              <div className="grid grid-cols-3 gap-1.5">
                {STACK_OPTIONS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={draft.startingStackBb === st}
                    onClick={() => setDraft({ ...draft, startingStackBb: st })}
                    className={`min-h-[44px] px-2 py-2 text-xs font-mono tabular-nums rounded-lg border transition-colors cursor-pointer ${
                      draft.startingStackBb === st
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                        : 'bg-[#111917] border-[#22332D] text-slate-300 hover:text-white'
                    }`}
                  >
                    {chipDisplay.unit === 'usd' ? (
                      <span className="flex flex-col items-center leading-tight">
                        <span>{formatChips(st, draftDisplay)}</span>
                        <span className="text-[10px] text-slate-400 font-normal">{st}bb</span>
                      </span>
                    ) : (
                      `${st}bb`
                    )}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          {/* Cash Stakes */}
          <fieldset className="border-0 p-0 m-0">
            <legend className="text-xs font-semibold text-slate-200 mb-2">
              {t('arena.stakes')}
              {isSngDraft && (
                <span className="ml-1.5 text-[11px] font-normal text-amber-300/80">
                  ({t('arena.cashOnlyNote')})
                </span>
              )}
            </legend>
            <div className="grid grid-cols-4 gap-1.5">
              {CASH_STAKES_LIST.map((preset) => {
                const active = draftStakesId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isSngDraft}
                    data-testid={`setup-stakes-${preset.id}`}
                    aria-pressed={active}
                    onClick={() => setDraftStakesId(preset.id)}
                    className={`min-h-[44px] px-2 py-2 text-xs font-mono tabular-nums rounded-lg border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                        : 'bg-[#111917] border-[#22332D] text-slate-300 hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Progressive Disclosure: Advanced Table Rules */}
          <details
            data-testid="match-advanced-rules"
            className="group rounded-xl bg-[#0A100E] border border-[#1F2D28] overflow-hidden"
          >
            <summary className="min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-200 cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>{t('arena.advancedRules')}</span>
              </span>
              <ChevronDown
                className="w-4 h-4 text-slate-400 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>

            <div className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-[#182420]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="space-y-1.5">
                  <label htmlFor="arena-hero-pos" className="text-xs font-medium text-slate-300 block">
                    {t('arena.heroPos')}
                  </label>
                  <select
                    id="arena-hero-pos"
                    disabled={isSngDraft}
                    value={isSngDraft ? 'ROTATE' : draft.heroPositionLock}
                    onChange={(e) =>
                      setDraft({ ...draft, heroPositionLock: e.target.value as HeroPositionLock })
                    }
                    className="w-full min-h-[44px] bg-[#111917] border border-[#22332D] rounded-lg px-3 py-2 text-xs text-slate-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {availableLocks.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc === 'ROTATE'
                          ? t('arena.posRotate')
                          : `${t('arena.posLockPrefix')} ${loc}`}
                      </option>
                    ))}
                  </select>
                </div>

                <fieldset className="border-0 p-0 m-0">
                  <legend className="text-xs font-medium text-slate-300 mb-1.5">
                    {t('arena.anteLabel')}
                  </legend>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ANTE_OPTIONS.map((ante) => {
                      const active = activeAnte === ante;
                      return (
                        <button
                          key={ante}
                          type="button"
                          data-testid={`setup-ante-${ante}`}
                          aria-pressed={active}
                          onClick={() => setDraft({ ...draft, anteBb: ante })}
                          className={`min-h-[44px] px-2 py-2 text-xs font-mono tabular-nums rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'bg-amber-400/20 border-amber-400 text-amber-200 font-semibold'
                              : 'bg-[#111917] border-[#22332D] text-slate-300 hover:text-white'
                          }`}
                        >
                          {ante === 0 ? t('arena.anteOff') : `${ante}bb`}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="setup-straddle-toggle"
                  disabled={isSngDraft}
                  aria-pressed={!isSngDraft && Boolean(draft.straddleEnabled)}
                  onClick={() =>
                    setDraft({ ...draft, straddleEnabled: !draft.straddleEnabled })
                  }
                  className={`min-h-[44px] flex items-start gap-2.5 p-3 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    !isSngDraft && draft.straddleEnabled
                      ? 'bg-amber-400/12 border-amber-400/50'
                      : 'bg-[#111917] border-[#22332D] hover:border-slate-500'
                  }`}
                >
                  <Zap
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      !isSngDraft && draft.straddleEnabled ? 'text-amber-300' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold text-white">
                      {t('arena.straddle')}
                      {isSngDraft && (
                        <span className="ml-1.5 text-[10px] font-normal text-amber-300/80">
                          ({t('arena.cashOnlyNote')})
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                      {t('arena.straddleDesc')}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="setup-run-it-twice-toggle"
                  aria-pressed={Boolean(draft.runItTwiceEnabled)}
                  onClick={() =>
                    setDraft({ ...draft, runItTwiceEnabled: !draft.runItTwiceEnabled })
                  }
                  className={`min-h-[44px] flex items-start gap-2.5 p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    draft.runItTwiceEnabled
                      ? 'bg-emerald-500/12 border-emerald-400/50'
                      : 'bg-[#111917] border-[#22332D] hover:border-slate-500'
                  }`}
                >
                  <Split
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      draft.runItTwiceEnabled ? 'text-emerald-300' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold text-white">{t('arena.runItTwice')}</p>
                    <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                      {t('arena.runItTwiceDesc')}
                    </p>
                  </div>
                </button>
              </div>
            </div>
          </details>
        </div>

        {/* TAB 2: OPPONENTS & AI */}
        <div
          role="tabpanel"
          aria-labelledby="match-setup-tab-opponents"
          hidden={activeTab !== 'opponents'}
          className="space-y-4"
        >
          {/* Bot AI Difficulty */}
          <fieldset className="border-0 p-0 m-0">
            <legend className="text-xs font-semibold text-slate-200 mb-2 inline-flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              {t('arena.botDifficulty')}
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {(['casual', 'standard', 'pro'] as BotDifficulty[]).map((diff) => {
                const active = (draft.botDifficulty ?? 'standard') === diff;
                const activeCls =
                  diff === 'pro'
                    ? 'bg-purple-500/20 border-purple-400 text-purple-200 font-semibold'
                    : diff === 'casual'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                      : 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold';
                return (
                  <button
                    key={diff}
                    type="button"
                    data-testid={`setup-difficulty-${diff}`}
                    aria-pressed={active}
                    onClick={() => setDraft({ ...draft, botDifficulty: diff })}
                    className={`min-h-[44px] px-2.5 py-2 text-xs rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? activeCls
                        : 'bg-[#111917] border-[#22332D] text-slate-300 hover:text-white'
                    }`}
                  >
                    {t(`arena.diff.${diff}` as TranslationKey)}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              {t(`arena.diffDesc.${draft.botDifficulty ?? 'standard'}` as TranslationKey)}
            </p>
          </fieldset>

          {/* Pool Presets */}
          <fieldset className="border-0 p-0 m-0">
            <legend className="text-xs font-semibold text-slate-200 mb-2">
              {t('arena.poolPreset')}
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PRESET_LIST.map((preset) => {
                const active = draft.poolPreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    data-testid={`preset-${preset}`}
                    aria-pressed={active}
                    onClick={() => handleSelectPreset(preset)}
                    className={`min-h-[44px] px-3 py-2 text-xs font-medium rounded-lg border text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                        : 'bg-[#111917] border-[#22332D] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {t(`arena.preset.${preset}` as TranslationKey)}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Progressive Disclosure: Seat-by-Seat Custom Bot Roster */}
          <details
            data-testid="match-custom-roster"
            className="group rounded-xl bg-[#0A100E] border border-[#1F2D28] overflow-hidden"
          >
            <summary className="min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-200 cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5">
                <Bot className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>{t('arena.customRosterToggle')}</span>
              </span>
              <span className="inline-flex items-center gap-2 text-[11px] font-mono text-slate-400">
                <span>
                  {locale === 'zh-CN'
                    ? `${draft.botArchetypes.length} 名 AI`
                    : `${draft.botArchetypes.length} bots`}
                </span>
                <ChevronDown
                  className="w-4 h-4 text-slate-400 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </span>
            </summary>

            <div className="p-3.5 pt-2.5 border-t border-[#182420] grid grid-cols-1 sm:grid-cols-2 gap-2">
              {draft.botArchetypes.map((arch, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 bg-[#111917] border border-[#1F2F29] rounded-lg px-3 py-1.5"
                >
                  <label
                    htmlFor={`bot-seat-select-${idx}`}
                    className="text-xs font-mono text-slate-300 shrink-0"
                  >
                    {t('arena.seatLabel')} {idx + 2}
                  </label>
                  <select
                    id={`bot-seat-select-${idx}`}
                    value={arch}
                    onChange={(e) =>
                      handleChangeSeatArchetype(idx, e.target.value as BotArchetype)
                    }
                    className="min-h-[44px] bg-[#0A100E] border border-[#273A33] rounded-md px-2.5 py-1.5 text-xs text-emerald-300 cursor-pointer max-w-[190px]"
                  >
                    {ALL_BOT_ARCHETYPES.map((opt) => (
                      <option key={opt} value={opt}>
                        {translateArchetype(locale, opt)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </details>
        </div>

        {/* TAB 3: CHALLENGES & SNG TOURNAMENTS */}
        <div
          role="tabpanel"
          aria-labelledby="match-setup-tab-challenges"
          hidden={activeTab !== 'challenges'}
          className="space-y-4"
        >
          {/* SNG Tournament Quick-Launch */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>{t('arena.sngChallengesTitle')}</span>
              </h2>
              <span className="text-[11px] font-mono tabular-nums text-amber-300/90">
                {locale === 'zh-CN'
                  ? `战绩 ${sngWins} 胜 / ${sngPlayed} 场`
                  : `Record ${sngWins}W / ${sngPlayed}`}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  {
                    id: 'sng_turbo_3' as const,
                    title: t('arena.formatSng3'),
                    sub: t('arena.formatSng3Sub'),
                  },
                  {
                    id: 'sng_6max' as const,
                    title: t('arena.formatSng6'),
                    sub: t('arena.formatSng6Sub'),
                  },
                ]
              ).map((sng) => (
                <button
                  key={sng.id}
                  type="button"
                  data-testid={`challenge-launch-${sng.id}`}
                  onClick={() => handleQuickLaunchSng(sng.id)}
                  className="min-h-[44px] flex items-center justify-between gap-2.5 p-3 rounded-lg border bg-[#0A100E] hover:bg-[#131F1B] border-amber-400/35 hover:border-amber-400/65 text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">{sng.title}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{sng.sub}</p>
                  </div>
                  <span className="min-h-[32px] px-2.5 py-1 text-[11px] font-semibold rounded-md bg-amber-400 text-slate-950 inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>{t('arena.challengeLaunch')}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <p className="text-sm text-slate-300">
            {locale === 'zh-CN'
              ? '挑战仅供娱乐。盈利、猜中风格和匹配参考打法都不能证明掌握了策略。'
              : 'Game goals only. Profit, profile guesses and reference matches do not establish strategic skill.'}
          </p>
          {/* Structured Arena Challenges */}
          {onSelectChallenge && challengeRows.length > 0 && (
            <div data-testid="setup-arena-challenges" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>{t('arena.challengesHeading')}</span>
                </h2>
                <span className="text-[11px] font-mono tabular-nums text-emerald-300/90">
                  {completedChallengeIds.length} / {ARENA_CHALLENGES.length} {t('arena.challengeDone')}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {challengeRows.map(({ spec, current, target, completed }) => {
                  const pct = Math.min(100, Math.round((current / Math.max(1, target)) * 100));
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      data-testid={`setup-challenge-${spec.id}`}
                      onClick={() => {
                        onSelectChallenge(spec);
                        onClose();
                      }}
                      className={`min-h-[44px] flex flex-col justify-between gap-2 p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        completed
                          ? 'bg-emerald-500/10 hover:bg-emerald-500/15 border-emerald-400/40'
                          : 'bg-[#0A100E] hover:bg-[#131F1B] border-[#1F2D28] hover:border-amber-400/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5 w-full">
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-semibold text-white leading-snug">
                            {locale === 'zh-CN' ? spec.titleZh : spec.titleEn}
                            {completed && (
                              <span className="ml-1.5 text-[10px] font-mono text-emerald-300">✓</span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400 leading-snug">
                            {locale === 'zh-CN' ? spec.descZh : spec.descEn}
                          </p>
                        </div>
                        <span className="min-h-[30px] px-2 py-1 text-[11px] font-semibold rounded bg-amber-400/15 border border-amber-400/35 text-amber-200 inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                          <Play className="w-2.5 h-2.5" aria-hidden="true" />
                          <span>{t('arena.challengeLaunch')}</span>
                        </span>
                      </div>
                      <div className="flex items-center gap-2 w-full">
                        <div className="flex-1 h-1.5 rounded-full bg-[#16211D] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              completed ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                            style={{ width: `${completed ? 100 : pct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                          {completed ? `${target}/${target}` : `${current}/${target}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sticky Footer */}
      <div className="flex items-center justify-end gap-2.5 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3.5 border-t border-[#1B2823] bg-[#0A100E] shrink-0">
        {activeTab === 'challenges' ? (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 text-xs font-semibold rounded-lg bg-[#141E1B] hover:bg-[#1F2F29] border border-[#283B34] text-slate-200 cursor-pointer"
          >
            {t('common.close')}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-xs font-medium rounded-lg bg-[#141E1B] hover:bg-[#1F2F29] border border-[#283B34] text-slate-300 cursor-pointer"
            >
              {t('arena.cancel')}
            </button>
            <button
              type="button"
              data-testid="apply-arena-config"
              onClick={handleApplyMatch}
              className="min-h-[44px] px-5 py-2 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer"
            >
              {t('arena.applyDeal')}
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
