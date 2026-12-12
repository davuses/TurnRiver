import type { PublicSeatState } from './engine';
import type { Chips } from './rulesets';

/** Use the nominal bring-in while someone can respond. A lone player
 * owes only the largest actual live wager. Inputs must share one unit. */
export function computeEffectiveTargetW(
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
    if ((s.status === 'ACTIVE' || s.status === 'ALL_IN') && s.streetCommitted > maxOtherLiveCommitted) {
      maxOtherLiveCommitted = s.streetCommitted;
    }
  }

  const effectiveTargetW =
    otherActiveWithChipsCount > 0
      ? currentWagerW
      : Math.min(currentWagerW, maxOtherLiveCommitted);

  return { effectiveTargetW, otherActiveWithChipsCount };
}
