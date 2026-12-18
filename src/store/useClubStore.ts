import { useCallback, useEffect, useState } from 'react';
import { normalizeAiDifficulty, type AiDifficulty } from '../ai/types';
import type {
  ArenaSize,
  BotDifficulty,
  BotSpeed,
  HeroPositionLock,
  PokerTableState,
  TablePhase,
} from '../poker/tableEngine';
import {
  BOT_BY_ID,
  BOT_ROSTER,
  PLAY_PRESET_BY_ID,
  VENUE_BY_ID,
  type BotId,
  type PlayPresetId,
  type VenueId,
} from '../data/botsAndVenues';
import {
  MAX_MATCH_HISTORY,
  sanitizeActiveMatchProgress,
  sanitizeMatchHistory,
  type ActiveMatchProgress,
  type CompletedMatchRecord,
} from '../storage/matchRecords';

export const CLUB_STORAGE_KEY = 'turnriver_club_v1';
export const ACTIVE_TABLE_STORAGE_KEY = 'turnriver_active_table_v1';
export const STARTING_BANKROLL = 10000;
export const SAFETY_TOPUP_THRESHOLD = 400;
export const SAFETY_TOPUP_TARGET = 2500;

export interface PlayArenaSettings {
  tableSize: ArenaSize;
  startingStackBb: 50 | 100 | 200;
  botDifficulty: BotDifficulty;
  speed: BotSpeed;
  anteBb: 0 | 0.1 | 0.25;
  straddleEnabled: boolean;
  runItTwiceEnabled: boolean;
  fastFold: boolean;
  heroPositionLock: HeroPositionLock;
  botIds: BotId[];
}

export interface SavedArenaSettings {
  presetId: PlayPresetId;
  settings: PlayArenaSettings;
}

export interface SavedTableResume {
  presetId: PlayPresetId;
  venueId: VenueId;
  handNumber: number;
  stackChips: number;
  updatedAt: number;
}

export interface SavedActiveTableSnapshot {
  version: 1;
  presetId: PlayPresetId;
  venueId: VenueId;
  arenaSettings: PlayArenaSettings;
  botIds: BotId[];
  table: PokerTableState;
  handStartHeroBb: number;
  settledHandNumber: number;
  guidedMode: boolean;
  guidedHandIdx: number;
  activeMatch?: ActiveMatchProgress | null;
  updatedAt: number;
}

export interface ClubProfileState {
  nickname: string;
  bankrollChips: number;
  fourColorDeck: boolean;
  soundEnabled: boolean;
  tableViewMode: '2d' | '3d';
  activeVenueId: VenueId;
  guidedHandsDone: number; // 0..5
  guidedCompleted: boolean;
  handsPlayed: number;
  handsWon: number;
  cupsWon: number;
  xp: number;
  solvedPuzzleIds: string[];
  dailyDateKey: string;
  dailySolvedSlots: string[];
  savedTable: SavedTableResume | null;
  savedArenaSettings: SavedArenaSettings | null;
  matchHistory: CompletedMatchRecord[];
  updatedAt?: number;
}

const VALID_TABLE_SIZES: readonly ArenaSize[] = [2, 3, 4, 6];
const VALID_STACKS: readonly (50 | 100 | 200)[] = [50, 100, 200];
const VALID_RAW_DIFFICULTIES: readonly BotDifficulty[] = [
  'relaxed',
  'balanced',
  'sharp',
  'expert',
  'casual',
  'standard',
  'pro',
];
const VALID_SPEEDS: readonly BotSpeed[] = ['normal', 'fast', 'instant'];
const VALID_ANTES: readonly (0 | 0.1 | 0.25)[] = [0, 0.1, 0.25];
const VALID_LOCKS: readonly HeroPositionLock[] = ['ROTATE', 'BTN', 'BB', 'CO'];
const VALID_PHASES: readonly TablePhase[] = [
  'IDLE',
  'PREFLOP',
  'FLOP',
  'TURN',
  'RIVER',
  'SHOWDOWN',
];

export function sanitizeSavedActiveTable(raw: unknown): SavedActiveTableSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<SavedActiveTableSnapshot>;
  if (c.version !== 1) return null;
  if (typeof c.presetId !== 'string' || !(c.presetId in PLAY_PRESET_BY_ID)) return null;
  if (typeof c.venueId !== 'string' || !(c.venueId in VENUE_BY_ID)) return null;

  const sanitizedArena = sanitizeSavedArenaSettings({
    presetId: c.presetId,
    settings: c.arenaSettings,
  });
  if (!sanitizedArena) return null;

  const table = c.table as Partial<PokerTableState> | undefined;
  if (!table || typeof table !== 'object') return null;
  if (!VALID_PHASES.includes(table.phase as TablePhase)) return null;
  if (typeof table.handNumber !== 'number' || !Number.isFinite(table.handNumber) || table.handNumber < 1) {
    return null;
  }
  if (!Array.isArray(table.seats) || table.seats.length < 2 || !table.seats[0]?.isHero) {
    return null;
  }
  if (!Array.isArray(table.board) || !Array.isArray(table.deck) || !Array.isArray(table.actionLog)) {
    return null;
  }
  if (!Array.isArray(table.winnerSeatIndices) || !Array.isArray(table.heroAudits)) {
    return null;
  }
  const seatsValid = table.seats.every(
    (s) =>
      s &&
      typeof s === 'object' &&
      typeof s.seatIndex === 'number' &&
      typeof s.stackBb === 'number' &&
      Number.isFinite(s.stackBb) &&
      typeof s.folded === 'boolean'
  );
  if (!seatsValid) return null;

  const neededBots = Math.max(1, table.seats.length - 1);
  const botIds: BotId[] = Array.isArray(c.botIds)
    ? c.botIds.filter((id): id is BotId => typeof id === 'string' && id in BOT_BY_ID).slice(0, neededBots)
    : [];
  while (botIds.length < neededBots) {
    botIds.push(sanitizedArena.settings.botIds[botIds.length % sanitizedArena.settings.botIds.length]);
  }

  const handStartHeroBb =
    typeof c.handStartHeroBb === 'number' && Number.isFinite(c.handStartHeroBb)
      ? c.handStartHeroBb
      : table.seats[0].stackBb;
  const settledHandNumber =
    typeof c.settledHandNumber === 'number' && Number.isFinite(c.settledHandNumber)
      ? Math.max(0, Math.round(c.settledHandNumber))
      : 0;
  const guidedHandIdx =
    typeof c.guidedHandIdx === 'number' && Number.isFinite(c.guidedHandIdx)
      ? Math.max(1, Math.min(5, Math.round(c.guidedHandIdx)))
      : 1;

  return {
    version: 1,
    presetId: c.presetId as PlayPresetId,
    venueId: c.venueId as VenueId,
    arenaSettings: sanitizedArena.settings,
    botIds,
    table: table as PokerTableState,
    handStartHeroBb,
    settledHandNumber,
    guidedMode: Boolean(c.guidedMode),
    guidedHandIdx,
    activeMatch: sanitizeActiveMatchProgress(c.activeMatch),
    updatedAt: typeof c.updatedAt === 'number' && Number.isFinite(c.updatedAt) ? c.updatedAt : Date.now(),
  };
}

export function loadSavedActiveTable(): SavedActiveTableSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_TABLE_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeSavedActiveTable(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveActiveTableSnapshot(snapshot: SavedActiveTableSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_TABLE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearSavedActiveTable(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ACTIVE_TABLE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function sanitizeSavedArenaSettings(raw: unknown): SavedArenaSettings | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { presetId?: unknown; settings?: unknown };
  if (
    typeof candidate.presetId !== 'string' ||
    !(candidate.presetId in PLAY_PRESET_BY_ID) ||
    !candidate.settings ||
    typeof candidate.settings !== 'object'
  ) {
    return null;
  }

  const presetId = candidate.presetId as PlayPresetId;
  const preset = PLAY_PRESET_BY_ID[presetId];
  const s = candidate.settings as Partial<PlayArenaSettings>;

  const tableSize: ArenaSize = VALID_TABLE_SIZES.includes(s.tableSize as ArenaSize)
    ? (s.tableSize as ArenaSize)
    : preset.tableSize;
  const startingStackBb: 50 | 100 | 200 = VALID_STACKS.includes(
    s.startingStackBb as 50 | 100 | 200
  )
    ? (s.startingStackBb as 50 | 100 | 200)
    : preset.startingStackBb;
  const botDifficulty: AiDifficulty = VALID_RAW_DIFFICULTIES.includes(
    s.botDifficulty as BotDifficulty
  )
    ? normalizeAiDifficulty(s.botDifficulty)
    : normalizeAiDifficulty(preset.difficulty);
  const speed: BotSpeed = VALID_SPEEDS.includes(s.speed as BotSpeed)
    ? (s.speed as BotSpeed)
    : 'fast';
  const anteBb: 0 | 0.1 | 0.25 = VALID_ANTES.includes(s.anteBb as 0 | 0.1 | 0.25)
    ? (s.anteBb as 0 | 0.1 | 0.25)
    : 0;
  const straddleEnabled = tableSize >= 4 && Boolean(s.straddleEnabled);
  const runItTwiceEnabled = Boolean(s.runItTwiceEnabled);
  const fastFold = Boolean(s.fastFold);
  const rawLock = VALID_LOCKS.includes(s.heroPositionLock as HeroPositionLock)
    ? (s.heroPositionLock as HeroPositionLock)
    : 'ROTATE';
  const heroPositionLock: HeroPositionLock =
    rawLock === 'CO' && tableSize < 4 ? 'ROTATE' : rawLock;

  const neededBots = Math.max(1, tableSize - 1);
  const validBots: BotId[] = Array.isArray(s.botIds)
    ? s.botIds.filter((id): id is BotId => typeof id === 'string' && id in BOT_BY_ID).slice(0, neededBots)
    : [];
  const pool = BOT_ROSTER.map((b) => b.id);
  for (const id of pool) {
    if (validBots.length >= neededBots) break;
    if (!validBots.includes(id)) validBots.push(id);
  }
  while (validBots.length < neededBots) {
    validBots.push(pool[validBots.length % pool.length]);
  }

  return {
    presetId,
    settings: {
      tableSize,
      startingStackBb,
      botDifficulty,
      speed,
      anteBb,
      straddleEnabled,
      runItTwiceEnabled,
      fastFold,
      heroPositionLock,
      botIds: validBots,
    },
  };
}

export function getTodayUtcDateKey(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const LEGACY_ROLE_FALLBACK_NICKNAMES = new Set([
  'You',
  'Host',
  'Guest',
  '房主',
  '牌友',
]);

export function isDefaultOrFallbackNickname(name: string | null | undefined): boolean {
  if (typeof name !== 'string') return true;
  const trimmed = name.trim();
  return trimmed.length === 0 || LEGACY_ROLE_FALLBACK_NICKNAMES.has(trimmed);
}

export function createDefaultClubProfile(): ClubProfileState {
  return {
    nickname: 'You',
    bankrollChips: STARTING_BANKROLL,
    fourColorDeck: true,
    soundEnabled: true,
    tableViewMode: '2d',
    activeVenueId: 'brooklyn',
    guidedHandsDone: 0,
    guidedCompleted: false,
    handsPlayed: 0,
    handsWon: 0,
    cupsWon: 0,
    xp: 0,
    solvedPuzzleIds: [],
    dailyDateKey: getTodayUtcDateKey(),
    dailySolvedSlots: [],
    savedTable: null,
    savedArenaSettings: null,
    matchHistory: [],
  };
}

export function sanitizeSavedTableResume(raw: unknown): SavedTableResume | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<SavedTableResume>;
  if (typeof r.presetId !== 'string' || !(r.presetId in PLAY_PRESET_BY_ID)) return null;
  if (typeof r.venueId !== 'string' || !(r.venueId in VENUE_BY_ID)) return null;
  const handNumber =
    typeof r.handNumber === 'number' && Number.isFinite(r.handNumber) && r.handNumber >= 1
      ? Math.round(r.handNumber)
      : 1;
  const stackChips =
    typeof r.stackChips === 'number' && Number.isFinite(r.stackChips) && r.stackChips >= 0
      ? Math.round(r.stackChips)
      : 0;
  const updatedAt =
    typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) && r.updatedAt > 0
      ? Math.round(r.updatedAt)
      : Date.now();
  return {
    presetId: r.presetId as PlayPresetId,
    venueId: r.venueId as VenueId,
    handNumber,
    stackChips,
    updatedAt,
  };
}

export function sanitizeClubProfile(raw: unknown): ClubProfileState {
  const fallback = createDefaultClubProfile();
  if (!raw || typeof raw !== 'object') return fallback;
  const parsed = raw as Partial<ClubProfileState>;
  const today = getTodayUtcDateKey();
  const parsedDailyKey =
    typeof parsed.dailyDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.dailyDateKey)
      ? parsed.dailyDateKey
      : today;
  const sameDay = parsedDailyKey === today;

  const rawNickname = typeof parsed.nickname === 'string' ? parsed.nickname.trim().slice(0, 18) : '';
  const nickname = isDefaultOrFallbackNickname(rawNickname)
    ? fallback.nickname
    : rawNickname;
  const activeVenueId: VenueId =
    typeof parsed.activeVenueId === 'string' && parsed.activeVenueId in VENUE_BY_ID
      ? (parsed.activeVenueId as VenueId)
      : fallback.activeVenueId;
  const tableViewMode: '2d' | '3d' = parsed.tableViewMode === '3d' ? '3d' : '2d';
  const guidedHandsDone =
    typeof parsed.guidedHandsDone === 'number' && Number.isFinite(parsed.guidedHandsDone)
      ? Math.max(0, Math.min(5, Math.round(parsed.guidedHandsDone)))
      : 0;
  const handsPlayed =
    typeof parsed.handsPlayed === 'number' && Number.isFinite(parsed.handsPlayed)
      ? Math.max(0, Math.round(parsed.handsPlayed))
      : 0;
  const handsWon =
    typeof parsed.handsWon === 'number' && Number.isFinite(parsed.handsWon)
      ? Math.max(0, Math.min(handsPlayed, Math.round(parsed.handsWon)))
      : 0;
  const cupsWon =
    typeof parsed.cupsWon === 'number' && Number.isFinite(parsed.cupsWon)
      ? Math.max(0, Math.round(parsed.cupsWon))
      : 0;
  const xp =
    typeof parsed.xp === 'number' && Number.isFinite(parsed.xp)
      ? Math.max(0, Math.round(parsed.xp))
      : 0;
  const solvedPuzzleIds = Array.isArray(parsed.solvedPuzzleIds)
    ? Array.from(
        new Set(
          parsed.solvedPuzzleIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id) => id.trim().slice(0, 64))
        )
      ).slice(0, 500)
    : [];
  const dailySolvedSlots =
    sameDay && Array.isArray(parsed.dailySolvedSlots)
      ? Array.from(
          new Set(
            parsed.dailySolvedSlots
              .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
              .map((s) => s.trim().slice(0, 32))
          )
        ).slice(0, 12)
      : [];
  const updatedAt =
    typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt) && parsed.updatedAt >= 0
      ? Math.round(parsed.updatedAt)
      : undefined;

  return {
    nickname,
    bankrollChips:
      typeof parsed.bankrollChips === 'number' && Number.isFinite(parsed.bankrollChips)
        ? Math.max(0, Math.round(parsed.bankrollChips))
        : STARTING_BANKROLL,
    fourColorDeck:
      typeof parsed.fourColorDeck === 'boolean' ? parsed.fourColorDeck : fallback.fourColorDeck,
    soundEnabled:
      typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : fallback.soundEnabled,
    tableViewMode,
    activeVenueId,
    guidedHandsDone,
    guidedCompleted: Boolean(parsed.guidedCompleted) || guidedHandsDone >= 5,
    handsPlayed,
    handsWon,
    cupsWon,
    xp,
    solvedPuzzleIds,
    dailyDateKey: today,
    dailySolvedSlots,
    savedTable: sanitizeSavedTableResume(parsed.savedTable),
    savedArenaSettings: sanitizeSavedArenaSettings(parsed.savedArenaSettings),
    matchHistory: sanitizeMatchHistory(parsed.matchHistory),
    ...(updatedAt !== undefined ? { updatedAt } : {}),
  };
}

export function loadClubProfileFromStorage(
  storage: Pick<Storage, 'getItem'> = window.localStorage
): ClubProfileState {
  const fallback = createDefaultClubProfile();
  try {
    const raw = storage.getItem(CLUB_STORAGE_KEY);
    if (!raw) return fallback;
    return sanitizeClubProfile(JSON.parse(raw));
  } catch {
    return fallback;
  }
}

export function saveClubProfileToStorage(
  profile: ClubProfileState,
  storage: Pick<Storage, 'setItem'> = window.localStorage
): void {
  try {
    storage.setItem(CLUB_STORAGE_KEY, JSON.stringify(sanitizeClubProfile(profile)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function loadClubProfile(): ClubProfileState {
  if (typeof window === 'undefined') return createDefaultClubProfile();
  return loadClubProfileFromStorage(window.localStorage);
}

function persistClubProfile(next: ClubProfileState): void {
  if (typeof window === 'undefined') return;
  saveClubProfileToStorage(next, window.localStorage);
}

export function useClubStore() {
  const [profile, setProfile] = useState<ClubProfileState>(loadClubProfile);

  const updateProfile = useCallback(
    (updater: (prev: ClubProfileState) => ClubProfileState) => {
      setProfile((prev) => {
        const draft = updater(prev);
        if (draft === prev) return prev;
        const next: ClubProfileState = {
          ...draft,
          updatedAt: Date.now(),
        };
        persistClubProfile(next);
        return next;
      });
    },
    []
  );

  useEffect(() => {
    persistClubProfile(profile);
  }, [profile]);

  const setNickname = useCallback((nickname: string) => {
    const trimmed = nickname.trim().slice(0, 18);
    const clean = isDefaultOrFallbackNickname(trimmed) ? 'You' : trimmed;
    updateProfile((prev) => ({ ...prev, nickname: clean }));
  }, [updateProfile]);

  const toggleFourColor = useCallback(() => {
    updateProfile((prev) => ({ ...prev, fourColorDeck: !prev.fourColorDeck }));
  }, [updateProfile]);

  const toggleSound = useCallback(() => {
    updateProfile((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, [updateProfile]);

  const setTableViewMode = useCallback((mode: '2d' | '3d') => {
    updateProfile((prev) => ({ ...prev, tableViewMode: mode }));
  }, [updateProfile]);

  const setActiveVenue = useCallback((venueId: VenueId) => {
    updateProfile((prev) => ({ ...prev, activeVenueId: venueId }));
  }, [updateProfile]);

  const setSavedArenaSettings = useCallback((next: SavedArenaSettings | null) => {
    updateProfile((prev) => ({
      ...prev,
      savedArenaSettings: next ? sanitizeSavedArenaSettings(next) : null,
    }));
  }, [updateProfile]);

  const recordHandFinished = useCallback(
    (deltaChips: number, won: boolean, resume: SavedTableResume) => {
      updateProfile((prev) => {
        let nextBankroll = Math.max(0, Math.round(prev.bankrollChips + deltaChips));
        if (nextBankroll < SAFETY_TOPUP_THRESHOLD) {
          nextBankroll = SAFETY_TOPUP_TARGET;
        }
        return {
          ...prev,
          bankrollChips: nextBankroll,
          handsPlayed: prev.handsPlayed + 1,
          handsWon: prev.handsWon + (won ? 1 : 0),
          xp: prev.xp + (won ? 15 : 5),
          savedTable: resume,
        };
      });
    },
    [updateProfile]
  );

  const recordCupWon = useCallback((bonusChips: number) => {
    updateProfile((prev) => ({
      ...prev,
      cupsWon: prev.cupsWon + 1,
      bankrollChips: prev.bankrollChips + bonusChips,
      xp: prev.xp + 75,
    }));
  }, [updateProfile]);

  const recordMatchCompleted = useCallback((record: CompletedMatchRecord) => {
    updateProfile((prev) => {
      if (prev.matchHistory.some((m) => m.id === record.id)) {
        return prev;
      }
      const nextHistory = [record, ...prev.matchHistory]
        .sort((a, b) => b.finishedAt - a.finishedAt)
        .slice(0, MAX_MATCH_HISTORY);
      const xpGain = record.kind === 'hu_freezeout' ? (record.won ? 100 : 30) : 75;
      return {
        ...prev,
        bankrollChips: prev.bankrollChips + record.bonusChips,
        xp: prev.xp + xpGain,
        matchHistory: nextHistory,
      };
    });
  }, [updateProfile]);

  const advanceGuidedHand = useCallback((handIndex: number) => {
    updateProfile((prev) => {
      const done = Math.max(prev.guidedHandsDone, Math.min(5, handIndex));
      return {
        ...prev,
        guidedHandsDone: done,
        guidedCompleted: prev.guidedCompleted || done >= 5,
        xp: prev.xp + (done > prev.guidedHandsDone ? 20 : 0),
      };
    });
  }, [updateProfile]);

  const recordPuzzleSolved = useCallback((puzzleId: string, dailySlot?: string) => {
    updateProfile((prev) => {
      const alreadySolved = prev.solvedPuzzleIds.includes(puzzleId);
      const nextSolved = alreadySolved
        ? prev.solvedPuzzleIds
        : [...prev.solvedPuzzleIds, puzzleId];
      const today = getTodayUtcDateKey();
      const baseDaily = prev.dailyDateKey === today ? prev.dailySolvedSlots : [];
      const nextDaily =
        dailySlot && !baseDaily.includes(dailySlot) ? [...baseDaily, dailySlot] : baseDaily;
      return {
        ...prev,
        solvedPuzzleIds: nextSolved,
        dailyDateKey: today,
        dailySolvedSlots: nextDaily,
        xp: prev.xp + (alreadySolved ? 0 : 15),
      };
    });
  }, [updateProfile]);

  const claimTopUp = useCallback(() => {
    updateProfile((prev) => ({
      ...prev,
      bankrollChips: Math.max(prev.bankrollChips, STARTING_BANKROLL),
    }));
  }, [updateProfile]);

  const reloadProfileFromStorage = useCallback(() => {
    setProfile(loadClubProfile());
  }, []);

  const applySyncedProfile = useCallback((next: ClubProfileState) => {
    const clean = sanitizeClubProfile(next);
    persistClubProfile(clean);
    setProfile(clean);
  }, []);

  return {
    profile,
    setNickname,
    toggleFourColor,
    toggleSound,
    setTableViewMode,
    setActiveVenue,
    setSavedArenaSettings,
    recordHandFinished,
    recordCupWon,
    recordMatchCompleted,
    advanceGuidedHand,
    recordPuzzleSolved,
    claimTopUp,
    reloadProfileFromStorage,
    applySyncedProfile,
  };
}
