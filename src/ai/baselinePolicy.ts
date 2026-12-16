import { evaluateSevenScoreFast } from '../domain/equity';
import { decideBotAction } from '../poker/botAi';
import { evaluateHand } from '../poker/evaluator';
import { observationToSanitizedTableState, sanitizeBotAction } from './observation';
import {
  aiDifficultyToLegacy,
  type AiDifficulty,
  type BotPolicy,
  type PolicyContext,
  type PolicyDecision,
  type PokerObservation,
} from './types';

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * Fast bitmask-based river nuts / board-split check (zero hidden info used).
 */
export function checkRiverGuaranteeFast(
  obs: PokerObservation
): 'board_split' | 'unbeatable' | null {
  if (obs.boardCodes.length !== 5) return null;
  const [h0, h1] = obs.heroCardCodes;
  const [b0, b1, b2, b3, b4] = obs.boardCodes;
  const heroScore = evaluateSevenScoreFast(h0, h1, b0, b1, b2, b3, b4);

  const unseen: number[] = [];
  for (let c = 0; c < 52; c++) {
    if (
      c === h0 ||
      c === h1 ||
      c === b0 ||
      c === b1 ||
      c === b2 ||
      c === b3 ||
      c === b4
    ) {
      continue;
    }
    unseen.push(c);
  }

  for (let i = 0; i < unseen.length; i++) {
    const c1 = unseen[i];
    for (let j = 0; j < i; j++) {
      if (evaluateSevenScoreFast(c1, unseen[j], b0, b1, b2, b3, b4) > heroScore) {
        return null;
      }
    }
  }

  // Only check board-play when unbeatable (rare path, <1% of rivers)
  const playsBoard =
    evaluateHand([...obs.heroCards, ...obs.board]).score ===
    evaluateHand([...obs.board]).score;
  return playsBoard ? 'board_split' : 'unbeatable';
}

export const BASELINE_POLICY_VERSION = 'baseline-v1.0.0';

/**
 * Frozen wrapper around the legacy `src/poker/botAi.ts` heuristic engine.
 * Operates exclusively on a strictly sanitized PokerTableState reconstructed
 * from `PokerObservation`, making hidden-card leakage structurally impossible.
 */
export function createBaselinePolicy(difficulty: AiDifficulty = 'balanced'): BotPolicy {
  const legacyDiff = aiDifficultyToLegacy(difficulty);
  return {
    id: `baseline_${difficulty}`,
    version: BASELINE_POLICY_VERSION,
    difficulty,
    decide(obs: PokerObservation, ctx?: Partial<PolicyContext>): PolicyDecision {
      const t0 = nowMs();
      const rng = ctx?.rng ?? Math.random;

      const guarantee = checkRiverGuaranteeFast(obs);
      if (
        guarantee === 'board_split' ||
        (guarantee === 'unbeatable' && !obs.legalActions.canBetOrRaise)
      ) {
        const raw = { type: obs.legalActions.canCheck ? 'check' : 'call' } as const;
        const { action, repaired } = sanitizeBotAction(raw, obs.legalActions);
        return {
          action,
          provenance: 'baseline_heuristic',
          policyVersion: BASELINE_POLICY_VERSION,
          fallbackUsed: repaired,
          fallbackReason: repaired ? 'legal_action_repair' : undefined,
          computeMs: Math.max(0, nowMs() - t0),
        };
      }

      const sanitizedState = observationToSanitizedTableState(obs, legacyDiff);
      const raw = decideBotAction(
        sanitizedState,
        obs.actingSeatIndex,
        obs.legalActions,
        obs.effectivePotOdds,
        rng
      );
      const { action, repaired } = sanitizeBotAction(raw, obs.legalActions);
      return {
        action,
        provenance: repaired ? 'baseline_safety_fallback' : 'baseline_heuristic',
        policyVersion: BASELINE_POLICY_VERSION,
        fallbackUsed: repaired,
        fallbackReason: repaired ? 'legal_action_repair' : undefined,
        computeMs: Math.max(0, nowMs() - t0),
      };
    },
  };
}
