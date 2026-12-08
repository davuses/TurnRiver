import { evaluateBestFromOracle, evaluateFiveReference, type CardCode } from '../domain';
import type { ExactAssessmentItem, LocaleText } from '../content';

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
