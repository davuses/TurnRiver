import { type CardCode, assertValidUniqueCards, formatCardCode } from './cards';
import { evaluateBestFromOracle } from './evaluatorOracle';
import { type PotLayer, buildPots, settlePots } from './pots';
import { type Seed256, createShuffledDeck } from './prng';
import {
  type Chips,
  DIGITAL_NLHE_CASH_V1,
  type RulesetConfig,
  assertChips,
  validateRulesetConfig,
} from './rulesets';

export type Street = 'PREFLOP' | 'FLOP' | 'TURN' | 'RIVER' | 'SHOWDOWN' | 'COMPLETE';

/** Invariant: ACTIVE seats strictly have stack > 0; reaching stack === 0 transitions immediately to ALL_IN. */
export type SeatStatus = 'ACTIVE' | 'FOLDED' | 'ALL_IN' | 'SITTING_OUT';

export interface SeatConfig {
  readonly seatIndex: number;
  readonly playerId: string;
  readonly stack: Chips;
  readonly sittingOut?: boolean;
}

export interface PublicSeatState {
  readonly seatIndex: number;
  readonly playerId: string;
  readonly stack: Chips;
  readonly streetCommitted: Chips;
  readonly totalCommitted: Chips;
  readonly status: SeatStatus;
  /** Wager level immediately after player's last VOLUNTARY action on current street.
   *  MUST remain null after forced blind/ante posts (TDA 2026 Rule 49). */
  readonly lastVoluntaryActionLevel: Chips | null;
  readonly revealedHoleCards: readonly [CardCode, CardCode] | null;
}

export interface StreetBettingState {
  readonly street: Street;
  /** Nominal live wager target on this street (preflop initialized to ruleset.bigBlind). */
  readonly currentWagerW: Chips;
  /** Full bet/raise increment in force (seeded to bigBlind; never shrunk by short all-ins). */
  readonly fullRaiseIncrementR: Chips;
  readonly lastAggressorSeat: number | null;
  readonly pendingActors: readonly number[];
}

export interface LegalActions {
  readonly seatIndex: number;
  readonly canFold: boolean;
  /** True iff facing 0 to call so UI can apply free-fold teaching safeguard (UD-03 / R04). */
  readonly isFreeFold: boolean;
  readonly canCheck: boolean;
  readonly callAmount: Chips | null;
  readonly canBet: boolean;
  readonly canRaise: boolean;
  /** Total street commitment bounds (targetStreetCommitment, never delta). */
  readonly minWagerTo: Chips | null;
  readonly maxWagerTo: Chips | null;
  readonly isShortAllInOnly: boolean;
}

export type PlayerCommand =
  | { readonly seatIndex: number; readonly kind: 'FOLD' }
  | { readonly seatIndex: number; readonly kind: 'CHECK' }
  | { readonly seatIndex: number; readonly kind: 'CALL' }
  | { readonly seatIndex: number; readonly kind: 'BET'; readonly targetStreetCommitment: Chips }
  | { readonly seatIndex: number; readonly kind: 'RAISE'; readonly targetStreetCommitment: Chips };

export type PublicDomainEvent =
  | {
      readonly type: 'HAND_STARTED';
      readonly handId: string;
      readonly rulesetId: string;
      readonly buttonSeat: number;
      readonly sbSeat: number;
      readonly bbSeat: number;
    }
  | {
      readonly type: 'BLIND_POSTED';
      readonly seatIndex: number;
      readonly blindKind: 'SB' | 'BB' | 'ANTE';
      readonly amount: Chips;
      readonly isAllIn: boolean;
    }
  | {
      readonly type: 'PLAYER_ACTED';
      readonly street: Street;
      readonly seatIndex: number;
      readonly kind: PlayerCommand['kind'];
      readonly addedChips: Chips;
      readonly streetCommittedAfter: Chips;
      readonly isAllIn: boolean;
      readonly isShortAllIn: boolean;
    }
  | {
      readonly type: 'UNCALLED_BET_REFUNDED';
      readonly street: Street;
      readonly seatIndex: number;
      readonly amount: Chips;
    }
  | {
      readonly type: 'ALL_IN_HANDS_TABLED';
      readonly revealedBySeat: Readonly<Record<number, readonly [CardCode, CardCode]>>;
    }
  | {
      readonly type: 'STREET_DEALT';
      readonly street: 'FLOP' | 'TURN' | 'RIVER';
      readonly newCards: readonly CardCode[];
    }
  | {
      readonly type: 'HAND_SETTLED';
      readonly showdown: boolean;
      readonly pots: readonly PotLayer[];
      readonly payoutsBySeat: Readonly<Record<number, Chips>>;
    };

export interface PlayerObservation {
  readonly handId: string;
  readonly rulesetId: string;
  readonly street: Street;
  readonly buttonSeat: number;
  readonly sbSeat: number;
  readonly bbSeat: number;
  readonly board: readonly CardCode[];
  readonly pots: readonly PotLayer[];
  readonly totalPot: Chips;
  readonly seats: readonly PublicSeatState[];
  readonly betting: StreetBettingState;
  readonly actorSeatIndex: number | null;
  readonly viewerSeatIndex: number | null;
  readonly viewerHoleCards: readonly [CardCode, CardCode] | null;
  readonly viewerLegalActions: LegalActions | null;
  readonly publicEvents: readonly PublicDomainEvent[];
  readonly terminal: boolean;
}

export interface HandInitialSetup {
  readonly handId: string;
  readonly ruleset: RulesetConfig;
  readonly buttonSeat: number;
  readonly seatConfigs: readonly SeatConfig[];
  readonly deckSeed: Seed256;
  /** Optional explicit deck override for deterministic rule fixtures (52 unique CardCodes). */
  readonly explicitDeck?: readonly CardCode[];
}

export interface InternalHandLog {
  readonly schemaVersion: 1;
  readonly initialSetup: HandInitialSetup;
  readonly commands: readonly PlayerCommand[];
  readonly terminalStateHash: string;
}

/**
 * Internal-only engine state. Holds private deck, seed, and unrevealed hole cards.
 * MUST NEVER be passed directly to UI renderers, bots, or pre-reveal drill graders (REQ-ENG-02).
 */
export interface EngineHandState {
  readonly handId: string;
  readonly ruleset: RulesetConfig;
  readonly initialSetup: HandInitialSetup;
  readonly initialTotalChips: Chips;
  readonly buttonSeat: number;
  readonly sbSeat: number;
  readonly bbSeat: number;
  readonly seatCount: number;
  readonly street: Street;
  readonly deck: readonly CardCode[];
  readonly deckCursor: number;
  readonly holeCardsBySeat: Readonly<Record<number, readonly [CardCode, CardCode]>>;
  readonly board: readonly CardCode[];
  readonly seats: readonly PublicSeatState[];
  readonly betting: StreetBettingState;
  readonly actorSeatIndex: number | null;
  readonly pots: readonly PotLayer[];
  readonly events: readonly PublicDomainEvent[];
  readonly commands: readonly PlayerCommand[];
  readonly settled: boolean;
  readonly terminal: boolean;
}

export interface ReviewHandSnapshot {
  readonly handId: string;
  readonly terminal: boolean;
  readonly buttonSeat: number;
  readonly board: readonly CardCode[];
  readonly holeCardsBySeat: Readonly<Record<number, readonly [CardCode, CardCode]>>;
  readonly seats: readonly PublicSeatState[];
  readonly pots: readonly PotLayer[];
  readonly events: readonly PublicDomainEvent[];
  readonly commands: readonly PlayerCommand[];
}

export class RuleViolationError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'RuleViolationError';
    this.code = code;
  }
}

export type EngineResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: RuleViolationError };

interface MutableSeat {
  seatIndex: number;
  playerId: string;
  stack: Chips;
  streetCommitted: Chips;
  totalCommitted: Chips;
  status: SeatStatus;
  lastVoluntaryActionLevel: Chips | null;
  revealedHoleCards: readonly [CardCode, CardCode] | null;
}

function isLive(status: SeatStatus): boolean {
  return status === 'ACTIVE' || status === 'ALL_IN';
}

function nextSeatClockwise(
  seats: readonly { seatIndex: number; status: SeatStatus }[],
  fromSeat: number,
  predicate: (s: { seatIndex: number; status: SeatStatus }) => boolean
): number | null {
  const n = seats.length;
  for (let offset = 1; offset <= n; offset++) {
    const idx = (fromSeat + offset) % n;
    if (predicate(seats[idx])) {
      return idx;
    }
  }
  return null;
}

function assertChipConservation(
  seats: readonly { stack: Chips; totalCommitted: Chips }[],
  initialTotalChips: Chips,
  settled: boolean,
  context: string
): void {
  let sumStacks = 0;
  let sumCommitted = 0;
  for (const s of seats) {
    assertChips(s.stack, `${context}:stack`);
    assertChips(s.totalCommitted, `${context}:totalCommitted`);
    sumStacks += s.stack;
    sumCommitted += s.totalCommitted;
  }
  const actual = settled ? sumStacks : sumStacks + sumCommitted;
  if (actual !== initialTotalChips) {
    throw new Error(
      `Chip conservation violated at ${context}: actual=${actual}, expected=${initialTotalChips} (settled=${settled})`
    );
  }
}

/**
 * Advances button seat for the next hand per ruleset buttonPolicy (MOVING_BUTTON or DEAD_BUTTON).
 */
export function advanceButtonSeat(
  previousButtonSeat: number,
  seatStacks: readonly { seatIndex: number; stack: Chips; sittingOut?: boolean }[],
  policy: RulesetConfig['buttonPolicy'] = 'MOVING_BUTTON'
): number {
  const n = seatStacks.length;
  if (policy === 'DEAD_BUTTON') {
    return (previousButtonSeat + 1) % n;
  }
  // MOVING_BUTTON: advance clockwise to the next eligible funded seat
  for (let offset = 1; offset <= n; offset++) {
    const idx = (previousButtonSeat + offset) % n;
    const s = seatStacks[idx];
    if (!s.sittingOut && s.stack > 0) {
      return idx;
    }
  }
  return previousButtonSeat;
}

function computeEffectiveTargetW(
  seats: readonly Pick<PublicSeatState, 'seatIndex' | 'stack' | 'streetCommitted' | 'status'>[],
  seatIndex: number,
  currentWagerW: Chips
): { effectiveTargetW: Chips; otherActiveWithChipsCount: number } {
  let otherActiveWithChipsCount = 0;
  let maxOtherLiveCommitted = 0;

  for (const s of seats) {
    if (s.seatIndex === seatIndex) continue;
    if (s.status === 'ACTIVE' && s.stack > 0) {
      otherActiveWithChipsCount++;
    }
    if (isLive(s.status) && s.streetCommitted > maxOtherLiveCommitted) {
      maxOtherLiveCommitted = s.streetCommitted;
    }
  }

  const effectiveTargetW =
    otherActiveWithChipsCount > 0
      ? currentWagerW
      : Math.min(currentWagerW, maxOtherLiveCommitted);

  return { effectiveTargetW, otherActiveWithChipsCount };
}

function computeLegalActionsInternal(
  street: Street,
  terminal: boolean,
  actorSeatIndex: number | null,
  seats: readonly PublicSeatState[],
  betting: StreetBettingState,
  ruleset: RulesetConfig,
  seatIndex: number
): LegalActions {
  const empty: LegalActions = {
    seatIndex,
    canFold: false,
    isFreeFold: false,
    canCheck: false,
    callAmount: null,
    canBet: false,
    canRaise: false,
    minWagerTo: null,
    maxWagerTo: null,
    isShortAllInOnly: false,
  };

  if (
    terminal ||
    street === 'SHOWDOWN' ||
    street === 'COMPLETE' ||
    actorSeatIndex === null ||
    actorSeatIndex !== seatIndex
  ) {
    return empty;
  }

  const seat = seats[seatIndex];
  if (!seat || seat.status !== 'ACTIVE' || seat.stack <= 0) {
    return empty;
  }

  const { effectiveTargetW, otherActiveWithChipsCount } = computeEffectiveTargetW(
    seats,
    seatIndex,
    betting.currentWagerW
  );

  const owed = Math.max(0, effectiveTargetW - seat.streetCommitted);
  const canCheck = owed === 0;
  const callAmount = owed > 0 ? Math.min(owed, seat.stack) : null;
  const canFold = true; // Rules engine allows fold; isFreeFold flags UI safeguard (UD-03 / R04)
  const isFreeFold = canCheck;

  let canBet = false;
  let canRaise = false;
  let minWagerTo: Chips | null = null;
  let maxWagerTo: Chips | null = null;
  let isShortAllInOnly = false;

  const canContestFurther = otherActiveWithChipsCount > 0 && seat.stack > (callAmount ?? 0);

  if (canContestFurther) {
    if (street !== 'PREFLOP' && betting.currentWagerW === 0) {
      // Postflop opening bet
      canBet = true;
      maxWagerTo = seat.streetCommitted + seat.stack;
      if (maxWagerTo < ruleset.bigBlind) {
        minWagerTo = maxWagerTo;
        isShortAllInOnly = true;
      } else {
        minWagerTo = ruleset.bigBlind;
        isShortAllInOnly = false;
      }
    } else {
      // Facing live wager W (including preflop nominal bring-in W >= bigBlind)
      const raiseRightsOpen =
        seat.lastVoluntaryActionLevel === null ||
        betting.currentWagerW - seat.lastVoluntaryActionLevel >= betting.fullRaiseIncrementR;

      if (raiseRightsOpen) {
        const fullMinTo = betting.currentWagerW + betting.fullRaiseIncrementR;
        const playerMaxTo = seat.streetCommitted + seat.stack;
        if (playerMaxTo > betting.currentWagerW) {
          canRaise = true;
          maxWagerTo = playerMaxTo;
          if (playerMaxTo >= fullMinTo) {
            minWagerTo = fullMinTo;
            isShortAllInOnly = false;
          } else {
            minWagerTo = playerMaxTo;
            isShortAllInOnly = true;
          }
        }
      }
    }
  }

  return {
    seatIndex,
    canFold,
    isFreeFold,
    canCheck,
    callAmount,
    canBet,
    canRaise,
    minWagerTo,
    maxWagerTo,
    isShortAllInOnly,
  };
}

/**
 * Prunes any pending seat that is no longer ACTIVE or has zero meaningful decision
 * (owed === 0 AND no other ACTIVE seat with chips behind — e.g. FIX-SHORT-BB-ALONE).
 */
function pruneUnnecessaryPendingActors(
  pending: number[],
  seats: readonly MutableSeat[],
  currentWagerW: Chips
): number[] {
  return pending.filter((seatIdx) => {
    const s = seats[seatIdx];
    if (!s || s.status !== 'ACTIVE' || s.stack <= 0) return false;
    const { effectiveTargetW, otherActiveWithChipsCount } = computeEffectiveTargetW(
      seats,
      seatIdx,
      currentWagerW
    );
    const owed = Math.max(0, effectiveTargetW - s.streetCommitted);
    return owed > 0 || otherActiveWithChipsCount > 0;
  });
}

function selectNextPendingActor(
  seats: readonly MutableSeat[],
  afterSeat: number,
  pending: readonly number[]
): number | null {
  if (pending.length === 0) return null;
  const pendingSet = new Set(pending);
  const n = seats.length;
  for (let offset = 1; offset <= n; offset++) {
    const idx = (afterSeat + offset) % n;
    if (pendingSet.has(idx)) {
      return idx;
    }
  }
  return null;
}

function refundUncalledStreetExcess(
  street: Street,
  seats: MutableSeat[],
  events: PublicDomainEvent[]
): void {
  const participants = seats.filter((s) => s.status !== 'SITTING_OUT' || s.streetCommitted > 0);
  if (participants.length === 0) return;

  const sorted = [...participants].sort((a, b) => b.streetCommitted - a.streetCommitted);
  const top = sorted[0];
  const second = sorted.length >= 2 ? sorted[1].streetCommitted : 0;
  if (top.streetCommitted > second) {
    const excess = top.streetCommitted - second;
    top.stack += excess;
    top.streetCommitted -= excess;
    top.totalCommitted -= excess;
    // If a refunded seat had gone ALL_IN solely due to uncalled chips, it becomes ACTIVE again.
    if (top.status === 'ALL_IN' && top.stack > 0) {
      top.status = 'ACTIVE';
    }
    events.push({
      type: 'UNCALLED_BET_REFUNDED',
      street,
      seatIndex: top.seatIndex,
      amount: excess,
    });
  }
}

function finalizeSettlement(
  seats: MutableSeat[],
  holeCardsBySeat: Readonly<Record<number, readonly [CardCode, CardCode]>>,
  board: readonly CardCode[],
  buttonSeat: number,
  seatCount: number,
  showdown: boolean,
  events: PublicDomainEvent[]
): readonly PotLayer[] {
  const built = buildPots(
    seats.map((s) => ({
      seatIndex: s.seatIndex,
      totalCommitted: s.totalCommitted,
      status: s.status,
    }))
  );

  // If any remaining uncalled excess slipped through (should already be 0 after per-street refund), refund cleanly.
  if (built.refundSeatIndex !== null && built.refundAmount > 0) {
    const s = seats[built.refundSeatIndex];
    s.stack += built.refundAmount;
    s.totalCommitted -= built.refundAmount;
    events.push({
      type: 'UNCALLED_BET_REFUNDED',
      street: showdown ? 'SHOWDOWN' : 'COMPLETE',
      seatIndex: built.refundSeatIndex,
      amount: built.refundAmount,
    });
  }

  const handScores: Record<number, number> = {};
  if (showdown) {
    for (const s of seats) {
      if (isLive(s.status)) {
        const hole = holeCardsBySeat[s.seatIndex];
        s.revealedHoleCards = hole;
        handScores[s.seatIndex] = evaluateBestFromOracle([...hole, ...board]).score;
      }
    }
  }

  const settlement = settlePots(built.pots, handScores, buttonSeat, seatCount);

  for (const s of seats) {
    const won = settlement.totalWonBySeat[s.seatIndex] ?? 0;
    s.stack += won;
    s.streetCommitted = 0;
    s.totalCommitted = 0;
  }

  events.push({
    type: 'HAND_SETTLED',
    showdown,
    pots: built.pots,
    payoutsBySeat: settlement.totalWonBySeat,
  });

  return built.pots;
}

function resolveAfterStreetOrDeal(
  state: {
    street: Street;
    seats: MutableSeat[];
    betting: {
      currentWagerW: Chips;
      fullRaiseIncrementR: Chips;
      lastAggressorSeat: number | null;
      pendingActors: number[];
    };
    actorSeatIndex: number | null;
    board: CardCode[];
    deck: readonly CardCode[];
    deckCursor: number;
    holeCardsBySeat: Readonly<Record<number, readonly [CardCode, CardCode]>>;
    buttonSeat: number;
    seatCount: number;
    ruleset: RulesetConfig;
    events: PublicDomainEvent[];
    pots: readonly PotLayer[];
    settled: boolean;
    terminal: boolean;
  },
  lastActorSeat: number
): void {
  // 1. Single-survivor short-circuit (R02 / R07: exclude FOLDED and SITTING_OUT)
  const live = state.seats.filter((s) => isLive(s.status));
  if (live.length === 1) {
    refundUncalledStreetExcess(state.street, state.seats, state.events);
    state.pots = finalizeSettlement(
      state.seats,
      state.holeCardsBySeat,
      state.board,
      state.buttonSeat,
      state.seatCount,
      false,
      state.events
    );
    state.street = 'COMPLETE';
    state.actorSeatIndex = null;
    state.betting.pendingActors = [];
    state.settled = true;
    state.terminal = true;
    return;
  }

  // 2. Check if any pending actor still has an unresolved legal decision
  state.betting.pendingActors = pruneUnnecessaryPendingActors(
    state.betting.pendingActors,
    state.seats,
    state.betting.currentWagerW
  );

  if (state.betting.pendingActors.length > 0) {
    state.actorSeatIndex = selectNextPendingActor(
      state.seats,
      lastActorSeat,
      state.betting.pendingActors
    );
    state.pots = buildPots(
      state.seats.map((s) => ({
        seatIndex: s.seatIndex,
        totalCommitted: s.totalCommitted,
        status: s.status,
      })),
      { extractUncalledRefund: false }
    ).pots;
    return;
  }

  // 3. Current street closed -> refund any uncalled excess on this street first
  refundUncalledStreetExcess(state.street, state.seats, state.events);

  // Re-check single survivor after street closure (defensive)
  const liveAfterClose = state.seats.filter((s) => isLive(s.status));
  if (liveAfterClose.length === 1) {
    state.pots = finalizeSettlement(
      state.seats,
      state.holeCardsBySeat,
      state.board,
      state.buttonSeat,
      state.seatCount,
      false,
      state.events
    );
    state.street = 'COMPLETE';
    state.actorSeatIndex = null;
    state.settled = true;
    state.terminal = true;
    return;
  }

  // 4. River closed -> Showdown
  if (state.street === 'RIVER') {
    state.street = 'SHOWDOWN';
    state.pots = finalizeSettlement(
      state.seats,
      state.holeCardsBySeat,
      state.board,
      state.buttonSeat,
      state.seatCount,
      true,
      state.events
    );
    state.street = 'COMPLETE';
    state.actorSeatIndex = null;
    state.settled = true;
    state.terminal = true;
    return;
  }

  // 5. Check whether further contested betting can occur on remaining streets
  const contestable = state.seats.filter((s) => s.status === 'ACTIVE' && s.stack > 0);
  if (contestable.length <= 1) {
    // Table all live hands before runout (TDA Rule 17)
    const revealedBySeat: Record<number, readonly [CardCode, CardCode]> = {};
    for (const s of liveAfterClose) {
      const hole = state.holeCardsBySeat[s.seatIndex];
      s.revealedHoleCards = hole;
      revealedBySeat[s.seatIndex] = hole;
    }
    state.events.push({
      type: 'ALL_IN_HANDS_TABLED',
      revealedBySeat,
    });

    // Clear street commitments before runout
    for (const s of state.seats) {
      s.streetCommitted = 0;
      s.lastVoluntaryActionLevel = null;
    }

    // Deal remaining board streets with zero phantom betting
    if (state.board.length === 0) {
      const flop = state.deck.slice(state.deckCursor, state.deckCursor + 3);
      state.deckCursor += 3;
      state.board.push(...flop);
      state.events.push({ type: 'STREET_DEALT', street: 'FLOP', newCards: flop });
    }
    if (state.board.length === 3) {
      const turn = state.deck.slice(state.deckCursor, state.deckCursor + 1);
      state.deckCursor += 1;
      state.board.push(...turn);
      state.events.push({ type: 'STREET_DEALT', street: 'TURN', newCards: turn });
    }
    if (state.board.length === 4) {
      const river = state.deck.slice(state.deckCursor, state.deckCursor + 1);
      state.deckCursor += 1;
      state.board.push(...river);
      state.events.push({ type: 'STREET_DEALT', street: 'RIVER', newCards: river });
    }

    state.street = 'SHOWDOWN';
    state.pots = finalizeSettlement(
      state.seats,
      state.holeCardsBySeat,
      state.board,
      state.buttonSeat,
      state.seatCount,
      true,
      state.events
    );
    state.street = 'COMPLETE';
    state.actorSeatIndex = null;
    state.betting.currentWagerW = 0;
    state.betting.fullRaiseIncrementR = state.ruleset.bigBlind;
    state.betting.pendingActors = [];
    state.settled = true;
    state.terminal = true;
    return;
  }

  // 6. Advance to next betting street (FLOP / TURN / RIVER)
  let nextStreet: 'FLOP' | 'TURN' | 'RIVER';
  let dealCount: number;
  if (state.street === 'PREFLOP') {
    nextStreet = 'FLOP';
    dealCount = 3;
  } else if (state.street === 'FLOP') {
    nextStreet = 'TURN';
    dealCount = 1;
  } else {
    nextStreet = 'RIVER';
    dealCount = 1;
  }

  const newCards = state.deck.slice(state.deckCursor, state.deckCursor + dealCount);
  state.deckCursor += dealCount;
  state.board.push(...newCards);
  state.events.push({ type: 'STREET_DEALT', street: nextStreet, newCards });

  for (const s of state.seats) {
    s.streetCommitted = 0;
    s.lastVoluntaryActionLevel = null;
  }

  const pendingNext = state.seats
    .filter((s) => s.status === 'ACTIVE' && s.stack > 0)
    .map((s) => s.seatIndex);

  state.street = nextStreet;
  state.betting.currentWagerW = 0;
  state.betting.fullRaiseIncrementR = state.ruleset.bigBlind;
  state.betting.lastAggressorSeat = null;
  state.betting.pendingActors = pendingNext;
  state.actorSeatIndex = selectNextPendingActor(state.seats, state.buttonSeat, pendingNext);
  state.pots = buildPots(
    state.seats.map((s) => ({
      seatIndex: s.seatIndex,
      totalCommitted: s.totalCommitted,
      status: s.status,
    })),
    { extractUncalledRefund: false }
  ).pots;
}

/**
 * Creates a new deterministic NLHE hand under the specified RulesetConfig and 256-bit seed.
 */
export function createHand(setup: HandInitialSetup): EngineHandState {
  const ruleset = setup.ruleset ?? DIGITAL_NLHE_CASH_V1;
  validateRulesetConfig(ruleset);

  const seatCount = setup.seatConfigs.length;
  if (seatCount < ruleset.minSeats || seatCount > ruleset.maxSeats) {
    throw new RuleViolationError(
      'INVALID_SEAT_COUNT',
      `Seat count ${seatCount} outside ${ruleset.minSeats}..${ruleset.maxSeats}`
    );
  }
  if (!Number.isInteger(setup.buttonSeat) || setup.buttonSeat < 0 || setup.buttonSeat >= seatCount) {
    throw new RuleViolationError('INVALID_BUTTON', `Invalid buttonSeat: ${setup.buttonSeat}`);
  }

  const seats: MutableSeat[] = setup.seatConfigs.map((cfg, idx) => {
    if (cfg.seatIndex !== idx) {
      throw new RuleViolationError(
        'NON_CONTIGUOUS_SEATS',
        `Expected seatConfig[${idx}].seatIndex === ${idx}, got ${cfg.seatIndex}`
      );
    }
    assertChips(cfg.stack, `seat[${idx}].stack`);
    const sittingOut = Boolean(cfg.sittingOut) || cfg.stack === 0;
    return {
      seatIndex: idx,
      playerId: cfg.playerId,
      stack: cfg.stack,
      streetCommitted: 0,
      totalCommitted: 0,
      status: sittingOut ? 'SITTING_OUT' : 'ACTIVE',
      lastVoluntaryActionLevel: null,
      revealedHoleCards: null,
    };
  });

  const initialTotalChips = seats.reduce((sum, s) => sum + s.stack, 0);
  const participating = seats.filter((s) => s.status === 'ACTIVE');
  if (participating.length < 2) {
    throw new RuleViolationError(
      'INSUFFICIENT_PLAYERS',
      `At least 2 funded active seats required to deal a hand, found ${participating.length}`
    );
  }

  const deck = setup.explicitDeck ? [...setup.explicitDeck] : createShuffledDeck(setup.deckSeed);
  if (deck.length !== 52) {
    throw new RuleViolationError('INVALID_DECK', `Deck must contain 52 cards, got ${deck.length}`);
  }
  assertValidUniqueCards(deck, 'createHand:deck');

  const isHeadsUp = participating.length === 2;
  let sbSeat: number;
  let bbSeat: number;

  if (isHeadsUp) {
    // TDA Rule 36-C / RRoP §4.3: Heads-Up Button IS Small Blind
    sbSeat =
      seats[setup.buttonSeat].status === 'ACTIVE'
        ? setup.buttonSeat
        : nextSeatClockwise(seats, setup.buttonSeat, (s) => s.status === 'ACTIVE')!;
    bbSeat = nextSeatClockwise(seats, sbSeat, (s) => s.status === 'ACTIVE')!;
  } else {
    sbSeat = nextSeatClockwise(seats, setup.buttonSeat, (s) => s.status === 'ACTIVE')!;
    bbSeat = nextSeatClockwise(seats, sbSeat, (s) => s.status === 'ACTIVE')!;
  }

  const events: PublicDomainEvent[] = [
    {
      type: 'HAND_STARTED',
      handId: setup.handId,
      rulesetId: ruleset.rulesetId,
      buttonSeat: setup.buttonSeat,
      sbSeat,
      bbSeat,
    },
  ];

  // Deal 2 private hole cards per participating seat starting clockwise from left of button
  let deckCursor = 0;
  const dealOrder: number[] = [];
  for (let offset = 1; offset <= seatCount; offset++) {
    const idx = (setup.buttonSeat + offset) % seatCount;
    if (seats[idx].status === 'ACTIVE') {
      dealOrder.push(idx);
    }
  }
  const holeCardsBySeat: Record<number, [CardCode, CardCode]> = {};
  for (const seatIdx of dealOrder) {
    const c1 = deck[deckCursor++];
    const c2 = deck[deckCursor++];
    holeCardsBySeat[seatIdx] = [c1, c2];
  }

  // Post forced blinds (leaving lastVoluntaryActionLevel === null!)
  const postForced = (seatIdx: number, nominal: Chips, kind: 'SB' | 'BB' | 'ANTE') => {
    const s = seats[seatIdx];
    const amt = Math.min(nominal, s.stack);
    s.stack -= amt;
    s.streetCommitted += amt;
    s.totalCommitted += amt;
    if (s.stack === 0) {
      s.status = 'ALL_IN';
    }
    events.push({
      type: 'BLIND_POSTED',
      seatIndex: seatIdx,
      blindKind: kind,
      amount: amt,
      isAllIn: s.status === 'ALL_IN',
    });
  };

  if (ruleset.antePolicy === 'CLASSIC_ANTE' && ruleset.anteAmount > 0) {
    for (const seatIdx of dealOrder) {
      postForced(seatIdx, ruleset.anteAmount, 'ANTE');
    }
  } else if (ruleset.antePolicy === 'BB_ANTE' && ruleset.anteAmount > 0) {
    postForced(bbSeat, ruleset.anteAmount, 'ANTE');
  }

  postForced(sbSeat, ruleset.smallBlind, 'SB');
  postForced(bbSeat, ruleset.bigBlind, 'BB');

  const pendingPreflop = seats
    .filter((s) => s.status === 'ACTIVE' && s.stack > 0)
    .map((s) => s.seatIndex);

  const mutable = {
    street: 'PREFLOP' as Street,
    seats,
    betting: {
      currentWagerW: ruleset.bigBlind, // Nominal bring-in (R03)
      fullRaiseIncrementR: ruleset.bigBlind,
      lastAggressorSeat: null as number | null,
      pendingActors: pendingPreflop,
    },
    actorSeatIndex: null as number | null,
    board: [] as CardCode[],
    deck,
    deckCursor,
    holeCardsBySeat,
    buttonSeat: setup.buttonSeat,
    seatCount,
    ruleset,
    events,
    pots: [] as readonly PotLayer[],
    settled: false,
    terminal: false,
  };

  // Preflop starts left of BB (in HU, left of BB is SB = Button!)
  resolveAfterStreetOrDeal(mutable, bbSeat);

  assertChipConservation(mutable.seats, initialTotalChips, mutable.settled, 'createHand');

  return {
    handId: setup.handId,
    ruleset,
    initialSetup: setup,
    initialTotalChips,
    buttonSeat: setup.buttonSeat,
    sbSeat,
    bbSeat,
    seatCount,
    street: mutable.street,
    deck: mutable.deck,
    deckCursor: mutable.deckCursor,
    holeCardsBySeat: mutable.holeCardsBySeat,
    board: mutable.board,
    seats: mutable.seats.map((s) => ({ ...s })),
    betting: {
      street: mutable.street,
      currentWagerW: mutable.betting.currentWagerW,
      fullRaiseIncrementR: mutable.betting.fullRaiseIncrementR,
      lastAggressorSeat: mutable.betting.lastAggressorSeat,
      pendingActors: [...mutable.betting.pendingActors],
    },
    actorSeatIndex: mutable.actorSeatIndex,
    pots: mutable.pots,
    events: mutable.events,
    commands: [],
    settled: mutable.settled,
    terminal: mutable.terminal,
  };
}

export function getLegalActions(state: EngineHandState, seatIndex: number): LegalActions {
  return computeLegalActionsInternal(
    state.street,
    state.terminal,
    state.actorSeatIndex,
    state.seats,
    state.betting,
    state.ruleset,
    seatIndex
  );
}

/**
 * Produces a strictly isolated per-viewer PublicObservation (REQ-ENG-02 / R06).
 * Never leaks deck order, replay seed, or unrevealed opponent hole cards.
 */
export function getObservation(
  state: EngineHandState,
  viewerSeatIndex: number | null
): PlayerObservation {
  const viewerHoleCards =
    viewerSeatIndex !== null && state.holeCardsBySeat[viewerSeatIndex]
      ? state.holeCardsBySeat[viewerSeatIndex]
      : null;

  const viewerLegalActions =
    viewerSeatIndex !== null ? getLegalActions(state, viewerSeatIndex) : null;

  const totalPot = state.pots.reduce((sum, p) => sum + p.amount, 0);

  return {
    handId: state.handId,
    rulesetId: state.ruleset.rulesetId,
    street: state.street,
    buttonSeat: state.buttonSeat,
    sbSeat: state.sbSeat,
    bbSeat: state.bbSeat,
    board: [...state.board],
    pots: state.pots.map((p) => ({
      amount: p.amount,
      eligibleSeatIndices: [...p.eligibleSeatIndices],
    })),
    totalPot,
    seats: state.seats.map((s) => ({ ...s })),
    betting: {
      ...state.betting,
      pendingActors: [...state.betting.pendingActors],
    },
    actorSeatIndex: state.actorSeatIndex,
    viewerSeatIndex,
    viewerHoleCards,
    viewerLegalActions,
    publicEvents: [...state.events],
    terminal: state.terminal,
  };
}

/**
 * Explicit post-hand (or sandbox-opted) full reveal snapshot.
 */
export function getReviewSnapshot(
  state: EngineHandState,
  opts: { allowUnfinishedSandbox?: boolean } = {}
): ReviewHandSnapshot {
  if (!state.terminal && !opts.allowUnfinishedSandbox) {
    throw new RuleViolationError(
      'HAND_NOT_TERMINAL',
      'ReviewHandSnapshot requires a completed hand unless allowUnfinishedSandbox is explicitly enabled'
    );
  }
  return {
    handId: state.handId,
    terminal: state.terminal,
    buttonSeat: state.buttonSeat,
    board: [...state.board],
    holeCardsBySeat: { ...state.holeCardsBySeat },
    seats: state.seats.map((s) => ({ ...s })),
    pots: state.pots.map((p) => ({
      amount: p.amount,
      eligibleSeatIndices: [...p.eligibleSeatIndices],
    })),
    events: [...state.events],
    commands: [...state.commands],
  };
}

/**
 * Pure, immutable state reducer. Rejects any illegal or out-of-turn command with RuleViolationError.
 */
export function applyAction(
  state: EngineHandState,
  command: PlayerCommand
): EngineResult<{ readonly nextState: EngineHandState; readonly newEvents: readonly PublicDomainEvent[] }> {
  if (state.terminal || state.settled) {
    return {
      ok: false,
      error: new RuleViolationError('HAND_COMPLETE', 'Cannot apply actions to a completed hand'),
    };
  }
  if (state.actorSeatIndex === null || command.seatIndex !== state.actorSeatIndex) {
    return {
      ok: false,
      error: new RuleViolationError(
        'OUT_OF_TURN',
        `Expected actor seat ${state.actorSeatIndex}, received command for seat ${command.seatIndex}`
      ),
    };
  }

  const legal = getLegalActions(state, command.seatIndex);
  const seats: MutableSeat[] = state.seats.map((s) => ({ ...s }));
  const actor = seats[command.seatIndex];
  const betting = {
    currentWagerW: state.betting.currentWagerW,
    fullRaiseIncrementR: state.betting.fullRaiseIncrementR,
    lastAggressorSeat: state.betting.lastAggressorSeat,
    pendingActors: [...state.betting.pendingActors],
  };
  const newEvents: PublicDomainEvent[] = [];

  // Remove actor from current pending set (will be re-evaluated if a raise occurs)
  betting.pendingActors = betting.pendingActors.filter((idx) => idx !== command.seatIndex);

  switch (command.kind) {
    case 'FOLD': {
      if (!legal.canFold) {
        return {
          ok: false,
          error: new RuleViolationError('ILLEGAL_FOLD', 'Fold is not legal in current state'),
        };
      }
      actor.status = 'FOLDED';
      actor.lastVoluntaryActionLevel = actor.streetCommitted;
      newEvents.push({
        type: 'PLAYER_ACTED',
        street: state.street,
        seatIndex: actor.seatIndex,
        kind: 'FOLD',
        addedChips: 0,
        streetCommittedAfter: actor.streetCommitted,
        isAllIn: false,
        isShortAllIn: false,
      });
      break;
    }

    case 'CHECK': {
      if (!legal.canCheck) {
        return {
          ok: false,
          error: new RuleViolationError(
            'ILLEGAL_CHECK',
            `Cannot check when facing ${legal.callAmount} chips to call`
          ),
        };
      }
      actor.lastVoluntaryActionLevel = actor.streetCommitted;
      newEvents.push({
        type: 'PLAYER_ACTED',
        street: state.street,
        seatIndex: actor.seatIndex,
        kind: 'CHECK',
        addedChips: 0,
        streetCommittedAfter: actor.streetCommitted,
        isAllIn: false,
        isShortAllIn: false,
      });
      break;
    }

    case 'CALL': {
      if (legal.callAmount === null || legal.callAmount <= 0) {
        return {
          ok: false,
          error: new RuleViolationError('ILLEGAL_CALL', 'Nothing to call; use CHECK instead'),
        };
      }
      const add = legal.callAmount;
      actor.stack -= add;
      actor.streetCommitted += add;
      actor.totalCommitted += add;
      if (actor.stack === 0) {
        actor.status = 'ALL_IN';
      }
      actor.lastVoluntaryActionLevel = actor.streetCommitted;
      newEvents.push({
        type: 'PLAYER_ACTED',
        street: state.street,
        seatIndex: actor.seatIndex,
        kind: 'CALL',
        addedChips: add,
        streetCommittedAfter: actor.streetCommitted,
        isAllIn: actor.status === 'ALL_IN',
        isShortAllIn: false,
      });
      break;
    }

    case 'BET':
    case 'RAISE': {
      const isBet = command.kind === 'BET';
      if (isBet && !legal.canBet) {
        return {
          ok: false,
          error: new RuleViolationError('ILLEGAL_BET', 'Opening bet is not legal in current state'),
        };
      }
      if (!isBet && !legal.canRaise) {
        return {
          ok: false,
          error: new RuleViolationError(
            'ILLEGAL_RAISE',
            'Raise is not legal (raise rights closed, no opponent can contest, or insufficient chips)'
          ),
        };
      }

      const target = command.targetStreetCommitment;
      if (!Number.isSafeInteger(target) || target <= 0) {
        return {
          ok: false,
          error: new RuleViolationError('INVALID_AMOUNT', `Invalid targetStreetCommitment: ${target}`),
        };
      }

      const minTo = legal.minWagerTo!;
      const maxTo = legal.maxWagerTo!;
      if (target < minTo || target > maxTo) {
        return {
          ok: false,
          error: new RuleViolationError(
            'WAGER_OUT_OF_BOUNDS',
            `targetStreetCommitment ${target} outside legal range [${minTo}, ${maxTo}]`
          ),
        };
      }

      const add = target - actor.streetCommitted;
      if (add <= 0 || add > actor.stack) {
        return {
          ok: false,
          error: new RuleViolationError('INVALID_WAGER_DELTA', `Invalid chip addition ${add}`),
        };
      }

      const prevW = betting.currentWagerW;
      const deltaOverW = target - prevW;
      const isFullWager = deltaOverW >= betting.fullRaiseIncrementR;
      const isShortAllIn = !isFullWager;

      if (isShortAllIn && target !== maxTo) {
        return {
          ok: false,
          error: new RuleViolationError(
            'SHORT_NON_ALL_IN',
            `Wager ${target} below full minimum ${prevW + betting.fullRaiseIncrementR} must be all-in (${maxTo})`
          ),
        };
      }

      actor.stack -= add;
      actor.streetCommitted = target;
      actor.totalCommitted += add;
      if (actor.stack === 0) {
        actor.status = 'ALL_IN';
      }
      actor.lastVoluntaryActionLevel = target;

      betting.currentWagerW = target;
      if (isFullWager) {
        // Full bet or full raise updates R and resets lastAggressorSeat
        betting.fullRaiseIncrementR = deltaOverW;
        betting.lastAggressorSeat = actor.seatIndex;
      }

      // Every other ACTIVE seat must now respond (their individual raise rights depend on W - L_j >= R)
      betting.pendingActors = seats
        .filter((s) => s.seatIndex !== actor.seatIndex && s.status === 'ACTIVE' && s.stack > 0)
        .map((s) => s.seatIndex);

      newEvents.push({
        type: 'PLAYER_ACTED',
        street: state.street,
        seatIndex: actor.seatIndex,
        kind: command.kind,
        addedChips: add,
        streetCommittedAfter: target,
        isAllIn: actor.status === 'ALL_IN',
        isShortAllIn,
      });
      break;
    }
  }

  const mutable = {
    street: state.street,
    seats,
    betting,
    actorSeatIndex: state.actorSeatIndex,
    board: [...state.board],
    deck: state.deck,
    deckCursor: state.deckCursor,
    holeCardsBySeat: state.holeCardsBySeat,
    buttonSeat: state.buttonSeat,
    seatCount: state.seatCount,
    ruleset: state.ruleset,
    events: newEvents,
    pots: state.pots,
    settled: false,
    terminal: false,
  };

  resolveAfterStreetOrDeal(mutable, command.seatIndex);

  assertChipConservation(
    mutable.seats,
    state.initialTotalChips,
    mutable.settled,
    `applyAction(${command.kind}@${command.seatIndex})`
  );

  const nextState: EngineHandState = {
    handId: state.handId,
    ruleset: state.ruleset,
    initialSetup: state.initialSetup,
    initialTotalChips: state.initialTotalChips,
    buttonSeat: state.buttonSeat,
    sbSeat: state.sbSeat,
    bbSeat: state.bbSeat,
    seatCount: state.seatCount,
    street: mutable.street,
    deck: mutable.deck,
    deckCursor: mutable.deckCursor,
    holeCardsBySeat: mutable.holeCardsBySeat,
    board: mutable.board,
    seats: mutable.seats.map((s) => ({ ...s })),
    betting: {
      street: mutable.street,
      currentWagerW: mutable.betting.currentWagerW,
      fullRaiseIncrementR: mutable.betting.fullRaiseIncrementR,
      lastAggressorSeat: mutable.betting.lastAggressorSeat,
      pendingActors: [...mutable.betting.pendingActors],
    },
    actorSeatIndex: mutable.actorSeatIndex,
    pots: mutable.pots,
    events: [...state.events, ...newEvents],
    commands: [...state.commands, command],
    settled: mutable.settled,
    terminal: mutable.terminal,
  };

  return { ok: true, value: { nextState, newEvents } };
}

/**
 * Deterministic canonical hash of EngineHandState (for exact replay verification TST-05).
 */
export function computeStateHash(state: EngineHandState): string {
  const payload = JSON.stringify({
    handId: state.handId,
    rulesetId: state.ruleset.rulesetId,
    street: state.street,
    buttonSeat: state.buttonSeat,
    board: state.board.map(formatCardCode),
    seats: state.seats.map((s) => ({
      i: s.seatIndex,
      st: s.stack,
      sc: s.streetCommitted,
      tc: s.totalCommitted,
      u: s.status,
      l: s.lastVoluntaryActionLevel,
    })),
    betting: state.betting,
    actor: state.actorSeatIndex,
    pots: state.pots,
    settled: state.settled,
    terminal: state.terminal,
    eventCount: state.events.length,
  });

  // Deterministic 64-bit FNV-1a hex digest
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < payload.length; i++) {
    h ^= BigInt(payload.charCodeAt(i));
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

export function exportInternalHandLog(state: EngineHandState): InternalHandLog {
  return {
    schemaVersion: 1,
    initialSetup: state.initialSetup,
    commands: [...state.commands],
    terminalStateHash: computeStateHash(state),
  };
}

export function replayFromEvents(log: InternalHandLog): EngineHandState {
  let current = createHand(log.initialSetup);
  for (let i = 0; i < log.commands.length; i++) {
    const res = applyAction(current, log.commands[i]);
    if (!res.ok) {
      throw new Error(`Replay failed at command #${i}: ${res.error.message}`);
    }
    current = res.value.nextState;
  }
  const actualHash = computeStateHash(current);
  if (actualHash !== log.terminalStateHash) {
    throw new Error(
      `Replay hash mismatch: expected ${log.terminalStateHash}, got ${actualHash}`
    );
  }
  return current;
}
