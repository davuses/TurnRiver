import { useCallback, useEffect, useState } from 'react';
import {
  CORE_SHIPPED_MODULE_IDS,
  M1_MODULE_IDS,
  M2_MODULE_IDS,
  M3_MODULE_IDS,
  M4_MODULE_IDS,
  SHIPPED_MODULE_IDS,
} from '../content/curriculumRegistry';
import { MODULE_MASTERY_META } from '../content/moduleMasteryMeta';
import { getCachedModuleContent } from '../content/moduleLoader';
import { evaluatePlacementDiagnostic } from '../content/placementDiagnostic';
import type {
  CanonicalModuleId,
  ExactAssessmentItem,
  RubricAssessmentItem,
  ShippedModuleContent,
} from '../content/types';
import {
  DEFAULT_REVIEW_SCHEDULER,
  FSRS_RECALL_SCHEDULER,
  createEmptyModuleRecord,
  evaluateModuleMastery,
  gradeExactChoiceItem,
  gradeRubricItem,
  recordExactAttempt,
  recordRubricAttempt,
  type ExactGradeResult,
  type ModuleMasteryRecord,
  type ModuleMasterySummary,
  type RubricGradeResult,
} from '../learning';
import {
  exportCurriculumJson,
  importCurriculumJson,
  loadCurriculumState,
  resetCurriculumState,
  saveCurriculumState,
  type OnboardingMode,
  type PersistedCurriculumStateV2,
  type SchedulerMode,
} from '../storage';

export function useCurriculumStore() {
  const [state, setState] = useState<PersistedCurriculumStateV2>(() => loadCurriculumState());

  useEffect(() => {
    saveCurriculumState(state);
  }, [state]);

  const revealHint = useCallback((moduleId: CanonicalModuleId, itemId: string) => {
    setState(prev => {
      const rec = prev.modules[moduleId] ?? createEmptyModuleRecord(moduleId);
      return { ...prev, modules: { ...prev.modules, [moduleId]: {
        ...rec, hints: { ...rec.hints, [itemId]: new Date().toISOString() }
      } } };
    });
  }, []);

  const setSchedulerMode = useCallback((mode: SchedulerMode) => {
    setState((prev) => ({
      ...prev,
      schedulerMode: mode,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const setActiveModule = useCallback((moduleId: CanonicalModuleId) => {
    setState((prev) => ({
      ...prev,
      activeModuleId: moduleId,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const chooseStartFromZero = useCallback(() => {
    setState((prev) => ({
      ...prev,
      onboardingMode: 'start_from_zero' as OnboardingMode,
      activeModuleId: 'R01-intro',
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const submitPlacementDiagnostic = useCallback((answers: Record<string, string>) => {
    const evalResult = evaluatePlacementDiagnostic(answers);
    const nowIso = new Date().toISOString();

    setState((prev) => {
      const nextModules: Partial<Record<CanonicalModuleId, ModuleMasteryRecord>> = {
        ...prev.modules,
      };

      for (const modId of evalResult.suggestedSkipModules) {
        const rec = nextModules[modId] ?? createEmptyModuleRecord(modId);
        nextModules[modId] = { ...rec, placementStatus: 'suggested_skip' };
      }
      for (const modId of evalResult.routedModules) {
        const rec = nextModules[modId] ?? createEmptyModuleRecord(modId);
        nextModules[modId] = { ...rec, placementStatus: 'routed' };
      }

      return {
        ...prev,
        onboardingMode: 'placement_completed',
        placementCompletedAt: nowIso,
        activeModuleId: 'R01-intro', // R01-intro is never auto-bypassed (REQ-PED-02)
        modules: nextModules,
        updatedAt: nowIso,
      };
    });

    return evalResult;
  }, []);

  const markPredictionCompleted = useCallback((moduleId: CanonicalModuleId) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const existing = prev.modules[moduleId] ?? createEmptyModuleRecord(moduleId);
      return {
        ...prev,
        modules: {
          ...prev.modules,
          [moduleId]: {
            ...existing,
            predictionCompleted: true,
            lastPracticedAt: nowIso,
          },
        },
        updatedAt: nowIso,
      };
    });
  }, []);

  const submitExactAnswer = useCallback(
    (
      moduleId: CanonicalModuleId,
      item: ExactAssessmentItem,
      selectedOptionId: string,
      hinted: boolean,
      moduleContent?: ShippedModuleContent
    ): ExactGradeResult => {
      const grade = gradeExactChoiceItem(item, selectedOptionId, { hinted });
      const content = moduleContent ?? getCachedModuleContent(moduleId);
      if (!content) return grade;

      const nowIso = new Date().toISOString();
      setState((prev) => {
        const existing = prev.modules[moduleId] ?? createEmptyModuleRecord(moduleId);
        const updatedRecord = recordExactAttempt(existing, content, grade, nowIso);
        const nextReviewQueue = { ...prev.reviewQueue };

        const key = moduleId + ':recall';
        const prior = nextReviewQueue[key] ?? null;
        const time = Date.parse(nowIso);
        const scheduler = prev.schedulerMode === 'fsrs_recall' ? FSRS_RECALL_SCHEDULER : DEFAULT_REVIEW_SCHEDULER;
        // A revealed answer cannot advance a due review. Early practice is inert.
        nextReviewQueue[key] = scheduler.schedule(prior, moduleId, 'recall', grade.correct && !hinted, time);

        return {
          ...prev,
          modules: {
            ...prev.modules,
            [moduleId]: updatedRecord,
          },
          reviewQueue: nextReviewQueue,
          updatedAt: nowIso,
        };
      });

      return grade;
    },
    []
  );

  const submitRubricAnswer = useCallback(
    (
      moduleId: CanonicalModuleId,
      item: RubricAssessmentItem,
      selectedActionId: string,
      selectedReasoningIds: readonly string[],
      hinted: boolean,
      moduleContent?: ShippedModuleContent
    ): RubricGradeResult => {
      const grade = gradeRubricItem(item, selectedActionId, selectedReasoningIds, { hinted });
      const content = moduleContent ?? getCachedModuleContent(moduleId);
      if (!content) return grade;

      const nowIso = new Date().toISOString();
      setState((prev) => {
        const existing = prev.modules[moduleId] ?? createEmptyModuleRecord(moduleId);
        const updatedRecord = recordRubricAttempt(existing, content, grade, nowIso);
        const nextReviewQueue = { ...prev.reviewQueue };

        const key = moduleId + ':transfer';
        const prior = nextReviewQueue[key] ?? null;
        const time = Date.parse(nowIso);
        const scheduler = prev.schedulerMode === 'fsrs_recall' ? FSRS_RECALL_SCHEDULER : DEFAULT_REVIEW_SCHEDULER;
        // A revealed answer cannot advance a due review. Early practice is inert.
        nextReviewQueue[key] = scheduler.schedule(prior, moduleId, 'transfer', grade.passed && !hinted, time);

        return {
          ...prev,
          modules: {
            ...prev.modules,
            [moduleId]: updatedRecord,
          },
          reviewQueue: nextReviewQueue,
          updatedAt: nowIso,
        };
      });

      return grade;
    },
    []
  );

  const getModuleRecord = useCallback(
    (moduleId: CanonicalModuleId): ModuleMasteryRecord => {
      return state.modules[moduleId] ?? createEmptyModuleRecord(moduleId);
    },
    [state.modules]
  );

  const getModuleSummary = useCallback(
    (moduleId: CanonicalModuleId): ModuleMasterySummary | null => {
      const meta = MODULE_MASTERY_META[moduleId];
      if (!meta) return null;
      const rec = state.modules[moduleId] ?? createEmptyModuleRecord(moduleId);
      return evaluateModuleMastery(rec, meta);
    },
    [state.modules]
  );

  const demonstratedM1Count = M1_MODULE_IDS.filter((id) => {
    const summary = getModuleSummary(id);
    return summary?.isDemonstrated;
  }).length;

  const demonstratedM2Count = M2_MODULE_IDS.filter((id) => {
    const summary = getModuleSummary(id);
    return summary?.isDemonstrated;
  }).length;

  const demonstratedM3Count = M3_MODULE_IDS.filter((id) => {
    const summary = getModuleSummary(id);
    return summary?.isDemonstrated;
  }).length;

  const demonstratedM4Count = M4_MODULE_IDS.filter((id) => {
    const summary = getModuleSummary(id);
    return summary?.isDemonstrated;
  }).length;

  const demonstratedCoreCount = CORE_SHIPPED_MODULE_IDS.filter((id) => {
    const summary = getModuleSummary(id);
    return summary?.isDemonstrated;
  }).length;

  const demonstratedShippedCount = SHIPPED_MODULE_IDS.filter((id) => {
    const summary = getModuleSummary(id);
    return summary?.isDemonstrated;
  }).length;

  const exportBackup = useCallback(() => exportCurriculumJson(state), [state]);

  const importBackup = useCallback((rawJson: string) => {
    const restored = importCurriculumJson(rawJson);
    setState(restored);
    return restored;
  }, []);

  const confirmAndReset = useCallback((confirmed: boolean) => {
    const res = resetCurriculumState({ confirmed });
    if (res.reset) {
      setState(res.state);
    }
    return res.reset;
  }, []);

  return {
    state,
    activeModuleId: state.activeModuleId,
    onboardingMode: state.onboardingMode,
    demonstratedM1Count,
    totalM1Count: M1_MODULE_IDS.length,
    demonstratedM2Count,
    totalM2Count: M2_MODULE_IDS.length,
    demonstratedM3Count,
    totalM3Count: M3_MODULE_IDS.length,
    demonstratedM4Count,
    totalM4Count: M4_MODULE_IDS.length,
    demonstratedCoreCount,
    totalCoreCount: CORE_SHIPPED_MODULE_IDS.length,
    demonstratedShippedCount,
    totalShippedCount: SHIPPED_MODULE_IDS.length,
    schedulerMode: state.schedulerMode ?? 'expanding',
    revealHint,
    setSchedulerMode,
    setActiveModule,
    chooseStartFromZero,
    submitPlacementDiagnostic,
    markPredictionCompleted,
    submitExactAnswer,
    submitRubricAnswer,
    getModuleRecord,
    getModuleSummary,
    exportBackup,
    importBackup,
    confirmAndReset,
  };
}
