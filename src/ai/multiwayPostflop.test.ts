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
import { solveMultiwayRiverDCFR } from './multiwayRiverDcfrSolver';
import { solveMultiwayTurnDCFR } from './multiwayTurnDcfrSolver';
import { createPokerObservation, isActionLegal } from './observation';
import { ALL_COMBOS, comboIndexFromCodes, trackSeatPublicRange } from './rangeTracker';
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
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: false,
        sizingAwareBetTracking: false,
        multiwayPostflopV2: false,
      },
    });
    const spParityPolicy = createExpertPolicy({
      id: 'expert_sp_parity',
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        sizingAwareBetTracking: false,
        multiwayPostflopV2: false,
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

  it('solves 3-player river subgames accurately, fast, and deterministically with solveMultiwayRiverDCFR', () => {
    const board = parseCardCodes(['As', 'Kd', '7c', '4h', '2s']) as [
      CardCode,
      CardCode,
      CardCode,
      CardCode,
      CardCode,
    ];
    const nuts = parseCardCodes(['Ah', 'Ac']) as [CardCode, CardCode];
    const air = parseCardCodes(['6h', '5c']) as [CardCode, CardCode];
    const blocked = new Set<number>([...board, ...nuts, ...air]);
    const unblk = ALL_COMBOS.filter((c) => !blocked.has(c.c0) && !blocked.has(c.c1));
    const spreadSlice = (step: number, start: number, count: number): WeightedCombo[] => {
      const out: WeightedCombo[] = [];
      for (let i = start; i < unblk.length && out.length < count; i += step) {
        out.push({ cards: [unblk[i].c0, unblk[i].c1], weight: 1 });
      }
      return out;
    };

    const p0Range = spreadSlice(41, 7, 12);
    const p1Range = spreadSlice(43, 13, 12);
    const p2Range: WeightedCombo[] = [
      { cards: nuts, weight: 1 },
      { cards: air, weight: 1 },
      ...spreadSlice(37, 0, 10),
    ];

    const origNow = performance.now;
    performance.now = () => 0;
    let r1: ReturnType<typeof solveMultiwayRiverDCFR>;
    let r2: ReturnType<typeof solveMultiwayRiverDCFR>;
    try {
      const input = {
        boardCodes: board,
        potBb: 24,
        remStacks: [60, 60, 60] as const,
        streetBets: [0, 0, 0] as const,
        currentBetBb: 0,
        actedMask: [true, true, false] as const,
        rootPlayer: 2 as const,
        ranges: [p0Range, p1Range, p2Range] as const,
        betFractions: [0.4, 0.85] as const,
        maxIterations: 45,
        timeBudgetMs: 120,
      };
      r1 = solveMultiwayRiverDCFR(input);
      r2 = solveMultiwayRiverDCFR(input);
    } finally {
      performance.now = origNow;
    }

    assert.deepEqual(Array.from(r1.rootProbs), Array.from(r2.rootProbs));
    assert.ok(r1.iterations >= 40, `Expected >= 40 iterations, got ${r1.iterations}`);
    const numA = r1.rootActions.length;
    assert.ok(numA >= 2);
    const checkIdx = r1.rootActions.findIndex((a) => a.kind === 'check');
    assert.ok(checkIdx >= 0);

    let nutBetProb = 0;
    let airBetProb = 0;
    for (let a = 0; a < numA; a++) {
      if (r1.rootActions[a].kind === 'bet') {
        nutBetProb += r1.rootProbs[0 * numA + a];
        airBetProb += r1.rootProbs[1 * numA + a];
      }
    }
    assert.ok(
      nutBetProb > 0.8,
      `Expected nuts (AA) to bet frequently IP in 3-way river DCFR, got ${nutBetProb.toFixed(3)}`
    );
    assert.ok(
      nutBetProb > airBetProb + 0.3,
      `Expected nuts bet freq (${nutBetProb.toFixed(3)}) > air (${airBetProb.toFixed(3)})`
    );

    const t0 = performance.now();
    const timed = solveMultiwayRiverDCFR({
      boardCodes: board,
      potBb: 24,
      remStacks: [60, 60, 60],
      streetBets: [0, 0, 0],
      currentBetBb: 0,
      actedMask: [true, true, false],
      rootPlayer: 2,
      ranges: [p0Range, p1Range, p2Range],
      betFractions: [0.4, 0.85],
      maxIterations: 45,
      timeBudgetMs: 120,
    });
    const wallMs = performance.now() - t0;
    assert.ok(wallMs < 40, `Expected 3-player river DCFR < 40ms, took ${wallMs.toFixed(1)}ms (iters=${timed.iterations})`);
  });

  it('gives strictly higher bet EV with subsetBetEv for strong value in 3-way pot and respects dry side pots', async () => {
    await ensureSolverAssetsLoaded();
    const board: Card[] = [
      makeCard('Q', 's'),
      makeCard('8', 'd'),
      makeCard('3', 'c'),
    ];
    const boardCodes = parseCardCodes(['Qs', '8d', '3c']);
    const heroCards: [Card, Card] = [makeCard('A', 's'), makeCard('A', 'h')];

    const buildObs = (sbAllIn = false): PokerObservation => ({
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 3, arenaFormat: 'cash' },
      handNumber: 41,
      phase: 'FLOP',
      street: 'flop',
      buttonSeatIndex: 0,
      actingSeatIndex: 0,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: false,
      potBb: 24,
      currentBetBb: 0,
      minRaiseBb: 1,
      lastFullRaiseIncrementBb: 1,
      callOnlySeatIndices: [],
      heroCards,
      heroCardCodes: holeCardsToCodes(heroCards),
      board,
      boardCodes,
      seats: [
        makeSeat({ seatIndex: 0, position: 'BTN', isHero: true, stackBb: 80, totalInvestedBb: 8, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'SB', allIn: sbAllIn, stackBb: sbAllIn ? 0 : 80, totalInvestedBb: 8, actedThisStreet: true }),
        makeSeat({ seatIndex: 2, position: 'BB', stackBb: 80, totalInvestedBb: 8, actedThisStreet: true }),
      ],
      actionLog: [
        { street: 'preflop', seatName: 'Seat0', isHero: true, position: 'BTN', text: 'Raises 8', actionSpec: { kind: 'raise', amountBb: 8 } },
        { street: 'preflop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Calls 8', actionSpec: { kind: 'call', amountBb: 7.5 } },
        { street: 'preflop', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Calls 8', actionSpec: { kind: 'call', amountBb: 7 } },
        { street: 'flop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Checks', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Checks', actionSpec: { kind: 'check' } },
      ],
      legalActions: {
        callAmountBb: 0,
        canCheck: true,
        canFold: false,
        canBetOrRaise: true,
        isBet: true,
        minTotalBetBb: 1,
        maxTotalBetBb: 80,
      },
      effectivePotOdds: { effectivePotBb: 24, effectiveToCall: 0, reqEq: 0 },
    });

    const ctx = { rng: () => 0.5, speed: 'normal' as const, timeBudgetMs: 200, allowAdaptation: false };
    const decSubset50 = decideExpertMultiwayPostflop({
      obs: buildObs(false),
      ctx,
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true, multiwayOverrides: { subsetBetEv: true, defenseBurden: 0.5 } },
      policyVersion: 'test',
    });
    const decSubset100 = decideExpertMultiwayPostflop({
      obs: buildObs(false),
      ctx,
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true, multiwayOverrides: { subsetBetEv: true, defenseBurden: 1.0 } },
      policyVersion: 'test',
    });
    assert.equal(decSubset50.action.type, 'raise');
    assert.ok(
      (decSubset50.evByAction?.raise ?? -999) > (decSubset50.evByAction?.check ?? 999) + 3,
      `Expected AA to strongly value-bet over check (${decSubset50.evByAction?.raise} vs ${decSubset50.evByAction?.check})`
    );
    assert.ok(
      (decSubset50.evByAction?.raise ?? -999) > (decSubset100.evByAction?.raise ?? 999),
      `Expected lower defenseBurden (more callers for AA) raise EV (${decSubset50.evByAction?.raise}) > higher burden (${decSubset100.evByAction?.raise})`
    );

    const decSubsetSide = decideExpertMultiwayPostflop({
      obs: buildObs(true),
      ctx,
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true, multiwayOverrides: { subsetBetEv: true, defenseBurden: 0.65, drySidePotExact: true } },
      policyVersion: 'test',
    });
    assert.equal(decSubsetSide.provenance, 'multiway_native_ev');
    assert.equal(isActionLegal(decSubsetSide.action, buildObs(true).legalActions), true);
  });

  it('fixes the facing-bet freeroll with behindCallDecomp and stays exact when closing action', async () => {
    await ensureSolverAssetsLoaded();
    const board: Card[] = [
      makeCard('J', 's'),
      makeCard('7', 'd'),
      makeCard('2', 'c'),
    ];
    const boardCodes = parseCardCodes(['Js', '7d', '2c']);
    const heroCards: [Card, Card] = [makeCard('A', 'd'), makeCard('J', 'h')];

    const buildObs = (bbActed: boolean): PokerObservation => ({
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 3, arenaFormat: 'cash' },
      handNumber: 55,
      phase: 'FLOP',
      street: 'flop',
      buttonSeatIndex: 2,
      actingSeatIndex: 1,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: true,
      potBb: 24,
      currentBetBb: 6,
      minRaiseBb: 12,
      lastFullRaiseIncrementBb: 6,
      callOnlySeatIndices: [],
      heroCards,
      heroCardCodes: holeCardsToCodes(heroCards),
      board,
      boardCodes,
      seats: [
        makeSeat({ seatIndex: 0, position: 'SB', stackBb: 74, streetBetBb: 6, totalInvestedBb: 12, actedThisStreet: true, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'BB', isHero: true, stackBb: 80, streetBetBb: 0, totalInvestedBb: 6, actedThisStreet: false }),
        makeSeat({
          seatIndex: 2,
          position: 'BTN',
          stackBb: 74,
          streetBetBb: bbActed ? 6 : 0,
          totalInvestedBb: bbActed ? 12 : 6,
          actedThisStreet: bbActed,
        }),
      ],
      actionLog: [
        { street: 'preflop', seatName: 'Seat0', isHero: false, position: 'SB', text: 'Raises 6', actionSpec: { kind: 'raise', amountBb: 6 } },
        { street: 'preflop', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Calls 6', actionSpec: { kind: 'call', amountBb: 5 } },
        { street: 'preflop', seatName: 'Seat2', isHero: false, position: 'BTN', text: 'Calls 6', actionSpec: { kind: 'call', amountBb: 6 } },
        { street: 'flop', seatName: 'Seat0', isHero: false, position: 'SB', text: 'Bets 6', actionSpec: { kind: 'bet', amountBb: 6 } },
        ...(bbActed
          ? [{ street: 'flop' as const, seatName: 'Seat2', isHero: false, position: 'BTN' as const, text: 'Calls 6', actionSpec: { kind: 'call' as const, amountBb: 6 } }]
          : []),
      ],
      legalActions: {
        callAmountBb: 6,
        canCheck: false,
        canFold: true,
        canBetOrRaise: true,
        isBet: false,
        minTotalBetBb: 12,
        maxTotalBetBb: 80,
      },
      effectivePotOdds: { effectivePotBb: 24, effectiveToCall: 6, reqEq: 6 / 30 },
    });

    const ctx = { rng: () => 0.5, speed: 'normal' as const, timeBudgetMs: 200, allowAdaptation: false };
    const obsBehind = buildObs(false);
    const decNaive = decideExpertMultiwayPostflop({
      obs: obsBehind,
      ctx,
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true, sizingAwareBetTracking: false, multiwayPostflopV2: false },
      policyVersion: 'test',
    });
    const decBehind = decideExpertMultiwayPostflop({
      obs: obsBehind,
      ctx,
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true, sizingAwareBetTracking: false, multiwayPostflopV2: false, multiwayOverrides: { behindCallDecomp: true, defenseBurden: 0.65 } },
      policyVersion: 'test',
    });
    assert.ok(
      (decBehind.evByAction?.call ?? -999) > (decNaive.evByAction?.call ?? 999),
      `Expected behindCallDecomp call EV (${decBehind.evByAction?.call}) > naive (${decNaive.evByAction?.call})`
    );

    const obsClosed = buildObs(true);
    const decClosedNaive = decideExpertMultiwayPostflop({
      obs: obsClosed,
      ctx,
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true, sizingAwareBetTracking: false, multiwayPostflopV2: false },
      policyVersion: 'test',
    });
    const decClosedBehind = decideExpertMultiwayPostflop({
      obs: obsClosed,
      ctx,
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true, sizingAwareBetTracking: false, multiwayPostflopV2: false, multiwayOverrides: { behindCallDecomp: true, defenseBurden: 0.65 } },
      policyVersion: 'test',
    });
    assert.equal(decClosedBehind.evByAction?.call, decClosedNaive.evByAction?.call);
  });

  it('calibrates opponent fold resistance neutrally at handsDealt=0 and shifts with HUD stats at handsDealt=40', async () => {
    await ensureSolverAssetsLoaded();
    const board: Card[] = [
      makeCard('K', 's'),
      makeCard('9', 'd'),
      makeCard('4', 'c'),
    ];
    const boardCodes = parseCardCodes(['Ks', '9d', '4c']);
    const heroCards: [Card, Card] = [makeCard('7', 'h'), makeCard('6', 'h')];

    const makeObsWithHud = (stats: SeatHudStats): PokerObservation => ({
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 3, arenaFormat: 'cash' },
      handNumber: 12,
      phase: 'FLOP',
      street: 'flop',
      buttonSeatIndex: 0,
      actingSeatIndex: 0,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: false,
      potBb: 18,
      currentBetBb: 0,
      minRaiseBb: 1,
      lastFullRaiseIncrementBb: 1,
      callOnlySeatIndices: [],
      heroCards,
      heroCardCodes: holeCardsToCodes(heroCards),
      board,
      boardCodes,
      seats: [
        makeSeat({ seatIndex: 0, position: 'BTN', isHero: true, stackBb: 90, totalInvestedBb: 6, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'SB', stackBb: 90, totalInvestedBb: 6, actedThisStreet: true, stats }),
        makeSeat({ seatIndex: 2, position: 'BB', stackBb: 90, totalInvestedBb: 6, actedThisStreet: true, stats }),
      ],
      actionLog: [
        { street: 'preflop', seatName: 'Seat0', isHero: true, position: 'BTN', text: 'Raises 6', actionSpec: { kind: 'raise', amountBb: 6 } },
        { street: 'preflop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Calls 6', actionSpec: { kind: 'call', amountBb: 5.5 } },
        { street: 'preflop', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Calls 6', actionSpec: { kind: 'call', amountBb: 5 } },
        { street: 'flop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Checks', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Checks', actionSpec: { kind: 'check' } },
      ],
      legalActions: {
        callAmountBb: 0,
        canCheck: true,
        canFold: false,
        canBetOrRaise: true,
        isBet: true,
        minTotalBetBb: 1,
        maxTotalBetBb: 90,
      },
      effectivePotOdds: { effectivePotBb: 18, effectiveToCall: 0, reqEq: 0 },
    });

    const freshHud: SeatHudStats = { ...DEFAULT_HUD, handsDealt: 0, foldToCbetOpps: 0, foldToCbetHands: 0, sawFlopHands: 0, wtsdHands: 0 };
    const neutralHud: SeatHudStats = { ...DEFAULT_HUD, handsDealt: 40, foldToCbetOpps: 20, foldToCbetHands: 11, sawFlopHands: 20, wtsdHands: 5 };
    const nitHud: SeatHudStats = { ...DEFAULT_HUD, handsDealt: 40, foldToCbetOpps: 20, foldToCbetHands: 18, sawFlopHands: 20, wtsdHands: 2 };
    const stationHud: SeatHudStats = { ...DEFAULT_HUD, handsDealt: 40, foldToCbetOpps: 20, foldToCbetHands: 3, sawFlopHands: 20, wtsdHands: 11 };

    const params = {
      ...DEFAULT_EXPERT_PARAMS,
      nativeMultiwayPostflop: true,
      multiwayOverrides: { subsetBetEv: true, defenseBurden: 0.65, oppCalibratedDefense: true },
    };
    const ctx = { rng: () => 0.5, speed: 'normal' as const, timeBudgetMs: 200, allowAdaptation: false };

    const dFresh = decideExpertMultiwayPostflop({ obs: makeObsWithHud(freshHud), ctx, params, policyVersion: 'test' });
    const dNeutral = decideExpertMultiwayPostflop({ obs: makeObsWithHud(neutralHud), ctx, params, policyVersion: 'test' });
    const dNit = decideExpertMultiwayPostflop({ obs: makeObsWithHud(nitHud), ctx, params, policyVersion: 'test' });
    const dStation = decideExpertMultiwayPostflop({ obs: makeObsWithHud(stationHud), ctx, params, policyVersion: 'test' });

    assert.equal(dFresh.evByAction?.raise, dNeutral.evByAction?.raise);
    assert.ok(
      (dNit.evByAction?.raise ?? -999) > (dStation.evByAction?.raise ?? 999),
      `Expected bluff bet EV vs nit (${dNit.evByAction?.raise}) > station (${dStation.evByAction?.raise})`
    );
  });

  it('preserves multiwayFoldPenalty when oppCalibratedDefense runs solo without subsetBetEv', async () => {
    await ensureSolverAssetsLoaded();
    const board: Card[] = [
      makeCard('K', 's'),
      makeCard('9', 'd'),
      makeCard('4', 'c'),
    ];
    const boardCodes = parseCardCodes(['Ks', '9d', '4c']);
    const heroCards: [Card, Card] = [makeCard('7', 'h'), makeCard('6', 'h')];
    const freshHud: SeatHudStats = {
      ...DEFAULT_HUD,
      handsDealt: 0,
      foldToCbetOpps: 0,
      foldToCbetHands: 0,
      sawFlopHands: 0,
      wtsdHands: 0,
    };

    const obs: PokerObservation = {
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 3, arenaFormat: 'cash' },
      handNumber: 21,
      phase: 'FLOP',
      street: 'flop',
      buttonSeatIndex: 0,
      actingSeatIndex: 0,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: false,
      potBb: 18,
      currentBetBb: 0,
      minRaiseBb: 1,
      lastFullRaiseIncrementBb: 1,
      callOnlySeatIndices: [],
      heroCards,
      heroCardCodes: holeCardsToCodes(heroCards),
      board,
      boardCodes,
      seats: [
        makeSeat({ seatIndex: 0, position: 'BTN', isHero: true, stackBb: 90, totalInvestedBb: 6, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'SB', stackBb: 90, totalInvestedBb: 6, actedThisStreet: true, stats: freshHud }),
        makeSeat({ seatIndex: 2, position: 'BB', stackBb: 90, totalInvestedBb: 6, actedThisStreet: true, stats: freshHud }),
      ],
      actionLog: [
        { street: 'preflop', seatName: 'Seat0', isHero: true, position: 'BTN', text: 'Raises 6', actionSpec: { kind: 'raise', amountBb: 6 } },
        { street: 'preflop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Calls 6', actionSpec: { kind: 'call', amountBb: 5.5 } },
        { street: 'preflop', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Calls 6', actionSpec: { kind: 'call', amountBb: 5 } },
        { street: 'flop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Checks', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Checks', actionSpec: { kind: 'check' } },
      ],
      legalActions: {
        callAmountBb: 0,
        canCheck: true,
        canFold: false,
        canBetOrRaise: true,
        isBet: true,
        minTotalBetBb: 1,
        maxTotalBetBb: 90,
      },
      effectivePotOdds: { effectivePotBb: 18, effectiveToCall: 0, reqEq: 0 },
    };

    const ctx = { rng: () => 0.5, speed: 'normal' as const, timeBudgetMs: 200, allowAdaptation: false };
    const dBase = decideExpertMultiwayPostflop({
      obs,
      ctx,
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true, sizingAwareBetTracking: false, multiwayPostflopV2: false },
      policyVersion: 'test',
    });
    const dOpp = decideExpertMultiwayPostflop({
      obs,
      ctx,
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        sizingAwareBetTracking: false,
        multiwayPostflopV2: false,
        multiwayOverrides: { oppCalibratedDefense: true },
      },
      policyVersion: 'test',
    });

    const baseRaise = dBase.evByAction?.raise ?? -999;
    const oppRaise = dOpp.evByAction?.raise ?? -999;
    assert.ok(
      oppRaise <= baseRaise + 2.5,
      `Expected solo oppCalibratedDefense raise EV (${oppRaise}) <= BASE (${baseRaise}) + 2.5`
    );
    assert.equal(
      dOpp.action.type,
      dBase.action.type,
      `Expected solo oppCalibratedDefense (${dOpp.action.type}) not to flip BASE (${dBase.action.type}) into a spew bet`
    );
  });

  it('prevents draw 3-bet spew facing a multiway flop raise under subsetBetEv + oppCalibratedDefense', async () => {
    await ensureSolverAssetsLoaded();
    const board: Card[] = [
      makeCard('K', 'h'),
      makeCard('7', 'h'),
      makeCard('2', 'd'),
    ];
    const boardCodes = parseCardCodes(['Kh', '7h', '2d']);
    const heroCards: [Card, Card] = [makeCard('9', 'h'), makeCard('8', 'h')];

    const obs: PokerObservation = {
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 3, arenaFormat: 'cash' },
      handNumber: 33,
      phase: 'FLOP',
      street: 'flop',
      buttonSeatIndex: 0,
      actingSeatIndex: 0,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: false,
      potBb: 42, // 18 preflop + 6 SB bet + 18 BB raise
      currentBetBb: 18,
      minRaiseBb: 30,
      lastFullRaiseIncrementBb: 12,
      callOnlySeatIndices: [],
      heroCards,
      heroCardCodes: holeCardsToCodes(heroCards),
      board,
      boardCodes,
      seats: [
        makeSeat({ seatIndex: 0, position: 'BTN', isHero: true, stackBb: 94, streetBetBb: 0, totalInvestedBb: 6, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'SB', stackBb: 88, streetBetBb: 6, totalInvestedBb: 12, actedThisStreet: true }),
        makeSeat({ seatIndex: 2, position: 'BB', stackBb: 76, streetBetBb: 18, totalInvestedBb: 24, actedThisStreet: true }),
      ],
      actionLog: [
        { street: 'preflop', seatName: 'Seat0', isHero: true, position: 'BTN', text: 'Raises 6', actionSpec: { kind: 'raise', amountBb: 6 } },
        { street: 'preflop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Calls 6', actionSpec: { kind: 'call', amountBb: 5.5 } },
        { street: 'preflop', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Calls 6', actionSpec: { kind: 'call', amountBb: 5 } },
        { street: 'flop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Bets 6', actionSpec: { kind: 'bet', amountBb: 6 } },
        { street: 'flop', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Raises to 18', actionSpec: { kind: 'raise', amountBb: 18 } },
      ],
      legalActions: {
        callAmountBb: 18,
        canCheck: false,
        canFold: true,
        canBetOrRaise: true,
        isBet: false,
        minTotalBetBb: 30,
        maxTotalBetBb: 94,
      },
      effectivePotOdds: { effectivePotBb: 42, effectiveToCall: 18, reqEq: 18 / 60 },
    };

    const ctx = { rng: () => 0.5, speed: 'normal' as const, timeBudgetMs: 200, allowAdaptation: false };
    const dec = decideExpertMultiwayPostflop({
      obs,
      ctx,
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        multiwayOverrides: {
          subsetBetEv: true,
          defenseBurden: 0.3,
          oppCalibratedDefense: true,
        },
      },
      policyVersion: 'test',
    });

    const evRaise = dec.evByAction?.raise ?? -999;
    const evNonRaise = Math.max(dec.evByAction?.call ?? -999, dec.evByAction?.fold ?? 0);
    assert.ok(
      evRaise < evNonRaise,
      `Expected draw facing multiway raise not to 3-bet spew (raise=${evRaise}, call=${dec.evByAction?.call}, fold=${dec.evByAction?.fold})`
    );
  });

  it('pot-controls medium showdown value on checked multiway flops under subsetBetEv', async () => {
    await ensureSolverAssetsLoaded();
    const board: Card[] = [
      makeCard('K', 'd'),
      makeCard('9', 'h'),
      makeCard('4', 'c'),
    ];
    const boardCodes = parseCardCodes(['Kd', '9h', '4c']);
    const heroCards: [Card, Card] = [makeCard('9', 's'), makeCard('8', 'c')];

    const obs: PokerObservation = {
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 3, arenaFormat: 'cash' },
      handNumber: 44,
      phase: 'FLOP',
      street: 'flop',
      buttonSeatIndex: 0,
      actingSeatIndex: 0,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: false,
      potBb: 18,
      currentBetBb: 0,
      minRaiseBb: 1,
      lastFullRaiseIncrementBb: 1,
      callOnlySeatIndices: [],
      heroCards,
      heroCardCodes: holeCardsToCodes(heroCards),
      board,
      boardCodes,
      seats: [
        makeSeat({ seatIndex: 0, position: 'BTN', isHero: true, stackBb: 90, totalInvestedBb: 6, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'SB', stackBb: 90, totalInvestedBb: 6, actedThisStreet: true }),
        makeSeat({ seatIndex: 2, position: 'BB', stackBb: 90, totalInvestedBb: 6, actedThisStreet: true }),
      ],
      actionLog: [
        { street: 'preflop', seatName: 'Seat0', isHero: true, position: 'BTN', text: 'Raises 6', actionSpec: { kind: 'raise', amountBb: 6 } },
        { street: 'preflop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Calls 6', actionSpec: { kind: 'call', amountBb: 5.5 } },
        { street: 'preflop', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Calls 6', actionSpec: { kind: 'call', amountBb: 5 } },
        { street: 'flop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Checks', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Checks', actionSpec: { kind: 'check' } },
      ],
      legalActions: {
        callAmountBb: 0,
        canCheck: true,
        canFold: false,
        canBetOrRaise: true,
        isBet: true,
        minTotalBetBb: 1,
        maxTotalBetBb: 90,
      },
      effectivePotOdds: { effectivePotBb: 18, effectiveToCall: 0, reqEq: 0 },
    };

    const ctx = { rng: () => 0.5, speed: 'normal' as const, timeBudgetMs: 200, allowAdaptation: false };
    const dec = decideExpertMultiwayPostflop({
      obs,
      ctx,
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        multiwayOverrides: { subsetBetEv: true, defenseBurden: 0.3 },
      },
      policyVersion: 'test',
    });

    assert.equal(
      dec.action.type,
      'check',
      `Expected middle pair on checked multiway flop to check (check=${dec.evByAction?.check}, raise=${dec.evByAction?.raise})`
    );
    assert.ok(
      (dec.evByAction?.check ?? -999) >= (dec.evByAction?.raise ?? 999),
      `Expected check EV (${dec.evByAction?.check}) >= raise EV (${dec.evByAction?.raise})`
    );
  });

  it('keeps subsetBetEv raise EV identical to BASE when facing a multiway flop bet', async () => {
    await ensureSolverAssetsLoaded();
    const board: Card[] = [
      makeCard('A', 'd'),
      makeCard('7', 'd'),
      makeCard('2', 's'),
    ];
    const boardCodes = parseCardCodes(['Ad', '7d', '2s']);
    const heroCards: [Card, Card] = [makeCard('A', 'c'), makeCard('9', 'h')];

    const obs: PokerObservation = {
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 3, arenaFormat: 'cash' },
      handNumber: 33,
      phase: 'FLOP',
      street: 'flop',
      buttonSeatIndex: 0,
      actingSeatIndex: 0,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: false,
      potBb: 12.6,
      currentBetBb: 2.6,
      minRaiseBb: 5.2,
      lastFullRaiseIncrementBb: 2.6,
      callOnlySeatIndices: [],
      heroCards,
      heroCardCodes: holeCardsToCodes(heroCards),
      board,
      boardCodes,
      seats: [
        makeSeat({ seatIndex: 0, position: 'BTN', isHero: true, stackBb: 96, streetBetBb: 0, totalInvestedBb: 3.3, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'SB', stackBb: 93.4, streetBetBb: 2.6, totalInvestedBb: 5.9, actedThisStreet: true }),
        makeSeat({ seatIndex: 2, position: 'BB', stackBb: 96, streetBetBb: 0, totalInvestedBb: 3.4, actedThisStreet: false }),
      ],
      actionLog: [
        { street: 'preflop', seatName: 'Seat0', isHero: true, position: 'BTN', text: 'Raises 3.3', actionSpec: { kind: 'raise', amountBb: 3.3 } },
        { street: 'preflop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Calls 3.3', actionSpec: { kind: 'call', amountBb: 2.8 } },
        { street: 'preflop', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Calls 3.3', actionSpec: { kind: 'call', amountBb: 2.3 } },
        { street: 'flop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Bets 2.6', actionSpec: { kind: 'bet', amountBb: 2.6 } },
      ],
      legalActions: {
        callAmountBb: 2.6,
        canCheck: false,
        canFold: true,
        canBetOrRaise: true,
        isBet: false,
        minTotalBetBb: 5.2,
        maxTotalBetBb: 96,
      },
      effectivePotOdds: { effectivePotBb: 12.6, effectiveToCall: 2.6, reqEq: 2.6 / 15.2 },
    };

    const ctx = { rng: () => 0.5, speed: 'normal' as const, timeBudgetMs: 200, allowAdaptation: false };
    const dBase = decideExpertMultiwayPostflop({
      obs,
      ctx,
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true, sizingAwareBetTracking: false, multiwayPostflopV2: false },
      policyVersion: 'test',
    });
    const dSub = decideExpertMultiwayPostflop({
      obs,
      ctx,
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        sizingAwareBetTracking: false,
        multiwayPostflopV2: false,
        multiwayOverrides: { subsetBetEv: true, defenseBurden: 0.25 },
      },
      policyVersion: 'test',
    });

    assert.equal(
      dSub.evByAction?.raise,
      dBase.evByAction?.raise,
      `Expected facing-bet subsetBetEv raise EV (${dSub.evByAction?.raise}) === BASE (${dBase.evByAction?.raise})`
    );
    assert.ok(
      (dSub.evByAction?.raise ?? 999) <= (dSub.evByAction?.call ?? -999),
      `Expected raise EV (${dSub.evByAction?.raise}) <= call EV (${dSub.evByAction?.call}) facing flop bet`
    );
  });

  it('preserves BASE value-bet EV in 4-way checked turn pots under subsetBetEv', async () => {
    await ensureSolverAssetsLoaded();
    const board: Card[] = [
      makeCard('4', 'c'),
      makeCard('T', 's'),
      makeCard('6', 'c'),
      makeCard('8', 's'),
    ];
    const boardCodes = parseCardCodes(['4c', 'Ts', '6c', '8s']);
    const heroCards: [Card, Card] = [makeCard('Q', 'h'), makeCard('T', 'h')];

    const obs: PokerObservation = {
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 6, arenaFormat: 'cash' },
      handNumber: 125,
      phase: 'TURN',
      street: 'turn',
      buttonSeatIndex: 0,
      actingSeatIndex: 0,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: false,
      potBb: 32.2,
      currentBetBb: 0,
      minRaiseBb: 1,
      lastFullRaiseIncrementBb: 1,
      callOnlySeatIndices: [],
      heroCards,
      heroCardCodes: holeCardsToCodes(heroCards),
      board,
      boardCodes,
      seats: [
        makeSeat({ seatIndex: 0, position: 'BTN', isHero: true, stackBb: 80, totalInvestedBb: 8, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'SB', stackBb: 80, totalInvestedBb: 8, actedThisStreet: true }),
        makeSeat({ seatIndex: 2, position: 'BB', stackBb: 80, totalInvestedBb: 8, actedThisStreet: true }),
        makeSeat({ seatIndex: 3, position: 'CO', stackBb: 80, totalInvestedBb: 8.2, actedThisStreet: true }),
      ],
      actionLog: [
        { street: 'preflop', seatName: 'Seat0', isHero: true, position: 'BTN', text: 'Raises 8', actionSpec: { kind: 'raise', amountBb: 8 } },
        { street: 'preflop', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Calls 8', actionSpec: { kind: 'call', amountBb: 7.5 } },
        { street: 'preflop', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Calls 8', actionSpec: { kind: 'call', amountBb: 7 } },
        { street: 'preflop', seatName: 'Seat3', isHero: false, position: 'CO', text: 'Calls 8', actionSpec: { kind: 'call', amountBb: 8 } },
        { street: 'turn', seatName: 'Seat1', isHero: false, position: 'SB', text: 'Checks', actionSpec: { kind: 'check' } },
        { street: 'turn', seatName: 'Seat2', isHero: false, position: 'BB', text: 'Checks', actionSpec: { kind: 'check' } },
        { street: 'turn', seatName: 'Seat3', isHero: false, position: 'CO', text: 'Checks', actionSpec: { kind: 'check' } },
      ],
      legalActions: {
        callAmountBb: 0,
        canCheck: true,
        canFold: false,
        canBetOrRaise: true,
        isBet: true,
        minTotalBetBb: 1,
        maxTotalBetBb: 80,
      },
      effectivePotOdds: { effectivePotBb: 32.2, effectiveToCall: 0, reqEq: 0 },
    };

    const ctx = { rng: () => 0.5, speed: 'normal' as const, timeBudgetMs: 200, allowAdaptation: false };
    const dBase = decideExpertMultiwayPostflop({
      obs,
      ctx,
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true, sizingAwareBetTracking: false, multiwayPostflopV2: false },
      policyVersion: 'test',
    });
    const dSub = decideExpertMultiwayPostflop({
      obs,
      ctx,
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        sizingAwareBetTracking: false,
        multiwayPostflopV2: false,
        multiwayOverrides: { subsetBetEv: true, defenseBurden: 0.25 },
      },
      policyVersion: 'test',
    });

    assert.equal(
      dSub.evByAction?.raise,
      dBase.evByAction?.raise,
      `Expected 4-way checked turn subsetBetEv raise EV (${dSub.evByAction?.raise}) === BASE (${dBase.evByAction?.raise})`
    );
    assert.ok(
      (dSub.evByAction?.raise ?? -999) >= (dSub.evByAction?.check ?? 999),
      `Expected value-bet EV (${dSub.evByAction?.raise}) >= check EV (${dSub.evByAction?.check})`
    );
  });

  it('passes hidden-card invariance, CRN zero self-play, and exact HU parity for full Multiway v2 combo', async () => {
    await ensureSolverAssetsLoaded();
    const mw2Overrides = {
      subsetBetEv: true,
      behindCallDecomp: true,
      defenseBurden: 0.65,
      oppCalibratedDefense: true,
      riverMultiwayDcfr: true,
      mwSizingAndDiscipline: true,
    };
    const mw2Policy = createExpertPolicy({
      id: 'expert_mw2_full',
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true, multiwayOverrides: mw2Overrides },
    });
    const basePolicy = createExpertPolicy({
      id: 'expert_v105_base',
      params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true },
    });

    let checked = 0;
    let sawMw = false;
    for (const tableSize of [6, 3] as const) {
      const prng = createXoshiro256StarStar(`mw2-inv-${tableSize}`);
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
      for (let h = 0; h < 60 && (checked < 45 || !sawMw); h++) {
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
          const seed = `mw2-inv-${tableSize}-${h}-${steps}`;
          const origNow = performance.now;
          performance.now = () => 0;
          let d1: ReturnType<typeof mw2Policy.decide>;
          let d2: ReturnType<typeof mw2Policy.decide>;
          try {
            d1 = mw2Policy.decide(obsOrig, {
              rng: () => createXoshiro256StarStar(seed).nextFloat(),
              speed: 'instant',
            });
            d2 = mw2Policy.decide(obsMut, {
              rng: () => createXoshiro256StarStar(seed).nextFloat(),
              speed: 'instant',
            });
          } finally {
            performance.now = origNow;
          }
          assert.equal(isActionLegal(d1.action, obsOrig.legalActions), true);
          assert.deepEqual(d1.action, d2.action, `Hidden-card leak at ${seed}`);
          if (d1.provenance === 'multiway_native_ev') sawMw = true;
          checked++;
          table = applyPlayerAction(table, actor, d1.action.type, d1.action.raiseToBb);
        }
        if (tableSize === 6 && h >= 10 && sawMw && checked >= 25) break;
      }
    }
    assert.ok(checked >= 40);
    assert.equal(sawMw, true);

    const self6m = runHeadlessBenchmark({
      mode: 'sixmax_100bb',
      candidate: mw2Policy,
      opponent: createExpertPolicy({
        id: 'expert_mw2_full_b',
        params: { ...DEFAULT_EXPERT_PARAMS, nativeMultiwayPostflop: true, multiwayOverrides: mw2Overrides },
      }),
      dealSets: 12,
      seed: 'crn-zero-mw2-6m-2026',
      speed: 'instant',
    });
    assert.equal(self6m.illegalActionCount, 0);
    assert.equal(self6m.chipConservationFailures, 0);
    assert.equal(self6m.provenanceCounts.sharp_multiway_fallback ?? 0, 0);
    assert.ok(Math.abs(self6m.bbPer100) < 1e-6);
    assert.ok(Math.abs(self6m.evBbPer100) < 1e-6);

    const huPrng = createXoshiro256StarStar('mw2-hu-parity');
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
        const seed = `mw2-hu-${h}-${steps}`;
        const origNow = performance.now;
        performance.now = () => 0;
        let dMw2: ReturnType<typeof mw2Policy.decide>;
        let dBase: ReturnType<typeof basePolicy.decide>;
        try {
          dMw2 = mw2Policy.decide(obs, {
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
        assert.deepEqual(dMw2.action, dBase.action, `HU parity mismatch at ${seed}`);
        assert.deepEqual(dMw2.actionProbs, dBase.actionProbs, `HU probs mismatch at ${seed}`);
        huTable = applyPlayerAction(huTable, actor, dMw2.action.type, dMw2.action.raiseToBb);
      }
    }
  });

  it('keeps sizingAwareBetTracking and multiStreetCheckAndPreflopCap exact no-ops in HU', () => {
    const board = parseCardCodes(['Kd', '9c', '4s', '2h']) as [
      CardCode,
      CardCode,
      CardCode,
      CardCode,
    ];
    const heroCards = parseCardCodes(['As', 'Qd']) as [CardCode, CardCode];
    const obsHu: PokerObservation = {
      observationVersion: 1,
      config: {
        ...DEFAULT_ARENA_CONFIG,
        tableSize: 2,
      },
      handNumber: 12,
      phase: 'TURN',
      street: 'turn',
      buttonSeatIndex: 0,
      actingSeatIndex: 1,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: false,
      potBb: 16,
      currentBetBb: 12,
      minRaiseBb: 24,
      lastFullRaiseIncrementBb: 12,
      callOnlySeatIndices: [],
      heroCards: [makeCard('A', 's'), makeCard('Q', 'd')],
      heroCardCodes: heroCards,
      board: [makeCard('K', 'd'), makeCard('9', 'c'), makeCard('4', 's'), makeCard('2', 'h')],
      boardCodes: board,
      seats: [
        makeSeat({ seatIndex: 0, position: 'BTN', streetBetBb: 12, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'BB', isHero: true, streetBetBb: 0 }),
      ],
      actionLog: [
        { street: 'preflop', seatName: 'Seat0', isHero: false, position: 'BTN', text: 'Raise', actionSpec: { kind: 'raise', amountBb: 2.25 } },
        { street: 'preflop', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Call', actionSpec: { kind: 'call', amountBb: 1.25 } },
        { street: 'flop', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Check', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: 'Seat0', isHero: false, position: 'BTN', text: 'Check', actionSpec: { kind: 'check' } },
        { street: 'turn', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Check', actionSpec: { kind: 'check' } },
        { street: 'turn', seatName: 'Seat0', isHero: false, position: 'BTN', text: 'Bet', actionSpec: { kind: 'bet', amountBb: 6 } },
      ],
      legalActions: {
        canFold: true,
        canCheck: false,
        callAmountBb: 12,
        canBetOrRaise: true,
        isBet: false,
        minTotalBetBb: 24,
        maxTotalBetBb: 80,
      },
      effectivePotOdds: {
        effectiveToCall: 12,
        effectivePotBb: 16,
        reqEq: 12 / 28,
      },
    };
    const rBase = trackSeatPublicRange(obsHu, 0, true, undefined, {
      dynamicTableSize: true,
      exactPotTracking: true,
    });
    const rNew = trackSeatPublicRange(obsHu, 0, true, undefined, {
      dynamicTableSize: true,
      exactPotTracking: true,
      sizingAwareBetTracking: true,
      sizingAwareBigBetFloor: true,
      multiStreetCheckAndPreflopCap: true,
    });
    assert.deepEqual(Array.from(rNew.weights), Array.from(rBase.weights));
  });

  it('weights monsters higher on pot-sized bets than small bets and caps monsters on double-check/limp in 6-max', () => {
    const board = parseCardCodes(['Ks', '9d', '4c']) as [CardCode, CardCode, CardCode];
    const heroCards = parseCardCodes(['Ah', 'Qd']) as [CardCode, CardCode];
    const make6mObs = (flopBetBb: number): PokerObservation => ({
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 6 },
      handNumber: 20,
      phase: 'FLOP',
      street: 'flop',
      buttonSeatIndex: 3,
      actingSeatIndex: 1,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: true,
      potBb: 10 + flopBetBb,
      currentBetBb: flopBetBb,
      minRaiseBb: flopBetBb * 2,
      lastFullRaiseIncrementBb: flopBetBb,
      callOnlySeatIndices: [],
      heroCards: [makeCard('A', 'h'), makeCard('Q', 'd')],
      heroCardCodes: heroCards,
      board: [makeCard('K', 's'), makeCard('9', 'd'), makeCard('4', 'c')],
      boardCodes: board,
      seats: [
        makeSeat({ seatIndex: 0, position: 'UTG', streetBetBb: flopBetBb, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'BB', isHero: true, streetBetBb: 0 }),
        makeSeat({ seatIndex: 2, position: 'CO', streetBetBb: 0 }),
        makeSeat({ seatIndex: 3, position: 'BTN', folded: true }),
        makeSeat({ seatIndex: 4, position: 'SB', folded: true }),
        makeSeat({ seatIndex: 5, position: 'HJ', folded: true }),
      ],
      actionLog: [
        { street: 'preflop', seatName: 'Seat4', isHero: false, position: 'SB', text: 'Post SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Post BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: 'Seat0', isHero: false, position: 'UTG', text: 'Raise', actionSpec: { kind: 'raise', amountBb: 3 } },
        { street: 'preflop', seatName: 'Seat5', isHero: false, position: 'HJ', text: 'Fold', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: 'Seat2', isHero: false, position: 'CO', text: 'Call', actionSpec: { kind: 'call', amountBb: 3 } },
        { street: 'preflop', seatName: 'Seat3', isHero: false, position: 'BTN', text: 'Fold', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: 'Seat4', isHero: false, position: 'SB', text: 'Fold', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Call', actionSpec: { kind: 'call', amountBb: 2 } },
        { street: 'flop', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Check', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: 'Seat0', isHero: false, position: 'UTG', text: 'Bet', actionSpec: { kind: 'bet', amountBb: flopBetBb } },
      ],
      legalActions: {
        canFold: true,
        canCheck: false,
        callAmountBb: flopBetBb,
        canBetOrRaise: true,
        isBet: false,
        minTotalBetBb: flopBetBb * 2,
        maxTotalBetBb: 80,
      },
      effectivePotOdds: {
        effectiveToCall: flopBetBb,
        effectivePotBb: 10 + flopBetBb,
        reqEq: flopBetBb / (10 + flopBetBb * 2),
      },
    });

    const opts = { dynamicTableSize: true, exactPotTracking: true, sizingAwareBetTracking: true };
    const rSmall = trackSeatPublicRange(make6mObs(3.0), 0, true, undefined, opts);
    const rPot = trackSeatPublicRange(make6mObs(10.0), 0, true, undefined, opts);
    const setIdx = comboIndexFromCodes(...(parseCardCodes(['9h', '9c']) as [CardCode, CardCode]));
    const airIdx = comboIndexFromCodes(...(parseCardCodes(['7h', '6h']) as [CardCode, CardCode]));
    assert.ok(
      rPot.weights[setIdx] / rPot.totalWeight > rSmall.weights[setIdx] / rSmall.totalWeight,
      'Set posterior mass should be higher after a pot-sized bet than a 30% bet'
    );
    assert.ok(
      rPot.weights[airIdx] < rSmall.weights[airIdx] &&
        rPot.weights[airIdx] / rPot.weights[setIdx] <
          rSmall.weights[airIdx] / rSmall.weights[setIdx],
      'Air weight and air-to-set ratio should be lower after a pot-sized bet than a 30% bet'
    );

    // Double check and limp cap test
    const turnObs: PokerObservation = {
      ...make6mObs(0),
      phase: 'TURN',
      street: 'turn',
      board: [makeCard('K', 's'), makeCard('9', 'd'), makeCard('4', 'c'), makeCard('2', 'h')],
      boardCodes: parseCardCodes(['Ks', '9d', '4c', '2h']),
      potBb: 10,
      currentBetBb: 0,
      preflopRaiseCount: 0,
      actionLog: [
        { street: 'preflop', seatName: 'Seat4', isHero: false, position: 'SB', text: 'Post SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Post BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: 'Seat0', isHero: false, position: 'UTG', text: 'Call', actionSpec: { kind: 'call', amountBb: 1 } },
        { street: 'preflop', seatName: 'Seat2', isHero: false, position: 'CO', text: 'Call', actionSpec: { kind: 'call', amountBb: 1 } },
        { street: 'preflop', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Check', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Check', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: 'Seat0', isHero: false, position: 'UTG', text: 'Check', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: 'Seat2', isHero: false, position: 'CO', text: 'Check', actionSpec: { kind: 'check' } },
        { street: 'turn', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Check', actionSpec: { kind: 'check' } },
        { street: 'turn', seatName: 'Seat0', isHero: false, position: 'UTG', text: 'Check', actionSpec: { kind: 'check' } },
      ],
    };
    const rNoCap = trackSeatPublicRange(turnObs, 0, true, undefined, {
      dynamicTableSize: true,
      exactPotTracking: true,
      passiveCheckRetention: true,
    });
    const rCap = trackSeatPublicRange(turnObs, 0, true, undefined, {
      dynamicTableSize: true,
      exactPotTracking: true,
      passiveCheckRetention: true,
      multiStreetCheckAndPreflopCap: true,
    });
    const aaIdx = comboIndexFromCodes(...(parseCardCodes(['Ac', 'Ad']) as [CardCode, CardCode]));
    assert.ok(
      rCap.weights[aaIdx] / rCap.totalWeight < rNoCap.weights[aaIdx] / rNoCap.totalWeight,
      'Limped + double-checked range should heavily cap AA'
    );
    assert.ok(
      rCap.weights[setIdx] / rCap.totalWeight < rNoCap.weights[setIdx] / rNoCap.totalWeight,
      'Double-checked range should heavily cap flopped sets'
    );
  });

  it('reduces normalized air share and raises set share on pot-sized 3-way flop bets with sizingAwareBigBetFloor', () => {
    const board = parseCardCodes(['Ks', '9d', '4c']) as [CardCode, CardCode, CardCode];
    const heroCards = parseCardCodes(['Ah', 'Qd']) as [CardCode, CardCode];
    const obs: PokerObservation = {
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 6 },
      handNumber: 25,
      phase: 'FLOP',
      street: 'flop',
      buttonSeatIndex: 3,
      actingSeatIndex: 1,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: true,
      potBb: 19.5,
      currentBetBb: 9.5,
      minRaiseBb: 19,
      lastFullRaiseIncrementBb: 9.5,
      callOnlySeatIndices: [],
      heroCards: [makeCard('A', 'h'), makeCard('Q', 'd')],
      heroCardCodes: heroCards,
      board: [makeCard('K', 's'), makeCard('9', 'd'), makeCard('4', 'c')],
      boardCodes: board,
      seats: [
        makeSeat({ seatIndex: 0, position: 'UTG', streetBetBb: 9.5, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'BB', isHero: true, streetBetBb: 0 }),
        makeSeat({ seatIndex: 2, position: 'CO', streetBetBb: 0 }),
        makeSeat({ seatIndex: 3, position: 'BTN', folded: true }),
        makeSeat({ seatIndex: 4, position: 'SB', folded: true }),
        makeSeat({ seatIndex: 5, position: 'HJ', folded: true }),
      ],
      actionLog: [
        { street: 'preflop', seatName: 'Seat4', isHero: false, position: 'SB', text: 'Post SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Post BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: 'Seat0', isHero: false, position: 'UTG', text: 'Raise', actionSpec: { kind: 'raise', amountBb: 3 } },
        { street: 'preflop', seatName: 'Seat5', isHero: false, position: 'HJ', text: 'Fold', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: 'Seat2', isHero: false, position: 'CO', text: 'Call', actionSpec: { kind: 'call', amountBb: 3 } },
        { street: 'preflop', seatName: 'Seat3', isHero: false, position: 'BTN', text: 'Fold', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: 'Seat4', isHero: false, position: 'SB', text: 'Fold', actionSpec: { kind: 'fold' } },
        { street: 'preflop', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Call', actionSpec: { kind: 'call', amountBb: 2 } },
        { street: 'flop', seatName: 'Seat1', isHero: true, position: 'BB', text: 'Check', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: 'Seat0', isHero: false, position: 'UTG', text: 'Bet', actionSpec: { kind: 'bet', amountBb: 9.5 } },
      ],
      legalActions: {
        canFold: true,
        canCheck: false,
        callAmountBb: 9.5,
        canBetOrRaise: true,
        isBet: false,
        minTotalBetBb: 19,
        maxTotalBetBb: 80,
      },
      effectivePotOdds: {
        effectiveToCall: 9.5,
        effectivePotBb: 19.5,
        reqEq: 9.5 / 29,
      },
    };
    const baseOpts = {
      postflopBluffScale: 0.55,
      massCalibratedBluffs: true,
      multiwayAwareTracking: true,
      dynamicTableSize: true,
      sizingAwareBetTracking: true,
    };
    const rBase = trackSeatPublicRange(obs, 0, true, undefined, baseOpts);
    const rFloor = trackSeatPublicRange(obs, 0, true, undefined, {
      ...baseOpts,
      sizingAwareBigBetFloor: true,
    });
    const setIdx = comboIndexFromCodes(...(parseCardCodes(['9s', '9c']) as [CardCode, CardCode]));
    const airIdx = comboIndexFromCodes(...(parseCardCodes(['7h', '6c']) as [CardCode, CardCode]));
    const airShareBase = rBase.weights[airIdx] / rBase.totalWeight;
    const airShareFloor = rFloor.weights[airIdx] / rFloor.totalWeight;
    const setShareBase = rBase.weights[setIdx] / rBase.totalWeight;
    const setShareFloor = rFloor.weights[setIdx] / rFloor.totalWeight;
    assert.ok(
      airShareFloor < airShareBase,
      `Expected normalized air share (${airShareFloor}) < base (${airShareBase})`
    );
    assert.ok(
      setShareFloor > setShareBase,
      `Expected normalized set share (${setShareFloor}) > base (${setShareBase})`
    );
  });

  it('solveMultiwayTurnDCFR returns normalized probabilities, favors nuts over air, handles blockers, and runs under 60ms', () => {
    const board = parseCardCodes(['As', 'Kd', '7c', '2h']) as [
      CardCode,
      CardCode,
      CardCode,
      CardCode,
    ];
    const nuts = parseCardCodes(['Ac', 'Ad']) as [CardCode, CardCode]; // top set
    const air = parseCardCodes(['6h', '5s']) as [CardCode, CardCode]; // missed low cards
    const p0Range: WeightedCombo[] = [
      { cards: nuts, weight: 1 },
      { cards: air, weight: 1 },
      { cards: parseCardCodes(['Kh', 'Kc']) as [CardCode, CardCode], weight: 1 },
      { cards: parseCardCodes(['Qd', 'Jd']) as [CardCode, CardCode], weight: 1 },
      { cards: parseCardCodes(['Th', '9h']) as [CardCode, CardCode], weight: 1 },
      { cards: parseCardCodes(['8d', '8c']) as [CardCode, CardCode], weight: 1 },
    ];
    const p1Range: WeightedCombo[] = [
      { cards: parseCardCodes(['Ah', 'Qd']) as [CardCode, CardCode], weight: 1 },
      { cards: parseCardCodes(['Kc', 'Qc']) as [CardCode, CardCode], weight: 1 },
      { cards: parseCardCodes(['Jc', 'Tc']) as [CardCode, CardCode], weight: 1 },
      { cards: parseCardCodes(['9s', '8s']) as [CardCode, CardCode], weight: 1 },
      { cards: parseCardCodes(['7h', '7s']) as [CardCode, CardCode], weight: 1 },
      { cards: parseCardCodes(['5d', '4d']) as [CardCode, CardCode], weight: 1 },
    ];
    const p2Range: WeightedCombo[] = [
      { cards: parseCardCodes(['As', 'Qd']) as [CardCode, CardCode], weight: 1 }, // board-blocked combo must be ignored safely
      { cards: parseCardCodes(['Ks', 'Js']) as [CardCode, CardCode], weight: 1 },
      { cards: parseCardCodes(['Qs', 'Ts']) as [CardCode, CardCode], weight: 1 },
      { cards: parseCardCodes(['9c', '6c']) as [CardCode, CardCode], weight: 1 },
      { cards: parseCardCodes(['5c', '3c']) as [CardCode, CardCode], weight: 1 },
      { cards: parseCardCodes(['4h', '3h']) as [CardCode, CardCode], weight: 1 },
    ];

    const res = solveMultiwayTurnDCFR({
      boardCodes: board,
      potBb: 18,
      remStacks: [60, 60, 60],
      streetBets: [0, 8, 0],
      currentBetBb: 8,
      actedMask: [false, true, false],
      rootPlayer: 0,
      ranges: [p0Range, p1Range, p2Range],
      betFractions: [0.38, 0.78],
      maxIterations: 32,
      timeBudgetMs: 45,
      runoutSamples: 16,
    });

    const numA = res.rootActions.length;
    assert.ok(numA >= 2);
    assert.ok(res.elapsedMs < 60, `Expected <60ms, got ${res.elapsedMs.toFixed(1)}ms`);

    const sumRow = (h: number) => {
      let s = 0;
      for (let a = 0; a < numA; a++) s += res.rootProbs[h * numA + a];
      return s;
    };
    assert.ok(Math.abs(sumRow(0) - 1) < 1e-4);
    assert.ok(Math.abs(sumRow(1) - 1) < 1e-4);

    const foldIdx = res.rootActions.findIndex((a) => a.kind === 'fold');
    assert.ok(foldIdx >= 0);
    assert.ok(res.rootProbs[0 * numA + foldIdx] < 0.05, 'Top set should almost never fold');
    assert.ok(
      res.rootProbs[1 * numA + foldIdx] > res.rootProbs[0 * numA + foldIdx],
      'Air should fold more often than top set'
    );
  });

  it('decideExpertMultiwayPostflop runs cleanly on 4-way checked flop and 3-way turn with new v3 flags while preserving default bit-identity', async () => {
    await ensureSolverAssetsLoaded();
    const obs4w: PokerObservation = {
      observationVersion: 1,
      config: { ...DEFAULT_ARENA_CONFIG, tableSize: 6 },
      handNumber: 77,
      phase: 'FLOP',
      street: 'flop',
      buttonSeatIndex: 3,
      actingSeatIndex: 0,
      preflopAggressorSeatIndex: 0,
      preflopRaiseCount: 1,
      flopCbetActive: false,
      potBb: 14,
      currentBetBb: 0,
      minRaiseBb: 1,
      lastFullRaiseIncrementBb: 1,
      callOnlySeatIndices: [],
      heroCards: [makeCard('A', 's'), makeCard('K', 'c')],
      heroCardCodes: parseCardCodes(['As', 'Kc']) as [CardCode, CardCode],
      board: [makeCard('K', 'd'), makeCard('8', 'h'), makeCard('3', 's')],
      boardCodes: parseCardCodes(['Kd', '8h', '3s']),
      seats: [
        makeSeat({ seatIndex: 0, position: 'UTG', isHero: true, streetBetBb: 0, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'HJ', streetBetBb: 0 }),
        makeSeat({ seatIndex: 2, position: 'CO', streetBetBb: 0 }),
        makeSeat({ seatIndex: 3, position: 'BTN', streetBetBb: 0 }),
        makeSeat({ seatIndex: 4, position: 'SB', folded: true }),
        makeSeat({ seatIndex: 5, position: 'BB', folded: true }),
      ],
      actionLog: [
        { street: 'preflop', seatName: 'Seat0', isHero: true, position: 'UTG', text: 'Raise', actionSpec: { kind: 'raise', amountBb: 3 } },
        { street: 'preflop', seatName: 'Seat1', isHero: false, position: 'HJ', text: 'Call', actionSpec: { kind: 'call', amountBb: 3 } },
        { street: 'preflop', seatName: 'Seat2', isHero: false, position: 'CO', text: 'Call', actionSpec: { kind: 'call', amountBb: 3 } },
        { street: 'preflop', seatName: 'Seat3', isHero: false, position: 'BTN', text: 'Call', actionSpec: { kind: 'call', amountBb: 3 } },
      ],
      legalActions: {
        canFold: false,
        canCheck: true,
        callAmountBb: 0,
        canBetOrRaise: true,
        isBet: true,
        minTotalBetBb: 1,
        maxTotalBetBb: 80,
      },
      effectivePotOdds: { effectiveToCall: 0, effectivePotBb: 14, reqEq: 0 },
    };

    const obs3wTurn: PokerObservation = {
      ...obs4w,
      phase: 'TURN',
      street: 'turn',
      board: [makeCard('K', 'd'), makeCard('8', 'h'), makeCard('3', 's'), makeCard('2', 'c')],
      boardCodes: parseCardCodes(['Kd', '8h', '3s', '2c']),
      seats: [
        makeSeat({ seatIndex: 0, position: 'UTG', isHero: true, streetBetBb: 0, didPfrThisHand: true }),
        makeSeat({ seatIndex: 1, position: 'CO', streetBetBb: 0 }),
        makeSeat({ seatIndex: 2, position: 'BTN', streetBetBb: 0 }),
        makeSeat({ seatIndex: 3, position: 'HJ', folded: true }),
        makeSeat({ seatIndex: 4, position: 'SB', folded: true }),
        makeSeat({ seatIndex: 5, position: 'BB', folded: true }),
      ],
    };

    const v3Params = {
      ...DEFAULT_EXPERT_PARAMS,
      nativeMultiwayPostflop: true,
      rangeTrackingOverrides: {
        sizingAwareBetTracking: true,
        multiStreetCheckAndPreflopCap: true,
      },
      multiwayOverrides: {
        useSharedRangeTracker: true,
        symmetricStratifiedMw: true,
        subsetBetEv: true,
        defenseBurden: 0.2,
        mwSizingAndDiscipline: true,
        turnMultiwayDcfr: true,
        riverMultiwayDcfr: true,
      },
    };

    const d4w = decideExpertMultiwayPostflop({
      obs: obs4w,
      ctx: { rng: () => createXoshiro256StarStar('mw-v3-4w').nextFloat(), speed: 'instant', timeBudgetMs: 120, allowAdaptation: false },
      params: v3Params,
      policyVersion: 'v3-test',
    });
    assert.equal(isActionLegal(d4w.action, obs4w.legalActions), true);
    assert.equal(d4w.fallbackUsed, false);
    assert.equal(d4w.provenance, 'multiway_native_ev');

    const d3wTurn = decideExpertMultiwayPostflop({
      obs: obs3wTurn,
      ctx: { rng: () => createXoshiro256StarStar('mw-v3-turn').nextFloat(), speed: 'instant', timeBudgetMs: 120, allowAdaptation: false },
      params: v3Params,
      policyVersion: 'v3-test',
    });
    assert.equal(isActionLegal(d3wTurn.action, obs3wTurn.legalActions), true);
    assert.equal(d3wTurn.fallbackUsed, false);
    assert.equal(d3wTurn.provenance, 'multiway_native_ev');
    assert.ok(d3wTurn.computeMs < 100);

    // Explicit false flags stay bit-identical to default v1.0.5
    const dDef = decideExpertMultiwayPostflop({
      obs: obs4w,
      ctx: { rng: () => createXoshiro256StarStar('mw-def-eq').nextFloat(), speed: 'instant', timeBudgetMs: 120, allowAdaptation: false },
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        sizingAwareBetTracking: false,
        multiwayPostflopV2: false,
      },
      policyVersion: 'def',
    });
    const dOff = decideExpertMultiwayPostflop({
      obs: obs4w,
      ctx: { rng: () => createXoshiro256StarStar('mw-def-eq').nextFloat(), speed: 'instant', timeBudgetMs: 120, allowAdaptation: false },
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        sizingAwareBetTracking: false,
        multiwayPostflopV2: false,
        multiwayOverrides: {
          useSharedRangeTracker: false,
          symmetricStratifiedMw: false,
          turnMultiwayDcfr: false,
        },
      },
      policyVersion: 'def',
    });
    assert.deepEqual(dOff.action, dDef.action);
    assert.deepEqual(dOff.actionProbs, dDef.actionProbs);
    assert.deepEqual(dOff.evByAction, dDef.evByAction);
  });

  it('matches promoted expert-v1.0.6 defaults bit-for-bit to RT_SIZE_MW2_B20 in 6-max and expert-v1.0.5 in HU', async () => {
    await ensureSolverAssetsLoaded();
    const defPolicy = createExpertPolicy({ id: 'expert_v106_default' });
    assert.equal(defPolicy.version, 'expert-v1.0.6');
    const explicitRtSizeMw2Policy = createExpertPolicy({
      id: 'expert_rt_size_mw2_b20',
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        sizingAwareBetTracking: false,
        multiwayPostflopV2: false,
        rangeTrackingOverrides: { sizingAwareBetTracking: true },
        multiwayOverrides: {
          useSharedRangeTracker: true,
          subsetBetEv: true,
          defenseBurden: 0.2,
          mwSizingAndDiscipline: true,
        },
      },
    });
    const v105Policy = createExpertPolicy({
      id: 'expert_v105_ref',
      params: {
        ...DEFAULT_EXPERT_PARAMS,
        nativeMultiwayPostflop: true,
        sizingAwareBetTracking: false,
        multiwayPostflopV2: false,
      },
    });

    // 1. 6-max multiway & overall decision parity: default v1.0.6 === explicit RT_SIZE_MW2_B20
    const prng6 = createXoshiro256StarStar('v106-6m-parity');
    const rng6 = () => prng6.nextFloat();
    let table6: PokerTableState = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 6,
      arenaFormat: 'cash',
      startingStackBb: 100,
      botArchetypes: ['Balanced Reg', 'Tight-Aggressive', 'Loose-Aggressive', 'Calling Station', 'Tight Nit'],
    });
    let mwSpots = 0;
    let totalSpots6 = 0;
    for (let h = 0; h < 250 && (mwSpots < 25 || totalSpots6 < 60); h++) {
      table6 = startNewHand(table6, rng6);
      let steps = 0;
      while (
        table6.phase !== 'SHOWDOWN' &&
        table6.phase !== 'IDLE' &&
        table6.actingSeatIndex !== null &&
        steps < 40
      ) {
        steps++;
        const actor = table6.actingSeatIndex;
        const obs = createPokerObservation(table6, actor);
        const seed = `v106-6m-${h}-${steps}`;
        const origNow = performance.now;
        performance.now = () => 0;
        let dDef: ReturnType<typeof defPolicy.decide>;
        let dExp: ReturnType<typeof explicitRtSizeMw2Policy.decide>;
        try {
          dDef = defPolicy.decide(obs, {
            rng: () => createXoshiro256StarStar(seed).nextFloat(),
            speed: 'instant',
          });
          dExp = explicitRtSizeMw2Policy.decide(obs, {
            rng: () => createXoshiro256StarStar(seed).nextFloat(),
            speed: 'instant',
          });
        } finally {
          performance.now = origNow;
        }
        assert.deepEqual(dDef.action, dExp.action, `6M action mismatch at ${seed}`);
        assert.deepEqual(dDef.actionProbs, dExp.actionProbs, `6M probs mismatch at ${seed}`);
        assert.deepEqual(dDef.evByAction, dExp.evByAction, `6M ev mismatch at ${seed}`);
        if (dDef.provenance === 'multiway_native_ev') mwSpots++;
        totalSpots6++;
        table6 = applyPlayerAction(table6, actor, dDef.action.type, dDef.action.raiseToBb);
      }
    }
    assert.ok(mwSpots >= 25, `Expected >= 25 multiway spots, got ${mwSpots}`);

    // 2. HU 100BB exact parity: default v1.0.6 === v1.0.5
    const prng2 = createXoshiro256StarStar('v106-hu-parity');
    const rng2 = () => prng2.nextFloat();
    let table2: PokerTableState = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 2,
      arenaFormat: 'cash',
      startingStackBb: 100,
      botArchetypes: ['Balanced Reg'],
    });
    let huSpots = 0;
    for (let h = 0; h < 20 && huSpots < 50; h++) {
      table2 = startNewHand(table2, rng2);
      let steps = 0;
      while (
        table2.phase !== 'SHOWDOWN' &&
        table2.phase !== 'IDLE' &&
        table2.actingSeatIndex !== null &&
        steps < 40
      ) {
        steps++;
        const actor = table2.actingSeatIndex;
        const obs = createPokerObservation(table2, actor);
        const seed = `v106-hu-${h}-${steps}`;
        const origNow = performance.now;
        performance.now = () => 0;
        let dDef: ReturnType<typeof defPolicy.decide>;
        let d105: ReturnType<typeof v105Policy.decide>;
        try {
          dDef = defPolicy.decide(obs, {
            rng: () => createXoshiro256StarStar(seed).nextFloat(),
            speed: 'instant',
          });
          d105 = v105Policy.decide(obs, {
            rng: () => createXoshiro256StarStar(seed).nextFloat(),
            speed: 'instant',
          });
        } finally {
          performance.now = origNow;
        }
        assert.deepEqual(dDef.action, d105.action, `HU action mismatch at ${seed}`);
        assert.deepEqual(dDef.actionProbs, d105.actionProbs, `HU probs mismatch at ${seed}`);
        assert.deepEqual(dDef.evByAction, d105.evByAction, `HU ev mismatch at ${seed}`);
        huSpots++;
        table2 = applyPlayerAction(table2, actor, dDef.action.type, dDef.action.raiseToBb);
      }
    }
    assert.ok(huSpots >= 40, `Expected >= 40 HU spots, got ${huSpots}`);
  });
});
