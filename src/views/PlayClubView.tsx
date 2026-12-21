import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Swords, Trophy } from 'lucide-react';
import {
  applyPlayerAction,
  computeBotThinkDelayMs,
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  getLegalActions,
  getSngBlindLevel,
  getSngTournamentStatus,
  isFreezeoutFormat,
  isSeatEliminated,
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
  VENUE_BY_ID,
  type BotCharacter,
  type BotId,
  type PlayPresetId,
  type VenueId,
} from '../data/botsAndVenues';
import {
  isDefaultOrFallbackNickname,
  loadSavedActiveTable,
  saveActiveTableSnapshot,
  type ClubProfileState,
  type PlayArenaSettings,
  type SavedActiveTableSnapshot,
  type SavedArenaSettings,
  type SavedTableResume,
} from '../store/useClubStore';
import { useLocale } from '../i18n/LocaleContext';
import {
  buildPlainCoachHint,
  buildPlainHandRecap,
  getLiveHandStrengthLabel,
} from '../utils/plainCoach';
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
import { playPokerSound, playTableEventSound } from '../utils/sound';
import { Table2DStage, type Table2DSeatView } from '../components/table/Table2DStage';
import { resolveTablePotDisplay } from '../components/table/potDisplay';
import { TableActionDock } from '../components/table/TableActionDock';
import { TableFloatingHeader } from '../components/table/TableFloatingHeader';
import { TableSwitcherSheet } from '../components/table/TableSwitcherSheet';
import { GuidedHandsStrip } from '../components/table/GuidedHandsStrip';
import { BotBioDialog } from '../components/table/BotBioDialog';
import { MatchProgressBanner } from '../components/table/MatchProgressBanner';
import { PokerCard } from '../components/ui/PokerCard';
import type { Seat3DSpec } from '../three/models';

const Studio3DTable = lazy(() =>
  import('../components/Studio3DTable').then((m) => ({ default: m.Studio3DTable }))
);
const TableSettingsDialog = lazy(() =>
  import('../components/table/TableSettingsDialog').then((m) => ({
    default: m.TableSettingsDialog,
  }))
);
const MatchSummaryDialog = lazy(() =>
  import('../components/table/MatchSummaryDialog').then((m) => ({
    default: m.MatchSummaryDialog,
  }))
);

export interface PlayClubViewProps {
  profile: ClubProfileState;
  initialPreset?: PlayPresetId;
  initialVenue?: VenueId;
  initialGuided?: boolean;
  onToggleFourColor: () => void;
  onToggleSound: () => void;
  onUpdateNickname?: (nickname: string) => void;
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
  onBackToLobby?: () => void;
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
  onUpdateNickname,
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
  onBackToLobby,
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
  const [switcherOpen, setSwitcherOpen] = useState<boolean>(false);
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
  const [selectedBot, setSelectedBot] = useState<{
    bot: BotCharacter;
    stackChips: number;
    eliminated?: boolean;
  } | null>(null);
  const canUseFullscreen =
    typeof document !== 'undefined' && Boolean(document.documentElement?.requestFullscreen);

  const handleToggleFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if Fullscreen API is blocked by browser sandbox
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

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
      if (
        document.querySelector('dialog[open]') ||
        settingsOpen ||
        switcherOpen ||
        selectedBot ||
        matchSummaryRecord
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'z') {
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
  }, [settingsOpen, switcherOpen, selectedBot, matchSummaryRecord]);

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
      playTableEventSound('card', {
        enabled: profile.soundEnabled,
        is3DManaged: profile.tableViewMode === '3d',
      });
    },
    [onSetActiveVenue, onSaveArenaSettings, onSyncPlayRoute, profile.soundEnabled, profile.tableViewMode, profile.guidedCompleted, profile.guidedHandsDone]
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
        playTableEventSound('card', {
          enabled: profile.soundEnabled,
          is3DManaged: profile.tableViewMode === '3d',
        });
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
        const is3D = profile.tableViewMode === '3d';
        if (botDecision.type === 'raise' || botDecision.type === 'call') {
          const actedSeat = next.seats[actingIdx];
          playTableEventSound(actedSeat?.allIn ? 'allin' : 'chip', {
            enabled: profile.soundEnabled,
            is3DManaged: is3D,
            chipCount: botDecision.type === 'raise' ? 3 : 2,
          });
        } else if (botDecision.type === 'check') {
          playTableEventSound('check', {
            enabled: profile.soundEnabled,
            is3DManaged: is3D,
          });
        } else if (botDecision.type === 'fold') {
          playTableEventSound('fold', {
            enabled: profile.soundEnabled,
            is3DManaged: is3D,
          });
        }
        return { ...prev, table: next };
      });
    });

    return () => {
      cancelled = true;
      if (cleanupTimer) cleanupTimer();
      sharedBotAiClient.cancelPending();
    };
  }, [table, presetId, venueId, arenaSettings.botDifficulty, arenaSettings.speed, profile.soundEnabled, profile.tableViewMode]);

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
    const isSplitPot = table.winnerSeatIndices.length > 1;

    playTableEventSound(isSplitPot ? 'split' : heroWon ? 'optimal' : 'mistake', {
      enabled: profile.soundEnabled,
      is3DManaged: profile.tableViewMode === '3d',
    });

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

  // 2D Hero turn attention chime + subtle mobile haptic (3D fires its own spatial ping inside PokerScene3D)
  const prevHeroTurn2DRef = useRef(false);
  useEffect(() => {
    const prev = prevHeroTurn2DRef.current;
    prevHeroTurn2DRef.current = isHeroTurn;
    if (isHeroTurn && !prev && profile.tableViewMode !== '3d') {
      playTableEventSound('turn', {
        enabled: profile.soundEnabled,
        is3DManaged: false,
      });
    }
  }, [isHeroTurn, profile.soundEnabled, profile.tableViewMode]);

  const handleHeroFold = () => {
    if (!isHeroTurn) return;
    setCoachHint(null);
    playTableEventSound('fold', {
      enabled: profile.soundEnabled,
      is3DManaged: profile.tableViewMode === '3d',
    });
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
    const isAllInCall = !legal.canCheck && heroSeat && legal.callAmountBb >= heroSeat.stackBb - 0.01;
    playTableEventSound(legal.canCheck ? 'check' : isAllInCall ? 'allin' : 'chip', {
      enabled: profile.soundEnabled,
      is3DManaged: profile.tableViewMode === '3d',
      chipCount: 2,
    });
    setSession((prev) => ({
      ...prev,
      table: applyPlayerAction(prev.table, 0, legal.canCheck ? 'check' : 'call'),
      rewindStack: [...prev.rewindStack.slice(-19), structuredClone(prev.table)],
    }));
  };

  const handleHeroRaiseTo = (totalChips: number) => {
    if (!isHeroTurn) return;
    setCoachHint(null);
    const totalBb = Math.max(
      legal.minTotalBetBb,
      Math.min(legal.maxTotalBetBb, totalChips / bbChips)
    );
    const isAllInRaise = totalBb >= legal.maxTotalBetBb - 0.01;
    playTableEventSound(isAllInRaise ? 'allin' : 'chip', {
      enabled: profile.soundEnabled,
      is3DManaged: profile.tableViewMode === '3d',
      chipCount: 3,
    });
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
    playTableEventSound('card', {
      enabled: profile.soundEnabled,
      is3DManaged: profile.tableViewMode === '3d',
    });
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
        ? isDefaultOrFallbackNickname(profile.nickname)
          ? isZh
            ? '你'
            : 'You'
          : profile.nickname
        : bot
        ? isZh
          ? bot.nameZh
          : bot.nameEn
        : seat.name;

      const eliminated = isSeatEliminated(table, seat);
      const hidePosition = eliminated && seat.cards === null;

      let statusTag: string | undefined;
      if (eliminated) {
        statusTag = isZh ? '已淘汰' : 'Eliminated';
      } else if (seat.folded) {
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

      const subtitleTag = hidePosition
        ? undefined
        : seat.position === 'SB'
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
        eliminated,
        allIn: seat.allIn,
        stackChips: bbToChips(seat.stackBb),
        streetBetChips: bbToChips(seat.streetBetBb),
        cards: seat.cards,
        revealCards: seat.isHero || (anyOpponentRevealed && !seat.folded),
        statusTag,
        subtitleTag,
        position: hidePosition ? undefined : seat.position,
      };
    });
  }, [table, botIds, profile.nickname, isZh, bbToChips]);

  const wonByFold =
    table.phase === 'SHOWDOWN' &&
    (table.winnerSpec?.type === 'uncontested' ||
      table.seats.filter((s) => !s.folded).length <= 1);

  const activeBoard = table.rabbitHuntBoard ?? table.board;

  const potDisplay = useMemo(() => {
    const isShowdown = table.phase === 'SHOWDOWN';
    const anyOpponentRevealed =
      isShowdown && table.seats.filter((s) => !s.folded).length >= 2;
    const eliminatedNames = cupStatus.isSng
      ? table.seats
          .filter(
            (s) =>
              s.stackBb <= 0 &&
              s.cards !== null &&
              !table.winnerSeatIndices.includes(s.seatIndex)
          )
          .map((s) => seatViews[s.seatIndex]?.name ?? '')
          .filter(Boolean)
      : [];

    return resolveTablePotDisplay({
      phase: table.phase,
      seats: table.seats.map((s) => ({
        seatIndex: s.seatIndex,
        name: seatViews[s.seatIndex]?.name ?? s.name,
        totalInvestedBb: s.totalInvestedBb,
        folded: s.folded,
        allIn: s.allIn,
        cards: s.cards,
        revealCards: s.isHero || (anyOpponentRevealed && !s.folded),
      })),
      board: activeBoard,
      potBb: table.potBb,
      winnerSeatIndices: table.winnerSeatIndices,
      winnerSpec: table.winnerSpec,
      wonByFold,
      locale,
      bbToChips,
      getSeatName: (seatIdx, fallback) => seatViews[seatIdx]?.name ?? fallback,
      eliminatedNames,
    });
  }, [table, seatViews, cupStatus.isSng, activeBoard, wonByFold, locale, bbToChips]);

  const seatViewsWithWinners: Table2DSeatView[] = useMemo(
    () =>
      seatViews.map((sv) => ({
        ...sv,
        winnerLabel: sv.isWinner ? potDisplay.winnerLabelBySeat.get(sv.seatIndex) : undefined,
      })),
    [seatViews, potDisplay.winnerLabelBySeat]
  );

  const winnerBanner = useMemo(() => {
    if (table.phase !== 'SHOWDOWN' || table.winnerSeatIndices.length === 0) return null;
    if (potDisplay.winnerBannerLines && potDisplay.winnerBannerLines.length > 0) return null;
    const names = table.winnerSeatIndices
      .map((i) => seatViews[i]?.name ?? '')
      .filter(Boolean)
      .join(' & ');
    const base = isZh ? `${names} 赢下底池` : `${names} won the pot`;
    if (!cupStatus.isSng) return base;
    const newlyEliminated = table.seats.filter(
      (s) =>
        s.stackBb <= 0 &&
        s.cards !== null &&
        !table.winnerSeatIndices.includes(s.seatIndex)
    );
    if (newlyEliminated.length === 0) return base;
    const outNames = newlyEliminated
      .map((s) => seatViews[s.seatIndex]?.name ?? '')
      .filter(Boolean)
      .join(' & ');
    if (!outNames) return base;
    return isZh ? `${base} · ${outNames} 已淘汰` : `${base} · ${outNames} eliminated`;
  }, [
    table.phase,
    table.winnerSeatIndices,
    table.seats,
    cupStatus.isSng,
    seatViews,
    isZh,
    potDisplay.winnerBannerLines,
  ]);

  const handRecap = useMemo(() => {
    if (table.phase !== 'SHOWDOWN') return null;
    return buildPlainHandRecap(table.heroAudits, table.winnerSeatIndices.includes(0), locale);
  }, [table.phase, table.heroAudits, table.winnerSeatIndices, locale]);

  // 3D adapter specs when optional 3D View is active
  const seats3D: Seat3DSpec[] = useMemo(
    () =>
      seatViewsWithWinners.map((sv) => ({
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
        eliminated: sv.eliminated,
        hidePosition: Boolean(sv.eliminated && !sv.cards),
        isHero: sv.isHero,
        isDealer: sv.isDealer,
        isActiveTurn: sv.isActiveTurn,
        isWinner: sv.isWinner,
        winnerLabel: sv.winnerLabel,
        isAllIn: sv.allIn,
        actionText: sv.statusTag,
        accentColor: sv.accentColor,
        roleLabel: sv.subtitleTag,
      })),
    [seatViewsWithWinners, table.seats]
  );

  const seatAvatars = useMemo(() => {
    const map: Record<number, BotId | 'hero' | 'friend'> = {};
    for (const sv of seatViews) {
      map[sv.seatIndex] = sv.avatarId;
    }
    return map;
  }, [seatViews]);

  const handleSelectBotSeat = useCallback(
    (seatIdx: number) => {
      if (seatIdx === 0) return;
      const botId = botIds[(seatIdx - 1) % botIds.length];
      const bot = BOT_BY_ID[botId];
      if (bot) {
        setSelectedBot({
          bot,
          stackChips: seatViews[seatIdx]?.stackChips ?? 0,
          eliminated: Boolean(seatViews[seatIdx]?.eliminated),
        });
      }
    },
    [botIds, seatViews]
  );

  const callChips = bbToChips(legal.callAmountBb);
  const heroStackChips = bbToChips(heroSeat?.stackBb ?? 0);
  const leavesAfterCallChips = Math.max(0, heroStackChips - callChips);
  const minRaiseToChips = Math.max(bbChips, bbToChips(legal.minTotalBetBb));
  const maxRaiseToChips = Math.max(minRaiseToChips, bbToChips(legal.maxTotalBetBb));

  const winningReasonLabel = potDisplay.winningReasonLabel;

  const heroHandLabel = useMemo(
    () => (heroSeat ? getLiveHandStrengthLabel(heroSeat.cards, activeBoard, locale) : null),
    [heroSeat, activeBoard, locale]
  );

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

  const modeTitleLabel = isCustomTableSize
    ? customModeLabel
    : isZh
      ? preset.titleZh
      : preset.titleEn;

  const switcherSubLabel = `${modeTitleLabel} · ${
    isZh ? `第 ${table.handNumber} 手` : `Hand ${table.handNumber}`
  } · ${streetLabel}`;

  const topSafeInsetPx = activeMatch ? 124 : 64;

  const matchCenterBadge = activeMatch ? (
    <button
      type="button"
      data-testid="table-match-pill"
      onClick={handleOpenMatchSummary}
      title={isZh ? '查看比赛进度与赛果' : 'View match progress & summary'}
      className="club-pill min-h-[36px] px-2.5 sm:px-3 rounded-xl inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#E7C787] hover:border-[#D9B36C]/60 font-mono tabular-nums whitespace-nowrap cursor-pointer transition-colors"
    >
      {activeMatch.kind === 'hu_freezeout' ? (
        <>
          <Swords className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
          <span>
            {Math.round(heroSeat?.stackBb ?? 0)} vs {Math.round(table.seats[1]?.stackBb ?? 0)} BB
          </span>
        </>
      ) : (
        <>
          <Flame className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
          <span>
            {Math.min(activeMatch.targetHands ?? 50, activeMatch.handsPlayed)}/
            {activeMatch.targetHands ?? 50}
            {' · '}
            {activeMatch.netBb >= 0 ? '+' : ''}
            {activeMatch.netBb.toFixed(1)} BB
          </span>
        </>
      )}
    </button>
  ) : undefined;

  const cupCenterBadge = (() => {
    if (activeMatch || !cupStatus.isSng) return undefined;
    const sngBlindLevel = getSngBlindLevel(
      Math.max(1, table.handNumber),
      table.config.arenaFormat
    );
    const eliminatedCount = Math.max(0, cupStatus.totalSeats - cupStatus.aliveCount);
    const activeSbChips = Math.max(
      1,
      bbToChips(Math.round((table.config.sbBb ?? 0.5) * sngBlindLevel.multiplier * 100) / 100)
    );
    const activeBbChips = Math.max(1, bbToChips(sngBlindLevel.multiplier));
    return (
      <div
        data-testid="table-cup-pill"
        role="status"
        aria-live="polite"
        title={
          isZh
            ? `杯赛进度：剩余 ${cupStatus.aliveCount}/${cupStatus.totalSeats} 人 · 淘汰 ${eliminatedCount} 人 · Lv.${sngBlindLevel.level} 盲注 ${activeSbChips}/${activeBbChips}`
            : `Cup status: ${cupStatus.aliveCount}/${cupStatus.totalSeats} remaining · ${eliminatedCount} out · Level ${sngBlindLevel.level} blinds ${activeSbChips}/${activeBbChips}`
        }
        className="club-pill min-h-[36px] px-2.5 sm:px-3 rounded-xl inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#E7C787] font-mono tabular-nums whitespace-nowrap"
      >
        <Trophy className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
        <span>
          <span className="hidden sm:inline font-sans">{isZh ? '剩余 ' : ''}</span>
          {cupStatus.aliveCount}/{cupStatus.totalSeats}
          <span className="hidden sm:inline font-sans">{isZh ? ' 人' : ' Left'}</span>
        </span>
        {eliminatedCount > 0 && (
          <span className="hidden md:inline-flex items-center gap-1 text-[#FDA4AF] font-sans">
            <span aria-hidden="true" className="text-[#D9B36C]/45">
              ·
            </span>
            <span>{isZh ? `${eliminatedCount} 淘汰` : `${eliminatedCount} Out`}</span>
          </span>
        )}
        <span className="hidden sm:inline-flex items-center gap-1 text-[#B8ABA0]">
          <span aria-hidden="true" className="text-[#D9B36C]/45">
            ·
          </span>
          <span>
            Lv.{sngBlindLevel.level}
            <span className="hidden lg:inline">
              {' '}
              {activeSbChips}/{activeBbChips}
            </span>
          </span>
        </span>
      </div>
    );
  })();

  const hasDockOverlay =
    Boolean(table.awaitingRunItTwiceChoice) ||
    Boolean(table.phase === 'SHOWDOWN' && table.runItTwiceBoards) ||
    guidedMode;

  return (
    <div
      data-testid="play-table-viewport"
      className="h-[100dvh] bg-[#0D0B0A] flex flex-col overflow-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
    >
      {/* Full-Bleed Table Stage with Floating Corner Controls */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        <div className="absolute top-0 inset-x-0 z-30 pointer-events-none">
          <TableFloatingHeader
            onBackToLobby={onBackToLobby}
            switcherLabel={isZh ? venue.nameZh : venue.nameEn}
            switcherSubLabel={switcherSubLabel}
            onOpenSwitcher={() => setSwitcherOpen(true)}
            tableViewMode={profile.tableViewMode}
            onSetTableViewMode={onSetTableViewMode}
            onOpenSettings={() => setSettingsOpen(true)}
            hasCustomSettings={hasCustomSettings}
            soundEnabled={profile.soundEnabled}
            onToggleSound={onToggleSound}
            fourColorDeck={profile.fourColorDeck}
            onToggleFourColor={onToggleFourColor}
            onOpenTerms={onOpenTerms}
            canUseFullscreen={canUseFullscreen}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
            centerBadge={matchCenterBadge ?? cupCenterBadge}
          />
        </div>

        {/* Live Match Progress Overlay (only for Freezeout / Rated Cash; never pushes viewport into scroll) */}
        {activeMatch && (
          <div className="absolute top-[56px] sm:top-[60px] inset-x-2 sm:inset-x-4 z-25 pointer-events-none">
            <div className="max-w-[960px] mx-auto pointer-events-auto">
              <MatchProgressBanner
                match={activeMatch}
                heroStackBb={heroSeat?.stackBb ?? 0}
                opponentStackBb={table.seats[1]?.stackBb ?? 0}
                onSwitchRatedLength={(nextRatedPreset) => switchTable(nextRatedPreset, venueId, false)}
                onOpenSummary={handleOpenMatchSummary}
              />
            </div>
          </div>
        )}

        {/* Active Stage: 2D Velvet Salon or 3D Hybrid WebGL Stage */}
        {profile.tableViewMode === '3d' ? (
          <div className="relative w-full h-full min-h-0 overflow-hidden bg-[#0D0B0A]">
            <Suspense
              fallback={
                <div className="w-full h-full flex items-center justify-center text-sm text-[#B8ABA0]">
                  {isZh ? '正在加载 3D 牌桌…' : 'Loading 3D table…'}
                </div>
              }
            >
              <Studio3DTable
                board={activeBoard}
                potBb={table.potBb}
                potText={bbToChips(table.potBb).toLocaleString()}
                potPills={potDisplay.potPills}
                streetLabel={streetLabel}
                seats={seats3D}
                venueId={venueId}
                fourColorDeck={profile.fourColorDeck}
                soundEnabled={profile.soundEnabled}
                onToggleSound={onToggleSound}
                showSoundToggle={false}
                fillParent
                topSafeInsetPx={topSafeInsetPx}
                bottomSafeInsetPx={24}
                winnerBanner={winnerBanner}
                winnerBannerLines={potDisplay.winnerBannerLines}
                winningReasonLabel={winningReasonLabel}
                heroHandLabel={heroHandLabel}
                phase={table.phase}
                onSelectBotSeat={handleSelectBotSeat}
                seatAvatars={seatAvatars}
                onFallbackTo2D={() => onSetTableViewMode('2d')}
              />
            </Suspense>
          </div>
        ) : (
          <Table2DStage
            venue={venue}
            seats={seatViewsWithWinners}
            board={activeBoard}
            potChips={bbToChips(table.potBb)}
            potPills={potDisplay.potPills}
            phase={table.phase}
            fourColorDeck={profile.fourColorDeck}
            winnerBanner={winnerBanner}
            winnerBannerLines={potDisplay.winnerBannerLines}
            winningReasonLabel={winningReasonLabel}
            handNumber={table.handNumber}
            fillParent
            topSafeInsetPx={topSafeInsetPx}
            onOpenTerms={onOpenTerms}
            onSelectBotSeat={handleSelectBotSeat}
          />
        )}
      </div>

      {/* Pinned Bottom Action Region */}
      <div className="relative z-40 shrink-0 px-2 sm:px-4 pt-1 pb-2 bg-gradient-to-t from-[#0D0B0A] via-[#0D0B0A]/94 to-transparent">
        <div className="relative max-w-[1140px] mx-auto">
          {/* Floating Overlays above Dock (never push viewport into vertical scroll) */}
          {hasDockOverlay && (
            <div className="absolute inset-x-0 bottom-[calc(100%+8px)] z-40 space-y-2">
              {table.awaitingRunItTwiceChoice && (
                <div
                  data-testid="run-it-twice-prompt"
                  className="club-panel backdrop-blur-md bg-[#161210]/96 rounded-2xl border border-[#D9B36C]/45 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-[0_18px_44px_rgba(4,2,2,0.82)]"
                >
                  <div>
                    <p className="text-sm font-bold text-[#E7C787]">
                      {isZh ? '全下对决：是否发两次公共牌？' : 'All-In Showdown: Run It Twice?'}
                    </p>
                    <p className="text-xs text-[#B8ABA0]">
                      {isZh
                        ? '发两次将把底池平分两份，分别结算两套剩余公共牌。'
                        : 'Deal the remaining board cards twice and split the pot across both runouts.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRunItTwiceDecision(false)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/25 text-xs font-semibold text-[#F5EFE6] cursor-pointer transition-colors"
                    >
                      {isZh ? '发一次' : 'Run Once'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRunItTwiceDecision(true)}
                      className="min-h-[40px] px-4 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-xs font-bold text-[#14100C] cursor-pointer transition-colors"
                    >
                      {isZh ? '发两次' : 'Run Twice'}
                    </button>
                  </div>
                </div>
              )}

              {table.phase === 'SHOWDOWN' && table.runItTwiceBoards && (
                <div className="club-panel backdrop-blur-md bg-[#161210]/96 rounded-2xl border border-[#D9B36C]/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_18px_44px_rgba(4,2,2,0.82)]">
                  {table.runItTwiceBoards.map((ritBoard, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#E7C787]">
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

              {guidedMode && (
                <GuidedHandsStrip
                  handNumber={guidedHandIdx}
                  fourColorDeck={profile.fourColorDeck}
                  onSkip={() => setGuidedMode(false)}
                />
              )}
            </div>
          )}

          {/* Sculpted Club Bottom Action Dock */}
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
            soundEnabled={profile.soundEnabled}
            coachHint={coachHint}
            onRequestCoachHint={() => setCoachHint(buildPlainCoachHint(table, 0, locale))}
            handRecap={handRecap}
            inTheater
            shortcutsDisabled={Boolean(table.awaitingRunItTwiceChoice) || switcherOpen}
          />
        </div>
      </div>

      <TableSwitcherSheet
        open={switcherOpen}
        venueId={venueId}
        presetId={presetId}
        isCustomTableSize={isCustomTableSize}
        customModeLabel={customModeLabel}
        onSelectVenue={(v) => switchTable(presetId, v, guidedMode)}
        onSelectPreset={(p) => switchTable(p, venueId, false)}
        onClose={() => setSwitcherOpen(false)}
      />

      <BotBioDialog
        bot={selectedBot?.bot ?? null}
        stackChips={selectedBot?.stackChips}
        eliminated={selectedBot?.eliminated}
        onClose={() => setSelectedBot(null)}
      />

      {settingsOpen && (
        <Suspense fallback={null}>
          <TableSettingsDialog
            open={settingsOpen}
            settings={arenaSettings}
            isCupFormat={isCupFormat}
            isFreezeoutFormat={isFreezeout}
            bigBlindChips={bbChips}
            fourColorDeck={profile.fourColorDeck}
            onToggleFourColor={onToggleFourColor}
            soundEnabled={profile.soundEnabled}
            onToggleSound={onToggleSound}
            nickname={isDefaultOrFallbackNickname(profile.nickname) ? '' : profile.nickname}
            onUpdateNickname={onUpdateNickname}
            onOpenTerms={onOpenTerms}
            onApply={handleApplyArenaSettings}
            onResetDefaults={() => defaultArenaSettings}
            onClose={() => setSettingsOpen(false)}
          />
        </Suspense>
      )}

      {matchSummaryRecord && (
        <Suspense fallback={null}>
          <MatchSummaryDialog
            record={matchSummaryRecord}
            onRematch={handleRestartCup}
            onOpenMyGame={onOpenMyGame}
            onClose={() => setMatchSummaryRecord(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
