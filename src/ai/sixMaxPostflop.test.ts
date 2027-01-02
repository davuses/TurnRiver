import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseCardCodes } from '../domain/cards';
import { createXoshiro256StarStar } from '../domain/prng';
import {
  applyPlayerAction,
  createTableFromConfig,
  startNewHand,
  type ArenaConfig,
  type PokerTableState,
} from '../poker/tableEngine';
import type { Card } from '../poker/types';
import {
  cloneExpertParams,
  DEFAULT_EXPERT_PARAMS,
  validateAndClampExpertParams,
  type SixMaxPostflopOverrides,
} from './expertParams';
import { createExpertPolicy } from './expertPolicy';
import { createPokerObservation } from './observation';
import { ALL_COMBOS } from './rangeTracker';
import { ensureSolverAssetsLoaded } from './solverAssets';
import { solvePostflopComboDCFR } from './turnDcfrSolver';

function makeSixMaxPostflopState(opts: {
  board: [Card, Card, Card, ...Card[]];
  heroSeat: number;
  heroCards: [Card, Card];
  villainSeats: {
    seat: number;
    cards: [Card, Card];
    stackBb?: number;
    streetBetBb?: number;
    folded?: boolean;
    allIn?: boolean;
  }[];
  potBb: number;
  currentBetBb: number;
  buttonSeat: number;
  preflopAggressorSeat: number;
  actionLog: PokerTableState['actionLog'];
}): PokerTableState {
  const cfg: ArenaConfig = {
    tableSize: 6,
    startingStackBb: 100,
    arenaFormat: 'cash',
    poolPreset: 'custom',
    botArchetypes: ['Balanced Reg', 'Balanced Reg', 'Balanced Reg', 'Balanced Reg', 'Balanced Reg'],
    heroPositionLock: 'ROTATE',
    blindReadMode: false,
    fastFold: false,
    speed: 'instant',
    botDifficulty: 'expert',
  };
  const base = createTableFromConfig(cfg);
  const posByDist = ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'] as const;
  const seats = base.seats.map((s) => {
    const dist = (s.seatIndex - opts.buttonSeat + 6) % 6;
    const pos = posByDist[dist];
    if (s.seatIndex === opts.heroSeat) {
      return {
        ...s,
        name: 'Hero',
        isHero: true,
        archetype: 'Hero' as const,
        position: pos,
        cards: opts.heroCards,
        stackBb: 90,
        streetBetBb: 0,
        totalInvestedBb: 10,
        folded: false,
        allIn: false,
        actedThisStreet: false,
      };
    }
    const v = opts.villainSeats.find((vs) => vs.seat === s.seatIndex);
    if (v) {
      return {
        ...s,
        name: pos,
        isHero: false,
        archetype: 'Balanced Reg' as const,
        position: pos,
        cards: v.cards,
        stackBb: v.stackBb ?? 90,
        streetBetBb: v.streetBetBb ?? 0,
        totalInvestedBb: 10 + (v.streetBetBb ?? 0),
        folded: Boolean(v.folded),
        allIn: Boolean(v.allIn),
        actedThisStreet: (v.streetBetBb ?? 0) > 0,
      };
    }
    return {
      ...s,
      name: pos,
      isHero: false,
      archetype: 'Balanced Reg' as const,
      position: pos,
      cards: [
        { rank: '2', suit: 'c' },
        { rank: '3', suit: 'd' },
      ] as [Card, Card],
      stackBb: 100,
      streetBetBb: 0,
      totalInvestedBb: 0,
      folded: true,
      allIn: false,
      actedThisStreet: true,
    };
  });

  return {
    ...base,
    phase: opts.board.length === 3 ? 'FLOP' : opts.board.length === 4 ? 'TURN' : 'RIVER',
    handNumber: 42,
    buttonSeatIndex: opts.buttonSeat,
    actingSeatIndex: opts.heroSeat,
    board: opts.board,
    potBb: opts.potBb,
    currentBetBb: opts.currentBetBb,
    minRaiseBb: Math.max(1, opts.currentBetBb),
    preflopRaiseCount: 1,
    preflopAggressorSeatIndex: opts.preflopAggressorSeat,
    seats,
    actionLog: opts.actionLog,
  };
}

describe('SixMaxPostflopOverrides & Flop/Turn/MW upgrades', () => {
  it('round-trips sixMaxPostflopOverrides cleanly and leaves DEFAULT_EXPERT_PARAMS untouched', () => {
    assert.equal(DEFAULT_EXPERT_PARAMS.sixMaxPostflopOverrides, undefined);
    const ov: SixMaxPostflopOverrides = {
      flopAllInAndDonkFix: true,
      flopRaiseDiscipline: true,
      flopCbetDiscipline: true,
      flopComboDcfr: false,
      turnRaiseAndAllInDiscipline: true,
      turnSolveFromPreBetRootSixMax: false,
      mwAntiDonkAndRaiseDiscipline: true,
      sprGuardCbetAndMw: true,
      flopCbetKeepDryBluffs: true,
      flopRaiseSize28AndReraiseDisc: true,
      flopOopSmallCbetDefend: true,
    };
    const validated = validateAndClampExpertParams({ sixMaxPostflopOverrides: ov });
    assert.deepEqual(validated.sixMaxPostflopOverrides, ov);
    const cloned = cloneExpertParams(validated);
    assert.deepEqual(cloned.sixMaxPostflopOverrides, ov);
    assert.notEqual(cloned.sixMaxPostflopOverrides, validated.sixMaxPostflopOverrides);
  });

  it('turnDcfrSolver flop runout sampling covers >= 36 unique turn cards (no gcd(7,49) collapse)', () => {
    const board = parseCardCodes(['Ks', '9d', '4c']);
    const boardSet = new Set(board);
    const unseen: number[] = [];
    for (let c = 0; c < 52; c++) {
      if (!boardSet.has(c)) unseen.push(c);
    }
    const uLen = unseen.length;
    const seed = (board[0] * 73 + board[1] * 37 + board[2] * 19 + 7) % uLen;
    const stride1 = uLen % 11 !== 0 ? 11 : 13;
    const seenTurns = new Set<number>();
    for (let r = 0; r < 40; r++) {
      const idx1 = (seed + r * stride1) % uLen;
      seenTurns.add(unseen[idx1]);
    }
    assert.ok(seenTurns.size >= 36, `expected >=36 unique turns, got ${seenTurns.size}`);

    const oopRange = ALL_COMBOS.filter(
      (c) => !boardSet.has(c.c0) && !boardSet.has(c.c1) && c.preflopStrength >= 0.65
    )
      .slice(0, 14)
      .map((c) => ({ cards: [c.c0, c.c1] as const, weight: 1 }));
    const ipRange = ALL_COMBOS.filter(
      (c) => !boardSet.has(c.c0) && !boardSet.has(c.c1) && c.preflopStrength >= 0.55
    )
      .slice(0, 14)
      .map((c) => ({ cards: [c.c0, c.c1] as const, weight: 1 }));

    const solved = solvePostflopComboDCFR({
      boardCodes: board,
      potBb: 10,
      effectiveStackBb: 40,
      facingBetBb: 0,
      rootPlayer: 1,
      oopRange,
      ipRange,
      betFractions: [0.33, 0.75],
      maxIterations: 20,
      timeBudgetMs: 100,
      runoutSamples: 36,
    });
    assert.ok(solved.iterations > 0);
    assert.ok(solved.rootProbs.every((p) => Number.isFinite(p) && p >= 0));
  });

  it('flopAllInAndDonkFix folds weak air facing a flop check-raise all-in', async () => {
    await ensureSolverAssetsLoaded();
    const state = makeSixMaxPostflopState({
      board: [
        { rank: 'K', suit: 's' },
        { rank: '9', suit: 'd' },
        { rank: '4', suit: 'c' },
      ],
      heroSeat: 0,
      heroCards: [
        { rank: 'Q', suit: 'h' },
        { rank: 'J', suit: 'h' },
      ],
      villainSeats: [
        {
          seat: 2,
          cards: [
            { rank: '9', suit: 's' },
            { rank: '9', suit: 'c' },
          ],
          stackBb: 0,
          streetBetBb: 97.5,
          allIn: true,
        },
      ],
      potBb: 107,
      currentBetBb: 97.5,
      buttonSeat: 0,
      preflopAggressorSeat: 0,
      actionLog: [
        { street: 'preflop', seatName: 'SB', position: 'SB', text: 'Posts SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: 'BB', position: 'BB', text: 'Posts BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: 'Hero', position: 'BTN', text: 'Raises to 2.5bb', actionSpec: { kind: 'raise', amountBb: 2.5 } },
        { street: 'preflop', seatName: 'BB', position: 'BB', text: 'Calls 1.5bb', actionSpec: { kind: 'call', amountBb: 1.5 } },
        { street: 'flop', seatName: 'BB', position: 'BB', text: 'Checks', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: 'Hero', position: 'BTN', text: 'Bets 4bb', actionSpec: { kind: 'bet', amountBb: 4 } },
        { street: 'flop', seatName: 'BB', position: 'BB', text: 'Goes All-In to 97.5bb', actionSpec: { kind: 'all_in', amountBb: 97.5 } },
      ],
    });
    state.seats[0].streetBetBb = 4;
    state.seats[0].stackBb = 93.5;

    const obs = createPokerObservation(state, 0);
    const pol = createExpertPolicy({
      params: { sixMaxPostflopOverrides: { flopAllInAndDonkFix: true } },
    });
    const dec = pol.decide(obs, { rng: () => 0.5, speed: 'instant', timeBudgetMs: 200 });
    assert.equal(dec.action.type, 'fold');
  });

  it('flopRaiseDiscipline suppresses 3-bet spew with medium one-pair facing a flop check-raise', async () => {
    await ensureSolverAssetsLoaded();
    const state = makeSixMaxPostflopState({
      board: [
        { rank: 'K', suit: 's' },
        { rank: '8', suit: 'd' },
        { rank: '3', suit: 'c' },
      ],
      heroSeat: 0,
      heroCards: [
        { rank: 'K', suit: 'h' },
        { rank: 'T', suit: 'h' },
      ],
      villainSeats: [
        {
          seat: 2,
          cards: [
            { rank: '8', suit: 's' },
            { rank: '8', suit: 'c' },
          ],
          stackBb: 82.5,
          streetBetBb: 15,
        },
      ],
      potBb: 24.5,
      currentBetBb: 15,
      buttonSeat: 0,
      preflopAggressorSeat: 0,
      actionLog: [
        { street: 'preflop', seatName: 'SB', position: 'SB', text: 'Posts SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: 'BB', position: 'BB', text: 'Posts BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: 'Hero', position: 'BTN', text: 'Raises to 2.5bb', actionSpec: { kind: 'raise', amountBb: 2.5 } },
        { street: 'preflop', seatName: 'BB', position: 'BB', text: 'Calls 1.5bb', actionSpec: { kind: 'call', amountBb: 1.5 } },
        { street: 'flop', seatName: 'BB', position: 'BB', text: 'Checks', actionSpec: { kind: 'check' } },
        { street: 'flop', seatName: 'Hero', position: 'BTN', text: 'Bets 4bb', actionSpec: { kind: 'bet', amountBb: 4 } },
        { street: 'flop', seatName: 'BB', position: 'BB', text: 'Raises to 15bb', actionSpec: { kind: 'raise', amountBb: 15 } },
      ],
    });
    state.seats[0].streetBetBb = 4;
    state.seats[0].stackBb = 93.5;

    const obs = createPokerObservation(state, 0);
    const pol = createExpertPolicy({
      params: {
        sixMaxPostflopOverrides: {
          flopAllInAndDonkFix: true,
          flopRaiseDiscipline: true,
        },
      },
    });
    const dec = pol.decide(obs, { rng: () => 0.5, speed: 'instant', timeBudgetMs: 200 });
    assert.ok(
      dec.action.type === 'call' || dec.action.type === 'fold',
      `expected call or fold, got ${dec.action.type}`
    );
  });

  it('mwAntiDonkAndRaiseDiscipline checks weak/medium hands OOP to PFR behind in 3-way flop pots', async () => {
    await ensureSolverAssetsLoaded();
    const state = makeSixMaxPostflopState({
      board: [
        { rank: 'A', suit: 's' },
        { rank: '9', suit: 'd' },
        { rank: '4', suit: 'c' },
      ],
      heroSeat: 2,
      heroCards: [
        { rank: '9', suit: 'h' },
        { rank: '8', suit: 'h' },
      ],
      villainSeats: [
        {
          seat: 0,
          cards: [
            { rank: 'T', suit: 's' },
            { rank: 'T', suit: 'c' },
          ],
        },
        {
          seat: 4,
          cards: [
            { rank: 'A', suit: 'd' },
            { rank: 'Q', suit: 'c' },
          ],
        },
      ],
      potBb: 8,
      currentBetBb: 0,
      buttonSeat: 0,
      preflopAggressorSeat: 4,
      actionLog: [
        { street: 'preflop', seatName: 'SB', position: 'SB', text: 'Posts SB', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
        { street: 'preflop', seatName: 'BB', position: 'BB', text: 'Posts BB', actionSpec: { kind: 'post_bb', amountBb: 1 } },
        { street: 'preflop', seatName: 'HJ', position: 'HJ', text: 'Raises to 2.5bb', actionSpec: { kind: 'raise', amountBb: 2.5 } },
        { street: 'preflop', seatName: 'BTN', position: 'BTN', text: 'Calls 2.5bb', actionSpec: { kind: 'call', amountBb: 2.5 } },
        { street: 'preflop', seatName: 'Hero', position: 'BB', text: 'Calls 1.5bb', actionSpec: { kind: 'call', amountBb: 1.5 } },
      ],
    });

    const obs = createPokerObservation(state, 2);
    const pol = createExpertPolicy({
      params: {
        sixMaxPostflopOverrides: { mwAntiDonkAndRaiseDiscipline: true },
      },
    });
    const dec = pol.decide(obs, { rng: () => 0.5, speed: 'instant', timeBudgetMs: 200 });
    assert.equal(dec.action.type, 'check');
  });

  it('preserves bit-exact HU parity (dealtSeatCount === 2) with all sixMaxPostflopOverrides enabled', async () => {
    await ensureSolverAssetsLoaded();
    const basePol = createExpertPolicy();
    const candPol = createExpertPolicy({
      params: {
        sixMaxPostflopOverrides: {
          flopAllInAndDonkFix: true,
          flopRaiseDiscipline: true,
          flopCbetDiscipline: true,
          flopComboDcfr: true,
          turnRaiseAndAllInDiscipline: true,
          turnSolveFromPreBetRootSixMax: true,
          mwAntiDonkAndRaiseDiscipline: true,
          sprGuardCbetAndMw: true,
          flopCbetKeepDryBluffs: true,
          flopRaiseSize28AndReraiseDisc: true,
          flopOopSmallCbetDefend: true,
        },
      },
    });

    const cfg: ArenaConfig = {
      tableSize: 2,
      startingStackBb: 100,
      arenaFormat: 'cash',
      poolPreset: 'custom',
      botArchetypes: ['Balanced Reg'],
      heroPositionLock: 'ROTATE',
      blindReadMode: false,
      fastFold: false,
      speed: 'instant',
      botDifficulty: 'expert',
    };
    const prng = createXoshiro256StarStar('hu-parity-pf6-test-v1');
    let state = createTableFromConfig(cfg);
    state = {
      ...state,
      seats: state.seats.map((s) => ({
        ...s,
        isHero: false,
        archetype: 'Balanced Reg',
        stackBb: 100,
      })),
    };

    let comparedPostflop = 0;
    for (let h = 0; h < 20; h++) {
      state = { ...state, seats: state.seats.map((s) => ({ ...s, stackBb: 100 })) };
      state = startNewHand(state, () => prng.nextFloat());
      let guard = 0;
      while (state.phase !== 'SHOWDOWN' && state.phase !== 'IDLE' && state.actingSeatIndex !== null && guard++ < 60) {
        const si = state.actingSeatIndex;
        const obs = createPokerObservation(state, si);
        const rBase = createXoshiro256StarStar(`hu-dec:${h}:${guard}`);
        const rCand = createXoshiro256StarStar(`hu-dec:${h}:${guard}`);
        const dBase = basePol.decide(obs, { rng: () => rBase.nextFloat(), speed: 'instant', timeBudgetMs: 200 });
        const dCand = candPol.decide(obs, { rng: () => rCand.nextFloat(), speed: 'instant', timeBudgetMs: 200 });
        assert.deepEqual(dCand.action, dBase.action);
        if (obs.boardCodes.length >= 3) comparedPostflop++;
        state = applyPlayerAction(state, si, dBase.action.type, dBase.action.raiseToBb);
      }
    }
    assert.ok(comparedPostflop > 0);
  });
});
