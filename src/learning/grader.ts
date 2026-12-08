import { evaluateBestFromOracle, evaluateFiveReference, type CardCode } from '../domain';
import type { ExactAssessmentItem, LocaleText, RubricAssessmentItem } from '../content';

export interface ExactGradeResult {
  itemId: string;
  correct: boolean;
  selectedOptionId: string;
  expectedOptionId: string;
  feedback: LocaleText;
  triggeredCriticalTags: string[];
  /** Hinted attempts are graded for learning feedback but NEVER count toward independent mastery. */
  hinted: boolean;
}

export interface RubricGradeResult {
  itemId: string;
  passed: boolean;
  actionAccepted: boolean;
  reasoningPassed: boolean;
  disqualifiedByMisconception: boolean;
  selectedActionId: string;
  selectedReasoningIds: string[];
  acceptedAlternatives: string[];
  actionFeedback: LocaleText;
  reasoningFeedback: LocaleText;
  hinted: boolean;
}

/**
 * Deterministic, outcome-blind rubric grader (SPEC_V2 REQ-ASSESS-01 / TST-13).
 * - Equally supported alternatives in `acceptedAlternatives` receive full action credit.
 * - Requires selecting all core reasoning criteria and zero disqualifying misconceptions.
 * - Never inspects hidden opponent hole cards or future runouts.
 */
export function gradeRubricItem(
  item: RubricAssessmentItem,
  selectedActionId: string,
  selectedReasoningIds: readonly string[],
  options?: { hinted?: boolean }
): RubricGradeResult {
  const hinted = Boolean(options?.hinted);
  const actionAccepted = item.acceptedAlternatives.includes(selectedActionId);
  const chosenSet = new Set(selectedReasoningIds);

  const hasAllCore = item.requiredReasoningIds.every((id) => chosenSet.has(id));
  const hitMisconception = item.disqualifyingMisconceptionIds.some((id) => chosenSet.has(id));
  const reasoningPassed = hasAllCore && !hitMisconception;

  const actionFeedback =
    item.feedbackByAction[selectedActionId] ??
    item.feedbackByAction.default ??
    item.reasoningFeedback;

  return {
    itemId: item.itemId,
    passed: actionAccepted && reasoningPassed,
    actionAccepted,
    reasoningPassed,
    disqualifiedByMisconception: hitMisconception,
    selectedActionId,
    selectedReasoningIds: [...selectedReasoningIds],
    acceptedAlternatives: [...item.acceptedAlternatives],
    actionFeedback,
    reasoningFeedback: item.reasoningFeedback,
    hinted,
  };
}

/**
 * Deterministic, outcome-blind exact grader (SPEC_V2 REQ-ASSESS-01).
 * Never inspects hidden opponent hole cards or undealt future runouts.
 */
export function gradeExactChoiceItem(
  item: ExactAssessmentItem,
  selectedOptionId: string,
  options?: { hinted?: boolean }
): ExactGradeResult {
  const hinted = Boolean(options?.hinted);
  const correct = selectedOptionId === item.expectedOptionId;
  const feedback = correct
    ? item.correctFeedback
    : item.feedbackByError[selectedOptionId] ?? item.feedbackByError.default;

  return {
    itemId: item.itemId,
    correct,
    selectedOptionId,
    expectedOptionId: item.expectedOptionId,
    feedback,
    triggeredCriticalTags: correct ? [] : [...item.criticalTags],
    hinted,
  };
}

/**
 * Grades a learner-selected 5-card subset from 7 cards (F03 Best-Five-of-Seven).
 * Accepts ANY equally ranked winning 5-card subset (e.g., if two suits or identical ranks tie).
 */
export function gradeBestFiveSubset(
  sevenCards: readonly CardCode[],
  selectedFive: readonly CardCode[]
): { correct: boolean; selectedScore: number; optimalScore: number } {
  if (sevenCards.length !== 7 || selectedFive.length !== 5) {
    return { correct: false, selectedScore: -1, optimalScore: -1 };
  }
  const available = new Set(sevenCards);
  const chosenSet = new Set(selectedFive);
  if (chosenSet.size !== 5) {
    return { correct: false, selectedScore: -1, optimalScore: -1 };
  }
  for (const c of selectedFive) {
    if (!available.has(c)) {
      return { correct: false, selectedScore: -1, optimalScore: -1 };
    }
  }
  const optimal = evaluateBestFromOracle(sevenCards);
  const chosen = evaluateFiveReference(selectedFive);
  return {
    correct: chosen.score === optimal.score,
    selectedScore: chosen.score,
    optimalScore: optimal.score,
  };
}

/**
 * [OPTIONAL — Milestone 4+ ONLY] Provenance-gated modelEV assessment item (SPEC_V2 REQ-ASSESS-01, TST-17).
 * - MUST NEVER run in M1-M3 core grading.
 * - MUST verify `provenance.reviewStatus === 'externally_reviewed'`.
 * - MUST verify exact `exactMatchKey` equality (no nearest-node fallback disguised as exact).
 * - MUST emit `band: 'inconclusive'` whenever 95% CIs of selected action and best action overlap.
 * - MUST label EV loss by `modelId` and NEVER compute harmonic blends (R11).
 */
export interface ModelEvActionValue {
  readonly value: number;
  readonly standardError?: number;
}

export interface ModelEvAssessmentItem {
  readonly kind: 'modelEV';
  readonly itemId: string;
  readonly moduleId: string;
  readonly scenarioId: string;
  readonly oracleVersion: string;
  readonly modelId: string;
  readonly provenance: {
    readonly source: string;
    readonly license: string;
    readonly reviewStatus: 'draft' | 'author_verified' | 'externally_reviewed';
  };
  readonly exactMatchKey: string;
  readonly assumptions: readonly string[];
  readonly actionValues: Readonly<Record<string, ModelEvActionValue>>;
  readonly scope: 'fixedPolicy' | 'validatedNode';
}

export interface ModelEvGradeResult {
  readonly itemId: string;
  readonly modelId: string;
  readonly selectedActionId: string;
  readonly bestActionId: string;
  readonly evLoss: number;
  readonly band: 'optimal' | 'suboptimal' | 'inconclusive';
  readonly label: string;
  readonly hinted: boolean;
}

const Z_95 = 1.96;

export function gradeModelEvItem(
  item: ModelEvAssessmentItem,
  selectedActionId: string,
  observedMatchKey: string,
  options?: { hinted?: boolean; evLossTolerance?: number }
): ModelEvGradeResult {
  if (item.provenance.reviewStatus !== 'externally_reviewed') {
    throw new Error(
      `modelEV item ${item.itemId} cannot be graded without externally_reviewed provenance (got ${item.provenance.reviewStatus})`
    );
  }
  if (item.exactMatchKey !== observedMatchKey) {
    throw new Error(
      `modelEV exactMatchKey mismatch on ${item.itemId}: expected "${item.exactMatchKey}", got "${observedMatchKey}"`
    );
  }
  const selected = item.actionValues[selectedActionId];
  if (!selected) {
    throw new Error(`Unknown action "${selectedActionId}" for modelEV item ${item.itemId}`);
  }

  const entries = Object.entries(item.actionValues);
  if (entries.length === 0) {
    throw new Error(`modelEV item ${item.itemId} has empty actionValues`);
  }

  let bestActionId = entries[0][0];
  let bestVal = entries[0][1];
  for (const [actId, av] of entries) {
    if (av.value > bestVal.value) {
      bestActionId = actId;
      bestVal = av;
    }
  }

  const evLoss = Math.max(0, bestVal.value - selected.value);
  const tol = options?.evLossTolerance ?? 0.005;

  const selSe = selected.standardError ?? 0;
  const bestSe = bestVal.standardError ?? 0;
  const selUpper = selected.value + Z_95 * selSe;
  const bestLower = bestVal.value - Z_95 * bestSe;

  let band: ModelEvGradeResult['band'];
  if (selectedActionId === bestActionId || evLoss <= tol) {
    band = 'optimal';
  } else if ((selSe > 0 || bestSe > 0) && selUpper >= bestLower) {
    band = 'inconclusive';
  } else {
    band = 'suboptimal';
  }

  const label =
    band === 'inconclusive'
      ? `Inconclusive under ${item.modelId} (95% CIs overlap; point EV diff ${evLoss.toFixed(3)})`
      : `Model EV loss (${item.modelId}): ${evLoss.toFixed(3)}`;

  return {
    itemId: item.itemId,
    modelId: item.modelId,
    selectedActionId,
    bestActionId,
    evLoss,
    band,
    label,
    hinted: Boolean(options?.hinted),
  };
}
