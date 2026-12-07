import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Calculator,
  Dices,
  Download,
  Expand,
  Eye,
  EyeOff,
  Gauge,
  GitBranch,
  History,
  Maximize2,
  Minimize2,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Play,
  RefreshCw,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Split,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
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
  getSngBlindLevel,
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
  type TableActionKind,
  type TableActionLogItem,
  type TablePhase,
  type TableSeat,
  type WinnerSummarySpec,
} from '../poker/tableEngine';
import {
  cardKey,
  compareShowdownCards,
  createDeck,
  describeHeroHand,
  evaluateHand,
  HandCategory,
  shuffleDeck,
} from '../poker/evaluator';
import {
  ARENA_CHALLENGES,
  evaluateChallengeProgress,
  type ArenaChallengeSpec,
} from '../poker/arenaChallenges';
import {
  exportHandToPokerStarsText,
  exportSessionHandsText,
} from '../poker/handHistoryExport';
import {
  formatChips,
  formatSignedChips,
  getCashStakes,
  getSliderStepBb,
  snapRaiseBb,
  type ChipDisplayConfig,
  type ChipDisplayUnit,
} from '../poker/currency';
import {
  ALL_SHOWDOWN_STAMPS,
  COLOR_TAG_DOT,
  EMPTY_OPPONENT_NOTE,
  useArenaSessionStore,
  type HeroArenaLifetime,
  type ShowdownHandStamp,
} from '../store/useArenaSessionStore';
import { PokerTableOval, type TableSeatDisplay } from '../components/PokerTableOval';
const Studio3DTable = lazy(() =>
  import('../components/Studio3DTable').then((m) => ({ default: m.Studio3DTable }))
);
import { ArenaSetupModal } from '../components/ArenaSetupModal';
import { GradeBadge } from '../components/GradeBadge';
import { PlayingCard } from '../components/PlayingCard';
import {
  SessionGraphSvg,
  type SessionChallengeItem,
} from '../components/arena/SessionGraphSvg';
import { PlayerNotePopover } from '../components/arena/PlayerNotePopover';
import { ReplayConsole } from '../components/arena/ReplayConsole';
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
  formatArenaAuditNote,
  formatSeatDisplayName,
  formatWinnerSummary,
} from '../i18n/drillContentZh';
import type { Seat3DSpec } from '../three/models';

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

const STAMP_LABELS: Record<ShowdownHandStamp, { en: string; zh: string }> = {
  high_card: { en: 'High Card', zh: '高牌' },
  one_pair: { en: 'One Pair', zh: '一对' },
  two_pair: { en: 'Two Pair', zh: '两对' },
  trips: { en: 'Trips', zh: '三条' },
  straight: { en: 'Straight', zh: '顺子' },
  flush: { en: 'Flush', zh: '同花' },
  full_house: { en: 'Full House', zh: '葫芦' },
  quads: { en: 'Quads', zh: '四条' },
  straight_flush: { en: 'Str. Flush', zh: '同花顺' },
  royal_flush: { en: 'Royal Flush', zh: '皇家同花顺' },
};

const ROOKIE_GUIDE_STEPS: { en: string; zh: string }[] = [
  {
    en: 'Hand 1/5 · Your Hole Cards: Check your position (BTN/CO play wider than UTG) and pair strength before putting chips in.',
    zh: '第 1/5 手 · 底牌与位置：先看座位（BTN/CO 可打得更宽，UTG 保持紧手），再决定入池。',
  },
  {
    en: 'Hand 2/5 · Pot Odds & Price: Look at the "Need X%" badge above the action buttons—call draws when your equity beats the price.',
    zh: '第 2/5 手 · 底池赔率：留意行动栏上方的“需胜率 X%”提示，听牌胜率高于所需赔率才值得跟注。',
  },
  {
    en: 'Hand 3/5 · Board Texture: On dry boards (like K-7-2), small c-bets shine; on wet boards, protect strong pairs and respect raises.',
    zh: '第 3/5 手 · 牌面结构：干燥面可用小尺度持续下注；湿润连张/同花面要保护成牌并尊重加注。',
  },
  {
    en: 'Hand 4/5 · Best Five Cards: At showdown, the gold-ringed card shows the exact kicker or tiebreaker that decided the pot.',
    zh: '第 4/5 手 · 最强五张牌：摊牌时，金框标注的牌就是最终打破平局的决胜踢脚。',
  },
  {
    en: 'Hand 5/5 · Review & Improve: Click any opponent seat to inspect their 6-axis scouting profile, or open Replay to re-play a key spot.',
    zh: '第 5/5 手 · 复盘提升：点击任意对手可查看六维风格画像，或在回放标签中从关键街重打。',
  },
];

function categoryToStamp(category: HandCategory, tiebreakers: number[]): ShowdownHandStamp {
  switch (category) {
    case HandCategory.HighCard:
      return 'high_card';
    case HandCategory.OnePair:
      return 'one_pair';
    case HandCategory.TwoPair:
      return 'two_pair';
    case HandCategory.ThreeOfAKind:
      return 'trips';
    case HandCategory.Straight:
      return 'straight';
    case HandCategory.Flush:
      return 'flush';
    case HandCategory.FullHouse:
      return 'full_house';
    case HandCategory.FourOfAKind:
      return 'quads';
    case HandCategory.StraightFlush:
      return tiebreakers[0] === 14 ? 'royal_flush' : 'straight_flush';
  }
}

const ARCHETYPE_SHORT: Record<string, string> = {
  'Balanced Reg': 'REG',
  'Tight-Aggressive': 'TAG',
  'Loose-Aggressive': 'LAG',
  'Calling Station': 'CS',
  'Tight Nit': 'NIT',
  Maniac: 'MANIAC',
};

const ARCHETYPE_SHORT_ZH: Record<string, string> = {
  'Balanced Reg': '均衡',
  'Tight-Aggressive': '紧凶',
  'Loose-Aggressive': '松凶',
  'Calling Station': '跟注站',
  'Tight Nit': '紧弱',
  Maniac: '激进',
};

const REPLAY_HISTORY_KEY = 'turnriver_arena_history_v1';
const REPLAY_HISTORY_LIMIT = 15;
const LIVE_TABLE_STORAGE_KEY = 'turnriver_live_table_v1';

function loadSavedLiveTable(): PokerTableState | null {
  try {
    const raw = window.localStorage.getItem(LIVE_TABLE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PokerTableState> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.seats) ||
      parsed.seats.length < 2 ||
      !Array.isArray(parsed.board) ||
      !Array.isArray(parsed.deck) ||
      !parsed.config ||
      typeof parsed.handNumber !== 'number' ||
      typeof parsed.phase !== 'string'
    ) {
      return null;
    }
    return parsed as PokerTableState;
  } catch {
    return null;
  }
}

function saveLiveTable(state: PokerTableState) {
  try {
    window.localStorage.setItem(LIVE_TABLE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
const REPLAY_STREETS: TablePhase[] = ['PREFLOP', 'FLOP', 'TURN', 'RIVER', 'SHOWDOWN'];
const SUIT_GLYPH: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };

type ReplaySeat = Omit<TableSeat, 'stats'>;

export interface HandReplayFrame {
  phase: TablePhase;
  board: Card[];
  potBb: number;
  seats: ReplaySeat[];
  buttonSeatIndex: number;
  actingSeatIndex?: number | null;
  currentBetBb?: number;
  minRaiseBb?: number;
  lastFullRaiseIncrementBb?: number;
  preflopAggressorSeatIndex?: number | null;
  preflopRaiseCount?: number;
  flopCbetActive?: boolean;
  callOnlySeatIndices?: number[];
  actionLogLength: number;
  latestLog: TableActionLogItem | null;
  winnerSummary: string | null;
  winnerSpec: WinnerSummarySpec | null;
  winnerSeatIndices: number[];
}

export interface HandReplayRecord {
  id: string;
  handNumber: number;
  tableSize: number;
  heroCards: [Card, Card] | null;
  netBb: number;
  won: boolean;
  totalPotBb: number;
  frames: HandReplayFrame[];
  actionLog?: TableActionLogItem[];
  configSnapshot?: ArenaConfig;
}

function applyAutoTopUp(state: PokerTableState, enabled: boolean): PokerTableState {
  if (!enabled || isSngFormat(state.config.arenaFormat)) return state;
  const hero = state.seats[0];
  if (!hero) return state;
  const startTotal = roundBb(hero.stackBb + hero.totalInvestedBb);
  const target = state.config.startingStackBb;
  if (startTotal >= target) return state;
  const addBb = roundBb(target - startTotal);
  return {
    ...state,
    seats: state.seats.map((s) =>
      s.isHero
        ? {
            ...s,
            stackBb: roundBb(s.stackBb + addBb),
            allIn: false,
          }
        : s
    ),
  };
}

function snapshotSeat(seat: TableSeat): ReplaySeat {
  const copy: Partial<TableSeat> = { ...seat };
  delete copy.stats;
  return copy as ReplaySeat;
}

function loadReplayHistory(): HandReplayRecord[] {
  try {
    const raw = window.localStorage.getItem(REPLAY_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as HandReplayRecord[])
      .filter(
        (r) =>
          r &&
          typeof r.handNumber === 'number' &&
          Array.isArray(r.frames) &&
          r.frames.length > 0 &&
          r.frames.every((f) => f && Array.isArray(f.seats) && Array.isArray(f.board))
      )
      .slice(0, REPLAY_HISTORY_LIMIT);
  } catch {
    return [];
  }
}

function saveReplayHistory(history: HandReplayRecord[]) {
  try {
    window.localStorage.setItem(REPLAY_HISTORY_KEY, JSON.stringify(history));
  } catch {
    // Storage may be full or unavailable; replay history is a best-effort convenience.
  }
}

const AGGRESSIVE_ACTION_KINDS = new Set([
  'bet',
  'raise',
  'three_bet',
  'four_bet',
  'n_bet',
  'all_in',
]);

function mapActionKindTo3D(kind?: TableActionKind): Seat3DSpec['actionKind'] {
  if (!kind) return undefined;
  switch (kind) {
    case 'fold':
    case 'folded':
      return 'fold';
    case 'check':
      return 'check';
    case 'call':
      return 'call';
    case 'call_allin':
    case 'all_in':
      return 'all_in';
    case 'bet':
      return 'bet';
    case 'raise':
    case 'three_bet':
    case 'four_bet':
    case 'n_bet':
      return 'raise';
    case 'post_ante':
    case 'post_sb':
    case 'post_bb':
    case 'post_straddle':
    case 'blind':
      return 'post_blind';
    default:
      return undefined;
  }
}

const ARENA_VIEW_MODE_KEY = 'turnriver_arena_view_mode_v1';

function loadInitialViewMode(): '2d' | '3d' {
  if (typeof window === 'undefined') return '3d';
  try {
    const saved = window.localStorage.getItem(ARENA_VIEW_MODE_KEY);
    if (saved === '2d' || saved === '3d') return saved;
  } catch {
    // Ignore storage access errors
  }
  // Mobile (<640px) defaults to legible 2D Classic (saving Three.js download until user opts into 3D)
  return window.innerWidth < 640 ? '2d' : '3d';
}

function mapAuditToDrillTarget(
  audit: HeroStreetAudit
): { module: 'preflop' | 'postflop' | 'math'; labelEn: string; labelZh: string } | null {
  if (audit.grade !== 'Mistake' && audit.grade !== 'Blunder') return null;
  const reason = audit.noteSpec?.reason;
  if (audit.street === 'preflop') {
    return {
      module: 'preflop',
      labelEn: 'Drill Preflop Ranges →',
      labelZh: '练习翻前范围 →',
    };
  }
  if (reason === 'pot_odds_call' || reason === 'pot_odds_fold') {
    return {
      module: 'math',
      labelEn: 'Drill Pot Odds & EV →',
      labelZh: '练习底池赔率与 EV →',
    };
  }
  if (
    reason === 'semi_bluff_cbet' ||
    reason === 'pot_control' ||
    reason === 'value_protect_raise' ||
    reason === 'strong_value' ||
    reason === 'weak_showdown'
  ) {
    return {
      module: 'postflop',
      labelEn: 'Drill Postflop Spots →',
      labelZh: '练习翻后场景 →',
    };
  }
  return null;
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
  const [confirmFreeFoldOpen, setConfirmFreeFoldOpen] = useState<boolean>(false);
  const [isMobileTheaterViewport, setIsMobileTheaterViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const freeFoldDialogRef = useRef<HTMLDivElement | null>(null);
  const freeFoldCancelRef = useRef<HTMLButtonElement | null>(null);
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
  const [rightTab, setRightTab] = useState<'hud' | 'session' | 'feed' | 'replay'>('hud');
  const [optionsOpen, setOptionsOpen] = useState<boolean>(false);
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

  // Track native Fullscreen API state and allow Escape to exit Theater Mode cleanly
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && theaterMode && !setupOpen && inspectedSeatIndex === null) {
        setTheaterMode(false);
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [theaterMode, setupOpen, inspectedSeatIndex]);

  const handleToggleTheater = () => {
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
  };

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
    confirmFreeFoldOpen,
    popoverOpen: inspectedSeatIndex !== null,
    awaitingRit: Boolean(activeTable.awaitingRunItTwiceChoice),
    phase: activeTable.phase,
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
    confirmFreeFoldOpen,
    popoverOpen: inspectedSeatIndex !== null,
    awaitingRit: Boolean(activeTable.awaitingRunItTwiceChoice),
    phase: activeTable.phase,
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

      if (st.setupOpen || st.replaying || st.popoverOpen || st.awaitingRit) return;

      const key = e.key.toLowerCase();
      if (st.phase === 'SHOWDOWN' && e.key === 'Enter') {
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

  const downloadTextFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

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
    const deck = shuffleDeck(createDeck().filter((c) => !usedKeys.has(cardKey(c))));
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
  useDialogFocusTrap({
    open: isFreeFoldModalVisible,
    containerRef: freeFoldDialogRef,
    initialFocusRef: freeFoldCancelRef,
    onClose: () => setConfirmFreeFoldOpen(false),
  });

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
        className={`px-2 py-1 text-[11px] font-mono font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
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
        className={`px-2 py-1 text-[11px] font-mono font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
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
      className="px-2 py-0.5 rounded-md bg-amber-400/10 border border-amber-400/35 text-amber-200 font-mono text-[11px] truncate max-w-[220px] sm:max-w-[260px]"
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
          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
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
          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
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
        onClick={() => setSetupOpen(true)}
        title={t(`arena.diffDesc.${diff}` as TranslationKey)}
        className={`min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${pillCls}`}
      >
        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{t(`arena.diff.${diff}` as TranslationKey)}</span>
        {heroRead && (
          <span
            data-testid="arena-pro-read-tag"
            className="inline text-[11px] opacity-90 border-l border-purple-400/35 pl-1.5"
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

  const isRaiseAllIn = legal.canBetOrRaise && raiseAmount >= legal.maxTotalBetBb - 1e-6;

  const canRabbitHunt =
    activeTable.phase === 'SHOWDOWN' &&
    !activeTable.rabbitHuntBoard &&
    activeTable.board.length < 5 &&
    activeTable.deck.length >= 5 - activeTable.board.length;

  const canShowUncontestedHand =
    activeTable.phase === 'SHOWDOWN' &&
    activeTable.winnerSpec?.type === 'uncontested' &&
    activeTable.winnerSpec.winners.some((w) => w.isHero);

  const canShowPreActions =
    !isHeroTurn &&
    !heroSeat.folded &&
    activeTable.phase !== 'SHOWDOWN' &&
    !activeTable.awaitingRunItTwiceChoice &&
    replayRecord === null;

  const rngChipClass =
    rngRoll <= 33
      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/25'
      : rngRoll <= 66
        ? 'bg-amber-400/15 border-amber-400/45 text-amber-200 hover:bg-amber-400/25'
        : 'bg-violet-500/15 border-violet-400/45 text-violet-200 hover:bg-violet-500/25';

  const liveCoachAlertNode = liveCoachAlert ? (
    <div
      data-testid="live-coach-alert"
      role="status"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs ${
        liveCoachAlert.grade === 'Blunder'
          ? 'bg-rose-500/12 border-rose-400/45 text-rose-100'
          : 'bg-amber-400/12 border-amber-400/45 text-amber-100'
      }`}
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        <AlertTriangle
          className={`w-4 h-4 mt-0.5 shrink-0 ${
            liveCoachAlert.grade === 'Blunder' ? 'text-rose-300' : 'text-amber-300'
          }`}
          aria-hidden="true"
        />
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-white">{t('arena.coachAlertTitle')}</span>
            <GradeBadge grade={liveCoachAlert.grade} size="sm" />
          </div>
          <p className="text-slate-200 leading-relaxed">
            {formatArenaAuditNote(locale, liveCoachAlert.noteSpec, liveCoachAlert.note, chipDisplay)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {preHeroState && (
          <button
            type="button"
            data-testid="coach-undo-retry-btn"
            onClick={handleUndoRetry}
            className="min-h-[34px] px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-semibold text-slate-950 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('arena.undoRetry')}</span>
          </button>
        )}
        <button
          type="button"
          data-testid="coach-alert-dismiss"
          onClick={() => setLiveCoachAlert(null)}
          aria-label={t('common.close')}
          className="p-1.5 rounded-lg bg-black/25 hover:bg-black/40 text-slate-300 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  ) : null;

  const liveConsoleNode = activeTable.awaitingRunItTwiceChoice ? (
    <div
      data-testid="run-it-twice-prompt"
      className="flex flex-wrap items-center justify-between gap-3 bg-[#0C1814] border border-amber-400/45 rounded-lg p-3.5"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Split className="w-4 h-4 text-amber-300 mt-0.5 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="text-xs font-mono font-semibold text-amber-300">
            {t('arena.runItTwice')}
          </p>
          <p className="text-sm font-medium text-white">{t('arena.runItTwicePrompt')}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="run-it-once-btn"
          onClick={() => updateActiveTable((curr) => resolveRunItTwice(curr, false))}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-[#16211D] hover:bg-[#20302A] border border-[#2B3E37] text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
        >
          {t('arena.runOnce')}
        </button>
        <button
          type="button"
          data-testid="run-it-twice-btn"
          onClick={() => updateActiveTable((curr) => resolveRunItTwice(curr, true))}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
        >
          {t('arena.runTwice')}
        </button>
      </div>
    </div>
  ) : activeTable.phase === 'SHOWDOWN' ? (
    <div className="space-y-2.5">
      {liveCoachAlertNode}
      <div className="bg-[#0C1814] border border-emerald-500/30 rounded-lg px-3.5 py-2.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-[220px] flex-1">
            <p className="text-xs font-mono text-emerald-400">{t('table.showdownResult')}</p>
            <p className="text-sm font-semibold text-white">
              {formatWinnerSummary(
                locale,
                activeTable.winnerSpec,
                activeTable.winnerSummary,
                chipDisplay
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canRabbitHunt && (
              <button
                type="button"
                data-testid="rabbit-hunt-btn"
                onClick={() => updateActiveTable((curr) => revealRabbitHunt(curr))}
                className="min-h-[40px] px-3 py-2 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('arena.rabbitHunt')}</span>
              </button>
            )}
            {canShowUncontestedHand && (
              <button
                type="button"
                data-testid="show-hand-btn"
                disabled={Boolean(activeTable.heroShowedUncontested)}
                onClick={() => updateActiveTable((curr) => toggleHeroShowHand(curr))}
                className={`min-h-[40px] px-3 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  activeTable.heroShowedUncontested
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300 cursor-default'
                    : 'bg-[#141E1B] hover:bg-[#1F2F29] border-[#283B34] text-slate-200 cursor-pointer'
                }`}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {activeTable.heroShowedUncontested
                    ? t('arena.handShown')
                    : t('arena.showHand')}
                </span>
              </button>
            )}
            {sngStatus.isFinished ? (
              <>
                <button
                  type="button"
                  data-testid="sng-switch-cash-btn"
                  onClick={() => handleQuickFormatSwitch('cash')}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#141E1B] hover:bg-[#1F2F29] border border-[#283B34] text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('arena.sngBackToCash')}
                </button>
                <button
                  type="button"
                  data-testid="sng-play-again-btn"
                  onClick={handleRestartSng}
                  className="min-h-[42px] px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-sm font-semibold text-slate-950 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trophy className="w-4 h-4" aria-hidden="true" />
                  <span>{t('arena.sngPlayNew')}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleDealNext}
                className="min-h-[42px] px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-sm font-semibold text-slate-950 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>{t('table.dealNext')}</span>
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-slate-950/15 text-slate-950">
                  Enter
                </kbd>
              </button>
            )}
          </div>
        </div>

        {/* SNG Tournament Finish Banner (Victory or Elimination) */}
        {sngStatus.isFinished && (
          <div
            data-testid="sng-finished-banner"
            className={`rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
              sngStatus.heroWon
                ? 'bg-amber-400/15 border-amber-400/50 text-amber-100'
                : 'bg-rose-500/12 border-rose-400/45 text-rose-100'
            }`}
          >
            <span className="inline-flex items-center gap-2 font-semibold">
              <Trophy
                className={`w-4 h-4 shrink-0 ${
                  sngStatus.heroWon ? 'text-amber-300' : 'text-rose-300'
                }`}
                aria-hidden="true"
              />
              <span>
                {sngStatus.heroWon
                  ? t('arena.sngVictoryBanner')
                  : locale === 'zh-CN'
                    ? `${t('arena.sngEliminatedBanner')}（第 ${sngStatus.heroFinishPlace ?? sngStatus.totalSeats} / ${sngStatus.totalSeats} 名）`
                    : `${t('arena.sngEliminatedBanner')} (#${sngStatus.heroFinishPlace ?? sngStatus.totalSeats} of ${sngStatus.totalSeats})`}
              </span>
            </span>
            <span className="font-mono text-[11px] opacity-90">
              {locale === 'zh-CN'
                ? `SNG 战绩：${arenaStore.sngWins} 胜 / ${arenaStore.sngPlayed} 场`
                : `SNG Record: ${arenaStore.sngWins}W / ${arenaStore.sngPlayed} played`}
            </span>
          </div>
        )}

        {/* Visual Best-5 Showdown Comparison with Gold Decider Highlight */}
        {activeTable.board.length === 5 &&
          activeTable.seats[0]?.cards &&
          !activeTable.seats[0].folded &&
          (() => {
            const heroSeat = activeTable.seats[0];
            const rival = activeTable.seats.find(
              (s) => !s.isHero && !s.folded && Boolean(s.cards)
            );
            if (!rival || !heroSeat.cards || !rival.cards) return null;
            const cmp = compareShowdownCards(heroSeat.cards, rival.cards, activeTable.board);
            const decSet = new Set(cmp.decidingCardKeys);
            return (
              <div
                data-testid="arena-showdown-best5"
                className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5 border-t border-emerald-500/20"
              >
                <div className="space-y-1.5">
                  <span className="text-[11px] text-emerald-300 font-medium block">
                    {t('common.hero')} · {cmp.heroEval.label}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {cmp.heroEval.bestFive.map((c, idx) => (
                      <PlayingCard
                        key={idx}
                        card={c}
                        fourColor={prefs.fourColorDeck}
                        size="sm"
                        highlightState={decSet.has(cardKey(c)) ? 'decider' : 'used'}
                      />
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <span className="text-[11px] text-sky-300 font-medium block">
                    {rival.name} · {cmp.villainEval.label}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {cmp.villainEval.bestFive.map((c, idx) => (
                      <PlayingCard
                        key={idx}
                        card={c}
                        fourColor={prefs.fourColorDeck}
                        size="sm"
                        highlightState={decSet.has(cardKey(c)) ? 'decider' : 'used'}
                      />
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

        {/* Run It Twice dual-board display */}
        {activeTable.runItTwiceBoards && (
          <div
            data-testid="run-it-twice-boards"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5 border-t border-emerald-500/20"
          >
            {activeTable.runItTwiceBoards.map((boardCards, boardIdx) => (
              <div
                key={boardIdx}
                className="flex flex-wrap items-center gap-2.5 bg-[#09120F] border border-[#1E312B] rounded-lg px-3 py-2"
              >
                <span className="text-xs font-mono font-semibold text-emerald-300 whitespace-nowrap shrink-0">
                  {boardIdx === 0 ? t('arena.board1') : t('arena.board2')}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {boardCards.map((c, idx) => (
                    <PlayingCard
                      key={`${boardIdx}-${idx}`}
                      card={c}
                      fourColor={prefs.fourColorDeck}
                      size="sm"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Rabbit Hunt revealed community cards */}
        {activeTable.rabbitHuntBoard && activeTable.rabbitHuntBoard.length > 0 && (
          <div
            data-testid="rabbit-hunt-board"
            className="flex flex-wrap items-center gap-3 pt-3 border-t border-amber-400/25"
          >
            <span className="text-xs font-mono font-semibold text-amber-300 inline-flex items-center gap-1.5 shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{t('arena.rabbitBoard')}</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {activeTable.rabbitHuntBoard.map((c, idx) => (
                <PlayingCard
                  key={`rabbit-${idx}`}
                  card={c}
                  fourColor={prefs.fourColorDeck}
                  size="md"
                  highlightState={idx >= activeTable.board.length ? 'decider' : 'none'}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  ) : isHeroTurn ? (
    <div className={theaterMode ? 'space-y-1.5' : 'space-y-2.5'}>
      {liveCoachAlertNode}
      {/* Reserved 24px context strip so Fold/Check/Call/Raise buttons never shift vertically */}
      <div className="min-h-[24px] flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
        {livePotOdds && (
          <span
            data-testid="live-pot-odds-pill"
            className="px-2 py-0.5 rounded-md bg-sky-500/12 border border-sky-400/35 text-sky-200"
          >
            {t('arena.potOddsNeed')} {livePotOdds.reqEqPct.toFixed(1)}% ·{' '}
            {livePotOdds.oddsRatio.toFixed(1)}:1
          </span>
        )}
        {activeTable.phase !== 'PREFLOP' && liveSprLabel && (
          <span
            data-testid="live-spr-pill"
            className="px-2 py-0.5 rounded-md bg-[#121D19] border border-[#253832] text-slate-300"
          >
            {liveSprLabel}
          </span>
        )}
        {isHeroCallOnly && (
          <span
            data-testid="hero-call-only-pill"
            className="px-2 py-0.5 rounded-md bg-amber-500/12 border border-amber-400/35 text-amber-200 font-sans"
          >
            {locale === 'zh-CN'
              ? '短筹全下未重开加注（仅可跟注或弃牌）'
              : 'Short all-in — raising not reopened (Call or Fold only)'}
          </span>
        )}
        {rngEnabled && (
          <button
            type="button"
            data-testid="rng-roll-chip"
            onClick={() => setRngRoll(Math.floor(Math.random() * 100) + 1)}
            className={`px-2 py-0.5 rounded-md border inline-flex items-center gap-1 font-semibold transition-colors cursor-pointer whitespace-nowrap ${rngChipClass}`}
            title={t('arena.rngDesc')}
          >
            <Dices className="w-3 h-3" aria-hidden="true" />
            <span>
              {t('arena.rngRoll')} {rngRoll}
            </span>
          </button>
        )}
      </div>

      <div className={theaterMode ? 'flex flex-wrap items-center gap-2 sm:gap-3' : 'space-y-3'}>
        <div
          className={`flex flex-wrap items-center gap-2 sm:gap-2.5 ${theaterMode ? 'flex-1 min-w-0 sm:min-w-[300px]' : ''}`}
        >
          <button
            type="button"
            data-testid="hero-fold-btn"
            onClick={() => {
              if (legal.canFold) {
                handleHeroAction('fold');
              } else {
                setConfirmFreeFoldOpen(true);
              }
            }}
            title={!legal.canFold ? t('arena.freeFoldTitle') : undefined}
            className={`flex-1 min-w-[96px] min-h-[42px] px-4 py-2 rounded-lg border text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors ${
              legal.canFold
                ? 'bg-[#16211D] hover:bg-[#20302A] border-[#2B3E37] text-slate-200'
                : 'bg-[#101715]/70 hover:bg-[#18221F] border-[#1F2C27] text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>{t('common.fold')}</span>
            <kbd
              className={`hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded border ${
                legal.canFold
                  ? 'bg-black/35 text-slate-300 border-white/10'
                  : 'bg-black/25 text-slate-300 border-white/10'
              }`}
            >
              F
            </kbd>
          </button>
          {legal.canCheck ? (
            <button
              type="button"
              onClick={() => handleHeroAction('check')}
              className="flex-1 min-w-[106px] min-h-[42px] px-4 py-2 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-sm font-semibold text-amber-200 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span>{t('common.check')}</span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-amber-950/50 text-amber-300/80 border border-amber-400/25">
                C
              </kbd>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleHeroAction('call')}
              className="flex-1 min-w-[118px] min-h-[42px] px-4 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sm font-semibold text-sky-200 font-mono tabular-nums inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span>
                {t('common.call')} {formatChips(legal.callAmountBb, chipDisplay, { compact: true })}
              </span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-sky-950/60 text-sky-300/80 border border-sky-400/25">
                C
              </kbd>
            </button>
          )}
          {legal.canBetOrRaise && (
            <button
              type="button"
              data-testid="hero-raise-btn"
              onClick={() => handleHeroAction('raise', raiseAmount)}
              className="flex-1 min-w-[144px] min-h-[42px] px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-sm font-semibold text-slate-950 font-mono tabular-nums inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span>
                {isRaiseAllIn
                  ? t('common.allIn')
                  : legal.isBet
                    ? t('common.bet')
                    : t('common.raise')}{' '}
                {formatChips(raiseAmount, chipDisplay, { compact: true })}
              </span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-slate-950/15 text-slate-950">
                R
              </kbd>
            </button>
          )}
        </div>

        {legal.canBetOrRaise && (
          <div
            className={`flex flex-wrap items-center gap-2 sm:gap-3 bg-[#0A100E] border border-[#1B2823] rounded-lg px-3 py-1 sm:px-3.5 ${
              theaterMode ? 'flex-1 min-w-0 sm:min-w-[320px]' : ''
            }`}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {(activeTable.phase === 'PREFLOP'
                ? (() => {
                    const preflopBase = Math.max(1, activeTable.currentBetBb);
                    return [
                      { label: '2.2x', val: roundBb(preflopBase * 2.2) },
                      { label: '2.5x', val: roundBb(preflopBase * 2.5) },
                      { label: '3x', val: roundBb(preflopBase * 3) },
                      { label: '4x', val: roundBb(preflopBase * 4) },
                      { label: t('common.allIn'), val: legal.maxTotalBetBb },
                    ];
                  })()
                : activeTable.currentBetBb > 0
                  ? [
                      { label: '2.2x', val: roundBb(activeTable.currentBetBb * 2.2) },
                      { label: '2.5x', val: roundBb(activeTable.currentBetBb * 2.5) },
                      { label: '3x', val: roundBb(activeTable.currentBetBb * 3) },
                      {
                        label: t('common.pot'),
                        val: roundBb(
                          activeTable.currentBetBb + activeTable.potBb + legal.callAmountBb
                        ),
                      },
                      { label: t('common.allIn'), val: legal.maxTotalBetBb },
                    ]
                  : [
                      { label: '33%', val: roundBb(activeTable.potBb * 0.33) },
                      { label: '50%', val: roundBb(activeTable.potBb * 0.5) },
                      { label: '75%', val: roundBb(activeTable.potBb * 0.75) },
                      { label: t('common.pot'), val: roundBb(activeTable.potBb) },
                      { label: t('common.allIn'), val: legal.maxTotalBetBb },
                    ]
              ).map((preset) => {
                const snapped = snapRaiseBb(
                  preset.val,
                  chipDisplay,
                  legal.minTotalBetBb,
                  legal.maxTotalBetBb
                );
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setRaiseAmount(snapped);
                      if (prefs.soundEnabled) {
                        sharedCasinoSoundEngine.enabled = true;
                        sharedCasinoSoundEngine.playUiTick();
                      }
                    }}
                    className="min-h-[38px] px-2.5 py-1.5 text-xs font-mono rounded-md bg-[#141E1B] hover:bg-[#1F2F29] border border-[#273A33] text-slate-200 inline-flex items-center justify-center cursor-pointer whitespace-nowrap"
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 min-w-[140px] flex items-center gap-3">
              <label htmlFor="table-raise-slider" className="sr-only">
                {t('table.ariaRaiseSlider')}
              </label>
              <input
                id="table-raise-slider"
                type="range"
                min={legal.minTotalBetBb}
                max={legal.maxTotalBetBb}
                step={getSliderStepBb(chipDisplay)}
                value={raiseAmount}
                onChange={(e) =>
                  setRaiseAmount(
                    snapRaiseBb(
                      Number(e.target.value),
                      chipDisplay,
                      legal.minTotalBetBb,
                      legal.maxTotalBetBb
                    )
                  )
                }
                className="w-full h-9 accent-emerald-500 cursor-pointer touch-pan-x [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5"
              />
              <span className="font-mono tabular-nums text-xs text-emerald-300 min-w-[4.75rem] text-right shrink-0">
                {formatChips(raiseAmount, chipDisplay, { compact: true })}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  ) : (
    <div className="space-y-2.5">
      {liveCoachAlertNode}
      <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs text-slate-400 py-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span>
            {heroSeat.folded
              ? t('table.foldedWait')
              : `${t('table.waitingFor')} ${activeActorName ?? '...'}`}
          </span>
          {canShowPreActions && (
            <div className="flex flex-wrap items-center gap-1.5" role="group">
              <button
                type="button"
                data-testid="pre-action-check-fold"
                aria-pressed={preAction === 'check_fold'}
                onClick={() =>
                  setPreAction((prev) => (prev === 'check_fold' ? 'none' : 'check_fold'))
                }
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  preAction === 'check_fold'
                    ? 'bg-rose-500/15 border-rose-400/50 text-rose-200 font-semibold'
                    : 'bg-[#121D19] hover:bg-[#1B2B25] border-[#253832] text-slate-300'
                }`}
              >
                {t('arena.preCheckFold')}
              </button>
              <button
                type="button"
                data-testid="pre-action-auto-check"
                aria-pressed={preAction === 'auto_check'}
                onClick={() =>
                  setPreAction((prev) => (prev === 'auto_check' ? 'none' : 'auto_check'))
                }
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  preAction === 'auto_check'
                    ? 'bg-amber-400/15 border-amber-400/50 text-amber-200 font-semibold'
                    : 'bg-[#121D19] hover:bg-[#1B2B25] border-[#253832] text-slate-300'
                }`}
              >
                {t('arena.preAutoCheck')}
              </button>
            </div>
          )}
        </div>
        {heroSeat.folded && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="jump-to-result-btn"
              onClick={handleJumpToResult}
              className="px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-lg bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/50 text-emerald-200 cursor-pointer whitespace-nowrap"
            >
              {t('table.jumpToResult')}
            </button>
            <button
              type="button"
              data-testid="skip-next-hand-btn"
              onClick={handleDealNext}
              className="px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg bg-[#141E1B] hover:bg-[#1F2F29] border border-[#283B34] text-slate-300 cursor-pointer whitespace-nowrap"
            >
              {t('table.nextHandShort')}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const renderCardsText = (cards: Card[] | null) =>
    cards ? (
      <span className="inline-flex items-center gap-1 font-mono">
        {cards.map((c, i) => (
          <span
            key={i}
            className={c.suit === 'h' || c.suit === 'd' ? 'text-rose-300' : 'text-slate-100'}
          >
            {c.rank}
            {SUIT_GLYPH[c.suit]}
          </span>
        ))}
      </span>
    ) : (
      <span className="text-slate-400">--</span>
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
    <div className="space-y-4">
      {/* Compact 4-Tab Switcher: HUD | Session | Log | Replay */}
      <div
        role="tablist"
        aria-label={t('table.ariaAnalyticsTabs')}
        className="grid grid-cols-4 gap-1 p-1 bg-[#0A100E] border border-[#1B2823] rounded-lg"
      >
        <button
          id="arena-tab-hud"
          type="button"
          role="tab"
          aria-selected={rightTab === 'hud'}
          aria-controls="arena-panel-hud"
          onClick={() => setRightTab('hud')}
          className={`py-1.5 px-1 text-[11px] sm:text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
            rightTab === 'hud' ? 'bg-[#192823] text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('arena.tabHud')}
        </button>
        <button
          id="arena-tab-session"
          type="button"
          role="tab"
          data-testid="arena-tab-session"
          aria-selected={rightTab === 'session'}
          aria-controls="arena-panel-session"
          onClick={() => setRightTab('session')}
          className={`py-1.5 px-1 text-[11px] sm:text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
            rightTab === 'session'
              ? 'bg-[#192823] text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('arena.tabSession')}
        </button>
        <button
          id="arena-tab-feed"
          type="button"
          role="tab"
          aria-selected={rightTab === 'feed'}
          aria-controls="arena-panel-feed"
          onClick={() => setRightTab('feed')}
          className={`py-1.5 px-1 text-[11px] sm:text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
            rightTab === 'feed' ? 'bg-[#192823] text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('arena.tabFeed')} ({displayedActionLog.length})
        </button>
        <button
          id="arena-tab-replay"
          type="button"
          role="tab"
          data-testid="arena-tab-replay"
          aria-selected={rightTab === 'replay'}
          aria-controls="arena-panel-replay"
          onClick={() => setRightTab('replay')}
          className={`py-1.5 px-1 text-[11px] sm:text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
            rightTab === 'replay'
              ? 'bg-[#192823] text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('arena.tabReplay')} ({replayHistory.length})
        </button>
      </div>

      {rightTab === 'hud' ? (
        <div
          id="arena-panel-hud"
          role="tabpanel"
          aria-labelledby="arena-tab-hud"
          className="space-y-5"
        >
          {/* Live Opponent HUD Table */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">{t('arena.hudTitle')}</h2>
              {activeTable.config.blindReadMode && (
                <span className="text-[11px] font-mono text-amber-300">{t('arena.hudHidden')}</span>
              )}
            </div>

            <div className="overflow-x-auto border border-[#1B2823] rounded-lg bg-[#0A100E]">
              <table className="w-full text-left text-[11px] font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-[#1B2823] text-slate-400">
                    <th className="py-2 px-2 font-medium">{t('arena.hudColPlayer')}</th>
                    <th className="py-2 px-1 text-right font-medium">
                      {locale === 'zh-CN' ? '筹码' : 'Stack'}
                    </th>
                    <th className="py-2 px-1.5 font-medium">{t('arena.hudColStyle')}</th>
                    <th
                      className="py-2 px-1 text-right font-medium cursor-help underline decoration-dotted decoration-slate-600 underline-offset-2"
                      title={locale === 'zh-CN' ? '已观察的手牌数量' : 'Hands observed at this table'}
                    >
                      {t('arena.hudColHands')}
                    </th>
                    <th
                      className="py-2 px-1 text-right font-medium cursor-help underline decoration-dotted decoration-slate-600 underline-offset-2"
                      title={
                        locale === 'zh-CN'
                          ? '主动入池率（VPIP）：翻前主动跟注或加注的频率'
                          : 'VPIP (Voluntarily Put Money In Pot): % of hands entered preflop'
                      }
                    >
                      {t('arena.hudColVpip')}
                    </th>
                    <th
                      className="py-2 px-1 text-right font-medium cursor-help underline decoration-dotted decoration-slate-600 underline-offset-2"
                      title={
                        locale === 'zh-CN'
                          ? '翻前加注率（PFR）：翻前主动加注或再加注的频率'
                          : 'PFR (Preflop Raise): % of hands raised preflop'
                      }
                    >
                      {t('arena.hudColPfr')}
                    </th>
                    <th
                      className="py-2 px-1 text-right font-medium cursor-help underline decoration-dotted decoration-slate-600 underline-offset-2"
                      title={
                        locale === 'zh-CN'
                          ? '3-Bet 率（3B）：面对开池时翻前再加注的频率'
                          : '3B (3-Bet %): % of times player re-raises an open preflop'
                      }
                    >
                      {t('arena.hudCol3b')}
                    </th>
                    <th
                      className="py-2 px-1.5 text-right font-medium cursor-help underline decoration-dotted decoration-slate-600 underline-offset-2"
                      title={
                        locale === 'zh-CN'
                          ? '激进因子（AF）：翻后下注与加注次数 ÷ 跟注次数'
                          : 'AF (Aggression Factor): postflop (bets + raises) ÷ calls'
                      }
                    >
                      {t('arena.hudColAf')}
                    </th>
                  </tr>
                </thead>
                <tbody data-testid="opponent-hud-rows">
                  {activeTable.seats
                    .filter((s) => !s.isHero)
                    .map((bot) => {
                      const hud = computeHudDisplay(bot.stats);
                      const note = arenaStore.opponentNotes[bot.name] ?? EMPTY_OPPONENT_NOTE;
                      const isActing = activeTable.actingSeatIndex === bot.seatIndex;
                      const styleLabel = activeTable.config.blindReadMode
                        ? t('arena.hiddenTag')
                        : translateArchetype(locale, bot.archetype);
                      const compactStyleLabel = activeTable.config.blindReadMode
                        ? t('arena.hiddenTag')
                        : locale === 'zh-CN'
                          ? (ARCHETYPE_SHORT_ZH[bot.archetype] ?? styleLabel)
                          : (ARCHETYPE_SHORT[bot.archetype] ?? styleLabel);
                      return (
                        <tr
                          key={bot.seatIndex}
                          data-testid={`opponent-hud-row-${bot.seatIndex}`}
                          onClick={() => setInspectedSeatIndex(bot.seatIndex)}
                          className={`border-b border-[#141E1B] last:border-0 hover:bg-[#14201C] transition-colors cursor-pointer ${
                            isActing ? 'bg-emerald-500/10' : bot.folded ? 'bg-[#080C0B]' : ''
                          }`}
                        >
                          <td className="py-2 px-2 text-slate-200 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectedSeatIndex(bot.seatIndex);
                              }}
                              className={`inline-flex items-center gap-1.5 text-left hover:text-emerald-300 cursor-pointer ${
                                bot.folded ? 'text-slate-400' : ''
                              }`}
                            >
                              <span
                                className={`inline-block w-2 h-2 rounded-full shrink-0 ${COLOR_TAG_DOT[note.colorTag]}`}
                                aria-hidden="true"
                              />
                              <span className={bot.folded ? 'text-slate-400' : 'text-emerald-400'}>
                                {bot.position}
                              </span>
                              <span className={bot.folded ? 'line-through decoration-slate-500' : ''}>
                                {bot.name.split(' ')[1] ?? bot.name}
                              </span>
                            </button>
                          </td>
                          <td
                            data-testid={`hud-stack-${bot.seatIndex}`}
                            className={`py-2 px-1 text-right whitespace-nowrap ${
                              bot.folded ? 'text-slate-400' : 'text-slate-200 font-semibold'
                            }`}
                          >
                            {formatChips(bot.stackBb, chipDisplay, { compact: true })}
                          </td>
                          <td
                            className="py-2 px-1.5 text-slate-300 whitespace-nowrap"
                            title={styleLabel}
                          >
                            {activeTable.config.blindReadMode ? (
                              <span className="text-amber-300">{compactStyleLabel}</span>
                            ) : (
                              compactStyleLabel
                            )}
                          </td>
                          <td className="py-2 px-1 text-right text-slate-400">
                            {bot.stats.handsDealt}
                          </td>
                          <td className="py-2 px-1 text-right text-slate-200">{hud.vpipPct}%</td>
                          <td className="py-2 px-1 text-right text-slate-300">{hud.pfrPct}%</td>
                          <td className="py-2 px-1 text-right text-sky-300">
                            {hud.threeBetPct}%
                          </td>
                          <td className="py-2 px-1.5 text-right text-amber-300">{hud.af}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Exploitative EV Audit (hidden when Coach Mode is Off) */}
          {coachMode !== 'off' && (
            <div className="border-t border-[#1C2A25] pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">{t('table.auditTitle')}</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="toggle-math-tutor"
                    onClick={toggleMathTutor}
                    aria-pressed={mathTutorEnabled}
                    title={t('arena.mathTutorTitle')}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-md border inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                      mathTutorEnabled
                        ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                        : 'bg-[#0A100E] border-[#22332D] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Calculator className="w-3 h-3" aria-hidden="true" />
                    <span>{t('arena.mathTutorToggle')}</span>
                  </button>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {activeTable.heroAudits.length}{' '}
                    {activeTable.heroAudits.length === 1
                      ? t('table.actionSingular')
                      : t('table.actionPlural')}
                  </span>
                </div>
              </div>

              {activeTable.heroAudits.length === 0 ? (
                <p className="text-xs text-slate-400 bg-[#0A100E] border border-[#1B2823] rounded-lg p-3.5 leading-relaxed">
                  {t('table.auditEmpty')}
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                  {activeTable.heroAudits.map((audit, idx) => {
                    const mb = audit.mathBreakdown;
                    const drawLabel =
                      mb?.drawKind === 'flush'
                        ? t('arena.drawKind.flush')
                        : mb?.drawKind === 'oesd'
                          ? t('arena.drawKind.oesd')
                          : mb?.drawKind === 'gutshot'
                            ? t('arena.drawKind.gutshot')
                            : mb?.drawKind === 'combo_oesd'
                              ? t('arena.drawKind.combo_oesd')
                              : mb?.drawKind === 'combo_gutshot'
                                ? t('arena.drawKind.combo_gutshot')
                                : '';
                    return (
                      <div
                        key={idx}
                        className="bg-[#0A100E] border border-[#1B2823] rounded-lg p-3 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-slate-300">
                            {translateStreetLabel(locale, audit.street)} ·{' '}
                            {formatArenaAction(
                              locale,
                              audit.chosenActionSpec,
                              audit.chosenAction,
                              chipDisplay
                            )}
                          </span>
                          <GradeBadge
                            grade={audit.grade}
                            metricLabel={
                              audit.noteSpec?.toCallBb && audit.noteSpec.toCallBb > 0
                                ? `${t('metric.potOddsPrefix')} ${audit.noteSpec.reqEqPct}%`
                                : undefined
                            }
                            size="sm"
                          />
                        </div>
                        <p className="text-slate-400 leading-relaxed">
                          {formatArenaAuditNote(locale, audit.noteSpec, audit.note, chipDisplay)}
                        </p>
                        {mathTutorEnabled && mb && (
                          <div
                            data-testid="audit-math-breakdown"
                            className="mt-1.5 pt-2 border-t border-[#1A2924] space-y-1.5 text-[11px] font-mono tabular-nums"
                          >
                            {mb.effectiveCallBb > 0 && (
                              <div className="text-sky-200/95 leading-snug">
                                <span className="text-slate-400 font-sans">
                                  {t('arena.mathPotOddsLabel')}:{' '}
                                </span>
                                {formatChips(mb.effectiveCallBb, chipDisplay, { compact: true })} ÷ (
                                {formatChips(mb.effectivePotBeforeCallBb, chipDisplay, {
                                  compact: true,
                                })}{' '}
                                + {formatChips(mb.effectiveCallBb, chipDisplay, { compact: true })})
                                {' = '}
                                <span className="font-semibold text-sky-300">
                                  {mb.requiredEquityPct.toFixed(1)}%
                                </span>{' '}
                                <span className="text-slate-400">
                                  ({mb.oddsRatio.toFixed(1)}:1)
                                </span>
                              </div>
                            )}
                            {mb.cleanDrawOuts > 0 &&
                              mb.exactDrawHitPct !== undefined &&
                              mb.ruleOf42Pct !== undefined && (
                                <div className="text-emerald-200/95 leading-snug">
                                  <span className="text-slate-400 font-sans">
                                    {t('arena.mathDrawEquityLabel')} ({drawLabel}):{' '}
                                  </span>
                                  {mb.cleanDrawOuts} × {mb.street === 'flop' ? '4' : '2'} ≈{' '}
                                  <span className="font-semibold text-emerald-300">
                                    {mb.ruleOf42Pct}%
                                  </span>{' '}
                                  <span className="text-slate-400 font-sans">
                                    ({mb.street === 'flop'
                                      ? t('arena.mathRuleOf4')
                                      : t('arena.mathRuleOf2')}
                                    {' · '}
                                    {t('arena.mathExactLabel')}{' '}
                                    <span className="font-mono text-slate-300">
                                      {mb.exactDrawHitPct.toFixed(1)}%
                                    </span>
                                    )
                                  </span>
                                </div>
                              )}
                            {mb.directOddsFavorable !== undefined ? (
                              <p
                                className={`font-sans text-[11px] ${
                                  mb.directOddsFavorable ? 'text-emerald-300' : 'text-amber-300'
                                }`}
                              >
                                {mb.directOddsFavorable
                                  ? t('arena.mathOddsGood')
                                  : t('arena.mathOddsNeedImplied')}
                              </p>
                            ) : (
                              mb.street === 'river' &&
                              mb.effectiveCallBb > 0 && (
                                <p className="font-sans text-[11px] text-slate-400">
                                  {t('arena.mathRiverBreakeven')}
                                </p>
                              )
                            )}
                            {onOpenMathLab &&
                              (audit.grade === 'Mistake' || audit.grade === 'Blunder') &&
                              mb.effectiveCallBb > 0 && (
                                <button
                                  type="button"
                                  onClick={onOpenMathLab}
                                  className="font-sans text-[11px] text-emerald-400 hover:text-emerald-300 underline underline-offset-2 cursor-pointer"
                                >
                                  {t('arena.mathPracticeLink')}
                                </button>
                              )}
                          </div>
                        )}
                        {(() => {
                          const drillTarget = mapAuditToDrillTarget(audit);
                          const canRetryFlashback =
                            !isFlashback &&
                            activeTable.phase === 'SHOWDOWN' &&
                            replayHistory.some((r) => r.handNumber === activeTable.handNumber);
                          if (!drillTarget && !canRetryFlashback) return null;
                          return (
                            <div
                              data-testid="audit-coaching-actions"
                              className="pt-1.5 flex flex-wrap items-center gap-2 border-t border-[#16231F]"
                            >
                              {drillTarget && onNavigateDrill && (
                                <button
                                  type="button"
                                  data-testid={`audit-drill-cta-${drillTarget.module}`}
                                  onClick={() => onNavigateDrill(drillTarget.module)}
                                  className="px-2 py-1 text-[11px] font-medium rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 transition-colors cursor-pointer"
                                >
                                  {locale === 'zh-CN' ? drillTarget.labelZh : drillTarget.labelEn}
                                </button>
                              )}
                              {canRetryFlashback && (
                                <button
                                  type="button"
                                  data-testid="audit-retry-flashback-btn"
                                  onClick={() => handleRetryAuditInFlashback(audit.street)}
                                  className="px-2 py-1 text-[11px] font-medium rounded-md bg-amber-400/12 hover:bg-amber-400/22 border border-amber-400/35 text-amber-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <GitBranch className="w-3 h-3" aria-hidden="true" />
                                  <span>
                                    {locale === 'zh-CN' ? '闪回重打此手' : 'Retry in Flashback'}
                                  </span>
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Compact Arena Challenges Card directly visible in the default HUD rail */}
          {!isFlashback && (
            <div
              data-testid="hud-arena-challenges"
              className="space-y-2 pt-3 border-t border-[#1B2823]"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>{t('arena.challengesHeading')}</span>
                </h2>
                <span className="text-[11px] font-mono tabular-nums text-amber-300/90">
                  {arenaStore.completedChallengeIds.length} / {ARENA_CHALLENGES.length}
                </span>
              </div>
              <div className="space-y-1.5">
                {sessionChallenges.map(({ spec, current, target, completed }) => {
                  const pct = Math.min(100, Math.round((current / Math.max(1, target)) * 100));
                  return (
                    <div
                      key={spec.id}
                      data-testid={`hud-challenge-${spec.id}`}
                      className={`rounded-lg border px-2.5 py-2 space-y-1.5 ${
                        completed
                          ? 'bg-emerald-500/10 border-emerald-400/40'
                          : 'bg-[#0A100E] border-[#1B2823]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white leading-snug">
                            {locale === 'zh-CN' ? spec.titleZh : spec.titleEn}
                            {completed && (
                              <span className="ml-1.5 text-[10px] font-mono text-emerald-300">
                                ✓ {t('arena.challengeDone')}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                            {locale === 'zh-CN' ? spec.descZh : spec.descEn}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleLaunchChallenge(spec)}
                          className="px-2 py-1 text-[10px] font-semibold rounded bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-200 inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-2.5 h-2.5" aria-hidden="true" />
                          <span>{t('arena.challengeLaunch')}</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1 rounded-full bg-[#16211D] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-[width] duration-200 ${
                              completed ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                            style={{ width: `${completed ? 100 : pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                          {completed ? `${target}/${target}` : `${current}/${target}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : rightTab === 'session' ? (
        /* Persistent Bankroll, Session P&L Graph, Hero HUD & Challenges Tab */
        <div
          id="arena-panel-session"
          role="tabpanel"
          aria-labelledby="arena-tab-session"
          data-testid="arena-panel-session"
        >
          <SessionGraphSvg
            points={arenaStore.sessionPoints}
            bankrollBb={arenaStore.bankrollBb}
            sessionNetBb={arenaStore.sessionNetBb}
            sessionHands={arenaStore.sessionHands}
            heroLifetime={arenaStore.heroLifetime}
            chipDisplay={chipDisplay}
            challenges={sessionChallenges}
            onResetBankroll={() => arenaStore.resetBankroll()}
            onLaunchChallenge={handleLaunchChallenge}
          />

          {/* 10-Stamp Showdown Hand Collection & SNG Record */}
          <div
            data-testid="hand-stamp-collection"
            className="mt-4 bg-[#0A100E] border border-[#1B2823] rounded-xl p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white">{t('arena.handStampsTitle')}</span>
              <span className="font-mono tabular-nums text-emerald-300">
                {arenaStore.handStamps.length} / {ALL_SHOWDOWN_STAMPS.length}
                {arenaStore.sngPlayed > 0
                  ? ` · SNG ${arenaStore.sngWins}/${arenaStore.sngPlayed}`
                  : ''}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {ALL_SHOWDOWN_STAMPS.map((stamp) => {
                const earned = arenaStore.handStamps.includes(stamp);
                const lbl = locale === 'zh-CN' ? STAMP_LABELS[stamp].zh : STAMP_LABELS[stamp].en;
                return (
                  <div
                    key={stamp}
                    className={`px-2 py-1 rounded-md border text-[11px] flex items-center justify-between ${
                      earned
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 font-medium'
                        : 'bg-[#0E1513] border-[#1A2622] text-slate-400'
                    }`}
                  >
                    <span className="truncate">{lbl}</span>
                    <span>{earned ? '✓' : '·'}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : rightTab === 'feed' ? (
        /* Live or Replayed Table Action Feed Tab */
        <div
          id="arena-panel-feed"
          role="tabpanel"
          aria-labelledby="arena-tab-feed"
          className="space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">
              {replayRecord ? t('arena.replayFeedLabel') : t('table.actionFeedTitle')}
            </h3>
            {replayRecord && (
              <span className="text-[11px] font-mono text-amber-300">
                {handLabelText(replayRecord.handNumber)}
              </span>
            )}
          </div>
          <ol className="space-y-1 max-h-[480px] overflow-y-auto text-xs font-mono pr-1">
            {displayedActionLog.map((item, idx) => (
              <li
                key={idx}
                className="flex items-center justify-between gap-2 py-1.5 border-b border-[#182130] last:border-0"
              >
                <span className="text-slate-300 truncate">
                  <span className="text-emerald-400 mr-1.5">{item.position}</span>
                  {formatSeatDisplayName(locale, item.seatName, item.isHero)}
                </span>
                <span className="text-slate-400 shrink-0">
                  {formatArenaAction(locale, item.actionSpec, item.text, chipDisplay, 'log')}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        /* Hand History Replay Tab */
        <div
          id="arena-panel-replay"
          role="tabpanel"
          aria-labelledby="arena-tab-replay"
          data-testid="arena-panel-replay"
          className="space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">{t('arena.replayTitle')}</h3>
            {replayHistory.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="export-session-btn"
                  onClick={() => {
                    const text = exportSessionHandsText(replayHistory, chipDisplay);
                    downloadTextFile('turnriver-session-hands.txt', text);
                  }}
                  className="px-2 py-1 text-[11px] font-medium rounded-md bg-[#141E1B] hover:bg-[#1F2F29] border border-[#273A33] text-emerald-300 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3 h-3" aria-hidden="true" />
                  <span>{t('arena.exportSession')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReplayHistory([]);
                    exitReplay();
                  }}
                  className="text-[11px] text-slate-400 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  {t('arena.replayClear')}
                </button>
              </div>
            )}
          </div>
          {replayHistory.length === 0 ? (
            <p className="text-xs text-slate-400 bg-[#0A100E] border border-[#1B2823] rounded-lg p-3.5 leading-relaxed">
              {t('arena.replayEmpty')}
            </p>
          ) : (
            <ol className="space-y-1.5 max-h-[480px] overflow-y-auto pr-1">
              {replayHistory.map((rec) => {
                const selected = replayRecord?.id === rec.id;
                const netLabel =
                  rec.netBb > 0
                    ? t('arena.replayWon')
                    : rec.netBb < 0
                      ? t('arena.replayLost')
                      : t('arena.replayEven');
                return (
                  <li key={rec.id}>
                    <button
                      type="button"
                      data-testid="replay-hand-item"
                      onClick={() => startReplay(rec)}
                      className={`w-full text-left rounded-lg border px-3 py-2 text-xs cursor-pointer transition-colors ${
                        selected
                          ? 'bg-emerald-500/10 border-emerald-400/50'
                          : 'bg-[#0A100E] border-[#1B2823] hover:border-emerald-500/40'
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-mono text-slate-300">
                          {handLabelText(rec.handNumber)}
                        </span>
                        {renderCardsText(rec.heroCards)}
                        <span
                          className={`font-mono tabular-nums ${
                            rec.netBb > 0
                              ? 'text-emerald-300'
                              : rec.netBb < 0
                                ? 'text-rose-300'
                                : 'text-slate-300'
                          }`}
                        >
                          {netLabel} {formatSignedChips(rec.netBb, chipDisplay, { compact: true })}
                        </span>
                      </span>
                      <span className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span className="font-mono tabular-nums">
                          {t('common.pot')} {formatChips(rec.totalPotBb, chipDisplay, { compact: true })}
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          <History className="w-3 h-3" aria-hidden="true" />
                          {t('arena.replayWatch')}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </div>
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
      <button
        type="button"
        data-testid="exit-flashback-btn"
        onClick={handleExitFlashback}
        className="px-3 py-1 text-xs font-semibold rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{t('arena.exitFlashback')}</span>
      </button>
    </div>
  ) : null;

  return (
    <div
      ref={arenaRootRef}
      data-testid={theaterMode ? 'arena-theater-container' : 'arena-standard-container'}
      className={
        theaterMode
          ? 'fixed inset-0 z-40 bg-[#080B11] flex flex-col overflow-hidden'
          : 'space-y-3 sm:space-y-5 pb-10'
      }
    >
      {/* Header Bar: Compact Single-Row Scrollable Cinema Bar in Theater Mode (<lg), Full Config Toolbar in Standard Mode */}
      {theaterMode ? (
        <div className="relative border-b border-[#1B2823] bg-[#0A100E] shrink-0">
          <div className="no-scrollbar flex flex-nowrap lg:flex-wrap items-center justify-between gap-2 lg:gap-2.5 px-2.5 py-1.5 pr-8 lg:px-4 lg:py-2.5 lg:pr-4 overflow-x-auto lg:overflow-visible">
            <div className="flex flex-nowrap lg:flex-wrap items-center gap-1.5 lg:gap-2.5 shrink-0">
              <span
                data-testid="arena-config-badge"
                className="px-2 py-0.5 text-[11px] lg:text-xs font-mono rounded-md bg-[#121D19] border border-[#253832] text-emerald-300 whitespace-nowrap shrink-0"
              >
                {configBadgeText}
              </span>
              <span className="text-xs font-mono text-emerald-400 font-semibold whitespace-nowrap shrink-0">
                {statusText}
              </span>
              {heroMiniCardsNode}
              {heroStrengthPillNode}
              {sessionPnlNode}
              <span className="hidden lg:inline text-xs font-mono tabular-nums text-slate-400">
                {t('table.heroStack')} {formatChips(heroSeat.stackBb, chipDisplay, { compact: true })} ·{' '}
                {t('table.currentBet')}{' '}
                {formatChips(activeTable.currentBetBb, chipDisplay, { compact: true })}
              </span>
            </div>

            <div className="flex flex-nowrap lg:flex-wrap items-center gap-1.5 lg:gap-2 shrink-0">
              {isFlashback && (
                <button
                  type="button"
                  data-testid="theater-exit-flashback-btn"
                  onClick={handleExitFlashback}
                  className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-amber-400/20 border border-amber-400/50 text-amber-200 hover:bg-amber-400/30 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('arena.exitFlashback')}</span>
                </button>
              )}
              {chipUnitToggleNode}

              <button
                type="button"
                data-testid="theater-top-up"
                onClick={handleRebuy}
                disabled={!canManualTopUp}
                title={topUpDisabledReason}
                className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-200 hover:bg-[#17231F] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden md:inline">
                  {t('table.topUp')} {formatChips(activeTable.config.startingStackBb, chipDisplay)}
                </span>
              </button>

              <button
                type="button"
                data-testid="theater-toggle-hud"
                aria-expanded={theaterHudOpen}
                aria-controls="theater-hud-drawer"
                onClick={() => setTheaterHudOpen((v) => !v)}
                className={`min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  theaterHudOpen
                    ? 'bg-[#192823] border-emerald-500/50 text-white'
                    : 'bg-[#0E1513] border-[#1F2D28] text-slate-300 hover:text-white'
                }`}
              >
                {theaterHudOpen ? (
                  <PanelRightClose className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <PanelRightOpen className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{t('arena.toggleHudDrawer')}</span>
              </button>

              <button
                type="button"
                data-testid="open-arena-setup"
                onClick={() => setSetupOpen(true)}
                aria-label={t('arena.configure')}
                className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{t('arena.configure')}</span>
              </button>

              {formatSwitcherNode}
              {difficultyPillNode}

              <button
                type="button"
                data-testid="toggle-blind-read"
                onClick={toggleBlindRead}
                aria-pressed={activeTable.config.blindReadMode}
                aria-label={
                  activeTable.config.blindReadMode ? t('arena.revealStyles') : t('arena.hideStyles')
                }
                className={`min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTable.config.blindReadMode
                    ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                    : 'bg-[#0E1513] border-[#1F2D28] text-slate-300 hover:text-white'
                }`}
              >
                {activeTable.config.blindReadMode ? (
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span className="hidden md:inline">
                  {activeTable.config.blindReadMode ? t('arena.revealStyles') : t('arena.hideStyles')}
                </span>
              </button>

              <button
                type="button"
                data-testid="cycle-bot-speed"
                onClick={cycleBotSpeed}
                title={t('arena.speedCycleTitle')}
                aria-label={`${t('arena.botSpeed')}: ${botSpeedLabel}`}
                className={`min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                  botSpeed === 'instant'
                    ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                    : botSpeed === 'fast'
                      ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                      : 'bg-[#0E1513] border-[#1F2D28] text-slate-400 hover:text-white'
                }`}
              >
                <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden md:inline">{botSpeedLabel}</span>
              </button>

              <button
                type="button"
                data-testid="toggle-fast-fold"
                onClick={toggleFastFold}
                aria-pressed={activeTable.config.fastFold}
                aria-label={t('arena.fastFoldShort')}
                className={`min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTable.config.fastFold
                    ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                    : 'bg-[#0E1513] border-[#1F2D28] text-slate-400 hover:text-white'
                }`}
              >
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden md:inline">{t('arena.fastFoldShort')}</span>
              </button>

              <button
                type="button"
                data-testid="toggle-fullscreen-btn"
                onClick={handleToggleFullscreen}
                aria-label={isFullscreen ? t('arena.exitFullscreen') : t('arena.fullscreen')}
                className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-200 hover:border-emerald-500/50 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Expand className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {isFullscreen ? t('arena.exitFullscreen') : t('arena.fullscreen')}
                </span>
              </button>

              <button
                type="button"
                data-testid="exit-theater-btn"
                onClick={handleToggleTheater}
                className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#17231F] border border-[#293C35] text-slate-100 hover:bg-[#21332C] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('arena.exitTheater')}</span>
              </button>
            </div>
          </div>
          <div
            aria-hidden="true"
            className="lg:hidden pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#0A100E] via-[#0A100E]/80 to-transparent"
          />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2.5 sm:gap-3 border-b border-[#1F2D28] pb-3 sm:pb-4">
          <div className="space-y-1.5 min-w-0 flex-1 sm:flex-none">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-2xl font-semibold text-white leading-tight">
                {t('table.title')}
              </h1>
              <span
                data-testid="arena-config-badge"
                className="inline-block max-w-full truncate px-2 sm:px-2.5 py-0.5 text-[11px] sm:text-xs font-mono rounded-md bg-[#121D19] border border-[#253832] text-emerald-300 whitespace-nowrap"
              >
                {configBadgeText}
              </span>
              {formatSwitcherNode}
              {difficultyPillNode}
              {isSngFormat(activeTable.config.arenaFormat) && (() => {
                const lvl = getSngBlindLevel(
                  activeTable.handNumber,
                  activeTable.config.arenaFormat
                );
                return (
                  <button
                    type="button"
                    data-testid="arena-sng-badge"
                    onClick={() => setSetupOpen(true)}
                    title={t('arena.configure')}
                    className="px-2 py-0.5 text-xs font-mono rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/45 text-amber-200 cursor-pointer whitespace-nowrap"
                  >
                    SNG Lv.{lvl.level} · {lvl.multiplier}x · {sngStatus.aliveCount}/
                    {activeTable.config.tableSize}
                  </button>
                );
              })()}
              {sessionPnlNode}
            </div>
            <p className="hidden sm:block text-xs text-slate-400">
              {locale === 'zh-CN'
                ? `${t('table.hand')} ${activeTable.handNumber} 手`
                : `${t('table.hand')} #${activeTable.handNumber}`}{' '}
              · {t('table.subtitleSuffix')}
            </p>
          </div>

          {/* <640px: primary buttons join the title row and secondary controls collapse into a strip */}
          <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            {/* Open Configure Arena Modal */}
            <button
              type="button"
              data-testid="open-arena-setup"
              onClick={() => setSetupOpen(true)}
              aria-label={t('arena.configure')}
              className="min-h-[38px] min-w-[38px] px-2.5 sm:px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('arena.configure')}</span>
            </button>

            {/* Theater / Fullscreen Mode Button */}
            <button
              type="button"
              data-testid="enter-theater-btn"
              onClick={handleToggleTheater}
              aria-label={t('arena.theaterMode')}
              className="min-h-[38px] min-w-[38px] px-2.5 sm:px-3 py-2 text-xs font-medium rounded-lg bg-[#121D19] hover:bg-[#1D2D44] border border-emerald-500/40 text-emerald-300 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('arena.theaterMode')}</span>
            </button>

            {/* Compact Options toggle (hidden on sm+, where the strip is always visible) */}
            <button
              type="button"
              data-testid="toggle-arena-options"
              onClick={() => setOptionsOpen((v) => !v)}
              aria-expanded={optionsOpen}
              aria-controls="arena-options-strip"
              aria-label={t('arena.optionsAria')}
              className={`sm:hidden min-h-[38px] min-w-[38px] px-2.5 py-2 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                optionsOpen
                  ? 'bg-[#192823] border-emerald-500/50 text-white'
                  : 'bg-[#0E1513] border-[#1F2D28] text-slate-300'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('arena.optionsToggle')}</span>
            </button>

            <div
              id="arena-options-strip"
              className={`${optionsOpen ? 'flex' : 'hidden'} w-full basis-full flex-wrap items-center gap-2 sm:contents`}
            >

            {/* Quick Live BB / $ Chip Unit Toggle */}
            {chipUnitToggleNode}

            {/* Blind Read Quick Toggle */}
            <button
              type="button"
              data-testid="toggle-blind-read"
              onClick={toggleBlindRead}
              aria-pressed={activeTable.config.blindReadMode}
              className={`px-3 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTable.config.blindReadMode
                  ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                  : 'bg-[#0E1513] border-[#1F2D28] text-slate-300 hover:text-white'
              }`}
            >
              {activeTable.config.blindReadMode ? (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {activeTable.config.blindReadMode ? t('arena.revealStyles') : t('arena.hideStyles')}
              </span>
            </button>

            {/* Bot Pace Quick Cycle (Normal / Fast / Instant) */}
            <button
              type="button"
              data-testid="cycle-bot-speed"
              onClick={cycleBotSpeed}
              title={t('arena.speedCycleTitle')}
              aria-label={`${t('arena.botSpeed')}: ${botSpeedLabel}`}
              className={`px-2.5 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                botSpeed === 'instant'
                  ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                  : botSpeed === 'fast'
                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                    : 'bg-[#0E1513] border-[#1F2D28] text-slate-400 hover:text-white'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{botSpeedLabel}</span>
            </button>

            {/* Fast-Fold Quick Toggle */}
            <button
              type="button"
              data-testid="toggle-fast-fold"
              onClick={toggleFastFold}
              aria-pressed={activeTable.config.fastFold}
              className={`px-2.5 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                activeTable.config.fastFold
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                  : 'bg-[#0E1513] border-[#1F2D28] text-slate-400 hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('arena.fastFoldShort')}</span>
            </button>

            {/* 3D / 2D Switcher */}
            <div
              role="group"
              aria-label={t('table.ariaVisualMode')}
              className="flex items-center gap-1 p-1 bg-[#0E1513] border border-[#1F2D28] rounded-lg"
            >
              <button
                type="button"
                data-testid="play-view-3d"
                onClick={() => setViewMode('3d')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === '3d'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Box className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('table.view3D')}</span>
              </button>
              <button
                type="button"
                data-testid="play-view-2d"
                onClick={() => setViewMode('2d')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === '2d'
                    ? 'bg-[#1E2E28] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t('table.view2D')}
              </button>
            </div>

            <button
              type="button"
              onClick={handleRebuy}
              disabled={!canManualTopUp}
              title={topUpDisabledReason}
              className="px-2.5 py-2 text-xs font-medium rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-200 hover:bg-[#17231F] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {t('table.topUp')} {formatChips(activeTable.config.startingStackBb, chipDisplay)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onUpdatePrefs({ fourColorDeck: !prefs.fourColorDeck })}
              aria-label={prefs.fourColorDeck ? t('common.fourColor') : t('common.twoColor')}
              className={`min-h-[38px] min-w-[38px] p-2 rounded-lg border inline-flex items-center justify-center cursor-pointer ${
                prefs.fourColorDeck
                  ? 'bg-[#172634] border-sky-500/40 text-sky-300'
                  : 'bg-[#0E1513] border-[#1F2D28] text-slate-400'
              }`}
            >
              <Palette className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
              aria-label={prefs.soundEnabled ? t('common.muteSound') : t('common.enableSound')}
              className="min-h-[38px] min-w-[38px] p-2 rounded-lg bg-[#0E1513] border border-[#1F2D28] text-slate-300 hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              {prefs.soundEnabled ? (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" aria-hidden="true" />
              )}
            </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Stage Layout: preserves a single WebGL canvas seamlessly across Standard & Theater modes */}
      <div
        className={
          theaterMode
            ? 'flex-1 min-h-0 flex overflow-hidden'
            : 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start'
        }
      >
        <div
          className={
            theaterMode
              ? 'flex-1 min-w-0 h-full flex flex-col'
              : 'min-w-0 bg-[#0E1513] border border-[#1F2D28] rounded-xl p-3 sm:p-4 space-y-3'
          }
        >
          {/* Status Strip (standard mode; Theater shows status in its top bar) */}
          {!theaterMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="font-mono text-emerald-400 font-semibold">{statusText}</span>
                {heroMiniCardsNode}
                {heroStrengthPillNode}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* Mobile 1-tap 2D / 3D Switch directly above the stage */}
                <div
                  role="group"
                  aria-label={t('table.ariaVisualMode')}
                  data-testid="mobile-stage-view-toggle"
                  className="sm:hidden flex items-center gap-0.5 p-0.5 bg-[#0A100E] border border-[#1F2D28] rounded-lg"
                >
                  <button
                    type="button"
                    data-testid="mobile-view-2d"
                    aria-pressed={viewMode === '2d'}
                    onClick={() => setViewMode('2d')}
                    className={`min-h-[30px] px-2.5 py-0.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      viewMode === '2d'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    2D
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-view-3d"
                    aria-pressed={viewMode === '3d'}
                    onClick={() => setViewMode('3d')}
                    className={`min-h-[30px] px-2.5 py-0.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      viewMode === '3d'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    3D
                  </button>
                </div>
                <span className="font-mono tabular-nums text-slate-400">
                  {t('table.heroStack')}{' '}
                  {formatChips(heroSeat.stackBb, chipDisplay, { compact: true })} ·{' '}
                  {t('table.currentBet')}{' '}
                  {formatChips(activeTable.currentBetBb, chipDisplay, { compact: true })}
                </span>
              </div>
            </div>
          )}

          {/* Flashback Practice Branch Banner */}
          {!theaterMode && flashbackBannerNode}

          {/* 5-Hand Guided Rookie Welcome Strip */}
          {!theaterMode && rookieBannerOpen && activeTable.handNumber <= 5 && (
            <div
              data-testid="rookie-guide-banner"
              className="rounded-lg bg-amber-500/12 border border-amber-400/40 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-100"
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
                className="px-2 py-1 text-[11px] font-medium rounded bg-[#0A100E]/80 border border-amber-400/35 text-amber-200 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                {t('learn.skipTips')}
              </button>
            </div>
          )}

          {/* Primary 3D Table (or optional 2D Classic) */}
          <div className={theaterMode ? 'flex-1 min-h-0' : ''}>
            {viewMode === '3d' ? (
              <Suspense
                fallback={
                  <div
                    role="status"
                    aria-busy="true"
                    className={`w-full flex items-center justify-center rounded-xl border border-[#1F2D28] bg-[#070B0A] text-xs text-slate-300 ${
                      theaterMode
                        ? 'h-full min-h-0'
                        : 'h-[320px] sm:h-[clamp(440px,calc(100vh-385px),680px)]'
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
              <PokerTableOval
                seats={displaySeats}
                board={tableBoard}
                potBb={viewPotBb}
                streetLabel={translateStreetLabel(locale, viewPhase)}
                sprLabel={liveSprLabel}
                fourColor={prefs.fourColorDeck}
                chipDisplay={chipDisplay}
              />
            )}
          </div>

          {/* Showdown Banner or Live Action Console */}
          <div
            data-testid="arena-action-console"
            className={
              theaterMode
                ? 'px-2.5 py-2 sm:px-4 sm:py-2.5 border-t border-[#1B2823] bg-[#0A100E] shrink-0 min-h-[104px] lg:min-h-[108px] flex flex-col justify-center'
                : 'sticky bottom-0 z-20 -mx-3 px-3 sm:-mx-4 sm:px-4 pt-2.5 pb-2 rounded-b-xl bg-[#0E1513]/95 backdrop-blur-sm border-t border-[#1F2D28] min-h-[112px] flex flex-col justify-center'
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
                ? 'fixed inset-0 z-50 lg:static lg:inset-auto lg:z-auto lg:w-[370px] shrink-0 border-l border-[#1F2D28] bg-[#0B1210] p-4 overflow-y-auto flex flex-col focus:outline-none'
                : 'min-w-0 bg-[#0E1513] border border-[#1F2D28] rounded-xl p-4 sm:p-5'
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
                  className="p-1.5 rounded-lg bg-[#141E1B] hover:bg-[#1F2F29] border border-[#283B34] text-slate-300 hover:text-white cursor-pointer"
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
      {isFreeFoldModalVisible && (
        <div
          data-testid="free-fold-confirm-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="free-fold-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={() => setConfirmFreeFoldOpen(false)}
        >
          <div
            ref={freeFoldDialogRef}
            tabIndex={-1}
            className="w-full max-w-md rounded-xl bg-[#0D1512] border border-amber-400/35 shadow-2xl p-5 space-y-4 focus:outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
                <h3 id="free-fold-confirm-title" className="text-base font-semibold text-white">
                  {t('arena.freeFoldTitle')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmFreeFoldOpen(false)}
                aria-label={t('common.close')}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">{t('arena.freeFoldBody')}</p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                ref={freeFoldCancelRef}
                type="button"
                data-testid="free-fold-cancel-btn"
                onClick={() => setConfirmFreeFoldOpen(false)}
                className="px-3.5 py-2 rounded-lg bg-[#141E1B] hover:bg-[#1E2D28] border border-[#283B34] text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                data-testid="free-fold-confirm-btn"
                onClick={() => {
                  setConfirmFreeFoldOpen(false);
                  handleHeroAction('fold');
                }}
                className="px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-xs font-semibold text-rose-200 cursor-pointer"
              >
                {t('arena.freeFoldConfirm')}
              </button>
              <button
                type="button"
                data-testid="free-fold-check-btn"
                onClick={() => {
                  setConfirmFreeFoldOpen(false);
                  handleHeroAction('check');
                }}
                className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-semibold text-slate-950 cursor-pointer"
              >
                {t('arena.freeFoldCheckInstead')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Arena Configuration Modal */}
      <ArenaSetupModal
        open={setupOpen}
        config={table.config}
        chipDisplay={chipDisplay}
        autoTopUp={autoTopUp}
        coachMode={coachMode}
        rngEnabled={rngEnabled}
        onChangeCoachMode={(m) => onUpdatePrefs({ coachMode: m })}
        onChangeRngEnabled={(v) => onUpdatePrefs({ rngEnabled: v })}
        completedChallengeIds={arenaStore.completedChallengeIds}
        onSelectChallenge={handleLaunchChallenge}
        onClose={() => setSetupOpen(false)}
        onApply={handleApplyArenaConfig}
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
