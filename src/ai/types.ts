import type { CardCode } from '../domain/cards';
import type { Card, Position, Street } from '../poker/types';
import type {
  ArenaConfig,
  BotArchetype,
  BotDifficulty,
  BotSpeed,
  LegalActions,
  SeatHudStats,
  TableActionLogItem,
  TableActionSpec,
  TablePhase,
} from '../poker/tableEngine';

export type AiDifficulty = 'relaxed' | 'balanced' | 'sharp' | 'expert';

export const AI_DIFFICULTIES: readonly AiDifficulty[] = [
  'relaxed',
  'balanced',
  'sharp',
  'expert',
] as const;

/**
 * Normalizes both legacy ('casual' | 'standard' | 'pro') and v3
 * ('relaxed' | 'balanced' | 'sharp' | 'expert') difficulty strings.
 */
export function normalizeAiDifficulty(raw: unknown): AiDifficulty {
  if (raw === 'relaxed' || raw === 'casual') return 'relaxed';
  if (raw === 'balanced' || raw === 'standard') return 'balanced';
  if (raw === 'sharp' || raw === 'pro') return 'sharp';
  if (raw === 'expert') return 'expert';
  return 'balanced';
}

export function aiDifficultyToLegacy(diff: AiDifficulty): 'casual' | 'standard' | 'pro' {
  if (diff === 'relaxed') return 'casual';
  if (diff === 'balanced') return 'standard';
  return 'pro';
}

export type BotActionType = 'fold' | 'check' | 'call' | 'raise';

export interface BotAction {
  type: BotActionType;
  raiseToBb?: number;
}

export type PolicyProvenance =
  | 'baseline_heuristic'
  | 'sharp_range_ev'
  | 'preflop_gto_table'
  | 'flop_blueprint_hybrid'
  | 'turn_abstracted_dcfr'
  | 'river_dcfr_solved'
  | 'multiway_native_ev'
  | 'sharp_multiway_fallback'
  | 'baseline_safety_fallback';

/**
 * Publicly observable seat state. Strictly excludes opponent private cards.
 */
export interface ObservedSeat {
  readonly seatIndex: number;
  readonly name: string;
  readonly isHero: boolean;
  readonly archetype: BotArchetype | 'Hero';
  readonly position: Position;
  readonly stackBb: number;
  readonly streetBetBb: number;
  readonly totalInvestedBb: number;
  readonly hasCards: boolean;
  readonly folded: boolean;
  readonly allIn: boolean;
  readonly actedThisStreet: boolean;
  readonly lastActionText: string;
  readonly lastActionSpec?: TableActionSpec;
  readonly didVpipThisHand: boolean;
  readonly didPfrThisHand: boolean;
  readonly didThreeBetThisHand: boolean;
  readonly hadThreeBetOppThisHand: boolean;
  readonly didSawFlopThisHand?: boolean;
  readonly hadCbetOppThisHand?: boolean;
  readonly hadFoldToCbetOppThisHand?: boolean;
  readonly stats: Readonly<SeatHudStats>;
}

/**
 * Strictly sanitized observation passed to every BotPolicy.
 * Guarantees opponents' hole cards and undealt deck cards are never exposed.
 */
export interface PokerObservation {
  readonly observationVersion: 1;
  readonly config: Readonly<ArenaConfig>;
  readonly handNumber: number;
  readonly phase: TablePhase;
  readonly street: Street;
  readonly buttonSeatIndex: number;
  readonly actingSeatIndex: number;
  readonly preflopAggressorSeatIndex: number | null;
  readonly preflopRaiseCount: number;
  readonly flopCbetActive: boolean;
  readonly potBb: number;
  readonly currentBetBb: number;
  readonly minRaiseBb: number;
  readonly lastFullRaiseIncrementBb?: number;
  readonly callOnlySeatIndices: readonly number[];
  readonly heroCards: readonly [Card, Card];
  readonly heroCardCodes: readonly [CardCode, CardCode];
  readonly board: readonly Card[];
  readonly boardCodes: readonly CardCode[];
  readonly seats: readonly ObservedSeat[];
  readonly actionLog: readonly TableActionLogItem[];
  readonly legalActions: Readonly<LegalActions>;
  readonly effectivePotOdds: Readonly<{
    effectiveToCall: number;
    effectivePotBb: number;
    reqEq: number;
  }>;
}

export interface PolicyContext {
  readonly rng: () => number;
  readonly timeBudgetMs: number;
  readonly speed: BotSpeed;
  readonly allowAdaptation: boolean;
}

export interface PolicyDecision {
  readonly action: BotAction;
  readonly provenance: PolicyProvenance;
  readonly policyVersion: string;
  readonly fallbackUsed: boolean;
  readonly fallbackReason?: string;
  readonly actionProbs?: Partial<Record<BotActionType, number>>;
  readonly evByAction?: Partial<Record<BotActionType, number>>;
  readonly exploitabilityPctPot?: number;
  readonly computeMs: number;
}

export interface BotPolicy {
  readonly id: string;
  readonly version: string;
  readonly difficulty: AiDifficulty;
  decide(obs: PokerObservation, ctx?: Partial<PolicyContext>): PolicyDecision;
}

export type AnyBotDifficulty = BotDifficulty | AiDifficulty;
