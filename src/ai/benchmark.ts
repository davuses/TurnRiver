import { computeEquity } from '../domain/equity';
import { createXoshiro256StarStar } from '../domain/prng';
import {
  applyPlayerAction,
  buildSidePots,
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
import type { Card } from '../poker/types';
import { cardsToCardCodes, holeCardsToCodes } from './cardBridge';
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

export interface TelemetryCounts {
  handsDealt: number;
  vpipHands: number;
  pfrHands: number;
  threeBetOpps: number;
  threeBetHands: number;
  foldToThreeBetOpps: number;
  foldToThreeBetHands: number;
  flopCbetOpps: number;
  flopCbetHands: number;
  foldToFlopCbetOpps: number;
  foldToFlopCbetHands: number;
  sawFlopHands: number;
  wtsdHands: number;
  wsdOpps: number;
  wsdHands: number;
  evBbByProvenance: Partial<Record<PolicyProvenance, number>>;
}

export interface TelemetrySummary {
  vpipPct: number;
  pfrPct: number;
  threeBetPct: number;
  foldToThreeBetPct: number;
  flopCbetPct: number;
  foldToFlopCbetPct: number;
  wtsdPct: number;
  wsdPct: number;
  evBbByProvenance: Partial<Record<PolicyProvenance, number>>;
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
  /** Candidate all-in EV-adjusted net BB/100 hands (runout luck removed on all-ins before river). */
  evBbPer100: number;
  /** 95% confidence interval half-width in BB/100 for all-in EV-adjusted results. */
  evCi95HalfWidthBbPer100: number;
  statisticallyBeatsOpponentEv: boolean;
  /** Candidate HUD & provenance EV telemetry. */
  telemetry: TelemetrySummary;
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

export interface BenchmarkChunkResult {
  setStart: number;
  setEnd: number;
  pairMeans: number[];
  evPairMeans: number[];
  totalHands: number;
  totalTournaments: number;
  totalWins: number;
  finishPlaceSum: number;
  candidateDecisions: number;
  illegalActionCount: number;
  fallbackCount: number;
  chipConservationFailures: number;
  provenanceCounts: Partial<Record<PolicyProvenance, number>>;
  latenciesMs: number[];
  telemetryCounts: TelemetryCounts;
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

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function pct(num: number, den: number): number {
  if (den <= 0) return 0;
  return Math.round((num / den) * 1000) / 10;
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
  return round2(sum);
}

function createEmptyTelemetryCounts(): TelemetryCounts {
  return {
    handsDealt: 0,
    vpipHands: 0,
    pfrHands: 0,
    threeBetOpps: 0,
    threeBetHands: 0,
    foldToThreeBetOpps: 0,
    foldToThreeBetHands: 0,
    flopCbetOpps: 0,
    flopCbetHands: 0,
    foldToFlopCbetOpps: 0,
    foldToFlopCbetHands: 0,
    sawFlopHands: 0,
    wtsdHands: 0,
    wsdOpps: 0,
    wsdHands: 0,
    evBbByProvenance: {},
  };
}

function finalizeTelemetry(counts: TelemetryCounts): TelemetrySummary {
  const evBbByProvenance: Partial<Record<PolicyProvenance, number>> = {};
  for (const [k, v] of Object.entries(counts.evBbByProvenance)) {
    if (typeof v === 'number') {
      evBbByProvenance[k as PolicyProvenance] = round2(v);
    }
  }
  return {
    vpipPct: pct(counts.vpipHands, counts.handsDealt),
    pfrPct: pct(counts.pfrHands, counts.handsDealt),
    threeBetPct: pct(counts.threeBetHands, counts.threeBetOpps),
    foldToThreeBetPct: pct(counts.foldToThreeBetHands, counts.foldToThreeBetOpps),
    flopCbetPct: pct(counts.flopCbetHands, counts.flopCbetOpps),
    foldToFlopCbetPct: pct(counts.foldToFlopCbetHands, counts.foldToFlopCbetOpps),
    wtsdPct: pct(counts.wtsdHands, counts.sawFlopHands),
    wsdPct: pct(counts.wsdHands, counts.wsdOpps),
    evBbByProvenance,
  };
}

/**
 * Computes exact / high-precision deterministic all-in EV net deltas (in BB) for every seat
 * when a hand enters showdown before all 5 board cards were dealt.
 * Returns null if the hand did not terminate in a multiway/HU all-in runout before river.
 */
export function computeAllInEvDeltas(
  finalState: PokerTableState,
  allInBoard: readonly Card[],
  seed: string
): number[] | null {
  if (allInBoard.length >= 5) return null;
  if (finalState.phase !== 'SHOWDOWN' || finalState.winnerSpec?.type !== 'showdown') {
    return null;
  }

  const contenders = finalState.seats.filter((s) => !s.folded && s.cards !== null);
  if (contenders.length < 2) return null;

  let slices = buildSidePots(finalState.seats);
  const totalFromSlices = round2(slices.reduce((sum, sl) => sum + sl.amountBb, 0));
  if (slices.length === 0 && finalState.potBb > 0) {
    slices = [
      {
        potIndex: 0,
        amountBb: round2(finalState.potBb),
        eligibleSeatIndices: contenders.map((c) => c.seatIndex).sort((a, b) => a - b),
      },
    ];
  } else if (slices.length > 0 && Math.abs(totalFromSlices - finalState.potBb) >= 0.005) {
    slices[0].amountBb = round2(slices[0].amountBb + (finalState.potBb - totalFromSlices));
  }

  const boardCodes = cardsToCardCodes(allInBoard);
  const expectedReturnBb = new Array<number>(finalState.seats.length).fill(0);

  for (const slice of slices) {
    if (slice.amountBb <= 0 || slice.eligibleSeatIndices.length === 0) continue;

    if (slice.isUncalledReturn || slice.eligibleSeatIndices.length === 1) {
      expectedReturnBb[slice.eligibleSeatIndices[0]] += slice.amountBb;
      continue;
    }

    const players = slice.eligibleSeatIndices.map((seatIdx) => {
      const cards = finalState.seats[seatIdx].cards!;
      return {
        id: String(seatIdx),
        kind: 'hand' as const,
        cards: holeCardsToCodes(cards),
      };
    });

    const res = computeEquity({
      players,
      board: boardCodes,
      mode: 'auto',
      exactWorkBudget: 50_000,
      samples: 1500,
      seed: `${seed}:pot${slice.potIndex}`,
    });

    for (let i = 0; i < slice.eligibleSeatIndices.length; i++) {
      const seatIdx = slice.eligibleSeatIndices[i];
      expectedReturnBb[seatIdx] += slice.amountBb * (res.players[i]?.equity ?? 0);
    }
  }

  return finalState.seats.map((s, i) => expectedReturnBb[i] - s.totalInvestedBb);
}

interface HandRunMetrics {
  finalState: PokerTableState;
  allInEvDeltas: number[] | null;
  candidateDecisions: number;
  illegalActionCount: number;
  fallbackCount: number;
  chipConservationFailed: boolean;
  provenanceCounts: Partial<Record<PolicyProvenance, number>>;
  candidateLatenciesMs: number[];
  telemetryCounts: TelemetryCounts;
}

function playSingleHand(
  initialState: PokerTableState,
  seatPolicies: readonly BotPolicy[],
  candidateSeatIndices: ReadonlySet<number>,
  actionRng: () => number,
  speed: PolicyContext['speed'],
  timeBudgetMs: number,
  evSeed: string
): HandRunMetrics {
  const startChips = totalTableChips(initialState);
  const startStatsBySeat = initialState.seats.map((s) => ({ ...s.stats }));
  const startStackBySeat = initialState.seats.map((s) => s.stackBb + s.totalInvestedBb);

  let state = initialState;
  let candidateDecisions = 0;
  let illegalActionCount = 0;
  let fallbackCount = 0;
  const provenanceCounts: Partial<Record<PolicyProvenance, number>> = {};
  const candidateLatenciesMs: number[] = [];
  const telemetryCounts = createEmptyTelemetryCounts();
  const lastProvenanceBySeat = new Map<number, PolicyProvenance>();
  let allInEvDeltas: number[] | null = null;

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
      lastProvenanceBySeat.set(actor, decision.provenance);

      if (
        obs.phase === 'PREFLOP' &&
        obs.preflopRaiseCount === 2 &&
        obs.effectivePotOdds.effectiveToCall > 0
      ) {
        telemetryCounts.foldToThreeBetOpps++;
        if (safeAction.type === 'fold') {
          telemetryCounts.foldToThreeBetHands++;
        }
      }
    }

    const prevBoard = state.board;
    state = applyPlayerAction(state, actor, safeAction.type, safeAction.raiseToBb);

    if (
      state.phase === 'SHOWDOWN' &&
      state.winnerSpec?.type === 'showdown' &&
      prevBoard.length < 5
    ) {
      allInEvDeltas = computeAllInEvDeltas(state, prevBoard, evSeed);
    }
  }

  // Accumulate per-hand candidate HUD & provenance EV deltas (safe for multi-hand Cup tables)
  const isContestedShowdown =
    state.phase === 'SHOWDOWN' && state.winnerSpec?.type === 'showdown';
  const winnerSet = new Set(state.winnerSeatIndices);

  for (const candIdx of candidateSeatIndices) {
    const startSt = startStatsBySeat[candIdx];
    const endSeat = state.seats[candIdx];
    if (!endSeat) continue;
    const endSt = endSeat.stats;

    telemetryCounts.handsDealt += endSeat.cards !== null ? 1 : 0;
    telemetryCounts.vpipHands += Math.max(0, endSt.vpipHands - startSt.vpipHands);
    telemetryCounts.pfrHands += Math.max(0, endSt.pfrHands - startSt.pfrHands);
    telemetryCounts.threeBetOpps += Math.max(0, endSt.threeBetOpps - startSt.threeBetOpps);
    telemetryCounts.threeBetHands += Math.max(0, endSt.threeBetHands - startSt.threeBetHands);
    telemetryCounts.flopCbetOpps += Math.max(0, endSt.cbetOpps - startSt.cbetOpps);
    telemetryCounts.flopCbetHands += Math.max(0, endSt.cbetHands - startSt.cbetHands);
    telemetryCounts.foldToFlopCbetOpps += Math.max(
      0,
      endSt.foldToCbetOpps - startSt.foldToCbetOpps
    );
    telemetryCounts.foldToFlopCbetHands += Math.max(
      0,
      endSt.foldToCbetHands - startSt.foldToCbetHands
    );
    telemetryCounts.sawFlopHands += Math.max(0, endSt.sawFlopHands - startSt.sawFlopHands);
    telemetryCounts.wtsdHands += Math.max(0, endSt.wtsdHands - startSt.wtsdHands);

    if (isContestedShowdown && !endSeat.folded) {
      telemetryCounts.wsdOpps++;
      if (winnerSet.has(candIdx)) {
        telemetryCounts.wsdHands++;
      }
    }

    const lastProv = lastProvenanceBySeat.get(candIdx);
    if (lastProv) {
      const evDelta = allInEvDeltas
        ? allInEvDeltas[candIdx]
        : endSeat.stackBb - startStackBySeat[candIdx];
      telemetryCounts.evBbByProvenance[lastProv] =
        (telemetryCounts.evBbByProvenance[lastProv] ?? 0) + evDelta;
    }
  }

  const endChips = totalTableChips(state);
  const chipConservationFailed = Math.abs(startChips - endChips) > 0.25;

  return {
    finalState: state,
    allInEvDeltas,
    candidateDecisions,
    illegalActionCount,
    fallbackCount,
    chipConservationFailed,
    provenanceCounts,
    candidateLatenciesMs,
    telemetryCounts,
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
  if (n === 1) return { bbPer100: round2(mean * 100), ci95HalfWidthBbPer100: 0 };

  let sqDiff = 0;
  for (let i = 0; i < n; i++) {
    const d = pairMeansBbPerHand[i] - mean;
    sqDiff += d * d;
  }
  const variance = sqDiff / (n - 1);
  const se = Math.sqrt(variance / n);
  return {
    bbPer100: round2(mean * 100),
    ci95HalfWidthBbPer100: round2(1.96 * se * 100),
  };
}

function accumulateTelemetry(target: TelemetryCounts, src: TelemetryCounts): void {
  target.handsDealt += src.handsDealt;
  target.vpipHands += src.vpipHands;
  target.pfrHands += src.pfrHands;
  target.threeBetOpps += src.threeBetOpps;
  target.threeBetHands += src.threeBetHands;
  target.foldToThreeBetOpps += src.foldToThreeBetOpps;
  target.foldToThreeBetHands += src.foldToThreeBetHands;
  target.flopCbetOpps += src.flopCbetOpps;
  target.flopCbetHands += src.flopCbetHands;
  target.foldToFlopCbetOpps += src.foldToFlopCbetOpps;
  target.foldToFlopCbetHands += src.foldToFlopCbetHands;
  target.sawFlopHands += src.sawFlopHands;
  target.wtsdHands += src.wtsdHands;
  target.wsdOpps += src.wsdOpps;
  target.wsdHands += src.wsdHands;
  for (const [k, v] of Object.entries(src.evBbByProvenance)) {
    const key = k as PolicyProvenance;
    target.evBbByProvenance[key] = (target.evBbByProvenance[key] ?? 0) + (v ?? 0);
  }
}

/**
 * Runs a deterministic slice `[setStart, setEnd)` of a benchmark with isolated
 * per-set PRNG streams and Common Random Numbers (CRN) across duplicate legs
 * within each set so parallel worker execution is bit-identical to
 * single-threaded execution and identical policies cancel with zero variance.
 */
export function runBenchmarkChunk(
  cfg: BenchmarkConfig,
  setStart: number,
  setEnd: number
): BenchmarkChunkResult {
  const tStart = nowMs();
  const seed = cfg.seed ?? `turnriver-bench-${cfg.mode}-v1`;
  const speed = cfg.speed ?? 'normal';
  const timeBudgetMs = cfg.timeBudgetMs ?? resolveDefaultTimeBudgetMs(speed);

  const pairMeans: number[] = [];
  const evPairMeans: number[] = [];
  let totalHands = 0;
  let totalTournaments = 0;
  let totalWins = 0;
  let finishPlaceSum = 0;
  let candidateDecisions = 0;
  let illegalActionCount = 0;
  let fallbackCount = 0;
  let chipConservationFailures = 0;
  const provenanceCounts: Partial<Record<PolicyProvenance, number>> = {};
  const latenciesMs: number[] = [];
  const telemetryCounts = createEmptyTelemetryCounts();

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
      latenciesMs.push(m.candidateLatenciesMs[i]);
    }
    accumulateTelemetry(telemetryCounts, m.telemetryCounts);
  };

  if (cfg.mode === 'hu_100bb') {
    const archetypes = cfg.archetypes ?? ['Balanced Reg'];

    for (let setIdx = setStart; setIdx < setEnd; setIdx++) {
      const dealPrng = createXoshiro256StarStar(`${seed}:set:${setIdx}:deal`);
      const btn = setIdx % 2;
      const deal = buildFreshCashDeal(2, setIdx + 1, btn, archetypes, () =>
        dealPrng.nextFloat()
      );

      // Leg A: Candidate in Seat 0, Opponent in Seat 1
      const actionPrngA = createXoshiro256StarStar(`${seed}:set:${setIdx}:action`);
      const stateA = dealHandFromInitialDeal(deal);
      const resA = playSingleHand(
        stateA,
        [cfg.candidate, cfg.opponent],
        new Set([0]),
        () => actionPrngA.nextFloat(),
        speed,
        timeBudgetMs,
        `${seed}:set:${setIdx}:ev`
      );
      accumulate(resA);
      const deltaA = resA.finalState.seats[0].stackBb - 100;
      const evDeltaA = resA.allInEvDeltas ? resA.allInEvDeltas[0] : deltaA;

      // Leg B: Opponent in Seat 0, Candidate in Seat 1 (exact mirror deal!)
      const actionPrngB = createXoshiro256StarStar(`${seed}:set:${setIdx}:action`);
      const stateB = dealHandFromInitialDeal(deal);
      const resB = playSingleHand(
        stateB,
        [cfg.opponent, cfg.candidate],
        new Set([1]),
        () => actionPrngB.nextFloat(),
        speed,
        timeBudgetMs,
        `${seed}:set:${setIdx}:ev`
      );
      accumulate(resB);
      const deltaB = resB.finalState.seats[1].stackBb - 100;
      const evDeltaB = resB.allInEvDeltas ? resB.allInEvDeltas[1] : deltaB;

      pairMeans.push((deltaA + deltaB) / 2);
      evPairMeans.push((evDeltaA + evDeltaB) / 2);
    }
  } else if (cfg.mode === 'sixmax_100bb') {
    const archetypes = cfg.archetypes ?? DEFAULT_SIXMAX_ARCHETYPES;

    for (let setIdx = setStart; setIdx < setEnd; setIdx++) {
      const dealPrng = createXoshiro256StarStar(`${seed}:set:${setIdx}:deal`);
      const btn = setIdx % 6;
      const deal = buildFreshCashDeal(6, setIdx + 1, btn, archetypes, () =>
        dealPrng.nextFloat()
      );

      let setDeltaSum = 0;
      let setEvDeltaSum = 0;
      for (let candSeat = 0; candSeat < 6; candSeat++) {
        const actionPrng = createXoshiro256StarStar(`${seed}:set:${setIdx}:action`);
        const policies: BotPolicy[] = new Array(6).fill(cfg.opponent);
        policies[candSeat] = cfg.candidate;
        const state = dealHandFromInitialDeal(deal);
        const res = playSingleHand(
          state,
          policies,
          new Set([candSeat]),
          () => actionPrng.nextFloat(),
          speed,
          timeBudgetMs,
          `${seed}:set:${setIdx}:ev`
        );
        accumulate(res);
        const delta = res.finalState.seats[candSeat].stackBb - 100;
        const evDelta = res.allInEvDeltas ? res.allInEvDeltas[candSeat] : delta;
        setDeltaSum += delta;
        setEvDeltaSum += evDelta;
      }
      pairMeans.push(setDeltaSum / 6);
      evPairMeans.push(setEvDeltaSum / 6);
    }
  } else {
    // cup_3seat: 3-player winner-take-all knockout cup, rotated across all 3 seats per set
    const archetypes = cfg.archetypes ?? ['Balanced Reg', 'Balanced Reg'];

    for (let setIdx = setStart; setIdx < setEnd; setIdx++) {
      let setChipDelta = 0;
      for (let candSeat = 0; candSeat < 3; candSeat++) {
        totalTournaments++;
        const tourneyPrng = createXoshiro256StarStar(`${seed}:cup:${setIdx}`);
        const actionPrng = createXoshiro256StarStar(`${seed}:cup:${setIdx}:action`);
        const tourneyDealRng = () => tourneyPrng.nextFloat();
        const actionRng = () => actionPrng.nextFloat();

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
            timeBudgetMs,
            `${seed}:cup:${setIdx}:h:${tourneyHands}:ev`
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
      const mean = setChipDelta / 3;
      pairMeans.push(mean);
      evPairMeans.push(mean);
    }
  }

  return {
    setStart,
    setEnd,
    pairMeans,
    evPairMeans,
    totalHands,
    totalTournaments,
    totalWins,
    finishPlaceSum,
    candidateDecisions,
    illegalActionCount,
    fallbackCount,
    chipConservationFailures,
    provenanceCounts,
    latenciesMs,
    telemetryCounts,
    elapsedMs: Math.round(nowMs() - tStart),
  };
}

export function mergeBenchmarkChunks(
  chunks: readonly BenchmarkChunkResult[],
  meta: {
    mode: BenchmarkMode;
    candidateId: string;
    candidateVersion: string;
    opponentId: string;
    opponentVersion: string;
    seed: string;
    dealSets: number;
    elapsedMs: number;
  }
): BenchmarkReport {
  const ordered = [...chunks].sort((a, b) => a.setStart - b.setStart);
  const pairMeans: number[] = [];
  const evPairMeans: number[] = [];
  let totalHands = 0;
  let totalTournaments = 0;
  let totalWins = 0;
  let finishPlaceSum = 0;
  let candidateDecisions = 0;
  let illegalActionCount = 0;
  let fallbackCount = 0;
  let chipConservationFailures = 0;
  const provenanceCounts: Partial<Record<PolicyProvenance, number>> = {};
  const latencies: number[] = [];
  const telemetryCounts = createEmptyTelemetryCounts();

  for (const ch of ordered) {
    for (let i = 0; i < ch.pairMeans.length; i++) pairMeans.push(ch.pairMeans[i]);
    for (let i = 0; i < ch.evPairMeans.length; i++) evPairMeans.push(ch.evPairMeans[i]);
    totalHands += ch.totalHands;
    totalTournaments += ch.totalTournaments;
    totalWins += ch.totalWins;
    finishPlaceSum += ch.finishPlaceSum;
    candidateDecisions += ch.candidateDecisions;
    illegalActionCount += ch.illegalActionCount;
    fallbackCount += ch.fallbackCount;
    chipConservationFailures += ch.chipConservationFailures;
    for (const [k, v] of Object.entries(ch.provenanceCounts)) {
      const key = k as PolicyProvenance;
      provenanceCounts[key] = (provenanceCounts[key] ?? 0) + (v ?? 0);
    }
    for (let i = 0; i < ch.latenciesMs.length; i++) latencies.push(ch.latenciesMs[i]);
    accumulateTelemetry(telemetryCounts, ch.telemetryCounts);
  }

  const { bbPer100, ci95HalfWidthBbPer100 } = computePairedStats(pairMeans);
  const evStats = computePairedStats(evPairMeans);
  const evBbPer100 = meta.mode === 'cup_3seat' ? bbPer100 : evStats.bbPer100;
  const evCi95HalfWidthBbPer100 =
    meta.mode === 'cup_3seat' ? ci95HalfWidthBbPer100 : evStats.ci95HalfWidthBbPer100;

  latencies.sort((a, b) => a - b);
  const meanLat =
    latencies.length > 0
      ? latencies.reduce((a, b) => a + b, 0) / latencies.length
      : 0;

  const base: BenchmarkReport = {
    mode: meta.mode,
    candidateId: meta.candidateId,
    candidateVersion: meta.candidateVersion,
    opponentId: meta.opponentId,
    opponentVersion: meta.opponentVersion,
    seed: meta.seed,
    dealSets: meta.dealSets,
    totalHands,
    bbPer100,
    ci95HalfWidthBbPer100,
    statisticallyBeatsOpponent: bbPer100 - ci95HalfWidthBbPer100 > 0,
    evBbPer100,
    evCi95HalfWidthBbPer100,
    statisticallyBeatsOpponentEv: evBbPer100 - evCi95HalfWidthBbPer100 > 0,
    telemetry: finalizeTelemetry(telemetryCounts),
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
    elapsedMs: Math.round(meta.elapsedMs),
  };

  if (meta.mode === 'cup_3seat') {
    const winRate = totalTournaments > 0 ? totalWins / totalTournaments : 0;
    const winRateSe =
      totalTournaments > 0 ? Math.sqrt((winRate * (1 - winRate)) / totalTournaments) : 0;
    base.totalTournaments = totalTournaments;
    base.statisticallyBeatsOpponent = winRate - 1.96 * winRateSe > 1 / 3;
    base.statisticallyBeatsOpponentEv = base.statisticallyBeatsOpponent;
    base.cupWinRatePct = round2(winRate * 100);
    base.cupWinRateCi95Pct = round2(1.96 * winRateSe * 100);
    base.avgFinishPlace =
      totalTournaments > 0 ? round2(finishPlaceSum / totalTournaments) : 0;
  }

  return base;
}

/**
 * Runs a deterministic, duplicate-deal, seat-rotated headless poker benchmark.
 */
export function runHeadlessBenchmark(cfg: BenchmarkConfig): BenchmarkReport {
  const tStart = nowMs();
  const seed = cfg.seed ?? `turnriver-bench-${cfg.mode}-v1`;
  const chunk = runBenchmarkChunk(cfg, 0, cfg.dealSets);
  return mergeBenchmarkChunks([chunk], {
    mode: cfg.mode,
    candidateId: cfg.candidate.id,
    candidateVersion: cfg.candidate.version,
    opponentId: cfg.opponent.id,
    opponentVersion: cfg.opponent.version,
    seed,
    dealSets: cfg.dealSets,
    elapsedMs: nowMs() - tStart,
  });
}
