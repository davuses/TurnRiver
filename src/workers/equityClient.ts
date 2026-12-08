import {
  computeEquity,
  ImpossibleRangeError,
  type EquityRequest,
  type EquityResult,
  type ImpossibleRangeCode,
} from '../domain/equity';
import type {
  EquityWorkerRequestMessage,
  EquityWorkerResponseMessage,
} from './equityWorker';

export class StaleJobError extends Error {
  readonly jobId: number;
  constructor(jobId: number) {
    super(`Equity job ${jobId} was superseded or cancelled`);
    this.name = 'StaleJobError';
    this.jobId = jobId;
  }
}

export interface WorkerLike {
  postMessage(message: EquityWorkerRequestMessage): void;
  terminate(): void;
  onmessage: ((event: { data: EquityWorkerResponseMessage }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
}

export interface EquityClientOptions {
  /** Optional worker factory (injectable for deterministic unit testing in TST-09). */
  createWorker?: () => WorkerLike;
  /** Force synchronous main-thread fallback (useful in Node tests or tiny exact tasks). */
  forceSyncFallback?: boolean;
}

/**
 * Monotonic job-ID equity client with automatic cancellation of superseded jobs,
 * stale-response rejection, and synchronous main-thread fallback (SPEC_V2 REQ-EVAL-03 / TST-09).
 */
export class EquityWorkerClient {
  private worker: WorkerLike | null = null;
  private latestJobId = 0;
  private pending = new Map<
    number,
    {
      resolve: (res: EquityResult) => void;
      reject: (err: Error) => void;
    }
  >();
  private readonly createWorkerFn?: () => WorkerLike;
  private readonly forceSyncFallback: boolean;

  constructor(options: EquityClientOptions = {}) {
    this.createWorkerFn = options.createWorker;
    this.forceSyncFallback = options.forceSyncFallback ?? false;
  }

  private ensureWorker(): WorkerLike | null {
    if (this.forceSyncFallback) return null;
    if (this.worker) return this.worker;

    if (this.createWorkerFn) {
      this.worker = this.createWorkerFn();
    } else if (typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./equityWorker.ts', import.meta.url), {
          type: 'module',
        }) as unknown as WorkerLike;
      } catch {
        return null;
      }
    } else {
      return null;
    }

    this.worker.onmessage = (event) => {
      const msg = event.data;
      const entry = this.pending.get(msg.jobId);
      if (!entry) return;
      this.pending.delete(msg.jobId);

      // Strict stale-job rejection (TST-09)
      if (msg.jobId !== this.latestJobId) {
        entry.reject(new StaleJobError(msg.jobId));
        return;
      }

      if (msg.type === 'RESULT') {
        if (msg.result.cancelled) {
          entry.reject(new StaleJobError(msg.jobId));
        } else {
          entry.resolve(msg.result);
        }
      } else {
        if (msg.name === 'ImpossibleRangeError' && msg.code) {
          entry.reject(new ImpossibleRangeError(msg.code as ImpossibleRangeCode, msg.message));
        } else {
          entry.reject(new Error(msg.message));
        }
      }
    };

    this.worker.onerror = (event) => {
      const err = new Error(event.message || 'Equity worker error');
      for (const [, entry] of this.pending) {
        entry.reject(err);
      }
      this.pending.clear();
    };

    return this.worker;
  }

  /**
   * Cancels all previously dispatched jobs and starts a fresh monotonic job.
   */
  computeLatest(
    request: Omit<EquityRequest, 'shouldCancel'>,
    signal?: AbortSignal
  ): Promise<EquityResult> {
    const prevJobId = this.latestJobId;
    const jobId = ++this.latestJobId;

    // Cancel and reject any prior in-flight jobs immediately
    for (const [oldId, entry] of this.pending.entries()) {
      this.pending.delete(oldId);
      if (this.worker) {
        this.worker.postMessage({ type: 'CANCEL', jobId: oldId });
      }
      entry.reject(new StaleJobError(oldId));
    }
    if (prevJobId > 0 && this.worker && !this.pending.has(prevJobId)) {
      this.worker.postMessage({ type: 'CANCEL', jobId: prevJobId });
    }

    if (signal?.aborted) {
      return Promise.reject(new StaleJobError(jobId));
    }

    const worker = this.ensureWorker();
    if (!worker) {
      // Synchronous main-thread fallback
      return new Promise((resolve, reject) => {
        try {
          const result = computeEquity({
            ...request,
            shouldCancel: () => Boolean(signal?.aborted) || jobId !== this.latestJobId,
          });
          if (jobId !== this.latestJobId || result.cancelled || signal?.aborted) {
            reject(new StaleJobError(jobId));
          } else {
            resolve(result);
          }
        } catch (err) {
          reject(err as Error);
        }
      });
    }

    return new Promise<EquityResult>((resolve, reject) => {
      const onAbort = () => {
        if (this.pending.has(jobId)) {
          this.pending.delete(jobId);
          worker.postMessage({ type: 'CANCEL', jobId });
          reject(new StaleJobError(jobId));
        }
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      this.pending.set(jobId, {
        resolve: (res) => {
          signal?.removeEventListener('abort', onAbort);
          resolve(res);
        },
        reject: (err) => {
          signal?.removeEventListener('abort', onAbort);
          reject(err);
        },
      });

      worker.postMessage({
        type: 'COMPUTE',
        jobId,
        request,
      });
    });
  }

  get currentJobId(): number {
    return this.latestJobId;
  }

  dispose(): void {
    for (const [id, entry] of this.pending.entries()) {
      entry.reject(new StaleJobError(id));
    }
    this.pending.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
