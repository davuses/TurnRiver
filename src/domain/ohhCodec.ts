/**
 * Optional Open Hand History (OHH v1.4.9) Public-History Exchange Codec (SPEC_V2 REQ-REPLAY-01, TST-17).
 *
 * Contract:
 * - Strictly exports/imports PUBLIC hand history fields only.
 * - NEVER fabricates or leaks hidden/mucked opponent hole cards.
 * - Makes NO claim of lossless bit-identical round-trip from arbitrary external `.ohh` files
 *   (internal deterministic replay always uses InternalHandLog).
 * - Runs 100% locally in-browser with zero network upload.
 */

import { formatCardCode } from './cards';
import {
  type InternalHandLog,
  type PublicDomainEvent,
  getObservation,
  replayFromEvents,
} from './engine';

export const OHH_SPEC_VERSION = '1.4.9';

export interface OhhPlayer {
  readonly id: number;
  readonly seat: number;
  readonly name: string;
  readonly starting_stack: number;
}

export interface OhhAction {
  readonly action_number: number;
  readonly player_id: number;
  readonly action:
    | 'Post SB'
    | 'Post BB'
    | 'Post Ante'
    | 'Fold'
    | 'Check'
    | 'Call'
    | 'Bet'
    | 'Raise'
    | 'Shows Cards';
  readonly amount?: number;
  readonly is_allin?: boolean;
  readonly cards?: readonly string[];
}

export interface OhhRound {
  readonly id: number;
  readonly street: 'Preflop' | 'Flop' | 'Turn' | 'River' | 'Showdown';
  readonly cards?: readonly string[];
  readonly actions: readonly OhhAction[];
}

export interface OhhPotWin {
  readonly player_id: number;
  readonly win_amount: number;
}

export interface OhhPot {
  readonly number: number;
  readonly amount: number;
  readonly rake: number;
  readonly player_wins: readonly OhhPotWin[];
}

export interface OhhBody {
  readonly spec_version: string;
  readonly site_name: string;
  readonly game_number: string;
  readonly start_date_utc: string;
  readonly game_type: 'Holdem';
  readonly bet_limit: {
    readonly bet_type: 'NL';
  };
  readonly table_size: number;
  readonly dealer_seat: number;
  readonly small_blind_amount: number;
  readonly big_blind_amount: number;
  readonly ante_amount: number;
  readonly players: readonly OhhPlayer[];
  readonly rounds: readonly OhhRound[];
  readonly pots: readonly OhhPot[];
}

export interface OhhDocument {
  readonly ohh: OhhBody;
}

export interface OhhValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly document?: OhhDocument;
}

export interface OhhPublicReplaySummary {
  readonly specVersion: string;
  readonly siteName: string;
  readonly gameNumber: string;
  readonly tableSize: number;
  readonly dealerSeat: number;
  readonly blindsLabel: string;
  readonly players: readonly OhhPlayer[];
  readonly boardCards: readonly string[];
  readonly streets: ReadonlyArray<{
    readonly street: OhhRound['street'];
    readonly cards: readonly string[];
    readonly actionCount: number;
    readonly actions: readonly OhhAction[];
  }>;
  readonly totalPot: number;
  readonly shownCardsByPlayerId: Readonly<Record<number, readonly string[]>>;
  readonly localOnlyNotice: string;
}

function mapStreetName(street: string): OhhRound['street'] {
  switch (street) {
    case 'FLOP':
      return 'Flop';
    case 'TURN':
      return 'Turn';
    case 'RIVER':
      return 'River';
    case 'SHOWDOWN':
      return 'Showdown';
    default:
      return 'Preflop';
  }
}

/**
 * Exports a deterministic InternalHandLog to an OHH v1.4.9 public-history document.
 * Strictly respects information isolation: only cards revealed at showdown (or tabled all-in)
 * are emitted as "Shows Cards"; folded/mucked hole cards are NEVER exported or fabricated.
 */
export function exportInternalLogToOhh(
  log: InternalHandLog,
  options?: { startDateUtc?: string }
): OhhDocument {
  const finalState = replayFromEvents(log);
  const publicObs = getObservation(finalState, null);
  const setup = log.initialSetup;

  const players: OhhPlayer[] = setup.seatConfigs
    .filter((s) => !s.sittingOut)
    .map((s) => ({
      id: s.seatIndex + 1,
      seat: s.seatIndex + 1,
      name: s.playerId,
      starting_stack: s.stack,
    }));

  const rounds: Array<{
    id: number;
    street: OhhRound['street'];
    cards?: string[];
    actions: OhhAction[];
  }> = [
    {
      id: 0,
      street: 'Preflop',
      actions: [],
    },
  ];

  let currentRound = rounds[0];
  let actionCounter = 1;
  const revealedSeatsSet = new Set<number>();

  const ensureRound = (street: OhhRound['street'], cards?: string[]) => {
    if (currentRound.street !== street) {
      currentRound = {
        id: rounds.length,
        street,
        ...(cards && cards.length > 0 ? { cards } : {}),
        actions: [],
      };
      rounds.push(currentRound);
    } else if (cards && cards.length > 0 && !currentRound.cards) {
      currentRound.cards = cards;
    }
  };

  for (const ev of publicObs.publicEvents as readonly PublicDomainEvent[]) {
    if (ev.type === 'BLIND_POSTED') {
      ensureRound('Preflop');
      const actionName =
        ev.blindKind === 'SB'
          ? 'Post SB'
          : ev.blindKind === 'BB'
          ? 'Post BB'
          : 'Post Ante';
      currentRound.actions.push({
        action_number: actionCounter++,
        player_id: ev.seatIndex + 1,
        action: actionName,
        amount: ev.amount,
        ...(ev.isAllIn ? { is_allin: true } : {}),
      });
    } else if (ev.type === 'STREET_DEALT') {
      const formatted = ev.newCards.map(formatCardCode);
      ensureRound(mapStreetName(ev.street), formatted);
    } else if (ev.type === 'PLAYER_ACTED') {
      ensureRound(mapStreetName(ev.street));
      const actionMap: Record<typeof ev.kind, OhhAction['action']> = {
        FOLD: 'Fold',
        CHECK: 'Check',
        CALL: 'Call',
        BET: 'Bet',
        RAISE: 'Raise',
      };
      currentRound.actions.push({
        action_number: actionCounter++,
        player_id: ev.seatIndex + 1,
        action: actionMap[ev.kind],
        ...(ev.addedChips > 0 ? { amount: ev.addedChips } : {}),
        ...(ev.isAllIn ? { is_allin: true } : {}),
      });
    } else if (ev.type === 'ALL_IN_HANDS_TABLED') {
      for (const [seatStr, cards] of Object.entries(ev.revealedBySeat)) {
        const seatIdx = Number(seatStr);
        if (!revealedSeatsSet.has(seatIdx)) {
          revealedSeatsSet.add(seatIdx);
          currentRound.actions.push({
            action_number: actionCounter++,
            player_id: seatIdx + 1,
            action: 'Shows Cards',
            cards: [formatCardCode(cards[0]), formatCardCode(cards[1])],
          });
        }
      }
    }
  }

  // Emit showdown reveals strictly from public revealedHoleCards (never mucked/folded cards)
  const showdownReveals = finalState.seats.filter(
    (s) => s.revealedHoleCards !== null && !revealedSeatsSet.has(s.seatIndex)
  );
  if (showdownReveals.length > 0) {
    ensureRound('Showdown');
    for (const s of showdownReveals) {
      if (s.revealedHoleCards) {
        currentRound.actions.push({
          action_number: actionCounter++,
          player_id: s.seatIndex + 1,
          action: 'Shows Cards',
          cards: [
            formatCardCode(s.revealedHoleCards[0]),
            formatCardCode(s.revealedHoleCards[1]),
          ],
        });
      }
    }
  }

  // Build pots from terminal HAND_SETTLED event
  const settledEv = [...publicObs.publicEvents]
    .reverse()
    .find((e): e is Extract<PublicDomainEvent, { type: 'HAND_SETTLED' }> => e.type === 'HAND_SETTLED');

  const pots: OhhPot[] = [];
  if (settledEv) {
    const totalPotAmount = settledEv.pots.reduce((s, p) => s + p.amount, 0);
    const playerWins: OhhPotWin[] = Object.entries(settledEv.payoutsBySeat)
      .filter(([, amt]) => amt > 0)
      .map(([seatStr, amt]) => ({
        player_id: Number(seatStr) + 1,
        win_amount: amt,
      }));
    pots.push({
      number: 0,
      amount: totalPotAmount,
      rake: 0,
      player_wins: playerWins,
    });
  }

  return {
    ohh: {
      spec_version: OHH_SPEC_VERSION,
      site_name: 'TurnRiver Educational',
      game_number: setup.handId,
      start_date_utc: options?.startDateUtc ?? '2026-12-09T00:00:00Z',
      game_type: 'Holdem',
      bet_limit: { bet_type: 'NL' },
      table_size: setup.seatConfigs.length,
      dealer_seat: setup.buttonSeat + 1,
      small_blind_amount: setup.ruleset.smallBlind,
      big_blind_amount: setup.ruleset.bigBlind,
      ante_amount: setup.ruleset.anteAmount,
      players,
      rounds,
      pots,
    },
  };
}

const VALID_STREETS = new Set(['Preflop', 'Flop', 'Turn', 'River', 'Showdown']);
const CARD_REGEX = /^[2-9TJQKA][shdc]$/;

/**
 * Validates an unknown JSON payload against TurnRiver's OHH v1.4.9 public-history schema subset.
 */
export function validateOhhDocument(raw: unknown): OhhValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Root OHH payload must be a JSON object'] };
  }
  const root = raw as Record<string, unknown>;
  if (!root.ohh || typeof root.ohh !== 'object') {
    return { valid: false, errors: ['Missing required top-level "ohh" object'] };
  }
  const ohh = root.ohh as Record<string, unknown>;

  if (typeof ohh.spec_version !== 'string' || !ohh.spec_version.startsWith('1.4.')) {
    errors.push(`Unsupported or missing ohh.spec_version (expected 1.4.x, got ${String(ohh.spec_version)})`);
  }
  if (ohh.game_type !== 'Holdem') {
    errors.push(`Unsupported game_type (expected "Holdem", got ${String(ohh.game_type)})`);
  }
  const betLimit = ohh.bet_limit as Record<string, unknown> | undefined;
  if (!betLimit || betLimit.bet_type !== 'NL') {
    errors.push('bet_limit.bet_type must be "NL"');
  }
  if (typeof ohh.table_size !== 'number' || !Number.isInteger(ohh.table_size) || ohh.table_size < 2 || ohh.table_size > 10) {
    errors.push(`Invalid table_size: ${String(ohh.table_size)}`);
  }
  if (typeof ohh.big_blind_amount !== 'number' || ohh.big_blind_amount <= 0) {
    errors.push('big_blind_amount must be a positive number');
  }
  if (typeof ohh.small_blind_amount !== 'number' || ohh.small_blind_amount < 0) {
    errors.push('small_blind_amount must be a non-negative number');
  }

  if (!Array.isArray(ohh.players) || ohh.players.length < 2) {
    errors.push('players must be an array with at least 2 players');
  } else {
    const seenSeats = new Set<number>();
    const seenIds = new Set<number>();
    for (const p of ohh.players as Array<Record<string, unknown>>) {
      if (typeof p.id !== 'number' || typeof p.seat !== 'number' || typeof p.name !== 'string') {
        errors.push('Each player must have numeric id, numeric seat, and string name');
        continue;
      }
      if (typeof p.starting_stack !== 'number' || p.starting_stack < 0) {
        errors.push(`Player ${p.name} has invalid starting_stack`);
      }
      if (seenSeats.has(p.seat)) errors.push(`Duplicate player seat ${p.seat}`);
      if (seenIds.has(p.id)) errors.push(`Duplicate player id ${p.id}`);
      seenSeats.add(p.seat);
      seenIds.add(p.id);
    }
  }

  if (!Array.isArray(ohh.rounds) || ohh.rounds.length === 0) {
    errors.push('rounds must be a non-empty array');
  } else {
    for (const r of ohh.rounds as Array<Record<string, unknown>>) {
      if (typeof r.street !== 'string' || !VALID_STREETS.has(r.street)) {
        errors.push(`Invalid round street: ${String(r.street)}`);
      }
      if (r.cards !== undefined) {
        if (!Array.isArray(r.cards) || r.cards.some((c) => typeof c !== 'string' || !CARD_REGEX.test(c))) {
          errors.push(`Invalid board cards in round ${String(r.street)}`);
        }
      }
      if (!Array.isArray(r.actions)) {
        errors.push(`Round ${String(r.street)} must have an actions array`);
      }
    }
  }

  if (!Array.isArray(ohh.pots)) {
    errors.push('pots must be an array');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }
  return {
    valid: true,
    errors: [],
    document: raw as OhhDocument,
  };
}

/**
 * Parses and validates an OHH v1.4.9 JSON string or object into a local-only public summary.
 */
export function importOhhToPublicSummary(input: string | unknown): OhhPublicReplaySummary {
  const parsed = typeof input === 'string' ? JSON.parse(input) : input;
  const validation = validateOhhDocument(parsed);
  if (!validation.valid || !validation.document) {
    throw new Error(`Invalid OHH v1.4.9 document: ${validation.errors.join('; ')}`);
  }

  const ohh = validation.document.ohh;
  const boardCards: string[] = [];
  const shownCardsByPlayerId: Record<number, readonly string[]> = {};

  const streets = ohh.rounds.map((r) => {
    const cards = r.cards ? [...r.cards] : [];
    boardCards.push(...cards);
    for (const a of r.actions) {
      if (a.action === 'Shows Cards' && Array.isArray(a.cards) && a.cards.length > 0) {
        shownCardsByPlayerId[a.player_id] = [...a.cards];
      }
    }
    return {
      street: r.street,
      cards,
      actionCount: r.actions.length,
      actions: r.actions,
    };
  });

  const totalPot = ohh.pots.reduce((sum, p) => sum + p.amount, 0);

  return {
    specVersion: ohh.spec_version,
    siteName: ohh.site_name,
    gameNumber: ohh.game_number,
    tableSize: ohh.table_size,
    dealerSeat: ohh.dealer_seat,
    blindsLabel: `${ohh.small_blind_amount}/${ohh.big_blind_amount}${
      ohh.ante_amount > 0 ? ` (ante ${ohh.ante_amount})` : ''
    }`,
    players: ohh.players,
    boardCards,
    streets,
    totalPot,
    shownCardsByPlayerId,
    localOnlyNotice:
      'Parsed locally in-browser as public hand history only. Hidden/mucked cards are never fabricated, and external OHH files are not guaranteed bit-identical to internal engine replay.',
  };
}
