import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseCardCodes } from '../domain/cards';
import { evaluateSevenScoreFast } from '../domain/equity';
import { createXoshiro256StarStar } from '../domain/prng';
import { parseCards } from '../poker/evaluator';
import {
  applyPlayerAction,
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  startNewHand,
  type PokerTableState,
} from '../poker/tableEngine';
import { createBaselinePolicy } from './baselinePolicy';
import { computeAllInEvDeltas, runHeadlessBenchmark } from './benchmark';
import {
  cloneExpertParams,
  DEFAULT_EXPERT_PARAMS,
  EXPERT_PARAM_BOUNDS,
  validateAndClampExpertParams,
} from './expertParams';
import { createExpertPolicy, EXPERT_POLICY_VERSION } from './expertPolicy';
import { createPokerObservation } from './observation';
import {
  ALL_COMBOS,
  estimateFoldAndContinuingRange,
  evaluateComboBoardStrength,
  trackSeatPublicRange,
  type TrackedRange,
} from './rangeTracker';
import { solveRiverSubgameDCFR } from './riverDcfrSolver';
import { ensureSolverAssetsLoaded } from './solverAssets';
import fs from 'node:fs';
import path from 'node:path';
import { applyLegacyVersionDefaults, loadFrozenV1Params } from '../../scripts/lib/frozenBaseline';
import { runParallelBenchmark } from '../../scripts/lib/parallelBench';
import { createProbePolicy, PROBE_BOT_IDS } from '../../scripts/lib/probeBots';

describe('Expert Params & Determinism', () => {
  it('reproduces identical decisions between createExpertPolicy() and explicit DEFAULT_EXPERT_PARAMS', async () => {
    await ensureSolverAssetsLoaded();
    const defPolicy = createExpertPolicy();
    const explicitPolicy = createExpertPolicy({
      params: DEFAULT_EXPERT_PARAMS,
      version: EXPERT_POLICY_VERSION,
    });

    assert.equal(defPolicy.version, 'expert-v1.0.6');
    assert.equal(explicitPolicy.version, 'expert-v1.0.6');

    for (const tableSize of [2, 6] as const) {
      const dealPrng = createXoshiro256StarStar(`exp-param-parity-${tableSize}`);
      const dealRng = () => dealPrng.nextFloat();
      let table = createTableFromConfig({
        ...DEFAULT_ARENA_CONFIG,
        tableSize,
        botArchetypes:
          tableSize === 2
            ? ['Balanced Reg']
            : ['Balanced Reg', 'Tight-Aggressive', 'Loose-Aggressive', 'Calling Station', 'Tight Nit'],
      });

      let checked = 0;
      for (let h = 0; h < 12 && checked < 30; h++) {
        table = startNewHand(table, dealRng);
        let steps = 0;
        while (
          table.phase !== 'SHOWDOWN' &&
          table.phase !== 'IDLE' &&
          table.actingSeatIndex !== null &&
          steps < 25 &&
          checked < 30
        ) {
          steps++;
          const actor = table.actingSeatIndex;
          const obs = createPokerObservation(table, actor);
          const seed = `exp-det-${tableSize}-${h}-${steps}`;
          const r1 = createXoshiro256StarStar(seed);
          const r2 = createXoshiro256StarStar(seed);
          // Freeze wall-clock so DCFR executes the exact same iteration count on both calls (no CI jitter)
          const origNow = performance.now;
          performance.now = () => 0;
          let d1: ReturnType<typeof defPolicy.decide>;
          let d2: ReturnType<typeof explicitPolicy.decide>;
          try {
            d1 = defPolicy.decide(obs, { rng: () => r1.nextFloat(), speed: 'instant' });
            d2 = explicitPolicy.decide(obs, { rng: () => r2.nextFloat(), speed: 'instant' });
          } finally {
            performance.now = origNow;
          }

          assert.deepEqual(d1.action, d2.action);
          assert.equal(d1.provenance, d2.provenance);
          assert.deepEqual(d1.actionProbs, d2.actionProbs);
          checked++;
          table = applyPlayerAction(table, actor, d1.action.type, d1.action.raiseToBb);
        }
      }
      assert.ok(checked >= 20);
    }
  });

  it('enforces bounds, sanitizes NaN/Infinity, and guarantees monotonic sizing arrays', () => {
    const out = validateAndClampExpertParams({
      preflop: {
        huOpenMult: 999,
        sixMaxOpenMult: Number.NaN,
        huBtnVs3BetDefendShift: -5,
        largeOpenCutSlope: Number.POSITIVE_INFINITY,
      },
      flop: {
        eqrIp: 2.0,
        eqrOop: 0.1,
        drySizingFracs: [0.9, 0.4, 0.4],
        wetSizingFracs: [1.5, 1.5, 1.5],
      },
      turn: {
        betFractions: [1.45, 0.3],
        dcfrPriorWeight: Number.NaN,
      },
      river: {
        betFractions: [0.1, 0.1, 0.1],
        purifyThreshold: 5,
      },
    });

    assert.equal(out.preflop.huOpenMult, EXPERT_PARAM_BOUNDS['preflop.huOpenMult'].max);
    assert.equal(out.preflop.sixMaxOpenMult, DEFAULT_EXPERT_PARAMS.preflop.sixMaxOpenMult);
    assert.equal(out.preflop.huBtnVs3BetDefendShift, EXPERT_PARAM_BOUNDS['preflop.huBtnVs3BetDefendShift'].min);
    assert.equal(out.preflop.largeOpenCutSlope, DEFAULT_EXPERT_PARAMS.preflop.largeOpenCutSlope);

    assert.equal(out.flop.eqrIp, EXPERT_PARAM_BOUNDS['flop.eqrIp'].max);
    assert.equal(out.flop.eqrOop, EXPERT_PARAM_BOUNDS['flop.eqrOop'].min);
    assert.equal(out.turn.dcfrPriorWeight, DEFAULT_EXPERT_PARAMS.turn.dcfrPriorWeight);
    assert.equal(out.river.purifyThreshold, EXPERT_PARAM_BOUNDS['river.purifyThreshold'].max);

    const checkMono = (arr: readonly number[], key: string) => {
      const b = EXPERT_PARAM_BOUNDS[key];
      const gap = b.minGap ?? 0.12;
      for (let i = 0; i < arr.length; i++) {
        assert.ok(arr[i] >= b.min - 1e-6 && arr[i] <= b.max + 1e-6, `${key}[${i}]=${arr[i]} out of bounds`);
        if (i > 0) {
          assert.ok(
            arr[i] - arr[i - 1] >= gap - 1e-6,
            `${key}: ${arr[i]} - ${arr[i - 1]} < ${gap}`
          );
        }
      }
    };

    checkMono(out.flop.drySizingFracs, 'flop.drySizingFracs');
    checkMono(out.flop.wetSizingFracs, 'flop.wetSizingFracs');
    checkMono(out.turn.betFractions, 'turn.betFractions');
    checkMono(out.river.betFractions, 'river.betFractions');
  });

  it('defaults stratifiedRangeEv to false and preserves true when explicitly set', () => {
    assert.equal(validateAndClampExpertParams().stratifiedRangeEv, false);
    assert.equal(validateAndClampExpertParams({}).stratifiedRangeEv, false);
    assert.equal(validateAndClampExpertParams({ stratifiedRangeEv: true }).stratifiedRangeEv, true);
    assert.equal(validateAndClampExpertParams({ stratifiedRangeEv: false }).stratifiedRangeEv, false);
  });

  it('preserves lower-weight continuing combos and total mass when stratified=true', () => {
    const board = parseCardCodes(['Ks', '9d', '4c']);
    const bSet = new Set(board);
    const weights = new Float32Array(ALL_COMBOS.length);
    let totalWeight = 0;
    let activeCombos = 0;

    // Assign high weight to weak air and lower (but non-zero) weight to strong made hands
    // so top-K truncation drops strong made hands while stratified selection keeps them.
    for (let i = 0; i < ALL_COMBOS.length; i++) {
      const c = ALL_COMBOS[i];
      if (bSet.has(c.c0) || bSet.has(c.c1)) continue;
      const w = c.highRank <= 6 ? 1.0 : 0.2;
      weights[i] = w;
      totalWeight += w;
      activeCombos++;
    }
    const tracked: TrackedRange = { seatIndex: 1, weights, totalWeight, activeCombos };

    const topK = estimateFoldAndContinuingRange(tracked, board, 6, 10, 40, false);
    const strat = estimateFoldAndContinuingRange(tracked, board, 6, 10, 40, true);

    assert.equal(strat.foldProb, topK.foldProb);
    assert.equal(strat.continuingCombos.length, 40);

    const expectedContMass = (1 - topK.foldProb) * totalWeight;
    const stratMass = strat.continuingCombos.reduce((s, c) => s + c.weight, 0);
    assert.ok(
      Math.abs(stratMass - expectedContMass) < 1e-4,
      `Expected stratified continuing mass ~${expectedContMass}, got ${stratMass}`
    );

    const stratLowerWeightCount = strat.continuingCombos.filter((c) => {
      const combo = ALL_COMBOS.find((x) => x.c0 === c.cards[0] && x.c1 === c.cards[1]);
      return combo && combo.highRank > 6;
    }).length;
    assert.ok(
      stratLowerWeightCount >= 10,
      `Expected stratified selection to preserve lower-weight combos, got ${stratLowerWeightCount}`
    );

    // Top-K weight sort should drop nearly all lower-weight (0.2) combos
    const topKLowerWeightCount = topK.continuingCombos.filter((c) => {
      const combo = ALL_COMBOS.find((x) => x.c0 === c.cards[0] && x.c1 === c.cards[1]);
      return combo && combo.highRank > 6;
    }).length;
    assert.ok(
      stratLowerWeightCount > topKLowerWeightCount,
      `Expected stratified (${stratLowerWeightCount}) > topK (${topKLowerWeightCount})`
    );
  });

  it('runs stratifiedRangeEv policy cleanly with zero illegal actions and CRN zero self-play delta', async () => {
    await ensureSolverAssetsLoaded();
    const policyA = createExpertPolicy({
      id: 'expert_strat_a',
      params: { stratifiedRangeEv: true },
    });
    const policyB = createExpertPolicy({
      id: 'expert_strat_b',
      params: { stratifiedRangeEv: true },
    });

    const origNow = performance.now;
    performance.now = () => 0;
    let self: ReturnType<typeof runHeadlessBenchmark>;
    try {
      self = runHeadlessBenchmark({
        mode: 'hu_100bb',
        candidate: policyA,
        opponent: policyB,
        dealSets: 12,
        seed: 'crn-zero-strat-2026',
        speed: 'instant',
      });
    } finally {
      performance.now = origNow;
    }
    assert.equal(self.illegalActionCount, 0);
    assert.equal(self.chipConservationFailures, 0);
    assert.ok(Math.abs(self.bbPer100) < 1e-6, `Expected bbPer100 == 0, got ${self.bbPer100}`);
    assert.ok(self.ci95HalfWidthBbPer100 < 1e-6, `Expected CI95 == 0, got ${self.ci95HalfWidthBbPer100}`);
    assert.ok(Math.abs(self.evBbPer100) < 1e-6, `Expected evBbPer100 == 0, got ${self.evBbPer100}`);
    assert.ok(self.evCi95HalfWidthBbPer100 < 1e-6, `Expected EV CI95 == 0, got ${self.evCi95HalfWidthBbPer100}`);
  });

  it('preserves optional per-street stratification overrides and defaults promoted postflopBluffScale to 0.55', () => {
    const def = validateAndClampExpertParams({});
    assert.equal('stratifiedFlopEv' in def, false);
    assert.equal('stratifiedTurnEv' in def, false);
    assert.equal(def.postflopBluffScale, 0.55);

    const custom = validateAndClampExpertParams({
      stratifiedFlopEv: true,
      stratifiedTurnEv: false,
      postflopBluffScale: 0.72,
    });
    assert.equal(custom.stratifiedFlopEv, true);
    assert.equal(custom.stratifiedTurnEv, false);
    assert.equal(custom.postflopBluffScale, 0.72);

    assert.equal(validateAndClampExpertParams({ postflopBluffScale: 0.05 }).postflopBluffScale, 0.25);
    assert.equal(validateAndClampExpertParams({ postflopBluffScale: 3.5 }).postflopBluffScale, 1.5);
    assert.equal(
      validateAndClampExpertParams({ postflopBluffScale: Number.NaN }).postflopBluffScale,
      0.55
    );
  });

  it('scales non-river bluff air weight when postflopBluffScale is passed to trackSeatPublicRange', () => {
    const prng = createXoshiro256StarStar('bluff-scale-test-2026');
    const rng = () => prng.nextFloat();
    let table = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 2,
      botArchetypes: ['Balanced Reg'],
    });

    let foundObs: ReturnType<typeof createPokerObservation> | null = null;
    for (let h = 0; h < 20 && !foundObs; h++) {
      table = startNewHand(table, rng);
      let steps = 0;
      while (
        table.phase !== 'SHOWDOWN' &&
        table.phase !== 'IDLE' &&
        table.actingSeatIndex !== null &&
        steps < 25
      ) {
        steps++;
        const actor = table.actingSeatIndex;
        const obs = createPokerObservation(table, actor);
        if (
          obs.street === 'flop' &&
          obs.actionLog.some((e) => e.street === 'flop' && (e.actionSpec?.kind === 'bet' || e.actionSpec?.kind === 'raise'))
        ) {
          foundObs = obs;
          break;
        }
        const legal = obs.legalActions;
        if (obs.street === 'preflop') {
          if (legal.canCheck) table = applyPlayerAction(table, actor, 'check');
          else table = applyPlayerAction(table, actor, 'call');
        } else if (legal.canBetOrRaise && obs.effectivePotOdds.effectiveToCall === 0) {
          table = applyPlayerAction(table, actor, 'raise', Math.min(legal.maxTotalBetBb, Math.max(legal.minTotalBetBb, obs.potBb * 0.5)));
        } else if (legal.canCheck) {
          table = applyPlayerAction(table, actor, 'check');
        } else {
          table = applyPlayerAction(table, actor, 'call');
        }
      }
    }

    assert.ok(foundObs !== null, 'Expected to find a flop facing-bet observation');
    const oppSeatIdx = foundObs!.seats.find((s) => s.seatIndex !== foundObs!.actingSeatIndex && !s.folded)!.seatIndex;
    const baseRange = trackSeatPublicRange(foundObs!, oppSeatIdx, true);
    const unitRange = trackSeatPublicRange(foundObs!, oppSeatIdx, true, undefined, { postflopBluffScale: 1 });
    const halfRange = trackSeatPublicRange(foundObs!, oppSeatIdx, true, undefined, { postflopBluffScale: 0.5 });

    assert.deepEqual(unitRange.weights, baseRange.weights);

    let airBase = 0;
    let airHalf = 0;
    for (let i = 0; i < ALL_COMBOS.length; i++) {
      if (baseRange.weights[i] <= 0) continue;
      const ev = evaluateComboBoardStrength(ALL_COMBOS[i].c0, ALL_COMBOS[i].c1, foundObs!.boardCodes);
      if (ev.strength < 0.26 && !ev.hasDraw) {
        airBase += baseRange.weights[i];
        airHalf += halfRange.weights[i];
      }
    }
    assert.ok(airHalf < airBase, `Expected half bluff-scale air weight (${airHalf}) < base (${airBase})`);
  });

  it('runs flop-only stratifiedRangeEv policy with zero illegal actions and CRN zero self-play delta', async () => {
    await ensureSolverAssetsLoaded();
    const policyA = createExpertPolicy({
      id: 'expert_flop_strat_a',
      params: { stratifiedFlopEv: true, stratifiedTurnEv: false },
    });
    const policyB = createExpertPolicy({
      id: 'expert_flop_strat_b',
      params: { stratifiedFlopEv: true, stratifiedTurnEv: false },
    });

    const self = runHeadlessBenchmark({
      mode: 'hu_100bb',
      candidate: policyA,
      opponent: policyB,
      dealSets: 12,
      seed: 'crn-zero-flop-strat-2026',
      speed: 'instant',
    });
    assert.equal(self.illegalActionCount, 0);
    assert.equal(self.chipConservationFailures, 0);
    assert.ok(Math.abs(self.bbPer100) < 1e-6, `Expected bbPer100 == 0, got ${self.bbPer100}`);
    assert.ok(self.ci95HalfWidthBbPer100 < 1e-6, `Expected CI95 == 0, got ${self.ci95HalfWidthBbPer100}`);
    assert.ok(Math.abs(self.evBbPer100) < 1e-6, `Expected evBbPer100 == 0, got ${self.evBbPer100}`);
    assert.ok(self.evCi95HalfWidthBbPer100 < 1e-6, `Expected EV CI95 == 0, got ${self.evCi95HalfWidthBbPer100}`);
  });

  it('preserves and clamps optional flopWeakCallEqr knobs', () => {
    const def = validateAndClampExpertParams({});
    assert.equal('flopWeakCallEqrPenalty' in def, false);
    assert.equal('flopWeakCallEqrPivot' in def, false);

    const custom = validateAndClampExpertParams({
      flopWeakCallEqrPenalty: 0.38,
      flopWeakCallEqrPivot: 0.52,
    });
    assert.equal(custom.flopWeakCallEqrPenalty, 0.38);
    assert.equal(custom.flopWeakCallEqrPivot, 0.52);

    const cloned = cloneExpertParams(custom);
    assert.equal(cloned.flopWeakCallEqrPenalty, 0.38);
    assert.equal(cloned.flopWeakCallEqrPivot, 0.52);

    assert.equal(validateAndClampExpertParams({ flopWeakCallEqrPenalty: -0.5 }).flopWeakCallEqrPenalty, 0);
    assert.equal(validateAndClampExpertParams({ flopWeakCallEqrPenalty: 2.0 }).flopWeakCallEqrPenalty, 0.65);
    assert.equal(validateAndClampExpertParams({ flopWeakCallEqrPivot: 0.1 }).flopWeakCallEqrPivot, 0.35);
    assert.equal(validateAndClampExpertParams({ flopWeakCallEqrPivot: 0.9 }).flopWeakCallEqrPivot, 0.65);
    assert.equal(
      'flopWeakCallEqrPenalty' in validateAndClampExpertParams({ flopWeakCallEqrPenalty: Number.NaN }),
      false
    );
    assert.equal(
      'flopWeakCallEqrPivot' in validateAndClampExpertParams({ flopWeakCallEqrPivot: Number.POSITIVE_INFINITY }),
      false
    );
  });

  it('runs flopWeakCallEqr policy with zero illegal actions and CRN zero self-play delta', async () => {
    await ensureSolverAssetsLoaded();
    const cfg = {
      stratifiedFlopEv: true,
      stratifiedTurnEv: false,
      flopWeakCallEqrPenalty: 0.38,
      flopWeakCallEqrPivot: 0.52,
    };
    const policyA = createExpertPolicy({ id: 'expert_weak_eqr_a', params: cfg });
    const policyB = createExpertPolicy({ id: 'expert_weak_eqr_b', params: cfg });

    const self = runHeadlessBenchmark({
      mode: 'hu_100bb',
      candidate: policyA,
      opponent: policyB,
      dealSets: 12,
      seed: 'crn-zero-weak-eqr-2026',
      speed: 'instant',
    });
    assert.equal(self.illegalActionCount, 0);
    assert.equal(self.chipConservationFailures, 0);
    assert.ok(Math.abs(self.bbPer100) < 1e-6, `Expected bbPer100 == 0, got ${self.bbPer100}`);
    assert.ok(self.ci95HalfWidthBbPer100 < 1e-6, `Expected CI95 == 0, got ${self.ci95HalfWidthBbPer100}`);
    assert.ok(Math.abs(self.evBbPer100) < 1e-6, `Expected evBbPer100 == 0, got ${self.evBbPer100}`);
    assert.ok(self.evCi95HalfWidthBbPer100 < 1e-6, `Expected EV CI95 == 0, got ${self.evCi95HalfWidthBbPer100}`);
  });

  it('preserves and clamps optional turn/range-tracker knobs while defaulting promoted v1.0.3 knobs', () => {
    const def = validateAndClampExpertParams({});
    assert.equal(def.massCalibratedBluffs, true);
    assert.equal(validateAndClampExpertParams({ massCalibratedBluffs: false }).massCalibratedBluffs, false);
    assert.equal(def.realisticSmallBetFoldCap, true);
    assert.equal(validateAndClampExpertParams({ realisticSmallBetFoldCap: false }).realisticSmallBetFoldCap, false);
    assert.equal(def.turnCounterRaiseRisk, 0.6);
    assert.equal('turnWeakCallEqrPenalty' in def, false);
    assert.equal('turnWeakCallEqrPivot' in def, false);

    const custom = validateAndClampExpertParams({
      massCalibratedBluffs: true,
      realisticSmallBetFoldCap: true,
      turnCounterRaiseRisk: 1.0,
      turnWeakCallEqrPenalty: 0.28,
      turnWeakCallEqrPivot: 0.50,
    });
    assert.equal(custom.massCalibratedBluffs, true);
    assert.equal(custom.realisticSmallBetFoldCap, true);
    assert.equal(custom.turnCounterRaiseRisk, 1.0);
    assert.equal(custom.turnWeakCallEqrPenalty, 0.28);
    assert.equal(custom.turnWeakCallEqrPivot, 0.50);

    const cloned = cloneExpertParams(custom);
    assert.equal(cloned.massCalibratedBluffs, true);
    assert.equal(cloned.realisticSmallBetFoldCap, true);
    assert.equal(cloned.turnCounterRaiseRisk, 1.0);
    assert.equal(cloned.turnWeakCallEqrPenalty, 0.28);
    assert.equal(cloned.turnWeakCallEqrPivot, 0.50);

    assert.equal(validateAndClampExpertParams({ turnCounterRaiseRisk: -1 }).turnCounterRaiseRisk, 0);
    assert.equal(validateAndClampExpertParams({ turnCounterRaiseRisk: 5 }).turnCounterRaiseRisk, 2.0);
    assert.equal(validateAndClampExpertParams({ turnWeakCallEqrPenalty: -0.2 }).turnWeakCallEqrPenalty, 0);
    assert.equal(validateAndClampExpertParams({ turnWeakCallEqrPenalty: 1.5 }).turnWeakCallEqrPenalty, 0.65);
    assert.equal(validateAndClampExpertParams({ turnWeakCallEqrPivot: 0.1 }).turnWeakCallEqrPivot, 0.35);
    assert.equal(validateAndClampExpertParams({ turnWeakCallEqrPivot: 0.9 }).turnWeakCallEqrPivot, 0.65);
    assert.equal(
      validateAndClampExpertParams({ turnCounterRaiseRisk: Number.NaN }).turnCounterRaiseRisk,
      DEFAULT_EXPERT_PARAMS.turnCounterRaiseRisk
    );
    assert.equal(
      'turnWeakCallEqrPenalty' in validateAndClampExpertParams({ turnWeakCallEqrPenalty: Number.POSITIVE_INFINITY }),
      false
    );
    assert.equal(
      'turnWeakCallEqrPivot' in validateAndClampExpertParams({ turnWeakCallEqrPivot: Number.NaN }),
      false
    );
  });

  it('preserves higher multi-barrel air mass with massCalibratedBluffs while keeping false bit-identical', () => {
    const prng = createXoshiro256StarStar('mass-bluffs-test-2026');
    const rng = () => prng.nextFloat();
    let table = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 2,
      botArchetypes: ['Balanced Reg'],
    });

    let foundObs: ReturnType<typeof createPokerObservation> | null = null;
    for (let h = 0; h < 25 && !foundObs; h++) {
      table = startNewHand(table, rng);
      let steps = 0;
      while (
        table.phase !== 'SHOWDOWN' &&
        table.phase !== 'IDLE' &&
        table.actingSeatIndex !== null &&
        steps < 30
      ) {
        steps++;
        const actor = table.actingSeatIndex;
        const obs = createPokerObservation(table, actor);
        const hasFlopBet = obs.actionLog.some(
          (e) => e.street === 'flop' && (e.actionSpec?.kind === 'bet' || e.actionSpec?.kind === 'raise')
        );
        const hasTurnBet = obs.actionLog.some(
          (e) => e.street === 'turn' && (e.actionSpec?.kind === 'bet' || e.actionSpec?.kind === 'raise')
        );
        if (obs.street === 'turn' && hasFlopBet && hasTurnBet) {
          foundObs = obs;
          break;
        }
        const legal = obs.legalActions;
        if (obs.street === 'preflop') {
          if (legal.canCheck) table = applyPlayerAction(table, actor, 'check');
          else table = applyPlayerAction(table, actor, 'call');
        } else if (legal.canBetOrRaise && obs.effectivePotOdds.effectiveToCall === 0) {
          table = applyPlayerAction(
            table,
            actor,
            'raise',
            Math.min(legal.maxTotalBetBb, Math.max(legal.minTotalBetBb, obs.potBb * 0.6))
          );
        } else if (legal.canCheck) {
          table = applyPlayerAction(table, actor, 'check');
        } else {
          table = applyPlayerAction(table, actor, 'call');
        }
      }
    }

    assert.ok(foundObs !== null, 'Expected to find a multi-barrel turn observation');
    const oppSeatIdx = foundObs!.seats.find(
      (s) => s.seatIndex !== foundObs!.actingSeatIndex && !s.folded
    )!.seatIndex;
    const baseRange = trackSeatPublicRange(foundObs!, oppSeatIdx, true);
    const falseRange = trackSeatPublicRange(foundObs!, oppSeatIdx, true, undefined, {
      massCalibratedBluffs: false,
    });
    const massRange = trackSeatPublicRange(foundObs!, oppSeatIdx, true, undefined, {
      massCalibratedBluffs: true,
    });

    assert.deepEqual(falseRange.weights, baseRange.weights);

    const airShare = (range: TrackedRange) => {
      let air = 0;
      let total = 0;
      for (let i = 0; i < ALL_COMBOS.length; i++) {
        const w = range.weights[i];
        if (w <= 0) continue;
        total += w;
        const ev = evaluateComboBoardStrength(ALL_COMBOS[i].c0, ALL_COMBOS[i].c1, foundObs!.boardCodes);
        if (ev.strength < 0.26 && !ev.hasDraw) air += w;
      }
      return air / Math.max(1e-9, total);
    };
    const baseAir = airShare(baseRange);
    const massAir = airShare(massRange);
    assert.ok(massAir > baseAir, `Expected massCalibratedBluffs air share (${massAir}) > legacy (${baseAir})`);
  });

  it('lowers phantom foldProb on tiny raises when realisticSmallBetFoldCap=true', () => {
    const board = parseCardCodes(['Ks', '9d', '4c', '2s']);
    const bSet = new Set(board);
    const weights = new Float32Array(ALL_COMBOS.length);
    let totalWeight = 0;
    let activeCombos = 0;
    for (let i = 0; i < ALL_COMBOS.length; i++) {
      const c = ALL_COMBOS[i];
      if (bSet.has(c.c0) || bSet.has(c.c1)) continue;
      weights[i] = 1;
      totalWeight += 1;
      activeCombos++;
    }
    const tracked: TrackedRange = { seatIndex: 1, weights, totalWeight, activeCombos };

    const legacy = estimateFoldAndContinuingRange(tracked, board, 0.5, 10, 95, false, false);
    const realistic = estimateFoldAndContinuingRange(tracked, board, 0.5, 10, 95, false, true);

    assert.ok(legacy.foldProb >= 0.15, `Expected legacy foldProb >= 0.15, got ${legacy.foldProb}`);
    assert.ok(
      realistic.foldProb < legacy.foldProb,
      `Expected realistic foldProb (${realistic.foldProb}) < legacy (${legacy.foldProb})`
    );
    assert.ok(
      realistic.foldProb < 0.09,
      `Expected realistic foldProb < 0.09 on 5% pot bet, got ${realistic.foldProb}`
    );
  });

  it('runs all 5 new opt-in knobs together with zero illegal actions and CRN zero self-play delta', async () => {
    await ensureSolverAssetsLoaded();
    const cfg = {
      stratifiedFlopEv: true,
      stratifiedTurnEv: true,
      massCalibratedBluffs: true,
      realisticSmallBetFoldCap: true,
      turnCounterRaiseRisk: 1.0,
      turnWeakCallEqrPenalty: 0.28,
      turnWeakCallEqrPivot: 0.50,
    };
    const policyA = createExpertPolicy({ id: 'expert_all5_a', params: cfg });
    const policyB = createExpertPolicy({ id: 'expert_all5_b', params: cfg });

    const self = runHeadlessBenchmark({
      mode: 'hu_100bb',
      candidate: policyA,
      opponent: policyB,
      dealSets: 12,
      seed: 'crn-zero-all5-2026',
      speed: 'instant',
    });
    assert.equal(self.illegalActionCount, 0);
    assert.equal(self.chipConservationFailures, 0);
    assert.ok(Math.abs(self.bbPer100) < 1e-6, `Expected bbPer100 == 0, got ${self.bbPer100}`);
    assert.ok(self.ci95HalfWidthBbPer100 < 1e-6, `Expected CI95 == 0, got ${self.ci95HalfWidthBbPer100}`);
    assert.ok(Math.abs(self.evBbPer100) < 1e-6, `Expected evBbPer100 == 0, got ${self.evBbPer100}`);
    assert.ok(self.evCi95HalfWidthBbPer100 < 1e-6, `Expected EV CI95 == 0, got ${self.evCi95HalfWidthBbPer100}`);
  });

  it('defaults promoted riverBluffScale/riverSolveFromPreBetRoot, omits minStreet, and clamps/clones when supplied', () => {
    assert.equal(DEFAULT_EXPERT_PARAMS.riverBluffScale, 0.45);
    assert.equal('massCalibratedBluffsMinStreet' in DEFAULT_EXPERT_PARAMS, false);
    assert.equal(DEFAULT_EXPERT_PARAMS.riverSolveFromPreBetRoot, true);

    const validatedDefault = validateAndClampExpertParams({});
    assert.equal(validatedDefault.riverBluffScale, 0.45);
    assert.equal('massCalibratedBluffsMinStreet' in validatedDefault, false);
    assert.equal(validatedDefault.riverSolveFromPreBetRoot, true);

    const custom = validateAndClampExpertParams({
      riverBluffScale: 0.05,
      massCalibratedBluffsMinStreet: 'turn',
      riverSolveFromPreBetRoot: true,
    });
    assert.equal(custom.riverBluffScale, 0.15);
    assert.equal(custom.massCalibratedBluffsMinStreet, 'turn');
    assert.equal(custom.riverSolveFromPreBetRoot, true);

    const high = validateAndClampExpertParams({
      riverBluffScale: 3.0,
      massCalibratedBluffsMinStreet: 'river',
      riverSolveFromPreBetRoot: false,
    });
    assert.equal(high.riverBluffScale, 1.5);
    assert.equal(high.massCalibratedBluffsMinStreet, 'river');
    assert.equal(high.riverSolveFromPreBetRoot, false);

    const cloned = cloneExpertParams(custom);
    assert.equal(cloned.riverBluffScale, 0.15);
    assert.equal(cloned.massCalibratedBluffsMinStreet, 'turn');
    assert.equal(cloned.riverSolveFromPreBetRoot, true);

    assert.equal(
      validateAndClampExpertParams({ riverBluffScale: Number.NaN }).riverBluffScale,
      0.45
    );
    assert.equal(
      'massCalibratedBluffsMinStreet' in
        validateAndClampExpertParams({
          massCalibratedBluffsMinStreet: 'preflop' as 'flop',
        }),
      false
    );
  });

  it('keeps flop weights legacy-identical with massCalibratedBluffsMinStreet=turn and scales river air with riverBluffScale', () => {
    const prng = createXoshiro256StarStar('minstreet-river-scale-2026');
    const rng = () => prng.nextFloat();
    let table = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 2,
      botArchetypes: ['Balanced Reg'],
    });

    let flopObs: ReturnType<typeof createPokerObservation> | null = null;
    let turnObs: ReturnType<typeof createPokerObservation> | null = null;
    let riverObs: ReturnType<typeof createPokerObservation> | null = null;
    for (let h = 0; h < 30 && (!flopObs || !turnObs || !riverObs); h++) {
      table = startNewHand(table, rng);
      let steps = 0;
      while (
        table.phase !== 'SHOWDOWN' &&
        table.phase !== 'IDLE' &&
        table.actingSeatIndex !== null &&
        steps < 40
      ) {
        steps++;
        const actor = table.actingSeatIndex;
        const obs = createPokerObservation(table, actor);
        const hasStreetBet = (st: 'flop' | 'turn' | 'river') =>
          obs.actionLog.some(
            (e) =>
              e.street === st &&
              (e.actionSpec?.kind === 'bet' || e.actionSpec?.kind === 'raise')
          );
        if (!flopObs && obs.street === 'flop' && hasStreetBet('flop')) {
          flopObs = obs;
        }
        if (!turnObs && obs.street === 'turn' && hasStreetBet('flop') && hasStreetBet('turn')) {
          turnObs = obs;
        }
        if (
          !riverObs &&
          obs.street === 'river' &&
          hasStreetBet('flop') &&
          hasStreetBet('turn') &&
          hasStreetBet('river')
        ) {
          riverObs = obs;
        }
        const legal = obs.legalActions;
        if (obs.street === 'preflop') {
          table = applyPlayerAction(table, actor, legal.canCheck ? 'check' : 'call');
        } else if (legal.canBetOrRaise && obs.effectivePotOdds.effectiveToCall === 0) {
          table = applyPlayerAction(
            table,
            actor,
            'raise',
            Math.min(legal.maxTotalBetBb, Math.max(legal.minTotalBetBb, obs.potBb * 0.6))
          );
        } else {
          table = applyPlayerAction(table, actor, legal.canCheck ? 'check' : 'call');
        }
      }
    }

    assert.ok(flopObs !== null, 'Expected flop bet observation');
    assert.ok(turnObs !== null, 'Expected multi-barrel turn observation');
    assert.ok(riverObs !== null, 'Expected multi-barrel river observation');

    const oppOf = (obs: ReturnType<typeof createPokerObservation>) =>
      obs.seats.find((s) => s.seatIndex !== obs.actingSeatIndex && !s.folded)!.seatIndex;

    const flopLegacy = trackSeatPublicRange(flopObs!, oppOf(flopObs!), true);
    const flopTurnGated = trackSeatPublicRange(flopObs!, oppOf(flopObs!), true, undefined, {
      massCalibratedBluffs: true,
      massCalibratedBluffsMinStreet: 'turn',
    });
    assert.deepEqual(flopTurnGated.weights, flopLegacy.weights);

    const airShare = (range: TrackedRange, boardCodes: readonly number[], airCut: number) => {
      let air = 0;
      let total = 0;
      if (boardCodes.length === 5) {
        const scored: { idx: number; score: number }[] = [];
        for (let i = 0; i < ALL_COMBOS.length; i++) {
          const w = range.weights[i];
          if (w <= 0) continue;
          const c = ALL_COMBOS[i];
          scored.push({
            idx: i,
            score: evaluateSevenScoreFast(
              c.c0,
              c.c1,
              boardCodes[0],
              boardCodes[1],
              boardCodes[2],
              boardCodes[3],
              boardCodes[4]
            ),
          });
        }
        scored.sort((a, b) => a.score - b.score);
        let runStart = 0;
        for (let k = 0; k < scored.length; k++) {
          if (k > 0 && scored[k].score !== scored[k - 1].score) runStart = k;
          const s = scored.length > 1 ? runStart / (scored.length - 1) : 0;
          const w = range.weights[scored[k].idx];
          total += w;
          if (s < airCut) air += w;
        }
        return air / Math.max(1e-9, total);
      }
      for (let i = 0; i < ALL_COMBOS.length; i++) {
        const w = range.weights[i];
        if (w <= 0) continue;
        total += w;
        const ev = evaluateComboBoardStrength(ALL_COMBOS[i].c0, ALL_COMBOS[i].c1, boardCodes);
        if (ev.strength < airCut && !ev.hasDraw) air += w;
      }
      return air / Math.max(1e-9, total);
    };

    const turnLegacy = trackSeatPublicRange(turnObs!, oppOf(turnObs!), true);
    const turnGated = trackSeatPublicRange(turnObs!, oppOf(turnObs!), true, undefined, {
      massCalibratedBluffs: true,
      massCalibratedBluffsMinStreet: 'turn',
    });
    assert.ok(
      airShare(turnGated, turnObs!.boardCodes, 0.26) >
        airShare(turnLegacy, turnObs!.boardCodes, 0.26)
    );

    const rivUnscaled = trackSeatPublicRange(riverObs!, oppOf(riverObs!), true, undefined, {
      massCalibratedBluffs: true,
      massCalibratedBluffsMinStreet: 'turn',
      riverBluffScale: 1,
    });
    const rivScaled = trackSeatPublicRange(riverObs!, oppOf(riverObs!), true, undefined, {
      massCalibratedBluffs: true,
      massCalibratedBluffsMinStreet: 'turn',
      riverBluffScale: 0.4,
    });
    const rivAir1 = airShare(rivUnscaled, riverObs!.boardCodes, 0.45);
    const rivAir04 = airShare(rivScaled, riverObs!.boardCodes, 0.45);
    assert.ok(
      rivAir04 < rivAir1,
      `Expected riverBluffScale=0.4 air (${rivAir04}) < scale=1 air (${rivAir1})`
    );
  });

  it('converges <1% exploitability with solveFromPreBetRoot and preserves CRN zero-delta self-play', async () => {
    await ensureSolverAssetsLoaded();
    const spots = [
      {
        name: 'facing_half_pot',
        board: parseCardCodes(['Ah', 'Qh', '8h', '3c', 'Td']) as [number, number, number, number, number],
        potBb: 26,
        stackBb: 55,
        facingBetBb: 10,
        rootPlayer: 1 as const,
      },
      {
        name: 'facing_overbet',
        board: parseCardCodes(['Ks', '9d', '4c', '2s', '7h']) as [number, number, number, number, number],
        potBb: 42,
        stackBb: 60,
        facingBetBb: 24,
        rootPlayer: 0 as const,
      },
    ];
    for (const spot of spots) {
      const bSet = new Set(spot.board);
      const oop = ALL_COMBOS.filter(
        (c) => !bSet.has(c.c0) && !bSet.has(c.c1) && c.preflopStrength >= 0.58
      )
        .slice(0, 36)
        .map((c) => ({ cards: [c.c0, c.c1] as const, weight: 1 }));
      const ip = ALL_COMBOS.filter(
        (c) => !bSet.has(c.c0) && !bSet.has(c.c1) && c.preflopStrength >= 0.52
      )
        .slice(0, 36)
        .map((c) => ({ cards: [c.c0, c.c1] as const, weight: 1 }));
      const solved = solveRiverSubgameDCFR({
        boardCodes: spot.board,
        potBb: spot.potBb,
        effectiveStackBb: spot.stackBb,
        facingBetBb: spot.facingBetBb,
        solveFromPreBetRoot: true,
        rootPlayer: spot.rootPlayer,
        oopRange: oop,
        ipRange: ip,
        betFractions: [0.38, 0.75, 1.25],
        maxIterations: 150,
        timeBudgetMs: 220,
      });
      assert.ok(
        solved.exploitabilityPctPot < 1.0,
        `${spot.name}: exploitability ${solved.exploitabilityPctPot}% >= 1.0%`
      );
    }

    const cfg = {
      riverSolveFromPreBetRoot: true,
      massCalibratedBluffs: true,
      massCalibratedBluffsMinStreet: 'turn' as const,
      postflopBluffScale: 0.55,
      riverBluffScale: 0.4,
    };
    const self = runHeadlessBenchmark({
      mode: 'hu_100bb',
      candidate: createExpertPolicy({ id: 'expert_r_a', params: cfg }),
      opponent: createExpertPolicy({ id: 'expert_r_b', params: cfg }),
      dealSets: 12,
      seed: 'crn-zero-prebet-river-2026',
      speed: 'instant',
    });
    assert.equal(self.illegalActionCount, 0);
    assert.equal(self.chipConservationFailures, 0);
    assert.ok(Math.abs(self.bbPer100) < 1e-6, `Expected bbPer100 == 0, got ${self.bbPer100}`);
    assert.ok(self.ci95HalfWidthBbPer100 < 1e-6, `Expected CI95 == 0, got ${self.ci95HalfWidthBbPer100}`);
    assert.ok(Math.abs(self.evBbPer100) < 1e-6, `Expected evBbPer100 == 0, got ${self.evBbPer100}`);
    assert.ok(self.evCi95HalfWidthBbPer100 < 1e-6, `Expected EV CI95 == 0, got ${self.evCi95HalfWidthBbPer100}`);
  });

  it('defaults promoted passiveLineBluffScale to 0.3 and clamps/clones when supplied', () => {
    assert.equal(DEFAULT_EXPERT_PARAMS.passiveLineBluffScale, 0.3);
    assert.equal(validateAndClampExpertParams({}).passiveLineBluffScale, 0.3);

    const low = validateAndClampExpertParams({ passiveLineBluffScale: 0.05 });
    assert.equal(low.passiveLineBluffScale, 0.2);

    const high = validateAndClampExpertParams({ passiveLineBluffScale: 1.8 });
    assert.equal(high.passiveLineBluffScale, 1.0);

    const mid = validateAndClampExpertParams({ passiveLineBluffScale: 0.45 });
    assert.equal(mid.passiveLineBluffScale, 0.45);
    assert.equal(cloneExpertParams(mid).passiveLineBluffScale, 0.45);

    assert.equal(
      validateAndClampExpertParams({ passiveLineBluffScale: Number.NaN }).passiveLineBluffScale,
      0.3
    );
  });

  it('loads frozen expert-v1.0.0 with legacy defaults distinct from expert-v1.0.1', () => {
    const frozen = loadFrozenV1Params();
    assert.equal(frozen.massCalibratedBluffs, false);
    assert.equal(frozen.postflopBluffScale, 1);
    assert.equal(frozen.riverBluffScale, 1);
    assert.equal(frozen.passiveLineBluffScale, 1);
    assert.equal(frozen.riverSolveFromPreBetRoot, false);

    assert.equal(DEFAULT_EXPERT_PARAMS.massCalibratedBluffs, true);
    assert.equal(DEFAULT_EXPERT_PARAMS.postflopBluffScale, 0.55);
    assert.equal(DEFAULT_EXPERT_PARAMS.riverBluffScale, 0.45);
    assert.equal(DEFAULT_EXPERT_PARAMS.passiveLineBluffScale, 0.3);
    assert.equal(DEFAULT_EXPERT_PARAMS.riverSolveFromPreBetRoot, true);
  });

  it('reduces river air share only on passive lines with passiveLineBluffScale and preserves CRN self-play', async () => {
    const playLine = (aggressive: boolean) => {
      const prng = createXoshiro256StarStar(
        aggressive ? 'passive-scale-agg-2026' : 'passive-scale-pas-2026'
      );
      const rng = () => prng.nextFloat();
      let table = createTableFromConfig({
        ...DEFAULT_ARENA_CONFIG,
        tableSize: 2,
        botArchetypes: ['Balanced Reg'],
      });
      table = startNewHand(table, rng);
      let steps = 0;
      let targetSeatIdx: number | null = null;

      while (
        table.phase !== 'SHOWDOWN' &&
        table.phase !== 'IDLE' &&
        table.actingSeatIndex !== null &&
        steps < 40
      ) {
        steps++;
        const actor = table.actingSeatIndex;
        const obs = createPokerObservation(table, actor);
        const legal = obs.legalActions;

        if (obs.street === 'preflop') {
          // Both players enter passively (limp / check) so preflop has 0 raises
          table = applyPlayerAction(table, actor, legal.canCheck ? 'check' : 'call');
          continue;
        }
        if (obs.street === 'flop' || obs.street === 'turn') {
          if (aggressive && legal.canBetOrRaise && obs.effectivePotOdds.effectiveToCall === 0) {
            if (targetSeatIdx === null) targetSeatIdx = actor;
            table = applyPlayerAction(
              table,
              actor,
              'raise',
              Math.min(legal.maxTotalBetBb, Math.max(legal.minTotalBetBb, obs.potBb * 0.5))
            );
          } else {
            table = applyPlayerAction(table, actor, legal.canCheck ? 'check' : 'call');
          }
          continue;
        }
        // River: first bettor acts as target; return observation facing that river bet
        if (obs.effectivePotOdds.effectiveToCall === 0 && legal.canBetOrRaise) {
          if (targetSeatIdx === null) targetSeatIdx = actor;
          table = applyPlayerAction(
            table,
            actor,
            'raise',
            Math.min(legal.maxTotalBetBb, Math.max(legal.minTotalBetBb, obs.potBb * 0.6))
          );
          continue;
        }
        return { obs, oppSeatIdx: targetSeatIdx! };
      }
      throw new Error(`Failed to reach river bet observation (aggressive=${aggressive})`);
    };

    const passiveSpot = playLine(false);
    const aggSpot = playLine(true);

    const riverAirShare = (range: TrackedRange, boardCodes: readonly number[]) => {
      const scored: { idx: number; score: number }[] = [];
      for (let i = 0; i < ALL_COMBOS.length; i++) {
        const w = range.weights[i];
        if (w <= 0) continue;
        const c = ALL_COMBOS[i];
        scored.push({
          idx: i,
          score: evaluateSevenScoreFast(
            c.c0,
            c.c1,
            boardCodes[0],
            boardCodes[1],
            boardCodes[2],
            boardCodes[3],
            boardCodes[4]
          ),
        });
      }
      scored.sort((a, b) => a.score - b.score);
      let air = 0;
      let total = 0;
      let runStart = 0;
      for (let k = 0; k < scored.length; k++) {
        if (k > 0 && scored[k].score !== scored[k - 1].score) runStart = k;
        const s = scored.length > 1 ? runStart / (scored.length - 1) : 0;
        const w = range.weights[scored[k].idx];
        total += w;
        if (s < 0.45) air += w;
      }
      return air / Math.max(1e-9, total);
    };

    // Standalone passiveLineBluffScale reduces river air on passive line
    const pasBase = trackSeatPublicRange(passiveSpot.obs, passiveSpot.oppSeatIdx, true);
    const pasScaled = trackSeatPublicRange(passiveSpot.obs, passiveSpot.oppSeatIdx, true, undefined, {
      passiveLineBluffScale: 0.4,
    });
    assert.ok(
      riverAirShare(pasScaled, passiveSpot.obs.boardCodes) <
        riverAirShare(pasBase, passiveSpot.obs.boardCodes),
      'Expected standalone passiveLineBluffScale=0.4 to reduce passive-line river air share'
    );

    // Combined with massCalibratedBluffs + turn gate + riverBluffScale=0.4
    const comboOpts = {
      massCalibratedBluffs: true,
      massCalibratedBluffsMinStreet: 'turn' as const,
      riverBluffScale: 0.4,
    };
    const pasComboBase = trackSeatPublicRange(
      passiveSpot.obs,
      passiveSpot.oppSeatIdx,
      true,
      undefined,
      comboOpts
    );
    const pasComboScaled = trackSeatPublicRange(
      passiveSpot.obs,
      passiveSpot.oppSeatIdx,
      true,
      undefined,
      { ...comboOpts, passiveLineBluffScale: 0.4 }
    );
    assert.ok(
      riverAirShare(pasComboScaled, passiveSpot.obs.boardCodes) <
        riverAirShare(pasComboBase, passiveSpot.obs.boardCodes),
      'Expected combined passiveLineBluffScale=0.4 to reduce passive-line river air share'
    );

    // Aggressive multi-barrel line must be bit-identical
    const aggBase = trackSeatPublicRange(aggSpot.obs, aggSpot.oppSeatIdx, true, undefined, comboOpts);
    const aggScaled = trackSeatPublicRange(aggSpot.obs, aggSpot.oppSeatIdx, true, undefined, {
      ...comboOpts,
      passiveLineBluffScale: 0.4,
    });
    assert.deepEqual(aggScaled.weights, aggBase.weights);

    // 12-set CRN self-play parity
    await ensureSolverAssetsLoaded();
    const selfParams = {
      massCalibratedBluffs: true,
      massCalibratedBluffsMinStreet: 'turn' as const,
      postflopBluffScale: 0.55,
      riverBluffScale: 0.4,
      passiveLineBluffScale: 0.5,
    };
    const self = runHeadlessBenchmark({
      mode: 'hu_100bb',
      candidate: createExpertPolicy({ id: 'expert_pas_a', params: selfParams }),
      opponent: createExpertPolicy({ id: 'expert_pas_b', params: selfParams }),
      dealSets: 12,
      seed: 'crn-zero-passive-line-2026',
      speed: 'instant',
    });
    assert.equal(self.illegalActionCount, 0);
    assert.equal(self.chipConservationFailures, 0);
    assert.ok(Math.abs(self.bbPer100) < 1e-6, `Expected bbPer100 == 0, got ${self.bbPer100}`);
    assert.ok(self.ci95HalfWidthBbPer100 < 1e-6, `Expected CI95 == 0, got ${self.ci95HalfWidthBbPer100}`);
    assert.ok(Math.abs(self.evBbPer100) < 1e-6, `Expected evBbPer100 == 0, got ${self.evBbPer100}`);
    assert.ok(self.evCi95HalfWidthBbPer100 < 1e-6, `Expected EV CI95 == 0, got ${self.evCi95HalfWidthBbPer100}`);
  });

  it('keeps opt-in turnSolveFromPreBetRoot and turnUsePureDcfr off by default and preserves CRN self-play parity', async () => {
    await ensureSolverAssetsLoaded();
    const def = validateAndClampExpertParams({});
    assert.equal('turnSolveFromPreBetRoot' in def, false);
    assert.equal('turnUsePureDcfr' in def, false);

    const custom = validateAndClampExpertParams({
      turnSolveFromPreBetRoot: true,
      turnUsePureDcfr: true,
    });
    assert.equal(custom.turnSolveFromPreBetRoot, true);
    assert.equal(custom.turnUsePureDcfr, true);

    const cloned = cloneExpertParams(custom);
    assert.equal(cloned.turnSolveFromPreBetRoot, true);
    assert.equal(cloned.turnUsePureDcfr, true);

    const candCfg = {
      turnSolveFromPreBetRoot: true,
      realisticSmallBetFoldCap: true,
      turnCounterRaiseRisk: 1.0,
    };
    const selfJ = runHeadlessBenchmark({
      mode: 'hu_100bb',
      candidate: createExpertPolicy({ id: 'expert_turn_j_a', params: candCfg }),
      opponent: createExpertPolicy({ id: 'expert_turn_j_b', params: candCfg }),
      dealSets: 12,
      seed: 'crn-zero-turn-prebet-j-2026',
      speed: 'instant',
    });
    assert.equal(selfJ.illegalActionCount, 0);
    assert.equal(selfJ.chipConservationFailures, 0);
    assert.ok(Math.abs(selfJ.bbPer100) < 1e-6, `Expected bbPer100 == 0, got ${selfJ.bbPer100}`);
    assert.ok(selfJ.ci95HalfWidthBbPer100 < 1e-6, `Expected CI95 == 0, got ${selfJ.ci95HalfWidthBbPer100}`);
    assert.ok(Math.abs(selfJ.evBbPer100) < 1e-6, `Expected evBbPer100 == 0, got ${selfJ.evBbPer100}`);
    assert.ok(selfJ.evCi95HalfWidthBbPer100 < 1e-6, `Expected EV CI95 == 0, got ${selfJ.evCi95HalfWidthBbPer100}`);

    const pureCfg = {
      turnSolveFromPreBetRoot: true,
      turnUsePureDcfr: true,
    };
    const selfPure = runHeadlessBenchmark({
      mode: 'hu_100bb',
      candidate: createExpertPolicy({ id: 'expert_turn_pure_a', params: pureCfg }),
      opponent: createExpertPolicy({ id: 'expert_turn_pure_b', params: pureCfg }),
      dealSets: 12,
      seed: 'crn-zero-turn-pure-2026',
      speed: 'instant',
    });
    assert.equal(selfPure.illegalActionCount, 0);
    assert.equal(selfPure.chipConservationFailures, 0);
    assert.ok(Math.abs(selfPure.bbPer100) < 1e-6, `Expected bbPer100 == 0, got ${selfPure.bbPer100}`);
    assert.ok(selfPure.ci95HalfWidthBbPer100 < 1e-6, `Expected CI95 == 0, got ${selfPure.ci95HalfWidthBbPer100}`);
    assert.ok(Math.abs(selfPure.evBbPer100) < 1e-6, `Expected evBbPer100 == 0, got ${selfPure.evBbPer100}`);
    assert.ok(selfPure.evCi95HalfWidthBbPer100 < 1e-6, `Expected EV CI95 == 0, got ${selfPure.evCi95HalfWidthBbPer100}`);
  });
});

describe('All-in EV Adjustment, Telemetry & Parallel Worker Parity', () => {
  it('computes exact zero-sum turn all-in EV deltas (2/44 outs)', () => {
    const turnBoard = parseCards(['9c', '6d', '3h', '2s']);
    const riverBoard = [...turnBoard, ...parseCards(['Kc'])];
    const base = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 2,
      botArchetypes: ['Balanced Reg'],
    });
    const finalState: PokerTableState = {
      ...base,
      phase: 'SHOWDOWN',
      board: riverBoard,
      potBb: 200,
      winnerSeatIndices: [0],
      winnerSpec: {
        type: 'showdown',
        winners: [{ name: 'Hero', isHero: true, position: 'BTN' }],
        potBb: 200,
        handLabel: 'Pair of Kings',
        isSplit: false,
      },
      seats: [
        {
          ...base.seats[0],
          cards: parseCards(['Kh', 'Kd']) as [ReturnType<typeof parseCards>[0], ReturnType<typeof parseCards>[0]],
          stackBb: 200,
          totalInvestedBb: 100,
          allIn: true,
          folded: false,
        },
        {
          ...base.seats[1],
          cards: parseCards(['Ah', 'As']) as [ReturnType<typeof parseCards>[0], ReturnType<typeof parseCards>[0]],
          stackBb: 0,
          totalInvestedBb: 100,
          allIn: true,
          folded: false,
        },
      ],
    };

    const deltas = computeAllInEvDeltas(finalState, turnBoard, 'exact-turn-aa-kk');
    assert.ok(deltas !== null);
    assert.equal(deltas!.length, 2);

    // KK has exact 2/44 outs to beat AA on the river (no flush/straight possible)
    const expectedKk = (2 / 44) * 200 - 100;
    const expectedAa = (42 / 44) * 200 - 100;
    assert.ok(Math.abs(deltas![0] - expectedKk) < 1e-6, `KK EV ${deltas![0]} != ${expectedKk}`);
    assert.ok(Math.abs(deltas![1] - expectedAa) < 1e-6, `AA EV ${deltas![1]} != ${expectedAa}`);
    assert.ok(Math.abs(deltas![0] + deltas![1]) < 1e-6, 'All-in EV deltas must be zero-sum');
  });

  it('produces bit-identical metrics between single-threaded and 2-worker parallel benchmarks', async () => {
    await ensureSolverAssetsLoaded();
    const seed = 'parallel-parity-hu-2026';
    const expert = createExpertPolicy();
    const baseline = createBaselinePolicy('balanced');

    const single = runHeadlessBenchmark({
      mode: 'hu_100bb',
      candidate: expert,
      opponent: baseline,
      dealSets: 16,
      seed,
      speed: 'instant',
    });

    const parallel = await runParallelBenchmark(
      {
        mode: 'hu_100bb',
        candidate: { kind: 'expert' },
        opponent: { kind: 'baseline', difficulty: 'balanced' },
        dealSets: 16,
        seed,
        speed: 'instant',
      },
      2
    );

    assert.equal(parallel.totalHands, single.totalHands);
    assert.equal(parallel.bbPer100, single.bbPer100);
    assert.equal(parallel.ci95HalfWidthBbPer100, single.ci95HalfWidthBbPer100);
    assert.equal(parallel.evBbPer100, single.evBbPer100);
    assert.equal(parallel.evCi95HalfWidthBbPer100, single.evCi95HalfWidthBbPer100);
    assert.equal(parallel.candidateDecisions, single.candidateDecisions);
    assert.equal(parallel.illegalActionCount, 0);
    assert.equal(parallel.chipConservationFailures, 0);
    assert.deepEqual(parallel.telemetry, single.telemetry);
    assert.deepEqual(parallel.provenanceCounts, single.provenanceCounts);

    // Verify telemetry fields are populated and valid percentages
    assert.ok(single.telemetry.vpipPct > 0, `Expected VPIP > 0%, got ${single.telemetry.vpipPct}`);
    assert.ok(single.telemetry.pfrPct > 0, `Expected PFR > 0%, got ${single.telemetry.pfrPct}`);
    for (const val of [
      single.telemetry.vpipPct,
      single.telemetry.pfrPct,
      single.telemetry.threeBetPct,
      single.telemetry.foldToThreeBetPct,
      single.telemetry.flopCbetPct,
      single.telemetry.foldToFlopCbetPct,
      single.telemetry.wtsdPct,
      single.telemetry.wsdPct,
    ]) {
      assert.ok(val >= 0 && val <= 100, `Telemetry pct out of [0,100]: ${val}`);
    }
  });

  it('produces exact zero delta and zero CI95 for identical policies via CRN', async () => {
    await ensureSolverAssetsLoaded();
    const expertA = createExpertPolicy();
    const expertB = createExpertPolicy({
      params: DEFAULT_EXPERT_PARAMS,
      version: EXPERT_POLICY_VERSION,
    });

    const hu = runHeadlessBenchmark({
      mode: 'hu_100bb',
      candidate: expertA,
      opponent: expertB,
      dealSets: 12,
      seed: 'crn-zero-hu-2026',
      speed: 'instant',
    });
    assert.ok(Math.abs(hu.bbPer100) < 1e-6, `Expected HU bbPer100 == 0, got ${hu.bbPer100}`);
    assert.ok(hu.ci95HalfWidthBbPer100 < 1e-6, `Expected HU CI95 == 0, got ${hu.ci95HalfWidthBbPer100}`);
    assert.ok(Math.abs(hu.evBbPer100) < 1e-6, `Expected HU evBbPer100 == 0, got ${hu.evBbPer100}`);
    assert.ok(hu.evCi95HalfWidthBbPer100 < 1e-6, `Expected HU EV CI95 == 0, got ${hu.evCi95HalfWidthBbPer100}`);

    const sixmax = runHeadlessBenchmark({
      mode: 'sixmax_100bb',
      candidate: expertA,
      opponent: expertB,
      dealSets: 4,
      seed: 'crn-zero-6m-2026',
      speed: 'instant',
    });
    assert.ok(Math.abs(sixmax.bbPer100) < 1e-6, `Expected 6m bbPer100 == 0, got ${sixmax.bbPer100}`);
    assert.ok(sixmax.ci95HalfWidthBbPer100 < 1e-6, `Expected 6m CI95 == 0, got ${sixmax.ci95HalfWidthBbPer100}`);
    assert.ok(Math.abs(sixmax.evBbPer100) < 1e-6, `Expected 6m evBbPer100 == 0, got ${sixmax.evBbPer100}`);
    assert.ok(sixmax.evCi95HalfWidthBbPer100 < 1e-6, `Expected 6m EV CI95 == 0, got ${sixmax.evCi95HalfWidthBbPer100}`);
  });

  it('keeps all 4 adversarial probe bots legal and chip-conserving', () => {
    const baseline = createBaselinePolicy('balanced');
    for (const probeId of PROBE_BOT_IDS) {
      const probe = createProbePolicy(probeId);
      const report = runHeadlessBenchmark({
        mode: 'hu_100bb',
        candidate: probe,
        opponent: baseline,
        dealSets: 20,
        seed: `probe-smoke-${probeId}`,
        speed: 'instant',
      });
      assert.equal(report.illegalActionCount, 0, `${probeId} made illegal actions`);
      assert.equal(report.chipConservationFailures, 0, `${probeId} failed chip conservation`);
      assert.ok(report.candidateDecisions > 0, `${probeId} made 0 decisions`);
    }
  });

  it('defaults sixMaxRangeTracking on and preserves explicit false across clone and validate', () => {
    assert.equal(DEFAULT_EXPERT_PARAMS.sixMaxRangeTracking, true);
    assert.equal(validateAndClampExpertParams({}).sixMaxRangeTracking, true);
    assert.equal(validateAndClampExpertParams({ sixMaxRangeTracking: true }).sixMaxRangeTracking, true);
    assert.equal(validateAndClampExpertParams({ sixMaxRangeTracking: false }).sixMaxRangeTracking, false);
    const clonedFalse = cloneExpertParams(validateAndClampExpertParams({ sixMaxRangeTracking: false }));
    assert.equal(clonedFalse.sixMaxRangeTracking, false);
    const clonedTrue = cloneExpertParams(validateAndClampExpertParams({ sixMaxRangeTracking: true }));
    assert.equal(clonedTrue.sixMaxRangeTracking, true);
  });

  it('tightens multiway calls, retains strong multiway checks, and tracks opener-aware 6-max calls when multiwayAwareTracking=true', () => {
    const dealPrng = createXoshiro256StarStar('mw-range-tracker-unit-2026');
    const baseTable = startNewHand(
      createTableFromConfig({
        ...DEFAULT_ARENA_CONFIG,
        tableSize: 6,
        botArchetypes: ['Balanced Reg', 'Tight-Aggressive', 'Loose-Aggressive', 'Calling Station', 'Tight Nit'],
      }),
      () => dealPrng.nextFloat()
    );
    const baseObs = createPokerObservation(baseTable, baseTable.actingSeatIndex ?? 0);
    const boardCodes = parseCardCodes(['Ks', '9d', '4c', '2h', '7d']);
    const heroCardCodes = parseCardCodes(['Ac', 'Qd']) as unknown as readonly [number, number];
    const byPos = (p: string) => baseObs.seats.find((s) => s.position === p)!;
    const utg = byPos('UTG');
    const hj = byPos('HJ');
    const co = byPos('CO');
    const btn = byPos('BTN');
    const sb = byPos('SB');
    const bb = byPos('BB');

    const makeObs = (
      actionLog: typeof baseObs.actionLog,
      street: 'preflop' | 'flop' | 'turn' | 'river',
      bCodes = boardCodes.slice(0, street === 'preflop' ? 0 : street === 'flop' ? 3 : street === 'turn' ? 4 : 5)
    ) => ({
      ...baseObs,
      street,
      phase: street.toUpperCase() as typeof baseObs.phase,
      boardCodes: bCodes,
      heroCardCodes,
      actionLog,
    });

    // 1. Opener-aware 6-max preflop cold-call: BTN calling UTG open vs BTN calling CO open
    const preVsUtg = makeObs(
      [
        { street: 'preflop', seatName: sb.name, position: sb.position, text: 'SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: bb.name, position: bb.position, text: 'BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: utg.name, position: 'UTG', text: 'R', actionSpec: { kind: 'raise', amountBb: 2.5 } },
        { street: 'preflop', seatName: hj.name, position: 'HJ', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: co.name, position: 'CO', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: btn.name, position: 'BTN', text: 'C', actionSpec: { kind: 'call', amountBb: 2.5 } },
      ],
      'preflop'
    );
    const preVsCo = makeObs(
      [
        { street: 'preflop', seatName: sb.name, position: sb.position, text: 'SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: bb.name, position: bb.position, text: 'BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: utg.name, position: 'UTG', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: hj.name, position: 'HJ', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: co.name, position: 'CO', text: 'R', actionSpec: { kind: 'raise', amountBb: 2.5 } },
        { street: 'preflop', seatName: btn.name, position: 'BTN', text: 'C', actionSpec: { kind: 'call', amountBb: 2.5 } },
      ],
      'preflop'
    );
    const btnVsUtg = trackSeatPublicRange(preVsUtg, btn.seatIndex, true, undefined, { multiwayAwareTracking: true });
    const btnVsCo = trackSeatPublicRange(preVsCo, btn.seatIndex, true, undefined, { multiwayAwareTracking: true });
    const avgStrength = (r: TrackedRange) => {
      let wSum = 0;
      let sSum = 0;
      for (let i = 0; i < ALL_COMBOS.length; i++) {
        wSum += r.weights[i];
        sSum += r.weights[i] * ALL_COMBOS[i].preflopStrength;
      }
      return sSum / Math.max(1e-9, wSum);
    };
    assert.ok(
      avgStrength(btnVsUtg) > avgStrength(btnVsCo) + 0.015,
      `Expected calling UTG (${avgStrength(btnVsUtg).toFixed(4)}) tighter than calling CO (${avgStrength(btnVsCo).toFixed(4)})`
    );

    // 2. Multiway flop call & strong-hand check retention vs HU / legacy
    const flopCodes = boardCodes.slice(0, 3);
    const multiwayCheckAndCall = makeObs(
      [
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: utg.name, position: 'UTG', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: hj.name, position: 'HJ', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: co.name, position: 'CO', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: btn.name, position: 'BTN', text: 'R', actionSpec: { kind: 'raise', amountBb: 2.5 } },
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'C', actionSpec: { kind: 'call', amountBb: 2.0 } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'C', actionSpec: { kind: 'call', amountBb: 1.5 } },
        { street: 'flop', seatName: sb.name, position: 'SB', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: bb.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
      ],
      'flop',
      flopCodes
    );
    const bbCheckLegacy = trackSeatPublicRange(multiwayCheckAndCall, bb.seatIndex, true);
    const bbCheckMw = trackSeatPublicRange(multiwayCheckAndCall, bb.seatIndex, true, undefined, { multiwayAwareTracking: true });
    const setComboIdx = ALL_COMBOS.findIndex(
      (c) => (c.highRank === 7 && c.lowRank === 7) // pocket 99 = middle set on K94
    );
    const airComboIdx = ALL_COMBOS.findIndex(
      (c) => c.highRank === 6 && c.lowRank === 4 && !c.isSuited
    );
    assert.ok(setComboIdx >= 0 && airComboIdx >= 0);
    const legacySetToAir = bbCheckLegacy.weights[setComboIdx] / Math.max(1e-9, bbCheckLegacy.weights[airComboIdx]);
    const mwSetToAir = bbCheckMw.weights[setComboIdx] / Math.max(1e-9, bbCheckMw.weights[airComboIdx]);
    assert.ok(
      mwSetToAir > legacySetToAir * 1.4,
      `Expected multiway check to retain slowplayed set vs air (${mwSetToAir.toFixed(3)} vs ${legacySetToAir.toFixed(3)})`
    );

    // 3. Exact streetBetBySeat pot tracking prevents raise double-counting from diluting overbets
    // Exact pot entering river = 0.5 + 2.5 + 2.5 + 32 + 32 = 69.5 -> bet 110 is 1.58x pot (huge overbet)
    // Legacy pot double-counts flop raise targets: 0.5+1+2.5+1.5+6+18+32+14 = 75.5 -> 110/75.5 = 1.46x (< 1.5x!)
    const raiseWarRiver = makeObs(
      [
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: utg.name, position: 'UTG', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: hj.name, position: 'HJ', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: co.name, position: 'CO', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: btn.name, position: 'BTN', text: 'R', actionSpec: { kind: 'raise', amountBb: 2.5 } },
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'C', actionSpec: { kind: 'call', amountBb: 1.5 } },
        { street: 'flop', seatName: bb.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: btn.name, position: 'BTN', text: 'B', actionSpec: { kind: 'bet', amountBb: 6 } },
        { street: 'flop', seatName: bb.name, position: 'BB', text: 'R', actionSpec: { kind: 'raise', amountBb: 18 } },
        { street: 'flop', seatName: btn.name, position: 'BTN', text: 'R', actionSpec: { kind: 'raise', amountBb: 32 } },
        { street: 'flop', seatName: bb.name, position: 'BB', text: 'C', actionSpec: { kind: 'call', amountBb: 14 } },
        { street: 'turn', seatName: bb.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'turn', seatName: btn.name, position: 'BTN', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'river', seatName: bb.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'river', seatName: btn.name, position: 'BTN', text: 'B', actionSpec: { kind: 'bet', amountBb: 110 } },
      ],
      'river',
      boardCodes
    );
    const riverLegacy = trackSeatPublicRange(raiseWarRiver, btn.seatIndex, true);
    const riverMw = trackSeatPublicRange(raiseWarRiver, btn.seatIndex, true, undefined, { multiwayAwareTracking: true });
    const medPairIdx = ALL_COMBOS.findIndex(
      (c) => c.highRank === 7 && c.lowRank === 6 && !c.isSuited // 98o = middle pair on K9427
    );
    assert.ok(medPairIdx >= 0);
    const legSetToMedPair = riverLegacy.weights[setComboIdx] / Math.max(1e-9, riverLegacy.weights[medPairIdx]);
    const mwSetToMedPair = riverMw.weights[setComboIdx] / Math.max(1e-9, riverMw.weights[medPairIdx]);
    assert.ok(
      mwSetToMedPair > legSetToMedPair * 1.4,
      `Expected exact pot overbet tracking to polarize set vs medium pair (${mwSetToMedPair.toFixed(2)} vs ${legSetToMedPair.toFixed(2)})`
    );

    // 4. Multiway flop call narrows weak combos tighter than identical HU flop call
    const mwCallObs = makeObs(
      [
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: utg.name, position: 'UTG', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: hj.name, position: 'HJ', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: co.name, position: 'CO', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: btn.name, position: 'BTN', text: 'R', actionSpec: { kind: 'raise', amountBb: 2.5 } },
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'C', actionSpec: { kind: 'call', amountBb: 2.0 } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'C', actionSpec: { kind: 'call', amountBb: 1.5 } },
        { street: 'flop', seatName: sb.name, position: 'SB', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: bb.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: btn.name, position: 'BTN', text: 'B', actionSpec: { kind: 'bet', amountBb: 4 } },
        { street: 'flop', seatName: sb.name, position: 'SB', text: 'C', actionSpec: { kind: 'call', amountBb: 4 } },
      ],
      'flop',
      flopCodes
    );
    const mwCallLegacy = trackSeatPublicRange(mwCallObs, sb.seatIndex, true);
    const mwCallNew = trackSeatPublicRange(mwCallObs, sb.seatIndex, true, undefined, { multiwayAwareTracking: true });
    assert.ok(
      mwCallNew.weights[setComboIdx] / Math.max(1e-9, mwCallNew.weights[airComboIdx]) >
        mwCallLegacy.weights[setComboIdx] / Math.max(1e-9, mwCallLegacy.weights[airComboIdx]),
      'Expected multiway flop call to concentrate stronger hands over air'
    );

    // 5. Policy CRN zero self-play delta with sixMaxRangeTracking: true
    const pA = createExpertPolicy({ id: 'exp_mw_a', params: { sixMaxRangeTracking: true } });
    const pB = createExpertPolicy({ id: 'exp_mw_b', params: { sixMaxRangeTracking: true } });
    const self6m = runHeadlessBenchmark({
      mode: 'sixmax_100bb',
      candidate: pA,
      opponent: pB,
      dealSets: 4,
      seed: 'crn-zero-6m-mw-2026',
      speed: 'instant',
    });
    assert.equal(self6m.illegalActionCount, 0);
    assert.equal(self6m.chipConservationFailures, 0);
    assert.ok(Math.abs(self6m.bbPer100) < 1e-6, `Expected 6m bbPer100 == 0, got ${self6m.bbPer100}`);
  });

  it('treats 3-seat Cup hand with 1 eliminated seat (hasCards: false) as HU when sixMaxRangeTracking is enabled', () => {
    const dealPrng = createXoshiro256StarStar('cup-eliminated-seat-hu-2026');
    const baseTable = startNewHand(
      createTableFromConfig({
        ...DEFAULT_ARENA_CONFIG,
        tableSize: 3,
        botArchetypes: ['Balanced Reg', 'Tight-Aggressive'],
      }),
      () => dealPrng.nextFloat()
    );
    const baseObs = createPokerObservation(baseTable, baseTable.actingSeatIndex ?? 0);
    const boardCodes = parseCardCodes(['Ks', '9d', '4c']);
    const heroCardCodes = parseCardCodes(['Ac', 'Qd']) as unknown as readonly [number, number];
    const activeA = baseObs.seats[0];
    const activeB = baseObs.seats[1];
    const eliminated = baseObs.seats[2];

    const actionLog: typeof baseObs.actionLog = [
      { street: 'preflop', seatName: activeA.name, position: 'BTN', text: 'SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
      { street: 'preflop', seatName: activeB.name, position: 'BB', text: 'BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
      { street: 'preflop', seatName: activeA.name, position: 'BTN', text: 'R', actionSpec: { kind: 'raise', amountBb: 2.5 } },
      { street: 'preflop', seatName: activeB.name, position: 'BB', text: 'C', actionSpec: { kind: 'call', amountBb: 1.5 } },
      { street: 'flop', seatName: activeB.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
      { street: 'flop', seatName: activeA.name, position: 'BTN', text: 'B', actionSpec: { kind: 'bet', amountBb: 3.5 } },
    ];

    const cupEliminatedObs = {
      ...baseObs,
      street: 'flop' as const,
      phase: 'FLOP' as typeof baseObs.phase,
      boardCodes,
      heroCardCodes,
      seats: [
        { ...activeA, position: 'BTN' as const, hasCards: true, folded: false },
        { ...activeB, position: 'BB' as const, hasCards: true, folded: false },
        { ...eliminated, position: 'SB' as const, hasCards: false, folded: true, stackBb: 0 },
      ],
      actionLog,
    };

    const threeActiveObs = {
      ...cupEliminatedObs,
      seats: [
        { ...activeA, position: 'BTN' as const, hasCards: true, folded: false },
        { ...activeB, position: 'BB' as const, hasCards: true, folded: false },
        { ...eliminated, position: 'SB' as const, hasCards: true, folded: false },
      ],
    };

    const huObs = {
      ...cupEliminatedObs,
      seats: [
        { ...activeA, position: 'BTN' as const, hasCards: true, folded: false },
        { ...activeB, position: 'BB' as const, hasCards: true, folded: false },
      ],
    };

    const rangeCupElim = trackSeatPublicRange(cupEliminatedObs, activeA.seatIndex, true, undefined, {
      multiwayAwareTracking: true,
    });
    const rangeHu = trackSeatPublicRange(huObs, activeA.seatIndex, true, undefined, {
      multiwayAwareTracking: true,
    });
    const range3Way = trackSeatPublicRange(threeActiveObs, activeA.seatIndex, true, undefined, {
      multiwayAwareTracking: true,
    });

    assert.deepEqual(rangeCupElim.weights, rangeHu.weights);
    assert.notDeepEqual(rangeCupElim.weights, range3Way.weights);
  });

  it('keeps frozen expert-v1.0.0 and expert-v1.0.1 legacy overrides explicit for new opt-in flags', () => {
    const frozen = loadFrozenV1Params();
    assert.equal(frozen.sixMaxRangeTracking, false);
    assert.equal(frozen.turnSolveFromPreBetRoot, false);
    assert.equal(frozen.turnUsePureDcfr, false);
    assert.equal(frozen.rangeTrackingOverrides, undefined);

    const v100Raw = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'ai-tuning/hall_of_fame/expert-v1.0.0.json'), 'utf8')
    ) as { version: string; params: Partial<typeof DEFAULT_EXPERT_PARAMS> };
    const v100 = applyLegacyVersionDefaults(v100Raw.version, v100Raw.params);
    assert.equal(v100.sixMaxRangeTracking, false);
    assert.equal(v100.massCalibratedBluffs, false);
    assert.equal(v100.riverSolveFromPreBetRoot, false);

    const v101Raw = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'ai-tuning/hall_of_fame/expert-v1.0.1.json'), 'utf8')
    ) as { version: string; params: Partial<typeof DEFAULT_EXPERT_PARAMS> };
    const v101 = applyLegacyVersionDefaults(v101Raw.version, v101Raw.params);
    assert.equal(v101.sixMaxRangeTracking, false);
    assert.equal(v101.massCalibratedBluffs, true);
    assert.equal(v101.riverSolveFromPreBetRoot, true);
    assert.equal(v101.postflopBluffScale, 0.55);
    assert.equal(v101.riverBluffScale, 0.45);
    assert.equal(v101.passiveLineBluffScale, 0.3);
  });

  it('defaults rangeTrackingOverrides off and isolates all 5 sub-flags cleanly', () => {
    assert.equal('rangeTrackingOverrides' in DEFAULT_EXPERT_PARAMS, false);
    assert.equal('rangeTrackingOverrides' in validateAndClampExpertParams({}), false);
    assert.equal(
      'rangeTrackingOverrides' in validateAndClampExpertParams({ rangeTrackingOverrides: {} }),
      false
    );
    const invalidObj = { exactPotTracking: 'yes' } as unknown as NonNullable<
      typeof DEFAULT_EXPERT_PARAMS.rangeTrackingOverrides
    >;
    assert.equal(
      'rangeTrackingOverrides' in validateAndClampExpertParams({ rangeTrackingOverrides: invalidObj }),
      false
    );
    const validated = validateAndClampExpertParams({
      rangeTrackingOverrides: {
        exactPotTracking: true,
        passiveCheckRetention: false,
      },
    });
    assert.deepEqual(validated.rangeTrackingOverrides, {
      exactPotTracking: true,
      passiveCheckRetention: false,
    });
    const cloned = cloneExpertParams(validated);
    assert.deepEqual(cloned.rangeTrackingOverrides, {
      exactPotTracking: true,
      passiveCheckRetention: false,
    });

    const dealPrng = createXoshiro256StarStar('mw-subflags-isolation-2026');
    const baseTable = startNewHand(
      createTableFromConfig({
        ...DEFAULT_ARENA_CONFIG,
        tableSize: 6,
        botArchetypes: ['Balanced Reg', 'Tight-Aggressive', 'Loose-Aggressive', 'Calling Station', 'Tight Nit'],
      }),
      () => dealPrng.nextFloat()
    );
    const baseObs = createPokerObservation(baseTable, baseTable.actingSeatIndex ?? 0);
    const boardCodes = parseCardCodes(['Ks', '9d', '4c', '2h', '7d']);
    const flopCodes = boardCodes.slice(0, 3);
    const heroCardCodes = parseCardCodes(['Ac', 'Qd']) as unknown as readonly [number, number];
    const byPos = (p: string) => baseObs.seats.find((s) => s.position === p)!;
    const utg = byPos('UTG');
    const hj = byPos('HJ');
    const co = byPos('CO');
    const btn = byPos('BTN');
    const sb = byPos('SB');
    const bb = byPos('BB');

    const makeObs = (
      actionLog: typeof baseObs.actionLog,
      street: 'preflop' | 'flop' | 'turn' | 'river',
      bCodes = boardCodes.slice(0, street === 'preflop' ? 0 : street === 'flop' ? 3 : street === 'turn' ? 4 : 5)
    ) => ({
      ...baseObs,
      street,
      phase: street.toUpperCase() as typeof baseObs.phase,
      boardCodes: bCodes,
      heroCardCodes,
      actionLog,
    });

    const preVsUtg = makeObs(
      [
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: utg.name, position: 'UTG', text: 'R', actionSpec: { kind: 'raise', amountBb: 2.5 } },
        { street: 'preflop', seatName: hj.name, position: 'HJ', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: co.name, position: 'CO', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: btn.name, position: 'BTN', text: 'C', actionSpec: { kind: 'call', amountBb: 2.5 } },
      ],
      'preflop'
    );
    const mwFlopCheck = makeObs(
      [
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: utg.name, position: 'UTG', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: hj.name, position: 'HJ', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: co.name, position: 'CO', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: btn.name, position: 'BTN', text: 'R', actionSpec: { kind: 'raise', amountBb: 2.5 } },
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'C', actionSpec: { kind: 'call', amountBb: 2.0 } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'C', actionSpec: { kind: 'call', amountBb: 1.5 } },
        { street: 'flop', seatName: sb.name, position: 'SB', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: bb.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
      ],
      'flop',
      flopCodes
    );
    const raiseWarRiver = makeObs(
      [
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: utg.name, position: 'UTG', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: hj.name, position: 'HJ', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: co.name, position: 'CO', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: btn.name, position: 'BTN', text: 'R', actionSpec: { kind: 'raise', amountBb: 2.5 } },
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'C', actionSpec: { kind: 'call', amountBb: 1.5 } },
        { street: 'flop', seatName: bb.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: btn.name, position: 'BTN', text: 'B', actionSpec: { kind: 'bet', amountBb: 6 } },
        { street: 'flop', seatName: bb.name, position: 'BB', text: 'R', actionSpec: { kind: 'raise', amountBb: 18 } },
        { street: 'flop', seatName: btn.name, position: 'BTN', text: 'R', actionSpec: { kind: 'raise', amountBb: 32 } },
        { street: 'flop', seatName: bb.name, position: 'BB', text: 'C', actionSpec: { kind: 'call', amountBb: 14 } },
        { street: 'turn', seatName: bb.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'turn', seatName: btn.name, position: 'BTN', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'river', seatName: bb.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'river', seatName: btn.name, position: 'BTN', text: 'B', actionSpec: { kind: 'bet', amountBb: 110 } },
      ],
      'river',
      boardCodes
    );
    const raisedFlopCall = makeObs(
      [
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: utg.name, position: 'UTG', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: hj.name, position: 'HJ', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: co.name, position: 'CO', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: btn.name, position: 'BTN', text: 'R', actionSpec: { kind: 'raise', amountBb: 2.5 } },
        { street: 'preflop', seatName: sb.name, position: 'SB', text: 'F', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: bb.name, position: 'BB', text: 'C', actionSpec: { kind: 'call', amountBb: 1.5 } },
        { street: 'flop', seatName: bb.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: btn.name, position: 'BTN', text: 'B', actionSpec: { kind: 'bet', amountBb: 5 } },
        { street: 'flop', seatName: bb.name, position: 'BB', text: 'R', actionSpec: { kind: 'raise', amountBb: 15 } },
        { street: 'flop', seatName: btn.name, position: 'BTN', text: 'C', actionSpec: { kind: 'call', amountBb: 10 } },
      ],
      'flop',
      flopCodes
    );

    const all5Opts = {
      exactPotTracking: true,
      openerAwarePreflopTracking: true,
      passiveCheckRetention: true,
      multiwayPostflopTightening: true,
      callSizeRaiseTightening: true,
    };
    const noneOpts = {
      multiwayAwareTracking: true,
      exactPotTracking: false,
      openerAwarePreflopTracking: false,
      passiveCheckRetention: false,
      multiwayPostflopTightening: false,
      callSizeRaiseTightening: false,
    };

    // Bit-identical parity: all5 == multiwayAwareTracking, all-false overrides == legacy
    for (const [obs, seatIdx] of [
      [preVsUtg, btn.seatIndex],
      [mwFlopCheck, bb.seatIndex],
      [raiseWarRiver, btn.seatIndex],
      [raisedFlopCall, btn.seatIndex],
    ] as const) {
      assert.deepEqual(
        trackSeatPublicRange(obs, seatIdx, true, undefined, all5Opts).weights,
        trackSeatPublicRange(obs, seatIdx, true, undefined, { multiwayAwareTracking: true }).weights
      );
      assert.deepEqual(
        trackSeatPublicRange(obs, seatIdx, true, undefined, noneOpts).weights,
        trackSeatPublicRange(obs, seatIdx, true).weights
      );
    }

    // Eliminated-seat Cup parity with all5Opts
    const cupTable = startNewHand(
      createTableFromConfig({ ...DEFAULT_ARENA_CONFIG, tableSize: 3, botArchetypes: ['Balanced Reg', 'Tight-Aggressive'] }),
      () => dealPrng.nextFloat()
    );
    const cupBase = createPokerObservation(cupTable, cupTable.actingSeatIndex ?? 0);
    const cupElim = {
      ...cupBase,
      street: 'flop' as const,
      phase: 'FLOP' as typeof cupBase.phase,
      boardCodes: flopCodes,
      heroCardCodes,
      seats: [
        { ...cupBase.seats[0], position: 'BTN' as const, hasCards: true, folded: false },
        { ...cupBase.seats[1], position: 'BB' as const, hasCards: true, folded: false },
        { ...cupBase.seats[2], position: 'SB' as const, hasCards: false, folded: true, stackBb: 0 },
      ],
      actionLog: [
        { street: 'preflop' as const, seatName: cupBase.seats[0].name, position: 'BTN' as const, text: 'SB', actionSpec: { kind: 'post_sb' as const, amountBb: 0.5 } },
        { street: 'preflop' as const, seatName: cupBase.seats[1].name, position: 'BB' as const, text: 'BB', actionSpec: { kind: 'post_bb' as const, amountBb: 1 } },
        { street: 'preflop' as const, seatName: cupBase.seats[0].name, position: 'BTN' as const, text: 'R', actionSpec: { kind: 'raise' as const, amountBb: 2.5 } },
        { street: 'preflop' as const, seatName: cupBase.seats[1].name, position: 'BB' as const, text: 'C', actionSpec: { kind: 'call' as const, amountBb: 1.5 } },
        { street: 'flop' as const, seatName: cupBase.seats[1].name, position: 'BB' as const, text: 'X', actionSpec: { kind: 'check' as const } },
        { street: 'flop' as const, seatName: cupBase.seats[0].name, position: 'BTN' as const, text: 'B', actionSpec: { kind: 'bet' as const, amountBb: 3.5 } },
      ],
    };
    assert.deepEqual(
      trackSeatPublicRange(cupElim, cupBase.seats[0].seatIndex, true, undefined, all5Opts).weights,
      trackSeatPublicRange(cupElim, cupBase.seats[0].seatIndex, true, undefined, { multiwayAwareTracking: true }).weights
    );

    // 1. exactPotTracking alone changes raise-war river, leaves multiway flop check unchanged
    assert.notDeepEqual(
      trackSeatPublicRange(raiseWarRiver, btn.seatIndex, true, undefined, { exactPotTracking: true }).weights,
      trackSeatPublicRange(raiseWarRiver, btn.seatIndex, true).weights
    );
    assert.deepEqual(
      trackSeatPublicRange(mwFlopCheck, bb.seatIndex, true, undefined, { exactPotTracking: true }).weights,
      trackSeatPublicRange(mwFlopCheck, bb.seatIndex, true).weights
    );

    // 2. openerAwarePreflopTracking & multiwayPostflopTightening are no-ops on 2-seat HU hand
    const huTable = startNewHand(
      createTableFromConfig({ ...DEFAULT_ARENA_CONFIG, tableSize: 2, botArchetypes: ['Balanced Reg'] }),
      () => dealPrng.nextFloat()
    );
    const huBase = createPokerObservation(huTable, huTable.actingSeatIndex ?? 0);
    const huBtn = huBase.seats.find((s) => s.position === 'BTN')!;
    const huBb = huBase.seats.find((s) => s.position === 'BB')!;
    const huObs = {
      ...huBase,
      street: 'flop' as const,
      phase: 'FLOP' as typeof huBase.phase,
      boardCodes: flopCodes,
      heroCardCodes,
      actionLog: [
        { street: 'preflop' as const, seatName: huBtn.name, position: 'BTN' as const, text: 'SB', actionSpec: { kind: 'post_sb' as const, amountBb: 0.5 } },
        { street: 'preflop' as const, seatName: huBb.name, position: 'BB' as const, text: 'BB', actionSpec: { kind: 'post_bb' as const, amountBb: 1 } },
        { street: 'preflop' as const, seatName: huBtn.name, position: 'BTN' as const, text: 'R', actionSpec: { kind: 'raise' as const, amountBb: 2.5 } },
        { street: 'preflop' as const, seatName: huBb.name, position: 'BB' as const, text: 'C', actionSpec: { kind: 'call' as const, amountBb: 1.5 } },
        { street: 'flop' as const, seatName: huBb.name, position: 'BB' as const, text: 'X', actionSpec: { kind: 'check' as const } },
        { street: 'flop' as const, seatName: huBtn.name, position: 'BTN' as const, text: 'B', actionSpec: { kind: 'bet' as const, amountBb: 3.5 } },
        { street: 'flop' as const, seatName: huBb.name, position: 'BB' as const, text: 'C', actionSpec: { kind: 'call' as const, amountBb: 3.5 } },
      ],
    };
    assert.deepEqual(
      trackSeatPublicRange(huObs, huBb.seatIndex, true, undefined, { openerAwarePreflopTracking: true }).weights,
      trackSeatPublicRange(huObs, huBb.seatIndex, true).weights
    );
    assert.deepEqual(
      trackSeatPublicRange(huObs, huBtn.seatIndex, true, undefined, { multiwayPostflopTightening: true }).weights,
      trackSeatPublicRange(huObs, huBtn.seatIndex, true).weights
    );
    assert.deepEqual(
      trackSeatPublicRange(huObs, huBb.seatIndex, true, undefined, { multiwayPostflopTightening: true }).weights,
      trackSeatPublicRange(huObs, huBb.seatIndex, true).weights
    );

    // 3. passiveCheckRetention alone retains strong flop checks without changing raise-war river overbet
    assert.notDeepEqual(
      trackSeatPublicRange(mwFlopCheck, bb.seatIndex, true, undefined, { passiveCheckRetention: true }).weights,
      trackSeatPublicRange(mwFlopCheck, bb.seatIndex, true).weights
    );
    assert.deepEqual(
      trackSeatPublicRange(raiseWarRiver, btn.seatIndex, true, undefined, { passiveCheckRetention: true }).weights,
      trackSeatPublicRange(raiseWarRiver, btn.seatIndex, true).weights
    );

    // 4. callSizeRaiseTightening alone tightens raised flop call without changing flop check
    assert.notDeepEqual(
      trackSeatPublicRange(raisedFlopCall, btn.seatIndex, true, undefined, { callSizeRaiseTightening: true }).weights,
      trackSeatPublicRange(raisedFlopCall, btn.seatIndex, true).weights
    );
    assert.deepEqual(
      trackSeatPublicRange(mwFlopCheck, bb.seatIndex, true, undefined, { callSizeRaiseTightening: true }).weights,
      trackSeatPublicRange(mwFlopCheck, bb.seatIndex, true).weights
    );
  });

  it('gates sixMaxRangeTracking on dealtSeatCount > 2 for HU cash, 2-survivor Cup, and multiway spots', async () => {
    await ensureSolverAssetsLoaded();
    const policyOn = createExpertPolicy({
      id: 'exp_gate_on',
      params: { sixMaxRangeTracking: true },
    });
    const policyOff = createExpertPolicy({
      id: 'exp_gate_off',
      params: { sixMaxRangeTracking: false },
    });

    // 1. HU cash (tableSize 2): bit-identical decisions across 20+ decision points
    const dealPrng = createXoshiro256StarStar('gate-hu-cash-parity-2026');
    const dealRng = () => dealPrng.nextFloat();
    let huTable = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 2,
      botArchetypes: ['Balanced Reg'],
    });
    let checked = 0;
    let postflopChecked = 0;
    for (let h = 0; h < 25 && (checked < 30 || postflopChecked < 12); h++) {
      huTable = startNewHand(huTable, dealRng);
      let steps = 0;
      while (
        huTable.phase !== 'SHOWDOWN' &&
        huTable.phase !== 'IDLE' &&
        huTable.actingSeatIndex !== null &&
        steps < 25
      ) {
        steps++;
        const actor = huTable.actingSeatIndex;
        const obs = createPokerObservation(huTable, actor);
        const seed = `gate-hu-${h}-${steps}`;
        const r1 = createXoshiro256StarStar(seed);
        const r2 = createXoshiro256StarStar(seed);
        const origNow = performance.now;
        performance.now = () => 0;
        let dOn: ReturnType<typeof policyOn.decide>;
        let dOff: ReturnType<typeof policyOff.decide>;
        try {
          dOn = policyOn.decide(obs, { rng: () => r1.nextFloat(), speed: 'instant' });
          dOff = policyOff.decide(obs, { rng: () => r2.nextFloat(), speed: 'instant' });
        } finally {
          performance.now = origNow;
        }
        assert.deepEqual(dOn.action, dOff.action);
        assert.equal(dOn.provenance, dOff.provenance);
        assert.deepEqual(dOn.actionProbs, dOff.actionProbs);
        checked++;
        if (obs.street !== 'preflop') postflopChecked++;
        huTable = applyPlayerAction(huTable, actor, dOff.action.type, dOff.action.raiseToBb);
      }
    }
    assert.ok(checked >= 30, `Expected >=30 HU decisions checked, got ${checked}`);
    assert.ok(postflopChecked >= 12, `Expected >=12 HU postflop decisions checked, got ${postflopChecked}`);

    // 2. 2-survivor 3-seat Cup (1 seat eliminated, hasCards: false): bit-identical decisions
    const cupPrng = createXoshiro256StarStar('gate-cup-2survivor-2026');
    const cupTable = startNewHand(
      createTableFromConfig({
        ...DEFAULT_ARENA_CONFIG,
        tableSize: 3,
        botArchetypes: ['Balanced Reg', 'Tight-Aggressive'],
      }),
      () => cupPrng.nextFloat()
    );
    const cupBase = createPokerObservation(cupTable, cupTable.actingSeatIndex ?? 0);
    const riverBoard = parseCardCodes(['Ks', '9d', '4c', '2h', '7d']);
    const heroCardCodes = parseCardCodes(['Ac', 'Qd']) as unknown as readonly [number, number];
    const cupS0 = cupBase.seats[0];
    const cupS1 = cupBase.seats[1];
    const cupS2 = cupBase.seats[2];
    const cupLog: typeof cupBase.actionLog = [
      { street: 'preflop', seatName: cupS0.name, position: 'BTN', text: 'SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
      { street: 'preflop', seatName: cupS1.name, position: 'BB', text: 'BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
      { street: 'preflop', seatName: cupS0.name, position: 'BTN', text: 'R', actionSpec: { kind: 'raise', amountBb: 2.5 } },
      { street: 'preflop', seatName: cupS1.name, position: 'BB', text: 'C', actionSpec: { kind: 'call', amountBb: 1.5 } },
      { street: 'flop', seatName: cupS1.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
      { street: 'flop', seatName: cupS0.name, position: 'BTN', text: 'B', actionSpec: { kind: 'bet', amountBb: 6 } },
      { street: 'flop', seatName: cupS1.name, position: 'BB', text: 'R', actionSpec: { kind: 'raise', amountBb: 18 } },
      { street: 'flop', seatName: cupS0.name, position: 'BTN', text: 'R', actionSpec: { kind: 'raise', amountBb: 32 } },
      { street: 'flop', seatName: cupS1.name, position: 'BB', text: 'C', actionSpec: { kind: 'call', amountBb: 14 } },
      { street: 'turn', seatName: cupS1.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
      { street: 'turn', seatName: cupS0.name, position: 'BTN', text: 'X', actionSpec: { kind: 'check' } },
      { street: 'river', seatName: cupS1.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
      { street: 'river', seatName: cupS0.name, position: 'BTN', text: 'B', actionSpec: { kind: 'bet', amountBb: 110 } },
    ];
    const cup2SurvivorRiver = {
      ...cupBase,
      actingSeatIndex: cupS1.seatIndex,
      street: 'river' as const,
      phase: 'RIVER' as typeof cupBase.phase,
      boardCodes: riverBoard,
      heroCardCodes,
      potBb: 179.5,
      effectivePotOdds: {
        ...cupBase.effectivePotOdds,
        effectivePotBb: 179.5,
        effectiveToCall: 110,
      },
      seats: [
        { ...cupS0, position: 'BTN' as const, hasCards: true, folded: false, streetBetBb: 110, stackBb: 60 },
        { ...cupS1, position: 'BB' as const, hasCards: true, folded: false, streetBetBb: 0, stackBb: 170 },
        { ...cupS2, position: 'SB' as const, hasCards: false, folded: true, streetBetBb: 0, stackBb: 0 },
      ],
      actionLog: cupLog,
    };
    const origNow = performance.now;
    performance.now = () => 0;
    let cupOn: ReturnType<typeof policyOn.decide>;
    let cupOff: ReturnType<typeof policyOff.decide>;
    try {
      const r1 = createXoshiro256StarStar('gate-cup-2s');
      const r2 = createXoshiro256StarStar('gate-cup-2s');
      cupOn = policyOn.decide(cup2SurvivorRiver, { rng: () => r1.nextFloat(), speed: 'instant' });
      cupOff = policyOff.decide(cup2SurvivorRiver, { rng: () => r2.nextFloat(), speed: 'instant' });
    } finally {
      performance.now = origNow;
    }
    assert.deepEqual(cupOn.action, cupOff.action);
    assert.equal(cupOn.provenance, cupOff.provenance);
    assert.deepEqual(cupOn.actionProbs, cupOff.actionProbs);

    // 3. 3-active-player Cup (dealtSeatCount=3 > 2): sixMaxRangeTracking activates!
    // S2 calls preflop (3-way flop) and folds to the flop bet, while S0 calls a raised flop bet
    // before checking back turn and betting river — so exact pot, passive check, multiway, and
    // call-size-raise tracking all alter S0's pre-river range and the solver decision.
    const bluffCatchHero = parseCardCodes(['Kh', '8s']) as unknown as readonly [number, number];
    const cup3ActiveLog: typeof cupBase.actionLog = [
      { street: 'preflop', seatName: cupS2.name, position: 'SB', text: 'SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
      { street: 'preflop', seatName: cupS1.name, position: 'BB', text: 'BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
      { street: 'preflop', seatName: cupS0.name, position: 'BTN', text: 'R', actionSpec: { kind: 'raise', amountBb: 2.5 } },
      { street: 'preflop', seatName: cupS2.name, position: 'SB', text: 'C', actionSpec: { kind: 'call', amountBb: 2 } },
      { street: 'preflop', seatName: cupS1.name, position: 'BB', text: 'C', actionSpec: { kind: 'call', amountBb: 1.5 } },
      { street: 'flop', seatName: cupS2.name, position: 'SB', text: 'X', actionSpec: { kind: 'check' } },
      { street: 'flop', seatName: cupS1.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
      { street: 'flop', seatName: cupS0.name, position: 'BTN', text: 'B', actionSpec: { kind: 'bet', amountBb: 6 } },
      { street: 'flop', seatName: cupS2.name, position: 'SB', text: 'F', actionSpec: { kind: 'fold' } },
      { street: 'flop', seatName: cupS1.name, position: 'BB', text: 'R', actionSpec: { kind: 'raise', amountBb: 18 } },
      { street: 'flop', seatName: cupS0.name, position: 'BTN', text: 'C', actionSpec: { kind: 'call', amountBb: 12 } },
      { street: 'turn', seatName: cupS1.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
      { street: 'turn', seatName: cupS0.name, position: 'BTN', text: 'X', actionSpec: { kind: 'check' } },
      { street: 'river', seatName: cupS1.name, position: 'BB', text: 'X', actionSpec: { kind: 'check' } },
      { street: 'river', seatName: cupS0.name, position: 'BTN', text: 'B', actionSpec: { kind: 'bet', amountBb: 45 } },
    ];
    const cup3ActiveRiver = {
      ...cup2SurvivorRiver,
      heroCardCodes: bluffCatchHero,
      potBb: 88.5,
      effectivePotOdds: {
        ...cupBase.effectivePotOdds,
        effectivePotBb: 88.5,
        effectiveToCall: 45,
      },
      seats: [
        { ...cupS0, position: 'BTN' as const, hasCards: true, folded: false, streetBetBb: 45, stackBb: 120 },
        { ...cupS1, position: 'BB' as const, hasCards: true, folded: false, streetBetBb: 0, stackBb: 165 },
        { ...cupS2, position: 'SB' as const, hasCards: true, folded: true, streetBetBb: 0, stackBb: 97.5 },
      ],
      actionLog: cup3ActiveLog,
    };
    const cup2BluffCatch = {
      ...cup2SurvivorRiver,
      heroCardCodes: bluffCatchHero,
    };
    performance.now = () => 0;
    let cup2BcOn: ReturnType<typeof policyOn.decide>;
    let cup2BcOff: ReturnType<typeof policyOff.decide>;
    let cup3On: ReturnType<typeof policyOn.decide>;
    let cup3Off: ReturnType<typeof policyOff.decide>;
    try {
      const r1 = createXoshiro256StarStar('gate-cup-2bc');
      const r2 = createXoshiro256StarStar('gate-cup-2bc');
      cup2BcOn = policyOn.decide(cup2BluffCatch, { rng: () => r1.nextFloat(), speed: 'instant' });
      cup2BcOff = policyOff.decide(cup2BluffCatch, { rng: () => r2.nextFloat(), speed: 'instant' });
      const r3 = createXoshiro256StarStar('gate-cup-3a');
      const r4 = createXoshiro256StarStar('gate-cup-3a');
      cup3On = policyOn.decide(cup3ActiveRiver, { rng: () => r3.nextFloat(), speed: 'instant' });
      cup3Off = policyOff.decide(cup3ActiveRiver, { rng: () => r4.nextFloat(), speed: 'instant' });
    } finally {
      performance.now = origNow;
    }
    assert.deepEqual(cup2BcOn.actionProbs, cup2BcOff.actionProbs);
    assert.ok(
      JSON.stringify(cup3On.actionProbs) !== JSON.stringify(cup3Off.actionProbs) ||
        JSON.stringify(cup3On.action) !== JSON.stringify(cup3Off.action),
      'Expected dealtSeatCount=3 (3-active Cup) to activate sixMaxRangeTracking'
    );
  });

  it('validates/clamps/clones Track 3 Stage 2 flags and keeps scalePostflopBluffFloor opt-in', () => {
    assert.equal(DEFAULT_EXPERT_PARAMS.stratifiedFlopContinuing, true);
    assert.equal(DEFAULT_EXPERT_PARAMS.stratifiedTurnContinuing, true);
    assert.equal(DEFAULT_EXPERT_PARAMS.scalePostflopBluffFloor, undefined);
    assert.equal(DEFAULT_EXPERT_PARAMS.flopRaiseCallEqrPenalty, 0.18);
    assert.equal(DEFAULT_EXPERT_PARAMS.turnCounterRaiseRisk, 0.6);
    assert.equal(DEFAULT_EXPERT_PARAMS.realisticSmallBetFoldCap, true);
    assert.equal(DEFAULT_EXPERT_PARAMS.dynamicTableSize, true);
    assert.equal(DEFAULT_EXPERT_PARAMS.shortStackPreflopEngine, true);
    assert.equal(DEFAULT_EXPERT_PARAMS.sizingAwareBetTracking, true);
    assert.equal(DEFAULT_EXPERT_PARAMS.multiwayPostflopV2, true);

    const omitted = validateAndClampExpertParams({});
    assert.equal(omitted.stratifiedFlopContinuing, true);
    assert.equal(omitted.stratifiedTurnContinuing, true);
    assert.equal(omitted.scalePostflopBluffFloor, undefined);
    assert.equal(omitted.flopRaiseCallEqrPenalty, 0.18);

    const high = validateAndClampExpertParams({
      stratifiedFlopContinuing: true,
      stratifiedTurnContinuing: false,
      scalePostflopBluffFloor: true,
      flopRaiseCallEqrPenalty: 0.9,
    });
    assert.equal(high.stratifiedFlopContinuing, true);
    assert.equal(high.stratifiedTurnContinuing, false);
    assert.equal(high.scalePostflopBluffFloor, true);
    assert.equal(high.flopRaiseCallEqrPenalty, 0.5);

    const low = validateAndClampExpertParams({ flopRaiseCallEqrPenalty: -0.25 });
    assert.equal(low.flopRaiseCallEqrPenalty, 0);

    const cloned = cloneExpertParams(high);
    assert.equal(cloned.stratifiedFlopContinuing, true);
    assert.equal(cloned.stratifiedTurnContinuing, false);
    assert.equal(cloned.scalePostflopBluffFloor, true);
    assert.equal(cloned.flopRaiseCallEqrPenalty, 0.5);

    // Verify legacy expert-v1.0.2 restoration via applyLegacyVersionDefaults
    const v102Raw = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'ai-tuning/hall_of_fame/expert-v1.0.2.json'), 'utf8')
    ) as { params: Partial<typeof DEFAULT_EXPERT_PARAMS> };
    const restored = applyLegacyVersionDefaults('expert-v1.0.2', v102Raw.params);
    assert.equal(restored.stratifiedFlopContinuing, false);
    assert.equal(restored.stratifiedTurnContinuing, false);
    assert.equal(restored.flopRaiseCallEqrPenalty, 0);
    assert.equal(restored.turnCounterRaiseRisk, 0);
    assert.equal(restored.realisticSmallBetFoldCap, false);

    // Verify legacy expert-v1.0.4 restoration via applyLegacyVersionDefaults
    const v104Raw = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'ai-tuning/hall_of_fame/expert-v1.0.4.json'), 'utf8')
    ) as { params: Partial<typeof DEFAULT_EXPERT_PARAMS> };
    const restoredV104 = applyLegacyVersionDefaults('expert-v1.0.4', v104Raw.params);
    assert.equal(restoredV104.nativeMultiwayPostflop, false);
    assert.equal(restoredV104.sizingAwareBetTracking, false);
    assert.equal(restoredV104.multiwayPostflopV2, false);

    // Verify legacy expert-v1.0.5 restoration via applyLegacyVersionDefaults
    const v105Raw = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'ai-tuning/hall_of_fame/expert-v1.0.5.json'), 'utf8')
    ) as { params: Partial<typeof DEFAULT_EXPERT_PARAMS> };
    const restoredV105 = applyLegacyVersionDefaults('expert-v1.0.5', v105Raw.params);
    assert.equal(restoredV105.nativeMultiwayPostflop, true);
    assert.equal(restoredV105.sizingAwareBetTracking, false);
    assert.equal(restoredV105.multiwayPostflopV2, false);
  });

  it('scalePostflopBluffFloor strictly lowers air weight share on flop c-bet and check-raise', () => {
    const dealPrng = createXoshiro256StarStar('scale-bluff-floor-test');
    let table = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 2,
      botArchetypes: ['Balanced Reg'],
    });
    table = startNewHand(table, () => dealPrng.nextFloat());
    // BTN raises 2.25, BB calls -> flop
    table = applyPlayerAction(table, table.actingSeatIndex!, 'raise', 2.25);
    table = applyPlayerAction(table, table.actingSeatIndex!, 'call');
    // BB checks, BTN c-bets 2.25
    table = applyPlayerAction(table, table.actingSeatIndex!, 'check');
    table = applyPlayerAction(table, table.actingSeatIndex!, 'raise', 2.25);
    const obsCb = createPokerObservation(table, table.actingSeatIndex!);
    const oppCb = obsCb.seats.find((s) => s.seatIndex !== obsCb.actingSeatIndex)!.seatIndex;

    const airShare = (obs: typeof obsCb, oppIdx: number, scaleFloor: boolean) => {
      const r = trackSeatPublicRange(obs, oppIdx, true, undefined, {
        massCalibratedBluffs: true,
        postflopBluffScale: 0.35,
        scalePostflopBluffFloor: scaleFloor,
      });
      let air = 0;
      let total = 0;
      for (let i = 0; i < r.weights.length; i++) {
        const w = r.weights[i];
        if (w <= 0) continue;
        const c = ALL_COMBOS[i];
        const s = evaluateComboBoardStrength(c.c0, c.c1, obs.boardCodes).strength;
        total += w;
        if (s < 0.26) air += w;
      }
      return total > 0 ? air / total : 0;
    };

    const cbUnscaled = airShare(obsCb, oppCb, false);
    const cbScaled = airShare(obsCb, oppCb, true);
    assert.ok(
      cbScaled < cbUnscaled,
      `Expected c-bet air share with scalePostflopBluffFloor (${cbScaled.toFixed(4)}) < unscaled (${cbUnscaled.toFixed(4)})`
    );

    // BB check-raises to 7.5 -> BTN faces check-raise
    table = applyPlayerAction(table, table.actingSeatIndex!, 'raise', 7.5);
    const obsXr = createPokerObservation(table, table.actingSeatIndex!);
    const oppXr = obsXr.seats.find((s) => s.seatIndex !== obsXr.actingSeatIndex)!.seatIndex;
    const xrUnscaled = airShare(obsXr, oppXr, false);
    const xrScaled = airShare(obsXr, oppXr, true);
    assert.ok(
      xrScaled < xrUnscaled,
      `Expected check-raise air share with scalePostflopBluffFloor (${xrScaled.toFixed(4)}) < unscaled (${xrUnscaled.toFixed(4)})`
    );
  });

  it('flopRaiseCallEqrPenalty lowers call EV facing a flop raise while leaving single c-bet identical', async () => {
    await ensureSolverAssetsLoaded();
    const policyBase = createExpertPolicy({
      params: { ...DEFAULT_EXPERT_PARAMS, flopRaiseCallEqrPenalty: 0 },
      version: 'test-base',
    });
    const policyPen = createExpertPolicy({
      params: { ...DEFAULT_EXPERT_PARAMS, flopRaiseCallEqrPenalty: 0.25 },
      version: 'test-pen',
    });

    const dealPrng = createXoshiro256StarStar('flop-raise-pen-test');
    let table = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 2,
      botArchetypes: ['Balanced Reg'],
    });
    table = startNewHand(table, () => dealPrng.nextFloat());
    table = applyPlayerAction(table, table.actingSeatIndex!, 'raise', 2.25);
    table = applyPlayerAction(table, table.actingSeatIndex!, 'call');
    table = applyPlayerAction(table, table.actingSeatIndex!, 'check');
    table = applyPlayerAction(table, table.actingSeatIndex!, 'raise', 2.25);
    const obsCb = createPokerObservation(table, table.actingSeatIndex!);

    const origNow = performance.now;
    performance.now = () => 0;
    try {
      const cbBase = policyBase.decide(obsCb, { rng: () => 0.5, speed: 'instant' });
      const cbPen = policyPen.decide(obsCb, { rng: () => 0.5, speed: 'instant' });
      assert.deepEqual(cbPen.evByAction, cbBase.evByAction);
      assert.deepEqual(cbPen.actionProbs, cbBase.actionProbs);

      table = applyPlayerAction(table, table.actingSeatIndex!, 'raise', 7.5);
      const obsXr = createPokerObservation(table, table.actingSeatIndex!);
      const xrBase = policyBase.decide(obsXr, { rng: () => 0.5, speed: 'instant' });
      const xrPen = policyPen.decide(obsXr, { rng: () => 0.5, speed: 'instant' });
      assert.ok(
        xrBase.evByAction?.call !== undefined &&
          xrPen.evByAction?.call !== undefined &&
          xrPen.evByAction.call < xrBase.evByAction.call,
        `Expected call EV facing XR with penalty (${xrPen.evByAction?.call}) < base (${xrBase.evByAction?.call})`
      );
    } finally {
      performance.now = origNow;
    }
  });
});
