import type { Card } from '../../poker/types';
import {
  isSngFormat,
  roundBb,
  type ArenaConfig,
  type HeroStreetAudit,
  type PokerTableState,
  type TableActionKind,
  type TableActionLogItem,
  type TablePhase,
  type TableSeat,
  type WinnerSummarySpec,
} from '../../poker/tableEngine';
import { HandCategory } from '../../poker/evaluator';
import type { ShowdownHandStamp } from '../../store/useArenaSessionStore';
import type { Seat3DSpec } from '../../three/models';

export const STAMP_LABELS: Record<ShowdownHandStamp, { en: string; zh: string }> = {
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

export const ROOKIE_GUIDE_STEPS: { en: string; zh: string }[] = [
  {
    en: 'Hand 1/5 · Your Hole Cards: Check your position (BTN/CO play wider than UTG) and pair strength before putting chips in.',
    zh: '第 1/5 手 · 底牌与位置：先看座位（BTN/CO 可打得更宽，UTG 保持紧手），再决定入池。',
  },
  {
    en: 'Hand 2/5 · Pot Odds & Price: Look at the "Need X%" badge above the action buttons—call draws when your equity beats the price.',
    zh: '第 2/5 手 · 底池赔率：留意行动栏上方的“所需权益 X%”提示，听牌权益高于所需赔率才值得跟注。',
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

export function categoryToStamp(
  category: HandCategory,
  tiebreakers: number[]
): ShowdownHandStamp {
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

export const ARCHETYPE_SHORT: Record<string, string> = {
  'Balanced Reg': 'REG',
  'Tight-Aggressive': 'TAG',
  'Loose-Aggressive': 'LAG',
  'Calling Station': 'CS',
  'Tight Nit': 'NIT',
  Maniac: 'MANIAC',
};

export const ARCHETYPE_SHORT_ZH: Record<string, string> = {
  'Balanced Reg': '均衡',
  'Tight-Aggressive': '紧凶',
  'Loose-Aggressive': '松凶',
  'Calling Station': '跟注站',
  'Tight Nit': '紧弱',
  Maniac: '激进',
};

export const REPLAY_HISTORY_KEY = 'turnriver_arena_history_v1';
export const REPLAY_HISTORY_LIMIT = 15;
export const LIVE_TABLE_STORAGE_KEY = 'turnriver_live_table_v1';
export const ARENA_VIEW_MODE_KEY = 'turnriver_arena_view_mode_v1';

export function loadSavedLiveTable(): PokerTableState | null {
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

export function saveLiveTable(state: PokerTableState): void {
  try {
    window.localStorage.setItem(LIVE_TABLE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export const REPLAY_STREETS: TablePhase[] = ['PREFLOP', 'FLOP', 'TURN', 'RIVER', 'SHOWDOWN'];
export const SUIT_GLYPH: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };

export type ReplaySeat = Omit<TableSeat, 'stats'>;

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

export function applyAutoTopUp(state: PokerTableState, enabled: boolean): PokerTableState {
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

export function snapshotSeat(seat: TableSeat): ReplaySeat {
  const copy: Partial<TableSeat> = { ...seat };
  delete copy.stats;
  return copy as ReplaySeat;
}

export function loadReplayHistory(): HandReplayRecord[] {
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

export function saveReplayHistory(history: HandReplayRecord[]): void {
  try {
    window.localStorage.setItem(REPLAY_HISTORY_KEY, JSON.stringify(history));
  } catch {
    // Storage may be full or unavailable; replay history is a best-effort convenience.
  }
}

export const AGGRESSIVE_ACTION_KINDS = new Set([
  'bet',
  'raise',
  'three_bet',
  'four_bet',
  'n_bet',
  'all_in',
]);

export function mapActionKindTo3D(kind?: TableActionKind): Seat3DSpec['actionKind'] {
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

export function loadInitialViewMode(): '2d' | '3d' {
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

export function mapAuditToDrillTarget(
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

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
