import type { AiDifficulty } from '../ai/types';
import type { PlayPresetId } from '../data/botsAndVenues';
import type { ArenaSize } from '../poker/tableEngine';
import type { Position } from '../poker/types';
import type { ArchivedHandRecord } from '../storage/handArchiveDb';

export const PREFLOP_MIN_SAMPLE = 12;
export const PREFLOP_CONFIDENT_SAMPLE = 35;
export const POSTFLOP_MIN_SAMPLE = 8;
export const POSTFLOP_CONFIDENT_SAMPLE = 25;
export const STYLE_MIN_SAMPLE = 10;
export const AUDIT_MIN_SAMPLE = 6;

export type SampleConfidence = 'insufficient' | 'early' | 'confident';
export type MetricStatus = 'locked' | 'low' | 'balanced' | 'high';

export type MetricId =
  | 'entry_rate'
  | 'raise_rate'
  | 'three_bet_rate'
  | 'flop_followup_rate'
  | 'fold_to_flop_bet'
  | 'showdown_reach'
  | 'showdown_win'
  | 'aggression_ratio';

export interface RegularizedMetric {
  id: MetricId;
  labelEn: string;
  labelZh: string;
  hintEn: string;
  hintZh: string;
  rawCount: number;
  sampleSize: number;
  minSample: number;
  confidentSample: number;
  rawValue: number | null;
  regularizedValue: number;
  targetLow: number;
  targetHigh: number;
  status: MetricStatus;
  confidence: SampleConfidence;
  format: 'percent' | 'ratio';
}

export type InsightActionLink =
  | { type: 'puzzle'; puzzleId: string; labelEn: string; labelZh: string }
  | { type: 'play'; preset?: PlayPresetId; guided?: boolean; labelEn: string; labelZh: string }
  | { type: 'learn'; labelEn: string; labelZh: string };

export interface CoachingInsight {
  id: string;
  severity: 'focus' | 'watch' | 'strength';
  confidence: 'early' | 'confident';
  titleEn: string;
  titleZh: string;
  summaryEn: string;
  summaryZh: string;
  tipEn: string;
  tipZh: string;
  evidenceEn: string;
  evidenceZh: string;
  actionLink: InsightActionLink;
}

export interface PlayingStyleBadge {
  id: 'patient_bold' | 'action_seeker' | 'cautious_defender' | 'selective_steady' | 'balanced_club';
  titleEn: string;
  titleZh: string;
  taglineEn: string;
  taglineZh: string;
  confidence: 'early' | 'confident';
}

export interface PositionBreakdownRow {
  position: Position;
  hands: number;
  entryPct: number | null;
  raisePct: number | null;
  netBb: number;
  bbPer100: number | null;
}

export interface DifficultyBreakdownRow {
  difficulty: AiDifficulty;
  hands: number;
  wins: number;
  netBb: number;
  bbPer100: number | null;
}

export interface TrendPoint {
  index: number;
  handId: string;
  handNumber: number;
  deltaBb: number;
  cumNetBb: number;
  playedAt: number;
}

export interface HandFilterOptions {
  format?: 'all' | 'cash' | 'cups' | 'matches' | 'friends';
  difficulty?: 'all' | AiDifficulty;
  tableGroup?: 'all' | 'heads_up' | 'ring';
}

export interface PlayerIntelligenceReport {
  totalHands: number;
  handsWon: number;
  winPct: number | null;
  netBb: number;
  netChips: number;
  bbPer100: number | null;
  biggestWinBb: number;
  biggestLossBb: number;
  gradedDecisionsCount: number;
  avgDecisionAccuracy: number | null;
  handsUntilStyleUnlock: number;
  handsUntilCoachingUnlock: number;
  style: PlayingStyleBadge | null;
  metrics: RegularizedMetric[];
  insights: CoachingInsight[];
  trendPoints: TrendPoint[];
  byPosition: PositionBreakdownRow[];
  byDifficulty: DifficultyBreakdownRow[];
}

interface TargetZone {
  low: number;
  mid: number;
  high: number;
}

const ENTRY_TARGET_BY_SIZE: Record<ArenaSize, TargetZone> = {
  2: { low: 0.5, mid: 0.65, high: 0.8 },
  3: { low: 0.3, mid: 0.42, high: 0.54 },
  4: { low: 0.24, mid: 0.34, high: 0.46 },
  6: { low: 0.18, mid: 0.26, high: 0.34 },
};

const RAISE_TARGET_BY_SIZE: Record<ArenaSize, TargetZone> = {
  2: { low: 0.34, mid: 0.48, high: 0.64 },
  3: { low: 0.22, mid: 0.32, high: 0.44 },
  4: { low: 0.17, mid: 0.25, high: 0.35 },
  6: { low: 0.13, mid: 0.2, high: 0.28 },
};

const POSITION_ORDER: readonly Position[] = ['BTN', 'CO', 'HJ', 'UTG', 'SB', 'BB'];
const DIFFICULTY_ORDER: readonly AiDifficulty[] = ['relaxed', 'balanced', 'sharp', 'expert'];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Empirical Bayes Beta-Binomial shrinkage estimator:
 * Pulls noisy small-sample rates smoothly toward the format-appropriate prior mean.
 */
export function computeRegularizedRate(
  successes: number,
  trials: number,
  priorMean: number,
  priorWeight: number
): number {
  const safeTrials = Math.max(0, trials);
  const safeSuccesses = Math.max(0, Math.min(safeTrials, successes));
  return (safeSuccesses + priorWeight * priorMean) / (safeTrials + priorWeight);
}

function resolveConfidence(
  sampleSize: number,
  minSample: number,
  confidentSample: number
): SampleConfidence {
  if (sampleSize < minSample) return 'insufficient';
  if (sampleSize < confidentSample) return 'early';
  return 'confident';
}

function resolveStatus(
  value: number,
  targetLow: number,
  targetHigh: number,
  confidence: SampleConfidence
): MetricStatus {
  if (confidence === 'insufficient') return 'locked';
  if (value < targetLow) return 'low';
  if (value > targetHigh) return 'high';
  return 'balanced';
}

function computeWeightedTarget(
  hands: ArchivedHandRecord[],
  table: Record<ArenaSize, TargetZone>
): TargetZone {
  if (hands.length === 0) return table[6];
  let low = 0;
  let mid = 0;
  let high = 0;
  for (const h of hands) {
    const z = table[h.tableSize] ?? table[6];
    low += z.low;
    mid += z.mid;
    high += z.high;
  }
  const inv = 1 / hands.length;
  return {
    low: low * inv,
    mid: mid * inv,
    high: high * inv,
  };
}

export function filterArchivedHands(
  hands: ArchivedHandRecord[],
  filter: HandFilterOptions = {}
): ArchivedHandRecord[] {
  return hands.filter((h) => {
    if (filter.format === 'cash' && h.arenaFormat !== 'cash') return false;
    if (filter.format === 'cups' && h.arenaFormat !== 'sng_turbo_3' && h.arenaFormat !== 'sng_6max') {
      return false;
    }
    if (filter.format === 'matches' && !h.matchKind && h.arenaFormat !== 'hu_freezeout') {
      return false;
    }
    if (filter.format === 'friends' && h.source !== 'friends') {
      return false;
    }
    if (filter.difficulty && filter.difficulty !== 'all' && h.botDifficulty !== filter.difficulty) {
      return false;
    }
    if (filter.tableGroup === 'heads_up' && h.tableSize !== 2) return false;
    if (filter.tableGroup === 'ring' && h.tableSize === 2) return false;
    return true;
  });
}

function classifyPlayingStyle(
  totalHands: number,
  entryMetric: RegularizedMetric,
  raiseMetric: RegularizedMetric,
  aggMetric: RegularizedMetric
): PlayingStyleBadge | null {
  if (totalHands < STYLE_MIN_SAMPLE) return null;
  const confidence: 'early' | 'confident' =
    totalHands >= PREFLOP_CONFIDENT_SAMPLE ? 'confident' : 'early';

  const entryOffset =
    entryMetric.regularizedValue - (entryMetric.targetLow + entryMetric.targetHigh) / 2;
  const raiseShare =
    entryMetric.regularizedValue > 0.01
      ? raiseMetric.regularizedValue / entryMetric.regularizedValue
      : 0.6;
  const isAggressive = raiseShare >= 0.62 || aggMetric.regularizedValue >= 1.85;

  if (entryOffset > 0.06 && isAggressive) {
    return {
      id: 'action_seeker',
      titleEn: 'Action Driver',
      titleZh: '主动进攻型',
      taglineEn: 'You like getting involved in pots and putting pressure on opponents.',
      taglineZh: '你喜欢积极参与底池，并主动给对手施加压力。',
      confidence,
    };
  }
  if (entryOffset > 0.06 && !isAggressive) {
    return {
      id: 'cautious_defender',
      titleEn: 'Curious Caller',
      titleZh: '偏爱看牌型',
      taglineEn: 'You enjoy seeing lots of flops, often by calling rather than raising.',
      taglineZh: '你喜欢看更多翻牌，倾向用跟注进入底池而不是加注。',
      confidence,
    };
  }
  if (entryOffset < -0.05 && isAggressive) {
    return {
      id: 'patient_bold',
      titleEn: 'Patient & Bold',
      titleZh: '沉稳果断型',
      taglineEn: 'You wait for quality starting hands and play them decisively.',
      taglineZh: '你耐心等待优质起手牌，一旦入池就打得非常果断。',
      confidence,
    };
  }
  if (entryOffset < -0.05 && !isAggressive) {
    return {
      id: 'selective_steady',
      titleEn: 'Careful & Selective',
      titleZh: '谨慎稳健型',
      taglineEn: 'You protect your chips well and avoid risky spots early.',
      taglineZh: '你很注重保护筹码，懂得避开高风险局面。',
      confidence,
    };
  }
  return {
    id: 'balanced_club',
    titleEn: 'Balanced All-Rounder',
    titleZh: '均衡全能型',
    taglineEn: 'You mix patience with timely aggression—hard for bots to read.',
    taglineZh: '你兼顾耐心与进攻节奏，让对手很难摸透你的牌力。',
    confidence,
  };
}

export function analyzePlayerIntelligence(
  allHands: ArchivedHandRecord[],
  filter: HandFilterOptions = {}
): PlayerIntelligenceReport {
  const hands = filterArchivedHands(allHands, filter).sort((a, b) => a.playedAt - b.playedAt);
  const totalHands = hands.length;

  let handsWon = 0;
  let netBb = 0;
  let netChips = 0;
  let biggestWinBb = 0;
  let biggestLossBb = 0;

  let enterCount = 0;
  let raiseCount = 0;
  let threeBetCount = 0;
  let threeBetOpps = 0;
  let cbetCount = 0;
  let cbetOpps = 0;
  let foldToCbetCount = 0;
  let foldToCbetOpps = 0;
  let sawFlopCount = 0;
  let showdownCount = 0;
  let showdownWinCount = 0;
  let postflopAgg = 0;
  let postflopCalls = 0;

  let gradedDecisionsCount = 0;
  let accuracySum = 0;
  const missReasonCounts = new Map<string, number>();

  const posMap = new Map<
    Position,
    { hands: number; enters: number; raises: number; netBb: number }
  >();
  for (const pos of POSITION_ORDER) {
    posMap.set(pos, { hands: 0, enters: 0, raises: 0, netBb: 0 });
  }

  const diffMap = new Map<
    AiDifficulty,
    { hands: number; wins: number; netBb: number }
  >();
  for (const diff of DIFFICULTY_ORDER) {
    diffMap.set(diff, { hands: 0, wins: 0, netBb: 0 });
  }

  const trendPoints: TrendPoint[] = [];
  let runningNetBb = 0;

  for (let i = 0; i < hands.length; i++) {
    const h = hands[i];
    if (h.heroWon) handsWon += 1;
    netBb += h.deltaBb;
    netChips += h.deltaChips;
    if (h.deltaBb > biggestWinBb) biggestWinBb = h.deltaBb;
    if (h.deltaBb < biggestLossBb) biggestLossBb = h.deltaBb;

    runningNetBb = round2(runningNetBb + h.deltaBb);
    trendPoints.push({
      index: i + 1,
      handId: h.id,
      handNumber: h.handNumber,
      deltaBb: h.deltaBb,
      cumNetBb: runningNetBb,
      playedAt: h.playedAt,
    });

    if (h.didEnterPot) enterCount += 1;
    if (h.didRaisePreflop) raiseCount += 1;
    if (h.hadThreeBetOpp) {
      threeBetOpps += 1;
      if (h.didThreeBet) threeBetCount += 1;
    }
    if (h.hadCbetOpp) {
      cbetOpps += 1;
      if (h.didCbet) cbetCount += 1;
    }
    if (h.hadFoldToCbetOpp) {
      foldToCbetOpps += 1;
      if (h.didFoldToCbet) foldToCbetCount += 1;
    }
    if (h.sawFlop) {
      sawFlopCount += 1;
      if (h.wentToShowdown) {
        showdownCount += 1;
        if (h.wonAtShowdown) showdownWinCount += 1;
      }
    }
    postflopAgg += h.postflopAggressiveActions;
    postflopCalls += h.postflopCalls;

    for (const a of h.audits) {
      if (a.ungraded) continue;
      gradedDecisionsCount += 1;
      accuracySum += a.accuracyScore;
      if (a.grade === 'Mistake' || a.grade === 'Blunder' || a.grade === 'Inaccuracy') {
        const key = a.reason ?? 'general';
        missReasonCounts.set(key, (missReasonCounts.get(key) ?? 0) + 1);
      }
    }

    const pRow = posMap.get(h.heroPosition);
    if (pRow) {
      pRow.hands += 1;
      if (h.didEnterPot) pRow.enters += 1;
      if (h.didRaisePreflop) pRow.raises += 1;
      pRow.netBb += h.deltaBb;
    }

    const dRow = diffMap.get(h.botDifficulty);
    if (dRow) {
      dRow.hands += 1;
      if (h.heroWon) dRow.wins += 1;
      dRow.netBb += h.deltaBb;
    }
  }

  const entryZone = computeWeightedTarget(hands, ENTRY_TARGET_BY_SIZE);
  const raiseZone = computeWeightedTarget(hands, RAISE_TARGET_BY_SIZE);

  const entryConf = resolveConfidence(totalHands, PREFLOP_MIN_SAMPLE, PREFLOP_CONFIDENT_SAMPLE);
  const entryReg = computeRegularizedRate(enterCount, totalHands, entryZone.mid, 14);
  const entryMetric: RegularizedMetric = {
    id: 'entry_rate',
    labelEn: 'Hands Entered',
    labelZh: '翻前入池率',
    hintEn: 'How often you put chips in before the flop (excluding forced blinds).',
    hintZh: '翻牌前主动投入筹码参与底池的比例（不含强制盲注）。',
    rawCount: enterCount,
    sampleSize: totalHands,
    minSample: PREFLOP_MIN_SAMPLE,
    confidentSample: PREFLOP_CONFIDENT_SAMPLE,
    rawValue: totalHands > 0 ? enterCount / totalHands : null,
    regularizedValue: entryReg,
    targetLow: entryZone.low,
    targetHigh: entryZone.high,
    status: resolveStatus(entryReg, entryZone.low, entryZone.high, entryConf),
    confidence: entryConf,
    format: 'percent',
  };

  const raiseConf = resolveConfidence(totalHands, PREFLOP_MIN_SAMPLE, PREFLOP_CONFIDENT_SAMPLE);
  const raiseReg = computeRegularizedRate(raiseCount, totalHands, raiseZone.mid, 14);
  const raiseMetric: RegularizedMetric = {
    id: 'raise_rate',
    labelEn: 'Preflop Raises',
    labelZh: '翻前加注率',
    hintEn: 'How often you take the lead by raising before the flop.',
    hintZh: '翻牌前通过加注掌握主动权的比例。',
    rawCount: raiseCount,
    sampleSize: totalHands,
    minSample: PREFLOP_MIN_SAMPLE,
    confidentSample: PREFLOP_CONFIDENT_SAMPLE,
    rawValue: totalHands > 0 ? raiseCount / totalHands : null,
    regularizedValue: raiseReg,
    targetLow: raiseZone.low,
    targetHigh: raiseZone.high,
    status: resolveStatus(raiseReg, raiseZone.low, raiseZone.high, raiseConf),
    confidence: raiseConf,
    format: 'percent',
  };

  const threeBetConf = resolveConfidence(threeBetOpps, POSTFLOP_MIN_SAMPLE, POSTFLOP_CONFIDENT_SAMPLE);
  const threeBetReg = computeRegularizedRate(threeBetCount, threeBetOpps, 0.08, 12);
  const threeBetMetric: RegularizedMetric = {
    id: 'three_bet_rate',
    labelEn: 'Re-Raise Rate',
    labelZh: '翻前再加注',
    hintEn: 'How often you re-raise when an opponent opens the betting.',
    hintZh: '面对对手率先加注时，选择反加夺回主动权的比例。',
    rawCount: threeBetCount,
    sampleSize: threeBetOpps,
    minSample: POSTFLOP_MIN_SAMPLE,
    confidentSample: POSTFLOP_CONFIDENT_SAMPLE,
    rawValue: threeBetOpps > 0 ? threeBetCount / threeBetOpps : null,
    regularizedValue: threeBetReg,
    targetLow: 0.04,
    targetHigh: 0.14,
    status: resolveStatus(threeBetReg, 0.04, 0.14, threeBetConf),
    confidence: threeBetConf,
    format: 'percent',
  };

  const cbetConf = resolveConfidence(cbetOpps, POSTFLOP_MIN_SAMPLE, POSTFLOP_CONFIDENT_SAMPLE);
  const cbetReg = computeRegularizedRate(cbetCount, cbetOpps, 0.58, 10);
  const cbetMetric: RegularizedMetric = {
    id: 'flop_followup_rate',
    labelEn: 'Flop Follow-Up Bet',
    labelZh: '翻牌持续下注',
    hintEn: 'When you raised before the flop, how often you bet again on the flop.',
    hintZh: '翻前由你领打加注后，翻牌圈继续主动下注的比例。',
    rawCount: cbetCount,
    sampleSize: cbetOpps,
    minSample: POSTFLOP_MIN_SAMPLE,
    confidentSample: POSTFLOP_CONFIDENT_SAMPLE,
    rawValue: cbetOpps > 0 ? cbetCount / cbetOpps : null,
    regularizedValue: cbetReg,
    targetLow: 0.4,
    targetHigh: 0.76,
    status: resolveStatus(cbetReg, 0.4, 0.76, cbetConf),
    confidence: cbetConf,
    format: 'percent',
  };

  const foldCbetConf = resolveConfidence(foldToCbetOpps, POSTFLOP_MIN_SAMPLE, POSTFLOP_CONFIDENT_SAMPLE);
  const foldCbetReg = computeRegularizedRate(foldToCbetCount, foldToCbetOpps, 0.46, 10);
  const foldCbetMetric: RegularizedMetric = {
    id: 'fold_to_flop_bet',
    labelEn: 'Fold to Flop Bet',
    labelZh: '面对翻牌下注弃牌',
    hintEn: 'How often you fold when the preflop raiser bets the flop.',
    hintZh: '面对翻前加注者在翻牌圈持续下注时，选择弃牌的比例。',
    rawCount: foldToCbetCount,
    sampleSize: foldToCbetOpps,
    minSample: POSTFLOP_MIN_SAMPLE,
    confidentSample: POSTFLOP_CONFIDENT_SAMPLE,
    rawValue: foldToCbetOpps > 0 ? foldToCbetCount / foldToCbetOpps : null,
    regularizedValue: foldCbetReg,
    targetLow: 0.32,
    targetHigh: 0.62,
    status: resolveStatus(foldCbetReg, 0.32, 0.62, foldCbetConf),
    confidence: foldCbetConf,
    format: 'percent',
  };

  const sdReachConf = resolveConfidence(sawFlopCount, POSTFLOP_MIN_SAMPLE, POSTFLOP_CONFIDENT_SAMPLE);
  const sdReachReg = computeRegularizedRate(showdownCount, sawFlopCount, 0.3, 12);
  const sdReachMetric: RegularizedMetric = {
    id: 'showdown_reach',
    labelEn: 'Showdown Reach',
    labelZh: '摊牌率',
    hintEn: 'Of hands where you see the flop, how often you stay until cards flip.',
    hintZh: '看到翻牌之后，一直坚持打到最后摊牌比大小的比例。',
    rawCount: showdownCount,
    sampleSize: sawFlopCount,
    minSample: POSTFLOP_MIN_SAMPLE,
    confidentSample: POSTFLOP_CONFIDENT_SAMPLE,
    rawValue: sawFlopCount > 0 ? showdownCount / sawFlopCount : null,
    regularizedValue: sdReachReg,
    targetLow: 0.22,
    targetHigh: 0.38,
    status: resolveStatus(sdReachReg, 0.22, 0.38, sdReachConf),
    confidence: sdReachConf,
    format: 'percent',
  };

  const sdWinConf = resolveConfidence(showdownCount, POSTFLOP_MIN_SAMPLE, POSTFLOP_CONFIDENT_SAMPLE);
  const sdWinReg = computeRegularizedRate(showdownWinCount, showdownCount, 0.53, 12);
  const sdWinMetric: RegularizedMetric = {
    id: 'showdown_win',
    labelEn: 'Showdown Wins',
    labelZh: '摊牌胜率',
    hintEn: 'How often you win the pot when hands reach showdown.',
    hintZh: '打到最后摊牌比大小时，成功赢下底池的比例。',
    rawCount: showdownWinCount,
    sampleSize: showdownCount,
    minSample: POSTFLOP_MIN_SAMPLE,
    confidentSample: POSTFLOP_CONFIDENT_SAMPLE,
    rawValue: showdownCount > 0 ? showdownWinCount / showdownCount : null,
    regularizedValue: sdWinReg,
    targetLow: 0.46,
    targetHigh: 0.62,
    status: resolveStatus(sdWinReg, 0.46, 0.62, sdWinConf),
    confidence: sdWinConf,
    format: 'percent',
  };

  const postflopTotalActions = postflopAgg + postflopCalls;
  const aggConf = resolveConfidence(postflopTotalActions, POSTFLOP_MIN_SAMPLE, POSTFLOP_CONFIDENT_SAMPLE);
  const aggReg = (postflopAgg + 4 * 1.8) / (postflopCalls + 4);
  const aggMetric: RegularizedMetric = {
    id: 'aggression_ratio',
    labelEn: 'Bet-to-Call Pace',
    labelZh: '翻后进攻比',
    hintEn: 'Postflop bets and raises compared to calls (balanced play sits near 1.5–3.0×).',
    hintZh: '翻牌后下注加注与跟注的比值（稳健节奏通常在 1.5–3.0 倍之间）。',
    rawCount: postflopAgg,
    sampleSize: postflopTotalActions,
    minSample: POSTFLOP_MIN_SAMPLE,
    confidentSample: POSTFLOP_CONFIDENT_SAMPLE,
    rawValue: postflopTotalActions > 0 ? (postflopCalls > 0 ? postflopAgg / postflopCalls : postflopAgg) : null,
    regularizedValue: round2(aggReg),
    targetLow: 1.3,
    targetHigh: 3.2,
    status: resolveStatus(aggReg, 1.3, 3.2, aggConf),
    confidence: aggConf,
    format: 'ratio',
  };

  const metrics: RegularizedMetric[] = [
    entryMetric,
    raiseMetric,
    threeBetMetric,
    cbetMetric,
    foldCbetMetric,
    sdReachMetric,
    sdWinMetric,
    aggMetric,
  ];

  const style = classifyPlayingStyle(totalHands, entryMetric, raiseMetric, aggMetric);
  const avgDecisionAccuracy =
    gradedDecisionsCount > 0 ? Math.round(accuracySum / gradedDecisionsCount) : null;

  // Build plain-coaching insights strictly gated by sample thresholds
  const insights: CoachingInsight[] = [];

  if (totalHands >= PREFLOP_MIN_SAMPLE && entryMetric.status === 'high') {
    insights.push({
      id: 'loose_preflop',
      severity: 'focus',
      confidence: entryMetric.confidence === 'confident' ? 'confident' : 'early',
      titleEn: 'Playing a bit too many starting hands',
      titleZh: '翻前入池略微偏松',
      summaryEn:
        'You are entering more pots before the flop than usual for these table sizes, which often leaves you with awkward second-best pairs later.',
      summaryZh:
        '你在当前桌型下翻前参与底池的比例偏高，容易在翻牌后陷入尴尬的边缘对子局面。',
      tipEn:
        'Try folding weak offsuit hands from early seats and save your chips for strong pairs, suited connectors, and late-position spots.',
      tipZh:
        '前位果断弃掉偏弱的非同花散牌，把筹码留给大对子、同花连张和后位好机会。',
      evidenceEn: `Based on ${totalHands} hands (${Math.round(entryMetric.regularizedValue * 100)}% smoothed entry vs ${Math.round(entryMetric.targetLow * 100)}–${Math.round(entryMetric.targetHigh * 100)}% comfort zone)`,
      evidenceZh: `基于 ${totalHands} 手牌（平滑入池率 ${Math.round(entryMetric.regularizedValue * 100)}%，建议区间 ${Math.round(entryMetric.targetLow * 100)}–${Math.round(entryMetric.targetHigh * 100)}%）`,
      actionLink: {
        type: 'puzzle',
        puzzleId: 'mc-fold-tight-nora',
        labelEn: 'Practice disciplined folds',
        labelZh: '练习果断弃牌谜题',
      },
    });
  } else if (entryMetric.status === 'low') {
    insights.push({
      id: 'tight_preflop',
      severity: 'watch',
      confidence: entryMetric.confidence === 'confident' ? 'confident' : 'early',
      titleEn: 'Passing up good late-seat pots',
      titleZh: '可以适当放宽后位入池',
      summaryEn:
        'Your patience keeps you out of trouble, though folding too often lets the blinds nibble away at your stack.',
      summaryZh:
        '你的耐心帮你避开了很多麻烦，但如果弃牌过多，盲注会慢慢消耗你的筹码。',
      tipEn:
        'When everyone folds to you on the Button or Cutoff, try raising with suited Aces, broadways, and medium pairs.',
      tipZh:
        '当庄位或关煞位前面无人加注时，可以大胆用同花 A、两张大牌或中小对子率先加注。',
      evidenceEn: `Based on ${totalHands} hands (${Math.round(entryMetric.regularizedValue * 100)}% smoothed entry)`,
      evidenceZh: `基于 ${totalHands} 手牌（平滑入池率 ${Math.round(entryMetric.regularizedValue * 100)}%）`,
      actionLink: {
        type: 'play',
        preset: 'welcome_6max',
        labelEn: 'Play a 6-seat table',
        labelZh: '去 6 人桌实战练手',
      },
    });
  }

  // Passive preflop gap: entering a lot more often than raising
  if (
    entryMetric.confidence !== 'insufficient' &&
    entryMetric.regularizedValue - raiseMetric.regularizedValue > 0.14
  ) {
    insights.push({
      id: 'passive_preflop_calling',
      severity: 'focus',
      confidence: entryMetric.confidence === 'confident' ? 'confident' : 'early',
      titleEn: 'Calling before the flop instead of taking the lead',
      titleZh: '翻前偏爱跟注，较少主动加注',
      summaryEn:
        'You enter plenty of pots by calling rather than raising. Raising lets you win uncontested pots and puts opponents on the back foot.',
      summaryZh:
        '你入池时跟注偏多、加注偏少。主动加注既能直接拿下底池，也能在翻牌后掌握主导权。',
      tipEn:
        'When your hand is strong enough to play first in, prefer a clean open-raise instead of just calling the big blind.',
      tipZh:
        '只要起手牌值得率先入池，尽量直接加注领打，少用平跟进池。',
      evidenceEn: `Entry ${Math.round(entryMetric.regularizedValue * 100)}% vs Raise ${Math.round(raiseMetric.regularizedValue * 100)}% across ${totalHands} hands`,
      evidenceZh: `${totalHands} 手牌中平滑入池 ${Math.round(entryMetric.regularizedValue * 100)}% vs 加注 ${Math.round(raiseMetric.regularizedValue * 100)}%`,
      actionLink: {
        type: 'puzzle',
        puzzleId: 'mc-monster-set',
        labelEn: 'Practice betting for value',
        labelZh: '练习主动下注谜题',
      },
    });
  }

  // Over-calling to showdown
  if (sdReachMetric.status === 'high') {
    const lowSdWin = sdWinMetric.status === 'low';
    insights.push({
      id: 'over_calling_showdown',
      severity: 'focus',
      confidence: sdReachMetric.confidence === 'confident' ? 'confident' : 'early',
      titleEn: lowSdWin ? 'Paying off big bets too often' : 'Going to showdown very frequently',
      titleZh: lowSdWin ? '面对重注支付偏多' : '打到摊牌的频率偏高',
      summaryEn: lowSdWin
        ? 'You reach showdown often after seeing the flop, but opponents are showing up with stronger hands more than half the time.'
        : 'You rarely let go after the flop. Holding on with strong pairs is great, just watch out for scary boards where opponents bet huge.',
      summaryZh: lowSdWin
        ? '看到翻牌后你经常一路跟到摊牌，但对手亮出更强成牌的比例偏高。'
        : '翻牌后你很少轻易放弃。强顶对坚持很好，但遇到危险牌面和重注时要懂得及时止损。',
      tipEn:
        'When a cautious bot fires big on a four-flush or scary turn/river, folding a small pair saves huge chunks of your stack.',
      tipZh:
        '遇到谨慎对手在同花面或惊悚转河牌下重注时，果断弃掉小对子能帮你省下大量筹码。',
      evidenceEn: `${showdownCount} showdowns from ${sawFlopCount} flops seen`,
      evidenceZh: `看翻牌 ${sawFlopCount} 次中有 ${showdownCount} 次打到摊牌`,
      actionLink: {
        type: 'puzzle',
        puzzleId: 'mc-fold-tight-nora',
        labelEn: 'Try the tough-fold puzzle',
        labelZh: '挑战面对重注弃牌谜题',
      },
    });
  }

  // Folding too quickly on the flop
  if (foldCbetMetric.status === 'high') {
    insights.push({
      id: 'folding_too_much_flop',
      severity: 'watch',
      confidence: foldCbetMetric.confidence === 'confident' ? 'confident' : 'early',
      titleEn: 'Giving up a little too fast on the flop',
      titleZh: '翻牌面对下注弃牌偏快',
      summaryEn:
        'Opponents often bet the flop even when they missed. Folding most of the time makes it very profitable for bots to bluff you.',
      summaryZh:
        '对手翻牌圈即使没击中也会经常下注。如果弃牌太频繁，电脑牌友就能轻松靠偷鸡赢走底池。',
      tipEn:
        'Continue at least one street when you flop a pair, a flush draw, or an open-ended straight draw against a modest bet.',
      tipZh:
        '面对中小尺度的翻牌下注，只要击中对子、同花听牌或两头顺听牌，通常值得至少跟注一条街。',
      evidenceEn: `Folded ${foldToCbetCount} of ${foldToCbetOpps} times facing a flop bet`,
      evidenceZh: `面对翻牌持续下注 ${foldToCbetOpps} 次中弃牌 ${foldToCbetCount} 次`,
      actionLink: {
        type: 'puzzle',
        puzzleId: 'mc-catch-bluffer',
        labelEn: 'Practice catching bluffs',
        labelZh: '练习抓偷鸡谜题',
      },
    });
  }

  // Passive postflop play
  if (aggMetric.status === 'low' || cbetMetric.status === 'low') {
    insights.push({
      id: 'passive_postflop',
      severity: 'watch',
      confidence:
        aggMetric.confidence === 'confident' || cbetMetric.confidence === 'confident'
          ? 'confident'
          : 'early',
      titleEn: 'Leaving chips on the table after the flop',
      titleZh: '翻牌后可以更果断地主动下注',
      summaryEn:
        'You tend to check and call after the flop more than betting. Betting your strong hands and good draws builds bigger pots when you are ahead.',
      summaryZh:
        '你在翻牌后偏爱过牌和跟注。拿着强牌或好听牌主动下注，才能在领先时赢下更大的底池。',
      tipEn:
        'When you hit top pair or better, bet half to two-thirds of the pot so weaker pairs pay to keep playing.',
      tipZh:
        '击中顶对或更强牌型时，尝试下注半池到三分之二池，让对手的弱牌为你买单。',
      evidenceEn: `${postflopAgg} bets/raises vs ${postflopCalls} calls after the flop`,
      evidenceZh: `翻牌后共下注/加注 ${postflopAgg} 次，跟注 ${postflopCalls} 次`,
      actionLink: {
        type: 'puzzle',
        puzzleId: 'mc-monster-set',
        labelEn: 'Practice value-betting trips',
        labelZh: '练习强牌价值下注',
      },
    });
  }

  // Decision quality insight from graded table audits
  if (gradedDecisionsCount >= AUDIT_MIN_SAMPLE && avgDecisionAccuracy !== null) {
    if (avgDecisionAccuracy >= 82) {
      insights.push({
        id: 'decision_accuracy_strength',
        severity: 'strength',
        confidence: gradedDecisionsCount >= 20 ? 'confident' : 'early',
        titleEn: 'Sharp, consistent table decisions',
        titleZh: '关键回合决策非常稳健',
        summaryEn: `Your average decision rating is ${avgDecisionAccuracy}% across ${gradedDecisionsCount} reviewed spots—solid fundamentals are paying off.`,
        summaryZh: `在 ${gradedDecisionsCount} 个已评估的关键决策中，你的平均准确度达到 ${avgDecisionAccuracy}%，基本功非常扎实。`,
        tipEn:
          'Ready for a tougher test? Try stepping up to Sharp or Expert bots in Table Settings.',
        tipZh: '想迎接更高挑战？可以在牌桌设置中尝试“进阶”或“大师”难度。',
        evidenceEn: `${gradedDecisionsCount} graded decisions reviewed`,
        evidenceZh: `共评估 ${gradedDecisionsCount} 个关键决策`,
        actionLink: {
          type: 'play',
          preset: 'heads_up',
          labelEn: 'Test yourself in Heads-Up',
          labelZh: '挑战 1v1 单挑桌',
        },
      });
    } else if (avgDecisionAccuracy < 70) {
      let topReason = 'general';
      let topCount = 0;
      for (const [reason, count] of missReasonCounts.entries()) {
        if (count > topCount) {
          topReason = reason;
          topCount = count;
        }
      }
      const mappedPuzzle =
        topReason === 'pot_odds_fold'
          ? 'mc-fold-tight-nora'
          : topReason === 'strong_value' || topReason === 'value_protect_raise'
            ? 'mc-monster-set'
            : topReason === 'pot_odds_call'
              ? 'mc-catch-bluffer'
              : 'mc-free-check-weak';

      insights.push({
        id: 'decision_accuracy_focus',
        severity: 'focus',
        confidence: gradedDecisionsCount >= 20 ? 'confident' : 'early',
        titleEn: 'A few costly turning points to tighten up',
        titleZh: '有几个关键转折点可以打得更准',
        summaryEn: `Your decision rating is ${avgDecisionAccuracy}% across ${gradedDecisionsCount} key spots. Reviewing 2–3 quick puzzles will sharpen your instincts fast.`,
        summaryZh: `在 ${gradedDecisionsCount} 个关键回合中，你的决策准确度为 ${avgDecisionAccuracy}%。刷几道 30 秒小谜题就能快速提升手感。`,
        tipEn:
          'Before calling a large bet, pause and ask: what worse hands could my opponent be betting here?',
        tipZh: '面对大注准备跟注前，先停一秒想想：对手手里有哪些比我弱的牌会这样下注？',
        evidenceEn: `Avg ${avgDecisionAccuracy}% across ${gradedDecisionsCount} graded spots`,
        evidenceZh: `${gradedDecisionsCount} 个已评估回合平均 ${avgDecisionAccuracy}%`,
        actionLink: {
          type: 'puzzle',
          puzzleId: mappedPuzzle,
          labelEn: 'Drill a similar spot',
          labelZh: '针对性刷一道谜题',
        },
      });
    }
  }

  // Positive strength fallback if enough hands & everything looks balanced
  if (
    totalHands >= PREFLOP_MIN_SAMPLE &&
    !insights.some((i) => i.severity === 'strength') &&
    entryMetric.status === 'balanced' &&
    raiseMetric.status === 'balanced'
  ) {
    insights.push({
      id: 'balanced_preflop_strength',
      severity: 'strength',
      confidence: entryMetric.confidence === 'confident' ? 'confident' : 'early',
      titleEn: 'Great starting-hand discipline',
      titleZh: '起手牌选择很有纪律性',
      summaryEn:
        'Your preflop entry and raising rhythm sits right in the sweet spot for the tables you have been playing.',
      summaryZh: '你的翻前入池与加注节奏刚好落在当前桌型的理想区间，基础非常健康。',
      tipEn:
        'Keep pushing your edge in late position and try climbing to higher bot tiers whenever you feel comfortable.',
      tipZh: '继续发挥你在后位的优势，手感好时不妨挑战更高难度的牌友。',
      evidenceEn: `Balanced across ${totalHands} logged hands`,
      evidenceZh: `基于 ${totalHands} 手已记录牌局`,
      actionLink: {
        type: 'play',
        preset: 'cup_sprint_3',
        labelEn: 'Enter a 3-Seat Sprint Cup',
        labelZh: '挑战 3 人极速杯',
      },
    });
  }

  // Sort insights: focus -> watch -> strength, cap at 4 (suppressed below PREFLOP_MIN_SAMPLE)
  const severityRank: Record<CoachingInsight['severity'], number> = {
    focus: 0,
    watch: 1,
    strength: 2,
  };
  insights.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  const topInsights = totalHands >= PREFLOP_MIN_SAMPLE ? insights.slice(0, 4) : [];

  const byPosition: PositionBreakdownRow[] = POSITION_ORDER.map((pos) => {
    const row = posMap.get(pos)!;
    return {
      position: pos,
      hands: row.hands,
      entryPct: row.hands > 0 ? Math.round((row.enters / row.hands) * 100) : null,
      raisePct: row.hands > 0 ? Math.round((row.raises / row.hands) * 100) : null,
      netBb: round2(row.netBb),
      bbPer100: row.hands > 0 ? round2((row.netBb / row.hands) * 100) : null,
    };
  });

  const byDifficulty: DifficultyBreakdownRow[] = DIFFICULTY_ORDER.map((diff) => {
    const row = diffMap.get(diff)!;
    return {
      difficulty: diff,
      hands: row.hands,
      wins: row.wins,
      netBb: round2(row.netBb),
      bbPer100: row.hands > 0 ? round2((row.netBb / row.hands) * 100) : null,
    };
  });

  return {
    totalHands,
    handsWon,
    winPct: totalHands > 0 ? Math.round((handsWon / totalHands) * 100) : null,
    netBb: round2(netBb),
    netChips: Math.round(netChips),
    bbPer100: totalHands > 0 ? round2((netBb / totalHands) * 100) : null,
    biggestWinBb: round2(biggestWinBb),
    biggestLossBb: round2(biggestLossBb),
    gradedDecisionsCount,
    avgDecisionAccuracy,
    handsUntilStyleUnlock: Math.max(0, STYLE_MIN_SAMPLE - totalHands),
    handsUntilCoachingUnlock: Math.max(0, PREFLOP_MIN_SAMPLE - totalHands),
    style,
    metrics,
    insights: topInsights,
    trendPoints,
    byPosition,
    byDifficulty,
  };
}
