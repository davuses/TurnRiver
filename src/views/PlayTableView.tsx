import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GitBranch, Sparkles, Trophy, X } from 'lucide-react';
import type { Card, CoachMode, DrillAttemptRecord, UserPreferences } from '../poker/types';
import { inferHeroTendencies } from '../poker/botAi';
import {
  applyPlayerAction,
  buildPresetConfig,
  chooseBotAction,
  computeBotThinkDelayMs,
  computeEffectivePotOdds,
  computeHudDisplay,
  createEmptyHudStats,
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  getLegalActions,
  getSngTournamentStatus,
  isSngFormat,
  rebuyHeroTo100,
  resizeConfigArchetypes,
  resolveRunItTwice,
  revealRabbitHunt,
  roundBb,
  settleAndStartNewHand,
  startNewHand,
  toggleHeroShowHand,
  type ArenaConfig,
  type ArenaFormat,
  type ArenaSize,
  type HeroStreetAudit,
  type PokerTableState,
  type SeatHudStats,
  type TableActionLogItem,
  type TablePhase,
  type TableSeat,
} from '../poker/tableEngine';
import {
  cardKey,
  createDeck,
  describeHeroHand,
  evaluateHand,
  shuffleDeck,
} from '../poker/evaluator';
import {
  ARENA_CHALLENGES,
  evaluateChallengeProgress,
  type ArenaChallengeSpec,
} from '../poker/arenaChallenges';
import { exportHandToPokerStarsText } from '../poker/handHistoryExport';
import {
  formatChips,
  formatSignedChips,
  getCashStakes,
  snapRaiseBb,
  type ChipDisplayConfig,
  type ChipDisplayUnit,
} from '../poker/currency';
import {
  EMPTY_OPPONENT_NOTE,
  useArenaSessionStore,
  type HeroArenaLifetime,
} from '../store/useArenaSessionStore';
import { PokerTableOval, type TableSeatDisplay } from '../components/PokerTableOval';
const Studio3DTable = lazy(() =>
  import('../components/Studio3DTable').then((m) => ({ default: m.Studio3DTable }))
);
import {
  ArenaMatchSetupSheet,
  type MatchSetupTab,
} from '../components/arena/ArenaMatchSetupSheet';
import { ArenaPreferencesSheet } from '../components/arena/ArenaPreferencesSheet';
import { type SessionChallengeItem } from '../components/arena/SessionGraphSvg';
import { PlayerNotePopover } from '../components/arena/PlayerNotePopover';
import { ReplayConsole } from '../components/arena/ReplayConsole';
import {
  AGGRESSIVE_ACTION_KINDS,
  applyAutoTopUp,
  ARCHETYPE_SHORT,
  ARCHETYPE_SHORT_ZH,
  ARENA_VIEW_MODE_KEY,
  categoryToStamp,
  downloadTextFile,
  loadInitialViewMode,
  loadReplayHistory,
  loadSavedLiveTable,
  mapActionKindTo3D,
  REPLAY_HISTORY_LIMIT,
  REPLAY_STREETS,
  ROOKIE_GUIDE_STEPS,
  saveLiveTable,
  saveReplayHistory,
  snapshotSeat,
  SUIT_GLYPH,
  type HandReplayFrame,
  type HandReplayRecord,
} from '../components/arena/arenaHelpers';
import { ArenaActionConsole } from '../components/arena/ArenaActionConsole';
import {
  ArenaAnalyticsPanel,
  type ArenaRightTab,
} from '../components/arena/ArenaAnalyticsPanel';
import { ArenaStageHeader } from '../components/arena/ArenaStageHeader';
import { FreeFoldConfirmModal } from '../components/arena/FreeFoldConfirmModal';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';
import { playPokerSound } from '../utils/sound';
import { sharedCasinoSoundEngine } from '../three/soundEngine';
import { useLocale } from '../i18n/LocaleContext';
import {
  translateArchetype,
  translateStreetLabel,
  type TranslationKey,
} from '../i18n/translations';
import {
  formatArenaAction,
  formatSeatDisplayName,
  formatWinnerSummary,
} from '../i18n/drillContentZh';
import type { Seat3DSpec } from '../three/models';

export type { HandReplayFrame, HandReplayRecord };

interface PlayTableViewProps {
  prefs: UserPreferences;
  startRookieGuide?: boolean;
  startArenaFormat?: ArenaFormat;
  onDismissRookieGuide?: () => void;
  onConsumeStartFormat?: () => void;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onRecordAttempt: (attempt: Omit<DrillAttemptRecord, 'id' | 'timestamp'>) => void;
  onOpenMathLab?: () => void;
  onNavigateDrill?: (module: 'preflop' | 'postflop' | 'math') => void;
}

export function PlayTableView({
  prefs,
  startRookieGuide = false,
  startArenaFormat,
  onDismissRookieGuide,
  onConsumeStartFormat,
  onUpdatePrefs,
  onRecordAttempt,
  onOpenMathLab,
  onNavigateDrill,
}: PlayTableViewProps) {
  const { locale, t } = useLocale();
  const [rookieBannerOpen, setRookieBannerOpen] = useState<boolean>(startRookieGuide);
  const [mathTutorEnabled, setMathTutorEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('turnriver_arena_math_tutor_v1') === '1';
    } catch {
      return false;
    }
  });
  const toggleMathTutor = () => {
    setMathTutorEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('turnriver_arena_math_tutor_v1', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };
  const chipDisplay: ChipDisplayConfig = useMemo(
    () => ({
      unit: prefs.chipDisplayUnit ?? 'bb',
      stakesId: prefs.cashStakesId ?? 'nl200',
    }),
    [prefs.chipDisplayUnit, prefs.cashStakesId]
  );
  const activeStakes = getCashStakes(chipDisplay.stakesId);
  const autoTopUp = Boolean(prefs.autoTopUp);

  const buildFormatConfig = useCallback(
    (fmt: ArenaFormat, base: ArenaConfig): ArenaConfig => {
      if (fmt === 'sng_turbo_3') {
        return {
          ...base,
          arenaFormat: 'sng_turbo_3',
          tableSize: 3,
          startingStackBb: 50,
          botArchetypes: resizeConfigArchetypes(base.botArchetypes, 3),
          heroPositionLock: 'ROTATE',
          straddleEnabled: false,
        };
      }
      if (fmt === 'sng_6max') {
        return {
          ...base,
          arenaFormat: 'sng_6max',
          tableSize: 6,
          startingStackBb: 100,
          botArchetypes: resizeConfigArchetypes(base.botArchetypes, 6),
          heroPositionLock: 'ROTATE',
          straddleEnabled: false,
        };
      }
      const cashBase = buildPresetConfig('mixed', {
        ...base,
        arenaFormat: 'cash',
      });
      return {
        ...cashBase,
        arenaFormat: 'cash',
      };
    },
    []
  );

  const [table, setTable] = useState<PokerTableState>(() => {
    const initialUnit = prefs.chipDisplayUnit ?? 'bb';
    const initialSbBb =
      initialUnit === 'usd' ? getCashStakes(prefs.cashStakesId).sbBb : 0.5;
    if (startArenaFormat) {
      const fmtCfg = buildFormatConfig(startArenaFormat, {
        ...DEFAULT_ARENA_CONFIG,
        sbBb: initialSbBb,
      });
      return startNewHand(createTableFromConfig(fmtCfg));
    }
    if (!startRookieGuide) {
      const saved = loadSavedLiveTable();
      if (saved) return saved;
    }
    const baseCfg = startRookieGuide
      ? buildPresetConfig('microstakes', { ...DEFAULT_ARENA_CONFIG, sbBb: initialSbBb })
      : { ...DEFAULT_ARENA_CONFIG, sbBb: initialSbBb };
    return startNewHand(createTableFromConfig(baseCfg));
  });

  // Persist live ongoing hand, hole cards, board, stacks & config across tab switches and reloads
  useEffect(() => {
    saveLiveTable(table);
  }, [table]);

  useEffect(() => {
    if (startArenaFormat) {
      onConsumeStartFormat?.();
    }
  }, [startArenaFormat, onConsumeStartFormat]);

  useEffect(() => {
    if (startRookieGuide) {
      setRookieBannerOpen(true);
      if ((prefs.coachMode ?? 'after_hand') === 'off') {
        onUpdatePrefs({ coachMode: 'live' });
      }
    }
  }, [startRookieGuide, prefs.coachMode, onUpdatePrefs]);
  const arenaStore = useArenaSessionStore();
  const coachMode: CoachMode = prefs.coachMode ?? 'after_hand';
  const rngEnabled = Boolean(prefs.rngEnabled);

  const [flashbackTable, setFlashbackTable] = useState<PokerTableState | null>(null);
  const [raiseAmount, setRaiseAmount] = useState<number>(2.5);
  const [viewMode, setViewModeState] = useState<'2d' | '3d'>(loadInitialViewMode);
  const setViewMode = useCallback((next: '2d' | '3d') => {
    setViewModeState(next);
    try {
      window.localStorage.setItem(ARENA_VIEW_MODE_KEY, next);
    } catch {
      // Ignore storage quota errors
    }
  }, []);
  const [theaterMode, setTheaterMode] = useState<boolean>(false);
  const [theaterHudOpen, setTheaterHudOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [setupOpen, setSetupOpen] = useState<boolean>(false);
  const [setupTab, setSetupTab] = useState<MatchSetupTab>('format');
  const [prefsOpen, setPrefsOpen] = useState<boolean>(false);
  const [confirmFreeFoldOpen, setConfirmFreeFoldOpen] = useState<boolean>(false);

  const openMatchSetup = useCallback((tab: MatchSetupTab = 'format') => {
    setPrefsOpen(false);
    setSetupTab(tab);
    setSetupOpen(true);
  }, []);

  const openPreferences = useCallback(() => {
    setSetupOpen(false);
    setPrefsOpen(true);
  }, []);
  const [isMobileTheaterViewport, setIsMobileTheaterViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const theaterHudDrawerRef = useRef<HTMLElement | null>(null);
  const closeTheaterHudBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = () => setIsMobileTheaterViewport(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const [rightTab, setRightTab] = useState<ArenaRightTab>('hud');
  const [replayHistory, setReplayHistory] = useState<HandReplayRecord[]>(loadReplayHistory);
  const [replayRecord, setReplayRecord] = useState<HandReplayRecord | null>(null);
  const [replayStep, setReplayStep] = useState<number>(0);
  const [preAction, setPreAction] = useState<'none' | 'check_fold' | 'auto_check'>('none');
  const [rngRoll, setRngRoll] = useState<number>(() => Math.floor(Math.random() * 100) + 1);
  const [preHeroState, setPreHeroState] = useState<PokerTableState | null>(null);
  const [liveCoachAlert, setLiveCoachAlert] = useState<HeroStreetAudit | null>(null);
  const [inspectedSeatIndex, setInspectedSeatIndex] = useState<number | null>(null);
  const [sessionAuditStats, setSessionAuditStats] = useState<{ sum: number; count: number }>({
    sum: 0,
    count: 0,
  });

  const isFlashback = flashbackTable !== null;
  const activeTable = flashbackTable ?? table;

  const captureRef = useRef<{
    hand: number;
    frames: HandReplayFrame[];
    startStackBb: number;
    saved: boolean;
  }>({
    hand: table.handNumber,
    frames: [],
    startStackBb: roundBb((table.seats[0]?.stackBb ?? 100) + (table.seats[0]?.totalInvestedBb ?? 0)),
    saved: table.phase === 'SHOWDOWN',
  });
  const handAccountingRef = useRef<{
    handNumber: number;
    startStackBb: number;
    startHeroStats: SeatHudStats;
    settledHandNumber: number;
  }>({
    handNumber: table.handNumber,
    startStackBb: roundBb((table.seats[0]?.stackBb ?? 100) + (table.seats[0]?.totalInvestedBb ?? 0)),
    startHeroStats: table.seats[0]?.stats ? { ...table.seats[0].stats } : createEmptyHudStats(),
    settledHandNumber: table.phase === 'SHOWDOWN' ? table.handNumber : Math.max(0, table.handNumber - 1),
  });
  const tableRef = useRef<PokerTableState>(table);
  tableRef.current = table;
  const flashbackTableRef = useRef<PokerTableState | null>(flashbackTable);
  flashbackTableRef.current = flashbackTable;
  const activeTableRef = useRef<PokerTableState>(activeTable);
  activeTableRef.current = activeTable;
  const autoTopUpRef = useRef<boolean>(autoTopUp);
  autoTopUpRef.current = autoTopUp;
  const arenaRootRef = useRef<HTMLDivElement | null>(null);
  const loggedHandRef = useRef<number>(table.phase === 'SHOWDOWN' ? table.handNumber : 0);

  const updateActiveTable = useCallback(
    (updater: (curr: PokerTableState) => PokerTableState) => {
      if (flashbackTableRef.current !== null) {
        setFlashbackTable((curr) => (curr ? updater(curr) : curr));
      } else {
        setTable(updater);
      }
    },
    []
  );

  const recordLiveHandSettlement = useCallback(
    (curr: PokerTableState, startStackBb: number, startStats: SeatHudStats) => {
      const hero = curr.seats[0];
      if (!hero) return;
      const deltaBb = roundBb(hero.stackBb - startStackBb);
      const endStats = hero.stats;
      const heroSeatDelta: Partial<HeroArenaLifetime> = {
        hands: 1,
        vpipHands: Math.max(0, endStats.vpipHands - startStats.vpipHands),
        pfrHands: Math.max(0, endStats.pfrHands - startStats.pfrHands),
        threeBetHands: Math.max(0, endStats.threeBetHands - startStats.threeBetHands),
        threeBetOpps: Math.max(0, endStats.threeBetOpps - startStats.threeBetOpps),
        cbetHands: Math.max(0, endStats.cbetHands - startStats.cbetHands),
        cbetOpps: Math.max(0, endStats.cbetOpps - startStats.cbetOpps),
        sawFlopHands: Math.max(0, endStats.sawFlopHands - startStats.sawFlopHands),
        wtsdHands: Math.max(0, endStats.wtsdHands - startStats.wtsdHands),
        postflopAggActs: Math.max(0, endStats.postflopAggActs - startStats.postflopAggActs),
        postflopCalls: Math.max(0, endStats.postflopCalls - startStats.postflopCalls),
      };
      arenaStore.recordHandOutcome({
        handNumber: curr.handNumber,
        netBb: deltaBb,
        heroSeatDelta,
      });
      if (!hero.folded && hero.cards && curr.board.length === 5) {
        const evalRes = evaluateHand([...hero.cards, ...curr.board]);
        arenaStore.recordHandStamp(categoryToStamp(evalRes.category, evalRes.tiebreakers));
      }
      const isSngFmt =
        curr.config.arenaFormat === 'sng_turbo_3' || curr.config.arenaFormat === 'sng_6max';
      if (isSngFmt) {
        const alive = curr.seats.filter((s) => s.stackBb > 0);
        if (hero.stackBb <= 0) {
          arenaStore.recordSngResult(false);
        } else if (alive.length === 1 && alive[0].isHero) {
          arenaStore.recordSngResult(true);
        }
      }
      if (curr.heroAudits.length > 0) {
        const addedSum = curr.heroAudits.reduce((s, a) => s + a.accuracyScore, 0);
        setSessionAuditStats((prev) => ({
          sum: prev.sum + addedSum,
          count: prev.count + curr.heroAudits.length,
        }));
      }
    },
    [arenaStore]
  );

  const handleToggleTheater = useCallback(() => {
    setTheaterMode((prev) => {
      const next = !prev;
      if (next) {
        setTheaterHudOpen(typeof window !== 'undefined' && window.innerWidth >= 1280);
      }
      if (!next && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      return next;
    });
  }, []);

  // Track native Fullscreen API state and allow Escape to toggle (enter/exit) Theater Mode cleanly
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.repeat || e.defaultPrevented) return;
      if (
        setupOpen ||
        prefsOpen ||
        inspectedSeatIndex !== null ||
        confirmFreeFoldOpen ||
        Boolean(document.querySelector('dialog[open]'))
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      handleToggleTheater();
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [setupOpen, prefsOpen, inspectedSeatIndex, confirmFreeFoldOpen, handleToggleTheater]);

  const handleToggleFullscreen = async () => {
    const openDockedHud = typeof window !== 'undefined' && window.innerWidth >= 1280;
    try {
      if (!document.fullscreenElement) {
        setTheaterMode(true);
        setTheaterHudOpen(openDockedHud);
        const targetEl = arenaRootRef.current ?? document.documentElement;
        if (targetEl.requestFullscreen) {
          await targetEl.requestFullscreen();
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Iframe environments may block native Fullscreen API; Theater Mode still expands to 100% viewport cleanly
      setTheaterMode(true);
      setTheaterHudOpen(openDockedHud);
    }
  };

  const heroSeat = activeTable.seats[0];
  const isHeroTurn =
    replayRecord === null &&
    !activeTable.awaitingRunItTwiceChoice &&
    activeTable.phase !== 'IDLE' &&
    activeTable.phase !== 'SHOWDOWN' &&
    activeTable.actingSeatIndex === 0;
  const legal = getLegalActions(activeTable, 0);
  const botSpeed = activeTable.config.speed ?? 'normal';
  const is3DActive = viewMode === '3d';
  const prevStreetKeyRef = useRef<string>('');

  // Evaluate Arena Challenges continuously and persist newly completed challenges
  const correctBlindReads = useMemo(
    () => Object.values(arenaStore.opponentNotes).filter((n) => n.blindReadCorrect).length,
    [arenaStore.opponentNotes]
  );

  const sessionChallenges: SessionChallengeItem[] = useMemo(() => {
    const avgAccuracyPct =
      sessionAuditStats.count > 0
        ? Math.round(sessionAuditStats.sum / sessionAuditStats.count)
        : 0;
    const input = {
      sessionNetBb: arenaStore.sessionNetBb,
      sessionHands: arenaStore.sessionHands,
      avgAccuracyPct,
      correctBlindReads,
      poolPreset: table.config.poolPreset,
      tableSize: table.config.tableSize,
      blindReadMode: table.config.blindReadMode,
    };
    return ARENA_CHALLENGES.map((spec) => {
      const progress = evaluateChallengeProgress(spec, input);
      const alreadyDone = arenaStore.completedChallengeIds.includes(spec.id);
      return {
        spec,
        current: alreadyDone ? Math.max(progress.current, progress.target) : progress.current,
        target: progress.target,
        completed: alreadyDone || progress.completed,
      };
    });
  }, [
    arenaStore.sessionNetBb,
    arenaStore.sessionHands,
    arenaStore.completedChallengeIds,
    sessionAuditStats,
    correctBlindReads,
    table.config.poolPreset,
    table.config.tableSize,
    table.config.blindReadMode,
  ]);

  useEffect(() => {
    for (const item of sessionChallenges) {
      if (item.completed && !arenaStore.completedChallengeIds.includes(item.spec.id)) {
        arenaStore.markChallengeCompleted(item.spec.id);
      }
    }
  }, [sessionChallenges, arenaStore]);

  // Honest session P&L & Hero HUD accounting on live table (skipped during Flashback)
  useEffect(() => {
    if (isFlashback || table.phase === 'IDLE') return;
    const acc = handAccountingRef.current;
    if (acc.handNumber !== table.handNumber) {
      acc.handNumber = table.handNumber;
      acc.startStackBb = roundBb(table.seats[0].stackBb + table.seats[0].totalInvestedBb);
      acc.startHeroStats = { ...table.seats[0].stats };
    }
    if (
      table.phase === 'SHOWDOWN' &&
      acc.settledHandNumber < table.handNumber &&
      liveCoachAlert === null
    ) {
      acc.settledHandNumber = table.handNumber;
      recordLiveHandSettlement(table, acc.startStackBb, acc.startHeroStats);
    }
  }, [
    isFlashback,
    table,
    liveCoachAlert,
    recordLiveHandSettlement,
  ]);

  const advanceToNextHand = () => {
    setPreAction('none');
    setLiveCoachAlert(null);
    setPreHeroState(null);

    if (flashbackTableRef.current !== null) {
      setFlashbackTable((prev) =>
        prev ? applyAutoTopUp(settleAndStartNewHand(prev), autoTopUpRef.current) : prev
      );
      return;
    }

    const curr = tableRef.current;
    const acc = handAccountingRef.current;
    if (curr.phase !== 'IDLE' && acc.settledHandNumber < curr.handNumber) {
      acc.settledHandNumber = curr.handNumber;
      const startStack =
        acc.handNumber === curr.handNumber
          ? acc.startStackBb
          : roundBb(curr.seats[0].stackBb + curr.seats[0].totalInvestedBb);
      const startStats =
        acc.handNumber === curr.handNumber ? acc.startHeroStats : createEmptyHudStats();
      recordLiveHandSettlement(curr, startStack, startStats);
    }
    setTable((prev) => applyAutoTopUp(settleAndStartNewHand(prev), autoTopUpRef.current));
  };

  // Fast-forward remaining bot actions directly to SHOWDOWN after Hero has folded
  const handleJumpToResult = () => {
    const fastForward = (curr: PokerTableState): PokerTableState => {
      let next = curr;
      let guard = 0;
      while (next.phase !== 'SHOWDOWN' && next.phase !== 'IDLE' && guard < 64) {
        guard++;
        if (next.awaitingRunItTwiceChoice) {
          next = resolveRunItTwice(next, false);
          continue;
        }
        const actorIdx = next.actingSeatIndex;
        if (actorIdx === null || actorIdx === 0) break;
        const botChoice = chooseBotAction(next, actorIdx);
        next = applyPlayerAction(next, actorIdx, botChoice.type, botChoice.raiseToBb);
      }
      return next;
    };

    if (flashbackTableRef.current !== null) {
      setFlashbackTable((prev) => (prev && prev.seats[0]?.folded ? fastForward(prev) : prev));
      return;
    }
    setTable((prev) => (prev.seats[0]?.folded ? fastForward(prev) : prev));
  };

  // Reset queued Pre-Action on every new hand, street transition, or branch switch
  useEffect(() => {
    setPreAction('none');
  }, [activeTable.handNumber, activeTable.phase, isFlashback]);

  // Roll a fresh 1..100 RNG value whenever Hero's turn begins with RNG enabled
  useEffect(() => {
    if (rngEnabled && isHeroTurn) {
      setRngRoll(Math.floor(Math.random() * 100) + 1);
    }
  }, [
    rngEnabled,
    isHeroTurn,
    activeTable.handNumber,
    activeTable.phase,
    activeTable.actionLog.length,
    isFlashback,
  ]);

  // Sync default raise sizing whenever it becomes Hero's turn
  useEffect(() => {
    if (isHeroTurn && legal.canBetOrRaise) {
      const defaultTarget =
        activeTable.phase === 'PREFLOP' && activeTable.currentBetBb <= 1.0
          ? activeTable.config.tableSize === 2
            ? 2.2
            : 2.5
          : activeTable.currentBetBb === 0
            ? roundBb(Math.max(legal.minTotalBetBb, activeTable.potBb * 0.5))
            : roundBb(Math.max(legal.minTotalBetBb, activeTable.currentBetBb * 2.5));
      setRaiseAmount(
        snapRaiseBb(defaultTarget, chipDisplay, legal.minTotalBetBb, legal.maxTotalBetBb)
      );
    }
  }, [
    isHeroTurn,
    activeTable.phase,
    activeTable.currentBetBb,
    activeTable.potBb,
    activeTable.config.tableSize,
    legal.canBetOrRaise,
    legal.minTotalBetBb,
    legal.maxTotalBetBb,
    chipDisplay,
  ]);

  // Automatic strategic bot turn loop with realistic live-table pacing & street-deal breathing room
  useEffect(() => {
    const streetKey = `${isFlashback ? 'fb' : 'live'}:${activeTable.handNumber}:${activeTable.phase}`;
    const isFreshStreetOrDeal = prevStreetKeyRef.current !== streetKey;
    prevStreetKeyRef.current = streetKey;

    if (
      replayRecord !== null ||
      activeTable.awaitingRunItTwiceChoice ||
      activeTable.phase === 'IDLE' ||
      activeTable.phase === 'SHOWDOWN' ||
      activeTable.actingSeatIndex === null ||
      activeTable.actingSeatIndex === 0
    ) {
      return;
    }

    // Fast-fold: if Hero folded and fastFold is enabled, pause briefly so fold registers then deal next
    if (heroSeat.folded && activeTable.config.fastFold && liveCoachAlert === null) {
      const fastFoldMs = botSpeed === 'instant' ? 180 : botSpeed === 'fast' ? 380 : 700;
      const fastTimer = window.setTimeout(() => {
        advanceToNextHand();
      }, fastFoldMs);
      return () => window.clearTimeout(fastTimer);
    }

    // Configurable bot decision pace: Instant (~45ms), Fast (short random 220-460ms), Normal (850-1500ms)
    const isLateStreet = activeTable.phase === 'TURN' || activeTable.phase === 'RIVER';
    const isBigSpot = activeTable.currentBetBb >= 4 || activeTable.potBb >= 16;
    const thinkDelayMs = computeBotThinkDelayMs(botSpeed, {
      isFreshStreetOrDeal,
      isLateStreet,
      isBigSpot,
    });

    const botIndex = activeTable.actingSeatIndex;
    const timer = window.setTimeout(() => {
      updateActiveTable((curr) => {
        if (
          curr.actingSeatIndex !== botIndex ||
          curr.phase === 'SHOWDOWN' ||
          curr.awaitingRunItTwiceChoice
        ) {
          return curr;
        }
        const move = chooseBotAction(curr, botIndex);
        if (!is3DActive && (move.type === 'raise' || move.type === 'call')) {
          playPokerSound('chip', prefs.soundEnabled);
        }
        return applyPlayerAction(curr, botIndex, move.type, move.raiseToBb);
      });
    }, thinkDelayMs);

    return () => window.clearTimeout(timer);
  }, [
    isFlashback,
    replayRecord,
    liveCoachAlert,
    activeTable.handNumber,
    activeTable.actingSeatIndex,
    activeTable.phase,
    activeTable.awaitingRunItTwiceChoice,
    activeTable.currentBetBb,
    activeTable.potBb,
    activeTable.actionLog.length,
    activeTable.config.fastFold,
    heroSeat.folded,
    botSpeed,
    is3DActive,
    prefs.soundEnabled,
    updateActiveTable,
  ]);

  // Record Hero's street decisions into Leak Tracker once per completed live hand (never during Flashback)
  useEffect(() => {
    if (isFlashback) return;
    const liveHero = table.seats[0];
    const shouldLog =
      (table.phase === 'SHOWDOWN' || (liveHero.folded && table.config.fastFold)) &&
      table.handNumber > loggedHandRef.current &&
      table.heroAudits.length > 0 &&
      liveCoachAlert === null;

    if (shouldLog) {
      loggedHandRef.current = table.handNumber;
      for (const audit of table.heroAudits) {
        const hasBet = Boolean(audit.noteSpec?.toCallBb && audit.noteSpec.toCallBb > 0);
        onRecordAttempt({
          module: 'table',
          position: audit.position,
          street: audit.street,
          spotLabel: `${table.config.tableSize}-Max Hand #${table.handNumber} (${audit.street})`,
          chosenAction: audit.chosenAction,
          bestAction: audit.recommendedAction,
          metricValue: hasBet ? audit.noteSpec?.reqEqPct : undefined,
          metricKind: hasBet ? 'pot_odds_pct' : undefined,
          grade: audit.grade,
          accuracyScore: audit.accuracyScore,
        });
      }
    }
  }, [
    isFlashback,
    liveCoachAlert,
    table.phase,
    table.handNumber,
    table.heroAudits,
    table.config.tableSize,
    table.config.fastFold,
    table.seats,
    onRecordAttempt,
  ]);

  // Capture action-by-action snapshots for the current live hand; save the record at showdown (skipped in Flashback)
  useEffect(() => {
    if (isFlashback || table.phase === 'IDLE') return;
    const cap = captureRef.current;
    if (cap.hand !== table.handNumber) {
      cap.hand = table.handNumber;
      cap.frames = [];
      cap.saved = false;
      cap.startStackBb = table.seats[0].stackBb + table.seats[0].totalInvestedBb;
    }
    const frame: HandReplayFrame = {
      phase: table.phase,
      board: [...table.board],
      potBb: table.potBb,
      seats: table.seats.map(snapshotSeat),
      buttonSeatIndex: table.buttonSeatIndex,
      actingSeatIndex: table.actingSeatIndex,
      currentBetBb: table.currentBetBb,
      minRaiseBb: table.minRaiseBb,
      lastFullRaiseIncrementBb: table.lastFullRaiseIncrementBb,
      preflopAggressorSeatIndex: table.preflopAggressorSeatIndex,
      preflopRaiseCount: table.preflopRaiseCount,
      flopCbetActive: table.flopCbetActive,
      callOnlySeatIndices: table.callOnlySeatIndices ? [...table.callOnlySeatIndices] : [],
      actionLogLength: table.actionLog.length,
      latestLog: table.actionLog.length > 0 ? table.actionLog[table.actionLog.length - 1] : null,
      winnerSummary: table.winnerSummary,
      winnerSpec: table.winnerSpec ?? null,
      winnerSeatIndices: [...table.winnerSeatIndices],
    };
    const last = cap.frames[cap.frames.length - 1];
    const isDuplicate =
      last &&
      last.phase === frame.phase &&
      last.actionLogLength === frame.actionLogLength &&
      last.board.length === frame.board.length &&
      last.winnerSummary === frame.winnerSummary;
    if (!isDuplicate) {
      if (table.phase === 'SHOWDOWN' && last) {
        // Runouts jump straight to showdown: synthesize street-by-street frames
        for (const len of [3, 4, 5]) {
          if (len > last.board.length && len < table.board.length) {
            cap.frames.push({
              ...last,
              phase: len === 3 ? 'FLOP' : len === 4 ? 'TURN' : 'RIVER',
              board: table.board.slice(0, len),
              potBb: table.potBb,
            });
          }
        }
      }
      cap.frames.push(frame);
    }
    if (table.phase === 'SHOWDOWN' && !cap.saved && cap.frames.length > 0) {
      cap.saved = true;
      const hero = table.seats[0];
      const netBb = roundBb(hero.stackBb - cap.startStackBb);
      const record: HandReplayRecord = {
        id: `${Date.now()}-${table.handNumber}`,
        handNumber: table.handNumber,
        tableSize: table.config.tableSize,
        heroCards: hero.cards,
        netBb,
        won: netBb > 0,
        totalPotBb: Math.max(...cap.frames.map((f) => f.potBb)),
        frames: [...cap.frames],
        actionLog: [...table.actionLog],
        configSnapshot: {
          ...table.config,
          botArchetypes: [...table.config.botArchetypes],
        },
      };
      setReplayHistory((prev) => [record, ...prev].slice(0, REPLAY_HISTORY_LIMIT));
    }
  }, [isFlashback, table]);

  useEffect(() => {
    saveReplayHistory(replayHistory);
  }, [replayHistory]);

  const handleHeroAction = (
    type: 'fold' | 'check' | 'call' | 'raise',
    customTarget?: number
  ) => {
    const curr = activeTableRef.current;
    if (
      replayRecord !== null ||
      curr.awaitingRunItTwiceChoice ||
      curr.phase === 'IDLE' ||
      curr.phase === 'SHOWDOWN' ||
      curr.actingSeatIndex !== 0
    ) {
      return;
    }
    const next = applyPlayerAction(curr, 0, type, customTarget ?? raiseAmount);
    if (next === curr) return;

    if (!is3DActive) {
      playPokerSound(type === 'fold' ? 'card' : 'chip', prefs.soundEnabled);
    }

    setPreHeroState(curr);
    const newAudit =
      next.heroAudits.length > curr.heroAudits.length
        ? next.heroAudits[next.heroAudits.length - 1]
        : null;
    if (
      coachMode === 'live' &&
      newAudit &&
      (newAudit.grade === 'Mistake' || newAudit.grade === 'Blunder')
    ) {
      setLiveCoachAlert(newAudit);
    } else {
      setLiveCoachAlert(null);
    }

    if (flashbackTableRef.current !== null) {
      setFlashbackTable(next);
    } else {
      setTable(next);
    }
  };

  const handleHeroActionRef = useRef(handleHeroAction);
  handleHeroActionRef.current = handleHeroAction;

  // Auto-fire queued Pre-Action as soon as it becomes Hero's turn
  useEffect(() => {
    if (
      !isHeroTurn ||
      preAction === 'none' ||
      replayRecord !== null ||
      activeTable.awaitingRunItTwiceChoice ||
      liveCoachAlert !== null
    ) {
      return;
    }
    const queued = preAction;
    setPreAction('none');
    if (queued === 'check_fold') {
      handleHeroActionRef.current(legal.canCheck ? 'check' : 'fold');
    } else if (queued === 'auto_check' && legal.canCheck) {
      handleHeroActionRef.current('check');
    }
  }, [
    isHeroTurn,
    preAction,
    replayRecord,
    activeTable.awaitingRunItTwiceChoice,
    liveCoachAlert,
    legal.canCheck,
  ]);

  const handleUndoRetry = () => {
    if (!preHeroState) return;
    if (flashbackTableRef.current !== null) {
      setFlashbackTable(preHeroState);
    } else {
      setTable(preHeroState);
    }
    setLiveCoachAlert(null);
    setPreHeroState(null);
    setPreAction('none');
  };

  const sngStatus = getSngTournamentStatus(activeTable);

  const handleRestartSng = () => {
    handleApplyArenaConfig(activeTable.config);
  };

  const handleQuickFormatSwitch = (targetMode: 'cash' | 'sng') => {
    const currentlySng = isSngFormat(activeTable.config.arenaFormat);
    if ((targetMode === 'sng' && currentlySng) || (targetMode === 'cash' && !currentlySng)) {
      return;
    }
    const nextFmt: ArenaFormat = targetMode === 'sng' ? 'sng_turbo_3' : 'cash';
    handleApplyArenaConfig(buildFormatConfig(nextFmt, activeTable.config));
  };

  const handleDealNext = () => {
    if (sngStatus.isFinished) {
      handleRestartSng();
      return;
    }
    if (!is3DActive) {
      playPokerSound('card', prefs.soundEnabled);
    }
    advanceToNextHand();
  };

  // Poker action hotkeys: F (Fold), C/Space (Check/Call), R (Bet/Raise), Enter (Deal Next on showdown)
  const hotkeyStateRef = useRef({
    replaying: replayRecord !== null,
    setupOpen,
    prefsOpen,
    confirmFreeFoldOpen,
    popoverOpen: inspectedSeatIndex !== null,
    awaitingRit: Boolean(activeTable.awaitingRunItTwiceChoice),
    phase: activeTable.phase,
    heroFolded: Boolean(heroSeat?.folded),
    isHeroTurn,
    legal,
    raiseAmount,
    handleHeroAction,
    handleDealNext,
    openFreeFoldConfirm: () => setConfirmFreeFoldOpen(true),
    closeFreeFoldConfirm: () => setConfirmFreeFoldOpen(false),
  });
  hotkeyStateRef.current = {
    replaying: replayRecord !== null,
    setupOpen,
    prefsOpen,
    confirmFreeFoldOpen,
    popoverOpen: inspectedSeatIndex !== null,
    awaitingRit: Boolean(activeTable.awaitingRunItTwiceChoice),
    phase: activeTable.phase,
    heroFolded: Boolean(heroSeat?.folded),
    isHeroTurn,
    legal,
    raiseAmount,
    handleHeroAction,
    handleDealNext,
    openFreeFoldConfirm: () => setConfirmFreeFoldOpen(true),
    closeFreeFoldConfirm: () => setConfirmFreeFoldOpen(false),
  };

  useEffect(() => {
    if (!isHeroTurn || legal.canFold) {
      setConfirmFreeFoldOpen(false);
    }
  }, [isHeroTurn, legal.canFold]);

  useEffect(() => {
    const onActionHotkey = (e: KeyboardEvent) => {
      const st = hotkeyStateRef.current;
      if (st.confirmFreeFoldOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          st.closeFreeFoldConfirm();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        tag === 'button' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (st.setupOpen || st.prefsOpen || st.replaying || st.popoverOpen || st.awaitingRit) return;

      const key = e.key.toLowerCase();
      if ((st.phase === 'SHOWDOWN' || st.heroFolded) && e.key === 'Enter') {
        e.preventDefault();
        st.handleDealNext();
        return;
      }

      if (!st.isHeroTurn) return;

      if (key === 'f') {
        e.preventDefault();
        if (st.legal.canFold) {
          st.handleHeroAction('fold');
        } else {
          st.openFreeFoldConfirm();
        }
      } else if (key === 'c' || e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        st.handleHeroAction(st.legal.canCheck ? 'check' : 'call');
      } else if (key === 'r' && st.legal.canBetOrRaise) {
        e.preventDefault();
        st.handleHeroAction('raise', st.raiseAmount);
      }
    };

    window.addEventListener('keydown', onActionHotkey);
    return () => window.removeEventListener('keydown', onActionHotkey);
  }, []);

  const handleRebuy = () => {
    if (!is3DActive) {
      playPokerSound('chip', prefs.soundEnabled);
    }
    updateActiveTable((curr) => rebuyHeroTo100(curr));
  };

  const handleApplyArenaConfig = (
    nextConfig: ArenaConfig,
    prefsPatch?: Partial<UserPreferences>
  ) => {
    if (!is3DActive) {
      playPokerSound('card', prefs.soundEnabled);
    }
    if (prefsPatch) {
      onUpdatePrefs(prefsPatch);
    }
    loggedHandRef.current = 0;
    captureRef.current.hand = -1;
    handAccountingRef.current = {
      handNumber: -1,
      startStackBb: 0,
      startHeroStats: createEmptyHudStats(),
      settledHandNumber: 0,
    };
    setReplayRecord(null);
    setReplayStep(0);
    setFlashbackTable(null);
    setPreAction('none');
    setLiveCoachAlert(null);
    setPreHeroState(null);
    setInspectedSeatIndex(null);
    setTable(startNewHand(createTableFromConfig(nextConfig)));
  };

  const handleLaunchChallenge = (spec: ArenaChallengeSpec) => {
    const preset = spec.recommendedPreset === 'custom' ? 'mixed' : spec.recommendedPreset;
    const base = buildPresetConfig(preset, table.config);
    const nextConfig: ArenaConfig = {
      ...base,
      arenaFormat: 'cash',
      tableSize: spec.recommendedSize,
      blindReadMode: spec.recommendedBlindRead ?? base.blindReadMode,
    };
    arenaStore.resetSession();
    setSessionAuditStats({ sum: 0, count: 0 });
    handleApplyArenaConfig(nextConfig);
  };

  const handleChangeChipUnit = (nextUnit: ChipDisplayUnit) => {
    if (nextUnit === chipDisplay.unit) return;
    onUpdatePrefs({ chipDisplayUnit: nextUnit });
    if (isHeroTurn && legal.canBetOrRaise) {
      setRaiseAmount((prev) =>
        snapRaiseBb(
          prev,
          { unit: nextUnit, stakesId: chipDisplay.stakesId },
          legal.minTotalBetBb,
          legal.maxTotalBetBb
        )
      );
    }
  };

  const toggleBlindRead = () => {
    updateActiveTable((curr) => ({
      ...curr,
      config: { ...curr.config, blindReadMode: !curr.config.blindReadMode },
    }));
  };

  const toggleFastFold = () => {
    updateActiveTable((curr) => ({
      ...curr,
      config: { ...curr.config, fastFold: !curr.config.fastFold },
    }));
  };

  const handleChangeBotSpeed = (nextSpeed: 'normal' | 'fast' | 'instant') => {
    updateActiveTable((curr) => ({
      ...curr,
      config: { ...curr.config, speed: nextSpeed },
    }));
  };

  const cycleBotSpeed = () => {
    updateActiveTable((curr) => {
      const order: Array<'normal' | 'fast' | 'instant'> = ['normal', 'fast', 'instant'];
      const curIdx = order.indexOf(curr.config.speed ?? 'normal');
      const nextSpeed = order[(curIdx + 1) % order.length];
      return {
        ...curr,
        config: { ...curr.config, speed: nextSpeed },
      };
    });
  };

  const botSpeedLabel =
    botSpeed === 'instant'
      ? t('arena.speedInstant')
      : botSpeed === 'fast'
        ? t('arena.speedFast')
        : t('arena.speedNormal');

  // Replay Mode drives the table from the selected frame; exiting restores the active table untouched
  const replayFrame: HandReplayFrame | null = replayRecord
    ? replayRecord.frames[Math.min(replayStep, replayRecord.frames.length - 1)]
    : null;
  const viewSeats: TableSeat[] = useMemo(() => {
    if (!replayFrame) return activeTable.seats;
    const fallbackStats = activeTable.seats[0].stats;
    return replayFrame.seats.map((rs) => ({
      ...rs,
      stats: activeTable.seats.find((x) => x.seatIndex === rs.seatIndex)?.stats ?? fallbackStats,
    }));
  }, [replayFrame, activeTable.seats]);
  const viewBoard = replayFrame ? replayFrame.board : activeTable.board;
  const tableBoard = replayFrame
    ? replayFrame.board
    : (activeTable.rabbitHuntBoard ?? activeTable.board);
  const viewPotBb = replayFrame ? replayFrame.potBb : activeTable.potBb;
  const viewPhase: TablePhase = replayFrame ? replayFrame.phase : activeTable.phase;
  const viewButtonSeat = replayFrame ? replayFrame.buttonSeatIndex : activeTable.buttonSeatIndex;
  const viewActingSeat = replayFrame ? null : activeTable.actingSeatIndex;
  const viewWinners = replayFrame ? replayFrame.winnerSeatIndices : activeTable.winnerSeatIndices;

  const startReplay = (record: HandReplayRecord) => {
    setReplayRecord(record);
    setReplayStep(0);
    setLiveCoachAlert(null);
    setPreAction('none');
    if (theaterMode && typeof window !== 'undefined' && window.innerWidth < 1024) {
      setTheaterHudOpen(false);
    }
  };
  const exitReplay = () => {
    setReplayRecord(null);
    setReplayStep(0);
  };
  const replayTotal = replayRecord ? replayRecord.frames.length : 0;

  const launchFlashbackFromRecord = (
    sourceRecord: HandReplayRecord,
    sourceFrame: HandReplayFrame
  ) => {
    // If on final SHOWDOWN frame, step back to the last playable frame so Hero can try a different line
    const targetFrame =
      sourceFrame.phase === 'SHOWDOWN'
        ? ([...sourceRecord.frames].reverse().find((f) => f.phase !== 'SHOWDOWN') ?? sourceFrame)
        : sourceFrame;

    const usedKeys = new Set<string>();
    for (const c of targetFrame.board) usedKeys.add(cardKey(c));
    for (const s of targetFrame.seats) {
      if (s.cards) {
        usedKeys.add(cardKey(s.cards[0]));
        usedKeys.add(cardKey(s.cards[1]));
      }
    }
    // Lock in the original hand's runout cards (remaining community cards from the deepest frame)
    const longestOriginalBoard = sourceRecord.frames.reduce(
      (best, frame) => (frame.board.length > best.length ? frame.board : best),
      targetFrame.board
    );
    const lockedRunoutCards = longestOriginalBoard
      .slice(targetFrame.board.length)
      .filter((c) => !usedKeys.has(cardKey(c)))
      .map((c) => {
        usedKeys.add(cardKey(c));
        return { ...c };
      });
    const remainingShuffled = shuffleDeck(createDeck().filter((c) => !usedKeys.has(cardKey(c))));
    const deck = [...lockedRunoutCards, ...remainingShuffled];
    const clonedSeats: TableSeat[] = targetFrame.seats.map((rs) => {
      const liveMatch = table.seats.find(
        (s) => s.seatIndex === rs.seatIndex && s.name === rs.name
      );
      return {
        ...rs,
        cards: rs.cards ? [{ ...rs.cards[0] }, { ...rs.cards[1] }] : null,
        stats: liveMatch ? { ...liveMatch.stats } : createEmptyHudStats(),
      };
    });

    const derivedCurrentBet =
      targetFrame.currentBetBb ?? Math.max(0, ...clonedSeats.map((s) => s.streetBetBb));
    const derivedIncrement = targetFrame.lastFullRaiseIncrementBb ?? 1;
    const derivedMinRaise =
      targetFrame.minRaiseBb ?? roundBb(derivedCurrentBet + Math.max(1, derivedIncrement));

    let actingIdx: number | null =
      targetFrame.phase === 'SHOWDOWN'
        ? null
        : targetFrame.actingSeatIndex !== undefined
          ? targetFrame.actingSeatIndex
          : null;
    if (targetFrame.phase !== 'SHOWDOWN' && actingIdx === null) {
      const heroCandidate = clonedSeats[0];
      if (
        heroCandidate &&
        !heroCandidate.folded &&
        !heroCandidate.allIn &&
        !heroCandidate.actedThisStreet
      ) {
        actingIdx = 0;
      } else {
        const firstUnacted = clonedSeats.find(
          (s) => !s.folded && !s.allIn && !s.actedThisStreet
        );
        const firstLive = clonedSeats.find((s) => !s.folded && !s.allIn);
        actingIdx = firstUnacted?.seatIndex ?? firstLive?.seatIndex ?? null;
      }
    }

    const rawSize = clonedSeats.length;
    const flashbackSize: ArenaSize =
      rawSize === 2 || rawSize === 3 || rawSize === 4 || rawSize === 6
        ? rawSize
        : table.config.tableSize;
    const botArchetypes = clonedSeats
      .filter((s) => !s.isHero)
      .map((s) => (s.archetype === 'Hero' ? 'Balanced Reg' : s.archetype));

    const actionLogSlice = sourceRecord.actionLog
      ? sourceRecord.actionLog.slice(0, targetFrame.actionLogLength)
      : [];

    const baseConfig = sourceRecord.configSnapshot
      ? {
          ...sourceRecord.configSnapshot,
          botArchetypes: [...sourceRecord.configSnapshot.botArchetypes],
        }
      : table.config;

    const clonedState: PokerTableState = {
      config: {
        ...baseConfig,
        tableSize: flashbackSize,
        botArchetypes,
      },
      handNumber: sourceRecord.handNumber,
      phase: targetFrame.phase,
      buttonSeatIndex: targetFrame.buttonSeatIndex,
      actingSeatIndex: actingIdx,
      preflopAggressorSeatIndex: targetFrame.preflopAggressorSeatIndex ?? null,
      preflopRaiseCount: targetFrame.preflopRaiseCount ?? 0,
      flopCbetActive: targetFrame.flopCbetActive ?? false,
      callOnlySeatIndices: targetFrame.callOnlySeatIndices ? [...targetFrame.callOnlySeatIndices] : [],
      potBb: targetFrame.potBb,
      currentBetBb: derivedCurrentBet,
      minRaiseBb: derivedMinRaise,
      lastFullRaiseIncrementBb: derivedIncrement,
      board: targetFrame.board.map((c) => ({ ...c })),
      deck,
      seats: clonedSeats,
      actionLog: actionLogSlice,
      heroAudits: [],
      winnerSummary: targetFrame.phase === 'SHOWDOWN' ? targetFrame.winnerSummary : null,
      winnerSpec: targetFrame.phase === 'SHOWDOWN' ? targetFrame.winnerSpec : null,
      winnerSeatIndices: targetFrame.phase === 'SHOWDOWN' ? [...targetFrame.winnerSeatIndices] : [],
      rabbitHuntBoard: undefined,
      heroShowedUncontested: false,
      runItTwiceBoards: null,
      awaitingRunItTwiceChoice: false,
    };

    setFlashbackTable(clonedState);
    setReplayRecord(null);
    setReplayStep(0);
    setPreAction('none');
    setLiveCoachAlert(null);
    setPreHeroState(null);
    if (theaterMode && typeof window !== 'undefined' && window.innerWidth < 1024) {
      setTheaterHudOpen(false);
    }
  };

  const handleStartFlashback = () => {
    if (!replayRecord || !replayFrame) return;
    launchFlashbackFromRecord(replayRecord, replayFrame);
  };

  const handleRetryAuditInFlashback = (street: HeroStreetAudit['street']) => {
    const currentRecord = replayHistory.find((r) => r.handNumber === activeTable.handNumber);
    if (!currentRecord) return;
    const targetPhase = street.toUpperCase() as TablePhase;
    const matchingHeroFrame =
      currentRecord.frames.find((f) => f.phase === targetPhase && f.actingSeatIndex === 0) ??
      currentRecord.frames.find((f) => f.phase === targetPhase) ??
      currentRecord.frames[0];
    if (matchingHeroFrame) {
      launchFlashbackFromRecord(currentRecord, matchingHeroFrame);
    }
  };

  const handleExitFlashback = () => {
    setFlashbackTable(null);
    setPreAction('none');
    setLiveCoachAlert(null);
    setPreHeroState(null);
  };

  const handleCommitFlashbackToMainLine = () => {
    const branch = flashbackTableRef.current;
    if (!branch) return;
    const nextHandNum = Math.max(tableRef.current.handNumber, branch.handNumber);
    const promoted: PokerTableState = {
      ...branch,
      handNumber: nextHandNum,
    };
    const heroStartBb = roundBb(
      (promoted.seats[0]?.stackBb ?? promoted.config.startingStackBb) +
        (promoted.seats[0]?.totalInvestedBb ?? 0)
    );
    const isSettled = promoted.phase === 'SHOWDOWN';
    captureRef.current = {
      hand: nextHandNum,
      frames: [],
      startStackBb: heroStartBb,
      saved: isSettled,
    };
    handAccountingRef.current = {
      handNumber: nextHandNum,
      startStackBb: heroStartBb,
      startHeroStats: promoted.seats[0]?.stats
        ? { ...promoted.seats[0].stats }
        : createEmptyHudStats(),
      settledHandNumber: isSettled ? nextHandNum : Math.max(0, nextHandNum - 1),
    };
    loggedHandRef.current = isSettled ? nextHandNum : Math.max(0, nextHandNum - 1);
    setTable(promoted);
    setFlashbackTable(null);
    setPreAction('none');
    setLiveCoachAlert(null);
    setPreHeroState(null);
  };

  const displaySeats: TableSeatDisplay[] = useMemo(() => {
    const activeCount = viewSeats.filter((x) => !x.folded).length;
    return viewSeats.map((s) => {
      const hud = computeHudDisplay(s.stats);
      const botStyleLabel = activeTable.config.blindReadMode
        ? `${t('arena.hiddenTag')} · ${hud.vpipPct}/${hud.pfrPct}`
        : translateArchetype(locale, s.archetype);

      return {
        seatIndex: s.seatIndex,
        position: s.position,
        label: s.isHero ? t('common.hero') : s.name,
        sublabel: s.isHero ? undefined : botStyleLabel,
        stackBb: s.stackBb,
        isHero: s.isHero,
        isDealer: s.seatIndex === viewButtonSeat,
        isActiveTurn: viewActingSeat === s.seatIndex,
        isWinner: viewWinners.includes(s.seatIndex),
        folded: s.folded,
        streetBetBb: s.streetBetBb,
        actionText: s.lastActionText,
        actionSpec: s.lastActionSpec,
        cards: s.cards,
        revealCards:
          s.isHero || (viewPhase === 'SHOWDOWN' && !s.folded && activeCount > 1),
      };
    });
  }, [
    viewSeats,
    activeTable.config.blindReadMode,
    viewButtonSeat,
    viewActingSeat,
    viewWinners,
    viewPhase,
    locale,
    t,
  ]);

  const seats3D: Seat3DSpec[] = useMemo(() => {
    const activeCount = viewSeats.filter((x) => !x.folded).length;
    const winnerLabel = locale === 'zh-CN' ? '赢家' : 'WINNER';
    return viewSeats.map((s) => {
      const hud = computeHudDisplay(s.stats);
      const shortStyle =
        locale === 'zh-CN'
          ? (ARCHETYPE_SHORT_ZH[s.archetype] ?? translateArchetype(locale, s.archetype))
          : (ARCHETYPE_SHORT[s.archetype] ?? s.archetype);
      const styleTag = s.isHero
        ? undefined
        : activeTable.config.blindReadMode
          ? `${locale === 'zh-CN' ? '未知' : '???'} ${hud.vpipPct}/${hud.pfrPct}`
          : `${shortStyle} ${hud.vpipPct}/${hud.pfrPct}`;
      const isAggressiveAction = s.lastActionSpec
        ? AGGRESSIVE_ACTION_KINDS.has(s.lastActionSpec.kind)
        : undefined;

      return {
        seatIndex: s.seatIndex,
        position: s.position,
        label: s.isHero ? t('common.heroShort') : s.name,
        stackBb: s.stackBb,
        stackText: formatChips(s.stackBb, chipDisplay),
        isHero: s.isHero,
        isDealer: s.seatIndex === viewButtonSeat,
        isActiveTurn: viewActingSeat === s.seatIndex,
        folded: s.folded,
        isWinner: viewWinners.includes(s.seatIndex),
        winnerLabel,
        streetBetBb: s.streetBetBb,
        betText:
          s.streetBetBb > 0 ? formatChips(s.streetBetBb, chipDisplay, { compact: true }) : undefined,
        actionText:
          s.lastActionSpec || s.lastActionText
            ? formatArenaAction(locale, s.lastActionSpec, s.lastActionText, chipDisplay)
            : undefined,
        actionKind: mapActionKindTo3D(s.lastActionSpec?.kind),
        isAllIn: s.allIn,
        isAggressiveAction,
        styleTag,
        cards: s.cards,
        revealCards:
          s.isHero || (viewPhase === 'SHOWDOWN' && !s.folded && activeCount > 1),
      };
    });
  }, [
    viewSeats,
    activeTable.config.blindReadMode,
    viewButtonSeat,
    viewActingSeat,
    viewWinners,
    viewPhase,
    locale,
    t,
    chipDisplay,
  ]);

  const viewHeroSeat = viewSeats[0];
  const heroHandDescription = useMemo(() => {
    if (!viewHeroSeat || !viewHeroSeat.cards || viewHeroSeat.folded || viewPhase === 'IDLE') {
      return '';
    }
    return describeHeroHand(viewHeroSeat.cards, viewBoard, locale);
  }, [viewHeroSeat, viewBoard, viewPhase, locale]);

  const liveSprVal = useMemo(() => {
    if (viewPhase === 'PREFLOP' || viewPhase === 'IDLE' || viewPotBb <= 0 || !viewHeroSeat) {
      return null;
    }
    const activeOppStacks = viewSeats
      .filter((s) => !s.isHero && !s.folded)
      .map((s) => s.stackBb);
    if (activeOppStacks.length === 0) return null;
    const effStackBb = Math.min(viewHeroSeat.stackBb, Math.max(...activeOppStacks));
    return effStackBb / viewPotBb;
  }, [viewPhase, viewPotBb, viewHeroSeat, viewSeats]);

  const liveSprLabel =
    liveSprVal !== null ? `${t('arena.spr')} ${liveSprVal.toFixed(1)}` : undefined;

  const livePotOdds = useMemo(() => {
    if (replayRecord || !isHeroTurn || legal.canCheck) return null;
    const po = computeEffectivePotOdds(activeTable, heroSeat);
    if (po.effectiveToCall <= 0) return null;
    const oddsRatio = po.effectivePotBb / po.effectiveToCall;
    return {
      ...po,
      oddsRatio,
    };
  }, [replayRecord, isHeroTurn, legal.canCheck, activeTable, heroSeat]);

  const displayedActionLog: TableActionLogItem[] = useMemo(() => {
    if (!replayRecord || !replayFrame) return activeTable.actionLog;
    if (replayRecord.actionLog) {
      return replayRecord.actionLog.slice(0, replayFrame.actionLogLength);
    }
    const seen = new Set<number>();
    const reconstructed: TableActionLogItem[] = [];
    for (let i = 0; i <= Math.min(replayStep, replayRecord.frames.length - 1); i++) {
      const f = replayRecord.frames[i];
      if (f.latestLog && !seen.has(f.actionLogLength)) {
        seen.add(f.actionLogLength);
        reconstructed.push(f.latestLog);
      }
    }
    return reconstructed;
  }, [replayRecord, replayFrame, replayStep, activeTable.actionLog]);

  const presetLabel = t(`arena.preset.${activeTable.config.poolPreset}` as TranslationKey);

  const isSng = isSngFormat(activeTable.config.arenaFormat);
  const canManualTopUp =
    !isSng &&
    (activeTable.phase === 'IDLE' || activeTable.phase === 'SHOWDOWN') &&
    heroSeat.stackBb < activeTable.config.startingStackBb;
  const topUpDisabledReason = canManualTopUp
    ? undefined
    : isSng
      ? locale === 'zh-CN'
        ? '坐满即玩锦标赛不可补码'
        : 'Rebuys are disabled in Sit & Go tournaments'
      : heroSeat.stackBb >= activeTable.config.startingStackBb
        ? locale === 'zh-CN'
          ? '当前筹码已达到或超过买入额'
          : 'Your stack is already at or above the buy-in'
        : locale === 'zh-CN'
          ? '仅可在两手牌间隙补码'
          : 'Top Up is available between hands';
  const isHeroCallOnly =
    isHeroTurn &&
    (activeTable.callOnlySeatIndices ?? []).includes(0) &&
    !legal.canBetOrRaise &&
    heroSeat.stackBb > legal.callAmountBb;

  const isFreeFoldModalVisible = confirmFreeFoldOpen && isHeroTurn && !legal.canFold;

  const isMobileTheaterDrawerOpen = theaterMode && theaterHudOpen && isMobileTheaterViewport;
  useDialogFocusTrap({
    open: isMobileTheaterDrawerOpen,
    containerRef: theaterHudDrawerRef,
    initialFocusRef: closeTheaterHudBtnRef,
    onClose: () => setTheaterHudOpen(false),
  });

  const configBadgeText = (() => {
    const sizeText =
      locale === 'zh-CN'
        ? `${activeTable.config.tableSize}人桌`
        : `${activeTable.config.tableSize}-Max`;
    if (chipDisplay.unit === 'usd') {
      return `${sizeText} · ${activeStakes.label} · ${formatChips(activeTable.config.startingStackBb, chipDisplay)}`;
    }
    return `${sizeText} · ${presetLabel} · ${activeTable.config.startingStackBb}bb`;
  })();

  const chipUnitToggleNode = (
    <div
      role="group"
      data-testid="toggle-chip-unit"
      aria-label={t('arena.ariaChipUnit')}
      className="flex items-center gap-0.5 p-0.5 bg-[#0E1513] border border-[#1F2D28] rounded-lg shrink-0"
    >
      <button
        type="button"
        data-testid="unit-bb"
        aria-pressed={chipDisplay.unit === 'bb'}
        onClick={() => handleChangeChipUnit('bb')}
        className={`min-h-[44px] sm:min-h-[30px] min-w-[36px] sm:min-w-0 px-2.5 sm:px-2 py-1 text-xs sm:text-[11px] font-mono font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
          chipDisplay.unit === 'bb'
            ? 'bg-emerald-500 text-slate-950'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        BB
      </button>
      <button
        type="button"
        data-testid="unit-usd"
        aria-pressed={chipDisplay.unit === 'usd'}
        onClick={() => handleChangeChipUnit('usd')}
        className={`min-h-[44px] sm:min-h-[30px] min-w-[36px] sm:min-w-0 px-2.5 sm:px-2 py-1 text-xs sm:text-[11px] font-mono font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
          chipDisplay.unit === 'usd'
            ? 'bg-emerald-500 text-slate-950'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        $
      </button>
    </div>
  );

  const sessionPnlNode = (
    <span
      data-testid="session-pnl-badge"
      className={`px-2 py-0.5 rounded-md border font-mono tabular-nums text-[11px] whitespace-nowrap ${
        arenaStore.sessionNetBb > 0
          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
          : arenaStore.sessionNetBb < 0
            ? 'bg-rose-500/10 border-rose-500/35 text-rose-300'
            : 'bg-[#121D19] border-[#253832] text-slate-300'
      }`}
    >
      {t('arena.sessionPnl')} {formatSignedChips(arenaStore.sessionNetBb, chipDisplay)}
      {arenaStore.sessionHands > 0 ? ` (${arenaStore.sessionHands}H)` : ''}
    </span>
  );

  const heroStrengthPillNode = heroHandDescription ? (
    <span
      data-testid="hero-hand-strength"
      className="px-2 py-0.5 rounded-md bg-amber-400/10 border border-amber-400/35 text-amber-200 font-mono text-[11px] leading-4 truncate max-w-[220px] sm:max-w-[260px]"
      title={heroHandDescription}
    >
      {heroHandDescription}
    </span>
  ) : null;

  const heroMiniCardsNode =
    is3DActive && viewHeroSeat?.cards && viewPhase !== 'IDLE' ? (
      <span
        data-testid="mobile-hero-hole-cards"
        className={`sm:hidden inline-flex items-center gap-1 shrink-0 ${
          viewHeroSeat.folded ? 'opacity-55' : ''
        }`}
      >
        {viewHeroSeat.cards.map((c, idx) => {
          const suitCls =
            c.suit === 's'
              ? 'text-slate-900'
              : c.suit === 'h'
                ? 'text-rose-600'
                : c.suit === 'd'
                  ? prefs.fourColorDeck
                    ? 'text-sky-600'
                    : 'text-rose-600'
                  : prefs.fourColorDeck
                    ? 'text-emerald-700'
                    : 'text-slate-900';
          return (
            <span
              key={idx}
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-slate-300 font-mono text-xs font-bold leading-none shadow-sm ${suitCls}`}
            >
              <span>{c.rank === 'T' ? '10' : c.rank}</span>
              <span>{SUIT_GLYPH[c.suit]}</span>
            </span>
          );
        })}
      </span>
    ) : null;

  const formatSwitcherNode = (() => {
    const isSngActive = isSngFormat(activeTable.config.arenaFormat);
    return (
      <div
        role="group"
        data-testid="arena-format-switcher"
        aria-label={t('arena.formatTitle')}
        className="flex items-center gap-0.5 p-0.5 bg-[#0E1513] border border-[#1F2D28] rounded-lg shrink-0"
      >
        <button
          type="button"
          data-testid="arena-mode-cash"
          aria-pressed={!isSngActive}
          onClick={() => handleQuickFormatSwitch('cash')}
          className={`min-h-[44px] sm:min-h-[30px] px-2.5 py-1.5 sm:py-1 text-xs sm:text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            !isSngActive
              ? 'bg-emerald-500 text-slate-950'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('arena.modeCashShort')}
        </button>
        <button
          type="button"
          data-testid="arena-mode-sng"
          aria-pressed={isSngActive}
          onClick={() => handleQuickFormatSwitch('sng')}
          title={t('arena.formatSng3Sub')}
          className={`min-h-[44px] sm:min-h-[30px] px-2.5 py-1.5 sm:py-1 text-xs sm:text-[11px] font-semibold rounded-md inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
            isSngActive
              ? 'bg-amber-400 text-slate-950'
              : 'text-amber-300/85 hover:text-amber-200'
          }`}
        >
          <Trophy className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{t('arena.modeSngShort')}</span>
        </button>
      </div>
    );
  })();

  const difficultyPillNode = (() => {
    const diff = activeTable.config.botDifficulty ?? 'standard';
    const heroRead = diff === 'pro' ? inferHeroTendencies(activeTable) : null;
    const pillCls =
      diff === 'pro'
        ? 'bg-purple-500/15 border-purple-400/50 text-purple-200'
        : diff === 'casual'
          ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
          : 'bg-[#0E1513] border-[#1F2D28] text-slate-300 hover:text-white';
    return (
      <button
        type="button"
        data-testid="arena-difficulty-pill"
        onClick={() => openMatchSetup('opponents')}
        title={
          heroRead
            ? `${t(`arena.diffDesc.${diff}` as TranslationKey)} · ${t(`arena.proRead.${heroRead.tag}` as TranslationKey)}`
            : t(`arena.diffDesc.${diff}` as TranslationKey)
        }
        className={`min-h-[44px] sm:min-h-[34px] min-w-0 flex-1 sm:flex-initial sm:min-w-[34px] px-2 sm:px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap sm:shrink-0 ${pillCls}`}
      >
        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{t(`arena.diff.${diff}` as TranslationKey)}</span>
        {heroRead && (
          <span
            data-testid="arena-pro-read-tag"
            className="hidden min-[460px]:inline text-[11px] opacity-90 border-l border-purple-400/35 pl-1.5 truncate"
          >
            {t(`arena.proRead.${heroRead.tag}` as TranslationKey)}
          </span>
        )}
      </button>
    );
  })();

  const activeSeat =
    activeTable.actingSeatIndex !== null ? activeTable.seats[activeTable.actingSeatIndex] : null;
  const activeActorName = activeSeat
    ? formatSeatDisplayName(locale, activeSeat.name, activeSeat.isHero)
    : null;

  const handLabelText = (n: number) =>
    locale === 'zh-CN' ? `${t('table.hand')} ${n} 手` : `${t('table.hand')} #${n}`;

  const statusText = replayRecord
    ? `${t('arena.replayMode')} · ${handLabelText(replayRecord.handNumber)}`
    : activeTable.awaitingRunItTwiceChoice
      ? t('arena.runItTwice')
      : activeTable.phase === 'SHOWDOWN'
        ? t('table.handComplete')
        : isHeroTurn
          ? `${t('table.yourTurn')} (${heroSeat.position})`
          : activeActorName
            ? `${activeActorName} ${t('table.acting')}`
            : t('table.ready');

  const liveConsoleNode = (
    <ArenaActionConsole
      activeTable={activeTable}
      heroSeat={heroSeat}
      legal={legal}
      sngStatus={sngStatus}
      sngWins={arenaStore.sngWins}
      sngPlayed={arenaStore.sngPlayed}
      prefs={prefs}
      chipDisplay={chipDisplay}
      theaterMode={theaterMode}
      isHeroTurn={isHeroTurn}
      isHeroCallOnly={isHeroCallOnly}
      isReplayActive={replayRecord !== null}
      activeActorName={activeActorName}
      raiseAmount={raiseAmount}
      onChangeRaiseAmount={setRaiseAmount}
      rngEnabled={rngEnabled}
      rngRoll={rngRoll}
      onRerollRng={() => setRngRoll(Math.floor(Math.random() * 100) + 1)}
      livePotOdds={livePotOdds}
      liveSprLabel={liveSprLabel ?? null}
      liveCoachAlert={liveCoachAlert}
      hasPreHeroState={preHeroState !== null}
      onUndoRetry={handleUndoRetry}
      onDismissCoachAlert={() => setLiveCoachAlert(null)}
      preAction={preAction}
      onTogglePreAction={(action) => setPreAction((prev) => (prev === action ? 'none' : action))}
      onHeroAction={handleHeroAction}
      onOpenConfirmFreeFold={() => setConfirmFreeFoldOpen(true)}
      onResolveRunItTwice={(runTwice) =>
        updateActiveTable((curr) => resolveRunItTwice(curr, runTwice))
      }
      onRevealRabbitHunt={() => updateActiveTable((curr) => revealRabbitHunt(curr))}
      onToggleHeroShowHand={() => updateActiveTable((curr) => toggleHeroShowHand(curr))}
      onQuickFormatSwitch={handleQuickFormatSwitch}
      onRestartSng={handleRestartSng}
      onDealNext={handleDealNext}
      onJumpToResult={handleJumpToResult}
    />
  );

  const replayLatestLine = (() => {
    if (!replayFrame) return '';
    if (replayFrame.phase === 'SHOWDOWN' && replayFrame.winnerSummary) {
      return formatWinnerSummary(
        locale,
        replayFrame.winnerSpec,
        replayFrame.winnerSummary,
        chipDisplay
      );
    }
    const log = replayFrame.latestLog;
    if (!log) return '';
    return `${log.position} ${formatSeatDisplayName(locale, log.seatName, log.isHero)} ${formatArenaAction(locale, log.actionSpec, log.text, chipDisplay, 'log')}`;
  })();

  const replayAvailableStreets = useMemo(() => {
    if (!replayRecord) return [];
    return REPLAY_STREETS.map((phase) => ({
      phase,
      index: replayRecord.frames.findIndex((f) => f.phase === phase),
    })).filter((s) => s.index >= 0);
  }, [replayRecord]);

  const replayConsoleNode =
    replayRecord && replayFrame ? (
      <ReplayConsole
        handNumber={replayRecord.handNumber}
        stepIndex={replayStep}
        totalSteps={replayTotal}
        latestLine={replayLatestLine}
        currentPhase={replayFrame.phase}
        availableStreets={replayAvailableStreets}
        onPrev={() => setReplayStep((v) => Math.max(0, v - 1))}
        onNext={() => setReplayStep((v) => Math.min(replayTotal - 1, v + 1))}
        onJumpTo={(idx) => setReplayStep(idx)}
        onFlashback={handleStartFlashback}
        onCopyHand={() => {
          const text = exportHandToPokerStarsText(replayRecord, chipDisplay);
          if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(text).catch(() => {});
          }
        }}
        onDownloadHand={() => {
          const text = exportHandToPokerStarsText(replayRecord, chipDisplay);
          downloadTextFile(`turnriver-hand-${replayRecord.handNumber}.txt`, text);
        }}
        onExit={exitReplay}
      />
    ) : null;

  const actionConsoleNode = replayConsoleNode ?? liveConsoleNode;

  const analyticsPanelNode = (
    <ArenaAnalyticsPanel
      activeTable={activeTable}
      rightTab={rightTab}
      onChangeRightTab={setRightTab}
      coachMode={coachMode}
      mathTutorEnabled={mathTutorEnabled}
      onToggleMathTutor={toggleMathTutor}
      isFlashback={isFlashback}
      chipDisplay={chipDisplay}
      displayedActionLog={displayedActionLog}
      replayHistory={replayHistory}
      replayRecord={replayRecord}
      onStartReplay={startReplay}
      onClearReplayHistory={() => {
        setReplayHistory([]);
        exitReplay();
      }}
      onInspectSeat={setInspectedSeatIndex}
      onOpenMathLab={onOpenMathLab}
      onNavigateDrill={onNavigateDrill}
      onRetryAuditInFlashback={handleRetryAuditInFlashback}
      onLaunchChallenge={handleLaunchChallenge}
      onOpenChallenges={() => openMatchSetup('challenges')}
      sessionChallenges={sessionChallenges}
      opponentNotes={arenaStore.opponentNotes}
      completedChallengeIds={arenaStore.completedChallengeIds}
      sessionPoints={arenaStore.sessionPoints}
      bankrollBb={arenaStore.bankrollBb}
      sessionNetBb={arenaStore.sessionNetBb}
      sessionHands={arenaStore.sessionHands}
      heroLifetime={arenaStore.heroLifetime}
      handStamps={arenaStore.handStamps}
      sngWins={arenaStore.sngWins}
      sngPlayed={arenaStore.sngPlayed}
      onResetBankroll={() => arenaStore.resetBankroll()}
    />
  );

  const inspectedSeat =
    inspectedSeatIndex !== null
      ? activeTable.seats.find((s) => s.seatIndex === inspectedSeatIndex && !s.isHero) ?? null
      : null;

  const flashbackBannerNode = isFlashback ? (
    <div
      data-testid="flashback-banner"
      className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2 rounded-lg bg-amber-400/12 border border-amber-400/45 text-xs"
    >
      <div className="flex items-center gap-2 text-amber-200 font-medium">
        <GitBranch className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
        <span>{t('arena.flashbackBanner')}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="commit-flashback-btn"
          onClick={handleCommitFlashbackToMainLine}
          className="min-h-[44px] sm:min-h-[32px] px-3 py-1.5 sm:py-1 text-xs font-semibold rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('arena.makeMainLine')}</span>
        </button>
        <button
          type="button"
          data-testid="exit-flashback-btn"
          onClick={handleExitFlashback}
          className="min-h-[44px] sm:min-h-[32px] px-3 py-1.5 sm:py-1 text-xs font-semibold rounded-md bg-[#141E1B] hover:bg-[#1E2E28] border border-amber-400/40 text-amber-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('arena.exitFlashback')}</span>
        </button>
      </div>
    </div>
  ) : null;

  return (
    <div
      ref={arenaRootRef}
      data-testid={theaterMode ? 'arena-theater-container' : 'arena-standard-container'}
      className={
        theaterMode
          ? 'fixed inset-0 z-40 h-[100dvh] pt-[env(safe-area-inset-top,0px)] bg-[#080B11] flex flex-col overflow-hidden'
          : '-mt-3 sm:mt-0 space-y-2.5 sm:space-y-5 pb-10'
      }
    >
      {/* Header Bar: Pinned-Exit Cinema Bar in Theater Mode, Compact 2-Row Mobile / Full Desktop Toolbar in Standard Mode */}
      <ArenaStageHeader
        theaterMode={theaterMode}
        theaterHudOpen={theaterHudOpen}
        onToggleTheaterHud={() => setTheaterHudOpen((v) => !v)}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onToggleTheater={handleToggleTheater}
        activeTable={activeTable}
        heroSeat={heroSeat}
        sngStatus={sngStatus}
        configBadgeText={configBadgeText}
        statusText={statusText}
        chipDisplay={chipDisplay}
        isFlashback={isFlashback}
        onExitFlashback={handleExitFlashback}
        onCommitFlashback={handleCommitFlashbackToMainLine}
        onOpenMatchSetup={openMatchSetup}
        onOpenPreferences={openPreferences}
        completedChallengeCount={arenaStore.completedChallengeIds.length}
        totalChallengeCount={ARENA_CHALLENGES.length}
        onToggleBlindRead={toggleBlindRead}
        botSpeed={botSpeed}
        botSpeedLabel={botSpeedLabel}
        onCycleBotSpeed={cycleBotSpeed}
        onToggleFastFold={toggleFastFold}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        canManualTopUp={canManualTopUp}
        topUpDisabledReason={topUpDisabledReason}
        onRebuy={handleRebuy}
        prefs={prefs}
        onUpdatePrefs={onUpdatePrefs}
        chipUnitToggleNode={chipUnitToggleNode}
        formatSwitcherNode={formatSwitcherNode}
        difficultyPillNode={difficultyPillNode}
        sessionPnlNode={sessionPnlNode}
        heroMiniCardsNode={heroMiniCardsNode}
        heroStrengthPillNode={heroStrengthPillNode}
      />

      {/* Unified Stage Layout: preserves a single WebGL canvas seamlessly across Standard & Theater modes */}
      <div
        className={
          theaterMode
            ? 'flex-1 min-h-0 flex overflow-hidden'
            : 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_380px] gap-4 sm:gap-5 items-start'
        }
      >
        <div
          className={
            theaterMode
              ? 'flex-1 min-w-0 h-full flex flex-col'
              : 'min-w-0 bg-[#0E1513] border border-[#1F2D28] rounded-xl p-2.5 sm:p-4 space-y-2.5 sm:space-y-3'
          }
        >
          {/* Compact Single-Line Status Strip (standard mode; Theater shows status in its top bar; 2D/3D toggle lives once in header) */}
          {!theaterMode && (
            <div
              data-testid="arena-status-strip"
              className="flex items-center justify-between gap-2 h-6 text-xs min-w-0"
            >
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 overflow-hidden">
                <span className="font-mono text-emerald-400 font-semibold truncate">{statusText}</span>
                {heroMiniCardsNode}
                {heroStrengthPillNode}
              </div>
              <span className="font-mono tabular-nums text-[11px] sm:text-xs text-slate-400 whitespace-nowrap shrink-0">
                <span className="hidden sm:inline">{t('table.heroStack')} </span>
                {formatChips(heroSeat.stackBb, chipDisplay, { compact: true })}
                {viewMode === '3d' && (
                  <span
                    className={`sm:hidden ml-1 font-semibold ${
                      arenaStore.sessionNetBb > 0
                        ? 'text-emerald-300'
                        : arenaStore.sessionNetBb < 0
                          ? 'text-rose-300'
                          : 'text-slate-400'
                    }`}
                  >
                    ({formatSignedChips(arenaStore.sessionNetBb, chipDisplay, { compact: true })})
                  </span>
                )}{' '}
                · <span className="hidden sm:inline">{t('table.currentBet')} </span>
                {formatChips(activeTable.currentBetBb, chipDisplay, { compact: true })}
              </span>
            </div>
          )}

          {/* Flashback Practice Branch Banner */}
          {!theaterMode && flashbackBannerNode}

          {/* 5-Hand Guided Rookie Welcome Strip */}
          {!theaterMode && rookieBannerOpen && activeTable.handNumber <= 5 && (
            <div
              data-testid="rookie-guide-banner"
              className="rounded-lg bg-amber-500/12 border border-amber-400/40 px-3 py-2 flex items-center justify-between gap-2.5 text-xs text-amber-100"
            >
              <span className="leading-relaxed">
                {
                  ROOKIE_GUIDE_STEPS[
                    Math.min(ROOKIE_GUIDE_STEPS.length - 1, Math.max(0, activeTable.handNumber - 1))
                  ][locale === 'zh-CN' ? 'zh' : 'en']
                }
              </span>
              <button
                type="button"
                onClick={() => {
                  setRookieBannerOpen(false);
                  onDismissRookieGuide?.();
                }}
                className="min-h-[38px] sm:min-h-0 px-2.5 py-1 text-[11px] font-medium rounded bg-[#0A100E]/80 border border-amber-400/35 text-amber-200 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                {t('learn.skipTips')}
              </button>
            </div>
          )}

          {/* Primary 3D Table (or mobile-default 2D Classic) */}
          <div
            className={
              theaterMode
                ? viewMode === '2d'
                  ? 'flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 py-1.5 flex flex-col'
                  : 'flex-1 min-h-0'
                : ''
            }
          >
            {viewMode === '3d' ? (
              <Suspense
                fallback={
                  <div
                    role="status"
                    aria-busy="true"
                    className={`w-full flex items-center justify-center rounded-xl border border-[#1F2D28] bg-[#070B0A] text-xs text-slate-300 ${
                      theaterMode
                        ? 'h-full min-h-0'
                        : 'h-[260px] sm:h-[clamp(440px,calc(100dvh-385px),680px)]'
                    }`}
                  >
                    {locale === 'zh-CN' ? '正在加载 3D 牌桌…' : 'Loading 3D table…'}
                  </div>
                }
              >
                <Studio3DTable
                  board={tableBoard}
                  potBb={viewPotBb}
                  potText={formatChips(viewPotBb, chipDisplay)}
                  streetLabel={translateStreetLabel(locale, viewPhase)}
                  seats={seats3D}
                  fourColorDeck={prefs.fourColorDeck}
                  onToggleFourColor={() => onUpdatePrefs({ fourColorDeck: !prefs.fourColorDeck })}
                  cardStyle={prefs.cardStyle ?? 'classic'}
                  onToggleCardStyle={() =>
                    onUpdatePrefs({
                      cardStyle: (prefs.cardStyle ?? 'classic') === 'classic' ? 'jumbo' : 'classic',
                    })
                  }
                  soundEnabled={prefs.soundEnabled}
                  onToggleSound={() => onUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
                  fillParent={theaterMode}
                  isTheater={theaterMode}
                  onToggleTheater={theaterMode ? undefined : handleToggleTheater}
                  onFallbackTo2D={() => setViewMode('2d')}
                />
              </Suspense>
            ) : (
              <div className={theaterMode ? 'w-full sm:my-auto' : ''}>
                <PokerTableOval
                  seats={displaySeats}
                  board={tableBoard}
                  potBb={viewPotBb}
                  streetLabel={translateStreetLabel(locale, viewPhase)}
                  sprLabel={liveSprLabel}
                  fourColor={prefs.fourColorDeck}
                  compact={theaterMode}
                  chipDisplay={chipDisplay}
                  sessionNetBb={arenaStore.sessionNetBb}
                  onInspectSeat={setInspectedSeatIndex}
                />
              </div>
            )}
          </div>

          {/* Showdown Banner or Live Action Console (in-flow on <sm so it NEVER occludes felt/board/Hero cards; sticky on sm+) */}
          <div
            data-testid="arena-action-console"
            className={
              theaterMode
                ? 'px-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-2.5 border-t border-[#1B2823] bg-[#0A100E] shrink-0 min-h-[88px] [@media(min-height:700px)]:min-h-[220px] lg:min-h-[108px] flex flex-col justify-end sm:justify-center'
                : 'sm:sticky sm:bottom-0 sm:z-20 -mx-2.5 px-2.5 sm:-mx-4 sm:px-4 pt-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] rounded-b-xl bg-[#0E1513] sm:bg-[#0E1513]/95 sm:backdrop-blur-sm border-t border-[#1F2D28] sm:min-h-[112px] flex flex-col justify-center'
            }
          >
            {actionConsoleNode}
          </div>
        </div>

        {/* Analytics Column (Always visible in Standard Mode; Full-screen overlay on <lg, side drawer on lg+ in Theater Mode) */}
        {(!theaterMode || theaterHudOpen) && (
          <aside
            ref={theaterHudDrawerRef}
            id={theaterMode ? 'theater-hud-drawer' : undefined}
            data-testid={theaterMode ? 'theater-hud-drawer' : 'arena-analytics-panel'}
            role={isMobileTheaterDrawerOpen ? 'dialog' : undefined}
            aria-modal={isMobileTheaterDrawerOpen ? 'true' : undefined}
            aria-label={isMobileTheaterDrawerOpen ? t('arena.toggleHudDrawer') : undefined}
            tabIndex={isMobileTheaterDrawerOpen ? -1 : undefined}
            className={
              theaterMode
                ? 'fixed inset-0 z-50 h-[100dvh] lg:h-auto lg:static lg:inset-auto lg:z-auto lg:w-[370px] shrink-0 border-l border-[#1F2D28] bg-[#0B1210] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] overflow-y-auto flex flex-col focus:outline-none'
                : 'min-w-0 bg-[#0E1513] border border-[#1F2D28] rounded-xl p-3.5 sm:p-5'
            }
          >
            {theaterMode && (
              <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#1B2823] lg:hidden shrink-0">
                <span className="text-sm font-semibold text-white">
                  {t('arena.toggleHudDrawer')}
                </span>
                <button
                  ref={closeTheaterHudBtnRef}
                  type="button"
                  data-testid="close-theater-hud"
                  onClick={() => setTheaterHudOpen(false)}
                  aria-label={t('common.close')}
                  className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-[#141E1B] hover:bg-[#1F2F29] border border-[#283B34] text-slate-300 hover:text-white inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
            {analyticsPanelNode}
          </aside>
        )}
      </div>

      {/* Free-Check Fold Double-Check Confirmation Modal */}
      <FreeFoldConfirmModal
        open={isFreeFoldModalVisible}
        onClose={() => setConfirmFreeFoldOpen(false)}
        onConfirmFold={() => handleHeroAction('fold')}
        onCheckInstead={() => handleHeroAction('check')}
      />

      {/* Decoupled Match Setup & SNG/Arena Challenges Sheet */}
      <ArenaMatchSetupSheet
        open={setupOpen}
        initialTab={setupTab}
        config={table.config}
        chipDisplay={chipDisplay}
        sngWins={arenaStore.sngWins}
        sngPlayed={arenaStore.sngPlayed}
        completedChallengeIds={arenaStore.completedChallengeIds}
        sessionChallenges={sessionChallenges}
        onSelectChallenge={handleLaunchChallenge}
        onClose={() => setSetupOpen(false)}
        onApply={handleApplyArenaConfig}
      />

      {/* Decoupled Live Table & Coaching Preferences Sheet (instant-apply, no hand reset) */}
      <ArenaPreferencesSheet
        open={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        prefs={prefs}
        onUpdatePrefs={onUpdatePrefs}
        activeTable={activeTable}
        chipDisplay={chipDisplay}
        onChangeChipUnit={handleChangeChipUnit}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        botSpeed={botSpeed}
        onChangeBotSpeed={handleChangeBotSpeed}
        onToggleBlindRead={toggleBlindRead}
        onToggleFastFold={toggleFastFold}
        mathTutorEnabled={mathTutorEnabled}
        onToggleMathTutor={toggleMathTutor}
        canManualTopUp={canManualTopUp}
        topUpDisabledReason={topUpDisabledReason}
        onRebuy={handleRebuy}
      />

      {/* Opponent Scouting & Blind-Read Popover */}
      {inspectedSeat && (
        <PlayerNotePopover
          seat={inspectedSeat}
          note={arenaStore.opponentNotes[inspectedSeat.name] ?? EMPTY_OPPONENT_NOTE}
          blindReadMode={activeTable.config.blindReadMode}
          onSaveNote={(patch) => arenaStore.updateOpponentNote(inspectedSeat.name, patch)}
          onClose={() => setInspectedSeatIndex(null)}
        />
      )}
    </div>
  );
}
