import { createPokerObservation } from '../ai/observation';
import {
  getPolicyForDifficulty,
  resolveDefaultTimeBudgetMs,
  runPolicySafely,
} from '../ai/policyRouter';
import { ensureSolverAssetsLoaded } from '../ai/solverAssets';
import {
  normalizeAiDifficulty,
  type AnyBotDifficulty,
  type PolicyDecision,
} from '../ai/types';
import type { BotSpeed, PokerTableState } from '../poker/tableEngine';
import type { BotAiWorkerRequest, BotAiWorkerResponse } from './botAiWorker';

interface PendingJob {
  readonly requestId: number;
  readonly token: string;
  readonly resolve: (decision: PolicyDecision | null) => void;
}

function resolveAppBaseUrl(): string | undefined {
  if (typeof window === 'undefined' || !window.location) return undefined;
  try {
    return new URL('./', window.location.href).href;
  } catch {
    return undefined;
  }
}

/**
 * Off-main-thread Web Worker client for Sharp & Expert bot policies.
 * Enforces monotonic token cancellation so stale async replies after Rewind,
 * Fast-Fold, New Hand, or table switches are guaranteed to be dropped.
 */
export class BotAiWorkerClient {
  private worker: Worker | null = null;
  private nextRequestId = 1;
  private latestToken: string | null = null;
  private pending = new Map<number, PendingJob>();
  private preloaded = false;

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (typeof Worker === 'undefined') return null;
    try {
      const w = new Worker(new URL('./botAiWorker.ts', import.meta.url), {
        type: 'module',
      });
      w.onmessage = (event: MessageEvent<BotAiWorkerResponse>) => {
        const msg = event.data;
        if (msg.type === 'PRELOADED') {
          this.preloaded = msg.loaded;
          return;
        }
        const job = this.pending.get(msg.requestId);
        if (!job) return;
        this.pending.delete(msg.requestId);
        if (job.token !== this.latestToken) {
          job.resolve(null);
          return;
        }
        if (msg.type === 'DECISION') {
          job.resolve(msg.decision);
        } else {
          job.resolve(null);
        }
      };
      w.onerror = () => {
        // Resolve any pending jobs as null so caller can fall back cleanly
        for (const [, job] of this.pending) {
          job.resolve(null);
        }
        this.pending.clear();
        this.worker = null;
      };
      this.worker = w;
      return w;
    } catch {
      return null;
    }
  }

  /**
   * Lazily warms up Expert solver static assets in the Worker without blocking UI.
   */
  preloadExpertAssets(): void {
    if (this.preloaded) return;
    const baseUrl = resolveAppBaseUrl();
    const w = this.ensureWorker();
    if (w) {
      const msg: BotAiWorkerRequest = { type: 'PRELOAD_SOLVER', baseUrl };
      w.postMessage(msg);
    } else {
      void ensureSolverAssetsLoaded(baseUrl).then((a) => {
        this.preloaded = a !== null;
      });
    }
  }

  /**
   * Cancels all in-flight bot decisions (called on Rewind, New Hand, table switch, unmount).
   */
  cancelPending(): void {
    this.latestToken = null;
    for (const [, job] of this.pending) {
      job.resolve(null);
    }
    this.pending.clear();
  }

  /**
   * Requests a policy decision for `seatIndex` on `state`.
   * Returns `null` if superseded/cancelled before completion!
   */
  async decide(
    state: PokerTableState,
    seatIndex: number,
    options: {
      token: string;
      difficulty?: AnyBotDifficulty;
      speed?: BotSpeed;
    }
  ): Promise<PolicyDecision | null> {
    const difficulty = normalizeAiDifficulty(
      options.difficulty ?? state.config.botDifficulty
    );
    const speed = options.speed ?? state.config.speed ?? 'normal';
    const timeBudgetMs = resolveDefaultTimeBudgetMs(speed);
    const observation = createPokerObservation(state, seatIndex);

    this.latestToken = options.token;

    // Fast path for sub-millisecond Relaxed/Balanced baseline heuristics (no IPC needed)
    if (difficulty === 'relaxed' || difficulty === 'balanced') {
      const policy = getPolicyForDifficulty(difficulty);
      const decision = runPolicySafely(policy, observation, { speed, timeBudgetMs });
      return this.latestToken === options.token ? decision : null;
    }

    const w = this.ensureWorker();
    if (!w) {
      // Fallback for non-Worker environments (tests / SSR)
      if (difficulty === 'expert') {
        await ensureSolverAssetsLoaded(resolveAppBaseUrl());
      }
      if (this.latestToken !== options.token) return null;
      const policy = getPolicyForDifficulty(difficulty);
      return runPolicySafely(policy, observation, { speed, timeBudgetMs });
    }

    const requestId = this.nextRequestId++;
    const baseUrl = resolveAppBaseUrl();

    return new Promise<PolicyDecision | null>((resolve) => {
      this.pending.set(requestId, {
        requestId,
        token: options.token,
        resolve: (decision) => {
          if (decision !== null) {
            resolve(decision);
            return;
          }
          // If still the active token (i.e., worker errored rather than cancelled), fall back synchronously!
          if (this.latestToken === options.token) {
            const policy = getPolicyForDifficulty(difficulty);
            resolve(runPolicySafely(policy, observation, { speed, timeBudgetMs }));
          } else {
            resolve(null);
          }
        },
      });

      const msg: BotAiWorkerRequest = {
        type: 'DECIDE',
        requestId,
        token: options.token,
        observation,
        difficulty,
        speed,
        timeBudgetMs,
        baseUrl,
      };
      w.postMessage(msg);
    });
  }

  terminate(): void {
    this.cancelPending();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}

export const sharedBotAiClient = new BotAiWorkerClient();
