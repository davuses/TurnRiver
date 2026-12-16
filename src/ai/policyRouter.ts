import type { PokerTableState } from '../poker/tableEngine';
import { createBaselinePolicy } from './baselinePolicy';
import { createExpertPolicy } from './expertPolicy';
import { createPokerObservation, isActionLegal, sanitizeBotAction } from './observation';
import { createSharpPolicy } from './sharpPolicy';
import {
  normalizeAiDifficulty,
  type AiDifficulty,
  type AnyBotDifficulty,
  type BotPolicy,
  type PolicyContext,
  type PolicyDecision,
  type PokerObservation,
} from './types';

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

const DEFAULT_POLICIES: Record<AiDifficulty, BotPolicy> = {
  relaxed: createBaselinePolicy('relaxed'),
  balanced: createBaselinePolicy('balanced'),
  sharp: createSharpPolicy(),
  expert: createExpertPolicy(),
};

const policyRegistry: Record<AiDifficulty, BotPolicy> = { ...DEFAULT_POLICIES };

export function registerDifficultyPolicy(difficulty: AiDifficulty, policy: BotPolicy): void {
  policyRegistry[difficulty] = policy;
}

export function getPolicyForDifficulty(difficulty: AnyBotDifficulty | undefined): BotPolicy {
  const norm = normalizeAiDifficulty(difficulty);
  return policyRegistry[norm];
}

export function resolveDefaultTimeBudgetMs(speed: PolicyContext['speed']): number {
  if (speed === 'instant') return 40;
  if (speed === 'fast') return 110;
  return 240;
}

/**
 * Executes a BotPolicy on a sanitized PokerObservation with strict legal-action
 * verification and automatic fallback to frozen Balanced baseline on error.
 */
export function runPolicySafely(
  policy: BotPolicy,
  obs: PokerObservation,
  ctx?: Partial<PolicyContext>
): PolicyDecision {
  const speed = ctx?.speed ?? obs.config.speed ?? 'normal';
  const fullCtx: PolicyContext = {
    rng: ctx?.rng ?? Math.random,
    speed,
    timeBudgetMs: ctx?.timeBudgetMs ?? resolveDefaultTimeBudgetMs(speed),
    allowAdaptation: ctx?.allowAdaptation ?? true,
  };

  const t0 = nowMs();
  try {
    const decision = policy.decide(obs, fullCtx);
    if (!isActionLegal(decision.action, obs.legalActions)) {
      const { action } = sanitizeBotAction(decision.action, obs.legalActions);
      return {
        ...decision,
        action,
        fallbackUsed: true,
        fallbackReason: 'illegal_action_repaired',
        computeMs: Math.max(0, nowMs() - t0),
      };
    }
    return decision;
  } catch (err) {
    const fallback = DEFAULT_POLICIES.balanced.decide(obs, fullCtx);
    const { action } = sanitizeBotAction(fallback.action, obs.legalActions);
    return {
      action,
      provenance: 'baseline_safety_fallback',
      policyVersion: policy.version,
      fallbackUsed: true,
      fallbackReason: err instanceof Error ? `exception:${err.message}` : 'exception',
      computeMs: Math.max(0, nowMs() - t0),
    };
  }
}

/**
 * Convenience entry point from a full PokerTableState: constructs the sanitized
 * PokerObservation (stripping all hidden info) and runs the routed policy.
 */
export function decideFromTableState(
  state: PokerTableState,
  seatIndex: number,
  options?: {
    difficulty?: AnyBotDifficulty;
    policy?: BotPolicy;
    ctx?: Partial<PolicyContext>;
  }
): PolicyDecision {
  const obs = createPokerObservation(state, seatIndex);
  const policy =
    options?.policy ??
    getPolicyForDifficulty(options?.difficulty ?? state.config.botDifficulty);
  return runPolicySafely(policy, obs, options?.ctx);
}
