import { normalizeAiDifficulty, type AiDifficulty } from '../ai/types';
import {
  PLAY_PRESET_BY_ID,
  VENUE_BY_ID,
  type MatchKind,
  type PlayPresetId,
  type VenueId,
} from '../data/botsAndVenues';
import { evaluateHand, HandCategory } from '../poker/evaluator';
import type {
  ArenaFormat,
  ArenaSize,
  AuditBaseReason,
  PokerTableState,
  TableActionKind,
} from '../poker/tableEngine';
import type { Card, DecisionGrade, Position, Rank, Street, Suit } from '../poker/types';

export const HAND_ARCHIVE_DB_NAME = 'TurnRiverHandArchiveDB';
export const HAND_ARCHIVE_DB_VERSION = 1;
export const HAND_ARCHIVE_STORE_NAME = 'hands';
export const MAX_ARCHIVED_HANDS = 5000;
export const HAND_ARCHIVE_CHANGED_EVENT = 'turnriver:hand-archive-changed';

export type HandArchiveChangeSource = 'local' | 'cloud' | 'clear';

function emitHandArchiveChanged(source: HandArchiveChangeSource): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try {
    window.dispatchEvent(new CustomEvent(HAND_ARCHIVE_CHANGED_EVENT, { detail: { source } }));
  } catch {
    // Ignore non-browser environments
  }
}

export interface ArchivedHandAudit {
  street: Street;
  position: Position;
  chosenAction: string;
  recommendedAction: string;
  grade: DecisionGrade;
  accuracyScore: number;
  reason?: AuditBaseReason;
  ungraded?: boolean;
}

export interface ArchivedActionEntry {
  street: Street;
  seatName: string;
  isHero?: boolean;
  position: Position;
  text: string;
}

export interface ArchivedHandRecord {
  id: string;
  schemaVersion: 1;
  playedAt: number;
  dateKey: string;
  source: 'solo' | 'friends';
  presetId: PlayPresetId;
  venueId: VenueId;
  arenaFormat: ArenaFormat;
  tableSize: ArenaSize;
  botDifficulty: AiDifficulty;
  handNumber: number;
  bigBlindChips: number;
  opponentsCount: number;
  heroPosition: Position;
  heroCards: [Card, Card] | null;
  board: Card[];
  finalStreet: Street;
  potBb: number;
  deltaBb: number;
  deltaChips: number;
  heroWon: boolean;
  uncontested: boolean;
  sawFlop: boolean;
  wentToShowdown: boolean;
  wonAtShowdown: boolean;
  didEnterPot: boolean;
  didRaisePreflop: boolean;
  didThreeBet: boolean;
  hadThreeBetOpp: boolean;
  hadCbetOpp: boolean;
  didCbet: boolean;
  hadFoldToCbetOpp: boolean;
  didFoldToCbet: boolean;
  postflopAggressiveActions: number;
  postflopCalls: number;
  postflopChecks: number;
  heroHandCategory?: HandCategory;
  winnerSummary: string | null;
  audits: ArchivedHandAudit[];
  actionLog: ArchivedActionEntry[];
  matchId?: string;
  matchKind?: MatchKind;
}

export interface BuildArchivedHandParams {
  table: PokerTableState;
  presetId: PlayPresetId;
  venueId: VenueId;
  bigBlindChips: number;
  handStartHeroBb: number;
  source?: 'solo' | 'friends';
  playedAt?: number;
  id?: string;
  /** Optional override when Fast-Fold skips the showdown transition. */
  fastFolded?: boolean;
  matchId?: string;
  matchKind?: MatchKind;
}

export interface HandArchiveStore {
  saveHand(record: ArchivedHandRecord): Promise<void>;
  getAllHands(): Promise<ArchivedHandRecord[]>;
  getHandCount(): Promise<number>;
  importHands(
    records: ArchivedHandRecord[],
    options?: { replace?: boolean; source?: HandArchiveChangeSource }
  ): Promise<{ imported: number; total: number }>;
  clearAll(): Promise<void>;
}

const VALID_RANKS = new Set<Rank>(['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2']);
const VALID_SUITS = new Set<Suit>(['s', 'h', 'd', 'c']);
const VALID_POSITIONS = new Set<Position>(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
const VALID_STREETS = new Set<Street>(['preflop', 'flop', 'turn', 'river']);
const VALID_GRADES = new Set<DecisionGrade>([
  'Optimal',
  'Acceptable',
  'Inaccuracy',
  'Mistake',
  'Blunder',
]);
const VALID_FORMATS = new Set<ArenaFormat>(['cash', 'sng_turbo_3', 'sng_6max', 'hu_freezeout']);
const VALID_MATCH_KINDS = new Set<MatchKind>(['hu_freezeout', 'rated_cash_50', 'rated_cash_100']);
const VALID_TABLE_SIZES = new Set<ArenaSize>([2, 3, 4, 6]);
const VALID_REASONS = new Set<AuditBaseReason>([
  'strong_value',
  'semi_bluff_cbet',
  'weak_showdown',
  'pot_control',
  'value_protect_raise',
  'pot_odds_call',
  'pot_odds_fold',
]);

const AGGRESSIVE_ACTION_KINDS = new Set<TableActionKind>([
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

function toUtcDateKey(epochMs: number): string {
  const d = new Date(epochMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function inferFinalStreet(boardLen: number): Street {
  if (boardLen >= 5) return 'river';
  if (boardLen === 4) return 'turn';
  if (boardLen >= 3) return 'flop';
  return 'preflop';
}

function isValidCard(raw: unknown): raw is Card {
  if (!raw || typeof raw !== 'object') return false;
  const c = raw as Partial<Card>;
  return (
    typeof c.rank === 'string' &&
    VALID_RANKS.has(c.rank as Rank) &&
    typeof c.suit === 'string' &&
    VALID_SUITS.has(c.suit as Suit)
  );
}

/**
 * Extracts a compact, schema-versioned hand archive record from a completed table state.
 */
export function buildArchivedHandRecord(params: BuildArchivedHandParams): ArchivedHandRecord | null {
  const { table, presetId, venueId, bigBlindChips, handStartHeroBb } = params;
  const hero = table.seats.find((s) => s.isHero) ?? table.seats[0];
  if (!hero) return null;

  const playedAt =
    typeof params.playedAt === 'number' && Number.isFinite(params.playedAt)
      ? Math.round(params.playedAt)
      : Date.now();
  const id =
    params.id ??
    `h-${playedAt.toString(36)}-${table.handNumber}-${Math.random().toString(36).slice(2, 7)}`;

  const deltaBb = params.fastFolded
    ? round2(-Math.max(0, hero.totalInvestedBb))
    : round2((hero.stackBb ?? 0) - handStartHeroBb);
  const safeBbChips = Math.max(1, Math.round(bigBlindChips));
  const deltaChips = Math.round(deltaBb * safeBbChips);

  const heroWon = params.fastFolded ? false : table.winnerSeatIndices.includes(hero.seatIndex);
  const uncontested = params.fastFolded ? true : table.winnerSpec?.type === 'uncontested';
  const wentToShowdown =
    !params.fastFolded && !hero.folded && !uncontested && table.winnerSpec?.type === 'showdown';
  const wonAtShowdown = wentToShowdown && heroWon;
  const sawFlop = Boolean(hero.didSawFlopThisHand) || (table.board.length >= 3 && !hero.folded);

  let postflopAggressiveActions = 0;
  let postflopCalls = 0;
  let postflopChecks = 0;
  let didCbet = false;
  let didFoldToCbet = false;
  let sawFirstHeroFlopAct = false;

  for (const item of table.actionLog) {
    if (!item.isHero || item.street === 'preflop') continue;
    const kind = item.actionSpec?.kind;
    if (kind === 'check') {
      postflopChecks += 1;
    } else if (kind === 'call' || kind === 'call_allin') {
      postflopCalls += 1;
    } else if (kind && AGGRESSIVE_ACTION_KINDS.has(kind)) {
      postflopAggressiveActions += 1;
    }

    if (item.street === 'flop' && !sawFirstHeroFlopAct && kind) {
      sawFirstHeroFlopAct = true;
      if (hero.hadCbetOppThisHand && AGGRESSIVE_ACTION_KINDS.has(kind)) {
        didCbet = true;
      }
      if (hero.hadFoldToCbetOppThisHand && kind === 'fold') {
        didFoldToCbet = true;
      }
    }
  }

  // Fallback if hero folded to a flop c-bet on a subsequent flop action
  if (hero.hadFoldToCbetOppThisHand && !didFoldToCbet && hero.folded && table.board.length === 3) {
    didFoldToCbet = true;
  }

  let heroHandCategory: HandCategory | undefined;
  if (hero.cards && table.board.length >= 3) {
    try {
      heroHandCategory = evaluateHand([...hero.cards, ...table.board]).category;
    } catch {
      heroHandCategory = undefined;
    }
  }

  const audits: ArchivedHandAudit[] = (table.heroAudits ?? []).map((a) => ({
    street: a.street,
    position: a.position,
    chosenAction: a.chosenAction,
    recommendedAction: a.recommendedAction,
    grade: a.grade,
    accuracyScore: Math.max(0, Math.min(100, Math.round(a.accuracyScore))),
    reason: a.noteSpec?.reason,
    ungraded: a.ungraded ? true : undefined,
  }));

  const actionLog: ArchivedActionEntry[] = (table.actionLog ?? []).slice(-60).map((entry) => ({
    street: entry.street,
    seatName: entry.seatName,
    isHero: entry.isHero ? true : undefined,
    position: entry.position,
    text: entry.text,
  }));

  const tableSize: ArenaSize = VALID_TABLE_SIZES.has(table.seats.length as ArenaSize)
    ? (table.seats.length as ArenaSize)
    : table.config.tableSize;

  return {
    id,
    schemaVersion: 1,
    playedAt,
    dateKey: toUtcDateKey(playedAt),
    source: params.source ?? 'solo',
    presetId,
    venueId,
    arenaFormat: table.config.arenaFormat ?? 'cash',
    tableSize,
    botDifficulty: normalizeAiDifficulty(table.config.botDifficulty),
    handNumber: Math.max(1, Math.round(table.handNumber)),
    bigBlindChips: safeBbChips,
    opponentsCount: Math.max(1, table.seats.length - 1),
    heroPosition: hero.position,
    heroCards: hero.cards ? [{ ...hero.cards[0] }, { ...hero.cards[1] }] : null,
    board: table.board.slice(0, 5).map((c) => ({ ...c })),
    finalStreet: inferFinalStreet(table.board.length),
    potBb: round2(Math.max(0, table.potBb)),
    deltaBb,
    deltaChips,
    heroWon,
    uncontested,
    sawFlop,
    wentToShowdown,
    wonAtShowdown,
    didEnterPot: Boolean(hero.didVpipThisHand),
    didRaisePreflop: Boolean(hero.didPfrThisHand),
    didThreeBet: Boolean(hero.didThreeBetThisHand),
    hadThreeBetOpp: Boolean(hero.hadThreeBetOppThisHand),
    hadCbetOpp: Boolean(hero.hadCbetOppThisHand),
    didCbet,
    hadFoldToCbetOpp: Boolean(hero.hadFoldToCbetOppThisHand),
    didFoldToCbet,
    postflopAggressiveActions,
    postflopCalls,
    postflopChecks,
    heroHandCategory,
    winnerSummary: params.fastFolded ? 'You folded' : (table.winnerSummary ?? null),
    audits,
    actionLog,
    ...(params.matchId ? { matchId: params.matchId } : {}),
    ...(params.matchKind ? { matchKind: params.matchKind } : {}),
  };
}

/**
 * Validates and sanitizes an untrusted hand archive record (e.g. from backup import).
 */
export function sanitizeArchivedHandRecord(raw: unknown): ArchivedHandRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ArchivedHandRecord>;

  if (r.schemaVersion !== 1) return null;
  if (typeof r.id !== 'string' || r.id.trim().length === 0 || r.id.length > 96) return null;
  if (typeof r.playedAt !== 'number' || !Number.isFinite(r.playedAt) || r.playedAt <= 0) return null;
  if (typeof r.presetId !== 'string' || !(r.presetId in PLAY_PRESET_BY_ID)) return null;
  if (typeof r.venueId !== 'string' || !(r.venueId in VENUE_BY_ID)) return null;
  if (typeof r.heroPosition !== 'string' || !VALID_POSITIONS.has(r.heroPosition as Position)) return null;
  if (typeof r.deltaBb !== 'number' || !Number.isFinite(r.deltaBb)) return null;
  if (typeof r.potBb !== 'number' || !Number.isFinite(r.potBb) || r.potBb < 0) return null;

  const arenaFormat: ArenaFormat =
    typeof r.arenaFormat === 'string' && VALID_FORMATS.has(r.arenaFormat as ArenaFormat)
      ? (r.arenaFormat as ArenaFormat)
      : 'cash';
  const tableSize: ArenaSize =
    typeof r.tableSize === 'number' && VALID_TABLE_SIZES.has(r.tableSize as ArenaSize)
      ? (r.tableSize as ArenaSize)
      : PLAY_PRESET_BY_ID[r.presetId as PlayPresetId].tableSize;

  let heroCards: [Card, Card] | null = null;
  if (Array.isArray(r.heroCards) && r.heroCards.length === 2) {
    if (!isValidCard(r.heroCards[0]) || !isValidCard(r.heroCards[1])) return null;
    heroCards = [
      { rank: r.heroCards[0].rank, suit: r.heroCards[0].suit },
      { rank: r.heroCards[1].rank, suit: r.heroCards[1].suit },
    ];
  }

  const board: Card[] = [];
  if (Array.isArray(r.board)) {
    for (const c of r.board.slice(0, 5)) {
      if (!isValidCard(c)) return null;
      board.push({ rank: c.rank, suit: c.suit });
    }
  }

  const finalStreet: Street =
    typeof r.finalStreet === 'string' && VALID_STREETS.has(r.finalStreet as Street)
      ? (r.finalStreet as Street)
      : inferFinalStreet(board.length);

  const audits: ArchivedHandAudit[] = [];
  if (Array.isArray(r.audits)) {
    for (const item of r.audits.slice(0, 12)) {
      if (!item || typeof item !== 'object') continue;
      if (
        typeof item.street === 'string' &&
        VALID_STREETS.has(item.street as Street) &&
        typeof item.position === 'string' &&
        VALID_POSITIONS.has(item.position as Position) &&
        typeof item.grade === 'string' &&
        VALID_GRADES.has(item.grade as DecisionGrade) &&
        typeof item.accuracyScore === 'number' &&
        Number.isFinite(item.accuracyScore)
      ) {
        audits.push({
          street: item.street as Street,
          position: item.position as Position,
          chosenAction: String(item.chosenAction ?? '').slice(0, 48),
          recommendedAction: String(item.recommendedAction ?? '').slice(0, 48),
          grade: item.grade as DecisionGrade,
          accuracyScore: Math.max(0, Math.min(100, Math.round(item.accuracyScore))),
          reason:
            typeof item.reason === 'string' && VALID_REASONS.has(item.reason as AuditBaseReason)
              ? (item.reason as AuditBaseReason)
              : undefined,
          ungraded: item.ungraded ? true : undefined,
        });
      }
    }
  }

  const actionLog: ArchivedActionEntry[] = [];
  if (Array.isArray(r.actionLog)) {
    for (const entry of r.actionLog.slice(0, 60)) {
      if (!entry || typeof entry !== 'object') continue;
      if (
        typeof entry.street === 'string' &&
        VALID_STREETS.has(entry.street as Street) &&
        typeof entry.position === 'string' &&
        VALID_POSITIONS.has(entry.position as Position) &&
        typeof entry.seatName === 'string' &&
        typeof entry.text === 'string'
      ) {
        actionLog.push({
          street: entry.street as Street,
          seatName: entry.seatName.slice(0, 32),
          isHero: entry.isHero ? true : undefined,
          position: entry.position as Position,
          text: entry.text.slice(0, 64),
        });
      }
    }
  }

  const bigBlindChips =
    typeof r.bigBlindChips === 'number' && Number.isFinite(r.bigBlindChips) && r.bigBlindChips > 0
      ? Math.round(r.bigBlindChips)
      : VENUE_BY_ID[r.venueId as VenueId].bigBlindChips;

  const deltaBb = round2(r.deltaBb);
  const deltaChips =
    typeof r.deltaChips === 'number' && Number.isFinite(r.deltaChips)
      ? Math.round(r.deltaChips)
      : Math.round(deltaBb * bigBlindChips);

  const heroHandCategory =
    typeof r.heroHandCategory === 'number' &&
    Number.isInteger(r.heroHandCategory) &&
    r.heroHandCategory >= HandCategory.HighCard &&
    r.heroHandCategory <= HandCategory.StraightFlush
      ? (r.heroHandCategory as HandCategory)
      : undefined;

  const matchId =
    typeof r.matchId === 'string' && r.matchId.trim().length > 0 && r.matchId.length <= 96
      ? r.matchId.trim()
      : undefined;
  const matchKind =
    typeof r.matchKind === 'string' && VALID_MATCH_KINDS.has(r.matchKind as MatchKind)
      ? (r.matchKind as MatchKind)
      : undefined;

  return {
    id: r.id.trim(),
    schemaVersion: 1,
    playedAt: Math.round(r.playedAt),
    dateKey:
      typeof r.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.dateKey)
        ? r.dateKey
        : toUtcDateKey(r.playedAt),
    source: r.source === 'friends' ? 'friends' : 'solo',
    presetId: r.presetId as PlayPresetId,
    venueId: r.venueId as VenueId,
    arenaFormat,
    tableSize,
    botDifficulty: normalizeAiDifficulty(r.botDifficulty),
    handNumber:
      typeof r.handNumber === 'number' && Number.isFinite(r.handNumber) && r.handNumber >= 1
        ? Math.round(r.handNumber)
        : 1,
    bigBlindChips,
    opponentsCount:
      typeof r.opponentsCount === 'number' && Number.isFinite(r.opponentsCount)
        ? Math.max(1, Math.min(8, Math.round(r.opponentsCount)))
        : Math.max(1, tableSize - 1),
    heroPosition: r.heroPosition as Position,
    heroCards,
    board,
    finalStreet,
    potBb: round2(r.potBb),
    deltaBb,
    deltaChips,
    heroWon: Boolean(r.heroWon),
    uncontested: Boolean(r.uncontested),
    sawFlop: Boolean(r.sawFlop),
    wentToShowdown: Boolean(r.wentToShowdown),
    wonAtShowdown: Boolean(r.wonAtShowdown),
    didEnterPot: Boolean(r.didEnterPot),
    didRaisePreflop: Boolean(r.didRaisePreflop),
    didThreeBet: Boolean(r.didThreeBet),
    hadThreeBetOpp: Boolean(r.hadThreeBetOpp),
    hadCbetOpp: Boolean(r.hadCbetOpp),
    didCbet: Boolean(r.didCbet),
    hadFoldToCbetOpp: Boolean(r.hadFoldToCbetOpp),
    didFoldToCbet: Boolean(r.didFoldToCbet),
    postflopAggressiveActions: Math.max(0, Math.round(Number(r.postflopAggressiveActions) || 0)),
    postflopCalls: Math.max(0, Math.round(Number(r.postflopCalls) || 0)),
    postflopChecks: Math.max(0, Math.round(Number(r.postflopChecks) || 0)),
    heroHandCategory,
    winnerSummary: typeof r.winnerSummary === 'string' ? r.winnerSummary.slice(0, 120) : null,
    audits,
    actionLog,
    ...(matchId ? { matchId } : {}),
    ...(matchKind ? { matchKind } : {}),
  };
}

/**
 * Deterministic in-memory hand archive store (used in Node unit tests and as an automatic
 * fallback if IndexedDB is unavailable in restricted private browsing).
 */
export function createMemoryHandArchiveStore(
  maxHands: number = MAX_ARCHIVED_HANDS
): HandArchiveStore {
  const byId = new Map<string, ArchivedHandRecord>();

  const prune = () => {
    if (byId.size <= maxHands) return;
    const sorted = [...byId.values()].sort((a, b) => a.playedAt - b.playedAt);
    const toRemove = sorted.length - maxHands;
    for (let i = 0; i < toRemove; i++) {
      byId.delete(sorted[i].id);
    }
  };

  return {
    async saveHand(record) {
      const clean = sanitizeArchivedHandRecord(record);
      if (!clean) return;
      byId.set(clean.id, clean);
      prune();
    },
    async getAllHands() {
      return [...byId.values()].sort((a, b) => a.playedAt - b.playedAt);
    },
    async getHandCount() {
      return byId.size;
    },
    async importHands(records, options) {
      if (options?.replace) {
        byId.clear();
      }
      let imported = 0;
      for (const rec of records) {
        const clean = sanitizeArchivedHandRecord(rec);
        if (!clean) continue;
        byId.set(clean.id, clean);
        imported += 1;
      }
      prune();
      return { imported, total: byId.size };
    },
    async clearAll() {
      byId.clear();
    },
  };
}

function openHandArchiveDb(dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(dbName, HAND_ARCHIVE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(HAND_ARCHIVE_STORE_NAME)) {
        const store = db.createObjectStore(HAND_ARCHIVE_STORE_NAME, { keyPath: 'id' });
        store.createIndex('playedAt', 'playedAt', { unique: false });
        store.createIndex('botDifficulty', 'botDifficulty', { unique: false });
        store.createIndex('presetId', 'presetId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function txPromise(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function reqPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

/**
 * Local-first IndexedDB hand archive store with automatic pruning and fallback safety.
 */
export function createIndexedDbHandArchiveStore(options?: {
  dbName?: string;
  maxHands?: number;
}): HandArchiveStore {
  const dbName = options?.dbName ?? HAND_ARCHIVE_DB_NAME;
  const maxHands = options?.maxHands ?? MAX_ARCHIVED_HANDS;
  const fallback = createMemoryHandArchiveStore(maxHands);
  let dbPromise: Promise<IDBDatabase> | null = null;
  let useFallback = typeof indexedDB === 'undefined';

  const getDb = async (): Promise<IDBDatabase | null> => {
    if (useFallback) return null;
    if (!dbPromise) {
      dbPromise = openHandArchiveDb(dbName);
    }
    try {
      return await dbPromise;
    } catch {
      useFallback = true;
      dbPromise = null;
      return null;
    }
  };

  const pruneDb = async (db: IDBDatabase): Promise<void> => {
    const tx = db.transaction(HAND_ARCHIVE_STORE_NAME, 'readwrite');
    const store = tx.objectStore(HAND_ARCHIVE_STORE_NAME);
    const total = await reqPromise(store.count());
    if (total <= maxHands) {
      await txPromise(tx);
      return;
    }
    let excess = total - maxHands;
    const idx = store.index('playedAt');
    await new Promise<void>((resolve, reject) => {
      const cursorReq = idx.openCursor(null, 'next');
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor || excess <= 0) {
          resolve();
          return;
        }
        cursor.delete();
        excess -= 1;
        cursor.continue();
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
    await txPromise(tx);
  };

  return {
    async saveHand(record) {
      const clean = sanitizeArchivedHandRecord(record);
      if (!clean) return;
      const db = await getDb();
      if (!db) {
        await fallback.saveHand(clean);
        emitHandArchiveChanged('local');
        return;
      }
      try {
        const tx = db.transaction(HAND_ARCHIVE_STORE_NAME, 'readwrite');
        tx.objectStore(HAND_ARCHIVE_STORE_NAME).put(clean);
        await txPromise(tx);
        await pruneDb(db);
      } catch {
        await fallback.saveHand(clean);
      }
      emitHandArchiveChanged('local');
    },

    async getAllHands() {
      const db = await getDb();
      if (!db) return fallback.getAllHands();
      try {
        const tx = db.transaction(HAND_ARCHIVE_STORE_NAME, 'readonly');
        const store = tx.objectStore(HAND_ARCHIVE_STORE_NAME);
        const rows = await reqPromise(store.index('playedAt').getAll());
        const clean: ArchivedHandRecord[] = [];
        for (const row of rows) {
          const sanitized = sanitizeArchivedHandRecord(row);
          if (sanitized) clean.push(sanitized);
        }
        return clean.sort((a, b) => a.playedAt - b.playedAt);
      } catch {
        return fallback.getAllHands();
      }
    },

    async getHandCount() {
      const db = await getDb();
      if (!db) return fallback.getHandCount();
      try {
        const tx = db.transaction(HAND_ARCHIVE_STORE_NAME, 'readonly');
        return await reqPromise(tx.objectStore(HAND_ARCHIVE_STORE_NAME).count());
      } catch {
        return fallback.getHandCount();
      }
    },

    async importHands(records, importOpts) {
      const sanitized: ArchivedHandRecord[] = [];
      for (const rec of records) {
        const clean = sanitizeArchivedHandRecord(rec);
        if (clean) sanitized.push(clean);
      }
      const changeSource: HandArchiveChangeSource = importOpts?.source ?? 'local';
      const db = await getDb();
      if (!db) {
        const res = await fallback.importHands(sanitized, importOpts);
        emitHandArchiveChanged(changeSource);
        return res;
      }
      try {
        const tx = db.transaction(HAND_ARCHIVE_STORE_NAME, 'readwrite');
        const store = tx.objectStore(HAND_ARCHIVE_STORE_NAME);
        if (importOpts?.replace) {
          store.clear();
        }
        for (const rec of sanitized) {
          store.put(rec);
        }
        await txPromise(tx);
        await pruneDb(db);
        const total = await this.getHandCount();
        emitHandArchiveChanged(changeSource);
        return { imported: sanitized.length, total };
      } catch {
        const res = await fallback.importHands(sanitized, importOpts);
        emitHandArchiveChanged(changeSource);
        return res;
      }
    },

    async clearAll() {
      const db = await getDb();
      if (!db) {
        await fallback.clearAll();
        emitHandArchiveChanged('clear');
        return;
      }
      try {
        const tx = db.transaction(HAND_ARCHIVE_STORE_NAME, 'readwrite');
        tx.objectStore(HAND_ARCHIVE_STORE_NAME).clear();
        await txPromise(tx);
      } catch {
        await fallback.clearAll();
      }
      emitHandArchiveChanged('clear');
    },
  };
}

export const sharedHandArchiveStore: HandArchiveStore = createIndexedDbHandArchiveStore();
