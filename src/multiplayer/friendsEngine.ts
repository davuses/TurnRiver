import { joinRoom, type Room } from 'trystero';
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
  startNewHand,
  type ArenaConfig,
  type ArenaSize,
  type PokerTableState,
  type TableActionKind,
  type TablePhase,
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
export const FRIENDS_SESSION_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export type FriendStartingStackBb = 50 | 100 | 200;
export type FriendAnteBb = 0 | 0.1 | 0.25;
export type FriendTurnTimerSec = 0 | 15 | 30 | 45;

export interface FriendRoomSettings {
  roomCode: string;
  venueId: VenueId;
  maxSeats: ArenaSize;
  bigBlindChips: 20 | 50 | 100;
  fillWithBots: boolean;
  botDifficulty?: AiDifficulty;
  startingStackBb?: FriendStartingStackBb;
  anteBb?: FriendAnteBb;
  straddleEnabled?: boolean;
  turnTimerSec?: FriendTurnTimerSec;
}

export interface NormalizedFriendRoomSettings {
  roomCode: string;
  venueId: VenueId;
  maxSeats: ArenaSize;
  bigBlindChips: 20 | 50 | 100;
  fillWithBots: boolean;
  botDifficulty: AiDifficulty;
  startingStackBb: FriendStartingStackBb;
  anteBb: FriendAnteBb;
  straddleEnabled: boolean;
  turnTimerSec: FriendTurnTimerSec;
}

export interface RoomSeatMeta {
  seatIndex: number;
  kind: 'host' | 'peer' | 'bot';
  peerId?: string;
  clientToken?: string;
  name: string;
  botId?: BotId;
  connected: boolean;
}

export interface PublicSeatSnapshot {
  seatIndex: number;
  name: string;
  kind: 'host' | 'peer' | 'bot';
  botId?: BotId;
  connected: boolean;
  position: string;
  stackBb: number;
  handStartStackBb?: number;
  streetBetBb: number;
  totalInvestedBb?: number;
  folded: boolean;
  allIn: boolean;
  lastActionKind?: string;
  revealedCards: [Card, Card] | null;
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
  status: 'lobby' | 'playing';
  handNumber: number;
  phase: PokerTableState['phase'];
  buttonSeatIndex: number;
  actingSeatIndex: number | null;
  potBb: number;
  currentBetBb: number;
  minRaiseBb: number;
  board: Card[];
  winnerSeatIndices: number[];
  winnerSummary?: string | null;
  isUncontestedShowdown?: boolean;
  turnTimerSec: FriendTurnTimerSec;
  turnRemainingMs: number | null;
  actionLogTail?: PublicActionLogTailEntry[];
  seats: PublicSeatSnapshot[];
}

export interface PrivateHolePayload {
  handNumber: number;
  seatIndex: number;
  cards: [Card, Card] | null;
}

export interface ClientJoinPayload {
  name: string;
  clientToken: string;
}

export interface ClientActionPayload {
  handNumber: number;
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
  seatMeta: RoomSeatMeta[];
  table: PokerTableState | null;
  handStartStacksBb: number[];
  archivedHandNumber: number;
  archiveEnabled: boolean;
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
  const straddleEnabled = maxSeats >= 4 ? Boolean(raw.straddleEnabled) : false;
  const turnTimerSec: FriendTurnTimerSec =
    typeof raw.turnTimerSec === 'number' && VALID_TIMERS.has(raw.turnTimerSec as FriendTurnTimerSec)
      ? (raw.turnTimerSec as FriendTurnTimerSec)
      : 0;

  return {
    roomCode,
    venueId,
    maxSeats,
    bigBlindChips,
    fillWithBots,
    botDifficulty,
    startingStackBb,
    anteBb,
    straddleEnabled,
    turnTimerSec,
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

/**
 * Host-side seat registration for incoming peer joins.
 * Strictly ignores the host's own seat (`kind === 'host'`) so a remote peer
 * can NEVER overwrite seat 0 even if client tokens ever matched.
 */
export function upsertPeerSeatOnHost(
  seatMeta: RoomSeatMeta[],
  peerId: string,
  payload: ClientJoinPayload,
  maxSeats: number,
  gameStarted: boolean,
  fallbackName: string
): RoomSeatMeta | null {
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
    }
    return existingPeer;
  }

  if (gameStarted || seatMeta.length >= maxSeats) {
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
  turnRemainingMs?: number | null;
  handStartStacksBb?: number[];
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

  if (!table) {
    return {
      settings: normalizedSettings,
      status,
      handNumber: 0,
      phase: 'IDLE',
      buttonSeatIndex: 0,
      actingSeatIndex: null,
      potBb: 0,
      currentBetBb: 0,
      minRaiseBb: 1,
      board: [],
      winnerSeatIndices: [],
      winnerSummary: null,
      isUncontestedShowdown: false,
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
        streetBetBb: 0,
        totalInvestedBb: 0,
        folded: false,
        allIn: false,
        revealedCards: null,
      })),
    };
  }

  const contestedShowdown =
    table.phase === 'SHOWDOWN' && table.seats.filter((s) => !s.folded).length >= 2;
  const isUncontestedShowdown =
    table.phase === 'SHOWDOWN' &&
    (table.winnerSpec?.type === 'uncontested' || !contestedShowdown);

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
    status,
    handNumber: table.handNumber,
    phase: table.phase,
    buttonSeatIndex: table.buttonSeatIndex,
    actingSeatIndex: table.actingSeatIndex,
    potBb: table.potBb,
    currentBetBb: table.currentBetBb,
    minRaiseBb: table.minRaiseBb,
    board: table.board,
    winnerSeatIndices: table.winnerSeatIndices,
    winnerSummary: table.winnerSummary ?? null,
    isUncontestedShowdown,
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
        position: seat.position,
        stackBb: seat.stackBb,
        handStartStackBb:
          typeof recordedStart === 'number' && Number.isFinite(recordedStart)
            ? round2(recordedStart)
            : fallbackStart,
        streetBetBb: seat.streetBetBb,
        totalInvestedBb: seat.totalInvestedBb,
        folded: seat.folded,
        allIn: seat.allIn,
        lastActionKind: seat.lastActionSpec?.kind,
        // STRICT PRIVACY: never expose hole cards unless legitimately shown at showdown
        revealedCards: contestedShowdown && !seat.folded ? seat.cards : null,
      };
    }),
  };
}

const FILL_BOT_POOL: BotId[] = ['sam', 'tex', 'mei', 'rico', 'nora', 'chloe'];

export function createHostTableForSeats(
  settings: FriendRoomSettings,
  humanSeats: RoomSeatMeta[]
): { table: PokerTableState; finalMeta: RoomSeatMeta[]; handStartStacksBb: number[] } {
  const normalized = normalizeFriendRoomSettings(settings);
  const finalMeta: RoomSeatMeta[] = [...humanSeats];
  const targetSize: ArenaSize = normalized.fillWithBots
    ? normalized.maxSeats
    : (Math.max(2, Math.min(6, humanSeats.length)) as ArenaSize);

  // Snap to supported engine sizes (2, 3, 4, 6)
  const engineSize: ArenaSize =
    targetSize <= 2 ? 2 : targetSize === 3 ? 3 : targetSize === 4 ? 4 : 6;

  let botCursor = 0;
  while (finalMeta.length < engineSize) {
    const botId = FILL_BOT_POOL[botCursor % FILL_BOT_POOL.length];
    botCursor++;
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

/**
 * Deals the next hand on the Host while capturing exact pre-blind seat stacks
 * (including any automatic cash-table stack top-ups when a seat busted).
 */
export function dealNextHostHand(
  table: PokerTableState,
  seatMeta: RoomSeatMeta[]
): { table: PokerTableState; handStartStacksBb: number[] } {
  const preDealStartStacks = table.seats.map((s) =>
    s.stackBb <= 0 ? table.config.startingStackBb : round2(s.stackBb)
  );
  const syncedTable: PokerTableState = {
    ...table,
    seats: table.seats.map((seat, idx) => ({
      ...seat,
      name: seatMeta[idx]?.name ?? seat.name,
    })),
  };
  const next = startNewHand(syncedTable);
  return { table: next, handStartStacksBb: preDealStartStacks };
}

export function validateAndApplyPeerAction(
  table: PokerTableState,
  seatMeta: RoomSeatMeta[],
  fromPeerId: string,
  payload: ClientActionPayload
): PokerTableState | null {
  if (table.phase === 'SHOWDOWN' || table.phase === 'IDLE') return null;
  if (payload.handNumber !== table.handNumber) return null;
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
  const archiveEnabled = Boolean(obj.archiveEnabled);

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
      });
    }
    if (seatMeta[0]?.kind !== 'host') return null;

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

    return {
      version: 1,
      role: 'host',
      roomCode,
      nickname,
      settings,
      seatMeta,
      table,
      handStartStacksBb,
      archivedHandNumber:
        typeof h.archivedHandNumber === 'number' && Number.isFinite(h.archivedHandNumber)
          ? Math.max(0, Math.round(h.archivedHandNumber))
          : 0,
      archiveEnabled,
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

export interface FriendsP2PChannel {
  room: Room;
  selfPeerId: string;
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
  leave: () => void;
}

export function connectFriendsRoom(roomCode: string): FriendsP2PChannel {
  const room = joinRoom(
    {
      appId: FRIENDS_APP_ID,
      rtcConfig: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    },
    roomCode
  );

  const stateAction = room.makeAction<string>('state');
  const cardsAction = room.makeAction<string>('cards');
  const joinAction = room.makeAction<string>('join');
  const actAction = room.makeAction<string>('act');
  const chatAction = room.makeAction<string>('chat');

  return {
    room,
    selfPeerId: getOrCreateClientToken(),
    sendState: (snapshot, targetPeer) => {
      void stateAction.send(JSON.stringify(snapshot), targetPeer ? { target: targetPeer } : undefined);
    },
    onState: (cb) => {
      stateAction.onMessage((raw, ctx) => {
        try {
          cb(JSON.parse(raw) as PublicRoomSnapshot, ctx.peerId);
        } catch {
          // Ignore malformed payloads
        }
      });
    },
    sendPrivateCards: (payload, targetPeer) => {
      void cardsAction.send(JSON.stringify(payload), { target: targetPeer });
    },
    onPrivateCards: (cb) => {
      cardsAction.onMessage((raw, ctx) => {
        try {
          cb(JSON.parse(raw) as PrivateHolePayload, ctx.peerId);
        } catch {
          // Ignore malformed payloads
        }
      });
    },
    sendJoin: (payload, targetPeer) => {
      void joinAction.send(JSON.stringify(payload), targetPeer ? { target: targetPeer } : undefined);
    },
    onJoin: (cb) => {
      joinAction.onMessage((raw, ctx) => {
        try {
          cb(JSON.parse(raw) as ClientJoinPayload, ctx.peerId);
        } catch {
          // Ignore malformed payloads
        }
      });
    },
    sendAction: (payload, targetPeer) => {
      void actAction.send(JSON.stringify(payload), targetPeer ? { target: targetPeer } : undefined);
    },
    onAction: (cb) => {
      actAction.onMessage((raw, ctx) => {
        try {
          cb(JSON.parse(raw) as ClientActionPayload, ctx.peerId);
        } catch {
          // Ignore malformed payloads
        }
      });
    },
    sendChat: (msg) => {
      void chatAction.send(JSON.stringify(msg));
    },
    onChat: (cb) => {
      chatAction.onMessage((raw, ctx) => {
        try {
          cb(JSON.parse(raw) as ChatMessageItem, ctx.peerId);
        } catch {
          // Ignore malformed payloads
        }
      });
    },
    leave: () => {
      void room.leave();
    },
  };
}
