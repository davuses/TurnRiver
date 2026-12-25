import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseCardCodes, type CardCode } from '../domain/cards';
import { computeEquity, type WeightedCombo } from '../domain/equity';
import { createXoshiro256StarStar } from '../domain/prng';
import { createDeck, shuffleDeck } from '../poker/evaluator';
import {
  applyPlayerAction,
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  startNewHand,
  type PokerTableState,
  type SeatHudStats,
} from '../poker/tableEngine';
import type { Card, Rank, Suit } from '../poker/types';
import { runHeadlessBenchmark } from './benchmark';
import { holeCardsToCodes } from './cardBridge';
import { DEFAULT_EXPERT_PARAMS } from './expertParams';
import { createExpertPolicy } from './expertPolicy';
import {
  computeExactRiverMultiwayEquity,
  decideExpertMultiwayPostflop,
} from './multiwayPostflop';
import { createPokerObservation, isActionLegal } from './observation';
import { ALL_COMBOS } from './rangeTracker';
import { ensureSolverAssetsLoaded } from './solverAssets';
import type { ObservedSeat, PokerObservation } from './types';

function makeCard(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

const DEFAULT_HUD: SeatHudStats = {
  handsDealt: 20,
  vpipHands: 6,
  pfrHands: 5,
  threeBetOpps: 4,
  threeBetHands: 1,
  sawFlopHands: 5,
  wtsdHands: 2,
  cbetOpps: 3,
  cbetHands: 2,
  foldToCbetOpps: 2,
  foldToCbetHands: 1,
  postflopAggActs: 3,
  postflopCalls: 3,
  handsWon: 6,
};

function makeComboSlice(
  blocked: readonly CardCode[],
  startOffset: number,
  count: number,
  weightsPattern: readonly number[]
): WeightedCombo[] {
  const bSet = new Set(blocked);
  const out: WeightedCombo[] = [];
  let seen = 0;
  for (let i = 0; i < ALL_COMBOS.length && out.length < count; i++) {
    const c = ALL_COMBOS[i];
    if (bSet.has(c.c0) || bSet.has(c.c1)) continue;
    if (seen < startOffset) {
      seen++;
      continue;
    }
    const w = weightsPattern[out.length % weightsPattern.length];
    out.push({ cards: [c.c0, c.c1], weight: w });
    seen++;
  }
  return out;
}

function makeSeat(
  overrides: Partial<ObservedSeat> & Pick<ObservedSeat, 'seatIndex' | 'position'>
): ObservedSeat {
  return {
    name: `Seat${overrides.seatIndex}`,
    isHero: false,
    archetype: 'Balanced Reg',
    stackBb: 80,
    streetBetBb: 0,
    totalInvestedBb: 10,
    hasCards: true,
    folded: false,
    allIn: false,
    actedThisStreet: false,
    lastActionText: '',
    didVpipThisHand: true,
    didPfrThisHand: false,
    didThreeBetThisHand: false,
    hadThreeBetOppThisHand: false,
    didSawFlopThisHand: true,
    hadCbetOppThisHand: false,
    hadFoldToCbetOppThisHand: false,
    stats: { ...DEFAULT_HUD },
    ...overrides,
  };
}

describe('Native Multiway Postflop Foundation', () => {
  it('matches computeEquity(mode="exact") within 1e-6 on 3-way and 4-way river spots including ties and blockers', () => {
    const board = parseCardCodes(['Ah', 'Kd', 'Qd', 'Jc', '2s']) as [
      CardCode,
      CardCode,
      CardCode,
      CardCode,
      CardCode,
    ];
    const hero = parseCardCodes(['Ts', '9c']) as [CardCode, CardCode];
    const blocked = [...board, ...hero];

    const opp0_3w = [
      ...makeComboSlice(blocked, 0, 12, [1, 0.4, 1.7]),
      { cards: parseCardCodes(['Th', '8h']) as [CardCode, CardCode], weight: 1.5 },
      { cards: parseCardCodes(['Td', '7d']) as [CardCode, CardCode], weight: 0.8 },
    ];
    const opp1_3w = [
      ...makeComboSlice(blocked, 8, 12, [0.5, 1.2, 0.9]),
      { cards: parseCardCodes(['Tc', '6c']) as [CardCode, CardCode], weight: 1.1 },
      { cards: parseCardCodes(['9d', '8d']) as [CardCode, CardCode], weight: 0.6 },
    ];

    const exact3 = computeEquity({
      players: [
        { id: 'hero', kind: 'hand', cards: hero },
        { id: 'o0', kind: 'range', combos: opp0_3w },
        { id: 'o1', kind: 'range', combos: opp1_3w },
      ],
      board,
      mode: 'exact',
    }).players[0].equity;
    const fast3 = computeExactRiverMultiwayEquity(hero, [opp0_3w, opp1_3w], board, 't-3w');
    assert.ok(
      Math.abs(fast3 - exact3) < 1e-6,
      `3-way river mismatch: fast=${fast3} exact=${exact3}`
    );

    const opp0_4w = [
      ...makeComboSlice(blocked, 0, 8, [1.0, 0.6]),
      { cards: parseCardCodes(['Th', '8h']) as [CardCode, CardCode], weight: 1.2 },
    ];
    const opp1_4w = [
      ...makeComboSlice(blocked, 4, 8, [0.7, 1.3]),
      { cards: parseCardCodes(['Tc', '6c']) as [CardCode, CardCode], weight: 0.9 },
    ];
    const opp2_4w = [
      ...makeComboSlice(blocked, 2, 8, [1.1, 0.5]),
      { cards: parseCardCodes(['Td', '7d']) as [CardCode, CardCode], weight: 0.8 },
    ];

    const exact4 = computeEquity({
      players: [
        { id: 'hero', kind: 'hand', cards: hero },
        { id: 'o0', kind: 'range', combos: opp0_4w },
        { id: 'o1', kind: 'range', combos: opp1_4w },
        { id: 'o2', kind: 'range', combos: opp2_4w },
      ],
      board,
      mode: 'exact',
    }).players[0].equity;
    const fast4 = computeExactRiverMultiwayEquity(
      hero,
      [opp0_4w, opp1_4w, opp2_4w],
      board,
      't-4w'
    );
    assert.ok(
      Math.abs(fast4 - exact4) < 1e-6,
      `4-way river mismatch: fast=${fast4} exact=${exact4}`
    );
  });

  it('checks river air, value-bets nuts, and checks/calls with no live opps in a dry side pot', async () => {
    await ensureSolverAssetsLoaded();
    const board: Card[] = [
      makeCard('A', 's'),
      makeCard('K', 'd'),
      makeCard('Q', 'c'),
      makeCard('8', 'h'),
      makeCard('4', 'd'),
    ];
    const boardCodes = parseCardCodes(['As', 'Kd', 'Qc', '8h', '4d']);
    const airHero: [Card, Card] = [makeCard('3', 's'), makeCard('2', 'c')];
    const valueHero: [Card, Card] = [makeCard('J', 's'), makeCard('T', 'h')];

    const buildDrySidePotObs = (
      heroCards: [Card, Card],
      bbAllIn = false
    ): PokerObservation => ({
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 3, arenaFormat: 'cash' },
      handNumber: 1,
      phase: 'RIVER',
      street: 'river',
      buttonSeatIndex: 0,
      actingSeatIndex: 0,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: false,
      potBb: 30,
      currentBetBb: 0,
      minRaiseBb: 1,
      lastFullRaiseIncrementBb: 1,
      callOnlySeatIndices: [],
      heroCards,
      heroCardCodes: holeCardsToCodes(heroCards),
      board,
      boardCodes,
      seats: [
        makeSeat({ seatIndex: 0, position: 'BTN', isHero: true, stackBb: 60, totalInvestedBb: 10 }),
        makeSeat({
          seatIndex: 1,
          position: 'SB',
          allIn: true,
          stackBb: 0,
          totalInvestedBb: 10,
          actedThisStreet: true,
        }),
        makeSeat({
          seatIndex: 2,
          position: 'BB',
          allIn: bbAllIn,
          stackBb: bbAllIn ? 0 : 60,
          totalInvestedBb: 10,
          actedThisStreet: true,
        }),
      ],
      actionLog: [
        {
          street: 'river',
          seatName: 'Seat2',
          isHero: false,
          position: 'BB',
          text: 'Checks',
          actionSpec: { kind: 'check' },
        },
      ],
      legalActions: {
        callAmountBb: 0,
        canCheck: true,
        canFold: false,
        canBetOrRaise: !bbAllIn,
        isBet: true,
        minTotalBetBb: 1,
        maxTotalBetBb: bbAllIn ? 0 : 60,
      },
      effectivePotOdds: { effectivePotBb: 30, effectiveToCall: 0, reqEq: 0 },
    });

    const params = { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true };
    const ctx = { rng: () => 0.5, speed: 'normal' as const, timeBudgetMs: 200, allowAdaptation: false };

    const decAir = decideExpertMultiwayPostflop({
      obs: buildDrySidePotObs(airHero),
      ctx,
      params,
      policyVersion: 'test',
    });
    assert.equal(decAir.provenance, 'multiway_native_ev');
    assert.equal(
      decAir.action.type,
      'check',
      `Expected check with river air in dry side pot, got ${decAir.action.type}`
    );

    const decVal = decideExpertMultiwayPostflop({
      obs: buildDrySidePotObs(valueHero),
      ctx,
      params,
      policyVersion: 'test',
    });
    assert.equal(decVal.provenance, 'multiway_native_ev');
    assert.equal(
      decVal.action.type,
      'raise',
      `Expected value bet with nuts in dry side pot, got ${decVal.action.type}`
    );

    const decNoLive = decideExpertMultiwayPostflop({
      obs: buildDrySidePotObs(valueHero, true),
      ctx,
      params,
      policyVersion: 'test',
    });
    assert.equal(decNoLive.provenance, 'multiway_native_ev');
    assert.equal(decNoLive.action.type, 'check');
  });

  it('splits main pot and side pot accurately when hero faces an overbet after a short all-in', async () => {
    await ensureSolverAssetsLoaded();
    const board: Card[] = [
      makeCard('A', 's'),
      makeCard('K', 'd'),
      makeCard('7', 'c'),
      makeCard('4', 'h'),
      makeCard('2', 's'),
    ];
    const boardCodes = parseCardCodes(['As', 'Kd', '7c', '4h', '2s']);
    const heroCards: [Card, Card] = [makeCard('A', 'h'), makeCard('K', 'c')];

    // SB is all-in for 15bb total (5bb short-stack shove on river).
    // BB raises to 25bb total (15bb on river into 35bb pot before raise).
    // Hero has 10bb invested so far, facing 25bb to call:
    //   heroToMain = 5bb (up to allInCap=15), heroToSide = 20bb (above allInCap=15).
    const obs: PokerObservation = {
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 3, arenaFormat: 'cash' },
      handNumber: 9,
      phase: 'RIVER',
      street: 'river',
      buttonSeatIndex: 0,
      actingSeatIndex: 0,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: false,
      potBb: 60, // 10 (hero) + 15 (SB all-in) + 35 (BB)
      currentBetBb: 25,
      minRaiseBb: 50,
      lastFullRaiseIncrementBb: 25,
      callOnlySeatIndices: [],
      heroCards,
      heroCardCodes: holeCardsToCodes(heroCards),
      board,
      boardCodes,
      seats: [
        makeSeat({
          seatIndex: 0,
          position: 'BTN',
          isHero: true,
          stackBb: 70,
          streetBetBb: 0,
          totalInvestedBb: 10,
        }),
        makeSeat({
          seatIndex: 1,
          position: 'SB',
          allIn: true,
          stackBb: 0,
          streetBetBb: 5,
          totalInvestedBb: 15,
          actedThisStreet: true,
        }),
        makeSeat({
          seatIndex: 2,
          position: 'BB',
          stackBb: 45,
          streetBetBb: 25,
          totalInvestedBb: 35,
          actedThisStreet: true,
        }),
      ],
      actionLog: [
        {
          street: 'river',
          seatName: 'Seat1',
          isHero: false,
          position: 'SB',
          text: 'Bets 5bb',
          actionSpec: { kind: 'bet', amountBb: 5 },
        },
        {
          street: 'river',
          seatName: 'Seat2',
          isHero: false,
          position: 'BB',
          text: 'Raises to 25bb',
          actionSpec: { kind: 'raise', amountBb: 25 },
        },
      ],
      legalActions: {
        callAmountBb: 25,
        canCheck: false,
        canFold: true,
        canBetOrRaise: true,
        isBet: false,
        minTotalBetBb: 50,
        maxTotalBetBb: 70,
      },
      effectivePotOdds: { effectivePotBb: 60, effectiveToCall: 25, reqEq: 25 / 85 },
    };

    const ctx = { rng: () => 0.5, speed: 'normal' as const, timeBudgetMs: 200, allowAdaptation: false };
    const decSplit = decideExpertMultiwayPostflop({
      obs,
      ctx,
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        multiwayOverrides: { exactRiver: true, drySidePotExact: true },
      },
      policyVersion: 'test',
    });
    const decNaive = decideExpertMultiwayPostflop({
      obs,
      ctx,
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        multiwayOverrides: { exactRiver: true, drySidePotExact: false },
      },
      policyVersion: 'test',
    });

    assert.equal(decSplit.provenance, 'multiway_native_ev');
    assert.equal(isActionLegal(decSplit.action, obs.legalActions), true);
    assert.ok(
      decSplit.evByAction?.call !== undefined &&
        decNaive.evByAction?.call !== undefined &&
        decSplit.evByAction.call > decNaive.evByAction.call,
      `Expected split side-pot call EV (${decSplit.evByAction?.call}) > naive (${decNaive.evByAction?.call})`
    );
  });

  it('emits multiway_native_ev, passes hidden-card invariance, preserves CRN zero self-play, and matches HU 100BB parity', async () => {
    await ensureSolverAssetsLoaded();
    const mwPolicy = createExpertPolicy({
      id: 'expert_mw_test',
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true },
    });
    const basePolicy = createExpertPolicy({
      id: 'expert_base_test',
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: false },
    });

    let checked = 0;
    let sawNativeMw = false;
    for (const tableSize of [6, 3] as const) {
      const prng = createXoshiro256StarStar(`mw-inv-${tableSize}`);
      const rng = () => prng.nextFloat();
      let table: PokerTableState = createTableFromConfig({
        ...DEFAULT_ARENA_CONFIG,
        tableSize,
        arenaFormat: tableSize === 3 ? 'sng_turbo_3' : 'cash',
        startingStackBb: tableSize === 3 ? 50 : 100,
        botArchetypes:
          tableSize === 3
            ? ['Balanced Reg', 'Balanced Reg']
            : ['Balanced Reg', 'Tight-Aggressive', 'Loose-Aggressive', 'Calling Station', 'Tight Nit'],
      });
      for (let h = 0; h < 60 && (checked < 45 || !sawNativeMw); h++) {
        table = startNewHand(table, rng);
        let steps = 0;
        while (
          table.phase !== 'SHOWDOWN' &&
          table.phase !== 'IDLE' &&
          table.actingSeatIndex !== null &&
          steps++ < 35
        ) {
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
          const seed = `mw-inv-${tableSize}-${h}-${steps}`;
          const origNow = performance.now;
          performance.now = () => 0;
          let d1: ReturnType<typeof mwPolicy.decide>;
          let d2: ReturnType<typeof mwPolicy.decide>;
          try {
            d1 = mwPolicy.decide(obsOrig, {
              rng: () => createXoshiro256StarStar(seed).nextFloat(),
              speed: 'instant',
            });
            d2 = mwPolicy.decide(obsMut, {
              rng: () => createXoshiro256StarStar(seed).nextFloat(),
              speed: 'instant',
            });
          } finally {
            performance.now = origNow;
          }

          assert.equal(isActionLegal(d1.action, obsOrig.legalActions), true);
          assert.deepEqual(d1.action, d2.action, `Hidden-card leak at ${seed}`);
          if (d1.provenance === 'multiway_native_ev') {
            sawNativeMw = true;
            assert.equal(d1.fallbackUsed, false);
          }
          checked++;
          table = applyPlayerAction(table, actor, d1.action.type, d1.action.raiseToBb);
        }
        if (tableSize === 6 && h >= 10 && sawNativeMw && checked >= 25) break;
      }
    }
    assert.ok(checked >= 40);
    assert.equal(sawNativeMw, true, 'Expected to observe multiway_native_ev provenance');

    const self6m = runHeadlessBenchmark({
      mode: 'sixmax_100bb',
      candidate: mwPolicy,
      opponent: createExpertPolicy({
        id: 'expert_mw_test_b',
        params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true },
      }),
      dealSets: 12,
      seed: 'crn-zero-mw-6m-2026',
      speed: 'instant',
    });
    assert.equal(self6m.illegalActionCount, 0);
    assert.equal(self6m.chipConservationFailures, 0);
    assert.equal(self6m.provenanceCounts.sharp_multiway_fallback ?? 0, 0);
    assert.ok(Math.abs(self6m.bbPer100) < 1e-6);
    assert.ok(Math.abs(self6m.evBbPer100) < 1e-6);

    const huPrng = createXoshiro256StarStar('mw-hu-parity');
    let huTable = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 2,
      startingStackBb: 100,
      arenaFormat: 'cash',
      botArchetypes: ['Balanced Reg'],
    });
    for (let h = 0; h < 8; h++) {
      huTable = startNewHand(huTable, () => huPrng.nextFloat());
      let steps = 0;
      while (
        huTable.phase !== 'SHOWDOWN' &&
        huTable.phase !== 'IDLE' &&
        huTable.actingSeatIndex !== null &&
        steps++ < 30
      ) {
        const actor = huTable.actingSeatIndex;
        const obs = createPokerObservation(huTable, actor);
        const seed = `mw-hu-${h}-${steps}`;
        const origNow = performance.now;
        performance.now = () => 0;
        let dMw: ReturnType<typeof mwPolicy.decide>;
        let dBase: ReturnType<typeof basePolicy.decide>;
        try {
          dMw = mwPolicy.decide(obs, {
            rng: () => createXoshiro256StarStar(seed).nextFloat(),
            speed: 'instant',
          });
          dBase = basePolicy.decide(obs, {
            rng: () => createXoshiro256StarStar(seed).nextFloat(),
            speed: 'instant',
          });
        } finally {
          performance.now = origNow;
        }
        assert.deepEqual(dMw.action, dBase.action, `HU parity mismatch at ${seed}`);
        assert.deepEqual(dMw.actionProbs, dBase.actionProbs, `HU probs mismatch at ${seed}`);
        huTable = applyPlayerAction(huTable, actor, dMw.action.type, dMw.action.raiseToBb);
      }
    }
  });

  it('matches sharp_multiway_fallback bit-for-bit across 25+ multiway postflop spots when overrides are false', async () => {
    await ensureSolverAssetsLoaded();
    const basePolicy = createExpertPolicy({
      id: 'expert_base_parity',
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: false },
    });
    const spParityPolicy = createExpertPolicy({
      id: 'expert_sp_parity',
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        multiwayOverrides: { exactRiver: false, drySidePotExact: false },
      },
    });

    const prng = createXoshiro256StarStar('sp-exact-parity-2026');
    const rng = () => prng.nextFloat();
    let table: PokerTableState = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 6,
      arenaFormat: 'cash',
      startingStackBb: 100,
      botArchetypes: ['Balanced Reg', 'Tight-Aggressive', 'Loose-Aggressive', 'Calling Station', 'Tight Nit'],
    });

    let multiwaySpots = 0;
    let mismatches = 0;

    for (let h = 0; h < 200 && multiwaySpots < 25; h++) {
      table = startNewHand(table, rng);
      let steps = 0;
      while (
        table.phase !== 'SHOWDOWN' &&
        table.phase !== 'IDLE' &&
        table.actingSeatIndex !== null &&
        steps++ < 40
      ) {
        const actor = table.actingSeatIndex;
        const obs = createPokerObservation(table, actor);
        const isPostflop = obs.phase !== 'PREFLOP' && obs.boardCodes.length >= 3;
        const activeOppsCount = obs.seats.filter(
          (s) => s.seatIndex !== actor && s.hasCards && !s.folded
        ).length;

        if (isPostflop && activeOppsCount >= 2) {
          const origNow = performance.now;
          performance.now = () => 0;
          let baseDec: ReturnType<typeof basePolicy.decide>;
          let spDec: ReturnType<typeof spParityPolicy.decide>;
          try {
            baseDec = basePolicy.decide(obs, { rng: () => 0.42, speed: 'normal' });
            spDec = spParityPolicy.decide(obs, { rng: () => 0.42, speed: 'normal' });
          } finally {
            performance.now = origNow;
          }

          assert.equal(baseDec.provenance, 'sharp_multiway_fallback');
          assert.equal(spDec.provenance, 'multiway_native_ev');
          if (
            spDec.action.type !== baseDec.action.type ||
            spDec.action.raiseToBb !== baseDec.action.raiseToBb
          ) {
            mismatches++;
          }
          multiwaySpots++;
          table = applyPlayerAction(table, actor, baseDec.action.type, baseDec.action.raiseToBb);
        } else {
          const dec = basePolicy.decide(obs, { rng, speed: 'instant' });
          table = applyPlayerAction(table, actor, dec.action.type, dec.action.raiseToBb);
        }
      }
    }

    assert.ok(multiwaySpots >= 25, `Expected >= 25 multiway spots, got ${multiwaySpots}`);
    assert.equal(mismatches, 0, `Expected 0 parity mismatches, got ${mismatches}`);
  });
});
