import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createXoshiro256StarStar } from '../domain/prng';
import { createDeck, shuffleDeck } from '../poker/evaluator';
import {
  applyPlayerAction,
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  startNewHand,
  type PokerTableState,
} from '../poker/tableEngine';
import { createBaselinePolicy } from './baselinePolicy';
import { runHeadlessBenchmark } from './benchmark';
import { createPokerObservation, isActionLegal } from './observation';
import {
  ALL_COMBOS,
  estimateFoldAndContinuingRange,
  rangeToWeightedCombos,
  trackOpponentRanges,
} from './rangeTracker';
import { createSharpPolicy } from './sharpPolicy';

describe('AI Milestone 2: Weighted Range Tracker & Smoothing Guarantees', () => {
  it('applies exact card removal and maintains non-empty smoothed ranges across erratic lines', () => {
    const prng = createXoshiro256StarStar('m2-range-tracker');
    const rng = () => prng.nextFloat();
    let table = startNewHand(
      createTableFromConfig({
        ...DEFAULT_ARENA_CONFIG,
        tableSize: 6,
      }),
      rng
    );

    // Advance several actions into postflop if possible
    const sharp = createSharpPolicy();
    let steps = 0;
    while (
      table.phase !== 'SHOWDOWN' &&
      table.actingSeatIndex !== null &&
      steps < 25
    ) {
      steps++;
      const actor = table.actingSeatIndex;
      const obs = createPokerObservation(table, actor);
      const ranges = trackOpponentRanges(obs);

      const blocked = new Set<number>([...obs.heroCardCodes, ...obs.boardCodes]);
      for (const [, r] of ranges) {
        assert.ok(r.activeCombos > 0, 'Tracked range must never collapse to 0 combos');
        assert.ok(r.totalWeight > 0, 'Tracked range totalWeight must be positive');
        for (let i = 0; i < ALL_COMBOS.length; i++) {
          const c = ALL_COMBOS[i];
          if (blocked.has(c.c0) || blocked.has(c.c1)) {
            assert.equal(r.weights[i], 0, 'Blocked combo must have weight 0');
          }
        }
        const weighted = rangeToWeightedCombos(r, 120);
        assert.ok(weighted.length > 0);
        if (obs.boardCodes.length >= 3) {
          const cont = estimateFoldAndContinuingRange(r, obs.boardCodes, obs.potBb * 0.66, obs.potBb);
          assert.ok(cont.foldProb >= 0.05 && cont.foldProb <= 0.8);
          assert.ok(cont.continuingCombos.length >= 12);
        }
      }

      const d = sharp.decide(obs, { rng });
      assert.equal(isActionLegal(d.action, obs.legalActions), true);
      table = applyPlayerAction(table, actor, d.action.type, d.action.raiseToBb);
    }
  });

  it('guarantees hidden-card invariance for SharpPolicy across 60+ multi-street spots', () => {
    const prng = createXoshiro256StarStar('m2-sharp-invariance');
    const rng = () => prng.nextFloat();
    const sharp = createSharpPolicy();

    let checked = 0;
    let table = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 6,
    });

    for (let hand = 0; hand < 25 && checked < 60; hand++) {
      table = startNewHand(table, rng);
      let step = 0;
      while (
        table.phase !== 'SHOWDOWN' &&
        table.actingSeatIndex !== null &&
        step < 30 &&
        checked < 60
      ) {
        step++;
        const actor = table.actingSeatIndex;
        const obsOrig = createPokerObservation(table, actor);

        const used = new Set<string>([
          ...table.board.map((c) => `${c.rank}${c.suit}`),
          ...(table.seats[actor].cards ?? []).map((c) => `${c.rank}${c.suit}`),
        ]);
        const rem = shuffleDeck(
          createDeck().filter((c) => !used.has(`${c.rank}${c.suit}`)),
          rng
        );
        let cursor = 0;
        const mutated: PokerTableState = {
          ...table,
          seats: table.seats.map((s) =>
            s.seatIndex === actor || !s.cards
              ? s
              : { ...s, cards: [rem[cursor++], rem[cursor++]] }
          ),
          deck: rem.slice(cursor),
        };
        const obsMut = createPokerObservation(mutated, actor);

        const seed = `sharp-inv-${hand}-${step}`;
        const r1 = createXoshiro256StarStar(seed);
        const r2 = createXoshiro256StarStar(seed);
        const d1 = sharp.decide(obsOrig, { rng: () => r1.nextFloat(), speed: 'fast' });
        const d2 = sharp.decide(obsMut, { rng: () => r2.nextFloat(), speed: 'fast' });

        assert.deepEqual(d1.action, d2.action, `Sharp leaked hidden card at hand ${hand} step ${step}`);
        checked++;
        table = applyPlayerAction(table, actor, d1.action.type, d1.action.raiseToBb);
      }
    }
    assert.ok(checked >= 60);
  });

  it('maintains 0% illegal actions, 0 chip failures, and fast p95 latency in Sharp vs Baseline benchmark', () => {
    const sharp = createSharpPolicy();
    const baseline = createBaselinePolicy('balanced');
    const report = runHeadlessBenchmark({
      mode: 'hu_100bb',
      candidate: sharp,
      opponent: baseline,
      dealSets: 40,
      seed: 'm2-unit-smoke-hu',
    });
    assert.equal(report.illegalActionCount, 0);
    assert.equal(report.chipConservationFailures, 0);
    assert.ok(report.latencyP95Ms <= 120, `p95 latency too high: ${report.latencyP95Ms}ms`);
  });
});
