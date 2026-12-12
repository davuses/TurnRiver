import { ordered, formSeed } from '../learning/options';
import { Suspense, lazy, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Lightbulb,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { DrillModule, UserPreferences } from '../poker/types';
import type { ShowdownPuzzleSlug } from '../poker/showdownPuzzles';
import {
  M1_MODULE_IDS,
  M2_MODULE_IDS,
  M3_MODULE_IDS,
  M4_MODULE_IDS,
  REGISTRY_BY_ID,
  SHIPPED_MODULE_IDS,
} from '../content/curriculumRegistry';
import { MODULE_MASTERY_META } from '../content/moduleMasteryMeta';
import { getCachedModuleContent, loadModuleContent } from '../content/moduleLoader';
import type {
  CanonicalModuleId,
  ExactAssessmentItem,
  RubricAssessmentItem,
  ShippedModuleContent,
} from '../content/types';
import { cardCodeToCard, parseCardCodes } from '../domain';
import { useCurriculumStore } from '../store/useCurriculumStore';
import type { ExactGradeResult, MasteryBand, RubricGradeResult } from '../learning';
import type { GuidedTablePresetId } from '../components/fundamentals/GuidedTableActorWidget';
import { RubricAssessmentCard } from '../components/fundamentals/RubricAssessmentCard';
import { CurriculumToolsBar } from '../components/fundamentals/CurriculumToolsBar';
import { PlayingCard } from '../components/PlayingCard';
import { playPokerSound } from '../utils/sound';
import { useLocale } from '../i18n/LocaleContext';

const LessonInteractiveWidget = lazy(() =>
  import('../components/fundamentals/LessonInteractiveWidget').then((m) => ({
    default: m.LessonInteractiveWidget,
  }))
);
const GuidedTableActorWidget = lazy(() =>
  import('../components/fundamentals/GuidedTableActorWidget').then((m) => ({
    default: m.GuidedTableActorWidget,
  }))
);
const OutcomeContrastWidget = lazy(() =>
  import('../components/fundamentals/OutcomeContrastWidget').then((m) => ({
    default: m.OutcomeContrastWidget,
  }))
);
const SidePotSlicerWidget = lazy(() =>
  import('../components/fundamentals/SidePotSlicerWidget').then((m) => ({
    default: m.SidePotSlicerWidget,
  }))
);
const OutsProbabilityLabWidget = lazy(() =>
  import('../components/fundamentals/OutsProbabilityLabWidget').then((m) => ({
    default: m.OutsProbabilityLabWidget,
  }))
);
const PotOddsWorkbenchWidget = lazy(() =>
  import('../components/fundamentals/PotOddsWorkbenchWidget').then((m) => ({
    default: m.PotOddsWorkbenchWidget,
  }))
);
const HandReplayerWidget = lazy(() =>
  import('../components/fundamentals/HandReplayerWidget').then((m) => ({
    default: m.HandReplayerWidget,
  }))
);
const RangePainterWidget = lazy(() =>
  import('../components/fundamentals/RangePainterWidget').then((m) => ({
    default: m.RangePainterWidget,
  }))
);
const ContrastScenarioTrainerWidget = lazy(() =>
  import('../components/fundamentals/ContrastScenarioTrainerWidget').then((m) => ({
    default: m.ContrastScenarioTrainerWidget,
  }))
);
const ArchetypeHudWidget = lazy(() =>
  import('../components/fundamentals/ArchetypeHudWidget').then((m) => ({
    default: m.ArchetypeHudWidget,
  }))
);
const PlacementDiagnosticPanel = lazy(() =>
  import('../components/fundamentals/PlacementDiagnosticPanel').then((m) => ({
    default: m.PlacementDiagnosticPanel,
  }))
);

function WidgetLoadingFallback({ isZh }: { isZh: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-[#0A100E] border border-[#1E2E28] rounded-xl p-6 text-xs text-slate-400"
    >
      {isZh ? '正在加载交互实验模块…' : 'Loading interactive lab…'}
    </div>
  );
}

interface FundamentalsViewProps {
  prefs: UserPreferences;
  initialPuzzleSlug?: string;
  onSolvedPuzzle?: (slug: ShowdownPuzzleSlug) => void;
  onLaunchRookieTable?: () => void;
  onNavigateDrill: (mod: DrillModule) => void;
}

function masteryBadgeLabel(band: MasteryBand, isZh: boolean): string {
  switch (band) {
    case 'demonstrated':
      return isZh ? '已练习' : 'Practiced';
    case 'in_progress':
      return isZh ? '学习中' : 'In Progress';
    case 'placement_suggested_skip':
      return isZh ? '建议跳过' : 'Suggested Skip';
    default:
      return isZh ? '未开始' : 'Not Started';
  }
}

function masteryBadgeClass(band: MasteryBand): string {
  switch (band) {
    case 'demonstrated':
      return 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300';
    case 'in_progress':
      return 'bg-sky-500/15 border-sky-400/50 text-sky-200';
    case 'placement_suggested_skip':
      return 'bg-amber-500/15 border-amber-400/50 text-amber-200';
    default:
      return 'bg-[#121C19] border-[#243630] text-slate-400';
  }
}

export function FundamentalsView({
  prefs,
  initialPuzzleSlug,
  onSolvedPuzzle,
  onLaunchRookieTable,
  onNavigateDrill,
}: FundamentalsViewProps) {
  const { locale, t } = useLocale();
  const isZh = locale === 'zh-CN';
  const store = useCurriculumStore();

  const [seed, setSeed] = useState(formSeed);
  const [placementOpen, setPlacementOpen] = useState(false);
  const [predictionChoice, setPredictionChoice] = useState<string | null>(null);
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [lastGrades, setLastGrades] = useState<Record<string, ExactGradeResult>>({});
  const [lastRubricGrades, setLastRubricGrades] = useState<Record<string, RubricGradeResult>>({});

  // Preserve deep-link ?puzzle=... directly to F03 (Best Five & Showdown Arena)
  useEffect(() => {
    if (initialPuzzleSlug) {
      store.setActiveModule('F03');
    }
  }, [initialPuzzleSlug]);

  const activeId: CanonicalModuleId =
    store.activeModuleId in REGISTRY_BY_ID ? store.activeModuleId : 'R01-intro';
  const registryEntry = REGISTRY_BY_ID[activeId];
  const [loadedModule, setLoadedModule] = useState<ShippedModuleContent | null>(() =>
    getCachedModuleContent(activeId)
  );

  useEffect(() => {
    let cancelled = false;
    const cached = getCachedModuleContent(activeId);
    if (cached) {
      setLoadedModule(cached);
      return;
    }
    setLoadedModule(null);
    loadModuleContent(activeId)
      .then((content) => {
        if (!cancelled) {
          setLoadedModule(content);
        }
      })
      .catch(() => {
        // Keep null; UI displays fallback
      });
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  const moduleContent = loadedModule?.moduleId === activeId ? loadedModule : null;
  const moduleRecord = store.getModuleRecord(activeId);
  const moduleSummary = store.getModuleSummary(activeId)!;

  const activeShippedIdx = SHIPPED_MODULE_IDS.indexOf(activeId);
  const nextShippedId =
    activeShippedIdx >= 0 && activeShippedIdx + 1 < SHIPPED_MODULE_IDS.length
      ? SHIPPED_MODULE_IDS[activeShippedIdx + 1]
      : null;

  const handleSelectModule = (id: CanonicalModuleId) => {
    if (!(id in REGISTRY_BY_ID)) return;
    store.setActiveModule(id);
    setSeed(formSeed());
    setPredictionChoice(null);
    setRevealedHints({});
    setLastGrades({});
    setLastRubricGrades({});
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  const handleAnswerExactItem = (item: ExactAssessmentItem, optionId: string) => {
    if (!moduleContent) return;
    const hinted = Boolean(revealedHints[item.itemId] || moduleRecord.hints?.[item.itemId] && !moduleRecord.itemAttempts[item.itemId]);
    const grade = store.submitExactAnswer(activeId, item, optionId, hinted, moduleContent);
    playPokerSound(grade.correct ? 'optimal' : 'mistake', prefs.soundEnabled);
    setLastGrades((prev) => ({ ...prev, [item.itemId]: grade }));
  };

  const handleAnswerRubricItem = (
    item: RubricAssessmentItem,
    selectedActionId: string,
    selectedReasoningIds: string[],
    hinted: boolean
  ) => {
    if (!moduleContent) return;
    const grade = store.submitRubricAnswer(
      activeId,
      item,
      selectedActionId,
      selectedReasoningIds,
      hinted,
      moduleContent
    );
    playPokerSound(grade.passed ? 'optimal' : 'mistake', prefs.soundEnabled);
    setLastRubricGrades((prev) => ({ ...prev, [item.itemId]: grade }));
  };

  const progressPct = Math.round(
    (store.demonstratedCoreCount / store.totalCoreCount) * 100
  );

  // Active remediation items if learner has unresolved critical tags
  const neededRemediationItems = moduleContent
    ? moduleContent.remediationItems.filter((item) =>
        item.criticalTags.some((tag) => moduleSummary.unresolvedCriticalTags.includes(tag))
      )
    : [];

  return (
    <div className="space-y-6 pb-12">
      {/* Header & M1 Mastery Progress */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1F2D28] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-emerald-400" aria-hidden="true" />
            <h1 className="text-xl sm:text-2xl font-semibold text-white">
              {isZh
                ? '学习德州扑克'
                : 'Learn Texas Hold’em'}
            </h1>
          </div>
          <p className="text-xs text-slate-400">
            {isZh
              ? '虚拟筹码 · 六人桌 · 初始筹码 100 个大盲'
              : 'Play chips · Six seats · Start with 100 big blinds'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-left sm:text-right space-y-1">
            <div className="text-xs font-medium text-slate-300 tabular-nums">
              {store.demonstratedCoreCount} / {store.totalCoreCount}{' '}
              {isZh ? '核心已练习' : 'Core practiced'}
              {store.demonstratedM4Count > 0 && (
                <span className="text-violet-300 ml-1.5">
                  (+{store.demonstratedM4Count}/{store.totalM4Count} {isZh ? '选修' : 'Electives'})
                </span>
              )}
            </div>
            <div className="w-40 h-1.5 rounded-full bg-[#141E1B] overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-[width] duration-200 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPlacementOpen((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0E1513] border border-[#1F2D28] text-xs font-medium text-emerald-300 hover:border-emerald-400/60 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isZh ? '分班诊断' : 'Placement Check'}</span>
          </button>
        </div>
      </div>

      {/* Tools Bar: Glossary (non-censored) + Review Queue (Expanding / optional FSRS) + Local Storage */}
      <CurriculumToolsBar
        reviewQueue={store.state.reviewQueue}
        schedulerMode={store.schedulerMode}
        onChangeSchedulerMode={store.setSchedulerMode}
        onJumpToModule={handleSelectModule}
        onExportJson={store.exportBackup}
        onImportJson={store.importBackup}
        onConfirmReset={store.confirmAndReset}
      />

      {/* Onboarding Entry Banner (REQ-PED-02: Start from Zero vs. Short Placement Check) */}
      {store.onboardingMode === 'undecided' && !placementOpen && (
        <section
          aria-label={isZh ? '新手启航选择' : 'Onboarding Path Choice'}
          className="bg-gradient-to-r from-emerald-950/50 via-[#0E1714] to-[#0E1513] border border-emerald-500/40 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1 max-w-[64ch]">
            <div className="flex items-center gap-2 text-emerald-300 text-sm font-semibold">
              <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isZh
                  ? '选择学习起点'
                  : 'Where would you like to start?'}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isZh
                ? '零基础可直接从 R01-intro 与 F01 按序开始；若已熟悉基础规则，可做 12 题精准分班诊断，按模块标记“建议跳过”。'
                : 'New to Hold’em? Start from zero with R01-intro and F01. Already know the basics? Take the 12-item skill-mapped Placement Check.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={store.chooseStartFromZero}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-500 text-[#04110C] text-xs sm:text-sm font-semibold cursor-pointer hover:bg-emerald-400"
            >
              {isZh ? '从零开始' : 'Start from Zero'}
            </button>
            <button
              type="button"
              onClick={() => setPlacementOpen(true)}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#141E1B] border border-emerald-400/50 text-emerald-200 text-xs sm:text-sm font-semibold cursor-pointer hover:bg-[#192622]"
            >
              {isZh ? '做分班诊断 (12 题)' : 'Short Placement Check'}
            </button>
          </div>
        </section>
      )}

      {/* Placement Diagnostic Modal/Panel */}
      {placementOpen && (
        <Suspense fallback={<WidgetLoadingFallback isZh={isZh} />}>
          <PlacementDiagnosticPanel
            fourColor={prefs.fourColorDeck}
            onComplete={store.submitPlacementDiagnostic}
            onJumpToModule={handleSelectModule}
            onClose={() => setPlacementOpen(false)}
          />
        </Suspense>
      )}

      {/* Mobile Horizontal Module Selector */}
      <div className="lg:hidden no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
        {SHIPPED_MODULE_IDS.map((id) => {
          const entry = REGISTRY_BY_ID[id];
          const summary = store.getModuleSummary(id)!;
          const active = id === activeId;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelectModule(id)}
              className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                active
                  ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200'
                  : 'bg-[#0E1513] border-[#1F2D28] text-slate-300'
              }`}
            >
              {summary.isDemonstrated && (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              )}
              <span>
                {id} · {entry.title[locale]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Two-Column Curriculum Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Left Module Rail */}
        <aside className="hidden lg:block lg:col-span-4 space-y-4">
          <div className="bg-[#0E1513] border border-[#1F2D28] rounded-xl p-3 space-y-1.5">
            <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {isZh ? '第一手牌' : 'Your first hand'}
            </div>
            {M1_MODULE_IDS.map((id) => {
              const entry = REGISTRY_BY_ID[id];
              const summary = store.getModuleSummary(id)!;
              const active = id === activeId;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`module-rail-${id}`}
                  onClick={() => handleSelectModule(id)}
                  className={`w-full text-left px-3.5 py-3 rounded-lg border transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                    active
                      ? 'bg-[#141E1B] border-emerald-400/50 text-white'
                      : 'bg-transparent border-transparent text-slate-300 hover:bg-[#121B18] hover:text-white'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-semibold leading-snug">
                      <span className="text-emerald-400 mr-1.5">{id}</span>{' '}
                      {entry.title[locale]}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${masteryBadgeClass(
                          summary.band
                        )}`}
                      >
                        {masteryBadgeLabel(summary.band, isZh)}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {summary.unhintedNovelPassed}/{MODULE_MASTERY_META[id].exactItemIds.length}
                      </span>
                    </div>
                  </div>
                  {summary.isDemonstrated && (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="bg-[#0E1513] border border-[#1F2D28] rounded-xl p-3 space-y-1.5">
            <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              {isZh ? '阶段二：边池、数学与位置 (7)' : ' Side Pots, Math & Position (7)'}
            </div>
            {M2_MODULE_IDS.map((id) => {
              const entry = REGISTRY_BY_ID[id];
              const summary = store.getModuleSummary(id)!;
              const meta = MODULE_MASTERY_META[id];
              const totalItems =
                entry.assessmentKind === 'rubric'
                  ? meta.rubricItemIds.length
                  : meta.exactItemIds.length;
              const active = id === activeId;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`module-rail-${id}`}
                  onClick={() => handleSelectModule(id)}
                  className={`w-full text-left px-3.5 py-3 rounded-lg border transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                    active
                      ? 'bg-[#141E1B] border-emerald-400/50 text-white'
                      : 'bg-transparent border-transparent text-slate-300 hover:bg-[#121B18] hover:text-white'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-semibold leading-snug">
                      <span className="text-sky-400 mr-1.5">{id}</span>{' '}
                      {entry.title[locale]}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${masteryBadgeClass(
                          summary.band
                        )}`}
                      >
                        {masteryBadgeLabel(summary.band, isZh)}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {summary.unhintedNovelPassed}/{totalItems}
                      </span>
                    </div>
                  </div>
                  {summary.isDemonstrated && (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="bg-[#0E1513] border border-[#1F2D28] rounded-xl p-3 space-y-1.5">
            <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              {isZh ? '阶段三：完整策略、结业与风险 (15)' : 'Full Strategy, Capstone & Risk (15)'}
            </div>
            <div className="space-y-1 max-h-[380px] overflow-y-auto pr-1">
              {M3_MODULE_IDS.map((id) => {
                const entry = REGISTRY_BY_ID[id];
                const summary = store.getModuleSummary(id)!;
                const meta = MODULE_MASTERY_META[id];
                const totalItems = meta.exactItemIds.length + meta.rubricItemIds.length;
                const active = id === activeId;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`module-rail-${id}`}
                    onClick={() => handleSelectModule(id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                      active
                        ? 'bg-[#141E1B] border-emerald-400/50 text-white'
                        : 'bg-transparent border-transparent text-slate-300 hover:bg-[#121B18] hover:text-white'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-sm font-semibold leading-snug">
                        <span className="text-amber-300 mr-1.5">{id}</span>{' '}
                        {entry.title[locale]}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${masteryBadgeClass(
                            summary.band
                          )}`}
                        >
                          {masteryBadgeLabel(summary.band, isZh)}
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {summary.unhintedNovelPassed}/{totalItems}
                        </span>
                      </div>
                    </div>
                    {summary.isDemonstrated && (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Milestone 4 Optional Electives (A01-A03, strictly separate from M1-M3 core path) */}
          <div className="bg-[#0E1513] border border-violet-500/30 rounded-xl p-3 space-y-1.5">
            <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-violet-300">
              {isZh ? '阶段四：选修进阶桥梁 (3)' : 'Optional Electives (3)'}
            </div>
            {M4_MODULE_IDS.map((id) => {
              const entry = REGISTRY_BY_ID[id];
              const summary = store.getModuleSummary(id)!;
              const meta = MODULE_MASTERY_META[id];
              const totalItems = meta.exactItemIds.length + meta.rubricItemIds.length;
              const active = id === activeId;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`module-rail-${id}`}
                  onClick={() => handleSelectModule(id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                    active
                      ? 'bg-[#141E1B] border-violet-400/60 text-white'
                      : 'bg-transparent border-transparent text-slate-300 hover:bg-[#121B18] hover:text-white'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-semibold leading-snug">
                      <span className="text-violet-300 mr-1.5">{id}</span>{' '}
                      {entry.title[locale]}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${masteryBadgeClass(
                          summary.band
                        )}`}
                      >
                        {masteryBadgeLabel(summary.band, isZh)}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {summary.unhintedNovelPassed}/{totalItems}
                      </span>
                    </div>
                  </div>
                  {summary.isDemonstrated && (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Active Module Stage */}
        <div className="lg:col-span-8 min-w-0 bg-[#0E1513] border border-[#1F2D28] rounded-xl p-4 sm:p-7 space-y-6">
          {/* Module Header & Provenance */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-xs font-bold text-emerald-300">
                  {activeId}
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded border font-semibold ${masteryBadgeClass(
                    moduleSummary.band
                  )}`}
                >
                  {masteryBadgeLabel(moduleSummary.band, isZh)}
                </span>
                {registryEntry.optional && (
                  <span className="text-xs px-2 py-0.5 rounded border border-violet-400/50 bg-violet-500/15 text-violet-200 font-semibold">
                    {isZh ? 'M4 选修模块' : 'Optional M4 Elective'}
                  </span>
                )}
              </div>

              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>
                  {registryEntry.provenanceTag === 'illustrative'
                    ? isZh
                      ? '教学示例基线 · 作者校验（非外部审计）'
                      : 'Illustrative Teaching Baseline · Author-Verified'
                    : isZh
                    ? '确定性规则/数学 · 作者校验'
                    : 'Deterministic Rule/Math · Author-Verified'}
                </span>
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-semibold text-white">
              {registryEntry.title[locale]}
            </h2>
            <p className="text-xs text-[#E5B95C]">{registryEntry.summary[locale]}</p>

            {/* Advisory Prerequisites */}
            {registryEntry.prerequisites.length > 0 && (
              <div className="text-xs text-slate-400">
                {isZh ? '建议前置模块：' : 'Advisory prerequisites: '}
                {registryEntry.prerequisites.join(', ')}
              </div>
            )}
          </div>

          {!moduleContent ? (
            <div
              role="status"
              aria-live="polite"
              className="bg-[#0A100E] border border-[#1E2E28] rounded-xl p-8 text-center text-sm text-slate-400"
            >
              {isZh ? `正在加载 ${activeId} 课程内容…` : `Loading ${activeId} lesson content…`}
            </div>
          ) : (
            <>
          {/* Core Explanation + Assumptions & Failure Modes */}
          <div className="space-y-3">
            {moduleContent.explanation.map((para, idx) => (
              <p key={idx} className="text-sm text-slate-200 leading-relaxed max-w-[68ch]">
                {para[locale]}
              </p>
            ))}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="bg-[#0A100E] border border-[#1C2A25] rounded-lg p-3 space-y-1.5">
                <div className="text-xs font-semibold text-emerald-300">
                  {isZh ? '前提假设 (Assumptions)' : 'Assumptions'}
                </div>
                <ul className="space-y-1 text-xs text-slate-300 leading-relaxed">
                  {moduleContent.assumptions.map((a, i) => (
                    <li key={i}>• {a[locale]}</li>
                  ))}
                </ul>
              </div>
              <div className="bg-[#0A100E] border border-[#2B201C] rounded-lg p-3 space-y-1.5">
                <div className="text-xs font-semibold text-amber-300">
                  {isZh ? '常见误区与失效场景' : 'Common Misconceptions & Failure Modes'}
                </div>
                <ul className="space-y-1 text-xs text-slate-300 leading-relaxed">
                  {moduleContent.failureModes.map((f, i) => (
                    <li key={i}>• {f[locale]}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Worked Example */}
          <div className="bg-[#0A100E] border border-[#1E2E28] rounded-xl p-4 space-y-3">
            <div className="text-sm font-semibold text-white">
              {moduleContent.workedExample.title[locale]}
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {moduleContent.workedExample.setup[locale]}
            </p>
            {moduleContent.workedExample.cards && (
              <div className="flex flex-wrap items-center gap-4 py-1">
                {moduleContent.workedExample.cards.hero && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">Hero</span>
                    {parseCardCodes(moduleContent.workedExample.cards.hero).map((c, idx) => (
                      <PlayingCard
                        key={`${c}-${idx}`}
                        card={cardCodeToCard(c)}
                        fourColor={prefs.fourColorDeck}
                        size="sm"
                      />
                    ))}
                  </div>
                )}
                {moduleContent.workedExample.cards.villain && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">
                      {isZh ? '对手' : 'Villain'}
                    </span>
                    {parseCardCodes(moduleContent.workedExample.cards.villain).map((c, idx) => (
                      <PlayingCard
                        key={`${c}-${idx}`}
                        card={cardCodeToCard(c)}
                        fourColor={prefs.fourColorDeck}
                        size="sm"
                      />
                    ))}
                  </div>
                )}
                {moduleContent.workedExample.cards.board && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">{isZh ? '公牌' : 'Board'}</span>
                    {parseCardCodes(moduleContent.workedExample.cards.board).map((c, idx) => (
                      <PlayingCard
                        key={`${c}-${idx}`}
                        card={cardCodeToCard(c)}
                        fourColor={prefs.fourColorDeck}
                        size="sm"
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
            <ul className="space-y-1.5 text-xs text-slate-200 leading-relaxed">
              {moduleContent.workedExample.walkthrough.map((step, idx) => (
                <li key={idx}>{step[locale]}</li>
              ))}
            </ul>
            <div className="text-xs font-medium text-emerald-300 pt-1 border-t border-[#1A2823]">
              {moduleContent.workedExample.takeaway[locale]}
            </div>
          </div>

          {/* Interactive Prediction Before Reveal */}
          <div
            data-testid="predict-before-reveal"
            className="bg-[#0B1311] border border-amber-500/30 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{isZh ? '先预测，再揭晓' : 'Predict Before Reveal'}</span>
            </div>
            <p className="text-sm text-white font-medium leading-snug">
              {moduleContent.predictionPrompt.prompt[locale]}
            </p>
            <div className="space-y-2">
              {moduleContent.predictionPrompt.options.map((opt) => {
                const selected = predictionChoice === opt.id;
                const isCorrect = opt.id === moduleContent.predictionPrompt.correctOptionId;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPredictionChoice(opt.id);
                      store.markPredictionCompleted(activeId);
                      playPokerSound(isCorrect ? 'optimal' : 'mistake', prefs.soundEnabled);
                    }}
                    className={`w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm cursor-pointer transition-colors ${
                      selected
                        ? isCorrect
                          ? 'bg-emerald-500/15 border-emerald-400 text-emerald-100'
                          : 'bg-rose-500/15 border-rose-400 text-rose-100'
                        : 'bg-[#0E1614] border-[#1F2F29] text-slate-200 hover:text-white'
                    }`}
                  >
                    {opt.label[locale]}
                  </button>
                );
              })}
            </div>
            {predictionChoice && (
              <div
                role="status"
                aria-live="polite"
                className="text-xs text-slate-200 bg-[#0E1714] border border-[#22352E] rounded-lg p-3 leading-relaxed"
              >
                {moduleContent.predictionPrompt.revealExplanation[locale]}
              </div>
            )}
          </div>

          {/* Module Interactive Widget (Widgets 1 & 2 + R01-intro Contrast) */}
          <Suspense fallback={<WidgetLoadingFallback isZh={isZh} />}>
            {moduleContent.widgetKind === 'outcome_contrast' && <OutcomeContrastWidget />}
            {moduleContent.widgetKind === 'comparator_lab' && (
              <LessonInteractiveWidget
                lessonId="hand_rankings"
                fourColor={prefs.fourColorDeck}
                initialPuzzleSlug={initialPuzzleSlug}
                onSolvedPuzzle={onSolvedPuzzle}
              />
            )}
            {moduleContent.widgetKind === 'guided_table' && (
              <GuidedTableActorWidget
                key={activeId}
                fourColor={prefs.fourColorDeck}
                initialPresetId={
                  (moduleContent.widgetPresetId as GuidedTablePresetId | undefined) ?? 'f04_positions'
                }
              />
            )}
            {moduleContent.widgetKind === 'sidepot_slicer' && (
              <SidePotSlicerWidget key={activeId} initialPresetId={moduleContent.widgetPresetId} />
            )}
            {moduleContent.widgetKind === 'outs_lab' && (
              <OutsProbabilityLabWidget
                key={activeId}
                fourColor={prefs.fourColorDeck}
                initialPresetId={moduleContent.widgetPresetId}
              />
            )}
            {moduleContent.widgetKind === 'pot_odds_workbench' && (
              <PotOddsWorkbenchWidget key={activeId} initialPresetId={moduleContent.widgetPresetId} />
            )}
            {moduleContent.widgetKind === 'hand_replayer' && (
              <HandReplayerWidget
                key={activeId}
                fourColor={prefs.fourColorDeck}
                initialPresetId={moduleContent.widgetPresetId}
              />
            )}
            {moduleContent.widgetKind === 'range_painter' && (
              <div className="space-y-6">
                <RangePainterWidget key={activeId} initialPresetId={moduleContent.widgetPresetId} />
                {activeId === 'S03' && (
                  <LessonInteractiveWidget
                    lessonId="matrix_basics"
                    fourColor={prefs.fourColorDeck}
                  />
                )}
              </div>
            )}
            {moduleContent.widgetKind === 'contrast_trainer' && (
              <ContrastScenarioTrainerWidget
                key={activeId}
                fourColor={prefs.fourColorDeck}
                initialPresetId={moduleContent.widgetPresetId}
              />
            )}
            {moduleContent.widgetKind === 'archetype_hud' && <ArchetypeHudWidget key={activeId} />}
          </Suspense>

          {/* Unhinted Novel Assessment (Exact Grader, UD-06) */}
          <div className="space-y-4 border-t border-[#1C2A25] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {isZh
                    ? '课程练习'
                    : 'Lesson practice'}
                </h3>
                <p className="text-xs text-slate-400">
                  {isZh ? '练习达标需覆盖所有目标、无遗留关键错误。无提示答对' : 'Practice requires all objectives, no open critical errors and unassisted answers'}
                  {' · '}{isZh ? '规则题' : 'Exact'} {Math.ceil(moduleContent.assessmentItems.length * 0.85)}/{moduleContent.assessmentItems.length}
                  {!!moduleContent.rubricItems?.length && <> · {isZh ? '策略题（含反事实题）' : 'Decisions including a changed scenario'} {Math.min(moduleContent.assessmentItems.length ? 2 : 3, moduleContent.rubricItems.length)}/{moduleContent.rubricItems.length}</>}
                  {' · '}{isZh ? '重试只记录练习。' : 'Retries count as practice only.'}
                </p>
              </div>
              <div className="text-xs text-slate-300 tabular-nums">
                {isZh ? '目标覆盖：' : 'Objectives: '}
                <strong className="text-emerald-300">
                  {moduleSummary.objectivesCovered}/{moduleSummary.objectivesTotal}
                </strong>
                {' · '}
                {isZh ? '无提示通过：' : 'Unhinted Pass: '}
                <strong className="text-emerald-300">
                  {moduleSummary.unhintedNovelPassed}/
                  {moduleContent.assessmentItems.length + (moduleContent.rubricItems?.length ?? 0)}
                </strong>
              </div>
            </div>

            <div className="space-y-4">
              {(moduleContent.rubricItems ?? []).map((rItem, idx) => (
                <RubricAssessmentCard
                  key={rItem.itemId}
                  seed={seed}
                  onHint={() => store.revealHint(activeId, rItem.itemId)}
                  previouslyHinted={Boolean(moduleRecord.hints?.[rItem.itemId] && !moduleRecord.itemAttempts[rItem.itemId])}
                  index={idx}
                  item={rItem}
                  fourColor={prefs.fourColorDeck}
                  attemptRecord={moduleRecord.itemAttempts[rItem.itemId]}
                  lastGrade={lastRubricGrades[rItem.itemId]}
                  onSubmit={handleAnswerRubricItem}
                />
              ))}
              {moduleContent.assessmentItems.map((item, idx) => {
                const rec = moduleRecord.itemAttempts[item.itemId];
                const grade = lastGrades[item.itemId];
                const hintVisible = Boolean(revealedHints[item.itemId] || moduleRecord.hints?.[item.itemId] && !moduleRecord.itemAttempts[item.itemId]);

                return (
                  <div
                    key={item.itemId}
                    data-testid={`m1-item-${item.itemId}`}
                    className="bg-[#0A100E] border border-[#1B2823] rounded-xl p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-sm font-medium text-white leading-snug flex-1 min-w-[200px]">
                        {idx + 1}. {item.prompt[locale]}
                      </p>
                      <div className="flex items-center gap-2">
                        {rec?.unhintedPassed && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isZh ? '练习正确' : 'Practice correct'}</span>
                          </span>
                        )}
                        {!hintVisible && !rec?.unhintedPassed && (
                          <button
                            type="button"
                            onClick={() => {
                              store.revealHint(activeId, item.itemId);
                              setRevealedHints((prev) => ({ ...prev, [item.itemId]: true }));
                            }}
                            className="min-h-[32px] px-2.5 py-1 rounded-md bg-[#131E1A] border border-[#243630] text-[11px] text-amber-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Lightbulb className="w-3 h-3" aria-hidden="true" />
                            <span>{isZh ? '查看提示 (不计入掌握)' : 'Hint (excludes mastery)'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {item.cards && (
                      <div className="flex flex-wrap items-center gap-4">
                        {item.cards.hero && (
                          <div className="flex items-center gap-1">
                            <span className="text-[11px] text-slate-400 mr-1">Hero</span>
                            {parseCardCodes(item.cards.hero).map((c, cIdx) => (
                              <PlayingCard
                                key={`${c}-${cIdx}`}
                                card={cardCodeToCard(c)}
                                fourColor={prefs.fourColorDeck}
                                size="sm"
                              />
                            ))}
                          </div>
                        )}
                        {item.cards.villain && (
                          <div className="flex items-center gap-1">
                            <span className="text-[11px] text-slate-400 mr-1">
                              {isZh ? '对手' : 'Villain'}
                            </span>
                            {parseCardCodes(item.cards.villain).map((c, cIdx) => (
                              <PlayingCard
                                key={`${c}-${cIdx}`}
                                card={cardCodeToCard(c)}
                                fourColor={prefs.fourColorDeck}
                                size="sm"
                              />
                            ))}
                          </div>
                        )}
                        {item.cards.board && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="text-[11px] text-slate-400 mr-1">
                              {isZh ? '公牌' : 'Board'}
                            </span>
                            {parseCardCodes(item.cards.board).map((c, cIdx) => (
                              <PlayingCard
                                key={`${c}-${cIdx}`}
                                card={cardCodeToCard(c)}
                                fourColor={prefs.fourColorDeck}
                                size="sm"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {hintVisible && (
                      <div className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                        {item.hint[locale]}
                      </div>
                    )}

                    <div className="space-y-2">
                      {ordered(item.options, o => o.id === item.expectedOptionId, seed, idx).map((opt) => {
                        const selectedNow = grade?.selectedOptionId === opt.id;
                        const isCorrectNow = selectedNow && grade?.correct;
                        const isWrongNow = selectedNow && !grade?.correct;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleAnswerExactItem(item, opt.id)}
                            className={`w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm cursor-pointer transition-colors ${
                              isCorrectNow
                                ? 'bg-emerald-500/15 border-emerald-400 text-emerald-100'
                                : isWrongNow
                                ? 'bg-rose-500/15 border-rose-400 text-rose-100'
                                : 'bg-[#0E1614] border-[#1F2F29] text-slate-200 hover:border-slate-500 hover:text-white'
                            }`}
                          >
                            {opt.label[locale]}
                          </button>
                        );
                      })}
                    </div>

                    {grade && (
                      <div
                        role="status"
                        aria-live="polite"
                        className={`text-xs rounded-lg p-3 border leading-relaxed ${
                          grade.correct
                            ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                            : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
                        }`}
                      >
                        {grade.feedback[locale]}
                        {grade.hinted && grade.correct && (
                          <span className="block mt-1 text-amber-200">
                            {isZh
                              ? '提示已开启：本次作答用于理解，不计入独立掌握度。'
                              : 'Hint was used: credited for learning feedback, not counted toward independent mastery.'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Critical-Error Fresh Equivalent Re-Test Panel (UD-06) */}
            {neededRemediationItems.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-400/50 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-amber-200 text-sm font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {isZh
                      ? '关键规则错题复测（无提示通过新题即可消除）'
                      : 'Critical Rule Remediation (Pass a Fresh Equivalent Item Unhinted)'}
                  </span>
                </div>
                {neededRemediationItems.map((rem, idx) => {
                  const grade = lastGrades[rem.itemId];
                  return (
                    <div
                      key={rem.itemId}
                      className="bg-[#0A100E] border border-[#2A2317] rounded-lg p-3.5 space-y-3"
                    >
                      <p className="text-sm text-white font-medium">{rem.prompt[locale]}</p>
                      <div className="space-y-2">
                        {ordered(rem.options, o => o.id === rem.expectedOptionId, seed, idx).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleAnswerExactItem(rem, opt.id)}
                            className="w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-lg border bg-[#0E1614] border-[#26352F] text-xs sm:text-sm text-slate-200 hover:border-amber-400 hover:text-white cursor-pointer"
                          >
                            {opt.label[locale]}
                          </button>
                        ))}
                      </div>
                      {grade && (
                        <div
                          role="status"
                          aria-live="polite"
                          className={`text-xs rounded-lg p-2.5 border ${
                            grade.correct
                              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                              : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
                          }`}
                        >
                          {grade.feedback[locale]}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
            </>
          )}

          {/* Footer Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#1C2A25]">
            <div className="flex flex-wrap items-center gap-2">
              {onLaunchRookieTable && (
                <button
                  type="button"
                  onClick={onLaunchRookieTable}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-[#141E1B] border border-[#253731] text-xs sm:text-sm font-medium text-slate-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>{isZh ? '进入新手练习桌' : 'Practice at Rookie Table'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigateDrill('preflop')}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#141E1B] border border-[#253731] text-xs sm:text-sm font-medium text-slate-200 hover:text-white cursor-pointer"
              >
                {t('nav.preflop')}
              </button>
            </div>

            {nextShippedId && (
              <button
                type="button"
                onClick={() => handleSelectModule(nextShippedId)}
                className="min-h-[44px] px-5 py-2.5 rounded-lg bg-emerald-500 text-[#04110C] hover:bg-emerald-400 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <span>
                  {isZh
                    ? `下一模块：${nextShippedId} · ${REGISTRY_BY_ID[nextShippedId].title[locale]}`
                    : `Next: ${nextShippedId} · ${REGISTRY_BY_ID[nextShippedId].title[locale]}`}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
