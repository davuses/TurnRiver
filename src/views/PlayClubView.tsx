import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Expand,
  HelpCircle,
  Layers,
  Maximize2,
  Minimize2,
  Palette,
  Shrink,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  applyPlayerAction,
  computeBotThinkDelayMs,
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  getLegalActions,
  getSngTournamentStatus,
  isFreezeoutFormat,
  isSngFormat,
  rebuyHeroTo100,
  resolveRunItTwice,
  revealRabbitHunt,
  startNewHand,
  type ArenaConfig,
  type PokerTableState,
} from '../poker/tableEngine';
import {
  applyCashCarryoverToBaseTable,
  isUntouchedFreshTable,
  resolveCashCarryover,
  shouldPreferSyncedCarryoverOverSnapshot,
  type ResolvedCashCarryover,
} from '../poker/cashCarryover';
import { normalizeAiDifficulty } from '../ai/types';
import { sharedBotAiClient } from '../workers/botAiClient';
import {
  BOT_BY_ID,
  PLAY_PRESET_BY_ID,
  PLAY_PRESETS,
  VENUE_BY_ID,
  VENUES,
  type BotCharacter,
  type BotId,
  type PlayPresetId,
  type VenueId,
} from '../data/botsAndVenues';
import {
  loadSavedActiveTable,
  saveActiveTableSnapshot,
  type ClubProfileState,
  type PlayArenaSettings,
  type SavedActiveTableSnapshot,
  type SavedArenaSettings,
  type SavedTableResume,
} from '../store/useClubStore';
import { useLocale } from '../i18n/LocaleContext';
import { buildPlainCoachHint, buildPlainHandRecap } from '../utils/plainCoach';
import { buildArchivedHandRecord, sharedHandArchiveStore } from '../storage/handArchiveDb';
import {
  advanceActiveMatchAfterHand,
  computeMatchBbPer100,
  createActiveMatchProgress,
  getMatchKindForPreset,
  resolveMatchRatingTier,
  type ActiveMatchProgress,
  type CompletedMatchRecord,
} from '../storage/matchRecords';
import { playPokerSound } from '../utils/sound';
import { Table2DStage, type Table2DSeatView } from '../components/table/Table2DStage';
import { TableActionDock } from '../components/table/TableActionDock';
import { GuidedHandsStrip } from '../components/table/GuidedHandsStrip';
import { BotBioDialog } from '../components/table/BotBioDialog';
import { TableSettingsDialog } from '../components/table/TableSettingsDialog';
import { MatchProgressBanner } from '../components/table/MatchProgressBanner';
import { MatchSummaryDialog } from '../components/table/MatchSummaryDialog';
import { PokerCard } from '../components/ui/PokerCard';
import type { Seat3DSpec } from '../three/models';

const Studio3DTable = lazy(() =>
  import('../components/Studio3DTable').then((m) => ({ default: m.Studio3DTable }))
);

export interface PlayClubViewProps {
  profile: ClubProfileState;
  initialPreset?: PlayPresetId;
  initialVenue?: VenueId;
  initialGuided?: boolean;
  onToggleFourColor: () => void;
  onToggleSound: () => void;
  onSetTableViewMode: (mode: '2d' | '3d') => void;
  onSetActiveVenue: (venueId: VenueId) => void;
  onSaveArenaSettings: (saved: SavedArenaSettings) => void;
  onRecordHandFinished: (deltaChips: number, won: boolean, resume: SavedTableResume) => void;
  onRecordCupWon: (bonusChips: number) => void;
  onRecordMatchCompleted: (record: CompletedMatchRecord) => void;
  onAdvanceGuidedHand: (handIndex: number) => void;
  onOpenMyGame: () => void;
  onSyncPlayRoute?: (next: {
    preset: PlayPresetId;
    venue: VenueId;
    guided: boolean;
  }) => void;
  onOpenTerms: () => void;
}

function buildDefaultArenaSettings(
  presetId: PlayPresetId,
  venueId: VenueId
): PlayArenaSettings {
  const preset = PLAY_PRESET_BY_ID[presetId];
  const venue = VENUE_BY_ID[venueId];
  const sourceBots = presetId === 'welcome_6max' ? venue.botIds : preset.botIds;
  const botIds = sourceBots.slice(0, preset.tableSize - 1);

  return {
    tableSize: preset.tableSize,
    startingStackBb: preset.startingStackBb,
    botDifficulty: preset.difficulty,
    speed: 'fast',
    anteBb: 0,
    straddleEnabled: false,
    runItTwiceEnabled: false,
    fastFold: false,
    heroPositionLock: 'ROTATE',
    botIds,
  };
}

function buildConfigFromSettings(
  presetId: PlayPresetId,
  settings: PlayArenaSettings
): { config: ArenaConfig; botIds: BotId[] } {
  const preset = PLAY_PRESET_BY_ID[presetId];
  const isCup = isSngFormat(preset.format);
  const tableSize = isCup ? preset.tableSize : settings.tableSize;
  const botIds = settings.botIds.slice(0, tableSize - 1);
  const archetypes = botIds.map((id) => BOT_BY_ID[id].archetype);

  const config: ArenaConfig = {
    ...DEFAULT_ARENA_CONFIG,
    tableSize,
    startingStackBb: isFreezeoutFormat(preset.format) ? 100 : settings.startingStackBb,
    arenaFormat: preset.format,
    anteBb: isCup ? 0 : settings.anteBb,
    straddleEnabled: isCup ? false : settings.straddleEnabled && tableSize >= 4,
    runItTwiceEnabled: settings.runItTwiceEnabled,
    poolPreset: 'custom',
    botArchetypes: archetypes,
    heroPositionLock: isCup
      ? 'ROTATE'
      : settings.heroPositionLock === 'CO' && tableSize < 4
        ? 'ROTATE'
        : settings.heroPositionLock,
    fastFold: isFreezeoutFormat(preset.format) ? false : settings.fastFold,
    speed: settings.speed,
    botDifficulty: settings.botDifficulty,
  };
  return { config, botIds };
}

function createBootstrappedTable(
  presetId: PlayPresetId,
  settings: PlayArenaSettings,
  carryover?: ResolvedCashCarryover | null
): {
  state: PokerTableState;
  botIds: BotId[];
  handStartHeroBb: number;
} {
  const { config, botIds } = buildConfigFromSettings(presetId, settings);
  let base = createTableFromConfig(config);
  if (carryover) {
    base = applyCashCarryoverToBaseTable(base, carryover);
  }
  const dealt = startNewHand(base);
  const heroSeat = dealt.seats[0];
  const handStartHeroBb = heroSeat
    ? Math.round((heroSeat.stackBb + heroSeat.totalInvestedBb) * 100) / 100
    : (carryover?.stackBb ?? settings.startingStackBb);
  return { state: dealt, botIds, handStartHeroBb };
}

function areSettingsCustomized(
  current: PlayArenaSettings,
  defaults: PlayArenaSettings
): boolean {
  if (
    current.tableSize !== defaults.tableSize ||
    current.startingStackBb !== defaults.startingStackBb ||
    current.botDifficulty !== defaults.botDifficulty ||
    current.speed !== defaults.speed ||
    current.anteBb !== defaults.anteBb ||
    current.straddleEnabled !== defaults.straddleEnabled ||
    current.runItTwiceEnabled !== defaults.runItTwiceEnabled ||
    current.fastFold !== defaults.fastFold ||
    current.heroPositionLock !== defaults.heroPositionLock ||
    current.botIds.length !== defaults.botIds.length
  ) {
    return true;
  }
  return current.botIds.some((id, idx) => defaults.botIds[idx] !== id);
}

function resolveInitialPlayConfig(
  profile: ClubProfileState,
  initialPreset?: PlayPresetId,
  initialVenue?: VenueId,
  initialGuided = false
): {
  presetId: PlayPresetId;
  venueId: VenueId;
  settings: PlayArenaSettings;
} {
  const saved = profile.savedArenaSettings;
  const savedResume = !initialGuided ? profile.savedTable : null;
  const presetId: PlayPresetId = initialGuided
    ? (initialPreset ?? 'welcome_6max')
    : (initialPreset ?? saved?.presetId ?? savedResume?.presetId ?? 'welcome_6max');
  const venueId: VenueId =
    initialVenue ??
    (initialGuided
      ? 'brooklyn'
      : savedResume && savedResume.presetId === presetId
        ? savedResume.venueId
        : profile.activeVenueId);
  const defaults = buildDefaultArenaSettings(presetId, venueId);

  if (initialGuided || !saved) {
    return { presetId, venueId, settings: defaults };
  }

  if (saved.presetId === presetId) {
    const preset = PLAY_PRESET_BY_ID[presetId];
    const isCup = isSngFormat(preset.format);
    const settings: PlayArenaSettings = isCup
      ? {
          ...saved.settings,
          tableSize: preset.tableSize,
          anteBb: 0,
          straddleEnabled: false,
          heroPositionLock: 'ROTATE',
          botIds: saved.settings.botIds.slice(0, preset.tableSize - 1),
        }
      : saved.settings;
    return { presetId, venueId, settings };
  }

  return {
    presetId,
    venueId,
    settings: {
      ...defaults,
      speed: saved.settings.speed,
      fastFold: saved.settings.fastFold,
    },
  };
}

function buildCompletedSummaryFromMatch(match: ActiveMatchProgress): CompletedMatchRecord {
  const handsPlayed = Math.max(1, match.handsPlayed);
  const bbPer100 = computeMatchBbPer100(match.netBb, handsPlayed);
  const won = Boolean(match.won);
  const finishedAt = match.finishedAt ?? Date.now();
  const d = new Date(finishedAt);
  const dateKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
  return {
    id: match.matchId,
    schemaVersion: 1,
    kind: match.kind,
    startedAt: match.startedAt,
    finishedAt,
    dateKey,
    venueId: match.venueId,
    tableSize: match.tableSize,
    botDifficulty: match.botDifficulty,
    opponentBotIds: [...match.opponentBotIds],
    handsPlayed,
    handsWon: match.handsWon,
    targetHands: match.targetHands,
    netBb: match.netBb,
    bbPer100,
    netChips: match.netChips,
    avgDecisionAccuracy:
      match.gradedDecisions > 0 ? Math.round(match.accuracySum / match.gradedDecisions) : null,
    won,
    bonusChips: match.bonusChipsAwarded ?? 0,
    ratingTier: resolveMatchRatingTier(match.kind, won, bbPer100),
  };
}

function resolveInitialPlaySession(
  profile: ClubProfileState,
  initialPreset?: PlayPresetId,
  initialVenue?: VenueId,
  initialGuided = false
): {
  presetId: PlayPresetId;
  venueId: VenueId;
  settings: PlayArenaSettings;
  table: PokerTableState;
  botIds: BotId[];
  handStartHeroBb: number;
  settledHandNumber: number;
  guidedMode: boolean;
  guidedHandIdx: number;
  activeMatch: ActiveMatchProgress | null;
  appliedCarryoverAt: number | null;
} {
  const savedSnapshot = loadSavedActiveTable();
  if (savedSnapshot) {
    const presetMatches = !initialPreset || savedSnapshot.presetId === initialPreset;
    const venueMatches = !initialVenue || savedSnapshot.venueId === initialVenue;
    const guidedMatches = initialGuided ? savedSnapshot.guidedMode : !savedSnapshot.guidedMode;
    const preferSyncedCarryover = shouldPreferSyncedCarryoverOverSnapshot({
      localSnapshot: savedSnapshot,
      savedTable: profile.savedTable,
    });
    if (presetMatches && venueMatches && guidedMatches && !preferSyncedCarryover) {
      const expectedMatchKind = getMatchKindForPreset(savedSnapshot.presetId);
      const restoredMatch =
        expectedMatchKind && savedSnapshot.activeMatch?.kind === expectedMatchKind
          ? savedSnapshot.activeMatch
          : expectedMatchKind
            ? createActiveMatchProgress({
                presetId: savedSnapshot.presetId,
                venueId: savedSnapshot.venueId,
                tableSize: savedSnapshot.arenaSettings.tableSize,
                startingStackBb: savedSnapshot.arenaSettings.startingStackBb,
                botDifficulty: normalizeAiDifficulty(savedSnapshot.arenaSettings.botDifficulty),
                opponentBotIds: savedSnapshot.botIds,
              })
            : null;
      return {
        presetId: savedSnapshot.presetId,
        venueId: savedSnapshot.venueId,
        settings: savedSnapshot.arenaSettings,
        table: savedSnapshot.table,
        botIds: savedSnapshot.botIds,
        handStartHeroBb: savedSnapshot.handStartHeroBb,
        settledHandNumber: savedSnapshot.settledHandNumber,
        guidedMode: savedSnapshot.guidedMode,
        guidedHandIdx: savedSnapshot.guidedHandIdx,
        activeMatch: restoredMatch,
        appliedCarryoverAt: profile.savedTable?.updatedAt ?? null,
      };
    }
  }

  const resolved = resolveInitialPlayConfig(profile, initialPreset, initialVenue, initialGuided);
  const carryover = resolveCashCarryover({
    savedTable: profile.savedTable,
    presetId: resolved.presetId,
    venueId: resolved.venueId,
    guidedMode: initialGuided,
    startingStackBb: resolved.settings.startingStackBb,
  });
  const boot = createBootstrappedTable(resolved.presetId, resolved.settings, carryover);
  const nextGuidedIdx = initialGuided
    ? profile.guidedCompleted
      ? 1
      : Math.max(1, Math.min(5, profile.guidedHandsDone + 1))
    : 1;
  const activeMatch = initialGuided
    ? null
    : createActiveMatchProgress({
        presetId: resolved.presetId,
        venueId: resolved.venueId,
        tableSize: resolved.settings.tableSize,
        startingStackBb: resolved.settings.startingStackBb,
        botDifficulty: normalizeAiDifficulty(resolved.settings.botDifficulty),
        opponentBotIds: boot.botIds,
      });
  return {
    presetId: resolved.presetId,
    venueId: resolved.venueId,
    settings: resolved.settings,
    table: boot.state,
    botIds: boot.botIds,
    handStartHeroBb: boot.handStartHeroBb,
    settledHandNumber: 0,
    guidedMode: initialGuided,
    guidedHandIdx: nextGuidedIdx,
    activeMatch,
    appliedCarryoverAt: carryover?.updatedAt ?? null,
  };
}

export function PlayClubView({
  profile,
  initialPreset,
  initialVenue,
  initialGuided = false,
  onToggleFourColor,
  onToggleSound,
  onSetTableViewMode,
  onSetActiveVenue,
  onSaveArenaSettings,
  onRecordHandFinished,
  onRecordCupWon,
  onRecordMatchCompleted,
  onAdvanceGuidedHand,
  onOpenMyGame,
  onSyncPlayRoute,
  onOpenTerms,
}: PlayClubViewProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const initialSession = useMemo(
    () => resolveInitialPlaySession(profile, initialPreset, initialVenue, initialGuided),
    // Computed once for initial mount bootstrap
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [presetId, setPresetId] = useState<PlayPresetId>(initialSession.presetId);
  const [venueId, setVenueId] = useState<VenueId>(initialSession.venueId);
  const [arenaSettings, setArenaSettings] = useState<PlayArenaSettings>(initialSession.settings);
  const arenaSettingsRef = useRef<PlayArenaSettings>(arenaSettings);
  arenaSettingsRef.current = arenaSettings;

  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [theaterMode, setTheaterMode] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [guidedMode, setGuidedMode] = useState<boolean>(initialSession.guidedMode);
  const [guidedHandIdx, setGuidedHandIdx] = useState<number>(initialSession.guidedHandIdx);
  const [activeMatch, setActiveMatch] = useState<ActiveMatchProgress | null>(
    initialSession.activeMatch
  );
  const activeMatchRef = useRef<ActiveMatchProgress | null>(activeMatch);
  activeMatchRef.current = activeMatch;
  const [matchSummaryRecord, setMatchSummaryRecord] = useState<CompletedMatchRecord | null>(null);
  const [coachHint, setCoachHint] = useState<string | null>(null);
  const [selectedBot, setSelectedBot] = useState<{ bot: BotCharacter; stackChips: number } | null>(
    null
  );
  const canUseFullscreen =
    typeof document !== 'undefined' && Boolean(document.documentElement?.requestFullscreen);

  const toggleTheaterMode = useCallback(() => {
    setTheaterMode((prev) => {
      const next = !prev;
      if (!next && typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      return next;
    });
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        setTheaterMode(true);
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fall back cleanly to in-viewport Theater Mode if Fullscreen API is blocked
      setTheaterMode(true);
    }
  }, []);

  useEffect(() => {
    if (!theaterMode || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [theaterMode]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable
      ) {
        return;
      }
      if (document.querySelector('dialog[open]') || settingsOpen || selectedBot || matchSummaryRecord) {
        return;
      }
      if (e.key === 'Escape' && theaterMode) {
        e.preventDefault();
        toggleTheaterMode();
      } else if (e.key.toLowerCase() === 't' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        toggleTheaterMode();
      } else if (e.key.toLowerCase() === 'z' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (activeMatchRef.current) return;
        e.preventDefault();
        handleRewindRef.current();
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [theaterMode, settingsOpen, selectedBot, matchSummaryRecord, toggleTheaterMode]);

  const [{ table, botIds, rewindStack }, setSession] = useState<{
    table: PokerTableState;
    botIds: BotId[];
    rewindStack: PokerTableState[];
  }>(() => ({
    table: initialSession.table,
    botIds: initialSession.botIds,
    rewindStack: [],
  }));

  const handStartHeroBbRef = useRef<number>(initialSession.handStartHeroBb);
  const settledHandNumberRef = useRef<number>(initialSession.settledHandNumber);
  const didMountRouteSyncRef = useRef<boolean>(false);
  const appliedCarryoverAtRef = useRef<number | null>(initialSession.appliedCarryoverAt);
  const userSwitchedTableRef = useRef<boolean>(false);

  const latestSnapshotRef = useRef<SavedActiveTableSnapshot>({
    version: 1,
    presetId,
    venueId,
    arenaSettings,
    botIds,
    table,
    handStartHeroBb: handStartHeroBbRef.current,
    settledHandNumber: settledHandNumberRef.current,
    guidedMode,
    guidedHandIdx,
    activeMatch,
    updatedAt: Date.now(),
  });
  latestSnapshotRef.current = {
    version: 1,
    presetId,
    venueId,
    arenaSettings,
    botIds,
    table,
    handStartHeroBb: handStartHeroBbRef.current,
    settledHandNumber: settledHandNumberRef.current,
    guidedMode,
    guidedHandIdx,
    activeMatch,
    updatedAt: Date.now(),
  };

  useEffect(() => {
    saveActiveTableSnapshot(latestSnapshotRef.current);
  }, [table, botIds, presetId, venueId, arenaSettings, guidedMode, guidedHandIdx, activeMatch]);

  // Apply synced cash-table stack carryover when cloud sync arrives while sitting on an untouched Hand 1
  useEffect(() => {
    const synced = profile.savedTable;
    if (!synced || guidedMode || userSwitchedTableRef.current) return;
    if (appliedCarryoverAtRef.current !== null && synced.updatedAt <= appliedCarryoverAtRef.current) {
      return;
    }
    if (!isUntouchedFreshTable(table, settledHandNumberRef.current)) return;

    const targetPreset: PlayPresetId = initialPreset ?? synced.presetId;
    const targetVenue: VenueId = initialVenue ?? synced.venueId;
    const sameSpot = targetPreset === presetId && targetVenue === venueId;
    const targetSettings = sameSpot
      ? arenaSettingsRef.current
      : resolveInitialPlayConfig(profile, targetPreset, targetVenue, false).settings;

    const carryover = resolveCashCarryover({
      savedTable: synced,
      presetId: targetPreset,
      venueId: targetVenue,
      guidedMode: false,
      startingStackBb: targetSettings.startingStackBb,
    });
    if (!carryover) return;

    appliedCarryoverAtRef.current = carryover.updatedAt;
    const boot = createBootstrappedTable(targetPreset, targetSettings, carryover);
    if (!sameSpot) {
      setPresetId(targetPreset);
      setVenueId(targetVenue);
      setArenaSettings(targetSettings);
      onSyncPlayRoute?.({ preset: targetPreset, venue: targetVenue, guided: false });
    }
    handStartHeroBbRef.current = boot.handStartHeroBb;
    settledHandNumberRef.current = 0;
    setSession({ table: boot.state, botIds: boot.botIds, rewindStack: [] });
  }, [
    profile,
    guidedMode,
    initialPreset,
    initialVenue,
    presetId,
    venueId,
    table,
    onSyncPlayRoute,
  ]);

  const venue = VENUE_BY_ID[venueId];
  const preset = PLAY_PRESET_BY_ID[presetId];
  const isCupFormat = isSngFormat(preset.format);
  const isFreezeout = isFreezeoutFormat(preset.format);
  const defaultArenaSettings = useMemo(
    () => buildDefaultArenaSettings(presetId, venueId),
    [presetId, venueId]
  );
  const hasCustomSettings = useMemo(
    () => areSettingsCustomized(arenaSettings, defaultArenaSettings),
    [arenaSettings, defaultArenaSettings]
  );
  const isCustomTableSize = !isCupFormat && arenaSettings.tableSize !== preset.tableSize;
  const customModeLabel = preset.allInOrFold
    ? isZh
      ? `全下或弃牌 · ${arenaSettings.tableSize}人`
      : `All-In or Fold · ${arenaSettings.tableSize}-Max`
    : isZh
      ? `自定义 ${arenaSettings.tableSize} 人桌`
      : `Custom ${arenaSettings.tableSize}-Seat Table`;
  const bbChips = venue.bigBlindChips;
  const bbToChips = useCallback((bb: number) => Math.max(0, Math.round(bb * bbChips)), [bbChips]);

  // Reset table whenever user switches preset or venue (preserving personal pace & fast-fold)
  const switchTable = useCallback(
    (nextPreset: PlayPresetId, nextVenue: VenueId, nextGuided = false) => {
      const prev = arenaSettingsRef.current;
      const presetDef = PLAY_PRESET_BY_ID[nextPreset];
      const nextSettings: PlayArenaSettings = {
        ...buildDefaultArenaSettings(nextPreset, nextVenue),
        speed: prev.speed,
        fastFold: isFreezeoutFormat(presetDef.format) ? false : prev.fastFold,
      };
      const boot = createBootstrappedTable(nextPreset, nextSettings);
      const nextMatch = nextGuided
        ? null
        : createActiveMatchProgress({
            presetId: nextPreset,
            venueId: nextVenue,
            tableSize: nextSettings.tableSize,
            startingStackBb: nextSettings.startingStackBb,
            botDifficulty: normalizeAiDifficulty(nextSettings.botDifficulty),
            opponentBotIds: boot.botIds,
          });

      userSwitchedTableRef.current = true;
      setPresetId(nextPreset);
      setVenueId(nextVenue);
      onSetActiveVenue(nextVenue);
      setGuidedMode(nextGuided);
      setGuidedHandIdx(
        nextGuided && !profile.guidedCompleted
          ? Math.max(1, Math.min(5, profile.guidedHandsDone + 1))
          : 1
      );
      setActiveMatch(nextMatch);
      setMatchSummaryRecord(null);
      setCoachHint(null);
      setArenaSettings(nextSettings);
      handStartHeroBbRef.current = boot.handStartHeroBb;
      settledHandNumberRef.current = 0;
      setSession({ table: boot.state, botIds: boot.botIds, rewindStack: [] });
      if (!nextGuided) {
        onSaveArenaSettings({ presetId: nextPreset, settings: nextSettings });
      }
      onSyncPlayRoute?.({ preset: nextPreset, venue: nextVenue, guided: nextGuided });
      playPokerSound('card', profile.soundEnabled);
    },
    [onSetActiveVenue, onSaveArenaSettings, onSyncPlayRoute, profile.soundEnabled, profile.guidedCompleted, profile.guidedHandsDone]
  );

  const handleApplyArenaSettings = useCallback(
    (nextSettings: PlayArenaSettings, requiresReset: boolean) => {
      const presetDef = PLAY_PRESET_BY_ID[presetId];
      const cleanedSettings: PlayArenaSettings = isFreezeoutFormat(presetDef.format)
        ? { ...nextSettings, tableSize: 2, startingStackBb: 100, fastFold: false }
        : nextSettings;
      setArenaSettings(cleanedSettings);
      onSaveArenaSettings({ presetId, settings: cleanedSettings });
      if (requiresReset) {
        userSwitchedTableRef.current = true;
        setCoachHint(null);
        setMatchSummaryRecord(null);
        const boot = createBootstrappedTable(presetId, cleanedSettings);
        const nextMatch = createActiveMatchProgress({
          presetId,
          venueId,
          tableSize: cleanedSettings.tableSize,
          startingStackBb: cleanedSettings.startingStackBb,
          botDifficulty: normalizeAiDifficulty(cleanedSettings.botDifficulty),
          opponentBotIds: boot.botIds,
        });
        setActiveMatch(nextMatch);
        handStartHeroBbRef.current = boot.handStartHeroBb;
        settledHandNumberRef.current = 0;
        setSession({ table: boot.state, botIds: boot.botIds, rewindStack: [] });
        playPokerSound('card', profile.soundEnabled);
      } else {
        setActiveMatch((prev) =>
          prev
            ? {
                ...prev,
                botDifficulty: normalizeAiDifficulty(cleanedSettings.botDifficulty),
              }
            : prev
        );
        setSession((prev) => ({
          ...prev,
          table: {
            ...prev.table,
            config: {
              ...prev.table.config,
              botDifficulty: cleanedSettings.botDifficulty,
              speed: cleanedSettings.speed,
              fastFold: cleanedSettings.fastFold,
              runItTwiceEnabled: cleanedSettings.runItTwiceEnabled,
            },
          },
        }));
      }
    },
    [presetId, venueId, onSaveArenaSettings, profile.soundEnabled]
  );

  // Sync incoming route changes (e.g. clicking "Learn in 5 Hands" from Home)
  useEffect(() => {
    if (!didMountRouteSyncRef.current) {
      didMountRouteSyncRef.current = true;
      return;
    }
    if (initialGuided && !guidedMode) {
      switchTable(initialPreset ?? 'welcome_6max', initialVenue ?? 'brooklyn', true);
    } else if (
      !initialGuided &&
      ((initialPreset && initialPreset !== presetId) ||
        (initialVenue && initialVenue !== venueId))
    ) {
      switchTable(initialPreset ?? presetId, initialVenue ?? venueId, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialGuided, initialPreset, initialVenue]);

  // Lazily preload Expert solver assets off the main thread when Expert difficulty is active
  useEffect(() => {
    if (normalizeAiDifficulty(arenaSettings.botDifficulty) === 'expert') {
      sharedBotAiClient.preloadExpertAssets();
    }
  }, [arenaSettings.botDifficulty]);

  // Bot turn runner (runs Sharp/Expert off the main thread in Web Worker with monotonic cancellation)
  useEffect(() => {
    if (table.phase === 'SHOWDOWN' || table.phase === 'IDLE' || table.awaitingRunItTwiceChoice) {
      sharedBotAiClient.cancelPending();
      return;
    }
    const actingIdx = table.actingSeatIndex;
    if (actingIdx === null) return;
    const actingSeat = table.seats[actingIdx];
    if (!actingSeat || actingSeat.isHero) return;

    const snapHandNumber = table.handNumber;
    const snapLogLen = table.actionLog.length;
    const snapPhase = table.phase;
    const normDifficulty = normalizeAiDifficulty(arenaSettings.botDifficulty);
    const token = `solo:${presetId}:${venueId}:${snapHandNumber}:${snapLogLen}:${actingIdx}:${normDifficulty}`;

    const delay = computeBotThinkDelayMs(arenaSettings.speed, {
      isFreshStreetOrDeal: snapLogLen <= 3,
      isLateStreet: snapPhase === 'TURN' || snapPhase === 'RIVER',
      isBigSpot: table.potBb >= 18,
    });

    let cancelled = false;
    let cleanupTimer: (() => void) | null = null;
    const delayPromise = new Promise<void>((resolve) => {
      const id = window.setTimeout(resolve, delay);
      cleanupTimer = () => window.clearTimeout(id);
    });

    const decisionPromise = sharedBotAiClient.decide(table, actingIdx, {
      token,
      difficulty: normDifficulty,
      speed: arenaSettings.speed,
    });

    void Promise.all([delayPromise, decisionPromise]).then(([, policyDecision]) => {
      if (cancelled || !policyDecision) return;
      const botDecision = policyDecision.action;
      setSession((prev) => {
        const cur = prev.table;
        if (
          cur.phase !== snapPhase ||
          cur.handNumber !== snapHandNumber ||
          cur.actionLog.length !== snapLogLen ||
          cur.actingSeatIndex !== actingIdx ||
          cur.awaitingRunItTwiceChoice
        ) {
          // Stale decision after Rewind, Fast-Fold, New Hand, or table switch — discard safely!
          return prev;
        }
        if (cur.seats[actingIdx]?.isHero) return prev;
        const next = applyPlayerAction(cur, actingIdx, botDecision.type, botDecision.raiseToBb);
        if (botDecision.type === 'raise' || botDecision.type === 'call') {
          playPokerSound('chip', profile.soundEnabled);
        }
        return { ...prev, table: next };
      });
    });

    return () => {
      cancelled = true;
      if (cleanupTimer) cleanupTimer();
      sharedBotAiClient.cancelPending();
    };
  }, [table, presetId, venueId, arenaSettings.botDifficulty, arenaSettings.speed, profile.soundEnabled]);

  // Record finished hand once per showdown
  const cupStatus = useMemo(() => getSngTournamentStatus(table), [table]);

  useEffect(() => {
    if (table.phase !== 'SHOWDOWN') return;
    if (settledHandNumberRef.current === table.handNumber) return;
    settledHandNumberRef.current = table.handNumber;
    saveActiveTableSnapshot({
      ...latestSnapshotRef.current,
      settledHandNumber: table.handNumber,
      updatedAt: Date.now(),
    });

    const hero = table.seats[0];
    const deltaBb = (hero?.stackBb ?? 0) - handStartHeroBbRef.current;
    const deltaChips = Math.round(deltaBb * bbChips);
    const heroWon = table.winnerSeatIndices.includes(0);

    playPokerSound(heroWon ? 'optimal' : 'card', profile.soundEnabled);

    const finishedAt = Date.now();
    appliedCarryoverAtRef.current = finishedAt;
    onRecordHandFinished(deltaChips, heroWon, {
      presetId,
      venueId,
      handNumber: table.handNumber,
      stackChips: bbToChips(hero?.stackBb ?? 0),
      updatedAt: finishedAt,
    });

    const currentMatch = activeMatchRef.current;
    const archivedHand = buildArchivedHandRecord({
      table,
      presetId,
      venueId,
      bigBlindChips: bbChips,
      handStartHeroBb: handStartHeroBbRef.current,
      source: 'solo',
      matchId: currentMatch?.matchId,
      matchKind: currentMatch?.kind,
    });
    if (archivedHand) {
      void sharedHandArchiveStore.saveHand(archivedHand);
    }

    if (currentMatch && !currentMatch.finished) {
      const gradedAudits = (table.heroAudits ?? []).filter((a) => !a.ungraded);
      const accuracySum = gradedAudits.reduce((sum, a) => sum + a.accuracyScore, 0);
      const { next: nextMatch, completedRecord } = advanceActiveMatchAfterHand(currentMatch, {
        deltaBb,
        deltaChips,
        heroWon,
        gradedCount: gradedAudits.length,
        accuracySum,
        freezeoutResult:
          currentMatch.kind === 'hu_freezeout'
            ? { finished: cupStatus.isFinished, heroWon: cupStatus.heroWon }
            : undefined,
      });
      activeMatchRef.current = nextMatch;
      setActiveMatch(nextMatch);
      saveActiveTableSnapshot({
        ...latestSnapshotRef.current,
        settledHandNumber: table.handNumber,
        activeMatch: nextMatch,
        updatedAt: Date.now(),
      });
      if (completedRecord) {
        onRecordMatchCompleted(completedRecord);
        setMatchSummaryRecord(completedRecord);
      }
    }

    if (guidedMode) {
      onAdvanceGuidedHand(guidedHandIdx);
    }

    if (
      cupStatus.isSng &&
      cupStatus.isFinished &&
      cupStatus.heroWon &&
      !isFreezeoutFormat(table.config.arenaFormat)
    ) {
      const bonus = presetId === 'cup_champ_6' ? 2500 : 1000;
      onRecordCupWon(bonus);
    }
  }, [
    table.phase,
    table.handNumber,
    table.seats,
    table.winnerSeatIndices,
    table.heroAudits,
    table.config.arenaFormat,
    bbChips,
    bbToChips,
    presetId,
    venueId,
    guidedMode,
    guidedHandIdx,
    cupStatus,
    profile.soundEnabled,
    onRecordHandFinished,
    onAdvanceGuidedHand,
    onRecordCupWon,
    onRecordMatchCompleted,
  ]);

  const heroSeat = table.seats[0];
  const isHeroTurn =
    table.phase !== 'SHOWDOWN' && table.phase !== 'IDLE' && table.actingSeatIndex === 0;
  const legal = useMemo(() => getLegalActions(table, 0), [table]);

  const handleHeroFold = () => {
    if (!isHeroTurn) return;
    setCoachHint(null);
    playPokerSound('card', profile.soundEnabled);
    const currentMatch = activeMatchRef.current;
    const isFinalRatedHand =
      Boolean(currentMatch) &&
      currentMatch!.targetHands !== null &&
      currentMatch!.handsPlayed + 1 >= currentMatch!.targetHands;
    const allowFastFoldAutoDeal =
      arenaSettings.fastFold && !isSngFormat(table.config.arenaFormat) && !isFinalRatedHand;

    if (allowFastFoldAutoDeal) {
      const foldedPreview = applyPlayerAction(table, 0, 'fold');
      const archivedFastFold = buildArchivedHandRecord({
        table: foldedPreview,
        presetId,
        venueId,
        bigBlindChips: bbChips,
        handStartHeroBb: handStartHeroBbRef.current,
        source: 'solo',
        fastFolded: true,
        matchId: currentMatch?.matchId,
        matchKind: currentMatch?.kind,
      });
      if (archivedFastFold) {
        void sharedHandArchiveStore.saveHand(archivedFastFold);
        if (currentMatch && !currentMatch.finished) {
          const gradedAudits = (foldedPreview.heroAudits ?? []).filter((a) => !a.ungraded);
          const accuracySum = gradedAudits.reduce((sum, a) => sum + a.accuracyScore, 0);
          const { next: nextMatch, completedRecord } = advanceActiveMatchAfterHand(currentMatch, {
            deltaBb: archivedFastFold.deltaBb,
            deltaChips: archivedFastFold.deltaChips,
            heroWon: false,
            gradedCount: gradedAudits.length,
            accuracySum,
          });
          activeMatchRef.current = nextMatch;
          setActiveMatch(nextMatch);
          if (completedRecord) {
            onRecordMatchCompleted(completedRecord);
            setMatchSummaryRecord(completedRecord);
          }
        }
      }
    }
    setSession((prev) => {
      const nextStack = currentMatch
        ? []
        : [...prev.rewindStack.slice(-19), structuredClone(prev.table)];
      const folded = applyPlayerAction(prev.table, 0, 'fold');
      if (allowFastFoldAutoDeal) {
        let prepared = folded;
        if ((prepared.seats[0]?.stackBb ?? 0) < 5) {
          prepared = rebuyHeroTo100(prepared);
        }
        const next = startNewHand(prepared);
        const nextHero = next.seats[0];
        handStartHeroBbRef.current = nextHero
          ? Math.round((nextHero.stackBb + nextHero.totalInvestedBb) * 100) / 100
          : arenaSettings.startingStackBb;
        settledHandNumberRef.current = 0;
        return { ...prev, table: next, rewindStack: nextStack };
      }
      return { ...prev, table: folded, rewindStack: nextStack };
    });
  };

  const handleRunItTwiceDecision = (runTwice: boolean) => {
    playPokerSound('card', profile.soundEnabled);
    setSession((prev) => ({
      ...prev,
      table: resolveRunItTwice(prev.table, runTwice),
    }));
  };

  const handleRabbitHunt = () => {
    playPokerSound('card', profile.soundEnabled);
    setSession((prev) => ({
      ...prev,
      table: revealRabbitHunt(prev.table),
    }));
  };

  const handleHeroCheckOrCall = () => {
    if (!isHeroTurn) return;
    setCoachHint(null);
    playPokerSound(legal.canCheck ? 'card' : 'chip', profile.soundEnabled);
    setSession((prev) => ({
      ...prev,
      table: applyPlayerAction(prev.table, 0, legal.canCheck ? 'check' : 'call'),
      rewindStack: [...prev.rewindStack.slice(-19), structuredClone(prev.table)],
    }));
  };

  const handleHeroRaiseTo = (totalChips: number) => {
    if (!isHeroTurn) return;
    setCoachHint(null);
    playPokerSound('chip', profile.soundEnabled);
    const totalBb = Math.max(
      legal.minTotalBetBb,
      Math.min(legal.maxTotalBetBb, totalChips / bbChips)
    );
    setSession((prev) => ({
      ...prev,
      table: applyPlayerAction(prev.table, 0, 'raise', totalBb),
      rewindStack: [...prev.rewindStack.slice(-19), structuredClone(prev.table)],
    }));
  };

  const handleRewind = useCallback(() => {
    setCoachHint(null);
    setSession((prev) => {
      if (prev.rewindStack.length === 0) return prev;
      const previousTable = prev.rewindStack[prev.rewindStack.length - 1];
      playPokerSound('card', profile.soundEnabled);
      return {
        ...prev,
        table: previousTable,
        rewindStack: prev.rewindStack.slice(0, -1),
      };
    });
  }, [profile.soundEnabled]);
  const handleRewindRef = useRef(handleRewind);
  handleRewindRef.current = handleRewind;

  const handleNextHand = () => {
    if (activeMatchRef.current?.finished) return;
    setCoachHint(null);
    playPokerSound('card', profile.soundEnabled);
    if (guidedMode) {
      if (guidedHandIdx >= 5) {
        setGuidedMode(false);
      } else {
        setGuidedHandIdx((n) => n + 1);
      }
    }
    setSession((prev) => {
      let prepared = prev.table;
      if (!isSngFormat(prepared.config.arenaFormat) && (prepared.seats[0]?.stackBb ?? 0) < 5) {
        prepared = rebuyHeroTo100(prepared);
      }
      const next = startNewHand(prepared);
      const nextHero = next.seats[0];
      handStartHeroBbRef.current = nextHero
        ? Math.round((nextHero.stackBb + nextHero.totalInvestedBb) * 100) / 100
        : 100;
      return { ...prev, table: next, rewindStack: [] };
    });
  };

  const handleRestartCup = () => {
    switchTable(presetId, venueId, false);
  };

  const handleOpenMatchSummary = () => {
    if (!activeMatch) return;
    const saved = profile.matchHistory.find((m) => m.id === activeMatch.matchId);
    setMatchSummaryRecord(saved ?? buildCompletedSummaryFromMatch(activeMatch));
  };

  // Build localized 2D seat view models with bot characters
  const seatViews: Table2DSeatView[] = useMemo(() => {
    const isShowdown = table.phase === 'SHOWDOWN';
    const anyOpponentRevealed =
      isShowdown && table.seats.filter((s) => !s.folded).length >= 2;

    return table.seats.map((seat, idx) => {
      const botId = idx === 0 ? null : botIds[(idx - 1) % botIds.length];
      const bot = botId ? BOT_BY_ID[botId] : null;
      const displayName = seat.isHero
        ? !profile.nickname || profile.nickname === 'You'
          ? isZh
            ? '你'
            : 'You'
          : profile.nickname
        : bot
        ? isZh
          ? bot.nameZh
          : bot.nameEn
        : seat.name;

      let statusTag: string | undefined;
      if (seat.folded) {
        statusTag = isZh ? '已弃牌' : 'Folded';
      } else if (seat.allIn) {
        statusTag = isZh ? '全下' : 'All-In';
      } else if (seat.lastActionSpec?.kind === 'check') {
        statusTag = isZh ? '过牌' : 'Check';
      } else if (seat.streetBetBb > 0) {
        const amt = bbToChips(seat.streetBetBb).toLocaleString();
        if (seat.lastActionSpec?.kind === 'raise' || seat.lastActionSpec?.kind === 'three_bet') {
          statusTag = isZh ? `加注 ${amt}` : `Raise ${amt}`;
        } else if (seat.lastActionSpec?.kind === 'bet') {
          statusTag = isZh ? `下注 ${amt}` : `Bet ${amt}`;
        } else if (seat.lastActionSpec?.kind === 'call') {
          statusTag = isZh ? `跟注 ${amt}` : `Call ${amt}`;
        } else {
          statusTag = amt;
        }
      }

      const subtitleTag =
        seat.position === 'SB'
          ? isZh
            ? '小盲'
            : 'Small Blind'
          : seat.position === 'BB'
          ? isZh
            ? '大盲'
            : 'Big Blind'
          : seat.position === 'BTN'
          ? isZh
            ? '庄家位'
            : 'Button'
          : seat.position === 'UTG'
          ? isZh
            ? '枪口位'
            : 'UTG'
          : seat.position === 'HJ'
          ? isZh
            ? '劫持位'
            : 'Hijack'
          : seat.position === 'CO'
          ? isZh
            ? '关煞位'
            : 'Cutoff'
          : undefined;

      return {
        seatIndex: seat.seatIndex,
        name: displayName,
        avatarId: seat.isHero ? 'hero' : botId ?? 'sam',
        accentColor: bot?.accentColor,
        isHero: seat.isHero,
        isDealer: seat.seatIndex === table.buttonSeatIndex,
        isActiveTurn:
          table.phase !== 'SHOWDOWN' && table.actingSeatIndex === seat.seatIndex,
        isWinner: isShowdown && table.winnerSeatIndices.includes(seat.seatIndex),
        folded: seat.folded,
        allIn: seat.allIn,
        stackChips: bbToChips(seat.stackBb),
        streetBetChips: bbToChips(seat.streetBetBb),
        cards: seat.cards,
        revealCards: seat.isHero || (anyOpponentRevealed && !seat.folded),
        statusTag,
        subtitleTag,
        position: seat.position,
      };
    });
  }, [table, botIds, profile.nickname, isZh, bbToChips]);

  const winnerBanner = useMemo(() => {
    if (table.phase !== 'SHOWDOWN' || table.winnerSeatIndices.length === 0) return null;
    const names = table.winnerSeatIndices
      .map((i) => seatViews[i]?.name ?? '')
      .filter(Boolean)
      .join(' & ');
    return isZh ? `${names} 赢下底池` : `${names} won the pot`;
  }, [table.phase, table.winnerSeatIndices, seatViews, isZh]);

  const handRecap = useMemo(() => {
    if (table.phase !== 'SHOWDOWN') return null;
    return buildPlainHandRecap(table.heroAudits, table.winnerSeatIndices.includes(0), locale);
  }, [table.phase, table.heroAudits, table.winnerSeatIndices, locale]);

  // 3D adapter specs when optional 3D View is active
  const seats3D: Seat3DSpec[] = useMemo(
    () =>
      seatViews.map((sv) => ({
        seatIndex: sv.seatIndex,
        label: sv.name,
        position: table.seats[sv.seatIndex]?.position ?? 'BTN',
        stackBb: table.seats[sv.seatIndex]?.stackBb ?? 0,
        stackText: sv.stackChips.toLocaleString(),
        streetBetBb: table.seats[sv.seatIndex]?.streetBetBb ?? 0,
        betText: sv.streetBetChips > 0 ? sv.streetBetChips.toLocaleString() : undefined,
        cards: sv.cards,
        revealCards: sv.revealCards,
        folded: sv.folded,
        isHero: sv.isHero,
        isDealer: sv.isDealer,
        isActiveTurn: sv.isActiveTurn,
        isWinner: sv.isWinner,
        actionText: sv.statusTag,
        accentColor: sv.accentColor,
        roleLabel: sv.subtitleTag,
      })),
    [seatViews, table.seats]
  );

  const callChips = bbToChips(legal.callAmountBb);
  const heroStackChips = bbToChips(heroSeat?.stackBb ?? 0);
  const leavesAfterCallChips = Math.max(0, heroStackChips - callChips);
  const minRaiseToChips = Math.max(bbChips, bbToChips(legal.minTotalBetBb));
  const maxRaiseToChips = Math.max(minRaiseToChips, bbToChips(legal.maxTotalBetBb));

  const wonByFold =
    table.phase === 'SHOWDOWN' &&
    (table.winnerSpec?.type === 'uncontested' ||
      table.seats.filter((s) => !s.folded).length <= 1);

  const streetLabel =
    table.phase === 'PREFLOP'
      ? isZh
        ? '翻牌前'
        : 'Before the Flop'
      : table.phase === 'FLOP'
      ? isZh
        ? '翻牌'
        : 'Flop'
      : table.phase === 'TURN'
      ? isZh
        ? '转牌'
        : 'Turn'
      : table.phase === 'RIVER'
      ? isZh
        ? '河牌'
        : 'River'
      : wonByFold
      ? isZh
        ? '所有人弃牌'
        : 'Everyone folded'
      : isZh
      ? '摊牌'
      : 'Showdown';

  return (
    <div
      data-testid={theaterMode ? 'play-theater-container' : 'play-standard-container'}
      className={
        theaterMode
          ? 'fixed inset-0 z-50 h-[100dvh] bg-[#080E18] flex flex-col overflow-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]'
          : 'max-w-[1180px] mx-auto px-2.5 sm:px-6 pt-3 pb-24 lg:pb-8 space-y-3'
      }
    >
      {/* Compact Lounge Control Strip (slim pinned cinema bar in Theater Mode) */}
      <div
        className={
          theaterMode
            ? 'shrink-0 border-b border-white/10 bg-[#0A111D]/95 px-2.5 sm:px-4 py-1.5 flex items-center justify-between gap-2'
            : 'flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2'
        }
      >
        <div
          className={
            theaterMode
              ? 'flex-1 min-w-0 flex items-center gap-1.5 sm:gap-2 overflow-hidden'
              : 'grid grid-cols-2 sm:flex sm:flex-nowrap items-center gap-1.5 sm:gap-2 min-w-0'
          }
        >
          {/* Venue Selector */}
          <label className="sr-only" htmlFor="venue-select">
            {isZh ? '选择场馆' : 'Select venue'}
          </label>
          <select
            id="venue-select"
            value={venueId}
            onChange={(e) => switchTable(presetId, e.target.value as VenueId, guidedMode)}
            className={
              theaterMode
                ? 'club-select min-h-[36px] w-full min-w-0 sm:w-auto sm:max-w-[215px] rounded-xl bg-[#131E30] border border-white/15 px-2.5 sm:px-3 text-xs font-bold text-white cursor-pointer truncate'
                : 'club-select min-h-[36px] sm:min-h-[40px] w-full sm:w-auto sm:max-w-[210px] rounded-xl bg-[#131E30] border border-white/15 px-2.5 sm:px-3 text-xs sm:text-sm font-bold text-white cursor-pointer truncate'
            }
          >
            {VENUES.map((v) => (
              <option key={v.id} value={v.id}>
                {isZh ? v.nameZh : v.nameEn} ({v.blindsLabel})
              </option>
            ))}
          </select>

          {/* Format Selector */}
          <label className="sr-only" htmlFor="preset-select">
            {isZh ? '选择玩法模式' : 'Select game mode'}
          </label>
          <select
            id="preset-select"
            data-testid="preset-select"
            value={isCustomTableSize ? '__custom__' : presetId}
            onChange={(e) => {
              if (e.target.value === '__custom__') return;
              switchTable(e.target.value as PlayPresetId, venueId, false);
            }}
            className={
              theaterMode
                ? 'club-select hidden sm:inline-flex min-h-[36px] max-w-[205px] rounded-xl bg-[#131E30] border border-white/15 px-2.5 sm:px-3 text-xs font-semibold text-[#D6E3F4] cursor-pointer truncate'
                : 'club-select min-h-[36px] sm:min-h-[40px] w-full sm:w-auto sm:max-w-[205px] rounded-xl bg-[#131E30] border border-white/15 px-2.5 sm:px-3 text-xs sm:text-sm font-semibold text-[#D6E3F4] cursor-pointer truncate'
            }
          >
            {isCustomTableSize && <option value="__custom__">{customModeLabel}</option>}
            {PLAY_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {isZh ? p.titleZh : p.titleEn}
              </option>
            ))}
          </select>

          <span className="hidden lg:inline text-xs font-semibold text-[#9BAEC8] tabular-nums pl-1 whitespace-nowrap shrink-0">
            {isZh ? `第 ${table.handNumber} 手` : `Hand ${table.handNumber}`} · {streetLabel}
          </span>

          {theaterMode && activeMatch && (
            <span
              data-testid="theater-match-pill"
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-amber-400/15 border border-amber-300/35 text-[11px] font-bold text-amber-200 tabular-nums whitespace-nowrap shrink-0"
            >
              {activeMatch.kind === 'hu_freezeout'
                ? `${Math.round(heroSeat?.stackBb ?? 0)} vs ${Math.round(table.seats[1]?.stackBb ?? 0)} BB`
                : `${Math.min(activeMatch.targetHands ?? 50, activeMatch.handsPlayed)}/${activeMatch.targetHands ?? 50} · ${activeMatch.netBb >= 0 ? '+' : ''}${activeMatch.netBb.toFixed(1)} BB`}
            </span>
          )}
        </div>

        {/* Clean Right Utility Controls: 2D/3D, Settings, Theater, Fullscreen, 4-Color, Sound, Words */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* 2D-First / Optional 3D Toggle */}
          <div
            role="group"
            aria-label={isZh ? '牌桌视角切换' : 'Table view mode'}
            className="inline-flex shrink-0 rounded-xl bg-[#111B2B] border border-white/15 p-0.5"
          >
            <button
              type="button"
              data-testid="toggle-view-2d"
              onClick={() => onSetTableViewMode('2d')}
              aria-pressed={profile.tableViewMode === '2d'}
              className={`min-h-[34px] px-2 sm:px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                profile.tableViewMode === '2d'
                  ? 'bg-[#F2C45A] text-[#111622]'
                  : 'text-[#9BAEC8] hover:text-white'
              }`}
            >
              <Layers className={`w-3.5 h-3.5 ${theaterMode ? 'hidden sm:inline' : ''}`} aria-hidden="true" />
              <span>2D</span>
            </button>
            <button
              type="button"
              data-testid="toggle-view-3d"
              onClick={() => onSetTableViewMode('3d')}
              aria-pressed={profile.tableViewMode === '3d'}
              className={`min-h-[34px] px-2 sm:px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                profile.tableViewMode === '3d'
                  ? 'bg-[#F2C45A] text-[#111622]'
                  : 'text-[#9BAEC8] hover:text-white'
              }`}
            >
              <Box className={`w-3.5 h-3.5 ${theaterMode ? 'hidden sm:inline' : ''}`} aria-hidden="true" />
              <span>3D</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="open-table-settings"
            onClick={() => setSettingsOpen(true)}
            title={isZh ? '牌桌与电脑设置' : 'Table & bot settings'}
            aria-label={isZh ? '牌桌与电脑设置' : 'Table & bot settings'}
            className={`relative ${theaterMode ? 'min-h-[36px]' : 'min-h-[40px]'} px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              hasCustomSettings
                ? 'bg-[#F2C45A]/15 border-[#F2C45A]/50 text-[#F2C45A]'
                : 'bg-[#131E30] border-white/15 text-[#C7D5E8] hover:text-white hover:border-white/30'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">{isZh ? '设置' : 'Settings'}</span>
            {hasCustomSettings && (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[#F2C45A] shrink-0"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleFourColor}
            title={isZh ? '切换四色牌面' : 'Toggle 4-color deck'}
            aria-label={isZh ? '切换四色牌面' : 'Toggle 4-color deck'}
            className={`${theaterMode ? 'hidden sm:inline-flex min-h-[36px]' : 'inline-flex min-h-[40px]'} px-2.5 rounded-xl border text-xs font-semibold items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              profile.fourColorDeck
                ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-200'
                : 'bg-[#131E30] border-white/15 text-[#9BAEC8]'
            }`}
          >
            <Palette className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden xl:inline">{isZh ? '四色牌' : '4-Color'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={
              profile.soundEnabled
                ? isZh
                  ? '静音音效'
                  : 'Mute sound'
                : isZh
                ? '开启音效'
                : 'Enable sound'
            }
            className={`${theaterMode ? 'min-h-[36px] min-w-[36px]' : 'min-h-[40px] min-w-[40px]'} shrink-0 rounded-xl bg-[#131E30] border border-white/15 text-[#C7D5E8] hover:text-white inline-flex items-center justify-center cursor-pointer`}
          >
            {profile.soundEnabled ? (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-500" aria-hidden="true" />
            )}
          </button>

          {!theaterMode && (
            <button
              type="button"
              onClick={onOpenTerms}
              aria-label={isZh ? '术语速查' : 'Poker words glossary'}
              className="min-h-[40px] px-2.5 rounded-xl bg-[#131E30] border border-white/15 text-xs font-semibold text-amber-200 hover:border-amber-300/50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">{isZh ? '术语速查' : 'Words'}</span>
            </button>
          )}

          {theaterMode && canUseFullscreen && (
            <button
              type="button"
              data-testid="toggle-fullscreen-mode"
              onClick={handleToggleFullscreen}
              aria-pressed={isFullscreen}
              title={
                isFullscreen
                  ? isZh
                    ? '退出全屏'
                    : 'Exit fullscreen'
                  : isZh
                  ? '浏览器全屏'
                  : 'Browser fullscreen'
              }
              aria-label={
                isFullscreen
                  ? isZh
                    ? '退出全屏'
                    : 'Exit fullscreen'
                  : isZh
                  ? '浏览器全屏'
                  : 'Browser fullscreen'
              }
              className="hidden sm:inline-flex min-h-[36px] min-w-[36px] px-2.5 rounded-xl bg-[#131E30] border border-white/15 text-[#C7D5E8] hover:text-white hover:border-white/30 items-center justify-center gap-1 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              {isFullscreen ? (
                <Shrink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Expand className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden lg:inline">
                {isFullscreen ? (isZh ? '退出全屏' : 'Windowed') : isZh ? '全屏' : 'Fullscreen'}
              </span>
            </button>
          )}

          {/* Theater Mode Toggle (works seamlessly for both 2D and 3D; shortcut: T / Esc) */}
          <button
            type="button"
            data-testid="toggle-theater-mode"
            onClick={toggleTheaterMode}
            aria-pressed={theaterMode}
            title={
              theaterMode
                ? isZh
                  ? '退出大屏模式 (Esc)'
                  : 'Exit Theater Mode (Esc)'
                : isZh
                ? '大屏专注模式 (T)'
                : 'Theater Mode (T)'
            }
            aria-label={
              theaterMode
                ? isZh
                  ? '退出大屏模式'
                  : 'Exit Theater Mode'
                : isZh
                ? '进入大屏模式'
                : 'Enter Theater Mode'
            }
            className={`${theaterMode ? 'min-h-[36px]' : 'min-h-[40px]'} px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              theaterMode
                ? 'bg-[#F2C45A]/15 border-[#F2C45A]/55 text-[#F2C45A] hover:bg-[#F2C45A]/25'
                : 'bg-[#131E30] border-white/15 text-[#C7D5E8] hover:text-white hover:border-white/30'
            }`}
          >
            {theaterMode ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{isZh ? '退出大屏' : 'Exit'}</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">{isZh ? '大屏' : 'Theater'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Match Progress Strip (Standard Mode only so Theater Mode stays pixel-locked) */}
      {!theaterMode && activeMatch && (
        <MatchProgressBanner
          match={activeMatch}
          heroStackBb={heroSeat?.stackBb ?? 0}
          opponentStackBb={table.seats[1]?.stackBb ?? 0}
          onSwitchRatedLength={(nextRatedPreset) => switchTable(nextRatedPreset, venueId, false)}
          onOpenSummary={handleOpenMatchSummary}
        />
      )}

      {/* Main Table Stage: Atmospheric 2D by default, Optional 3D when toggled */}
      <div className={theaterMode ? 'flex-1 min-h-0 flex flex-col px-0 sm:px-3 pt-0 sm:pt-2' : ''}>
        {profile.tableViewMode === '3d' ? (
          <div
            className={
              theaterMode
                ? 'relative flex-1 min-h-0 w-full overflow-hidden sm:rounded-2xl sm:border sm:border-white/12 bg-[#0A111D]'
                : 'relative rounded-2xl overflow-hidden border border-white/12 bg-[#0A111D] h-[420px] sm:h-[500px]'
            }
          >
            <Suspense
              fallback={
                <div className="w-full h-full flex items-center justify-center text-sm text-[#9BAEC8]">
                  {isZh ? '正在加载 3D 牌桌…' : 'Loading 3D table…'}
                </div>
              }
            >
              <Studio3DTable
                board={table.rabbitHuntBoard ?? table.board}
                potBb={table.potBb}
                potText={bbToChips(table.potBb).toLocaleString()}
                streetLabel={streetLabel}
                seats={seats3D}
                venueId={venueId}
                fourColorDeck={profile.fourColorDeck}
                soundEnabled={profile.soundEnabled}
                onToggleSound={onToggleSound}
                showSoundToggle={false}
                fillParent
                isTheater={theaterMode}
                onFallbackTo2D={() => onSetTableViewMode('2d')}
              />
            </Suspense>
          </div>
        ) : (
          <Table2DStage
            venue={venue}
            seats={seatViews}
            board={table.rabbitHuntBoard ?? table.board}
            potChips={bbToChips(table.potBb)}
            phase={table.phase}
            fourColorDeck={profile.fourColorDeck}
            winnerBanner={winnerBanner}
            handNumber={table.handNumber}
            fillParent={theaterMode}
            onOpenTerms={onOpenTerms}
            onSelectBotSeat={(seatIdx) => {
              if (seatIdx === 0) return;
              const botId = botIds[(seatIdx - 1) % botIds.length];
              const bot = BOT_BY_ID[botId];
              if (bot) {
                setSelectedBot({ bot, stackChips: seatViews[seatIdx]?.stackChips ?? 0 });
              }
            }}
          />
        )}
      </div>

      {/* Pinned Action & Prompts Area (fixed-height bottom bar in Theater Mode so table/avatars never shift) */}
      <div
        className={
          theaterMode
            ? 'relative z-40 shrink-0 px-2 sm:px-4 py-2 bg-[#0A111D]/94 border-t border-white/10'
            : 'space-y-3'
        }
      >
        <div className={theaterMode ? 'relative max-w-[1140px] mx-auto' : 'space-y-3'}>
          {/* Run It Twice All-In Choice Prompt (overlays above dock in Theater so table never shifts) */}
          {table.awaitingRunItTwiceChoice && (
            <div
              data-testid="run-it-twice-prompt"
              className={`${
                theaterMode
                  ? 'absolute inset-x-0 bottom-[calc(100%+8px)] z-40 backdrop-blur-md bg-[#111B2B]/96 shadow-2xl'
                  : 'bg-[#111B2B] shadow-lg'
              } rounded-2xl border border-[#F2C45A]/45 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}
            >
              <div>
                <p className="text-sm font-bold text-[#F2C45A]">
                  {isZh ? '全下对决：是否发两次公共牌？' : 'All-In Showdown: Run It Twice?'}
                </p>
                <p className="text-xs text-[#C7D5E8]">
                  {isZh
                    ? '发两次将把底池平分两份，分别结算两套剩余公共牌。'
                    : 'Deal the remaining board cards twice and split the pot across both runouts.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleRunItTwiceDecision(false)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#18253A] hover:bg-[#223452] border border-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  {isZh ? '发一次' : 'Run Once'}
                </button>
                <button
                  type="button"
                  onClick={() => handleRunItTwiceDecision(true)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#F2C45A] hover:bg-[#f6d27a] text-xs font-bold text-[#111622] cursor-pointer"
                >
                  {isZh ? '发两次' : 'Run Twice'}
                </button>
              </div>
            </div>
          )}

          {/* Dual-Board Summary after Run It Twice settles (overlays above dock in Theater) */}
          {table.phase === 'SHOWDOWN' && table.runItTwiceBoards && (
            <div
              className={`${
                theaterMode
                  ? 'absolute inset-x-0 bottom-[calc(100%+8px)] z-40 backdrop-blur-md bg-[#111B2B]/96 shadow-2xl'
                  : 'bg-[#111B2B]'
              } rounded-2xl border border-white/12 px-4 py-3 flex flex-wrap items-center justify-between gap-3`}
            >
              {table.runItTwiceBoards.map((ritBoard, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#F2C45A]">
                    {isZh ? `第 ${idx + 1} 次` : `Board ${idx + 1}`}
                  </span>
                  <div className="flex items-center gap-1">
                    {ritBoard.map((c, ci) => (
                      <PokerCard
                        key={`${idx}-${c.rank}${c.suit}-${ci}`}
                        card={c}
                        size="xs"
                        fourColor={profile.fourColorDeck}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Optional Live "5 Guided Hands" Strip */}
          {guidedMode && (
            <GuidedHandsStrip
              handNumber={guidedHandIdx}
              fourColorDeck={profile.fourColorDeck}
              onSkip={() => setGuidedMode(false)}
            />
          )}

          {/* Anti-Anxiety Bottom Action Dock */}
          <TableActionDock
            isHeroTurn={isHeroTurn}
            isShowdown={table.phase === 'SHOWDOWN'}
            allInOrFoldOnly={preset.allInOrFold}
            canFold={legal.canFold}
            canCheck={legal.canCheck}
            canCall={!legal.canCheck && legal.callAmountBb > 0}
            callChips={callChips}
            leavesAfterCallChips={leavesAfterCallChips}
            canRaise={legal.canBetOrRaise}
            isBet={legal.isBet}
            minRaiseToChips={minRaiseToChips}
            maxRaiseToChips={maxRaiseToChips}
            potChips={bbToChips(table.potBb)}
            bigBlindChips={bbChips}
            onFold={handleHeroFold}
            onCheckOrCall={handleHeroCheckOrCall}
            onRaiseTo={handleHeroRaiseTo}
            onNextHand={handleNextHand}
            canRewind={!activeMatch && rewindStack.length > 0}
            onRewind={activeMatch ? undefined : handleRewind}
            onRabbitHunt={
              table.phase === 'SHOWDOWN' && table.board.length < 5 && !table.rabbitHuntBoard
                ? handleRabbitHunt
                : undefined
            }
            matchFinished={
              activeMatch?.finished
                ? {
                    kind: activeMatch.kind,
                    won: Boolean(activeMatch.won),
                    netBb: activeMatch.netBb,
                    bbPer100: computeMatchBbPer100(activeMatch.netBb, Math.max(1, activeMatch.handsPlayed)),
                    handsPlayed: activeMatch.handsPlayed,
                  }
                : null
            }
            onViewMatchSummary={handleOpenMatchSummary}
            onRestartMatch={handleRestartCup}
            cupFinished={
              !activeMatch && cupStatus.isSng && cupStatus.isFinished
                ? {
                    won: cupStatus.heroWon,
                    place: cupStatus.heroFinishPlace ?? cupStatus.totalSeats,
                    total: cupStatus.totalSeats,
                  }
                : null
            }
            onRestartCup={handleRestartCup}
            coachHint={coachHint}
            onRequestCoachHint={() => setCoachHint(buildPlainCoachHint(table, 0, locale))}
            handRecap={handRecap}
            inTheater={theaterMode}
            shortcutsDisabled={Boolean(
              settingsOpen || selectedBot || matchSummaryRecord || table.awaitingRunItTwiceChoice
            )}
          />
        </div>
      </div>

      <BotBioDialog
        bot={selectedBot?.bot ?? null}
        stackChips={selectedBot?.stackChips}
        onClose={() => setSelectedBot(null)}
      />

      <TableSettingsDialog
        open={settingsOpen}
        settings={arenaSettings}
        isCupFormat={isCupFormat}
        isFreezeoutFormat={isFreezeout}
        bigBlindChips={bbChips}
        onApply={handleApplyArenaSettings}
        onResetDefaults={() => defaultArenaSettings}
        onClose={() => setSettingsOpen(false)}
      />

      <MatchSummaryDialog
        record={matchSummaryRecord}
        onRematch={handleRestartCup}
        onOpenMyGame={onOpenMyGame}
        onClose={() => setMatchSummaryRecord(null)}
      />
    </div>
  );
}
