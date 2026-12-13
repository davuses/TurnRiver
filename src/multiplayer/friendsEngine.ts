import { joinRoom, type Room } from 'trystero';
import type { Card } from '../poker/types';
import {
  applyPlayerAction,
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  startNewHand,
  type ArenaConfig,
  type ArenaSize,
  type PokerTableState,
} from '../poker/tableEngine';
import { BOT_BY_ID, type BotId, type VenueId } from '../data/botsAndVenues';

export const FRIENDS_APP_ID = 'turnriver-poker-club-v2';

export interface FriendRoomSettings {
  roomCode: string;
  venueId: VenueId;
  maxSeats: ArenaSize;
  bigBlindChips: 20 | 50 | 100;
  fillWithBots: boolean;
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
  streetBetBb: number;
  folded: boolean;
  allIn: boolean;
  lastActionKind?: string;
  revealedCards: [Card, Card] | null;
}

export interface PublicRoomSnapshot {
  settings: FriendRoomSettings;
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

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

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

/**
 * Produces a strictly sanitized public room snapshot where private hole cards
 * NEVER leak over broadcast channels. Cards appear only at a contested showdown.
 */
export function buildPublicRoomSnapshot(
  settings: FriendRoomSettings,
  status: 'lobby' | 'playing',
  table: PokerTableState | null,
  seatMeta: RoomSeatMeta[]
): PublicRoomSnapshot {
  if (!table) {
    return {
      settings,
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
      seats: seatMeta.map((m) => ({
        seatIndex: m.seatIndex,
        name: m.name,
        kind: m.kind,
        botId: m.botId,
        connected: m.connected,
        position: '',
        stackBb: 100,
        streetBetBb: 0,
        folded: false,
        allIn: false,
        revealedCards: null,
      })),
    };
  }

  const contestedShowdown =
    table.phase === 'SHOWDOWN' && table.seats.filter((s) => !s.folded).length >= 2;

  return {
    settings,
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
    seats: table.seats.map((seat, idx) => {
      const meta = seatMeta[idx];
      return {
        seatIndex: seat.seatIndex,
        name: meta?.name ?? seat.name,
        kind: meta?.kind ?? (idx === 0 ? 'host' : 'bot'),
        botId: meta?.botId,
        connected: meta?.connected ?? true,
        position: seat.position,
        stackBb: seat.stackBb,
        streetBetBb: seat.streetBetBb,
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
): { table: PokerTableState; finalMeta: RoomSeatMeta[] } {
  const finalMeta: RoomSeatMeta[] = [...humanSeats];
  const targetSize: ArenaSize = settings.fillWithBots
    ? settings.maxSeats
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
    startingStackBb: 100,
    arenaFormat: 'cash',
    poolPreset: 'custom',
    botArchetypes,
    speed: 'fast',
    botDifficulty: 'casual',
  };

  const base = createTableFromConfig(cfg);
  const dealt = startNewHand(base);
  return { table: dealt, finalMeta: normalizedMeta };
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
