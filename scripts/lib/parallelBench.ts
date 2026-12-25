import os from 'node:os';
import { Worker } from 'node:worker_threads';
import {
  mergeBenchmarkChunks,
  runBenchmarkChunk,
  type BenchmarkChunkResult,
  type BenchmarkMode,
  type BenchmarkReport,
} from '../../src/ai/benchmark';
import { ensureSolverAssetsLoaded } from '../../src/ai/solverAssets';
import type { PolicyContext } from '../../src/ai/types';
import type { BotArchetype } from '../../src/poker/tableEngine';
import {
  buildPolicyFromSpec,
  type BenchWorkerRequest,
  type BenchWorkerResponse,
  type SerializablePolicySpec,
} from './benchWorker';

export type { SerializablePolicySpec };

export interface ParallelBenchmarkConfig {
  mode: BenchmarkMode;
  candidate: SerializablePolicySpec;
  opponent: SerializablePolicySpec;
  dealSets: number;
  seed?: string;
  speed?: PolicyContext['speed'];
  timeBudgetMs?: number;
  archetypes?: BotArchetype[];
  freezeClock?: boolean;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * Extracts only tsx loader/preflight flags from process.execArgv so Worker threads
 * load TypeScript cleanly under both `tsx scripts/...` and `tsx --test ...`.
 */
function buildWorkerExecArgv(): string[] {
  const argv = process.execArgv;
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--require' || arg === '-r' || arg === '--import') {
      const next = argv[i + 1];
      if (next && next.toLowerCase().includes('tsx')) {
        out.push(arg, next);
        i++;
      }
      continue;
    }
    if (
      (arg.startsWith('--require=') || arg.startsWith('--import=')) &&
      arg.toLowerCase().includes('tsx')
    ) {
      out.push(arg);
    }
  }
  return out;
}

interface PendingJob {
  resolve: (chunk: BenchmarkChunkResult) => void;
  reject: (err: Error) => void;
}

export class BenchmarkWorkerPool {
  readonly size: number;
  private readonly workers: Worker[] = [];
  private readonly pending = new Map<number, PendingJob>();
  private nextRequestId = 1;
  private nextWorkerIdx = 0;
  private closed = false;

  constructor(workerCount?: number) {
    const defaultWorkers = Math.max(1, os.cpus().length - 1);
    this.size = Math.max(1, Math.floor(workerCount ?? defaultWorkers));
  }

  private ensureWorkers(): void {
    if (this.closed) {
      throw new Error('BenchmarkWorkerPool is closed');
    }
    if (this.workers.length > 0 || this.size <= 1) return;

    const workerUrl = new URL('./benchWorker.ts', import.meta.url);
    const execArgv = buildWorkerExecArgv();

    for (let i = 0; i < this.size; i++) {
      const worker = new Worker(workerUrl, { execArgv });
      worker.on('message', (msg: BenchWorkerResponse) => {
        const job = this.pending.get(msg.requestId);
        if (!job) return;
        this.pending.delete(msg.requestId);
        if (msg.error || !msg.chunk) {
          job.reject(new Error(msg.error ?? 'Worker returned empty chunk'));
        } else {
          job.resolve(msg.chunk);
        }
      });
      worker.on('error', (err) => {
        for (const [, job] of this.pending) {
          job.reject(err instanceof Error ? err : new Error(String(err)));
        }
        this.pending.clear();
      });
      worker.on('exit', (code) => {
        if (code !== 0 && !this.closed) {
          for (const [, job] of this.pending) {
            job.reject(new Error(`Benchmark worker exited with code ${code}`));
          }
          this.pending.clear();
        }
      });
      this.workers.push(worker);
    }
  }

  runSlice(req: Omit<BenchWorkerRequest, 'requestId'>): Promise<BenchmarkChunkResult> {
    this.ensureWorkers();
    const requestId = this.nextRequestId++;
    const worker = this.workers[this.nextWorkerIdx % this.workers.length];
    this.nextWorkerIdx++;
    return new Promise<BenchmarkChunkResult>((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });
      worker.postMessage({ ...req, requestId } satisfies BenchWorkerRequest);
    });
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    const toClose = this.workers.splice(0, this.workers.length);
    await Promise.all(toClose.map((w) => w.terminate()));
  }
}

export async function runParallelBenchmark(
  cfg: ParallelBenchmarkConfig,
  workerCount?: number,
  sharedPool?: BenchmarkWorkerPool
): Promise<BenchmarkReport> {
  const tStart = nowMs();
  const seed = cfg.seed ?? `turnriver-bench-${cfg.mode}-v1`;
  const targetWorkers = Math.max(
    1,
    Math.min(
      Math.max(1, cfg.dealSets),
      sharedPool ? sharedPool.size : Math.floor(workerCount ?? Math.max(1, os.cpus().length - 1))
    )
  );

  // Build policy metadata once
  const candMeta = buildPolicyFromSpec(cfg.candidate);
  const oppMeta = buildPolicyFromSpec(cfg.opponent);

  if (targetWorkers <= 1 || cfg.dealSets <= 1) {
    await ensureSolverAssetsLoaded();
    const origNow = performance.now;
    if (cfg.freezeClock) {
      performance.now = () => 0;
    }
    let chunk: BenchmarkChunkResult;
    try {
      chunk = runBenchmarkChunk(
        {
          mode: cfg.mode,
          candidate: candMeta,
          opponent: oppMeta,
          dealSets: cfg.dealSets,
          seed,
          speed: cfg.speed,
          timeBudgetMs: cfg.timeBudgetMs,
          archetypes: cfg.archetypes,
        },
        0,
        cfg.dealSets
      );
    } finally {
      if (cfg.freezeClock) {
        performance.now = origNow;
      }
    }
    return mergeBenchmarkChunks([chunk], {
      mode: cfg.mode,
      candidateId: candMeta.id,
      candidateVersion: candMeta.version,
      opponentId: oppMeta.id,
      opponentVersion: oppMeta.version,
      seed,
      dealSets: cfg.dealSets,
      elapsedMs: nowMs() - tStart,
    });
  }

  const ownedPool = sharedPool ? null : new BenchmarkWorkerPool(targetWorkers);
  const pool = sharedPool ?? ownedPool!;

  try {
    const baseChunk = Math.floor(cfg.dealSets / targetWorkers);
    const remainder = cfg.dealSets % targetWorkers;
    const tasks: Promise<BenchmarkChunkResult>[] = [];
    let cursor = 0;

    for (let i = 0; i < targetWorkers; i++) {
      const size = baseChunk + (i < remainder ? 1 : 0);
      if (size <= 0) continue;
      const setStart = cursor;
      const setEnd = cursor + size;
      cursor = setEnd;
      tasks.push(
        pool.runSlice({
          mode: cfg.mode,
          candidate: cfg.candidate,
          opponent: cfg.opponent,
          dealSets: cfg.dealSets,
          setStart,
          setEnd,
          seed,
          speed: cfg.speed,
          timeBudgetMs: cfg.timeBudgetMs,
          archetypes: cfg.archetypes,
          freezeClock: cfg.freezeClock,
        })
      );
    }

    const chunks = await Promise.all(tasks);
    return mergeBenchmarkChunks(chunks, {
      mode: cfg.mode,
      candidateId: candMeta.id,
      candidateVersion: candMeta.version,
      opponentId: oppMeta.id,
      opponentVersion: oppMeta.version,
      seed,
      dealSets: cfg.dealSets,
      elapsedMs: nowMs() - tStart,
    });
  } finally {
    if (ownedPool) {
      await ownedPool.close();
    }
  }
}
