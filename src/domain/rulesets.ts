/**
 * All chip values inside src/domain/ MUST be non-negative safe integers in minor units
 * (e.g., 100 = 1.00 BB, 50 = 0.50 BB). Formatting to BB or decimals occurs strictly at UI boundaries.
 */
export type Chips = number;

export function assertChips(value: number, label = 'chips'): Chips {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Invalid ${label}: expected non-negative safe integer, got ${value}`);
  }
  return value;
}

export type ButtonPolicy = 'MOVING_BUTTON' | 'DEAD_BUTTON';
export type AntePolicy = 'NONE' | 'BB_ANTE' | 'CLASSIC_ANTE';
export type RakePolicy = 'NONE';
export type OddChipPolicy = 'CLOCKWISE_FROM_BUTTON_PER_POT';
export type ShortPostflopMinRaisePolicy = 'W_PLUS_R';

export interface RulesetConfig {
  readonly rulesetId: string;
  readonly description: string;
  readonly minSeats: number;
  readonly maxSeats: number;
  /** Integer minor units equal to 1.00 Big Blind (e.g. 100). */
  readonly chipUnitPerBb: Chips;
  readonly smallBlind: Chips;
  readonly bigBlind: Chips;
  readonly antePolicy: AntePolicy;
  readonly anteAmount: Chips;
  readonly rakePolicy: RakePolicy;
  readonly buttonPolicy: ButtonPolicy;
  readonly oddChipPolicy: OddChipPolicy;
  readonly shortPostflopMinRaisePolicy: ShortPostflopMinRaisePolicy;
}

/**
 * Canonical SPEC_V2 digital teaching ruleset:
 * 6-handed default cash-style NLHE, 0.5/1 BB blinds in integer minor units (50/100),
 * no ante, no rake, moving button, TDA 2026 / RRoP §14 inspired reopening & short-BB rules.
 * Explicitly versioned — does not claim universal live-room adjudication equivalence.
 */
export const DIGITAL_NLHE_CASH_V1: RulesetConfig = Object.freeze({
  rulesetId: 'digital-nlhe-cash-v1',
  description:
    'Versioned digital cash-style NLHE teaching ruleset (0.5/1 BB integer minor units, moving button, per-player full-increment reopening, clockwise odd-chip per pot).',
  minSeats: 2,
  maxSeats: 9,
  chipUnitPerBb: 100,
  smallBlind: 50,
  bigBlind: 100,
  antePolicy: 'NONE',
  anteAmount: 0,
  rakePolicy: 'NONE',
  buttonPolicy: 'MOVING_BUTTON',
  oddChipPolicy: 'CLOCKWISE_FROM_BUTTON_PER_POT',
  shortPostflopMinRaisePolicy: 'W_PLUS_R',
});

export function validateRulesetConfig(config: RulesetConfig): void {
  assertChips(config.chipUnitPerBb, 'chipUnitPerBb');
  assertChips(config.smallBlind, 'smallBlind');
  assertChips(config.bigBlind, 'bigBlind');
  assertChips(config.anteAmount, 'anteAmount');
  if (config.chipUnitPerBb <= 0) {
    throw new Error('chipUnitPerBb must be > 0');
  }
  if (config.smallBlind <= 0 || config.bigBlind <= 0 || config.bigBlind < config.smallBlind) {
    throw new Error('Blinds must satisfy bigBlind >= smallBlind > 0');
  }
  if (config.minSeats < 2 || config.maxSeats > 9 || config.minSeats > config.maxSeats) {
    throw new Error('Ruleset seat bounds must lie within 2..9');
  }
}

export function formatChipsAsBb(chips: Chips, chipUnitPerBb: Chips = DIGITAL_NLHE_CASH_V1.chipUnitPerBb): string {
  assertChips(chips, 'chips');
  const bb = chips / chipUnitPerBb;
  const rounded = Number(bb.toFixed(2));
  return `${rounded} BB`;
}
