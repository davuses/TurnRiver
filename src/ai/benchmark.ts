import { createXoshiro256StarStar } from '../domain/prng';
import {
  applyPlayerAction,
  createTableFromConfig,
  dealHandFromInitialDeal,
  extractInitialDeal,
  getSngTournamentStatus,
  startNewHand,
  type ArenaConfig,
  type BotArchetype,
  type HandInitialDeal,
  type PokerTableState,
} from '../poker/tableEngine';
import { createPokerObservation, isActionLegal, sanitizeBotAction } from './observation';
import { resolveDefaultTimeBudgetMs } from './policyRouter';
import type { BotPolicy, PolicyContext, PolicyProvenance } from './types';

export type BenchmarkMode = 'hu_100bb' | 'sixmax_100bb' | 'cup_3seat';

export interface BenchmarkConfig {
  mode: BenchmarkMode;
  candidate: BotPolicy;
  opponent: BotPolicy;
  /** Number of duplicate deal sets (HU: 2 hands/set, 6-Max: 6 hands/set, Cup: 3 tournaments/set). */
  dealSets: number;
  seed?: string;
  speed?: PolicyContext['speed'];
  timeBudgetMs?: number;
  archetypes?: BotArchetype[];
}

export interface BenchmarkReport {
  mode: BenchmarkMode;
  candidateId: string;
  candidateVersion: string;
  opponentId: string;
  opponentVersion: string;
  seed: string;
  dealSets: number;
  totalHands: number;
  totalTournaments?: number;
  /** Candidate net BB/100 hands (positive = candidate winning). */
  bbPer100: number;
  /** 95% confidence interval half-width in BB/100 (paired across duplicate deal sets). */
  ci95HalfWidthBbPer100: number;
  statisticallyBeatsOpponent: boolean;
  /** Cup-only metrics (baseline fair win rate = 33.33%). */
  cupWinRatePct?: number;
  cupWinRateCi95Pct?: number;
  avgFinishPlace?: number;
  candidateDecisions: number;
  illegalActionCount: number;
  illegalActionRate: number;
  fallbackCount: number;
  fallbackRate: number;
  chipConservationFailures: number;
  provenanceCounts: Partial<Record<PolicyProvenance, number>>;
  latencyMeanMs: number;
  latencyP50Ms: number;
  latencyP95Ms: number;
  elapsedMs: number;
}

const DEFAULT_SIXMAX_ARCHETYPES: BotArchetype[] = [
  'Balanced Reg',
  'Tight-Aggressive',
  'Loose-Aggressive',
  'Calling Station',
  'Tight Nit',
];

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor((sorted.length - 1) * p))
  );
  return sorted[idx];
}

function totalTableChips(state: PokerTableState): number {
  let sum = state.phase === 'SHOWDOWN' || state.phase === 'IDLE' ? 0 : state.potBb;
  for (let i = 0; i < state.seats.length; i++) {
    sum += state.seats[i].stackBb;
  }
  return Math.round(sum * 100) / 100;
}

interface HandRunMetrics {
  finalState: PokerTableState;
  candidateDecisions: number;
  illegalActionCount: number;
  fallbackCount: number;
  chipConservationFailed: boolean;
  provenanceCounts: Partial<Record<PolicyProvenance, number>>;
  candidateLatenciesMs: number[];
}

function playSingleHand(
  initialState: PokerTableState,
  seatPolicies: readonly BotPolicy[],
  candidateSeatIndices: ReadonlySet<number>,
  actionRng: () => number,
  speed: PolicyContext['speed'],
  timeBudgetMs: number
): HandRunMetrics {
  const startChips = totalTableChips(initialState);
  let state = initialState;
  let candidateDecisions = 0;
  let illegalActionCount = 0;
  let fallbackCount = 0;
  const provenanceCounts: Partial<Record<PolicyProvenance, number>> = {};
  const candidateLatenciesMs: number[] = [];

  let guardSteps = 0;
  const maxSteps = 200;

  while (
    state.phase !== 'SHOWDOWN' &&
    state.phase !== 'IDLE' &&
    state.actingSeatIndex !== null &&
    guardSteps < maxSteps
  ) {
    guardSteps++;
    const actor = state.actingSeatIndex;
    const policy = seatPolicies[actor];
    const isCandidate = candidateSeatIndices.has(actor);
    const obs = createPokerObservation(state, actor);

    const t0 = nowMs();
    const decision = policy.decide(obs, {
      rng: actionRng,
      speed,
      timeBudgetMs,
      allowAdaptation: true,
    });
    const elapsed = Math.max(0, nowMs() - t0);

    const legalCheck = isActionLegal(decision.action, obs.legalActions);
    const { action: safeAction } = legalCheck
      ? { action: decision.action }
      : sanitizeBotAction(decision.action, obs.legalActions);

    if (isCandidate) {
      candidateDecisions++;
      candidateLatenciesMs.push(decision.computeMs > 0 ? decision.computeMs : elapsed);
      if (!legalCheck) {
        illegalActionCount++;
      }
      if (decision.fallbackUsed) {
        fallbackCount++;
      }
      provenanceCounts[decision.provenance] =
        (provenanceCounts[decision.provenance] ?? 0) + 1;
    }

    state = applyPlayerAction(state, actor, safeAction.type, safeAction.raiseToBb);
  }

  const endChips = totalTableChips(state);
  const chipConservationFailed = Math.abs(startChips - endChips) > 0.25;

  return {
    finalState: state,
    candidateDecisions,
    illegalActionCount,
    fallbackCount,
    chipConservationFailed,
    provenanceCounts,
    candidateLatenciesMs,
  };
}

function buildFreshCashDeal(
  tableSize: 2 | 6,
  handNumber: number,
  buttonSeatIndex: number,
  archetypes: BotArchetype[],
  dealRng: () => number
): HandInitialDeal {
  const config: ArenaConfig = {
    tableSize,
    startingStackBb: 100,
    arenaFormat: 'cash',
    poolPreset: 'custom',
    botArchetypes: archetypes.slice(0, tableSize - 1),
    heroPositionLock: 'ROTATE',
    blindReadMode: false,
    fastFold: false,
    speed: 'instant',
    botDifficulty: 'standard',
  };
  const base = createTableFromConfig(config);
  const seeded: PokerTableState = {
    ...base,
    handNumber: handNumber - 1,
    buttonSeatIndex: (buttonSeatIndex - 1 + tableSize) % tableSize,
    seats: base.seats.map((s) => ({
      ...s,
      isHero: false,
      archetype: s.archetype === 'Hero' ? 'Balanced Reg' : s.archetype,
      stackBb: 100,
    })),
  };
  const dealt = startNewHand(seeded, dealRng);
  return extractInitialDeal(dealt);
}

function computePairedStats(pairMeansBbPerHand: readonly number[]): {
  bbPer100: number;
  ci95HalfWidthBbPer100: number;
} {
  const n = pairMeansBbPerHand.length;
  if (n === 0) return { bbPer100: 0, ci95HalfWidthBbPer100: 0 };
  let sum = 0;
  for (let i = 0; i < n; i++) sum += pairMeansBbPerHand[i];
  const mean = sum / n;
  if (n === 1) return { bbPer100: mean * 100, ci95HalfWidthBbPer100: 0 };

  let sqDiff = 0;
  for (let i = 0; i < n; i++) {
    const d = pairMeansBbPerHand[i] - mean;
    sqDiff += d * d;
  }
  const variance = sqDiff / (n - 1);
  const se = Math.sqrt(variance / n);
  return {
    bbPer100: Math.round(mean * 100 * 100) / 100,
    ci95HalfWidthBbPer100: Math.round(1.96 * se * 100 * 100) / 100,
  };
}

/**
 * Runs a deterministic, duplicate-deal, seat-rotated headless poker benchmark.
 */
export function runHeadlessBenchmark(cfg: BenchmarkConfig): BenchmarkReport {
  const tStart = nowMs();
  const seed = cfg.seed ?? `turnriver-bench-${cfg.mode}-v1`;
  const speed = cfg.speed ?? 'normal';
  const timeBudgetMs = cfg.timeBudgetMs ?? resolveDefaultTimeBudgetMs(speed);
  const dealPrng = createXoshiro256StarStar(`${seed}:deals`);
  const actionPrng = createXoshiro256StarStar(`${seed}:actions`);
  const dealRng = () => dealPrng.nextFloat();
  const actionRng = () => actionPrng.nextFloat();

  let totalHands = 0;
  let candidateDecisions = 0;
  let illegalActionCount = 0;
  let fallbackCount = 0;
  let chipConservationFailures = 0;
  const provenanceCounts: Partial<Record<PolicyProvenance, number>> = {};
  const latencies: number[] = [];

  const accumulate = (m: HandRunMetrics) => {
    totalHands++;
    candidateDecisions += m.candidateDecisions;
    illegalActionCount += m.illegalActionCount;
    fallbackCount += m.fallbackCount;
    if (m.chipConservationFailed) chipConservationFailures++;
    for (const [k, v] of Object.entries(m.provenanceCounts)) {
      const key = k as PolicyProvenance;
      provenanceCounts[key] = (provenanceCounts[key] ?? 0) + (v ?? 0);
    }
    for (let i = 0; i < m.candidateLatenciesMs.length; i++) {
      latencies.push(m.candidateLatenciesMs[i]);
    }
  };

  if (cfg.mode === 'hu_100bb') {
    const archetypes = cfg.archetypes ?? ['Balanced Reg'];
    const pairMeans: number[] = [];

    for (let setIdx = 0; setIdx < cfg.dealSets; setIdx++) {
      const btn = setIdx % 2;
      const deal = buildFreshCashDeal(2, setIdx + 1, btn, archetypes, dealRng);

      // Leg A: Candidate in Seat 0, Opponent in Seat 1
      const stateA = dealHandFromInitialDeal(deal);
      const resA = playSingleHand(
        stateA,
        [cfg.candidate, cfg.opponent],
        new Set([0]),
        actionRng,
        speed,
        timeBudgetMs
      );
      accumulate(resA);
      const deltaA = resA.finalState.seats[0].stackBb - 100;

      // Leg B: Opponent in Seat 0, Candidate in Seat 1 (exact mirror deal!)
      const stateB = dealHandFromInitialDeal(deal);
      const resB = playSingleHand(
        stateB,
        [cfg.opponent, cfg.candidate],
        new Set([1]),
        actionRng,
        speed,
        timeBudgetMs
      );
      accumulate(resB);
      const deltaB = resB.finalState.seats[1].stackBb - 100;

      pairMeans.push((deltaA + deltaB) / 2);
    }

    const { bbPer100, ci95HalfWidthBbPer100 } = computePairedStats(pairMeans);
    latencies.sort((a, b) => a - b);
    const meanLat =
      latencies.length > 0
        ? latencies.reduce((a, b) => a + b, 0) / latencies.length
        : 0;

    return {
      mode: cfg.mode,
      candidateId: cfg.candidate.id,
      candidateVersion: cfg.candidate.version,
      opponentId: cfg.opponent.id,
      opponentVersion: cfg.opponent.version,
      seed,
      dealSets: cfg.dealSets,
      totalHands,
      bbPer100,
      ci95HalfWidthBbPer100,
      statisticallyBeatsOpponent: bbPer100 - ci95HalfWidthBbPer100 > 0,
      candidateDecisions,
      illegalActionCount,
      illegalActionRate:
        candidateDecisions > 0 ? illegalActionCount / candidateDecisions : 0,
      fallbackCount,
      fallbackRate: candidateDecisions > 0 ? fallbackCount / candidateDecisions : 0,
      chipConservationFailures,
      provenanceCounts,
      latencyMeanMs: Math.round(meanLat * 1000) / 1000,
      latencyP50Ms: Math.round(percentile(latencies, 0.5) * 1000) / 1000,
      latencyP95Ms: Math.round(percentile(latencies, 0.95) * 1000) / 1000,
      elapsedMs: Math.round(nowMs() - tStart),
    };
  }

  if (cfg.mode === 'sixmax_100bb') {
    const archetypes = cfg.archetypes ?? DEFAULT_SIXMAX_ARCHETYPES;
    const setMeans: number[] = [];

    for (let setIdx = 0; setIdx < cfg.dealSets; setIdx++) {
      const btn = setIdx % 6;
      const deal = buildFreshCashDeal(6, setIdx + 1, btn, archetypes, dealRng);

      let setDeltaSum = 0;
      for (let candSeat = 0; candSeat < 6; candSeat++) {
        const policies: BotPolicy[] = new Array(6).fill(cfg.opponent);
        policies[candSeat] = cfg.candidate;
        const state = dealHandFromInitialDeal(deal);
        const res = playSingleHand(
          state,
          policies,
          new Set([candSeat]),
          actionRng,
          speed,
          timeBudgetMs
        );
        accumulate(res);
        setDeltaSum += res.finalState.seats[candSeat].stackBb - 100;
      }
      setMeans.push(setDeltaSum / 6);
    }

    const { bbPer100, ci95HalfWidthBbPer100 } = computePairedStats(setMeans);
    latencies.sort((a, b) => a - b);
    const meanLat =
      latencies.length > 0
        ? latencies.reduce((a, b) => a + b, 0) / latencies.length
        : 0;

    return {
      mode: cfg.mode,
      candidateId: cfg.candidate.id,
      candidateVersion: cfg.candidate.version,
      opponentId: cfg.opponent.id,
      opponentVersion: cfg.opponent.version,
      seed,
      dealSets: cfg.dealSets,
      totalHands,
      bbPer100,
      ci95HalfWidthBbPer100,
      statisticallyBeatsOpponent: bbPer100 - ci95HalfWidthBbPer100 > 0,
      candidateDecisions,
      illegalActionCount,
      illegalActionRate:
        candidateDecisions > 0 ? illegalActionCount / candidateDecisions : 0,
      fallbackCount,
      fallbackRate: candidateDecisions > 0 ? fallbackCount / candidateDecisions : 0,
      chipConservationFailures,
      provenanceCounts,
      latencyMeanMs: Math.round(meanLat * 1000) / 1000,
      latencyP50Ms: Math.round(percentile(latencies, 0.5) * 1000) / 1000,
      latencyP95Ms: Math.round(percentile(latencies, 0.95) * 1000) / 1000,
      elapsedMs: Math.round(nowMs() - tStart),
    };
  }

  // cup_3seat: 3-player winner-take-all knockout cup, rotated across all 3 seats per set
  const archetypes = cfg.archetypes ?? ['Balanced Reg', 'Balanced Reg'];
  let totalTournaments = 0;
  let totalWins = 0;
  let finishPlaceSum = 0;
  const setChipDeltaMeans: number[] = [];

  for (let setIdx = 0; setIdx < cfg.dealSets; setIdx++) {
    let setChipDelta = 0;
    for (let candSeat = 0; candSeat < 3; candSeat++) {
      totalTournaments++;
      const tourneyPrng = createXoshiro256StarStar(`${seed}:cup:${setIdx}`);
      const tourneyDealRng = () => tourneyPrng.nextFloat();

      const config: ArenaConfig = {
        tableSize: 3,
        startingStackBb: 50,
        arenaFormat: 'sng_turbo_3',
        poolPreset: 'custom',
        botArchetypes: archetypes.slice(0, 2),
        heroPositionLock: 'ROTATE',
        blindReadMode: false,
        fastFold: false,
        speed: 'instant',
        botDifficulty: 'standard',
      };
      const rawTable = createTableFromConfig(config);
      let table: PokerTableState = {
        ...rawTable,
        buttonSeatIndex: setIdx % 3,
        seats: rawTable.seats.map((s) => ({
          ...s,
          isHero: false,
          archetype: s.archetype === 'Hero' ? 'Balanced Reg' : s.archetype,
        })),
      };

      const policies: BotPolicy[] = [cfg.opponent, cfg.opponent, cfg.opponent];
      policies[candSeat] = cfg.candidate;
      const candSet = new Set([candSeat]);

      let tourneyHands = 0;
      let candBustOrder: number | null = null;

      while (tourneyHands < 120) {
        table = startNewHand(table, tourneyDealRng);
        const res = playSingleHand(
          table,
          policies,
          candSet,
          actionRng,
          speed,
          timeBudgetMs
        );
        accumulate(res);
        table = res.finalState;
        tourneyHands++;

        const aliveCount = table.seats.filter((s) => s.stackBb > 0).length;
        if (candBustOrder === null && table.seats[candSeat].stackBb <= 0) {
          candBustOrder = Math.min(3, aliveCount + 1);
        }

        const status = getSngTournamentStatus(table);
        if (status.isFinished || aliveCount <= 1) {
          break;
        }
      }

      const candAlive = table.seats[candSeat].stackBb > 0;
      const aliveCount = table.seats.filter((s) => s.stackBb > 0).length;
      const won = candAlive && aliveCount === 1;
      if (won) totalWins++;
      const place = won ? 1 : (candBustOrder ?? 2);
      finishPlaceSum += place;
      // Winner-take-all net equity in buy-in units (in BB: +100 BB for 1st, -50 BB otherwise)
      setChipDelta += won ? 100 : -50;
    }
    setChipDeltaMeans.push(setChipDelta / 3);
  }

  const winRate = totalTournaments > 0 ? totalWins / totalTournaments : 0;
  const winRateSe =
    totalTournaments > 0 ? Math.sqrt((winRate * (1 - winRate)) / totalTournaments) : 0;
  const { bbPer100, ci95HalfWidthBbPer100 } = computePairedStats(setChipDeltaMeans);
  latencies.sort((a, b) => a - b);
  const meanLat =
    latencies.length > 0
      ? latencies.reduce((a, b) => a + b, 0) / latencies.length
      : 0;

  return {
    mode: cfg.mode,
    candidateId: cfg.candidate.id,
    candidateVersion: cfg.candidate.version,
    opponentId: cfg.opponent.id,
    opponentVersion: cfg.opponent.version,
    seed,
    dealSets: cfg.dealSets,
    totalHands,
    totalTournaments,
    bbPer100,
    ci95HalfWidthBbPer100,
    statisticallyBeatsOpponent: winRate - 1.96 * winRateSe > 1 / 3,
    cupWinRatePct: Math.round(winRate * 10000) / 100,
    cupWinRateCi95Pct: Math.round(1.96 * winRateSe * 10000) / 100,
    avgFinishPlace:
      totalTournaments > 0
        ? Math.round((finishPlaceSum / totalTournaments) * 100) / 100
        : 0,
    candidateDecisions,
    illegalActionCount,
    illegalActionRate:
      candidateDecisions > 0 ? illegalActionCount / candidateDecisions : 0,
    fallbackCount,
    fallbackRate: candidateDecisions > 0 ? fallbackCount / candidateDecisions : 0,
    chipConservationFailures,
    provenanceCounts,
    latencyMeanMs: Math.round(meanLat * 1000) / 1000,
    latencyP50Ms: Math.round(percentile(latencies, 0.5) * 1000) / 1000,
    latencyP95Ms: Math.round(percentile(latencies, 0.95) * 1000) / 1000,
    elapsedMs: Math.round(nowMs() - tStart),
  };
}
