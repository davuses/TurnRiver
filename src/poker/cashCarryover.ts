import {
  PLAY_PRESET_BY_ID,
  VENUE_BY_ID,
  type PlayPresetId,
  type VenueId,
} from '../data/botsAndVenues';
import type { SavedActiveTableSnapshot, SavedTableResume } from '../store/useClubStore';
import type { PokerTableState } from './tableEngine';

export const MAX_CARRYOVER_STACK_BB = 50_000;
const SYNC_OVERRIDE_GRACE_MS = 1_000;

export interface ResolvedCashCarryover {
  stackBb: number;
  handNumber: number;
  updatedAt: number;
}

/**
 * Free-play cash presets carry Hero's seat stack across devices via synced `profile.savedTable`.
 * Single-session wrappers (Cups, 1v1 Freezeout, 50/100-Hand Rated Cash) start cleanly per device.
 */
export function isCashCarryoverPreset(presetId: PlayPresetId): boolean {
  const preset = PLAY_PRESET_BY_ID[presetId];
  return Boolean(preset && preset.format === 'cash' && !preset.matchKind);
}

/**
 * True when a table is still on a fresh, untouched Hand 1 before Hero has acted or finished a hand.
 */
export function isUntouchedFreshTable(
  table: PokerTableState,
  settledHandNumber: number
): boolean {
  if (settledHandNumber > 0 || table.handNumber !== 1) return false;
  if (table.phase === 'SHOWDOWN' || table.phase === 'IDLE') return false;
  const hero = table.seats[0];
  if (!hero || hero.actedThisStreet || hero.folded) return false;
  const heroActed = table.actionLog.some((entry) => Boolean(entry.isHero));
  return !heroActed;
}

/**
 * Resolves Hero's carried-over cash-table stack (in BB) and prior hand number from `savedTable`.
 * Returns null if the preset/venue doesn't match, is a Cup/Rated/Freezeout/Guided mode, or has no stack.
 */
export function resolveCashCarryover(params: {
  savedTable: SavedTableResume | null;
  presetId: PlayPresetId;
  venueId: VenueId;
  guidedMode: boolean;
  startingStackBb: number;
}): ResolvedCashCarryover | null {
  const { savedTable, presetId, venueId, guidedMode, startingStackBb } = params;
  if (guidedMode || !savedTable) return null;
  if (!isCashCarryoverPreset(presetId)) return null;
  if (savedTable.presetId !== presetId || savedTable.venueId !== venueId) return null;
  if (!Number.isFinite(savedTable.stackChips) || savedTable.stackChips <= 0) return null;

  const bbChips = Math.max(1, VENUE_BY_ID[venueId].bigBlindChips);
  const rawBb = Math.round((savedTable.stackChips / bbChips) * 100) / 100;
  const minThreshold = Math.max(15, startingStackBb * 0.2);
  const stackBb =
    rawBb < minThreshold ? startingStackBb : Math.min(MAX_CARRYOVER_STACK_BB, rawBb);

  return {
    stackBb,
    handNumber: Math.max(0, Math.round(savedTable.handNumber)),
    updatedAt: savedTable.updatedAt,
  };
}

/**
 * Decides whether a synced `profile.savedTable` should supersede a local active table snapshot
 * (either because the synced session was played strictly more recently on another device, or
 * because the local snapshot is merely an untouched fresh Hand 1 created before cloud sync finished).
 */
export function shouldPreferSyncedCarryoverOverSnapshot(params: {
  localSnapshot: SavedActiveTableSnapshot;
  savedTable: SavedTableResume | null;
}): boolean {
  const { localSnapshot, savedTable } = params;
  if (!savedTable || localSnapshot.guidedMode) return false;
  if (!isCashCarryoverPreset(localSnapshot.presetId)) return false;
  if (
    savedTable.presetId !== localSnapshot.presetId ||
    savedTable.venueId !== localSnapshot.venueId
  ) {
    return false;
  }
  if (!Number.isFinite(savedTable.stackChips) || savedTable.stackChips <= 0) return false;

  if (isUntouchedFreshTable(localSnapshot.table, localSnapshot.settledHandNumber)) {
    return true;
  }

  return savedTable.updatedAt > localSnapshot.updatedAt + SYNC_OVERRIDE_GRACE_MS;
}

/**
 * Applies a resolved cash carryover to an un-dealt base table state prior to `startNewHand()`.
 */
export function applyCashCarryoverToBaseTable(
  base: PokerTableState,
  carryover: ResolvedCashCarryover
): PokerTableState {
  return {
    ...base,
    handNumber: carryover.handNumber,
    seats: base.seats.map((seat, idx) =>
      idx === 0 ? { ...seat, stackBb: carryover.stackBb } : seat
    ),
  };
}
