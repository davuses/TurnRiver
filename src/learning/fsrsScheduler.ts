/**
 * Optional Milestone 4 FSRS Recall-Only Spaced Review Adapter (SPEC_V2 REQ-PED-03, UD-07, TST-17).
 *
 * Guardrails:
 * - Applies `ts-fsrs` STRICTLY to `reviewType === 'recall'` items (hand ranks, combos, pot-odds benchmarks).
 * - Delegates `reviewType === 'transfer'` items cleanly to `ExpandingIntervalScheduler` so strategic
 *   transfer reasoning is never conflated with flashcard memory decay.
 * - Uses binary/objective correctness only (`passed ? Rating.Good : Rating.Again`) — NEVER maps
 *   response latency or EV loss into FSRS ratings (R10/R12).
 * - Preserves deterministic chrono behavior via explicit `nowMs` timestamps and migrates cleanly
 *   from existing ExpandingIntervalScheduler `ReviewScheduleItem` records.
 */

import {
  type Card,
  Rating,
  State,
  createEmptyCard,
  fsrs,
  generatorParameters,
} from 'ts-fsrs';
import {
  ExpandingIntervalScheduler,
  type FsrsCardSnapshot,
  type ReviewScheduleItem,
  type ReviewScheduler,
  type ReviewType,
} from './reviewScheduler';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toFsrsCard(prev: ReviewScheduleItem | null, nowDate: Date): Card {
  if (!prev) {
    return createEmptyCard(nowDate);
  }
  if (prev.fsrsCard) {
    const snap = prev.fsrsCard;
    return {
      due: new Date(prev.dueAt),
      stability: snap.stability,
      difficulty: snap.difficulty,
      scheduled_days: snap.scheduled_days,
      learning_steps: 0,
      reps: snap.reps,
      lapses: snap.lapses,
      state: snap.state as State,
      last_review: snap.last_review ? new Date(snap.last_review) : new Date(prev.lastReviewedAt),
    };
  }

  // Seamless migration from legacy ExpandingIntervalScheduler record (TST-17)
  const migratedStability = Math.max(1, prev.intervalDays);
  const migratedReps = Math.max(1, prev.stepIndex + 1);
  return {
    due: new Date(prev.dueAt),
    stability: migratedStability,
    difficulty: 5.0,
    scheduled_days: prev.intervalDays,
    learning_steps: 0,
    reps: migratedReps,
    lapses: prev.lapses,
    state: State.Review,
    last_review: new Date(prev.lastReviewedAt),
  };
}

function toSnapshot(card: Card): FsrsCardSnapshot {
  return {
    stability: Number(card.stability.toFixed(4)),
    difficulty: Number(card.difficulty.toFixed(4)),
    scheduled_days: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.toISOString() : undefined,
  };
}

export class FsrsRecallScheduler implements ReviewScheduler {
  readonly schedulerId = 'ts-fsrs-recall-v1';
  private readonly engine = fsrs(
    generatorParameters({
      enable_fuzz: false, // Deterministic intervals for reproducible tests & calm scheduling
      enable_short_term: false,
    })
  );
  private readonly transferFallback = new ExpandingIntervalScheduler([1, 3, 7, 21]);

  schedule(
    prev: ReviewScheduleItem | null,
    conceptId: string,
    reviewType: ReviewType,
    passed: boolean,
    nowMs: number = Date.now()
  ): ReviewScheduleItem {
    if (prev && !this.isDue(prev, nowMs)) return prev;
    // Transfer items MUST NOT be forced into FSRS flashcard decay (REQ-PED-03 / R12)
    if (reviewType === 'transfer') {
      const scheduled = this.transferFallback.schedule(prev, conceptId, 'transfer', passed, nowMs);
      return {
        ...scheduled,
        schedulerId: this.transferFallback.schedulerId,
      };
    }

    const nowDate = new Date(nowMs);
    const baseCard = toFsrsCard(prev, nowDate);
    const rating = passed ? Rating.Good : Rating.Again;
    const result = this.engine.next(baseCard, nowDate, rating);
    const nextCard = result.card;

    const computedDays = Math.max(
      1,
      Math.round((nextCard.due.getTime() - nowMs) / MS_PER_DAY) || nextCard.scheduled_days || 1
    );

    return {
      conceptId,
      reviewType: 'recall',
      stepIndex: Math.min(3, Math.max(0, nextCard.reps - 1)),
      intervalDays: computedDays,
      dueAt: new Date(Math.max(nextCard.due.getTime(), nowMs + MS_PER_DAY)).toISOString(),
      lastReviewedAt: nowDate.toISOString(),
      lapses: nextCard.lapses,
      schedulerId: this.schedulerId,
      fsrsCard: toSnapshot(nextCard),
    };
  }

  isDue(item: ReviewScheduleItem, nowMs: number = Date.now()): boolean {
    const dueMs = Date.parse(item.dueAt);
    return Number.isFinite(dueMs) && nowMs >= dueMs;
  }
}

export const FSRS_RECALL_SCHEDULER = new FsrsRecallScheduler();
