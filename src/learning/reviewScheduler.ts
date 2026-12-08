/**
 * Pluggable Spaced Review Scheduler (SPEC_V2 REQ-PED-03, UD-07).
 * Milestones 1-3 default: zero-dependency ExpandingIntervalScheduler [1, 3, 7, 21] days.
 * Explicitly labeled an unvalidated starting schedule; swappable for ts-fsrs on recall items in M4.
 */

export type ReviewType = 'recall' | 'transfer';

export interface ReviewScheduleItem {
  conceptId: string;
  reviewType: ReviewType;
  stepIndex: number;
  intervalDays: number;
  dueAt: string;
  lastReviewedAt: string;
  lapses: number;
}

export interface ReviewScheduler {
  readonly schedulerId: string;
  schedule(
    prev: ReviewScheduleItem | null,
    conceptId: string,
    reviewType: ReviewType,
    passed: boolean,
    nowMs?: number
  ): ReviewScheduleItem;
  isDue(item: ReviewScheduleItem, nowMs?: number): boolean;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export class ExpandingIntervalScheduler implements ReviewScheduler {
  readonly schedulerId = 'expanding-interval-v1';
  private readonly intervalsDays: readonly number[];

  constructor(intervalsDays: readonly number[] = [1, 3, 7, 21]) {
    if (intervalsDays.length === 0) {
      throw new Error('intervalsDays must be non-empty');
    }
    this.intervalsDays = intervalsDays;
  }

  schedule(
    prev: ReviewScheduleItem | null,
    conceptId: string,
    reviewType: ReviewType,
    passed: boolean,
    nowMs: number = Date.now()
  ): ReviewScheduleItem {
    let nextStep: number;
    let lapses = prev?.lapses ?? 0;

    if (passed) {
      nextStep = prev ? Math.min(prev.stepIndex + 1, this.intervalsDays.length - 1) : 0;
    } else {
      nextStep = 0;
      lapses += 1;
    }

    const intervalDays = this.intervalsDays[nextStep];
    return {
      conceptId,
      reviewType,
      stepIndex: nextStep,
      intervalDays,
      lastReviewedAt: new Date(nowMs).toISOString(),
      dueAt: new Date(nowMs + intervalDays * MS_PER_DAY).toISOString(),
      lapses,
    };
  }

  isDue(item: ReviewScheduleItem, nowMs: number = Date.now()): boolean {
    const dueMs = Date.parse(item.dueAt);
    return Number.isFinite(dueMs) && nowMs >= dueMs;
  }
}

export const DEFAULT_REVIEW_SCHEDULER = new ExpandingIntervalScheduler();
