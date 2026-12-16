import { getPolicyForDifficulty, resolveDefaultTimeBudgetMs, runPolicySafely } from '../ai/policyRouter';
import { ensureSolverAssetsLoaded } from '../ai/solverAssets';
import {
  normalizeAiDifficulty,
  type AiDifficulty,
  type PolicyDecision,
  type PokerObservation,
} from '../ai/types';
import type { BotSpeed } from '../poker/tableEngine';

export type BotAiWorkerRequest =
  | {
      readonly type: 'PRELOAD_SOLVER';
      readonly baseUrl?: string;
    }
  | {
      readonly type: 'DECIDE';
      readonly requestId: number;
      readonly token: string;
      readonly observation: PokerObservation;
      readonly difficulty: AiDifficulty;
      readonly speed: BotSpeed;
      readonly timeBudgetMs?: number;
      readonly baseUrl?: string;
    };

export type BotAiWorkerResponse =
  | {
      readonly type: 'PRELOADED';
      readonly loaded: boolean;
    }
  | {
      readonly type: 'DECISION';
      readonly requestId: number;
      readonly token: string;
      readonly decision: PolicyDecision;
    }
  | {
      readonly type: 'ERROR';
      readonly requestId: number;
      readonly token: string;
      readonly message: string;
    };

self.onmessage = async (event: MessageEvent<BotAiWorkerRequest>) => {
  const msg = event.data;

  if (msg.type === 'PRELOAD_SOLVER') {
    const assets = await ensureSolverAssetsLoaded(msg.baseUrl);
    const resp: BotAiWorkerResponse = {
      type: 'PRELOADED',
      loaded: assets !== null,
    };
    self.postMessage(resp);
    return;
  }

  if (msg.type === 'DECIDE') {
    try {
      const difficulty = normalizeAiDifficulty(msg.difficulty);
      if (difficulty === 'expert') {
        await ensureSolverAssetsLoaded(msg.baseUrl);
      }
      const policy = getPolicyForDifficulty(difficulty);
      const timeBudgetMs = msg.timeBudgetMs ?? resolveDefaultTimeBudgetMs(msg.speed);
      const decision = runPolicySafely(policy, msg.observation, {
        speed: msg.speed,
        timeBudgetMs,
      });
      const resp: BotAiWorkerResponse = {
        type: 'DECISION',
        requestId: msg.requestId,
        token: msg.token,
        decision,
      };
      self.postMessage(resp);
    } catch (err) {
      const resp: BotAiWorkerResponse = {
        type: 'ERROR',
        requestId: msg.requestId,
        token: msg.token,
        message: err instanceof Error ? err.message : String(err),
      };
      self.postMessage(resp);
    }
  }
};
