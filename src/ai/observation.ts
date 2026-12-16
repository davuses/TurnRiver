import {
  computeEffectivePotOdds,
  getLegalActions,
  type LegalActions,
  type PokerTableState,
  type TablePhase,
  type TableSeat,
} from '../poker/tableEngine';
import type { Street } from '../poker/types';
import { cardsToCardCodes, holeCardsToCodes } from './cardBridge';
import type { BotAction, ObservedSeat, PokerObservation } from './types';

function phaseToStreet(phase: TablePhase): Street {
  if (phase === 'FLOP') return 'flop';
  if (phase === 'TURN') return 'turn';
  if (phase === 'RIVER' || phase === 'SHOWDOWN') return 'river';
  return 'preflop';
}

function roundBb(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * Builds a strictly sanitized PokerObservation for the acting seat.
 * Opponents' hole cards, undealt deck, rabbit-hunt boards, and RIT boards are omitted.
 */
export function createPokerObservation(
  state: PokerTableState,
  seatIndex: number
): PokerObservation {
  const actingSeat = state.seats[seatIndex];
  if (!actingSeat) {
    throw new Error(`Invalid acting seatIndex: ${seatIndex}`);
  }
  if (!actingSeat.cards) {
    throw new Error(`Acting seat ${seatIndex} has no hole cards`);
  }

  const legalActions = getLegalActions(state, seatIndex);
  const effectivePotOdds = computeEffectivePotOdds(state, actingSeat);

  const heroCards: readonly [typeof actingSeat.cards[0], typeof actingSeat.cards[1]] = [
    { rank: actingSeat.cards[0].rank, suit: actingSeat.cards[0].suit },
    { rank: actingSeat.cards[1].rank, suit: actingSeat.cards[1].suit },
  ];
  const board = state.board.map((c) => ({ rank: c.rank, suit: c.suit }));

  const seats: ObservedSeat[] = state.seats.map((s) => ({
    seatIndex: s.seatIndex,
    name: s.name,
    isHero: s.isHero,
    archetype: s.archetype,
    position: s.position,
    stackBb: s.stackBb,
    streetBetBb: s.streetBetBb,
    totalInvestedBb: s.totalInvestedBb,
    hasCards: s.cards !== null,
    folded: s.folded,
    allIn: s.allIn,
    actedThisStreet: s.actedThisStreet,
    lastActionText: s.lastActionText,
    lastActionSpec: s.lastActionSpec ? { ...s.lastActionSpec } : undefined,
    didVpipThisHand: s.didVpipThisHand,
    didPfrThisHand: s.didPfrThisHand,
    didThreeBetThisHand: s.didThreeBetThisHand,
    hadThreeBetOppThisHand: s.hadThreeBetOppThisHand,
    didSawFlopThisHand: s.didSawFlopThisHand,
    hadCbetOppThisHand: s.hadCbetOppThisHand,
    hadFoldToCbetOppThisHand: s.hadFoldToCbetOppThisHand,
    stats: { ...s.stats },
  }));

  // Copy only public action log items (exclude any post-showdown show_hand entries if ever present)
  const actionLog = state.actionLog
    .filter((entry) => entry.actionSpec?.kind !== 'show_hand')
    .map((entry) => ({
      ...entry,
      actionSpec: entry.actionSpec ? { ...entry.actionSpec } : undefined,
    }));

  return {
    observationVersion: 1,
    config: {
      ...state.config,
      botArchetypes: [...state.config.botArchetypes],
    },
    handNumber: state.handNumber,
    phase: state.phase,
    street: phaseToStreet(state.phase),
    buttonSeatIndex: state.buttonSeatIndex,
    actingSeatIndex: seatIndex,
    preflopAggressorSeatIndex: state.preflopAggressorSeatIndex,
    preflopRaiseCount: state.preflopRaiseCount,
    flopCbetActive: Boolean(state.flopCbetActive),
    potBb: state.potBb,
    currentBetBb: state.currentBetBb,
    minRaiseBb: state.minRaiseBb,
    lastFullRaiseIncrementBb: state.lastFullRaiseIncrementBb,
    callOnlySeatIndices: state.callOnlySeatIndices ? [...state.callOnlySeatIndices] : [],
    heroCards,
    heroCardCodes: holeCardsToCodes(heroCards),
    board,
    boardCodes: cardsToCardCodes(board),
    seats,
    actionLog,
    legalActions: { ...legalActions },
    effectivePotOdds: { ...effectivePotOdds },
  };
}

/**
 * Reconstructs a minimal, strictly sanitized PokerTableState from a PokerObservation
 * so legacy policies (like BaselinePolicy wrapping botAi.ts) can run with zero access
 * to opponents' private cards or the undealt deck.
 */
export function observationToSanitizedTableState(
  obs: PokerObservation,
  difficultyOverride?: 'casual' | 'standard' | 'pro'
): PokerTableState {
  const seats: TableSeat[] = obs.seats.map((s) => ({
    seatIndex: s.seatIndex,
    name: s.name,
    isHero: s.isHero,
    archetype: s.archetype,
    position: s.position,
    stackBb: s.stackBb,
    streetBetBb: s.streetBetBb,
    totalInvestedBb: s.totalInvestedBb,
    cards:
      s.seatIndex === obs.actingSeatIndex
        ? [
            { rank: obs.heroCards[0].rank, suit: obs.heroCards[0].suit },
            { rank: obs.heroCards[1].rank, suit: obs.heroCards[1].suit },
          ]
        : null,
    folded: s.folded,
    allIn: s.allIn,
    actedThisStreet: s.actedThisStreet,
    lastActionText: s.lastActionText,
    lastActionSpec: s.lastActionSpec ? { ...s.lastActionSpec } : undefined,
    didVpipThisHand: s.didVpipThisHand,
    didPfrThisHand: s.didPfrThisHand,
    didThreeBetThisHand: s.didThreeBetThisHand,
    hadThreeBetOppThisHand: s.hadThreeBetOppThisHand,
    didSawFlopThisHand: s.didSawFlopThisHand,
    hadCbetOppThisHand: s.hadCbetOppThisHand,
    hadFoldToCbetOppThisHand: s.hadFoldToCbetOppThisHand,
    stats: { ...s.stats },
  }));

  return {
    config: {
      ...obs.config,
      botArchetypes: [...obs.config.botArchetypes],
      botDifficulty: difficultyOverride ?? obs.config.botDifficulty,
    },
    handNumber: obs.handNumber,
    phase: obs.phase,
    buttonSeatIndex: obs.buttonSeatIndex,
    actingSeatIndex: obs.actingSeatIndex,
    preflopAggressorSeatIndex: obs.preflopAggressorSeatIndex,
    preflopRaiseCount: obs.preflopRaiseCount,
    flopCbetActive: obs.flopCbetActive,
    potBb: obs.potBb,
    currentBetBb: obs.currentBetBb,
    minRaiseBb: obs.minRaiseBb,
    lastFullRaiseIncrementBb: obs.lastFullRaiseIncrementBb,
    callOnlySeatIndices: [...obs.callOnlySeatIndices],
    board: obs.board.map((c) => ({ rank: c.rank, suit: c.suit })),
    deck: [],
    seats,
    actionLog: obs.actionLog.map((e) => ({
      ...e,
      actionSpec: e.actionSpec ? { ...e.actionSpec } : undefined,
    })),
    heroAudits: [],
    winnerSummary: null,
    winnerSpec: null,
    winnerSeatIndices: [],
  };
}

/**
 * Checks whether an action is strictly legal under LegalActions.
 */
export function isActionLegal(action: BotAction, legal: Readonly<LegalActions>): boolean {
  const canCall = legal.callAmountBb > 0;
  if (action.type === 'fold') return legal.canFold;
  if (action.type === 'check') return legal.canCheck;
  if (action.type === 'call') return canCall;
  if (action.type === 'raise') {
    if (!legal.canBetOrRaise) return false;
    if (action.raiseToBb === undefined || !Number.isFinite(action.raiseToBb)) return false;
    return (
      action.raiseToBb >= legal.minTotalBetBb - 1e-6 &&
      action.raiseToBb <= legal.maxTotalBetBb + 1e-6
    );
  }
  return false;
}

/**
 * Guarantees a strictly legal BotAction, reporting whether repair was required.
 */
export function sanitizeBotAction(
  action: BotAction,
  legal: Readonly<LegalActions>
): { action: BotAction; repaired: boolean } {
  const canCall = legal.callAmountBb > 0;
  if (action.type === 'raise') {
    if (legal.canBetOrRaise) {
      const raw =
        action.raiseToBb !== undefined && Number.isFinite(action.raiseToBb)
          ? action.raiseToBb
          : legal.minTotalBetBb;
      const clamped = Math.max(
        legal.minTotalBetBb,
        Math.min(legal.maxTotalBetBb, roundBb(raw))
      );
      const repaired =
        action.raiseToBb === undefined ||
        !Number.isFinite(action.raiseToBb) ||
        Math.abs(clamped - action.raiseToBb) > 0.11;
      return {
        action: { type: 'raise', raiseToBb: clamped },
        repaired,
      };
    }
    if (canCall) return { action: { type: 'call' }, repaired: true };
    if (legal.canCheck) return { action: { type: 'check' }, repaired: true };
    return { action: { type: 'fold' }, repaired: true };
  }

  if (action.type === 'call') {
    if (canCall) return { action: { type: 'call' }, repaired: false };
    if (legal.canCheck) return { action: { type: 'check' }, repaired: true };
    return { action: { type: 'fold' }, repaired: true };
  }

  if (action.type === 'check') {
    if (legal.canCheck) return { action: { type: 'check' }, repaired: false };
    if (canCall) return { action: { type: 'call' }, repaired: true };
    return { action: { type: 'fold' }, repaired: true };
  }

  // fold
  if (legal.canFold) return { action: { type: 'fold' }, repaired: false };
  if (legal.canCheck) return { action: { type: 'check' }, repaired: true };
  if (canCall) return { action: { type: 'call' }, repaired: true };
  return {
    action: { type: 'raise', raiseToBb: legal.minTotalBetBb },
    repaired: true,
  };
}
