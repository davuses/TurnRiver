import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseCardCodes } from '../domain/cards';
import { createXoshiro256StarStar } from '../domain/prng';
import { createDeck, shuffleDeck } from '../poker/evaluator';
import {
  applyPlayerAction,
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  startNewHand,
  type PokerTableState,
} from '../poker/tableEngine';
import { createExpertPolicy } from './expertPolicy';
import { createPokerObservation, isActionLegal } from './observation';
import { ALL_COMBOS } from './rangeTracker';
import { solveRiverSubgameDCFR } from './riverDcfrSolver';
import { ensureSolverAssetsLoaded } from './solverAssets';

function buildRangeSlice(
  board: readonly number[],
  minStrength: number,
  maxCombos: number
) {
  const bSet = new Set(board);
  return ALL_COMBOS.filter(
    (c) => !bSet.has(c.c0) && !bSet.has(c.c1) && c.preflopStrength >= minStrength
  )
    .slice(0, maxCombos)
    .map((c) => ({ cards: [c.c0, c.c1] as const, weight: 1 }));
}

describe('AI Milestone 3: Live HU River DCFR Exploitability Gate (< 1.0% pot)', () => {
  it('converges below 1.0% pot exploitability across 4 benchmark river spots within 250ms', () => {
    const spots = [
      {
        name: 'dry_oop_first',
        board: parseCardCodes(['Ks', '9d', '4c', '2s', '7h']) as [number, number, number, number, number],
        potBb: 18,
        stackBb: 45,
        facingBetBb: 0,
        rootPlayer: 0 as const,
      },
      {
        name: 'flush_ip_facing_bet',
        board: parseCardCodes(['Ah', 'Qh', '8h', '3c', 'Td']) as [number, number, number, number, number],
        potBb: 26,
        stackBb: 55,
        facingBetBb: 14,
        rootPlayer: 1 as const,
      },
      {
        name: 'paired_board_polarized',
        board: parseCardCodes(['Jc', 'Jd', '6s', '2h', '9c']) as [number, number, number, number, number],
        potBb: 32,
        stackBb: 40,
        facingBetBb: 0,
        rootPlayer: 1 as const,
      },
      {
        name: 'short_stack_cup_river',
        board: parseCardCodes(['Ts', '8s', '5d', '4c', 'Kd']) as [number, number, number, number, number],
        potBb: 14,
        stackBb: 16,
        facingBetBb: 6,
        rootPlayer: 0 as const,
      },
    ];

    for (const spot of spots) {
      const oop = buildRangeSlice(spot.board, 0.58, 48);
      const ip = buildRangeSlice(spot.board, 0.52, 48);
      const solved = solveRiverSubgameDCFR({
        boardCodes: spot.board,
        potBb: spot.potBb,
        effectiveStackBb: spot.stackBb,
        facingBetBb: spot.facingBetBb,
        rootPlayer: spot.rootPlayer,
        oopRange: oop,
        ipRange: ip,
        betFractions: [0.5, 1.0],
        maxIterations: 150,
        timeBudgetMs: 220,
      });

      assert.ok(
        solved.exploitabilityPctPot < 1.0,
        `${spot.name}: exploitability ${solved.exploitabilityPctPot}% >= 1.0%`
      );
      assert.ok(
        solved.elapsedMs <= 250,
        `${spot.name}: elapsed ${solved.elapsedMs}ms > 250ms`
      );
      assert.ok(solved.rootActions.length >= 2);
    }
  });
});

describe('AI Milestone 3: Offline GTO Assets, Provenance & Hidden-Card Invariance', () => {
  it('loads multi-stack GTO preflop tables (10/15/25/50/100 BB) and 24 flop textures cleanly', async () => {
    const assets = await ensureSolverAssetsLoaded();
    assert.ok(assets !== null, 'Solver assets must load cleanly');
    if (!assets) throw new Error('Solver assets missing');
    assert.deepEqual(assets.preflop.stackBuckets, [10, 15, 25, 50, 100]);
    assert.equal(assets.flop.textureCount, 24);

    for (const s of ['10', '15', '25', '50', '100']) {
      const stackTables: Record<string, Record<string, readonly [number, number, number]>> | undefined =
        assets.preflop.stacks[s];
      assert.ok(stackTables !== undefined, `Missing stack bucket ${s}`);
      if (!stackTables) throw new Error(`Missing stack bucket ${s}`);
      assert.ok(stackTables['hu_btn_rfi'], `Missing hu_btn_rfi for ${s}BB`);
      assert.ok(stackTables['6m_btn_rfi'], `Missing 6m_btn_rfi for ${s}BB`);
      assert.equal(Object.keys(stackTables['hu_btn_rfi']).length, 169);

      // Sanity checks: AA raises/jams, 72o folds vs 4-bet at 100BB
      assert.ok(stackTables['hu_btn_rfi']['AA'][0] >= 90);
      if (s === '100') {
        assert.equal(stackTables['hu_bb_vs_4bet']['72o'][2], 100);
        assert.equal(stackTables['hu_btn_vs_3bet']['72o'][2], 100);
      }
    }
  });

  it('guarantees hidden-card invariance and legal actions for ExpertPolicy across 40+ multi-street spots', async () => {
    await ensureSolverAssetsLoaded();
    const prng = createXoshiro256StarStar('m3-expert-invariance');
    const rng = () => prng.nextFloat();
    const expert = createExpertPolicy();

    let checked = 0;
    const seenProvenances = new Set<string>();
    let table = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 2,
      botArchetypes: ['Balanced Reg'],
    });

    for (let hand = 0; hand < 25 && checked < 45; hand++) {
      table = startNewHand(table, rng);
      let step = 0;
      while (
        table.phase !== 'SHOWDOWN' &&
        table.actingSeatIndex !== null &&
        step < 25 &&
        checked < 45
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

        const seed = `exp-inv-${hand}-${step}`;
        const r1 = createXoshiro256StarStar(seed);
        const r2 = createXoshiro256StarStar(seed);
        const d1 = expert.decide(obsOrig, { rng: () => r1.nextFloat(), speed: 'fast' });
        const d2 = expert.decide(obsMut, { rng: () => r2.nextFloat(), speed: 'fast' });

        assert.equal(isActionLegal(d1.action, obsOrig.legalActions), true);
        assert.deepEqual(
          d1.action,
          d2.action,
          `Expert leaked hidden card at hand ${hand} step ${step}`
        );
        seenProvenances.add(d1.provenance);
        checked++;
        table = applyPlayerAction(table, actor, d1.action.type, d1.action.raiseToBb);
      }
    }

    assert.ok(checked >= 45);
    assert.ok(seenProvenances.has('preflop_gto_table'));
  });
});
