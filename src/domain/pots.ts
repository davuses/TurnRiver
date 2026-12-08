import { type Chips, assertChips } from './rulesets';

export type PotSeatStatus = 'ACTIVE' | 'FOLDED' | 'ALL_IN' | 'SITTING_OUT';

export interface PotSeatContribution {
  readonly seatIndex: number;
  readonly totalCommitted: Chips;
  readonly status: PotSeatStatus;
}

export interface PotLayer {
  readonly amount: Chips;
  readonly eligibleSeatIndices: readonly number[];
}

export type InvalidLedgerCode =
  | 'INVALID_CHIPS'
  | 'DUPLICATE_SEAT'
  | 'FOLDED_EXCEEDS_LIVE'
  | 'NO_LIVE_SEAT';

export class InvalidLedgerError extends Error {
  readonly code: InvalidLedgerCode;

  constructor(code: InvalidLedgerCode, message: string) {
    super(message);
    this.name = 'InvalidLedgerError';
    this.code = code;
  }
}

export interface PotBuildResult {
  readonly refundSeatIndex: number | null;
  readonly refundAmount: Chips;
  readonly pots: readonly PotLayer[];
}

export interface PotPayout {
  readonly potIndex: number;
  readonly potAmount: Chips;
  readonly winnerSeatIndices: readonly number[];
  readonly shares: Readonly<Record<number, Chips>>;
}

export interface PotSettlementResult {
  readonly payouts: readonly PotPayout[];
  readonly totalWonBySeat: Readonly<Record<number, Chips>>;
}

function isLiveStatus(status: PotSeatStatus): boolean {
  return status === 'ACTIVE' || status === 'ALL_IN';
}

/**
 * Deterministic side-pot builder with uncalled-excess extraction and reachable-ledger validation
 * (SPEC_V2 REQ-ENG-05 / R07).
 *
 * Precondition for legal hands: after removing any uncalled excess from the sole largest
 * contributor, no FOLDED seat may have a totalCommitted strictly exceeding the highest live seat.
 * Direct calls with synthetic/corrupted ledgers violating this invariant throw InvalidLedgerError.
 */
export function buildPots(
  contributions: readonly PotSeatContribution[],
  options: { extractUncalledRefund?: boolean } = {}
): PotBuildResult {
  const extractUncalledRefund = options.extractUncalledRefund ?? true;
  const seenSeats = new Set<number>();
  const working: Array<{ seatIndex: number; totalCommitted: Chips; status: PotSeatStatus }> = [];

  for (const entry of contributions) {
    if (!Number.isInteger(entry.seatIndex) || entry.seatIndex < 0) {
      throw new InvalidLedgerError('INVALID_CHIPS', `Invalid seatIndex: ${entry.seatIndex}`);
    }
    if (seenSeats.has(entry.seatIndex)) {
      throw new InvalidLedgerError('DUPLICATE_SEAT', `Duplicate seatIndex: ${entry.seatIndex}`);
    }
    seenSeats.add(entry.seatIndex);

    if (!Number.isSafeInteger(entry.totalCommitted) || entry.totalCommitted < 0) {
      throw new InvalidLedgerError(
        'INVALID_CHIPS',
        `Invalid totalCommitted for seat ${entry.seatIndex}: ${entry.totalCommitted}`
      );
    }

    if (entry.status === 'SITTING_OUT' && entry.totalCommitted === 0) {
      continue;
    }
    working.push({
      seatIndex: entry.seatIndex,
      totalCommitted: entry.totalCommitted,
      status: entry.status,
    });
  }

  const totalInitial = working.reduce((sum, s) => sum + s.totalCommitted, 0);
  if (totalInitial === 0) {
    return { refundSeatIndex: null, refundAmount: 0, pots: [] };
  }

  const liveSeats = working.filter((s) => isLiveStatus(s.status));
  if (liveSeats.length === 0) {
    throw new InvalidLedgerError(
      'NO_LIVE_SEAT',
      'Cannot build pots when chips were committed but zero live (ACTIVE/ALL_IN) seats remain'
    );
  }

  // Step 1: Extract uncalled excess strictly above the second-highest contributor (live or folded)
  const byContribDesc = [...working].sort((a, b) => b.totalCommitted - a.totalCommitted);
  let refundSeatIndex: number | null = null;
  let refundAmount: Chips = 0;

  if (extractUncalledRefund) {
    const secondHighest = byContribDesc.length >= 2 ? byContribDesc[1].totalCommitted : 0;
    if (byContribDesc[0].totalCommitted > secondHighest) {
      if (!isLiveStatus(byContribDesc[0].status)) {
        throw new InvalidLedgerError(
          'FOLDED_EXCEEDS_LIVE',
          `Folded seat ${byContribDesc[0].seatIndex} (${byContribDesc[0].totalCommitted}) exceeds all other contributors (${secondHighest})`
        );
      }
      refundSeatIndex = byContribDesc[0].seatIndex;
      refundAmount = byContribDesc[0].totalCommitted - secondHighest;
      byContribDesc[0].totalCommitted = secondHighest;
    }
  }

  // Step 2: Validate reachable-state invariant: max(folded) <= max(live)
  const maxLiveCommitted = Math.max(...liveSeats.map((s) => s.totalCommitted));
  for (const s of working) {
    if (!isLiveStatus(s.status) && s.totalCommitted > maxLiveCommitted) {
      throw new InvalidLedgerError(
        'FOLDED_EXCEEDS_LIVE',
        `Unreachable ledger: non-live seat ${s.seatIndex} committed ${s.totalCommitted} > highest live seat ${maxLiveCommitted}`
      );
    }
  }

  // Step 3: Single-survivor short-circuit
  if (liveSeats.length === 1) {
    const remainingSum = working.reduce((sum, s) => sum + s.totalCommitted, 0);
    return {
      refundSeatIndex,
      refundAmount,
      pots:
        remainingSum > 0
          ? [{ amount: remainingSum, eligibleSeatIndices: [liveSeats[0].seatIndex] }]
          : [],
    };
  }

  // Step 4: Live-only positive layer boundaries with dead-money accumulation & identical-set merge
  const levels = Array.from(
    new Set(liveSeats.map((s) => s.totalCommitted).filter((amt) => amt > 0))
  ).sort((a, b) => a - b);

  const pots: Array<{ amount: Chips; eligibleSeatIndices: number[] }> = [];
  let prevLevel = 0;

  for (const level of levels) {
    let potAmount = 0;
    for (const s of working) {
      const slice = Math.max(0, Math.min(s.totalCommitted, level) - prevLevel);
      potAmount += slice;
    }
    const eligible = liveSeats
      .filter((s) => s.totalCommitted >= level)
      .map((s) => s.seatIndex)
      .sort((a, b) => a - b);

    if (potAmount > 0) {
      const prevPot = pots[pots.length - 1];
      if (
        prevPot &&
        prevPot.eligibleSeatIndices.length === eligible.length &&
        prevPot.eligibleSeatIndices.every((seat, idx) => seat === eligible[idx])
      ) {
        prevPot.amount += potAmount;
      } else {
        pots.push({ amount: potAmount, eligibleSeatIndices: eligible });
      }
    }
    prevLevel = level;
  }

  // Conservation assertion
  const allocated = pots.reduce((sum, p) => sum + p.amount, 0);
  if (allocated + refundAmount !== totalInitial) {
    throw new Error(
      `Pot conservation failure: allocated (${allocated}) + refund (${refundAmount}) !== totalInitial (${totalInitial})`
    );
  }

  return { refundSeatIndex, refundAmount, pots };
}

/**
 * Clockwise distance strictly left of buttonSeat on a seatCount-sized table (1..seatCount).
 * The button itself receives distance === seatCount (last to receive an odd chip).
 */
export function clockwiseDistanceLeftOfButton(
  seatIndex: number,
  buttonSeat: number,
  seatCount: number
): number {
  const diff = (((seatIndex - buttonSeat) % seatCount) + seatCount) % seatCount;
  return diff === 0 ? seatCount : diff;
}

/**
 * Settles each pot independently using integer division + clockwise odd-chip distribution
 * (SPEC_V2 REQ-ENG-05 / TDA Rules 21-A & 23).
 * Higher numeric handScore = stronger hand.
 */
export function settlePots(
  pots: readonly PotLayer[],
  handScoreBySeat: Readonly<Record<number, number>>,
  buttonSeat: number,
  seatCount: number
): PotSettlementResult {
  const payouts: PotPayout[] = [];
  const totalWonBySeat: Record<number, Chips> = {};

  for (let potIndex = 0; potIndex < pots.length; potIndex++) {
    const pot = pots[potIndex];
    assertChips(pot.amount, `pots[${potIndex}].amount`);
    if (pot.amount === 0) continue;
    if (pot.eligibleSeatIndices.length === 0) {
      throw new Error(`Pot ${potIndex} has zero eligible seats`);
    }

    let winners: number[];
    if (pot.eligibleSeatIndices.length === 1) {
      winners = [pot.eligibleSeatIndices[0]];
    } else {
      let bestScore = -Infinity;
      for (const seat of pot.eligibleSeatIndices) {
        const sc = handScoreBySeat[seat];
        if (typeof sc !== 'number' || !Number.isFinite(sc)) {
          throw new Error(`Missing hand score for eligible seat ${seat}`);
        }
        if (sc > bestScore) bestScore = sc;
      }
      winners = pot.eligibleSeatIndices.filter((seat) => handScoreBySeat[seat] === bestScore);
    }

    // Order tied winners clockwise starting left of buttonSeat
    winners.sort(
      (a, b) =>
        clockwiseDistanceLeftOfButton(a, buttonSeat, seatCount) -
        clockwiseDistanceLeftOfButton(b, buttonSeat, seatCount)
    );

    const baseShare = Math.floor(pot.amount / winners.length);
    const remainder = pot.amount % winners.length;
    const shares: Record<number, Chips> = {};

    let distributed = 0;
    for (let i = 0; i < winners.length; i++) {
      const seat = winners[i];
      const award = baseShare + (i < remainder ? 1 : 0);
      shares[seat] = award;
      totalWonBySeat[seat] = (totalWonBySeat[seat] ?? 0) + award;
      distributed += award;
    }

    if (distributed !== pot.amount) {
      throw new Error(`Settlement conservation error on pot ${potIndex}`);
    }

    payouts.push({
      potIndex,
      potAmount: pot.amount,
      winnerSeatIndices: winners,
      shares,
    });
  }

  return { payouts, totalWonBySeat };
}
