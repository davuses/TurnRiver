import { normalizeAiDifficulty, type AiDifficulty } from '../ai/types';
import {
  BOT_BY_ID,
  PLAY_PRESET_BY_ID,
  VENUE_BY_ID,
  type BotId,
  type MatchKind,
  type PlayPresetId,
  type VenueId,
} from '../data/botsAndVenues';
import type { ArenaSize } from '../poker/tableEngine';

export const MAX_MATCH_HISTORY = 100;

export type MatchRatingTier = 'master' | 'strong' | 'even' | 'tough';

export interface ActiveMatchProgress {
  matchId: string;
  kind: MatchKind;
  startedAt: number;
  handsPlayed: number;
  handsWon: number;
  targetHands: number | null;
  netBb: number;
  netChips: number;
  startingStackBb: number;
  tableSize: ArenaSize;
  botDifficulty: AiDifficulty;
  venueId: VenueId;
  opponentBotIds: BotId[];
  gradedDecisions: number;
  accuracySum: number;
  finished: boolean;
  won: boolean | null;
  finishedAt?: number;
  bonusChipsAwarded?: number;
}

export interface CompletedMatchRecord {
  id: string;
  schemaVersion: 1;
  kind: MatchKind;
  startedAt: number;
  finishedAt: number;
  dateKey: string;
  venueId: VenueId;
  tableSize: ArenaSize;
  botDifficulty: AiDifficulty;
  opponentBotIds: BotId[];
  handsPlayed: number;
  handsWon: number;
  targetHands: number | null;
  netBb: number;
  bbPer100: number;
  netChips: number;
  avgDecisionAccuracy: number | null;
  won: boolean;
  bonusChips: number;
  ratingTier: MatchRatingTier;
}

export interface MatchLedgerSummary {
  totalMatches: number;
  freezeoutWins: number;
  freezeoutLosses: number;
  freezeoutExpertWins: number;
  freezeoutWinStreak: number;
  ratedCompleted: number;
  ratedHandsTotal: number;
  ratedNetBbTotal: number;
  ratedAvgBbPer100: number | null;
  bestRatedBbPer100: number | null;
}

const VALID_MATCH_KINDS = new Set<MatchKind>([
  'hu_freezeout',
  'rated_cash_50',
  'rated_cash_100',
]);
const VALID_TABLE_SIZES = new Set<ArenaSize>([2, 3, 4, 6]);
const VALID_RATING_TIERS = new Set<MatchRatingTier>(['master', 'strong', 'even', 'tough']);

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

export function getMatchKindForPreset(presetId: PlayPresetId): MatchKind | null {
  return PLAY_PRESET_BY_ID[presetId]?.matchKind ?? null;
}

export function isRatedCashPreset(presetId: PlayPresetId): boolean {
  return presetId === 'rated_cash_50' || presetId === 'rated_cash_100';
}

export function isMatchPreset(presetId: PlayPresetId): boolean {
  return getMatchKindForPreset(presetId) !== null;
}

export function createActiveMatchProgress(params: {
  presetId: PlayPresetId;
  venueId: VenueId;
  tableSize: ArenaSize;
  startingStackBb: number;
  botDifficulty: AiDifficulty;
  opponentBotIds: BotId[];
  now?: number;
  matchId?: string;
}): ActiveMatchProgress | null {
  const kind = getMatchKindForPreset(params.presetId);
  if (!kind) return null;

  const startedAt = params.now ?? Date.now();
  const targetHands =
    kind === 'rated_cash_50' ? 50 : kind === 'rated_cash_100' ? 100 : null;
  const id =
    params.matchId ??
    `m-${kind}-${startedAt.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    matchId: id,
    kind,
    startedAt,
    handsPlayed: 0,
    handsWon: 0,
    targetHands,
    netBb: 0,
    netChips: 0,
    startingStackBb: params.startingStackBb,
    tableSize: params.tableSize,
    botDifficulty: normalizeAiDifficulty(params.botDifficulty),
    venueId: params.venueId,
    opponentBotIds: params.opponentBotIds.slice(0, Math.max(1, params.tableSize - 1)),
    gradedDecisions: 0,
    accuracySum: 0,
    finished: false,
    won: null,
  };
}

export function computeMatchBbPer100(netBb: number, handsPlayed: number): number {
  if (handsPlayed <= 0) return 0;
  return round2((netBb / handsPlayed) * 100);
}

export function resolveMatchRatingTier(
  kind: MatchKind,
  won: boolean,
  bbPer100: number
): MatchRatingTier {
  if (kind === 'hu_freezeout') {
    if (won) return bbPer100 >= 150 ? 'master' : 'strong';
    return bbPer100 >= -120 ? 'even' : 'tough';
  }
  if (bbPer100 >= 12) return 'master';
  if (bbPer100 > 0) return 'strong';
  if (bbPer100 >= -6) return 'even';
  return 'tough';
}

export function computeMatchBonusChips(
  kind: MatchKind,
  won: boolean,
  difficulty: AiDifficulty,
  netBb: number
): number {
  const diffMult =
    difficulty === 'expert' ? 1.5 : difficulty === 'sharp' ? 1.25 : 1.0;

  if (kind === 'hu_freezeout') {
    if (!won) return 0;
    return Math.round(2000 * diffMult);
  }

  const baseCompletion = kind === 'rated_cash_100' ? 1200 : 600;
  const profitBonus = netBb > 0 ? Math.min(2500, Math.round(netBb * 25)) : 0;
  return Math.round((baseCompletion + profitBonus) * diffMult);
}

export function advanceActiveMatchAfterHand(
  match: ActiveMatchProgress,
  hand: {
    deltaBb: number;
    deltaChips: number;
    heroWon: boolean;
    gradedCount: number;
    accuracySum: number;
    freezeoutResult?: { finished: boolean; heroWon: boolean };
    now?: number;
  }
): {
  next: ActiveMatchProgress;
  completedRecord: CompletedMatchRecord | null;
} {
  if (match.finished) {
    return { next: match, completedRecord: null };
  }

  const handsPlayed = match.handsPlayed + 1;
  const handsWon = match.handsWon + (hand.heroWon ? 1 : 0);
  const netBb = round2(match.netBb + hand.deltaBb);
  const netChips = Math.round(match.netChips + hand.deltaChips);
  const gradedDecisions = match.gradedDecisions + Math.max(0, hand.gradedCount);
  const accuracySum = match.accuracySum + Math.max(0, hand.accuracySum);

  let finished = false;
  let won: boolean | null = null;

  if (match.kind === 'hu_freezeout') {
    if (hand.freezeoutResult?.finished) {
      finished = true;
      won = hand.freezeoutResult.heroWon;
    }
  } else if (match.targetHands !== null && handsPlayed >= match.targetHands) {
    finished = true;
    won = netBb > 0;
  }

  if (!finished) {
    return {
      next: {
        ...match,
        handsPlayed,
        handsWon,
        netBb,
        netChips,
        gradedDecisions,
        accuracySum,
      },
      completedRecord: null,
    };
  }

  const finishedAt = hand.now ?? Date.now();
  const bbPer100 = computeMatchBbPer100(netBb, handsPlayed);
  const resolvedWon = Boolean(won);
  const bonusChips = computeMatchBonusChips(
    match.kind,
    resolvedWon,
    match.botDifficulty,
    netBb
  );
  const ratingTier = resolveMatchRatingTier(match.kind, resolvedWon, bbPer100);
  const avgDecisionAccuracy =
    gradedDecisions > 0 ? Math.round(accuracySum / gradedDecisions) : null;

  const next: ActiveMatchProgress = {
    ...match,
    handsPlayed,
    handsWon,
    netBb,
    netChips,
    gradedDecisions,
    accuracySum,
    finished: true,
    won: resolvedWon,
    finishedAt,
    bonusChipsAwarded: bonusChips,
  };

  const completedRecord: CompletedMatchRecord = {
    id: match.matchId,
    schemaVersion: 1,
    kind: match.kind,
    startedAt: match.startedAt,
    finishedAt,
    dateKey: toUtcDateKey(finishedAt),
    venueId: match.venueId,
    tableSize: match.tableSize,
    botDifficulty: match.botDifficulty,
    opponentBotIds: [...match.opponentBotIds],
    handsPlayed,
    handsWon,
    targetHands: match.targetHands,
    netBb,
    bbPer100,
    netChips,
    avgDecisionAccuracy,
    won: resolvedWon,
    bonusChips,
    ratingTier,
  };

  return { next, completedRecord };
}

export function sanitizeActiveMatchProgress(raw: unknown): ActiveMatchProgress | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ActiveMatchProgress>;
  if (typeof r.matchId !== 'string' || r.matchId.trim().length === 0 || r.matchId.length > 96) {
    return null;
  }
  if (typeof r.kind !== 'string' || !VALID_MATCH_KINDS.has(r.kind as MatchKind)) return null;
  if (typeof r.venueId !== 'string' || !(r.venueId in VENUE_BY_ID)) return null;

  const kind = r.kind as MatchKind;
  const tableSize: ArenaSize =
    typeof r.tableSize === 'number' && VALID_TABLE_SIZES.has(r.tableSize as ArenaSize)
      ? (r.tableSize as ArenaSize)
      : 2;
  const targetHands =
    kind === 'rated_cash_50' ? 50 : kind === 'rated_cash_100' ? 100 : null;
  const opponentBotIds: BotId[] = Array.isArray(r.opponentBotIds)
    ? r.opponentBotIds.filter((id): id is BotId => typeof id === 'string' && id in BOT_BY_ID)
    : ['ace'];

  return {
    matchId: r.matchId.trim(),
    kind,
    startedAt:
      typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) && r.startedAt > 0
        ? Math.round(r.startedAt)
        : Date.now(),
    handsPlayed: Math.max(0, Math.round(Number(r.handsPlayed) || 0)),
    handsWon: Math.max(0, Math.round(Number(r.handsWon) || 0)),
    targetHands,
    netBb: Number.isFinite(Number(r.netBb)) ? round2(Number(r.netBb)) : 0,
    netChips: Number.isFinite(Number(r.netChips)) ? Math.round(Number(r.netChips)) : 0,
    startingStackBb:
      typeof r.startingStackBb === 'number' && Number.isFinite(r.startingStackBb) && r.startingStackBb > 0
        ? Math.round(r.startingStackBb)
        : 100,
    tableSize,
    botDifficulty: normalizeAiDifficulty(r.botDifficulty),
    venueId: r.venueId as VenueId,
    opponentBotIds: opponentBotIds.length > 0 ? opponentBotIds : ['ace'],
    gradedDecisions: Math.max(0, Math.round(Number(r.gradedDecisions) || 0)),
    accuracySum: Math.max(0, Math.round(Number(r.accuracySum) || 0)),
    finished: Boolean(r.finished),
    won: typeof r.won === 'boolean' ? r.won : null,
    finishedAt:
      typeof r.finishedAt === 'number' && Number.isFinite(r.finishedAt)
        ? Math.round(r.finishedAt)
        : undefined,
    bonusChipsAwarded:
      typeof r.bonusChipsAwarded === 'number' && Number.isFinite(r.bonusChipsAwarded)
        ? Math.max(0, Math.round(r.bonusChipsAwarded))
        : undefined,
  };
}

export function sanitizeCompletedMatchRecord(raw: unknown): CompletedMatchRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<CompletedMatchRecord>;
  if (r.schemaVersion !== 1) return null;
  if (typeof r.id !== 'string' || r.id.trim().length === 0 || r.id.length > 96) return null;
  if (typeof r.kind !== 'string' || !VALID_MATCH_KINDS.has(r.kind as MatchKind)) return null;
  if (typeof r.venueId !== 'string' || !(r.venueId in VENUE_BY_ID)) return null;
  if (typeof r.finishedAt !== 'number' || !Number.isFinite(r.finishedAt) || r.finishedAt <= 0) {
    return null;
  }

  const kind = r.kind as MatchKind;
  const handsPlayed = Math.max(1, Math.round(Number(r.handsPlayed) || 1));
  const handsWon = Math.max(0, Math.min(handsPlayed, Math.round(Number(r.handsWon) || 0)));
  const netBb = Number.isFinite(Number(r.netBb)) ? round2(Number(r.netBb)) : 0;
  const bbPer100 =
    typeof r.bbPer100 === 'number' && Number.isFinite(r.bbPer100)
      ? round2(r.bbPer100)
      : computeMatchBbPer100(netBb, handsPlayed);
  const won = Boolean(r.won);
  const ratingTier: MatchRatingTier =
    typeof r.ratingTier === 'string' && VALID_RATING_TIERS.has(r.ratingTier as MatchRatingTier)
      ? (r.ratingTier as MatchRatingTier)
      : resolveMatchRatingTier(kind, won, bbPer100);
  const tableSize: ArenaSize =
    typeof r.tableSize === 'number' && VALID_TABLE_SIZES.has(r.tableSize as ArenaSize)
      ? (r.tableSize as ArenaSize)
      : 2;
  const opponentBotIds: BotId[] = Array.isArray(r.opponentBotIds)
    ? r.opponentBotIds.filter((id): id is BotId => typeof id === 'string' && id in BOT_BY_ID)
    : ['ace'];

  return {
    id: r.id.trim(),
    schemaVersion: 1,
    kind,
    startedAt:
      typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) && r.startedAt > 0
        ? Math.round(r.startedAt)
        : Math.round(r.finishedAt),
    finishedAt: Math.round(r.finishedAt),
    dateKey:
      typeof r.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.dateKey)
        ? r.dateKey
        : toUtcDateKey(r.finishedAt),
    venueId: r.venueId as VenueId,
    tableSize,
    botDifficulty: normalizeAiDifficulty(r.botDifficulty),
    opponentBotIds: opponentBotIds.length > 0 ? opponentBotIds : ['ace'],
    handsPlayed,
    handsWon,
    targetHands: kind === 'rated_cash_50' ? 50 : kind === 'rated_cash_100' ? 100 : null,
    netBb,
    bbPer100,
    netChips: Number.isFinite(Number(r.netChips)) ? Math.round(Number(r.netChips)) : 0,
    avgDecisionAccuracy:
      typeof r.avgDecisionAccuracy === 'number' && Number.isFinite(r.avgDecisionAccuracy)
        ? Math.max(0, Math.min(100, Math.round(r.avgDecisionAccuracy)))
        : null,
    won,
    bonusChips: Math.max(0, Math.round(Number(r.bonusChips) || 0)),
    ratingTier,
  };
}

export function sanitizeMatchHistory(raw: unknown): CompletedMatchRecord[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const clean: CompletedMatchRecord[] = [];
  for (const item of raw) {
    const rec = sanitizeCompletedMatchRecord(item);
    if (!rec || seen.has(rec.id)) continue;
    seen.add(rec.id);
    clean.push(rec);
  }
  return clean
    .sort((a, b) => b.finishedAt - a.finishedAt)
    .slice(0, MAX_MATCH_HISTORY);
}

export function computeMatchLedgerSummary(
  matches: CompletedMatchRecord[]
): MatchLedgerSummary {
  let freezeoutWins = 0;
  let freezeoutLosses = 0;
  let freezeoutExpertWins = 0;
  let freezeoutWinStreak = 0;
  let currentStreak = 0;

  let ratedCompleted = 0;
  let ratedHandsTotal = 0;
  let ratedNetBbTotal = 0;
  let bestRatedBbPer100: number | null = null;

  // Iterate chronologically for streak accuracy
  const chronological = [...matches].sort((a, b) => a.finishedAt - b.finishedAt);

  for (const m of chronological) {
    if (m.kind === 'hu_freezeout') {
      if (m.won) {
        freezeoutWins += 1;
        if (m.botDifficulty === 'expert') freezeoutExpertWins += 1;
        currentStreak += 1;
        if (currentStreak > freezeoutWinStreak) freezeoutWinStreak = currentStreak;
      } else {
        freezeoutLosses += 1;
        currentStreak = 0;
      }
    } else {
      ratedCompleted += 1;
      ratedHandsTotal += m.handsPlayed;
      ratedNetBbTotal += m.netBb;
      if (bestRatedBbPer100 === null || m.bbPer100 > bestRatedBbPer100) {
        bestRatedBbPer100 = m.bbPer100;
      }
    }
  }

  return {
    totalMatches: matches.length,
    freezeoutWins,
    freezeoutLosses,
    freezeoutExpertWins,
    freezeoutWinStreak,
    ratedCompleted,
    ratedHandsTotal,
    ratedNetBbTotal: round2(ratedNetBbTotal),
    ratedAvgBbPer100:
      ratedHandsTotal > 0 ? computeMatchBbPer100(ratedNetBbTotal, ratedHandsTotal) : null,
    bestRatedBbPer100,
  };
}
