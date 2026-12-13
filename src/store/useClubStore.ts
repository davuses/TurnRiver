import { useCallback, useEffect, useState } from 'react';
import type { PlayPresetId, VenueId } from '../data/botsAndVenues';

export const CLUB_STORAGE_KEY = 'turnriver_club_v1';
export const STARTING_BANKROLL = 10000;
export const SAFETY_TOPUP_THRESHOLD = 400;
export const SAFETY_TOPUP_TARGET = 2500;

export interface SavedTableResume {
  presetId: PlayPresetId;
  venueId: VenueId;
  handNumber: number;
  stackChips: number;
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
}

export function getTodayUtcDateKey(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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
  };
}

function loadClubProfile(): ClubProfileState {
  const fallback = createDefaultClubProfile();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(CLUB_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ClubProfileState>;
    const today = getTodayUtcDateKey();
    const sameDay = parsed.dailyDateKey === today;
    return {
      ...fallback,
      ...parsed,
      bankrollChips:
        typeof parsed.bankrollChips === 'number' && Number.isFinite(parsed.bankrollChips)
          ? Math.max(0, Math.round(parsed.bankrollChips))
          : STARTING_BANKROLL,
      solvedPuzzleIds: Array.isArray(parsed.solvedPuzzleIds) ? parsed.solvedPuzzleIds : [],
      dailyDateKey: today,
      dailySolvedSlots:
        sameDay && Array.isArray(parsed.dailySolvedSlots) ? parsed.dailySolvedSlots : [],
    };
  } catch {
    return fallback;
  }
}

export function useClubStore() {
  const [profile, setProfile] = useState<ClubProfileState>(loadClubProfile);

  useEffect(() => {
    try {
      window.localStorage.setItem(CLUB_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [profile]);

  const setNickname = useCallback((nickname: string) => {
    const clean = nickname.trim().slice(0, 18) || 'You';
    setProfile((prev) => ({ ...prev, nickname: clean }));
  }, []);

  const toggleFourColor = useCallback(() => {
    setProfile((prev) => ({ ...prev, fourColorDeck: !prev.fourColorDeck }));
  }, []);

  const toggleSound = useCallback(() => {
    setProfile((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const setTableViewMode = useCallback((mode: '2d' | '3d') => {
    setProfile((prev) => ({ ...prev, tableViewMode: mode }));
  }, []);

  const setActiveVenue = useCallback((venueId: VenueId) => {
    setProfile((prev) => ({ ...prev, activeVenueId: venueId }));
  }, []);

  const recordHandFinished = useCallback(
    (deltaChips: number, won: boolean, resume: SavedTableResume) => {
      setProfile((prev) => {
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
    []
  );

  const recordCupWon = useCallback((bonusChips: number) => {
    setProfile((prev) => ({
      ...prev,
      cupsWon: prev.cupsWon + 1,
      bankrollChips: prev.bankrollChips + bonusChips,
      xp: prev.xp + 75,
    }));
  }, []);

  const advanceGuidedHand = useCallback((handIndex: number) => {
    setProfile((prev) => {
      const done = Math.max(prev.guidedHandsDone, Math.min(5, handIndex));
      return {
        ...prev,
        guidedHandsDone: done,
        guidedCompleted: prev.guidedCompleted || done >= 5,
        xp: prev.xp + (done > prev.guidedHandsDone ? 20 : 0),
      };
    });
  }, []);

  const recordPuzzleSolved = useCallback((puzzleId: string, dailySlot?: string) => {
    setProfile((prev) => {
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
  }, []);

  const claimTopUp = useCallback(() => {
    setProfile((prev) => ({
      ...prev,
      bankrollChips: Math.max(prev.bankrollChips, STARTING_BANKROLL),
    }));
  }, []);

  return {
    profile,
    setNickname,
    toggleFourColor,
    toggleSound,
    setTableViewMode,
    setActiveVenue,
    recordHandFinished,
    recordCupWon,
    advanceGuidedHand,
    recordPuzzleSolved,
    claimTopUp,
  };
}
