import { readSupabaseEnvConfig, type SupabaseEnvConfig } from '../cloud/supabaseAdapter';
import type { FriendsTransportStatus } from './friendsRealtimeChannel';
import { normalizeAiDifficulty, type AiDifficulty } from '../ai/types';
import {
  BOT_BY_ID,
  VENUE_BY_ID,
  type BotId,
  type PlayPresetId,
  type VenueId,
} from '../data/botsAndVenues';
import { evaluateHand, type HandCategory } from '../poker/evaluator';
import {
  applyPlayerAction,
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  getTableBlindLevel,
  isEliminationTable,
  isSeatEliminated,
  startNewHand,
  type ArenaConfig,
  type ArenaSize,
  type PokerTableState,
  type TableActionKind,
  type TablePhase,
  type WinnerSummarySpec,
} from '../poker/tableEngine';
import type { Card, Position, Street } from '../poker/types';
import {
  buildArchivedHandRecord,
  sanitizeArchivedHandRecord,
  type ArchivedActionEntry,
  type ArchivedHandRecord,
} from '../storage/handArchiveDb';

export const FRIENDS_APP_ID = 'turnriver-poker-club-v2';
export const FRIENDS_SESSION_STORAGE_KEY = 'turnriver_friends_session_v1';
export const FRIENDS_ARCHIVE_PREF_KEY = 'turnriver_friends_archive_v1';
export const FRIENDS_SESSION_MAX_AGE_MS = 2 * 60 * 60 * 1000;

/**
 * Loads the player's local preference for saving finished Friends hands to My Game.
 * Defaults to `true` so private-room hands appear in My Game automatically unless opted out.
 */
export function loadFriendsArchivePreference(
  storage?: Pick<Storage, 'getItem'>
): boolean {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return true;
  try {
    const raw = store.getItem(FRIENDS_ARCHIVE_PREF_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

/**
 * Persists the player's local preference for saving finished Friends hands to My Game.
 */
export function saveFriendsArchivePreference(
  enabled: boolean,
  storage?: Pick<Storage, 'setItem'>
): void {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return;
  try {
    store.setItem(FRIENDS_ARCHIVE_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export type FriendStartingStackBb = 50 | 100 | 200;
export type FriendAnteBb = 0 | 0.1 | 0.25;
export type FriendTurnTimerSec = 0 | 15 | 30 | 45;
export type FriendBlindEscalationHands = 0 | 3 | 6 | 10;
export type FriendPayoutStructure = 'auto' | 'winner_take_all' | 'top_2' | 'top_3';
export type RebuyMode = 'top_up' | 'add_50' | 'add_100';

export const MAX_FRIEND_STACK_BB = 600;

export interface EliminationRecord {
  seatIndex: number;
  name: string;
  kind: 'host' | 'peer' | 'bot';
  eliminatedOnHand: number;
  preHandStackBb: number;
  eliminatedByNames: string[];
}

export interface KickedPeerRecord {
  clientToken: string;
  name: string;
  kickedAt: number;
}

export type RoomControlMessage =
  | { type: 'rebuy_request'; mode: RebuyMode }
  | { type: 'sit_out_request'; sittingOut: boolean }
  | { type: 'kicked'; roomCode: string }
  | { type: 'seat_replaced'; roomCode: string }
  | { type: 'join_rejected'; roomCode: string; reason: 'full' | 'late_join_closed' }
  | { type: 'room_notice'; textEn: string; textZh: string };

export interface FriendRoomSettings {
  roomCode: string;
  roomName?: string;
  venueId: VenueId;
  maxSeats: ArenaSize;
  bigBlindChips: 20 | 50 | 100;
  fillWithBots: boolean;
  botDifficulty?: AiDifficulty;
  startingStackBb?: FriendStartingStackBb;
  anteBb?: FriendAnteBb;
  straddleEnabled?: boolean;
  turnTimerSec?: FriendTurnTimerSec;
  rebuyEnabled?: boolean;
  blindEscalationHands?: FriendBlindEscalationHands;
  payoutStructure?: FriendPayoutStructure;
}

export interface NormalizedFriendRoomSettings {
  roomCode: string;
  roomName: string;
  venueId: VenueId;
  maxSeats: ArenaSize;
  bigBlindChips: 20 | 50 | 100;
  fillWithBots: boolean;
  botDifficulty: AiDifficulty;
  startingStackBb: FriendStartingStackBb;
  anteBb: FriendAnteBb;
  straddleEnabled: boolean;
  turnTimerSec: FriendTurnTimerSec;
  rebuyEnabled: boolean;
  blindEscalationHands: FriendBlindEscalationHands;
  payoutStructure: FriendPayoutStructure;
}

export interface DepartedLedgerEntry {
  id: string;
  name: string;
  kind: 'peer' | 'bot';
  buyInBb: number;
  cashOutBb: number;
  netBb: number;
  rebuyCount: number;
}

export interface RoomSeatMeta {
  seatIndex: number;
  kind: 'host' | 'peer' | 'bot';
  peerId?: string;
  clientToken?: string;
  name: string;
  botId?: BotId;
  connected: boolean;
  sittingOut?: boolean;
  sitOutNextHand?: boolean;
  initialBuyInBb?: number;
  pendingRebuyBb?: number;
  rebuyCount?: number;
  totalRebuyBb?: number;
}

export interface PublicSeatSnapshot {
  seatIndex: number;
  name: string;
  kind: 'host' | 'peer' | 'bot';
  botId?: BotId;
  connected: boolean;
  sittingOut?: boolean;
  sitOutNextHand?: boolean;
  position: string;
  stackBb: number;
  handStartStackBb?: number;
  initialBuyInBb?: number;
  streetBetBb: number;
  totalInvestedBb?: number;
  folded: boolean;
  eliminated?: boolean;
  allIn: boolean;
  lastActionKind?: string;
  revealedCards: [Card, Card] | null;
  pendingRebuyBb?: number;
  rebuyCount?: number;
  totalRebuyBb?: number;
}

export interface PublicActionLogTailEntry {
  street: Street;
  seatName: string;
  seatIndex?: number;
  position: Position;
  text: string;
  actionKind?: TableActionKind;
}

export interface PublicRoomSnapshot {
  settings: NormalizedFriendRoomSettings;
  pendingSettings?: NormalizedFriendRoomSettings | null;
  allowLateJoin?: boolean;
  status: 'lobby' | 'playing';
  paused?: boolean;
  activeSeatedCount?: number;
  handNumber: number;
  actionSeq?: number;
  phase: PokerTableState['phase'];
  buttonSeatIndex: number;
  actingSeatIndex: number | null;
  potBb: number;
  currentBetBb: number;
  minRaiseBb: number;
  board: Card[];
  winnerSeatIndices: number[];
  winnerSummary?: string | null;
  winnerSpec?: WinnerSummarySpec | null;
  isUncontestedShowdown?: boolean;
  freezeoutFinished?: boolean;
  blindLevel: number;
  blindMultiplier: number;
  handsUntilNextLevel: number | null;
  nextBlindMultiplier: number | null;
  tournamentStartHandNumber?: number;
  eliminations?: EliminationRecord[];
  turnTimerSec: FriendTurnTimerSec;
  turnRemainingMs: number | null;
  actionLogTail?: PublicActionLogTailEntry[];
  seats: PublicSeatSnapshot[];
  departedLedger?: DepartedLedgerEntry[];
}

export interface PrivateHolePayload {
  handNumber: number;
  seatIndex: number;
  cards: [Card, Card] | null;
}

export interface ClientJoinPayload {
  name: string;
  clientToken: string;
  publicKey?: string;
}

export interface ClientActionPayload {
  handNumber: number;
  actionSeq?: number;
  action: 'fold' | 'check' | 'call' | 'raise';
  raiseToBb?: number;
}

export interface ChatMessageItem {
  id: string;
  sender: string;
  text: string;
  timestamp: number;
}

export interface HostFriendsSessionSnapshot {
  version: 1;
  role: 'host';
  roomCode: string;
  nickname: string;
  settings: NormalizedFriendRoomSettings;
  pendingSettings?: NormalizedFriendRoomSettings | null;
  kickedPeers?: KickedPeerRecord[];
  allowLateJoin?: boolean;
  seatMeta: RoomSeatMeta[];
  departedLedger?: DepartedLedgerEntry[];
  eliminations?: EliminationRecord[];
  tournamentStartHandNumber?: number;
  table: PokerTableState | null;
  handStartStacksBb: number[];
  archivedHandNumber: number;
  archiveEnabled: boolean;
  paused?: boolean;
  pausedTurnRemainingMs?: number | null;
  turnDeadlineEpochMs: number | null;
  updatedAt: number;
}

export interface GuestFriendsSessionSnapshot {
  version: 1;
  role: 'guest';
  roomCode: string;
  nickname: string;
  mySeatIndex: number;
  archiveEnabled: boolean;
  updatedAt: number;
}

export type FriendsSessionSnapshot = HostFriendsSessionSnapshot | GuestFriendsSessionSnapshot;

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_ARENA_SIZES = new Set<ArenaSize>([2, 3, 4, 6]);
const VALID_BIG_BLINDS = new Set<20 | 50 | 100>([20, 50, 100]);
const VALID_STACKS = new Set<FriendStartingStackBb>([50, 100, 200]);
const VALID_ANTES = new Set<FriendAnteBb>([0, 0.1, 0.25]);
const VALID_TIMERS = new Set<FriendTurnTimerSec>([0, 15, 30, 45]);
const VALID_BLIND_ESCALATIONS = new Set<FriendBlindEscalationHands>([0, 3, 6, 10]);
const VALID_PAYOUT_STRUCTURES = new Set<FriendPayoutStructure>([
  'auto',
  'winner_take_all',
  'top_2',
  'top_3',
]);
const VALID_PHASES = new Set<TablePhase>(['IDLE', 'PREFLOP', 'FLOP', 'TURN', 'RIVER', 'SHOWDOWN']);
const VALID_POSITIONS = new Set<Position>(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
const AGGRESSIVE_KINDS = new Set<TableActionKind>([
  'bet',
  'raise',
  'three_bet',
  'four_bet',
  'n_bet',
  'all_in',
]);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function generateRoomCode(): string {
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return `TR-${suffix}`;
}

export function normalizeRoomCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('TR-')) return cleaned.slice(0, 7);
  if (cleaned.length === 4) return `TR-${cleaned}`;
  return cleaned.slice(0, 10);
}

/**
 * Normalizes and enforces invariants on Play with Friends room settings.
 * Ensures backwards compatibility with older snapshots missing new fields.
 */
export function normalizeFriendRoomSettings(
  raw: Partial<FriendRoomSettings> & { roomCode: string }
): NormalizedFriendRoomSettings {
  const roomCode = normalizeRoomCode(raw.roomCode) || 'TR-CLUB';
  const roomName =
    typeof raw.roomName === 'string' ? raw.roomName.trim().slice(0, 28) : '';
  const venueId: VenueId =
    typeof raw.venueId === 'string' && raw.venueId in VENUE_BY_ID
      ? (raw.venueId as VenueId)
      : 'brooklyn';
  const maxSeats: ArenaSize =
    typeof raw.maxSeats === 'number' && VALID_ARENA_SIZES.has(raw.maxSeats as ArenaSize)
      ? (raw.maxSeats as ArenaSize)
      : 6;
  const bigBlindChips: 20 | 50 | 100 =
    typeof raw.bigBlindChips === 'number' && VALID_BIG_BLINDS.has(raw.bigBlindChips as 20 | 50 | 100)
      ? (raw.bigBlindChips as 20 | 50 | 100)
      : 20;
  const fillWithBots = raw.fillWithBots !== false;
  const botDifficulty = normalizeAiDifficulty(raw.botDifficulty);
  const startingStackBb: FriendStartingStackBb =
    typeof raw.startingStackBb === 'number' &&
    VALID_STACKS.has(raw.startingStackBb as FriendStartingStackBb)
      ? (raw.startingStackBb as FriendStartingStackBb)
      : 100;
  const anteBb: FriendAnteBb =
    typeof raw.anteBb === 'number' && VALID_ANTES.has(raw.anteBb as FriendAnteBb)
      ? (raw.anteBb as FriendAnteBb)
      : 0;
  const turnTimerSec: FriendTurnTimerSec =
    typeof raw.turnTimerSec === 'number' && VALID_TIMERS.has(raw.turnTimerSec as FriendTurnTimerSec)
      ? (raw.turnTimerSec as FriendTurnTimerSec)
      : 0;
  const rebuyEnabled = raw.rebuyEnabled !== false;
  const rawEscalation: FriendBlindEscalationHands =
    typeof raw.blindEscalationHands === 'number' &&
    VALID_BLIND_ESCALATIONS.has(raw.blindEscalationHands as FriendBlindEscalationHands)
      ? (raw.blindEscalationHands as FriendBlindEscalationHands)
      : 0;
  const blindEscalationHands: FriendBlindEscalationHands = rebuyEnabled ? 0 : rawEscalation;
  const straddleEnabled =
    maxSeats >= 4 && blindEscalationHands === 0 ? Boolean(raw.straddleEnabled) : false;
  const payoutStructure: FriendPayoutStructure =
    typeof raw.payoutStructure === 'string' &&
    VALID_PAYOUT_STRUCTURES.has(raw.payoutStructure as FriendPayoutStructure)
      ? (raw.payoutStructure as FriendPayoutStructure)
      : 'auto';

  return {
    roomCode,
    roomName,
    venueId,
    maxSeats,
    bigBlindChips,
    fillWithBots,
    botDifficulty,
    startingStackBb,
    anteBb,
    straddleEnabled,
    turnTimerSec,
    rebuyEnabled,
    blindEscalationHands,
    payoutStructure,
  };
}

/**
 * Per-tab session token so opening Host and Guest in two tabs of the same
 * browser never collides on identity, while refreshing the same tab still
 * reconnects cleanly to the same seat.
 */
export function getOrCreateClientToken(): string {
  const key = 'turnriver_tab_client_token_v2';
  if (typeof window === 'undefined') return 'server-token';
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const created = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(key, created);
    return created;
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export interface UpsertPeerSeatOptions {
  kickedPeers?: KickedPeerRecord[];
  allowLateJoin?: boolean;
  table?: PokerTableState | null;
  departedLedger?: DepartedLedgerEntry[];
}

export function isPeerKicked(
  kickedPeers: KickedPeerRecord[] | undefined,
  clientToken: string | undefined
): boolean {
  if (!kickedPeers || kickedPeers.length === 0 || !clientToken) return false;
  return kickedPeers.some((k) => k.clientToken === clientToken);
}

/**
 * Host-side seat registration for incoming peer joins.
 * Strictly ignores the host's own seat (`kind === 'host'`) so a remote peer
 * can NEVER overwrite seat 0 even if client tokens ever matched.
 * Rejects kicked peers and optionally allows late-joining friends to take over
 * an open bot seat once a table is already playing.
 */
export function upsertPeerSeatOnHost(
  seatMeta: RoomSeatMeta[],
  peerId: string,
  payload: ClientJoinPayload,
  maxSeats: number,
  gameStarted: boolean,
  fallbackName: string,
  opts?: UpsertPeerSeatOptions
): RoomSeatMeta | null {
  if (isPeerKicked(opts?.kickedPeers, payload.clientToken)) {
    return null;
  }

  const existingPeer = seatMeta.find(
    (m) =>
      m.kind === 'peer' &&
      (m.peerId === peerId || (Boolean(payload.clientToken) && m.clientToken === payload.clientToken))
  );
  if (existingPeer) {
    existingPeer.peerId = peerId;
    existingPeer.connected = true;
    if (payload.name?.trim()) {
      existingPeer.name = payload.name.trim().slice(0, 18);
      if (opts?.table?.seats[existingPeer.seatIndex]) {
        opts.table.seats[existingPeer.seatIndex].name = existingPeer.name;
      }
    }
    return existingPeer;
  }

  if (gameStarted) {
    if (!opts?.allowLateJoin) {
      return null;
    }
    // Prefer a folded bot seat, then a non-acting bot seat, to minimize live disruption.
    // Never seat a late joiner onto an already-eliminated bot seat.
    const table = opts.table;
    const botSeats = seatMeta.filter(
      (m) => m.kind === 'bot' && (!table || !isSeatEliminated(table, table.seats[m.seatIndex]))
    );
    if (botSeats.length === 0) return null;
    const preferredBot =
      (table && table.phase !== 'SHOWDOWN'
        ? botSeats.find((m) => table.seats[m.seatIndex]?.folded)
        : undefined) ??
      (table && table.actingSeatIndex !== null
        ? botSeats.find((m) => m.seatIndex !== table.actingSeatIndex)
        : undefined) ??
      botSeats[0];
    const cleanName = payload.name?.trim().slice(0, 18) || fallbackName;
    let handoverBb: number | undefined;
    if (table?.seats[preferredBot.seatIndex]) {
      const botSeat = table.seats[preferredBot.seatIndex];
      handoverBb =
        table.phase === 'SHOWDOWN' || table.phase === 'IDLE'
          ? round2(botSeat.stackBb)
          : round2(botSeat.stackBb + botSeat.totalInvestedBb);
      const outgoingBuyInBb = round2(
        (preferredBot.initialBuyInBb ?? table.config.startingStackBb) +
          (preferredBot.totalRebuyBb ?? 0)
      );
      const outgoingNetBb = round2(handoverBb - outgoingBuyInBb);
      if (
        opts?.departedLedger &&
        (Math.abs(outgoingNetBb) > 0.001 || (preferredBot.rebuyCount ?? 0) > 0)
      ) {
        opts.departedLedger.push({
          id: `bot-${preferredBot.seatIndex}-${Date.now().toString(36)}-${opts.departedLedger.length}`,
          name: preferredBot.name,
          kind: 'bot',
          buyInBb: outgoingBuyInBb,
          cashOutBb: handoverBb,
          netBb: outgoingNetBb,
          rebuyCount: preferredBot.rebuyCount ?? 0,
        });
      }
      botSeat.name = cleanName;
    }
    preferredBot.kind = 'peer';
    preferredBot.peerId = peerId;
    preferredBot.clientToken = payload.clientToken;
    preferredBot.name = cleanName;
    preferredBot.botId = undefined;
    preferredBot.connected = true;
    preferredBot.sittingOut = false;
    preferredBot.sitOutNextHand = false;
    preferredBot.initialBuyInBb =
      handoverBb !== undefined
        ? handoverBb
        : (preferredBot.initialBuyInBb ?? table?.config.startingStackBb);
    preferredBot.pendingRebuyBb = 0;
    preferredBot.rebuyCount = 0;
    preferredBot.totalRebuyBb = 0;
    if (table?.seats[preferredBot.seatIndex]) {
      table.seats[preferredBot.seatIndex].sittingOut = false;
    }
    return preferredBot;
  }

  if (seatMeta.length >= maxSeats) {
    return null;
  }

  const created: RoomSeatMeta = {
    seatIndex: seatMeta.length,
    kind: 'peer',
    peerId,
    clientToken: payload.clientToken,
    name: payload.name?.trim().slice(0, 18) || fallbackName,
    connected: true,
  };
  seatMeta.push(created);
  return created;
}

export interface BuildPublicRoomSnapshotOptions {
  paused?: boolean;
  turnRemainingMs?: number | null;
  handStartStacksBb?: number[];
  pendingSettings?: NormalizedFriendRoomSettings | null;
  allowLateJoin?: boolean;
  departedLedger?: DepartedLedgerEntry[];
  eliminations?: EliminationRecord[];
  tournamentStartHandNumber?: number;
}

/**
 * Counts how many seats are eligible to be dealt into the next hand
 * (not sitting out, not queued to sit out next hand, and not eliminated on a no-rebuy table).
 */
export function countNextHandEligibleSeats(
  table: PokerTableState | null,
  seatMeta: RoomSeatMeta[],
  settings: NormalizedFriendRoomSettings,
  pendingSettings?: NormalizedFriendRoomSettings | null
): number {
  const rebuyAllowed = (pendingSettings ?? settings).rebuyEnabled;
  if (!table) {
    return seatMeta.filter((m) => !m.sittingOut && !m.sitOutNextHand).length;
  }
  let count = 0;
  for (let i = 0; i < table.seats.length; i++) {
    const meta = seatMeta[i];
    const seat = table.seats[i];
    if (!seat) continue;
    if (meta?.sittingOut || meta?.sitOutNextHand) continue;
    if (!rebuyAllowed) {
      if (isSeatEliminated(table, seat)) continue;
      if (table.phase === 'SHOWDOWN' || table.phase === 'IDLE') {
        if (seat.stackBb <= 0.001) continue;
      } else if (seat.stackBb <= 0.001 && seat.folded) {
        continue;
      }
    }
    count += 1;
  }
  return count;
}

/**
 * Sets or queues sit-out status for a human seat on the Host.
 * - Between hands or when already folded: applies immediately.
 * - Mid-hand with live cards: queues `sitOutNextHand` so the current pot completes cleanly.
 * - Sitting back in (`sittingOut === false`): clears both flags immediately for the next deal.
 */
export function setSeatSitOutOnHost(params: {
  table: PokerTableState | null;
  seatMeta: RoomSeatMeta[];
  seatIndex: number;
  sittingOut: boolean;
}): {
  table: PokerTableState;
  seatMeta: RoomSeatMeta[];
  appliedImmediately: boolean;
  queuedNextHand: boolean;
  sittingOut: boolean;
  sitOutNextHand: boolean;
  seatName: string;
} | null {
  const { table, seatMeta, seatIndex, sittingOut } = params;
  if (!table) return null;
  const seat = table.seats[seatIndex];
  const meta = seatMeta[seatIndex];
  if (!seat || !meta || meta.kind === 'bot') return null;
  if (isSeatEliminated(table, seat)) return null;

  const nextMeta = seatMeta.map((m, i) => (i === seatIndex ? { ...m } : m));
  const targetMeta = nextMeta[seatIndex];

  if (!sittingOut) {
    if (!targetMeta.sittingOut && !targetMeta.sitOutNextHand && !seat.sittingOut) return null;
    targetMeta.sittingOut = false;
    targetMeta.sitOutNextHand = false;
    const nextTable: PokerTableState = {
      ...table,
      seats: table.seats.map((s, i) => (i === seatIndex ? { ...s, sittingOut: false } : s)),
    };
    return {
      table: nextTable,
      seatMeta: nextMeta,
      appliedImmediately: true,
      queuedNextHand: false,
      sittingOut: false,
      sitOutNextHand: false,
      seatName: targetMeta.name,
    };
  }

  const canApplyImmediately =
    table.phase === 'SHOWDOWN' || table.phase === 'IDLE' || seat.folded;

  if (canApplyImmediately) {
    if (targetMeta.sittingOut && !targetMeta.sitOutNextHand && seat.sittingOut) return null;
    targetMeta.sittingOut = true;
    targetMeta.sitOutNextHand = false;
    const nextTable: PokerTableState = {
      ...table,
      seats: table.seats.map((s, i) => (i === seatIndex ? { ...s, sittingOut: true } : s)),
    };
    return {
      table: nextTable,
      seatMeta: nextMeta,
      appliedImmediately: true,
      queuedNextHand: false,
      sittingOut: true,
      sitOutNextHand: false,
      seatName: targetMeta.name,
    };
  }

  if (targetMeta.sitOutNextHand) return null;
  targetMeta.sittingOut = false;
  targetMeta.sitOutNextHand = true;
  return {
    table,
    seatMeta: nextMeta,
    appliedImmediately: false,
    queuedNextHand: true,
    sittingOut: false,
    sitOutNextHand: true,
    seatName: targetMeta.name,
  };
}

/**
 * Produces a strictly sanitized public room snapshot where private hole cards
 * NEVER leak over broadcast channels. Cards appear only at a contested showdown.
 */
export function buildPublicRoomSnapshot(
  settings: FriendRoomSettings,
  status: 'lobby' | 'playing',
  table: PokerTableState | null,
  seatMeta: RoomSeatMeta[],
  options?: BuildPublicRoomSnapshotOptions
): PublicRoomSnapshot {
  const normalizedSettings = normalizeFriendRoomSettings(settings);
  const blindInfo = table
    ? getTableBlindLevel(table.config, Math.max(1, table.handNumber))
    : getTableBlindLevel(
        {
          arenaFormat: 'cash',
          blindEscalationHands: normalizedSettings.rebuyEnabled
            ? 0
            : normalizedSettings.blindEscalationHands,
          blindLevelStartHand: 1,
        },
        1
      );
  const clonedEliminations: EliminationRecord[] = (options?.eliminations ?? []).map((e) => ({
    ...e,
    eliminatedByNames: [...e.eliminatedByNames],
  }));
  const tournamentStartHandNumber =
    typeof options?.tournamentStartHandNumber === 'number' &&
    Number.isFinite(options.tournamentStartHandNumber) &&
    options.tournamentStartHandNumber >= 1
      ? Math.floor(options.tournamentStartHandNumber)
      : 1;

  if (!table) {
    return {
      settings: normalizedSettings,
      pendingSettings: options?.pendingSettings ?? null,
      allowLateJoin: Boolean(options?.allowLateJoin),
      status,
      paused: Boolean(options?.paused),
      activeSeatedCount: countNextHandEligibleSeats(
        null,
        seatMeta,
        normalizedSettings,
        options?.pendingSettings
      ),
      handNumber: 0,
      actionSeq: 0,
      phase: 'IDLE',
      buttonSeatIndex: 0,
      actingSeatIndex: null,
      potBb: 0,
      currentBetBb: 0,
      minRaiseBb: 1,
      board: [],
      winnerSeatIndices: [],
      winnerSummary: null,
      winnerSpec: null,
      isUncontestedShowdown: false,
      freezeoutFinished: false,
      blindLevel: blindInfo.level,
      blindMultiplier: blindInfo.multiplier,
      handsUntilNextLevel: blindInfo.handsUntilNextLevel,
      nextBlindMultiplier: blindInfo.nextMultiplier,
      tournamentStartHandNumber,
      eliminations: clonedEliminations,
      turnTimerSec: normalizedSettings.turnTimerSec,
      turnRemainingMs: null,
      actionLogTail: [],
      seats: seatMeta.map((m) => ({
        seatIndex: m.seatIndex,
        name: m.name,
        kind: m.kind,
        botId: m.botId,
        connected: m.connected,
        position: '',
        stackBb: normalizedSettings.startingStackBb,
        handStartStackBb: normalizedSettings.startingStackBb,
        initialBuyInBb:
          typeof m.initialBuyInBb === 'number' && Number.isFinite(m.initialBuyInBb)
            ? round2(m.initialBuyInBb)
            : normalizedSettings.startingStackBb,
        streetBetBb: 0,
        totalInvestedBb: 0,
        folded: false,
        eliminated: false,
        allIn: false,
        revealedCards: null,
        pendingRebuyBb: m.pendingRebuyBb ? round2(m.pendingRebuyBb) : 0,
        rebuyCount: m.rebuyCount ?? 0,
        totalRebuyBb: m.totalRebuyBb ? round2(m.totalRebuyBb) : 0,
      })),
      departedLedger: (options?.departedLedger ?? []).map((d) => ({ ...d })),
    };
  }

  const contestedShowdown =
    table.phase === 'SHOWDOWN' && table.seats.filter((s) => !s.folded).length >= 2;
  const isUncontestedShowdown =
    table.phase === 'SHOWDOWN' &&
    (table.winnerSpec?.type === 'uncontested' || !contestedShowdown);
  const aliveSeats = table.seats.filter((s) => s.stackBb > 0);
  const freezeoutFinished =
    !normalizedSettings.rebuyEnabled &&
    table.phase === 'SHOWDOWN' &&
    aliveSeats.length <= 1;

  const actionLogTail: PublicActionLogTailEntry[] = (table.actionLog ?? [])
    .slice(-40)
    .map((entry) => ({
      street: entry.street,
      seatName: entry.seatName,
      position: entry.position,
      text: entry.text,
      actionKind: entry.actionSpec?.kind,
    }));

  const safeTurnRemainingMs =
    normalizedSettings.turnTimerSec > 0 &&
    typeof options?.turnRemainingMs === 'number' &&
    Number.isFinite(options.turnRemainingMs)
      ? Math.max(0, Math.round(options.turnRemainingMs))
      : null;

  return {
    settings: normalizedSettings,
    pendingSettings: options?.pendingSettings ?? null,
    allowLateJoin: Boolean(options?.allowLateJoin),
    status,
    paused: Boolean(options?.paused),
    activeSeatedCount: countNextHandEligibleSeats(
      table,
      seatMeta,
      normalizedSettings,
      options?.pendingSettings
    ),
    handNumber: table.handNumber,
    actionSeq: table.actionLog.length,
    phase: table.phase,
    buttonSeatIndex: table.buttonSeatIndex,
    actingSeatIndex: table.actingSeatIndex,
    potBb: table.potBb,
    currentBetBb: table.currentBetBb,
    minRaiseBb: table.minRaiseBb,
    board: table.board,
    winnerSeatIndices: table.winnerSeatIndices,
    winnerSummary: table.winnerSummary ?? null,
    winnerSpec: table.winnerSpec ?? null,
    isUncontestedShowdown,
    freezeoutFinished,
    blindLevel: blindInfo.level,
    blindMultiplier: blindInfo.multiplier,
    handsUntilNextLevel: blindInfo.handsUntilNextLevel,
    nextBlindMultiplier: blindInfo.nextMultiplier,
    tournamentStartHandNumber,
    eliminations: clonedEliminations,
    turnTimerSec: normalizedSettings.turnTimerSec,
    turnRemainingMs: safeTurnRemainingMs,
    actionLogTail,
    seats: table.seats.map((seat, idx) => {
      const meta = seatMeta[idx];
      const recordedStart = options?.handStartStacksBb?.[idx];
      const fallbackStart =
        table.phase === 'SHOWDOWN'
          ? normalizedSettings.startingStackBb
          : round2(seat.stackBb + seat.totalInvestedBb);
      return {
        seatIndex: seat.seatIndex,
        name: meta?.name ?? seat.name,
        kind: meta?.kind ?? (idx === 0 ? 'host' : 'bot'),
        botId: meta?.botId,
        connected: meta?.connected ?? true,
        sittingOut: Boolean(meta?.sittingOut),
        sitOutNextHand: Boolean(meta?.sitOutNextHand),
        position:
          isSeatEliminated(table, seat) || (Boolean(meta?.sittingOut) && seat.folded)
            ? ''
            : seat.position,
        stackBb: seat.stackBb,
        handStartStackBb:
          typeof recordedStart === 'number' && Number.isFinite(recordedStart)
            ? round2(recordedStart)
            : fallbackStart,
        initialBuyInBb:
          typeof meta?.initialBuyInBb === 'number' && Number.isFinite(meta.initialBuyInBb)
            ? round2(meta.initialBuyInBb)
            : normalizedSettings.startingStackBb,
        streetBetBb: seat.streetBetBb,
        totalInvestedBb: seat.totalInvestedBb,
        folded: seat.folded,
        eliminated: isSeatEliminated(table, seat),
        allIn: seat.allIn,
        lastActionKind: seat.lastActionSpec?.kind,
        // STRICT PRIVACY: never expose hole cards unless legitimately shown at showdown
        revealedCards: contestedShowdown && !seat.folded ? seat.cards : null,
        pendingRebuyBb: meta?.pendingRebuyBb ? round2(meta.pendingRebuyBb) : 0,
        rebuyCount: meta?.rebuyCount ?? 0,
        totalRebuyBb: meta?.totalRebuyBb ? round2(meta.totalRebuyBb) : 0,
      };
    }),
    departedLedger: (options?.departedLedger ?? []).map((d) => ({ ...d })),
  };
}

export const FRIEND_BOT_POOL: BotId[] = ['sam', 'tex', 'mei', 'rico', 'nora', 'chloe'];

export function pickNextAvailableBotId(
  seatMeta: RoomSeatMeta[],
  excludeSeatIndex?: number
): BotId {
  const used = new Set<BotId>();
  for (const m of seatMeta) {
    if (m.seatIndex !== excludeSeatIndex && m.kind === 'bot' && m.botId) {
      used.add(m.botId);
    }
  }
  return FRIEND_BOT_POOL.find((id) => !used.has(id)) ?? FRIEND_BOT_POOL[0];
}

export function createHostTableForSeats(
  settings: FriendRoomSettings,
  humanSeats: RoomSeatMeta[]
): { table: PokerTableState; finalMeta: RoomSeatMeta[]; handStartStacksBb: number[] } {
  const normalized = normalizeFriendRoomSettings(settings);
  const finalMeta: RoomSeatMeta[] = humanSeats.map((m) => ({ ...m }));
  const targetSize: ArenaSize = normalized.fillWithBots
    ? normalized.maxSeats
    : (Math.max(2, Math.min(6, humanSeats.length)) as ArenaSize);

  // Snap to supported engine sizes (2, 3, 4, 6)
  const engineSize: ArenaSize =
    targetSize <= 2 ? 2 : targetSize === 3 ? 3 : targetSize === 4 ? 4 : 6;

  while (finalMeta.length < engineSize) {
    const botId = pickNextAvailableBotId(finalMeta);
    finalMeta.push({
      seatIndex: finalMeta.length,
      kind: 'bot',
      botId,
      name: BOT_BY_ID[botId].nameEn,
      connected: true,
    });
  }

  const normalizedMeta = finalMeta.slice(0, engineSize).map((m, idx) => ({
    ...m,
    seatIndex: idx,
    initialBuyInBb: normalized.startingStackBb,
    pendingRebuyBb: 0,
    rebuyCount: 0,
    totalRebuyBb: 0,
  }));

  const botArchetypes = normalizedMeta.slice(1).map((m) =>
    m.botId ? BOT_BY_ID[m.botId].archetype : 'Balanced Reg'
  );

  const cfg: ArenaConfig = {
    ...DEFAULT_ARENA_CONFIG,
    tableSize: engineSize,
    startingStackBb: normalized.startingStackBb,
    anteBb: normalized.anteBb,
    straddleEnabled: engineSize >= 4 ? normalized.straddleEnabled : false,
    arenaFormat: 'cash',
    allowRebuy: normalized.rebuyEnabled,
    blindEscalationHands: normalized.rebuyEnabled ? 0 : normalized.blindEscalationHands,
    blindLevelStartHand: 1,
    poolPreset: 'custom',
    botArchetypes,
    speed: 'fast',
    botDifficulty: normalized.botDifficulty,
  };

  const base = createTableFromConfig(cfg);
  // Sync human/bot display names into the engine seat table so action logs & archives match seatMeta
  base.seats = base.seats.map((seat, idx) => ({
    ...seat,
    name: normalizedMeta[idx]?.name ?? seat.name,
  }));
  const handStartStacksBb = base.seats.map((s) => round2(s.stackBb));
  const dealt = startNewHand(base);
  return { table: dealt, finalMeta: normalizedMeta, handStartStacksBb };
}

export interface DealNextHostHandOptions {
  settings?: NormalizedFriendRoomSettings;
  pendingSettings?: NormalizedFriendRoomSettings | null;
}

/**
 * Deals the next hand on the Host while applying any queued mid-room rule updates
 * and pending rebuys, and capturing exact pre-blind seat stacks (including automatic
 * cash-table short-stack top-ups when a seat drops below 20% of starting stack).
 */
export function dealNextHostHand(
  table: PokerTableState,
  seatMeta: RoomSeatMeta[],
  opts?: DealNextHostHandOptions
): {
  table: PokerTableState;
  handStartStacksBb: number[];
  seatMeta: RoomSeatMeta[];
  settings: NormalizedFriendRoomSettings | null;
  appliedPendingSettings: boolean;
  dealt: boolean;
  blindLevelBefore: number;
  blindLevelAfter: number;
  blindLevelIncreased: boolean;
  nextBlindMultiplier: number | null;
} {
  const blindLevelBefore = getTableBlindLevel(table.config, Math.max(1, table.handNumber)).level;
  const activeSettings = opts?.pendingSettings
    ? normalizeFriendRoomSettings({
        ...opts.pendingSettings,
        roomCode: opts.settings?.roomCode ?? opts.pendingSettings.roomCode,
        maxSeats: opts.settings?.maxSeats ?? opts.pendingSettings.maxSeats,
        fillWithBots: opts.settings?.fillWithBots ?? opts.pendingSettings.fillWithBots,
        straddleEnabled:
          table.seats.length >= 4 && opts.pendingSettings.blindEscalationHands === 0
            ? opts.pendingSettings.straddleEnabled
            : false,
      })
    : (opts?.settings ?? null);

  const prevEscalation = Math.max(0, Math.floor(table.config.blindEscalationHands ?? 0));
  const rebuyAllowed = activeSettings
    ? activeSettings.rebuyEnabled
    : table.config.allowRebuy !== false;
  const nextEscalation = rebuyAllowed
    ? 0
    : (activeSettings?.blindEscalationHands ?? prevEscalation);
  const nextBlindLevelStartHand =
    nextEscalation <= 0
      ? 1
      : prevEscalation === 0
        ? table.handNumber + 1
        : (table.config.blindLevelStartHand ?? 1);

  const nextConfig: ArenaConfig = activeSettings
    ? {
        ...table.config,
        startingStackBb: activeSettings.startingStackBb,
        anteBb: activeSettings.anteBb,
        straddleEnabled:
          table.seats.length >= 4 && nextEscalation === 0
            ? activeSettings.straddleEnabled
            : false,
        botDifficulty: activeSettings.botDifficulty,
        allowRebuy: activeSettings.rebuyEnabled,
        blindEscalationHands: nextEscalation,
        blindLevelStartHand: nextBlindLevelStartHand,
      }
    : {
        ...table.config,
        blindEscalationHands: nextEscalation,
        blindLevelStartHand: nextBlindLevelStartHand,
      };
  const nextSeatMeta: RoomSeatMeta[] = seatMeta.map((m) => ({ ...m }));
  const minThreshold = Math.max(15, nextConfig.startingStackBb * 0.2);

  const preDealStartStacks: number[] = [];
  const syncedSeats = table.seats.map((seat, idx) => {
    const meta = nextSeatMeta[idx];
    if (meta?.sitOutNextHand) {
      meta.sittingOut = true;
      meta.sitOutNextHand = false;
    }
    const isSittingOut = Boolean(meta?.sittingOut);
    const pendingAdd =
      rebuyAllowed && meta && typeof meta.pendingRebuyBb === 'number' && meta.pendingRebuyBb > 0
        ? round2(meta.pendingRebuyBb)
        : 0;
    if (!rebuyAllowed && meta && meta.pendingRebuyBb) {
      meta.pendingRebuyBb = 0;
    }
    if (meta && (typeof meta.initialBuyInBb !== 'number' || !Number.isFinite(meta.initialBuyInBb))) {
      meta.initialBuyInBb = table.config.startingStackBb;
    }
    const baseStack = round2(seat.stackBb);
    let adjustedStack = baseStack;
    if (pendingAdd > 0 && meta) {
      adjustedStack = Math.min(MAX_FRIEND_STACK_BB, round2(baseStack + pendingAdd));
      const actualPendingAdded = Math.max(0, round2(adjustedStack - baseStack));
      if (actualPendingAdded > 0) {
        meta.rebuyCount = (meta.rebuyCount ?? 0) + 1;
        meta.totalRebuyBb = round2((meta.totalRebuyBb ?? 0) + actualPendingAdded);
      }
      meta.pendingRebuyBb = 0;
    }
    const effectiveStartStack =
      rebuyAllowed && !isSittingOut
        ? adjustedStack < minThreshold
          ? nextConfig.startingStackBb
          : adjustedStack
        : round2(Math.max(0, adjustedStack));
    const autoTopUpAdded =
      rebuyAllowed && !isSittingOut
        ? Math.max(0, round2(effectiveStartStack - adjustedStack))
        : 0;
    if (autoTopUpAdded > 0 && meta) {
      meta.rebuyCount = (meta.rebuyCount ?? 0) + 1;
      meta.totalRebuyBb = round2((meta.totalRebuyBb ?? 0) + autoTopUpAdded);
    }
    preDealStartStacks.push(round2(effectiveStartStack));
    return {
      ...seat,
      name: meta?.name ?? seat.name,
      stackBb: adjustedStack,
      sittingOut: isSittingOut,
    };
  });

  const eligibleForNextHand = syncedSeats.filter(
    (s) => !s.sittingOut && (rebuyAllowed || s.stackBb > 0.001)
  ).length;
  if (eligibleForNextHand < 2) {
    return {
      table: {
        ...table,
        seats: syncedSeats,
      },
      handStartStacksBb: preDealStartStacks,
      seatMeta: nextSeatMeta,
      settings: opts?.settings ?? null,
      appliedPendingSettings: false,
      dealt: false,
      blindLevelBefore,
      blindLevelAfter: blindLevelBefore,
      blindLevelIncreased: false,
      nextBlindMultiplier: getTableBlindLevel(table.config, Math.max(1, table.handNumber)).multiplier,
    };
  }

  const syncedTable: PokerTableState = {
    ...table,
    config: nextConfig,
    seats: syncedSeats,
  };
  const next = startNewHand(syncedTable);
  const nextBlindInfo = getTableBlindLevel(next.config, Math.max(1, next.handNumber));
  return {
    table: next,
    handStartStacksBb: preDealStartStacks,
    seatMeta: nextSeatMeta,
    settings: activeSettings,
    appliedPendingSettings: Boolean(opts?.pendingSettings),
    dealt: true,
    blindLevelBefore,
    blindLevelAfter: nextBlindInfo.level,
    blindLevelIncreased: nextBlindInfo.isEscalating && nextBlindInfo.level > blindLevelBefore,
    nextBlindMultiplier: nextBlindInfo.multiplier,
  };
}

/**
 * Updates Friends room settings mid-room.
 * - In Lobby (`table === null`): every setting applies immediately (clamping maxSeats >= seated count).
 * - In Live Game (`table !== null`): venue, bot difficulty, and turn timer apply immediately;
 *   blinds, starting stack, ante, and straddle queue cleanly into `pendingSettings` for the next hand.
 */
export function applyHostSettingsUpdate(params: {
  currentSettings: NormalizedFriendRoomSettings;
  pendingSettings: NormalizedFriendRoomSettings | null;
  patch: Partial<FriendRoomSettings>;
  table: PokerTableState | null;
  seatMeta: RoomSeatMeta[];
}): {
  settings: NormalizedFriendRoomSettings;
  pendingSettings: NormalizedFriendRoomSettings | null;
  table: PokerTableState | null;
  seatMeta: RoomSeatMeta[];
  immediateChanged: boolean;
  queuedNextHand: boolean;
} {
  const { currentSettings, pendingSettings, patch, table, seatMeta } = params;

  if (!table) {
    const minRequiredSize: ArenaSize =
      seatMeta.length <= 2 ? 2 : seatMeta.length === 3 ? 3 : seatMeta.length <= 4 ? 4 : 6;
    const desiredMax = patch.maxSeats ?? currentSettings.maxSeats;
    const clampedMax: ArenaSize = desiredMax < minRequiredSize ? minRequiredSize : desiredMax;
    const impliedRebuyEnabled =
      patch.rebuyEnabled !== undefined
        ? Boolean(patch.rebuyEnabled)
        : typeof patch.blindEscalationHands === 'number' && patch.blindEscalationHands > 0
          ? false
          : currentSettings.rebuyEnabled;
    const nextSettings = normalizeFriendRoomSettings({
      ...currentSettings,
      ...patch,
      rebuyEnabled: impliedRebuyEnabled,
      blindEscalationHands: impliedRebuyEnabled
        ? 0
        : (patch.blindEscalationHands ?? currentSettings.blindEscalationHands),
      roomCode: currentSettings.roomCode,
      maxSeats: clampedMax,
    });
    const changed = JSON.stringify(nextSettings) !== JSON.stringify(currentSettings);
    return {
      settings: nextSettings,
      pendingSettings: null,
      table: null,
      seatMeta: seatMeta.map((m) => ({ ...m })),
      immediateChanged: changed,
      queuedNextHand: false,
    };
  }

  // Live table: immediate visual / AI / timer / rebuy / payout settings
  const impliedRebuyEnabled =
    patch.rebuyEnabled !== undefined
      ? Boolean(patch.rebuyEnabled)
      : typeof patch.blindEscalationHands === 'number' && patch.blindEscalationHands > 0
        ? false
        : currentSettings.rebuyEnabled;
  const nextImmediate = normalizeFriendRoomSettings({
    ...currentSettings,
    roomName: patch.roomName !== undefined ? patch.roomName : currentSettings.roomName,
    venueId: patch.venueId ?? currentSettings.venueId,
    botDifficulty: patch.botDifficulty ?? currentSettings.botDifficulty,
    turnTimerSec: patch.turnTimerSec ?? currentSettings.turnTimerSec,
    rebuyEnabled: impliedRebuyEnabled,
    blindEscalationHands: impliedRebuyEnabled ? 0 : currentSettings.blindEscalationHands,
    payoutStructure: patch.payoutStructure ?? currentSettings.payoutStructure,
    roomCode: currentSettings.roomCode,
    maxSeats: currentSettings.maxSeats,
    fillWithBots: currentSettings.fillWithBots,
    straddleEnabled:
      table.seats.length >= 4 && (impliedRebuyEnabled || currentSettings.blindEscalationHands === 0)
        ? currentSettings.straddleEnabled
        : false,
  });

  const immediateChanged =
    nextImmediate.roomName !== currentSettings.roomName ||
    nextImmediate.venueId !== currentSettings.venueId ||
    nextImmediate.botDifficulty !== currentSettings.botDifficulty ||
    nextImmediate.turnTimerSec !== currentSettings.turnTimerSec ||
    nextImmediate.rebuyEnabled !== currentSettings.rebuyEnabled ||
    nextImmediate.payoutStructure !== currentSettings.payoutStructure;

  const clearedEscalationNow =
    impliedRebuyEnabled && (table.config.blindEscalationHands ?? 0) > 0;

  const updatedTable: PokerTableState =
    nextImmediate.botDifficulty !== table.config.botDifficulty ||
    nextImmediate.rebuyEnabled !== table.config.allowRebuy ||
    clearedEscalationNow
      ? {
          ...table,
          config: {
            ...table.config,
            botDifficulty: nextImmediate.botDifficulty,
            allowRebuy: nextImmediate.rebuyEnabled,
            ...(clearedEscalationNow
              ? { blindEscalationHands: 0, blindLevelStartHand: 1 }
              : {}),
          },
        }
      : table;

  const nextSeatMeta: RoomSeatMeta[] = seatMeta.map((m) =>
    !nextImmediate.rebuyEnabled && m.pendingRebuyBb ? { ...m, pendingRebuyBb: 0 } : { ...m }
  );

  // Next-hand structural rules (blinds, starting stack, ante, straddle, blind escalation)
  const baseForPending = pendingSettings ?? currentSettings;
  const candidatePending = normalizeFriendRoomSettings({
    ...baseForPending,
    ...patch,
    roomCode: currentSettings.roomCode,
    roomName: nextImmediate.roomName,
    maxSeats: currentSettings.maxSeats,
    fillWithBots: currentSettings.fillWithBots,
    venueId: nextImmediate.venueId,
    botDifficulty: nextImmediate.botDifficulty,
    turnTimerSec: nextImmediate.turnTimerSec,
    rebuyEnabled: nextImmediate.rebuyEnabled,
    payoutStructure: nextImmediate.payoutStructure,
    blindEscalationHands: nextImmediate.rebuyEnabled
      ? 0
      : (patch.blindEscalationHands ?? baseForPending.blindEscalationHands),
    straddleEnabled:
      table.seats.length >= 4 &&
      (nextImmediate.rebuyEnabled ||
        (patch.blindEscalationHands ?? baseForPending.blindEscalationHands) === 0)
        ? (patch.straddleEnabled ?? baseForPending.straddleEnabled)
        : false,
  });

  const hasNextHandDiff =
    candidatePending.bigBlindChips !== nextImmediate.bigBlindChips ||
    candidatePending.startingStackBb !== nextImmediate.startingStackBb ||
    candidatePending.anteBb !== nextImmediate.anteBb ||
    candidatePending.straddleEnabled !== nextImmediate.straddleEnabled ||
    candidatePending.blindEscalationHands !== nextImmediate.blindEscalationHands;

  return {
    settings: nextImmediate,
    pendingSettings: hasNextHandDiff ? candidatePending : null,
    table: updatedTable,
    seatMeta: nextSeatMeta,
    immediateChanged,
    queuedNextHand: hasNextHandDiff,
  };
}

/**
 * Applies a rebuy / stack top-up for a specific seat.
 * - At SHOWDOWN / IDLE: applies immediately to the seat's live stack and updates the rebuy ledger.
 * - Mid-hand: queues into `pendingRebuyBb` so effective stacks never mutate mid-pot.
 */
export function applySeatRebuyOnHost(params: {
  table: PokerTableState | null;
  seatMeta: RoomSeatMeta[];
  settings: NormalizedFriendRoomSettings;
  pendingSettings?: NormalizedFriendRoomSettings | null;
  seatIndex: number;
  mode: RebuyMode;
}): {
  table: PokerTableState;
  seatMeta: RoomSeatMeta[];
  appliedImmediately: boolean;
  addedBb: number;
  queuedTotalBb: number;
  seatName: string;
} | null {
  const { table, seatMeta, settings, pendingSettings, seatIndex, mode } = params;
  if (!table) return null;
  if (!settings.rebuyEnabled || (pendingSettings && !pendingSettings.rebuyEnabled)) {
    return null;
  }
  const seat = table.seats[seatIndex];
  const meta = seatMeta[seatIndex];
  if (!seat || !meta) return null;

  const targetStartBb = (pendingSettings ?? settings).startingStackBb;
  const currentPending = meta.pendingRebuyBb ?? 0;
  const effectiveStack = round2(seat.stackBb + currentPending);

  let addedBb = 0;
  if (mode === 'top_up') {
    addedBb = Math.max(0, round2(targetStartBb - effectiveStack));
  } else if (mode === 'add_50') {
    addedBb = Math.min(50, Math.max(0, round2(MAX_FRIEND_STACK_BB - effectiveStack)));
  } else if (mode === 'add_100') {
    addedBb = Math.min(100, Math.max(0, round2(MAX_FRIEND_STACK_BB - effectiveStack)));
  }
  if (addedBb <= 0.001) return null;

  const nextMeta = seatMeta.map((m, i) => (i === seatIndex ? { ...m } : m));
  const targetMeta = nextMeta[seatIndex];

  if (table.phase === 'SHOWDOWN' || table.phase === 'IDLE') {
    const nextStack = round2(Math.min(MAX_FRIEND_STACK_BB, seat.stackBb + addedBb));
    const actualAdded = Math.max(0, round2(nextStack - seat.stackBb));
    if (actualAdded <= 0.001) return null;
    const nextTable: PokerTableState = {
      ...table,
      seats: table.seats.map((s, i) => (i === seatIndex ? { ...s, stackBb: nextStack } : s)),
    };
    if (typeof targetMeta.initialBuyInBb !== 'number' || !Number.isFinite(targetMeta.initialBuyInBb)) {
      targetMeta.initialBuyInBb = settings.startingStackBb;
    }
    targetMeta.rebuyCount = (targetMeta.rebuyCount ?? 0) + 1;
    targetMeta.totalRebuyBb = round2((targetMeta.totalRebuyBb ?? 0) + actualAdded);
    return {
      table: nextTable,
      seatMeta: nextMeta,
      appliedImmediately: true,
      addedBb: actualAdded,
      queuedTotalBb: targetMeta.pendingRebuyBb ?? 0,
      seatName: targetMeta.name,
    };
  }

  targetMeta.pendingRebuyBb = round2(currentPending + addedBb);
  return {
    table,
    seatMeta: nextMeta,
    appliedImmediately: false,
    addedBb,
    queuedTotalBb: targetMeta.pendingRebuyBb,
    seatName: targetMeta.name,
  };
}

/**
 * Resets all seat stacks to the room's starting stack between hands (SHOWDOWN / IDLE only).
 */
export function resetTableStacksOnHost(
  table: PokerTableState | null,
  seatMeta: RoomSeatMeta[],
  settings: NormalizedFriendRoomSettings,
  pendingSettings?: NormalizedFriendRoomSettings | null
): {
  table: PokerTableState;
  seatMeta: RoomSeatMeta[];
  departedLedger: DepartedLedgerEntry[];
  eliminations: EliminationRecord[];
  tournamentStartHandNumber: number;
} | null {
  if (!table || (table.phase !== 'SHOWDOWN' && table.phase !== 'IDLE')) return null;
  const active = pendingSettings ?? settings;
  const targetStartBb = active.startingStackBb;
  const nextStartHandNumber = table.handNumber + 1;
  return {
    table: {
      ...table,
      config: {
        ...table.config,
        blindEscalationHands: active.rebuyEnabled ? 0 : active.blindEscalationHands,
        blindLevelStartHand: nextStartHandNumber,
      },
      seats: table.seats.map((s) => ({
        ...s,
        stackBb: targetStartBb,
        folded: false,
        sittingOut: false,
        allIn: false,
        lastActionText: '',
      })),
    },
    seatMeta: seatMeta.map((m) => ({
      ...m,
      sittingOut: false,
      sitOutNextHand: false,
      initialBuyInBb: targetStartBb,
      pendingRebuyBb: 0,
      rebuyCount: 0,
      totalRebuyBb: 0,
    })),
    departedLedger: [],
    eliminations: [],
    tournamentStartHandNumber: nextStartHandNumber,
  };
}

/**
 * Kicks a peer (or replaces them with a bot without banning) on the Host.
 * - Never affects seat 0 (Host).
 * - In Lobby: removes the seat and re-indexes remaining seats.
 * - In Live Game: swaps the seat cleanly to an available Bot so seat indices,
 *   button rotation, and active pot math remain intact.
 */
export function kickOrReplaceSeatOnHost(params: {
  seatMeta: RoomSeatMeta[];
  table: PokerTableState | null;
  kickedPeers: KickedPeerRecord[];
  departedLedger?: DepartedLedgerEntry[];
  seatIndex: number;
  banRejoin?: boolean;
  nowMs?: number;
}): {
  seatMeta: RoomSeatMeta[];
  table: PokerTableState | null;
  kickedPeers: KickedPeerRecord[];
  departedLedger: DepartedLedgerEntry[];
  kickedPeerId?: string;
  kickedName: string;
  replacedWithBotName?: string;
} | null {
  const {
    seatMeta,
    table,
    kickedPeers,
    departedLedger = [],
    seatIndex,
    banRejoin = true,
    nowMs = Date.now(),
  } = params;
  if (seatIndex <= 0 || seatIndex >= seatMeta.length) return null;
  const target = seatMeta[seatIndex];
  if (!target || target.kind !== 'peer') return null;

  const nextKickedPeers = [...kickedPeers];
  if (banRejoin && target.clientToken) {
    const existsIdx = nextKickedPeers.findIndex((k) => k.clientToken === target.clientToken);
    const entry: KickedPeerRecord = {
      clientToken: target.clientToken,
      name: target.name,
      kickedAt: nowMs,
    };
    if (existsIdx >= 0) nextKickedPeers[existsIdx] = entry;
    else nextKickedPeers.push(entry);
  }

  if (!table) {
    const filtered = seatMeta
      .filter((_, i) => i !== seatIndex)
      .map((m, idx) => ({ ...m, seatIndex: idx }));
    return {
      seatMeta: filtered,
      table: null,
      kickedPeers: nextKickedPeers,
      departedLedger: departedLedger.map((d) => ({ ...d })),
      kickedPeerId: target.peerId,
      kickedName: target.name,
    };
  }

  const targetSeat = table.seats[seatIndex];
  const handoverBb =
    table.phase === 'SHOWDOWN' || table.phase === 'IDLE'
      ? round2(targetSeat.stackBb)
      : round2(targetSeat.stackBb + targetSeat.totalInvestedBb);
  const outgoingBuyInBb = round2(
    (target.initialBuyInBb ?? table.config.startingStackBb) + (target.totalRebuyBb ?? 0)
  );
  const nextDepartedLedger: DepartedLedgerEntry[] = [
    ...departedLedger.map((d) => ({ ...d })),
    {
      id: `peer-${seatIndex}-${nowMs.toString(36)}-${departedLedger.length}`,
      name: target.name,
      kind: 'peer',
      buyInBb: outgoingBuyInBb,
      cashOutBb: handoverBb,
      netBb: round2(handoverBb - outgoingBuyInBb),
      rebuyCount: target.rebuyCount ?? 0,
    },
  ];

  const botId = pickNextAvailableBotId(seatMeta, seatIndex);
  const botInfo = BOT_BY_ID[botId];
  const nextMeta = seatMeta.map((m, idx) =>
    idx === seatIndex
      ? {
          seatIndex,
          kind: 'bot' as const,
          botId,
          name: botInfo.nameEn,
          connected: true,
          sittingOut: false,
          sitOutNextHand: false,
          initialBuyInBb: handoverBb,
          pendingRebuyBb: 0,
          rebuyCount: 0,
          totalRebuyBb: 0,
        }
      : { ...m }
  );

  const nextBotArchetypes = [...table.config.botArchetypes];
  if (seatIndex - 1 >= 0 && seatIndex - 1 < nextBotArchetypes.length) {
    nextBotArchetypes[seatIndex - 1] = botInfo.archetype;
  }

  const nextTable: PokerTableState = {
    ...table,
    config: {
      ...table.config,
      botArchetypes: nextBotArchetypes,
    },
    seats: table.seats.map((s, idx) =>
      idx === seatIndex
        ? {
            ...s,
            name: botInfo.nameEn,
            archetype: botInfo.archetype,
            sittingOut: false,
          }
        : s
    ),
  };

  return {
    seatMeta: nextMeta,
    table: nextTable,
    kickedPeers: nextKickedPeers,
    departedLedger: nextDepartedLedger,
    kickedPeerId: target.peerId,
    kickedName: target.name,
    replacedWithBotName: botInfo.nameEn,
  };
}

export function allowKickedPeerRejoin(
  kickedPeers: KickedPeerRecord[],
  clientToken: string
): KickedPeerRecord[] {
  return kickedPeers.filter((k) => k.clientToken !== clientToken);
}

/**
 * Cycles or sets a Bot seat's persona (name + archetype) in Lobby or Live Game.
 */
export function swapBotPersonaOnHost(params: {
  seatMeta: RoomSeatMeta[];
  table: PokerTableState | null;
  seatIndex: number;
  botId?: BotId;
}): { seatMeta: RoomSeatMeta[]; table: PokerTableState | null; botName: string } | null {
  const { seatMeta, table, seatIndex } = params;
  const target = seatMeta[seatIndex];
  if (!target || target.kind !== 'bot') return null;

  let nextBotId: BotId;
  if (params.botId && params.botId in BOT_BY_ID) {
    nextBotId = params.botId;
  } else {
    const curIdx = target.botId ? FRIEND_BOT_POOL.indexOf(target.botId) : -1;
    const usedElsewhere = new Set(
      seatMeta
        .filter((m) => m.seatIndex !== seatIndex && m.kind === 'bot' && m.botId)
        .map((m) => m.botId as BotId)
    );
    let candidate = FRIEND_BOT_POOL[(curIdx + 1) % FRIEND_BOT_POOL.length];
    for (let step = 1; step <= FRIEND_BOT_POOL.length; step++) {
      const probe = FRIEND_BOT_POOL[(curIdx + step) % FRIEND_BOT_POOL.length];
      if (!usedElsewhere.has(probe)) {
        candidate = probe;
        break;
      }
    }
    nextBotId = candidate;
  }

  const botInfo = BOT_BY_ID[nextBotId];
  const nextMeta = seatMeta.map((m, idx) =>
    idx === seatIndex
      ? {
          ...m,
          botId: nextBotId,
          name: botInfo.nameEn,
        }
      : { ...m }
  );

  if (!table) {
    return { seatMeta: nextMeta, table: null, botName: botInfo.nameEn };
  }

  const nextBotArchetypes = [...table.config.botArchetypes];
  if (seatIndex - 1 >= 0 && seatIndex - 1 < nextBotArchetypes.length) {
    nextBotArchetypes[seatIndex - 1] = botInfo.archetype;
  }

  const nextTable: PokerTableState = {
    ...table,
    config: {
      ...table.config,
      botArchetypes: nextBotArchetypes,
    },
    seats: table.seats.map((s, idx) =>
      idx === seatIndex
        ? {
            ...s,
            name: botInfo.nameEn,
            archetype: botInfo.archetype,
          }
        : s
    ),
  };

  return { seatMeta: nextMeta, table: nextTable, botName: botInfo.nameEn };
}

/**
 * Adds a Bot seat while in Lobby (up to `maxSeats`).
 */
export function addLobbyBotSeatOnHost(
  seatMeta: RoomSeatMeta[],
  maxSeats: ArenaSize
): RoomSeatMeta[] | null {
  if (seatMeta.length >= maxSeats) return null;
  const botId = pickNextAvailableBotId(seatMeta);
  const botInfo = BOT_BY_ID[botId];
  return [
    ...seatMeta.map((m) => ({ ...m })),
    {
      seatIndex: seatMeta.length,
      kind: 'bot',
      botId,
      name: botInfo.nameEn,
      connected: true,
    },
  ];
}

/**
 * Removes a Bot seat while in Lobby and re-indexes remaining seats.
 */
export function removeLobbyBotSeatOnHost(
  seatMeta: RoomSeatMeta[],
  seatIndex: number
): RoomSeatMeta[] | null {
  const target = seatMeta[seatIndex];
  if (!target || target.kind !== 'bot') return null;
  return seatMeta
    .filter((_, i) => i !== seatIndex)
    .map((m, idx) => ({ ...m, seatIndex: idx }));
}

/**
 * Reorders non-host seats (`seatIndex >= 1`) in Lobby so Host can arrange table seating.
 */
export function moveLobbySeatOnHost(
  seatMeta: RoomSeatMeta[],
  seatIndex: number,
  direction: 'up' | 'down'
): RoomSeatMeta[] | null {
  if (seatIndex <= 0 || seatIndex >= seatMeta.length) return null;
  const targetIdx = direction === 'up' ? seatIndex - 1 : seatIndex + 1;
  if (targetIdx <= 0 || targetIdx >= seatMeta.length) return null;
  const next = seatMeta.map((m) => ({ ...m }));
  const tmp = next[seatIndex];
  next[seatIndex] = next[targetIdx];
  next[targetIdx] = tmp;
  return next.map((m, idx) => ({ ...m, seatIndex: idx }));
}

export function validateAndApplyPeerAction(
  table: PokerTableState,
  seatMeta: RoomSeatMeta[],
  fromPeerId: string,
  payload: ClientActionPayload,
  opts?: { paused?: boolean }
): PokerTableState | null {
  if (opts?.paused) return null;
  if (table.phase === 'SHOWDOWN' || table.phase === 'IDLE') return null;
  if (payload.handNumber !== table.handNumber) return null;
  if (typeof payload.actionSeq === 'number' && payload.actionSeq !== table.actionLog.length) {
    return null;
  }
  const actingIdx = table.actingSeatIndex;
  if (actingIdx === null) return null;
  const meta = seatMeta[actingIdx];
  if (!meta || meta.kind !== 'peer' || meta.peerId !== fromPeerId) return null;
  return applyPlayerAction(table, actingIdx, payload.action, payload.raiseToBb);
}

/**
 * Determines the safest legal default action when a human turn timer expires
 * or when the Host recovers an offline peer's stalled turn: Check if free, else Fold.
 */
export function resolveTimeoutAction(
  table: PokerTableState,
  seatIndex: number
): 'check' | 'fold' {
  const seat = table.seats[seatIndex];
  if (!seat) return 'fold';
  const toCallBb = Math.max(0, table.currentBetBb - seat.streetBetBb);
  return toCallBb <= 0.001 ? 'check' : 'fold';
}

export function applyTimeoutOrHostRecoveryAction(
  table: PokerTableState,
  seatMeta: RoomSeatMeta[],
  seatIndex: number
): { nextTable: PokerTableState; action: 'check' | 'fold'; seatName: string } | null {
  if (table.phase === 'SHOWDOWN' || table.phase === 'IDLE') return null;
  if (table.actingSeatIndex !== seatIndex) return null;
  const meta = seatMeta[seatIndex];
  if (!meta) return null;
  const action = resolveTimeoutAction(table, seatIndex);
  const nextTable = applyPlayerAction(table, seatIndex, action);
  return {
    nextTable,
    action,
    seatName: meta.name,
  };
}

/**
 * Maps a Friends table size to a canonical cash presetId accepted by handArchiveDb.
 */
export function resolveFriendsArchivePresetId(tableSize: ArenaSize): PlayPresetId {
  return tableSize === 2 ? 'heads_up' : 'welcome_6max';
}

/**
 * Builds an ArchivedHandRecord (`source: 'friends'`) from the Host's authoritative table state.
 */
export function buildFriendsHostArchivedHandRecord(params: {
  table: PokerTableState;
  settings: FriendRoomSettings;
  handStartHeroBb: number;
  playedAt?: number;
  id?: string;
}): ArchivedHandRecord | null {
  const normalized = normalizeFriendRoomSettings(params.settings);
  const tableSize = (
    VALID_ARENA_SIZES.has(params.table.seats.length as ArenaSize)
      ? params.table.seats.length
      : params.table.config.tableSize
  ) as ArenaSize;
  const presetId = resolveFriendsArchivePresetId(tableSize);
  const id =
    params.id ??
    `fr-${normalized.roomCode.toLowerCase()}-h${params.table.handNumber}-${(params.playedAt ?? Date.now()).toString(36)}`;

  return buildArchivedHandRecord({
    table: params.table,
    presetId,
    venueId: normalized.venueId,
    bigBlindChips: normalized.bigBlindChips,
    handStartHeroBb: params.handStartHeroBb,
    source: 'friends',
    playedAt: params.playedAt,
    id,
  });
}

/**
 * Builds an ArchivedHandRecord (`source: 'friends'`) for a Guest peer using only
 * the public room snapshot plus their own private hole cards (no engine leaks).
 */
export function buildFriendsGuestArchivedHandRecord(params: {
  snapshot: PublicRoomSnapshot;
  mySeatIndex: number;
  myCards: [Card, Card] | null;
  handStartMyBb?: number;
  playedAt?: number;
  id?: string;
}): ArchivedHandRecord | null {
  const { snapshot, mySeatIndex, myCards } = params;
  if (snapshot.phase !== 'SHOWDOWN') return null;
  const mySeat = snapshot.seats[mySeatIndex];
  if (!mySeat) return null;

  const normalized = normalizeFriendRoomSettings(snapshot.settings);
  const tableSize = (
    VALID_ARENA_SIZES.has(snapshot.seats.length as ArenaSize)
      ? snapshot.seats.length
      : normalized.maxSeats
  ) as ArenaSize;
  const presetId = resolveFriendsArchivePresetId(tableSize);
  const playedAt =
    typeof params.playedAt === 'number' && Number.isFinite(params.playedAt)
      ? Math.round(params.playedAt)
      : Date.now();
  const id =
    params.id ??
    `frg-${normalized.roomCode.toLowerCase()}-s${mySeatIndex}-h${snapshot.handNumber}-${playedAt.toString(36)}`;

  const startBb =
    typeof params.handStartMyBb === 'number' && Number.isFinite(params.handStartMyBb)
      ? params.handStartMyBb
      : typeof mySeat.handStartStackBb === 'number' && Number.isFinite(mySeat.handStartStackBb)
        ? mySeat.handStartStackBb
        : normalized.startingStackBb;

  const deltaBb = round2(mySeat.stackBb - startBb);
  const deltaChips = Math.round(deltaBb * normalized.bigBlindChips);
  const heroWon = snapshot.winnerSeatIndices.includes(mySeatIndex);
  const uncontested = Boolean(snapshot.isUncontestedShowdown);
  const wentToShowdown = !mySeat.folded && !uncontested;
  const wonAtShowdown = wentToShowdown && heroWon;
  const sawFlop =
    snapshot.board.length >= 3 &&
    (!mySeat.folded ||
      (snapshot.actionLogTail ?? []).some(
        (e) => e.seatName === mySeat.name && e.street !== 'preflop'
      ));

  let didEnterPot = false;
  let didRaisePreflop = false;
  let postflopAggressiveActions = 0;
  let postflopCalls = 0;
  let postflopChecks = 0;

  const actionLog: ArchivedActionEntry[] = [];
  for (const entry of snapshot.actionLogTail ?? []) {
    const isMe = entry.seatName === mySeat.name && entry.position === mySeat.position;
    actionLog.push({
      street: entry.street,
      seatName: entry.seatName,
      isHero: isMe ? true : undefined,
      position: entry.position,
      text: entry.text,
    });
    if (!isMe) continue;
    const kind = entry.actionKind;
    if (entry.street === 'preflop') {
      if (kind === 'call' || kind === 'call_allin') {
        didEnterPot = true;
      } else if (kind && AGGRESSIVE_KINDS.has(kind)) {
        didEnterPot = true;
        didRaisePreflop = true;
      }
    } else {
      if (kind === 'check') postflopChecks += 1;
      else if (kind === 'call' || kind === 'call_allin') postflopCalls += 1;
      else if (kind && AGGRESSIVE_KINDS.has(kind)) postflopAggressiveActions += 1;
    }
  }

  let heroHandCategory: HandCategory | undefined;
  if (myCards && snapshot.board.length >= 3) {
    try {
      heroHandCategory = evaluateHand([...myCards, ...snapshot.board]).category;
    } catch {
      heroHandCategory = undefined;
    }
  }

  const heroPosition: Position = VALID_POSITIONS.has(mySeat.position as Position)
    ? (mySeat.position as Position)
    : 'BTN';
  const finalStreet: Street =
    snapshot.board.length >= 5
      ? 'river'
      : snapshot.board.length === 4
        ? 'turn'
        : snapshot.board.length >= 3
          ? 'flop'
          : 'preflop';

  const raw: ArchivedHandRecord = {
    id,
    schemaVersion: 1,
    playedAt,
    dateKey: new Date(playedAt).toISOString().slice(0, 10),
    source: 'friends',
    presetId,
    venueId: normalized.venueId,
    arenaFormat: 'cash',
    tableSize,
    botDifficulty: normalized.botDifficulty,
    handNumber: Math.max(1, Math.round(snapshot.handNumber)),
    bigBlindChips: normalized.bigBlindChips,
    opponentsCount: Math.max(1, snapshot.seats.length - 1),
    heroPosition,
    heroCards: myCards ? [{ ...myCards[0] }, { ...myCards[1] }] : null,
    board: snapshot.board.slice(0, 5).map((c) => ({ ...c })),
    finalStreet,
    potBb: round2(Math.max(0, snapshot.potBb)),
    deltaBb,
    deltaChips,
    heroWon,
    uncontested,
    sawFlop,
    wentToShowdown,
    wonAtShowdown,
    didEnterPot,
    didRaisePreflop,
    didThreeBet: false,
    hadThreeBetOpp: false,
    hadCbetOpp: false,
    didCbet: false,
    hadFoldToCbetOpp: false,
    didFoldToCbet: false,
    postflopAggressiveActions,
    postflopCalls,
    postflopChecks,
    heroHandCategory,
    winnerSummary: snapshot.winnerSummary ?? null,
    audits: [],
    actionLog,
  };

  return sanitizeArchivedHandRecord(raw);
}

/**
 * Validates and sanitizes a persisted per-tab Friends session snapshot for mid-hand reload recovery.
 */
export function sanitizeFriendsSession(
  raw: unknown,
  nowMs: number = Date.now()
): FriendsSessionSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<FriendsSessionSnapshot>;
  if (obj.version !== 1) return null;
  if (typeof obj.updatedAt !== 'number' || !Number.isFinite(obj.updatedAt)) return null;
  if (nowMs - obj.updatedAt > FRIENDS_SESSION_MAX_AGE_MS || obj.updatedAt > nowMs + 60_000) {
    return null;
  }

  const roomCode = typeof obj.roomCode === 'string' ? normalizeRoomCode(obj.roomCode) : '';
  if (!roomCode) return null;
  const nickname =
    typeof obj.nickname === 'string' && obj.nickname.trim().length > 0
      ? obj.nickname.trim().slice(0, 18)
      : obj.role === 'host'
        ? 'Host'
        : 'Friend';
  const archiveEnabled = obj.archiveEnabled !== false;

  if (obj.role === 'guest') {
    const g = obj as Partial<GuestFriendsSessionSnapshot>;
    const mySeatIndex =
      typeof g.mySeatIndex === 'number' && Number.isInteger(g.mySeatIndex) && g.mySeatIndex >= 0
        ? g.mySeatIndex
        : 1;
    return {
      version: 1,
      role: 'guest',
      roomCode,
      nickname,
      mySeatIndex,
      archiveEnabled,
      updatedAt: obj.updatedAt,
    };
  }

  if (obj.role === 'host') {
    const h = obj as Partial<HostFriendsSessionSnapshot>;
    if (!h.settings || typeof h.settings !== 'object') return null;
    const settings = normalizeFriendRoomSettings({ ...h.settings, roomCode });

    if (!Array.isArray(h.seatMeta) || h.seatMeta.length === 0) return null;
    const seatMeta: RoomSeatMeta[] = [];
    for (let i = 0; i < h.seatMeta.length; i++) {
      const m = h.seatMeta[i];
      if (!m || typeof m !== 'object') return null;
      if (m.kind !== 'host' && m.kind !== 'peer' && m.kind !== 'bot') return null;
      const botId =
        typeof m.botId === 'string' && m.botId in BOT_BY_ID ? (m.botId as BotId) : undefined;
      seatMeta.push({
        seatIndex: i,
        kind: m.kind,
        peerId: typeof m.peerId === 'string' ? m.peerId : undefined,
        clientToken: typeof m.clientToken === 'string' ? m.clientToken : undefined,
        name:
          typeof m.name === 'string' && m.name.trim().length > 0
            ? m.name.trim().slice(0, 18)
            : m.kind === 'host'
              ? nickname
              : `Seat ${i + 1}`,
        botId,
        // After a Host page reload, remote peers must re-handshake before being marked online
        connected: m.kind === 'peer' ? false : true,
        sittingOut: m.kind === 'bot' ? false : Boolean(m.sittingOut),
        sitOutNextHand: m.kind === 'bot' ? false : Boolean(m.sitOutNextHand),
        initialBuyInBb:
          typeof m.initialBuyInBb === 'number' &&
          Number.isFinite(m.initialBuyInBb) &&
          m.initialBuyInBb >= 0
            ? round2(Math.min(MAX_FRIEND_STACK_BB * 2, m.initialBuyInBb))
            : settings.startingStackBb,
        pendingRebuyBb:
          typeof m.pendingRebuyBb === 'number' && Number.isFinite(m.pendingRebuyBb) && m.pendingRebuyBb > 0
            ? round2(Math.min(MAX_FRIEND_STACK_BB, m.pendingRebuyBb))
            : 0,
        rebuyCount:
          typeof m.rebuyCount === 'number' && Number.isFinite(m.rebuyCount) && m.rebuyCount > 0
            ? Math.round(m.rebuyCount)
            : 0,
        totalRebuyBb:
          typeof m.totalRebuyBb === 'number' && Number.isFinite(m.totalRebuyBb) && m.totalRebuyBb > 0
            ? round2(m.totalRebuyBb)
            : 0,
      });
    }
    if (seatMeta[0]?.kind !== 'host') return null;

    const pendingSettings =
      h.pendingSettings && typeof h.pendingSettings === 'object'
        ? normalizeFriendRoomSettings({ ...h.pendingSettings, roomCode })
        : null;

    const kickedPeers: KickedPeerRecord[] = Array.isArray(h.kickedPeers)
      ? h.kickedPeers
          .filter(
            (k): k is KickedPeerRecord =>
              Boolean(k) &&
              typeof k === 'object' &&
              typeof k.clientToken === 'string' &&
              k.clientToken.length > 0
          )
          .slice(0, 30)
          .map((k) => ({
            clientToken: k.clientToken,
            name: typeof k.name === 'string' && k.name.trim() ? k.name.trim().slice(0, 18) : 'Player',
            kickedAt: typeof k.kickedAt === 'number' && Number.isFinite(k.kickedAt) ? k.kickedAt : nowMs,
          }))
      : [];

    const allowLateJoin = h.allowLateJoin !== false;

    const departedLedger: DepartedLedgerEntry[] = Array.isArray(h.departedLedger)
      ? h.departedLedger
          .filter(
            (d): d is DepartedLedgerEntry =>
              Boolean(d) &&
              typeof d === 'object' &&
              typeof d.id === 'string' &&
              d.id.length > 0 &&
              (d.kind === 'peer' || d.kind === 'bot') &&
              typeof d.buyInBb === 'number' &&
              Number.isFinite(d.buyInBb) &&
              typeof d.cashOutBb === 'number' &&
              Number.isFinite(d.cashOutBb) &&
              typeof d.netBb === 'number' &&
              Number.isFinite(d.netBb)
          )
          .slice(0, 50)
          .map((d) => ({
            id: d.id,
            name: typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 18) : 'Player',
            kind: d.kind,
            buyInBb: round2(Math.max(0, d.buyInBb)),
            cashOutBb: round2(Math.max(0, d.cashOutBb)),
            netBb: round2(d.netBb),
            rebuyCount:
              typeof d.rebuyCount === 'number' && Number.isFinite(d.rebuyCount) && d.rebuyCount > 0
                ? Math.round(d.rebuyCount)
                : 0,
          }))
      : [];

    let table: PokerTableState | null = null;
    if (h.table !== null && h.table !== undefined) {
      const t = h.table as Partial<PokerTableState>;
      if (
        !t ||
        typeof t !== 'object' ||
        !Array.isArray(t.seats) ||
        t.seats.length < 2 ||
        !VALID_PHASES.has(t.phase as TablePhase) ||
        typeof t.handNumber !== 'number' ||
        !Number.isFinite(t.handNumber) ||
        !t.seats[0]?.isHero
      ) {
        return null;
      }
      table = t as PokerTableState;
    }

    const handStartStacksBb = Array.isArray(h.handStartStacksBb)
      ? h.handStartStacksBb.map((v) =>
          typeof v === 'number' && Number.isFinite(v) ? round2(v) : settings.startingStackBb
        )
      : table
        ? table.seats.map((s) => round2(s.stackBb + s.totalInvestedBb))
        : [];

    const eliminations: EliminationRecord[] = Array.isArray(h.eliminations)
      ? h.eliminations
          .filter(
            (e): e is EliminationRecord =>
              Boolean(e) &&
              typeof e === 'object' &&
              typeof e.seatIndex === 'number' &&
              Number.isInteger(e.seatIndex) &&
              e.seatIndex >= 0 &&
              e.seatIndex < seatMeta.length &&
              (e.kind === 'host' || e.kind === 'peer' || e.kind === 'bot') &&
              typeof e.eliminatedOnHand === 'number' &&
              Number.isFinite(e.eliminatedOnHand) &&
              typeof e.preHandStackBb === 'number' &&
              Number.isFinite(e.preHandStackBb)
          )
          .slice(0, 20)
          .map((e) => ({
            seatIndex: e.seatIndex,
            name: typeof e.name === 'string' && e.name.trim() ? e.name.trim().slice(0, 18) : `Seat ${e.seatIndex + 1}`,
            kind: e.kind,
            eliminatedOnHand: Math.max(1, Math.round(e.eliminatedOnHand)),
            preHandStackBb: round2(Math.max(0, e.preHandStackBb)),
            eliminatedByNames: Array.isArray(e.eliminatedByNames)
              ? e.eliminatedByNames
                  .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
                  .slice(0, 6)
                  .map((n) => n.trim().slice(0, 18))
              : [],
          }))
      : [];

    const tournamentStartHandNumber =
      typeof h.tournamentStartHandNumber === 'number' &&
      Number.isFinite(h.tournamentStartHandNumber) &&
      h.tournamentStartHandNumber >= 1
        ? Math.floor(h.tournamentStartHandNumber)
        : 1;

    return {
      version: 1,
      role: 'host',
      roomCode,
      nickname,
      settings,
      pendingSettings,
      kickedPeers,
      allowLateJoin,
      seatMeta,
      departedLedger,
      eliminations,
      tournamentStartHandNumber,
      table,
      handStartStacksBb,
      archivedHandNumber:
        typeof h.archivedHandNumber === 'number' && Number.isFinite(h.archivedHandNumber)
          ? Math.max(0, Math.round(h.archivedHandNumber))
          : 0,
      archiveEnabled,
      paused: Boolean(h.paused),
      pausedTurnRemainingMs:
        typeof h.pausedTurnRemainingMs === 'number' &&
        Number.isFinite(h.pausedTurnRemainingMs) &&
        h.pausedTurnRemainingMs >= 0
          ? Math.round(h.pausedTurnRemainingMs)
          : null,
      turnDeadlineEpochMs:
        typeof h.turnDeadlineEpochMs === 'number' && Number.isFinite(h.turnDeadlineEpochMs)
          ? h.turnDeadlineEpochMs
          : null,
      updatedAt: obj.updatedAt,
    };
  }

  return null;
}

export function saveFriendsSession(snapshot: FriendsSessionSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(FRIENDS_SESSION_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function loadFriendsSession(nowMs: number = Date.now()): FriendsSessionSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(FRIENDS_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = sanitizeFriendsSession(JSON.parse(raw), nowMs);
    if (!parsed) {
      window.sessionStorage.removeItem(FRIENDS_SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearFriendsSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(FRIENDS_SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export interface SessionLedgerRow {
  id: string;
  seatIndex: number | null;
  name: string;
  kind: 'host' | 'peer' | 'bot';
  active: boolean;
  eliminated: boolean;
  connected: boolean;
  buyInBb: number;
  buyInChips: number;
  rebuyCount: number;
  totalRebuyBb: number;
  stackBb: number;
  stackChips: number;
  netBb: number;
  netChips: number;
}

export interface SettlementTransfer {
  fromName: string;
  fromKind: 'host' | 'peer' | 'bot';
  toName: string;
  toKind: 'host' | 'peer' | 'bot';
  amountBb: number;
  amountChips: number;
}

export interface SessionLedgerSummary {
  roomCode: string;
  roomName: string;
  bigBlindChips: number;
  handsPlayed: number;
  isMidHandSnapshot: boolean;
  livePotBb: number;
  livePotChips: number;
  totalBuyInBb: number;
  totalBuyInChips: number;
  totalStackBb: number;
  totalStackChips: number;
  isBalanced: boolean;
  hasBotsInTransfers: boolean;
  rows: SessionLedgerRow[];
  transfers: SettlementTransfer[];
}

function formatCompactBb(bb: number): string {
  const rounded = round2(bb);
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
}

/**
 * Computes a minimal, deterministic greedy set of debtor -> creditor transfers
 * so every net balance settles to zero in at most N - 1 transfers.
 */
export function computeSettlementTransfers(
  rows: Pick<SessionLedgerRow, 'name' | 'kind' | 'netBb'>[],
  bigBlindChips: number
): SettlementTransfer[] {
  const debtors = rows
    .filter((r) => r.netBb < -0.005)
    .map((r) => ({ name: r.name, kind: r.kind, remaining: round2(-r.netBb) }))
    .sort((a, b) => b.remaining - a.remaining || a.name.localeCompare(b.name));

  const creditors = rows
    .filter((r) => r.netBb > 0.005)
    .map((r) => ({ name: r.name, kind: r.kind, remaining: round2(r.netBb) }))
    .sort((a, b) => b.remaining - a.remaining || a.name.localeCompare(b.name));

  const transfers: SettlementTransfer[] = [];
  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const debtor = debtors[di];
    const creditor = creditors[ci];
    const amountBb = round2(Math.min(debtor.remaining, creditor.remaining));
    if (amountBb > 0.005) {
      transfers.push({
        fromName: debtor.name,
        fromKind: debtor.kind,
        toName: creditor.name,
        toKind: creditor.kind,
        amountBb,
        amountChips: Math.round(amountBb * bigBlindChips),
      });
    }
    debtor.remaining = round2(debtor.remaining - amountBb);
    creditor.remaining = round2(creditor.remaining - amountBb);
    if (debtor.remaining <= 0.005) di += 1;
    if (creditor.remaining <= 0.005) ci += 1;
  }
  return transfers;
}

/**
 * Builds the authoritative zero-sum Session Ledger and Settle-Up summary from a PublicRoomSnapshot.
 * Mid-hand snapshots use `handStartStackBb` so active pots never appear as missing chips.
 */
export function computeSessionLedger(snapshot: PublicRoomSnapshot): SessionLedgerSummary {
  const bbChips = snapshot.settings.bigBlindChips;
  const startingStackBb = snapshot.settings.startingStackBb;
  const isMidHandSnapshot =
    snapshot.status === 'playing' &&
    snapshot.phase !== 'SHOWDOWN' &&
    snapshot.phase !== 'IDLE';

  const activeRows: SessionLedgerRow[] = snapshot.seats.map((seat) => {
    const initialBuyInBb =
      typeof seat.initialBuyInBb === 'number' && Number.isFinite(seat.initialBuyInBb)
        ? round2(seat.initialBuyInBb)
        : startingStackBb;
    const totalRebuyBb =
      typeof seat.totalRebuyBb === 'number' && Number.isFinite(seat.totalRebuyBb)
        ? round2(seat.totalRebuyBb)
        : 0;
    const buyInBb = round2(initialBuyInBb + totalRebuyBb);
    const stackBb = isMidHandSnapshot
      ? round2(seat.handStartStackBb ?? seat.stackBb + (seat.totalInvestedBb ?? 0))
      : round2(seat.stackBb);
    const netBb = round2(stackBb - buyInBb);
    return {
      id: `seat-${seat.seatIndex}`,
      seatIndex: seat.seatIndex,
      name: seat.name,
      kind: seat.kind,
      active: true,
      eliminated: Boolean(seat.eliminated),
      connected: seat.connected,
      buyInBb,
      buyInChips: Math.round(buyInBb * bbChips),
      rebuyCount: seat.rebuyCount ?? 0,
      totalRebuyBb,
      stackBb,
      stackChips: Math.round(stackBb * bbChips),
      netBb,
      netChips: Math.round(netBb * bbChips),
    };
  });

  const departedRows: SessionLedgerRow[] = (snapshot.departedLedger ?? []).map((entry) => ({
    id: entry.id,
    seatIndex: null,
    name: entry.name,
    kind: entry.kind,
    active: false,
    eliminated: false,
    connected: false,
    buyInBb: round2(entry.buyInBb),
    buyInChips: Math.round(entry.buyInBb * bbChips),
    rebuyCount: entry.rebuyCount ?? 0,
    totalRebuyBb: Math.max(0, round2(entry.buyInBb - startingStackBb)),
    stackBb: round2(entry.cashOutBb),
    stackChips: Math.round(entry.cashOutBb * bbChips),
    netBb: round2(entry.netBb),
    netChips: Math.round(entry.netBb * bbChips),
  }));

  const rows = [...activeRows, ...departedRows].sort((a, b) => {
    if (Math.abs(b.netBb - a.netBb) > 0.001) return b.netBb - a.netBb;
    if (Math.abs(b.buyInBb - a.buyInBb) > 0.001) return b.buyInBb - a.buyInBb;
    if (a.active !== b.active) return a.active ? -1 : 1;
    return (a.seatIndex ?? 999) - (b.seatIndex ?? 999);
  });

  const totalBuyInBb = round2(rows.reduce((sum, r) => sum + r.buyInBb, 0));
  const totalStackBb = round2(rows.reduce((sum, r) => sum + r.stackBb, 0));
  const netSumBb = rows.reduce((sum, r) => sum + r.netBb, 0);
  const transfers = computeSettlementTransfers(rows, bbChips);
  const hasBotsInTransfers = transfers.some(
    (t) => t.fromKind === 'bot' || t.toKind === 'bot'
  );

  return {
    roomCode: snapshot.settings.roomCode,
    roomName: snapshot.settings.roomName,
    bigBlindChips: bbChips,
    handsPlayed: snapshot.handNumber,
    isMidHandSnapshot,
    livePotBb: isMidHandSnapshot ? round2(snapshot.potBb) : 0,
    livePotChips: isMidHandSnapshot ? Math.round(snapshot.potBb * bbChips) : 0,
    totalBuyInBb,
    totalBuyInChips: Math.round(totalBuyInBb * bbChips),
    totalStackBb,
    totalStackChips: Math.round(totalStackBb * bbChips),
    isBalanced: Math.abs(netSumBb) < 0.05,
    hasBotsInTransfers,
    rows,
    transfers,
  };
}

/**
 * Formats a concise, paste-ready plain-text Session Ledger & Settle-Up Summary for chat apps.
 */
export function formatSessionLedgerText(
  summary: SessionLedgerSummary,
  locale: 'en' | 'zh-CN'
): string {
  const isZh = locale === 'zh-CN';
  const title = summary.roomName
    ? `${summary.roomName} (${summary.roomCode})`
    : summary.roomCode;
  const stakes = `${summary.bigBlindChips / 2}/${summary.bigBlindChips}`;
  const lines: string[] = [];

  lines.push(
    isZh
      ? `TurnRiver 私人桌账单 — ${title}`
      : `TurnRiver Private Table Ledger — ${title}`
  );
  lines.push(
    isZh
      ? `手数：${summary.handsPlayed} 手 · 盲注：${stakes} · 总买入：${summary.totalBuyInChips.toLocaleString()} (${formatCompactBb(summary.totalBuyInBb)} BB)`
      : `Hands: ${summary.handsPlayed} · Blinds: ${stakes} · Total Buy-In: ${summary.totalBuyInChips.toLocaleString()} (${formatCompactBb(summary.totalBuyInBb)} BB)`
  );
  if (summary.isMidHandSnapshot) {
    lines.push(
      isZh
        ? `注：第 ${summary.handsPlayed} 手进行中（底池 ${summary.livePotChips.toLocaleString()}），以下为本手发牌前结算快照。`
        : `Note: Hand #${summary.handsPlayed} in progress (pot ${summary.livePotChips.toLocaleString()}); balances reflect pre-hand stacks.`
    );
  }

  lines.push('');
  lines.push(isZh ? '盈亏排行：' : 'Standings:');
  summary.rows.forEach((row, idx) => {
    const sign = row.netChips > 0 ? '+' : '';
    const bbSign = row.netBb > 0 ? '+' : '';
    const tags: string[] = [];
    if (row.kind === 'bot') tags.push(isZh ? '电脑' : 'Bot');
    if (!row.active) tags.push(isZh ? '已离座' : 'Left');
    else if (row.eliminated) tags.push(isZh ? '已淘汰' : 'Eliminated');
    const tagStr = tags.length > 0 ? ` [${tags.join('·')}]` : '';
    const rebuyStr =
      row.rebuyCount > 0
        ? isZh
          ? `，补码 ${row.rebuyCount} 次`
          : `, ${row.rebuyCount} rebuy${row.rebuyCount === 1 ? '' : 's'}`
        : '';
    lines.push(
      isZh
        ? `${idx + 1}. ${row.name}${tagStr}: ${sign}${row.netChips.toLocaleString()} (${bbSign}${formatCompactBb(row.netBb)} BB) · 买入 ${row.buyInChips.toLocaleString()}${rebuyStr}`
        : `${idx + 1}. ${row.name}${tagStr}: ${sign}${row.netChips.toLocaleString()} (${bbSign}${formatCompactBb(row.netBb)} BB) · Buy-in ${row.buyInChips.toLocaleString()}${rebuyStr}`
    );
  });

  lines.push('');
  lines.push(isZh ? '建议结算方案：' : 'Settle-Up:');
  if (summary.transfers.length === 0) {
    lines.push(isZh ? '• 全员打平，无需转账。' : '• All even — no transfers needed.');
  } else {
    for (const t of summary.transfers) {
      lines.push(
        isZh
          ? `• ${t.fromName} → ${t.toName}: ${t.amountChips.toLocaleString()} (${formatCompactBb(t.amountBb)} BB)`
          : `• ${t.fromName} -> ${t.toName}: ${t.amountChips.toLocaleString()} (${formatCompactBb(t.amountBb)} BB)`
      );
    }
    if (summary.hasBotsInTransfers) {
      lines.push(
        isZh
          ? '（含电脑座位以保持总账平衡）'
          : '(Includes Bot seats so table totals balance to zero)'
      );
    }
  }

  lines.push('');
  lines.push(
    isZh
      ? '仅限免费娱乐筹码记账，不含真钱交易。'
      : 'Play-chips entertainment ledger only — no real money.'
  );

  return lines.join('\n');
}

/**
 * Idempotently records newly busted seats at SHOWDOWN for elimination / Sit-&-Go tables.
 * Safe to invoke on every host broadcast so no bustout (including preflop blind all-ins) is ever missed.
 */
export function syncEliminationRecordsAfterHand(params: {
  table: PokerTableState;
  seatMeta: RoomSeatMeta[];
  handStartStacksBb: number[];
  existingEliminations: EliminationRecord[];
}): EliminationRecord[] {
  const { table, seatMeta, handStartStacksBb, existingEliminations } = params;
  const activeFiltered = existingEliminations
    .filter((rec) => {
      const s = table.seats[rec.seatIndex];
      return s && s.stackBb <= 0.001;
    })
    .map((rec) => ({
      ...rec,
      eliminatedByNames: [...rec.eliminatedByNames],
    }));

  if (table.phase !== 'SHOWDOWN' || !isEliminationTable(table.config)) {
    return activeFiltered;
  }

  const recordedSeats = new Set(activeFiltered.map((r) => r.seatIndex));
  for (let idx = 0; idx < table.seats.length; idx++) {
    if (recordedSeats.has(idx)) continue;
    const seat = table.seats[idx];
    if (!seat || seat.stackBb > 0.001) continue;
    const preHandStackBb = round2(
      Math.max(0, handStartStacksBb[idx] ?? seat.totalInvestedBb)
    );
    if (preHandStackBb <= 0.001) continue;
    const meta = seatMeta[idx];
    const eliminatedByNames = table.winnerSeatIndices
      .filter((wIdx) => wIdx !== idx)
      .map((wIdx) => seatMeta[wIdx]?.name ?? table.seats[wIdx]?.name ?? `Seat ${wIdx + 1}`);
    activeFiltered.push({
      seatIndex: idx,
      name: meta?.name ?? seat.name,
      kind: meta?.kind ?? (idx === 0 ? 'host' : 'bot'),
      eliminatedOnHand: Math.max(1, table.handNumber),
      preHandStackBb,
      eliminatedByNames,
    });
    recordedSeats.add(idx);
  }

  return activeFiltered;
}

export interface TournamentStandingRow {
  seatIndex: number;
  name: string;
  kind: 'host' | 'peer' | 'bot';
  place: number;
  isTiedPlace: boolean;
  eliminated: boolean;
  eliminatedOnHand: number | null;
  eliminatedByNames: string[];
  preHandStackBb: number | null;
  knockouts: number;
  stackBb: number;
  stackChips: number;
  buyInBb: number;
  buyInChips: number;
  payoutPct: number;
  payoutChips: number;
  payoutBb: number;
  netChips: number;
  netBb: number;
}

export interface TournamentStandingsSummary {
  roomCode: string;
  roomName: string;
  isSitAndGo: boolean;
  isElimination: boolean;
  isFinished: boolean;
  isProjected: boolean;
  handsPlayed: number;
  blindLevel: number;
  blindMultiplier: number;
  baseBbChips: number;
  activeSbChips: number;
  activeBbChips: number;
  payoutStructure: FriendPayoutStructure;
  payoutPercentages: number[];
  prizePoolChips: number;
  prizePoolBb: number;
  totalBuyInChips: number;
  totalPayoutChips: number;
  isBalanced: boolean;
  hasBotsInTransfers: boolean;
  rows: TournamentStandingRow[];
  transfers: SettlementTransfer[];
}

export function resolvePayoutPercentages(
  seatCount: number,
  structure: FriendPayoutStructure
): number[] {
  if (structure === 'winner_take_all') return [100];
  if (structure === 'top_2') return seatCount >= 2 ? [65, 35] : [100];
  if (structure === 'top_3') {
    return seatCount >= 3 ? [50, 30, 20] : seatCount === 2 ? [65, 35] : [100];
  }
  // 'auto'
  if (seatCount <= 3) return [100];
  if (seatCount <= 5) return [65, 35];
  return [50, 30, 20];
}

function formatOrdinalEn(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/**
 * Computes TDA Rule 16 final/live standings and zero-sum integer prize-pool settlement
 * for Private Table Sit-&-Go and no-rebuy elimination games.
 */
export function computeTournamentStandings(
  snapshot: PublicRoomSnapshot,
  payoutOverride?: FriendPayoutStructure
): TournamentStandingsSummary {
  const baseBbChips = snapshot.settings.bigBlindChips;
  const blindMultiplier = snapshot.blindMultiplier || 1;
  const activeBbChips = Math.max(1, Math.round(blindMultiplier * baseBbChips));
  const activeSbChips = Math.max(1, Math.round(0.5 * blindMultiplier * baseBbChips));
  const isElimination = !snapshot.settings.rebuyEnabled;
  const isSitAndGo = isElimination && snapshot.settings.blindEscalationHands > 0;
  const isFinished = Boolean(snapshot.freezeoutFinished);
  const startHand = snapshot.tournamentStartHandNumber ?? 1;
  const handsPlayed =
    snapshot.handNumber >= startHand
      ? Math.max(0, snapshot.handNumber - startHand + 1)
      : Math.max(0, snapshot.handNumber);
  const isMidHand =
    snapshot.status === 'playing' &&
    snapshot.phase !== 'SHOWDOWN' &&
    snapshot.phase !== 'IDLE';

  const elimBySeat = new Map<number, EliminationRecord>();
  const knockoutCounts = new Map<string, number>();
  for (const rec of snapshot.eliminations ?? []) {
    elimBySeat.set(rec.seatIndex, rec);
    for (const killer of rec.eliminatedByNames) {
      knockoutCounts.set(killer, (knockoutCounts.get(killer) ?? 0) + 1);
    }
  }

  const buyInBySeat = snapshot.seats.map((seat) => {
    const init =
      typeof seat.initialBuyInBb === 'number' && Number.isFinite(seat.initialBuyInBb)
        ? round2(seat.initialBuyInBb)
        : snapshot.settings.startingStackBb;
    const rebuy =
      typeof seat.totalRebuyBb === 'number' && Number.isFinite(seat.totalRebuyBb)
        ? round2(seat.totalRebuyBb)
        : 0;
    return round2(init + rebuy);
  });

  const prizePoolChips = buyInBySeat.reduce(
    (sum, bb) => sum + Math.round(bb * baseBbChips),
    0
  );
  const prizePoolBb = round2(prizePoolChips / baseBbChips);

  interface RankedCandidate {
    seatIndex: number;
    name: string;
    kind: 'host' | 'peer' | 'bot';
    eliminated: boolean;
    eliminatedOnHand: number | null;
    eliminatedByNames: string[];
    preHandStackBb: number | null;
    knockouts: number;
    stackBb: number;
    stackChips: number;
    buyInBb: number;
    buyInChips: number;
  }

  const candidates: RankedCandidate[] = snapshot.seats.map((seat, idx) => {
    const elim = elimBySeat.get(seat.seatIndex);
    const eliminated = Boolean(seat.eliminated || (isElimination && seat.stackBb <= 0.001 && !isMidHand));
    const displayStackBb = isMidHand
      ? round2(seat.stackBb + (seat.totalInvestedBb ?? 0))
      : round2(seat.stackBb);
    const buyInBb = buyInBySeat[idx];
    return {
      seatIndex: seat.seatIndex,
      name: seat.name,
      kind: seat.kind,
      eliminated,
      eliminatedOnHand: eliminated ? (elim?.eliminatedOnHand ?? snapshot.handNumber) : null,
      eliminatedByNames: eliminated ? (elim?.eliminatedByNames ?? []) : [],
      preHandStackBb: eliminated ? (elim?.preHandStackBb ?? null) : null,
      knockouts: knockoutCounts.get(seat.name) ?? 0,
      stackBb: eliminated ? 0 : displayStackBb,
      stackChips: eliminated ? 0 : Math.round(displayStackBb * baseBbChips),
      buyInBb,
      buyInChips: Math.round(buyInBb * baseBbChips),
    };
  });

  // Alive seats first (stack desc), then eliminated seats (TDA Rule 16: bustout hand desc, pre-hand stack desc)
  candidates.sort((a, b) => {
    if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
    if (!a.eliminated && !b.eliminated) {
      if (Math.abs(b.stackBb - a.stackBb) > 0.005) return b.stackBb - a.stackBb;
      return a.seatIndex - b.seatIndex;
    }
    const ha = a.eliminatedOnHand ?? 0;
    const hb = b.eliminatedOnHand ?? 0;
    if (hb !== ha) return hb - ha;
    const pa = a.preHandStackBb ?? 0;
    const pb = b.preHandStackBb ?? 0;
    if (Math.abs(pb - pa) > 0.005) return pb - pa;
    return a.seatIndex - b.seatIndex;
  });

  const payoutStructure = payoutOverride ?? snapshot.settings.payoutStructure;
  const payoutPercentages = resolvePayoutPercentages(candidates.length, payoutStructure);

  // Assign TDA places (exact ties share place number)
  const places: number[] = [];
  const tiedFlags: boolean[] = candidates.map(() => false);
  for (let i = 0; i < candidates.length; i++) {
    if (i === 0) {
      places.push(1);
      continue;
    }
    const prev = candidates[i - 1];
    const curr = candidates[i];
    const exactElimTie =
      prev.eliminated &&
      curr.eliminated &&
      prev.eliminatedOnHand === curr.eliminatedOnHand &&
      prev.preHandStackBb !== null &&
      curr.preHandStackBb !== null &&
      Math.abs(prev.preHandStackBb - curr.preHandStackBb) < 0.01;
    if (exactElimTie) {
      places.push(places[i - 1]);
      tiedFlags[i - 1] = true;
      tiedFlags[i] = true;
    } else {
      places.push(i + 1);
    }
  }

  // Group tied ranges and split bridged payout slots equally
  const rawPctByIdx: number[] = candidates.map(() => 0);
  let gi = 0;
  while (gi < candidates.length) {
    let gj = gi;
    while (gj + 1 < candidates.length && places[gj + 1] === places[gi]) {
      gj += 1;
    }
    let combinedPct = 0;
    for (let slot = gi; slot <= gj; slot++) {
      combinedPct += payoutPercentages[slot] ?? 0;
    }
    const count = gj - gi + 1;
    const sharePct = combinedPct / count;
    for (let slot = gi; slot <= gj; slot++) {
      rawPctByIdx[slot] = sharePct;
    }
    gi = gj + 1;
  }

  // Largest-remainder integer chip allocation so sum(payoutChips) === prizePoolChips exactly
  const exactChips = rawPctByIdx.map((pct) => (prizePoolChips * pct) / 100);
  const floorChips = exactChips.map((v) => Math.floor(v));
  let remainder = prizePoolChips - floorChips.reduce((sum, v) => sum + v, 0);
  const orderByFrac = exactChips
    .map((v, idx) => ({ idx, frac: v - floorChips[idx], pct: rawPctByIdx[idx] }))
    .filter((item) => item.pct > 0)
    .sort((a, b) => b.frac - a.frac || a.idx - b.idx);
  let ri = 0;
  while (remainder > 0 && orderByFrac.length > 0) {
    floorChips[orderByFrac[ri % orderByFrac.length].idx] += 1;
    remainder -= 1;
    ri += 1;
  }

  const rows: TournamentStandingRow[] = candidates.map((c, idx) => {
    const payoutChips = floorChips[idx];
    const payoutBb = round2(payoutChips / baseBbChips);
    const netChips = payoutChips - c.buyInChips;
    const netBb = round2(netChips / baseBbChips);
    return {
      seatIndex: c.seatIndex,
      name: c.name,
      kind: c.kind,
      place: places[idx],
      isTiedPlace: tiedFlags[idx],
      eliminated: c.eliminated,
      eliminatedOnHand: c.eliminatedOnHand,
      eliminatedByNames: c.eliminatedByNames,
      preHandStackBb: c.preHandStackBb,
      knockouts: c.knockouts,
      stackBb: c.stackBb,
      stackChips: c.stackChips,
      buyInBb: c.buyInBb,
      buyInChips: c.buyInChips,
      payoutPct: round2(rawPctByIdx[idx]),
      payoutChips,
      payoutBb,
      netChips,
      netBb,
    };
  });

  const totalBuyInChips = rows.reduce((sum, r) => sum + r.buyInChips, 0);
  const totalPayoutChips = rows.reduce((sum, r) => sum + r.payoutChips, 0);
  const transfers = computeSettlementTransfers(
    rows.map((r) => ({ name: r.name, kind: r.kind, netBb: r.netBb })),
    baseBbChips
  );
  const hasBotsInTransfers = transfers.some(
    (t) => t.fromKind === 'bot' || t.toKind === 'bot'
  );

  return {
    roomCode: snapshot.settings.roomCode,
    roomName: snapshot.settings.roomName,
    isSitAndGo,
    isElimination,
    isFinished,
    isProjected: !isFinished,
    handsPlayed,
    blindLevel: snapshot.blindLevel,
    blindMultiplier,
    baseBbChips,
    activeSbChips,
    activeBbChips,
    payoutStructure,
    payoutPercentages,
    prizePoolChips,
    prizePoolBb,
    totalBuyInChips,
    totalPayoutChips,
    isBalanced: totalBuyInChips === totalPayoutChips,
    hasBotsInTransfers,
    rows,
    transfers,
  };
}

/**
 * Formats a concise, paste-ready Sit-&-Go Final Standings & Prize-Pool Settlement summary.
 */
export function formatTournamentStandingsText(
  summary: TournamentStandingsSummary,
  locale: 'en' | 'zh-CN'
): string {
  const isZh = locale === 'zh-CN';
  const title = summary.roomName
    ? `${summary.roomName} (${summary.roomCode})`
    : summary.roomCode;
  const modeLabel = summary.isSitAndGo
    ? isZh
      ? 'SNG 锦标赛'
      : 'Sit & Go'
    : isZh
      ? '淘汰赛'
      : 'Freezeout';
  const statusLabel = summary.isFinished
    ? isZh
      ? '最终排名'
      : 'Final Standings'
    : isZh
      ? '实时排名（预计分配）'
      : 'Live Standings (Projected)';
  const lines: string[] = [];

  lines.push(
    isZh
      ? `TurnRiver ${modeLabel}${statusLabel} — ${title}`
      : `TurnRiver ${modeLabel} ${statusLabel} — ${title}`
  );
  lines.push(
    isZh
      ? `手数：${summary.handsPlayed} 手 · 级别：Lv.${summary.blindLevel} (${summary.activeSbChips}/${summary.activeBbChips}) · 奖池：${summary.prizePoolChips.toLocaleString()} (${formatCompactBb(summary.prizePoolBb)} BB)`
      : `Hands: ${summary.handsPlayed} · Level: Lv.${summary.blindLevel} (${summary.activeSbChips}/${summary.activeBbChips}) · Prize Pool: ${summary.prizePoolChips.toLocaleString()} (${formatCompactBb(summary.prizePoolBb)} BB)`
  );
  lines.push(
    isZh
      ? `奖励分配：${summary.payoutPercentages.map((p) => `${p}%`).join(' / ')}`
      : `Payouts: ${summary.payoutPercentages.map((p) => `${p}%`).join(' / ')}`
  );

  lines.push('');
  lines.push(isZh ? '名次与奖金：' : 'Standings:');
  for (const row of summary.rows) {
    const placeLabel = isZh
      ? `第${row.place}名${row.isTiedPlace ? '(并列)' : ''}`
      : `${row.isTiedPlace ? 'T-' : ''}${formatOrdinalEn(row.place)}`;
    const tags: string[] = [];
    if (row.kind === 'bot') tags.push(isZh ? '电脑' : 'Bot');
    if (row.knockouts > 0) tags.push(isZh ? `淘汰×${row.knockouts}` : `KO×${row.knockouts}`);
    const tagStr = tags.length > 0 ? ` [${tags.join('·')}]` : '';
    const statusStr = row.eliminated
      ? isZh
        ? `第${row.eliminatedOnHand ?? '?'}手出局`
        : `Out H#${row.eliminatedOnHand ?? '?'}`
      : summary.isFinished && row.place === 1
        ? isZh
          ? '冠军'
          : 'Champion'
        : `${row.stackChips.toLocaleString()}`;
    const netSign = row.netChips > 0 ? '+' : '';
    lines.push(
      isZh
        ? `${placeLabel} ${row.name}${tagStr} · ${statusStr} · 奖金 ${row.payoutChips.toLocaleString()} (${netSign}${row.netChips.toLocaleString()})`
        : `${placeLabel} ${row.name}${tagStr} · ${statusStr} · Payout ${row.payoutChips.toLocaleString()} (${netSign}${row.netChips.toLocaleString()})`
    );
  }

  lines.push('');
  lines.push(isZh ? '建议结算方案：' : 'Settle-Up:');
  if (summary.transfers.length === 0) {
    lines.push(isZh ? '• 全员打平，无需转账。' : '• All even — no transfers needed.');
  } else {
    for (const t of summary.transfers) {
      lines.push(
        isZh
          ? `• ${t.fromName} → ${t.toName}: ${t.amountChips.toLocaleString()} (${formatCompactBb(t.amountBb)} BB)`
          : `• ${t.fromName} -> ${t.toName}: ${t.amountChips.toLocaleString()} (${formatCompactBb(t.amountBb)} BB)`
      );
    }
    if (summary.hasBotsInTransfers) {
      lines.push(
        isZh
          ? '（含电脑座位以保持奖池平衡）'
          : '(Includes Bot seats so prize pool totals balance to zero)'
      );
    }
  }

  lines.push('');
  lines.push(
    isZh
      ? '仅限免费娱乐筹码记账，不含真钱交易。'
      : 'Play-chips entertainment ledger only — no real money.'
  );

  return lines.join('\n');
}

export const FRIENDS_RTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.qq.com:3478' },
  { urls: 'stun:stun.miwifi.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export type FriendsTransportKind = 'realtime' | 'p2p';

export interface FriendsRoomLifecycle {
  onPeerJoin: (cb: (event: { peerId: string }) => void) => void;
  onPeerLeave: (cb: (event: { peerId: string }) => void) => void;
}

export interface FriendsP2PChannel {
  room: FriendsRoomLifecycle;
  selfPeerId: string;
  transport: FriendsTransportKind;
  sendState: (snapshot: PublicRoomSnapshot, targetPeer?: string) => void;
  onState: (cb: (snapshot: PublicRoomSnapshot, peerId: string) => void) => void;
  sendPrivateCards: (payload: PrivateHolePayload, targetPeer: string) => void;
  onPrivateCards: (cb: (payload: PrivateHolePayload, peerId: string) => void) => void;
  sendJoin: (payload: ClientJoinPayload, targetPeer?: string) => void;
  onJoin: (cb: (payload: ClientJoinPayload, peerId: string) => void) => void;
  sendAction: (payload: ClientActionPayload, targetPeer?: string) => void;
  onAction: (cb: (payload: ClientActionPayload, peerId: string) => void) => void;
  sendChat: (msg: ChatMessageItem) => void;
  onChat: (cb: (msg: ChatMessageItem, peerId: string) => void) => void;
  sendControl: (payload: RoomControlMessage, targetPeer?: string) => void;
  onControl: (cb: (payload: RoomControlMessage, peerId: string) => void) => void;
  onStatus?: (cb: (status: FriendsTransportStatus, detail?: string) => void) => void;
  leave: () => void;
}

export interface ConnectFriendsRoomOptions {
  supabaseConfigOverride?: SupabaseEnvConfig | null;
}

export function createConnectionPeerId(clientToken: string): string {
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${clientToken}-${suffix}`;
}

function isLocalhostFriendsRelayRequested(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  if (!isLocal) return false;
  return Boolean(
    (window as unknown as { __TURNRIVER_FRIENDS_RELAY__?: unknown }).__TURNRIVER_FRIENDS_RELAY__
  );
}

export function connectFriendsRoom(
  roomCode: string,
  options?: ConnectFriendsRoomOptions
): FriendsP2PChannel {
  const useLocalhostRelay =
    !(options && 'supabaseConfigOverride' in options) && isLocalhostFriendsRelayRequested();
  const supabaseConfig = useLocalhostRelay
    ? null
    : options && 'supabaseConfigOverride' in options
      ? options.supabaseConfigOverride ?? null
      : readSupabaseEnvConfig();
  const clientToken = getOrCreateClientToken();
  const selfPeerId =
    useLocalhostRelay || supabaseConfig ? createConnectionPeerId(clientToken) : clientToken;
  const transport: FriendsTransportKind = useLocalhostRelay || supabaseConfig ? 'realtime' : 'p2p';

  let disposed = false;

  const stateListeners: Array<(snapshot: PublicRoomSnapshot, peerId: string) => void> = [];
  const cardsListeners: Array<(payload: PrivateHolePayload, peerId: string) => void> = [];
  const joinListeners: Array<(payload: ClientJoinPayload, peerId: string) => void> = [];
  const actionListeners: Array<(payload: ClientActionPayload, peerId: string) => void> = [];
  const chatListeners: Array<(msg: ChatMessageItem, peerId: string) => void> = [];
  const controlListeners: Array<(payload: RoomControlMessage, peerId: string) => void> = [];
  const peerJoinListeners: Array<(event: { peerId: string }) => void> = [];
  const peerLeaveListeners: Array<(event: { peerId: string }) => void> = [];
  const statusListeners: Array<(status: FriendsTransportStatus, detail?: string) => void> = [];

  let latestStatus: FriendsTransportStatus = 'connecting';
  let latestStatusDetail: string | undefined;

  const emitStatus = (status: FriendsTransportStatus, detail?: string) => {
    if (disposed) return;
    latestStatus = status;
    latestStatusDetail = detail;
    for (const cb of statusListeners) cb(status, detail);
  };

  type SendFn = (data: unknown, targetPeer?: string) => void;
  interface BackendHandle {
    sendState: SendFn;
    sendPrivateCards: (data: unknown, targetPeer: string) => void;
    sendJoin: SendFn;
    sendAction: SendFn;
    sendChat: (data: unknown) => void;
    sendControl: SendFn;
    leave: () => void;
  }

  let backend: BackendHandle | null = null;
  const pendingCalls: Array<(b: BackendHandle) => void> = [];

  const dispatch = (fn: (b: BackendHandle) => void) => {
    if (disposed) return;
    if (backend) {
      fn(backend);
    } else {
      if (pendingCalls.length >= 60) pendingCalls.shift();
      pendingCalls.push(fn);
    }
  };

  const attachBackend = (next: BackendHandle) => {
    if (disposed) {
      next.leave();
      return;
    }
    backend = next;
    while (pendingCalls.length > 0) {
      const fn = pendingCalls.shift();
      fn?.(next);
    }
  };

  if (useLocalhostRelay) {
    void import('./friendsMockChannel')
      .then(({ openMockFriendsTransport }) => {
        if (disposed) return;
        const relay = openMockFriendsTransport({
          roomCode,
          selfPeerId,
          hooks: {
            onState: (data, peerId) => {
              if (disposed) return;
              for (const cb of stateListeners) cb(data as PublicRoomSnapshot, peerId);
            },
            onPrivateCards: (data, peerId) => {
              if (disposed) return;
              for (const cb of cardsListeners) cb(data as PrivateHolePayload, peerId);
            },
            onJoin: (data, peerId) => {
              if (disposed) return;
              for (const cb of joinListeners) cb(data as ClientJoinPayload, peerId);
            },
            onAction: (data, peerId) => {
              if (disposed) return;
              for (const cb of actionListeners) cb(data as ClientActionPayload, peerId);
            },
            onChat: (data, peerId) => {
              if (disposed) return;
              for (const cb of chatListeners) cb(data as ChatMessageItem, peerId);
            },
            onControl: (data, peerId) => {
              if (disposed) return;
              for (const cb of controlListeners) cb(data as RoomControlMessage, peerId);
            },
            onPeerJoin: (peerId) => {
              if (disposed) return;
              for (const cb of peerJoinListeners) cb({ peerId });
            },
            onPeerLeave: (peerId) => {
              if (disposed) return;
              for (const cb of peerLeaveListeners) cb({ peerId });
            },
            onStatus: emitStatus,
          },
        });
        attachBackend(relay);
      })
      .catch((err) => {
        emitStatus('error', err instanceof Error ? err.message : undefined);
      });
  } else if (supabaseConfig) {
    void import('./friendsRealtimeChannel')
      .then(({ openSupabaseRealtimeTransport }) => {
        if (disposed) return;
        const rt = openSupabaseRealtimeTransport({
          roomCode,
          selfPeerId,
          config: supabaseConfig,
          hooks: {
            onState: (data, peerId) => {
              if (disposed) return;
              for (const cb of stateListeners) cb(data as PublicRoomSnapshot, peerId);
            },
            onPrivateCards: (data, peerId) => {
              if (disposed) return;
              for (const cb of cardsListeners) cb(data as PrivateHolePayload, peerId);
            },
            onJoin: (data, peerId) => {
              if (disposed) return;
              for (const cb of joinListeners) cb(data as ClientJoinPayload, peerId);
            },
            onAction: (data, peerId) => {
              if (disposed) return;
              for (const cb of actionListeners) cb(data as ClientActionPayload, peerId);
            },
            onChat: (data, peerId) => {
              if (disposed) return;
              for (const cb of chatListeners) cb(data as ChatMessageItem, peerId);
            },
            onControl: (data, peerId) => {
              if (disposed) return;
              for (const cb of controlListeners) cb(data as RoomControlMessage, peerId);
            },
            onPeerJoin: (peerId) => {
              if (disposed) return;
              for (const cb of peerJoinListeners) cb({ peerId });
            },
            onPeerLeave: (peerId) => {
              if (disposed) return;
              for (const cb of peerLeaveListeners) cb({ peerId });
            },
            onStatus: emitStatus,
          },
        });
        attachBackend(rt);
      })
      .catch((err) => {
        emitStatus('error', err instanceof Error ? err.message : undefined);
      });
  } else {
    void import('trystero')
      .then(({ joinRoom }) => {
        if (disposed) return;
        const room = joinRoom(
          {
            appId: FRIENDS_APP_ID,
            rtcConfig: {
              iceServers: FRIENDS_RTC_ICE_SERVERS,
            },
          },
          roomCode
        );

        const stateAction = room.makeAction<string>('state');
        const cardsAction = room.makeAction<string>('cards');
        const joinAction = room.makeAction<string>('join');
        const actAction = room.makeAction<string>('act');
        const chatAction = room.makeAction<string>('chat');
        const ctrlAction = room.makeAction<string>('ctrl');

        const safeSend = (
          action: { send: (data: string, opts?: { target?: string }) => unknown },
          data: unknown,
          targetPeer?: string
        ) => {
          try {
            const res = action.send(
              JSON.stringify(data),
              targetPeer ? { target: targetPeer } : undefined
            );
            if (res && typeof (res as Promise<unknown>).catch === 'function') {
              void (res as Promise<unknown>).catch(() => {
                // Ignore delivery rejections when a peer disconnects mid-send
              });
            }
          } catch {
            // Ignore synchronous Trystero send errors for offline/stale peer IDs
          }
        };

        const wireJson = <T>(
          action: { onMessage: (cb: (raw: string, ctx: { peerId: string }) => void) => void },
          listeners: Array<(data: T, peerId: string) => void>
        ) => {
          action.onMessage((raw, ctx) => {
            if (disposed) return;
            try {
              const parsed = JSON.parse(raw) as T;
              for (const cb of listeners) cb(parsed, ctx.peerId);
            } catch {
              // Ignore malformed payloads
            }
          });
        };

        wireJson(stateAction, stateListeners);
        wireJson(cardsAction, cardsListeners);
        wireJson(joinAction, joinListeners);
        wireJson(actAction, actionListeners);
        wireJson(chatAction, chatListeners);
        wireJson(ctrlAction, controlListeners);

        room.onPeerJoin(({ peerId }) => {
          if (disposed) return;
          for (const cb of peerJoinListeners) cb({ peerId });
        });
        room.onPeerLeave(({ peerId }) => {
          if (disposed) return;
          for (const cb of peerLeaveListeners) cb({ peerId });
        });

        emitStatus('connected');
        attachBackend({
          sendState: (data, targetPeer) => safeSend(stateAction, data, targetPeer),
          sendPrivateCards: (data, targetPeer) => safeSend(cardsAction, data, targetPeer),
          sendJoin: (data, targetPeer) => safeSend(joinAction, data, targetPeer),
          sendAction: (data, targetPeer) => safeSend(actAction, data, targetPeer),
          sendChat: (data) => safeSend(chatAction, data),
          sendControl: (data, targetPeer) => safeSend(ctrlAction, data, targetPeer),
          leave: () => {
            void Promise.resolve(room.leave()).catch(() => {});
          },
        });
      })
      .catch((err) => {
        emitStatus('error', err instanceof Error ? err.message : undefined);
      });
  }

  return {
    room: {
      onPeerJoin: (cb) => {
        peerJoinListeners.push(cb);
      },
      onPeerLeave: (cb) => {
        peerLeaveListeners.push(cb);
      },
    },
    selfPeerId,
    transport,
    sendState: (snapshot, targetPeer) => {
      dispatch((b) => b.sendState(snapshot, targetPeer));
    },
    onState: (cb) => {
      stateListeners.push(cb);
    },
    sendPrivateCards: (payload, targetPeer) => {
      dispatch((b) => b.sendPrivateCards(payload, targetPeer));
    },
    onPrivateCards: (cb) => {
      cardsListeners.push(cb);
    },
    sendJoin: (payload, targetPeer) => {
      dispatch((b) => b.sendJoin(payload, targetPeer));
    },
    onJoin: (cb) => {
      joinListeners.push(cb);
    },
    sendAction: (payload, targetPeer) => {
      dispatch((b) => b.sendAction(payload, targetPeer));
    },
    onAction: (cb) => {
      actionListeners.push(cb);
    },
    sendChat: (msg) => {
      dispatch((b) => b.sendChat(msg));
    },
    onChat: (cb) => {
      chatListeners.push(cb);
    },
    sendControl: (payload, targetPeer) => {
      dispatch((b) => b.sendControl(payload, targetPeer));
    },
    onControl: (cb) => {
      controlListeners.push(cb);
    },
    onStatus: (cb) => {
      statusListeners.push(cb);
      if (latestStatus !== 'connecting') {
        cb(latestStatus, latestStatusDetail);
      }
    },
    leave: () => {
      if (disposed) return;
      disposed = true;
      pendingCalls.length = 0;
      backend?.leave();
      backend = null;
    },
  };
}
