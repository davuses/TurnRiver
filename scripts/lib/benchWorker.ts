import { parentPort } from 'node:worker_threads';
import { createBaselinePolicy } from '../../src/ai/baselinePolicy';
import {
  runBenchmarkChunk,
  type BenchmarkChunkResult,
  type BenchmarkMode,
} from '../../src/ai/benchmark';
import type { DeepPartialExpertParams } from '../../src/ai/expertParams';
import { createExpertPolicy } from '../../src/ai/expertPolicy';
import { createSharpPolicy } from '../../src/ai/sharpPolicy';
import { ensureSolverAssetsLoaded } from '../../src/ai/solverAssets';
import type { BotPolicy, PolicyContext } from '../../src/ai/types';
import type { BotArchetype } from '../../src/poker/tableEngine';
import { createProbePolicy, type ProbeBotId } from './probeBots';

export type SerializablePolicySpec =
  | { kind: 'baseline'; difficulty: 'relaxed' | 'balanced' }
  | { kind: 'sharp' }
  | {
      kind: 'expert';
      id?: string;
      version?: string;
      params?: DeepPartialExpertParams;
    }
  | { kind: 'probe'; id: ProbeBotId };

export interface BenchWorkerRequest {
  requestId: number;
  mode: BenchmarkMode;
  candidate: SerializablePolicySpec;
  opponent: SerializablePolicySpec;
  dealSets: number;
  setStart: number;
  setEnd: number;
  seed: string;
  speed?: PolicyContext['speed'];
  timeBudgetMs?: number;
  archetypes?: BotArchetype[];
  freezeClock?: boolean;
}

export interface BenchWorkerResponse {
  requestId: number;
  chunk?: BenchmarkChunkResult;
  error?: string;
}

export function buildPolicyFromSpec(spec: SerializablePolicySpec): BotPolicy {
  if (spec.kind === 'baseline') return createBaselinePolicy(spec.difficulty);
  if (spec.kind === 'sharp') return createSharpPolicy();
  if (spec.kind === 'probe') return createProbePolicy(spec.id);
  return createExpertPolicy({
    id: spec.id,
    version: spec.version,
    params: spec.params,
  });
}

if (parentPort) {
  const port = parentPort;
  let assetsReady: Promise<unknown> | null = null;

  port.on('message', async (req: BenchWorkerRequest) => {
    try {
      if (!assetsReady) {
        assetsReady = ensureSolverAssetsLoaded();
      }
      await assetsReady;

      const candidate = buildPolicyFromSpec(req.candidate);
      const opponent = buildPolicyFromSpec(req.opponent);
      const origNow = performance.now;
      if (req.freezeClock) {
        performance.now = () => 0;
      }
      let chunk: BenchmarkChunkResult;
      try {
        chunk = runBenchmarkChunk(
          {
            mode: req.mode,
            candidate,
            opponent,
            dealSets: req.dealSets,
            seed: req.seed,
            speed: req.speed,
            timeBudgetMs: req.timeBudgetMs,
            archetypes: req.archetypes,
          },
          req.setStart,
          req.setEnd
        );
      } finally {
        if (req.freezeClock) {
          performance.now = origNow;
        }
      }
      const msg: BenchWorkerResponse = { requestId: req.requestId, chunk };
      port.postMessage(msg);
    } catch (err) {
      const msg: BenchWorkerResponse = {
        requestId: req.requestId,
        error: err instanceof Error ? err.stack ?? err.message : String(err),
      };
      port.postMessage(msg);
    }
  });
}
