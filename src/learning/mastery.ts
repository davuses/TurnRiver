import type { CanonicalModuleId, ShippedModuleContent } from '../content/types';
import type { ModuleMasteryDescriptor } from '../content/moduleMasteryMeta';
import type { ExactGradeResult, RubricGradeResult } from './grader';

/**
 * Provisional v1 Mastery Thresholds (SPEC_V2 REQ-PED-01, UD-06).
 * Explicitly configurable so they can be calibrated empirically after Milestone 2 usability testing.
 */
export interface MasteryConfig {
  minUnhintedExactItems: number;
  minExactAccuracy: number;
  requireAllObjectivesCovered: boolean;
  requireZeroUnresolvedCriticalTags: boolean;
}

export const DEFAULT_MASTERY_CONFIG: Readonly<MasteryConfig> = {
  minUnhintedExactItems: 6,
  minExactAccuracy: 0.85,
  requireAllObjectivesCovered: true,
  requireZeroUnresolvedCriticalTags: true,
};

export type PlacementStatus = 'none' | 'suggested_skip' | 'routed';
export type MasteryBand = 'not_started' | 'in_progress' | 'placement_suggested_skip' | 'demonstrated';

export interface ItemAttemptRecord {
  itemId: string;
  firstResponse?: string[];
  actionAccepted?: boolean;
  reasoningPassed?: boolean;
  firstAttemptCorrect: boolean;
  lastCorrect: boolean;
  unhintedPassed: boolean;
  attempts: number;
  hintedAttempts: number;
  isRemediation: boolean;
  updatedAt: string;
}

export interface ModuleMasteryRecord {
  moduleId: CanonicalModuleId;
  placementStatus: PlacementStatus;
  predictionCompleted: boolean;
  hints?: Record<string, string>;
  itemAttempts: Record<string, ItemAttemptRecord>;
  objectiveUnhintedPasses: Record<string, number>;
  misconceptionCounts: Record<string, number>;
  unresolvedCriticalTags: string[];
  delayedRetentionPasses: number;
  lastPracticedAt: string | null;
}

export function createEmptyModuleRecord(moduleId: CanonicalModuleId): ModuleMasteryRecord {
  return {
    moduleId,
    placementStatus: 'none',
    predictionCompleted: false,
    itemAttempts: {},
    objectiveUnhintedPasses: {},
    misconceptionCounts: {},
    unresolvedCriticalTags: [],
    delayedRetentionPasses: 0,
    lastPracticedAt: null,
  };
}

/**
 * Applies a graded exact assessment attempt to a module's mastery record.
 * - Hinted attempts NEVER count toward unhintedNovelPasses or clear critical tags.
 * - A wrong attempt on an item with criticalTags adds those tags to unresolvedCriticalTags
 *   and increments misconceptionCounts.
 * - Passing a fresh remediation item (unhinted) clears its matching criticalTags.
 */
export function recordExactAttempt(
  prev: ModuleMasteryRecord,
  moduleContent: ShippedModuleContent,
  result: ExactGradeResult,
  nowIso: string = new Date().toISOString()
): ModuleMasteryRecord {
  const allItems = [...moduleContent.assessmentItems, ...moduleContent.remediationItems];
  const item = allItems.find((i) => i.itemId === result.itemId);
  if (!item) return prev;

  const existing = prev.itemAttempts[result.itemId];
  const nextItem: ItemAttemptRecord = existing
    ? {
        ...existing,
        lastCorrect: result.correct,
        unhintedPassed: (result.correct && !result.hinted),
        attempts: existing.attempts + 1,
        hintedAttempts: existing.hintedAttempts + (result.hinted ? 1 : 0),
        updatedAt: nowIso,
      }
    : {
        itemId: result.itemId,
        firstResponse: [result.selectedOptionId],
        firstAttemptCorrect: result.correct && !result.hinted,
        lastCorrect: result.correct,
        unhintedPassed: result.correct && !result.hinted,
        attempts: 1,
        hintedAttempts: result.hinted ? 1 : 0,
        isRemediation: Boolean(item.isRemediationPool),
        updatedAt: nowIso,
      };

  const nextObjectivePasses = { ...prev.objectiveUnhintedPasses };
  const wasIndependent = Boolean(existing?.firstAttemptCorrect && existing?.unhintedPassed);
  const nowIndependent = Boolean(nextItem.firstAttemptCorrect && nextItem.unhintedPassed);
  if (wasIndependent && !nowIndependent) {
    for (const id of item.objectiveIds) nextObjectivePasses[id] = Math.max(0, (nextObjectivePasses[id] ?? 0) - 1);
  }
  const nextMisconceptions = { ...prev.misconceptionCounts };
  const unresolvedSet = new Set(prev.unresolvedCriticalTags);

  if (result.correct && !result.hinted) {
    // Only credit first-attempt unhinted pass per item toward independent objective coverage
    if (!existing) {
      for (const objId of item.objectiveIds) {
        nextObjectivePasses[objId] = (nextObjectivePasses[objId] ?? 0) + 1;
      }
    }
    // Fresh unhinted remediation pass clears its matching critical tags (UD-06)
    if (item.isRemediationPool && !existing) {
      for (const tag of item.criticalTags) {
        unresolvedSet.delete(tag);
      }
    }
  } else if (!result.correct) {
    for (const tag of result.triggeredCriticalTags) {
      nextMisconceptions[tag] = (nextMisconceptions[tag] ?? 0) + 1;
      unresolvedSet.add(tag);
    }
  }

  return {
    ...prev,
    itemAttempts: {
      ...prev.itemAttempts,
      [result.itemId]: nextItem,
    },
    objectiveUnhintedPasses: nextObjectivePasses,
    misconceptionCounts: nextMisconceptions,
    unresolvedCriticalTags: Array.from(unresolvedSet),
    lastPracticedAt: nowIso,
  };
}

/**
 * Applies a graded rubric assessment attempt to a module's mastery record (S01+).
 * Hinted attempts never count toward unhinted objective coverage or mastery.
 */
export function recordRubricAttempt(
  prev: ModuleMasteryRecord,
  moduleContent: ShippedModuleContent,
  result: RubricGradeResult,
  nowIso: string = new Date().toISOString()
): ModuleMasteryRecord {
  const item = (moduleContent.rubricItems ?? []).find((i) => i.itemId === result.itemId);
  if (!item) return prev;

  const existing = prev.itemAttempts[result.itemId];
  const nextItem: ItemAttemptRecord = existing
    ? {
        ...existing,
        lastCorrect: result.passed,
        unhintedPassed: (result.passed && !result.hinted),
        attempts: existing.attempts + 1,
        hintedAttempts: existing.hintedAttempts + (result.hinted ? 1 : 0),
        updatedAt: nowIso,
      }
    : {
        itemId: result.itemId,
        firstResponse: [result.selectedActionId, ...result.selectedReasoningIds],
        firstAttemptCorrect: result.passed && !result.hinted,
        lastCorrect: result.passed,
        unhintedPassed: result.passed && !result.hinted,
        attempts: 1,
        hintedAttempts: result.hinted ? 1 : 0,
        isRemediation: false,
        updatedAt: nowIso,
      };

  nextItem.actionAccepted = result.actionAccepted;
  nextItem.reasoningPassed = result.reasoningPassed;
  const nextObjectivePasses = { ...prev.objectiveUnhintedPasses };
  const wasIndependent = Boolean(existing?.firstAttemptCorrect && existing?.unhintedPassed);
  const nowIndependent = Boolean(nextItem.firstAttemptCorrect && nextItem.unhintedPassed);
  if (wasIndependent && !nowIndependent) {
    for (const id of item.objectiveIds) nextObjectivePasses[id] = Math.max(0, (nextObjectivePasses[id] ?? 0) - 1);
  }
  const nextMisconceptions = { ...prev.misconceptionCounts };

  if (result.passed && !result.hinted && !existing) {
    for (const objId of item.objectiveIds) {
      nextObjectivePasses[objId] = (nextObjectivePasses[objId] ?? 0) + 1;
    }
  } else if (result.disqualifiedByMisconception) {
    nextMisconceptions['RUBRIC_MISCONCEPTION'] = (nextMisconceptions['RUBRIC_MISCONCEPTION'] ?? 0) + 1;
  }

  return {
    ...prev,
    itemAttempts: {
      ...prev.itemAttempts,
      [result.itemId]: nextItem,
    },
    objectiveUnhintedPasses: nextObjectivePasses,
    misconceptionCounts: nextMisconceptions,
    lastPracticedAt: nowIso,
  };
}

export interface ModuleMasterySummary {
  band: MasteryBand;
  unhintedNovelAttempted: number;
  unhintedNovelPassed: number;
  accuracy: number;
  objectivesCovered: number;
  objectivesTotal: number;
  unresolvedCriticalTags: string[];
  isDemonstrated: boolean;
}

function toMasteryDescriptor(
  source: ShippedModuleContent | ModuleMasteryDescriptor
): ModuleMasteryDescriptor {
  if ('exactItemIds' in source) return source;
  const rubricItems = source.rubricItems ?? [];
  return {
    moduleId: source.moduleId,
    objectiveIds: source.objectives.map((o) => o.id),
    exactItemIds: source.assessmentItems.map((i) => i.itemId),
    rubricItemIds: rubricItems.map((i) => i.itemId),
    counterfactualRubricItemIds: rubricItems
      .filter((i) => Boolean(i.counterfactualVariantId))
      .map((i) => i.itemId),
  };
}

/**
 * Evaluates a module's mastery band under the configurable v1 hypothesis (UD-06).
 * Supports both deterministic `exact` modules and `rubric` strategy modules (S01+).
 */
export function evaluateModuleMastery(
  record: ModuleMasteryRecord,
  moduleContent: ShippedModuleContent | ModuleMasteryDescriptor,
  config: MasteryConfig = DEFAULT_MASTERY_CONFIG
): ModuleMasterySummary {
  const desc = toMasteryDescriptor(moduleContent);
  const hasExact = desc.exactItemIds.length > 0;
  const hasRubric = desc.rubricItemIds.length > 0;
  const isRubricOnly = !hasExact && hasRubric;
  const isMixed = hasExact && hasRubric;

  const novelIds = new Set<string>([...desc.exactItemIds, ...desc.rubricItemIds]);

  let unhintedNovelAttempted = 0;
  let unhintedNovelPassed = 0;
  const isIndependentPass = (rec?: ItemAttemptRecord) =>
    Boolean(rec && rec.firstAttemptCorrect && rec.unhintedPassed);

  for (const itemId of novelIds) {
    const rec = record.itemAttempts[itemId];
    if (!rec) continue;
    // Count items that have at least one unhinted attempt
    if (rec.attempts > rec.hintedAttempts) {
      unhintedNovelAttempted += 1;
      if (isIndependentPass(rec)) {
        unhintedNovelPassed += 1;
      }
    }
  }

  // Fresh unseen remediation items passed on the first attempt without hints
  // provide genuine independent evidence to recover from a missed primary item.
  let independentRemediationPasses = 0;
  for (const rec of Object.values(record.itemAttempts)) {
    if (rec.isRemediation && isIndependentPass(rec)) {
      independentRemediationPasses += 1;
    }
  }

  const effectiveExactPassed = Math.min(
    desc.exactItemIds.length,
    desc.exactItemIds.filter((id) => isIndependentPass(record.itemAttempts[id])).length +
      independentRemediationPasses
  );

  const accuracy =
    unhintedNovelAttempted > 0
      ? (isRubricOnly
          ? unhintedNovelPassed
          : Math.min(unhintedNovelAttempted, unhintedNovelPassed + independentRemediationPasses)) /
        unhintedNovelAttempted
      : 0;

  const objectivesTotal = desc.objectiveIds.length;
  const objectivesCovered = desc.objectiveIds.filter(
    (objId) => (record.objectiveUnhintedPasses[objId] ?? 0) >= 1
  ).length;

  const meetsObjectives = !config.requireAllObjectivesCovered || objectivesCovered >= objectivesTotal;
  const meetsCritical =
    !config.requireZeroUnresolvedCriticalTags || record.unresolvedCriticalTags.length === 0;
  const passedCounterfactual = desc.counterfactualRubricItemIds.some((id) =>
    isIndependentPass(record.itemAttempts[id])
  );

  let isDemonstrated: boolean;
  if (isRubricOnly) {
    const meetsRubricPasses = unhintedNovelPassed >= Math.min(desc.rubricItemIds.length, 3);
    isDemonstrated = meetsCritical && meetsObjectives && meetsRubricPasses && passedCounterfactual;
  } else if (isMixed) {
    const rubricPassed = desc.rubricItemIds.filter((id) =>
      isIndependentPass(record.itemAttempts[id])
    ).length;
    const exactRatio = effectiveExactPassed / desc.exactItemIds.length;
    isDemonstrated =
      meetsObjectives &&
      meetsCritical &&
      exactRatio >= config.minExactAccuracy &&
      rubricPassed >= Math.min(desc.rubricItemIds.length, 2) &&
      passedCounterfactual;
  } else {
    const meetsCount = unhintedNovelAttempted >= config.minUnhintedExactItems;
    const meetsAccuracy = accuracy >= config.minExactAccuracy;
    isDemonstrated = meetsCount && meetsAccuracy && meetsObjectives && meetsCritical;
  }

  let band: MasteryBand = 'not_started';
  if (isDemonstrated) {
    band = 'demonstrated';
  } else if (
    unhintedNovelAttempted > 0 ||
    Object.keys(record.itemAttempts).length > 0 ||
    record.predictionCompleted
  ) {
    band = 'in_progress';
  } else if (record.placementStatus === 'suggested_skip') {
    band = 'placement_suggested_skip';
  }

  return {
    band,
    unhintedNovelAttempted,
    unhintedNovelPassed,
    accuracy,
    objectivesCovered,
    objectivesTotal,
    unresolvedCriticalTags: record.unresolvedCriticalTags,
    isDemonstrated,
  };
}
