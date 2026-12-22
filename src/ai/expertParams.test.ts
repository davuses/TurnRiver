import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseCardCodes } from '../domain/cards';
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
import { ensureSolverAssetsLoaded } from './solverAssets';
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

    assert.equal(defPolicy.version, 'expert-v1.0.0');
    assert.equal(explicitPolicy.version, 'expert-v1.0.0');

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

    const self = runHeadlessBenchmark({
      mode: 'hu_100bb',
      candidate: policyA,
      opponent: policyB,
      dealSets: 12,
      seed: 'crn-zero-strat-2026',
      speed: 'instant',
    });
    assert.equal(self.illegalActionCount, 0);
    assert.equal(self.chipConservationFailures, 0);
    assert.ok(Math.abs(self.bbPer100) < 1e-6, `Expected bbPer100 == 0, got ${self.bbPer100}`);
    assert.ok(self.ci95HalfWidthBbPer100 < 1e-6, `Expected CI95 == 0, got ${self.ci95HalfWidthBbPer100}`);
    assert.ok(Math.abs(self.evBbPer100) < 1e-6, `Expected evBbPer100 == 0, got ${self.evBbPer100}`);
    assert.ok(self.evCi95HalfWidthBbPer100 < 1e-6, `Expected EV CI95 == 0, got ${self.evCi95HalfWidthBbPer100}`);
  });

  it('preserves optional per-street stratification overrides and clamps postflopBluffScale', () => {
    const def = validateAndClampExpertParams({});
    assert.equal('stratifiedFlopEv' in def, false);
    assert.equal('stratifiedTurnEv' in def, false);
    assert.equal('postflopBluffScale' in def, false);

    const custom = validateAndClampExpertParams({
      stratifiedFlopEv: true,
      stratifiedTurnEv: false,
      postflopBluffScale: 0.55,
    });
    assert.equal(custom.stratifiedFlopEv, true);
    assert.equal(custom.stratifiedTurnEv, false);
    assert.equal(custom.postflopBluffScale, 0.55);

    assert.equal(validateAndClampExpertParams({ postflopBluffScale: 0.05 }).postflopBluffScale, 0.25);
    assert.equal(validateAndClampExpertParams({ postflopBluffScale: 3.5 }).postflopBluffScale, 1.5);
    assert.equal('postflopBluffScale' in validateAndClampExpertParams({ postflopBluffScale: Number.NaN }), false);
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

  it('preserves and clamps optional turn/range-tracker knobs while omitting them by default', () => {
    const def = validateAndClampExpertParams({});
    assert.equal('massCalibratedBluffs' in def, false);
    assert.equal('realisticSmallBetFoldCap' in def, false);
    assert.equal('turnCounterRaiseRisk' in def, false);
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
      'turnCounterRaiseRisk' in validateAndClampExpertParams({ turnCounterRaiseRisk: Number.NaN }),
      false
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
});
