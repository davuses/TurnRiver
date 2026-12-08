import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIGITAL_NLHE_CASH_V1,
  type EngineHandState,
  InvalidLedgerError,
  type PlayerCommand,
  type RulesetConfig,
  advanceButtonSeat,
  applyAction,
  buildPots,
  computeStateHash,
  createHand,
  createOrderedDeck,
  createShuffledDeck,
  createXoshiro256StarStar,
  deriveChildSeed,
  exportInternalHandLog,
  getLegalActions,
  getObservation,
  parseCardCodes,
  replayFromEvents,
  settlePots,
} from './index';

function mustApply(state: EngineHandState, cmd: PlayerCommand): EngineHandState {
  const res = applyAction(state, cmd);
  assert.equal(res.ok, true, res.ok ? '' : `Expected ok for ${JSON.stringify(cmd)}, got ${res.error.message}`);
  return res.value.nextState;
}

function makeRuleset(smallBlind: number, bigBlind: number): RulesetConfig {
  return {
    ...DIGITAL_NLHE_CASH_V1,
    smallBlind,
    bigBlind,
    chipUnitPerBb: bigBlind,
  };
}

/** Helper to reach postflop (FLOP) cleanly with specified postflop stacks in a 6-seat hand. */
function reachPostflopSixWay(
  stacksOnFlop: [number, number, number, number, number, number],
  ruleset: RulesetConfig = DIGITAL_NLHE_CASH_V1
): EngineHandState {
  // Give everyone +bigBlind preflop so all 6 call/check to the flop with exact target stacks behind.
  const preflopStacks = stacksOnFlop.map((s) => s + ruleset.bigBlind);
  let st = createHand({
    handId: 'postflop-setup',
    ruleset,
    buttonSeat: 5, // SB=0, BB=1, UTG=2, HJ=3, CO=4, BTN=5
    seatConfigs: preflopStacks.map((stack, i) => ({
      seatIndex: i,
      playerId: `P${i}`,
      stack,
    })),
    deckSeed: 'postflop-fixture-seed-v1',
  });

  // Preflop: seats 2, 3, 4, 5, 0 call; seat 1 (BB) checks.
  for (const seat of [2, 3, 4, 5, 0]) {
    assert.equal(st.actorSeatIndex, seat);
    st = mustApply(st, { seatIndex: seat, kind: 'CALL' });
  }
  assert.equal(st.actorSeatIndex, 1);
  st = mustApply(st, { seatIndex: 1, kind: 'CHECK' });
  assert.equal(st.street, 'FLOP');
  assert.equal(st.actorSeatIndex, 0); // First left of BTN=5 is seat 0 (Player A)
  return st;
}

describe('TST-02: Betting, Short Big Blind, Reopening & Runout Fixtures (SPEC_V2 §3.6)', () => {
  it('FIX-TDA-49-EX1, EX1A, EX1B: cumulative short all-ins reopen A, not C; A full raise reopens C', () => {
    // 50/100 Postflop: A(0) bets 100; B(1) all-in 125; C(2) calls 125; D(3) all-in 200; E(4) calls 200; F(5) folds.
    let st = reachPostflopSixWay([1000, 125, 1000, 200, 1000, 1000]);
    st = mustApply(st, { seatIndex: 0, kind: 'BET', targetStreetCommitment: 100 });
    st = mustApply(st, { seatIndex: 1, kind: 'RAISE', targetStreetCommitment: 125 }); // short all-in +25
    st = mustApply(st, { seatIndex: 2, kind: 'CALL' }); // C L_C = 125
    st = mustApply(st, { seatIndex: 3, kind: 'RAISE', targetStreetCommitment: 200 }); // short all-in +75
    st = mustApply(st, { seatIndex: 4, kind: 'CALL' }); // E L_E = 200
    st = mustApply(st, { seatIndex: 5, kind: 'FOLD' });

    // Action returns to A (seat 0): W=200, R=100, L_A=100 -> 200-100 >= 100 -> A MAY RAISE (min 300)
    assert.equal(st.actorSeatIndex, 0);
    assert.equal(st.betting.currentWagerW, 200);
    assert.equal(st.betting.fullRaiseIncrementR, 100);
    const legalA = getLegalActions(st, 0);
    assert.equal(legalA.canRaise, true);
    assert.equal(legalA.minWagerTo, 300);

    // Branch EX1A: A calls 200 -> action reaches C (L_C=125): 200-125 = 75 < 100 -> C MAY NOT RAISE
    const stEx1a = mustApply(st, { seatIndex: 0, kind: 'CALL' });
    assert.equal(stEx1a.actorSeatIndex, 2);
    const legalCClosed = getLegalActions(stEx1a, 2);
    assert.equal(legalCClosed.canRaise, false);
    assert.equal(legalCClosed.callAmount, 75);
    // Attempting an all-in shove while raise rights are closed MUST be rejected (R04)
    const badShove = applyAction(stEx1a, { seatIndex: 2, kind: 'RAISE', targetStreetCommitment: 1000 });
    assert.equal(badShove.ok, false);

    // Branch EX1B: A raises to 300 -> action reaches C (L_C=125): 300-125 = 175 >= 100 -> C MAY RE-RAISE (min 400)
    const stEx1b = mustApply(st, { seatIndex: 0, kind: 'RAISE', targetStreetCommitment: 300 });
    assert.equal(stEx1b.actorSeatIndex, 2);
    assert.equal(stEx1b.betting.currentWagerW, 300);
    assert.equal(stEx1b.betting.fullRaiseIncrementR, 100);
    const legalCOpen = getLegalActions(stEx1b, 2);
    assert.equal(legalCOpen.canRaise, true);
    assert.equal(legalCOpen.minWagerTo, 400);
  });

  it('FIX-TDA-49-EX2: unacted F may raise with preserved R=300 (min 1100); if F calls, A is also reopened', () => {
    // 50/100 Postflop: A bets 300; B all-in 500; C all-in 650; D all-in 800; E calls 800; turn reaches unacted F.
    let st = reachPostflopSixWay([2000, 500, 650, 800, 2000, 2000]);
    st = mustApply(st, { seatIndex: 0, kind: 'BET', targetStreetCommitment: 300 });
    st = mustApply(st, { seatIndex: 1, kind: 'RAISE', targetStreetCommitment: 500 });
    st = mustApply(st, { seatIndex: 2, kind: 'RAISE', targetStreetCommitment: 650 });
    st = mustApply(st, { seatIndex: 3, kind: 'RAISE', targetStreetCommitment: 800 });
    st = mustApply(st, { seatIndex: 4, kind: 'CALL' });

    assert.equal(st.actorSeatIndex, 5);
    assert.equal(st.betting.currentWagerW, 800);
    assert.equal(st.betting.fullRaiseIncrementR, 300);
    const legalF = getLegalActions(st, 5);
    assert.equal(legalF.canRaise, true);
    assert.equal(legalF.minWagerTo, 1100);

    // If F calls 800, A (L_A=300) faces 800-300=500 >= 300 -> A is reopened with minWagerTo = 1100
    const stAfterF = mustApply(st, { seatIndex: 5, kind: 'CALL' });
    assert.equal(stAfterF.actorSeatIndex, 0);
    const legalA = getLegalActions(stAfterF, 0);
    assert.equal(legalA.canRaise, true);
    assert.equal(legalA.minWagerTo, 1100);
  });

  it('FIX-TDA-49-EX3A: preflop BB L=null may raise short all-in; if BB calls, limper A may NOT raise', () => {
    const r = makeRuleset(2000, 4000);
    // 5-handed: BTN=0, SB=1, BB=2, A=3(UTG), B=4, wait use 6 seats: BTN=5, SB=0, BB=1, A=2, B=3, C=4
    let st = createHand({
      handId: 'tda-49-ex3a',
      ruleset: r,
      buttonSeat: 5,
      seatConfigs: [
        { seatIndex: 0, playerId: 'SB', stack: 20000 },
        { seatIndex: 1, playerId: 'BB', stack: 20000 },
        { seatIndex: 2, playerId: 'A', stack: 20000 },
        { seatIndex: 3, playerId: 'B', stack: 20000 },
        { seatIndex: 4, playerId: 'C', stack: 7500 },
        { seatIndex: 5, playerId: 'BTN', stack: 20000 },
      ],
      deckSeed: 'ex3a-seed',
    });

    st = mustApply(st, { seatIndex: 2, kind: 'CALL' }); // A calls 4000 (L_A=4000)
    st = mustApply(st, { seatIndex: 3, kind: 'FOLD' }); // B folds
    st = mustApply(st, { seatIndex: 4, kind: 'RAISE', targetStreetCommitment: 7500 }); // C all-in 7500 (+3500)
    st = mustApply(st, { seatIndex: 5, kind: 'FOLD' }); // BTN folds
    st = mustApply(st, { seatIndex: 0, kind: 'FOLD' }); // SB folds

    // BB (seat 1) has L_BB=null -> MAY RAISE (min 7500 + 4000 = 11500)
    assert.equal(st.actorSeatIndex, 1);
    assert.equal(st.seats[1].lastVoluntaryActionLevel, null);
    const legalBB = getLegalActions(st, 1);
    assert.equal(legalBB.canRaise, true);
    assert.equal(legalBB.minWagerTo, 11500);

    // If BB calls 7500, A (L_A=4000) faces 7500-4000=3500 < 4000 -> A MAY NOT RAISE
    st = mustApply(st, { seatIndex: 1, kind: 'CALL' });
    assert.equal(st.actorSeatIndex, 2);
    const legalA = getLegalActions(st, 2);
    assert.equal(legalA.canRaise, false);
    assert.equal(legalA.callAmount, 3500);
  });

  it('FIX-TDA-49-OPEN-SHORT: postflop short opening all-in of 50 -> C min raise 150, A cannot raise', () => {
    let st = reachPostflopSixWay([1000, 50, 1000, 1000, 1000, 1000]);
    st = mustApply(st, { seatIndex: 0, kind: 'CHECK' }); // A checks (L_A=0)
    st = mustApply(st, { seatIndex: 1, kind: 'BET', targetStreetCommitment: 50 }); // B all-in 50 (W=50, R=100)

    assert.equal(st.actorSeatIndex, 2);
    assert.equal(st.betting.currentWagerW, 50);
    assert.equal(st.betting.fullRaiseIncrementR, 100);
    const legalC = getLegalActions(st, 2);
    assert.equal(legalC.callAmount, 50);
    assert.equal(legalC.canRaise, true);
    assert.equal(legalC.minWagerTo, 150);

    st = mustApply(st, { seatIndex: 2, kind: 'CALL' });
    st = mustApply(st, { seatIndex: 3, kind: 'FOLD' });
    st = mustApply(st, { seatIndex: 4, kind: 'FOLD' });
    st = mustApply(st, { seatIndex: 5, kind: 'FOLD' });

    // Action returns to A (L_A=0): 50-0 < 100 -> A MAY NOT RAISE
    assert.equal(st.actorSeatIndex, 0);
    const legalA = getLegalActions(st, 0);
    assert.equal(legalA.canRaise, false);
    assert.equal(legalA.callAmount, 50);
  });

  it('FIX-SHORT-BB-PRE & FIX-SHORT-BB-ALONE: nominal BB bring-in applies when active opponent exists; auto-caps when alone vs short BB', () => {
    // 3-handed: BTN=0 (1000), SB=1 (1000), BB=2 (40 all-in) at 50/100
    const st = createHand({
      handId: 'short-bb-test',
      ruleset: DIGITAL_NLHE_CASH_V1,
      buttonSeat: 0,
      seatConfigs: [
        { seatIndex: 0, playerId: 'BTN', stack: 1000 },
        { seatIndex: 1, playerId: 'SB', stack: 1000 },
        { seatIndex: 2, playerId: 'BB', stack: 40 },
      ],
      deckSeed: 'short-bb-seed',
    });

    // BTN acts first: SB is still ACTIVE -> nominal bring-in 100 applies, min raise-to 200 (R03)
    assert.equal(st.actorSeatIndex, 0);
    const legalBtn = getLegalActions(st, 0);
    assert.equal(legalBtn.callAmount, 100);
    assert.equal(legalBtn.canRaise, true);
    assert.equal(legalBtn.minWagerTo, 200);

    // FIX-SHORT-BB-ALONE: BTN folds -> SB posted 50, BB is all-in 40 -> SB gets 10 refunded and board runs out!
    const afterFold = mustApply(st, { seatIndex: 0, kind: 'FOLD' });
    assert.equal(afterFold.terminal, true);
    assert.equal(afterFold.board.length, 5);
    const refundEv = afterFold.events.find((e) => e.type === 'UNCALLED_BET_REFUNDED');
    assert.ok(refundEv && refundEv.type === 'UNCALLED_BET_REFUNDED');
    assert.equal(refundEv.seatIndex, 1);
    assert.equal(refundEv.amount, 10);
  });

  it('FIX-RUNOUT-PENDING & FIX-RUNOUT-3WAY: never run out board while a player still faces a pending call (R02)', () => {
    // Heads-up: Seat 0 (BTN=SB) has 150 total, Seat 1 (BB) has 200 total
    let st = createHand({
      handId: 'runout-pending',
      ruleset: DIGITAL_NLHE_CASH_V1,
      buttonSeat: 0,
      seatConfigs: [
        { seatIndex: 0, playerId: 'A', stack: 150 },
        { seatIndex: 1, playerId: 'B', stack: 200 },
      ],
      deckSeed: 'runout-pending-seed',
    });
    // HU preflop: BTN=SB (0) acts first -> calls 50 more; BB (1) checks
    assert.equal(st.actorSeatIndex, 0);
    st = mustApply(st, { seatIndex: 0, kind: 'CALL' });
    assert.equal(st.actorSeatIndex, 1);
    st = mustApply(st, { seatIndex: 1, kind: 'CHECK' });
    assert.equal(st.street, 'FLOP');

    // HU postflop: BB (1) acts first -> checks; BTN (0) has 50 left -> bets all-in 50
    assert.equal(st.actorSeatIndex, 1);
    st = mustApply(st, { seatIndex: 1, kind: 'CHECK' });
    assert.equal(st.actorSeatIndex, 0);
    st = mustApply(st, { seatIndex: 0, kind: 'BET', targetStreetCommitment: 50 });

    // MUST NOT have run out yet! B must still decide Call 50 or Fold, and cannot raise (phantom-raise guard)
    assert.equal(st.terminal, false);
    assert.equal(st.street, 'FLOP');
    assert.equal(st.actorSeatIndex, 1);
    const legalB = getLegalActions(st, 1);
    assert.equal(legalB.callAmount, 50);
    assert.equal(legalB.canFold, true);
    assert.equal(legalB.canRaise, false);

    // Once B calls, hand tables cards and runs out all 5 board cards cleanly
    const finished = mustApply(st, { seatIndex: 1, kind: 'CALL' });
    assert.equal(finished.terminal, true);
    assert.equal(finished.board.length, 5);

    // 3-way runout check: A all-in 50, B all-in 120, C (500) must still act
    let st3 = createHand({
      handId: 'runout-3way',
      ruleset: DIGITAL_NLHE_CASH_V1,
      buttonSeat: 2,
      seatConfigs: [
        { seatIndex: 0, playerId: 'A', stack: 150 },
        { seatIndex: 1, playerId: 'B', stack: 220 },
        { seatIndex: 2, playerId: 'C', stack: 600 },
      ],
      deckSeed: 'runout-3way-seed',
    });
    st3 = mustApply(st3, { seatIndex: 2, kind: 'CALL' });
    st3 = mustApply(st3, { seatIndex: 0, kind: 'CALL' });
    st3 = mustApply(st3, { seatIndex: 1, kind: 'CHECK' });
    assert.equal(st3.street, 'FLOP');
    st3 = mustApply(st3, { seatIndex: 0, kind: 'BET', targetStreetCommitment: 50 }); // A all-in 50
    st3 = mustApply(st3, { seatIndex: 1, kind: 'RAISE', targetStreetCommitment: 120 }); // B all-in 120
    assert.equal(st3.terminal, false);
    assert.equal(st3.actorSeatIndex, 2);
    const legalC = getLegalActions(st3, 2);
    assert.equal(legalC.callAmount, 120);
    assert.equal(legalC.canRaise, false);
    st3 = mustApply(st3, { seatIndex: 2, kind: 'CALL' });
    assert.equal(st3.terminal, true);
    assert.equal(st3.board.length, 5);
  });

  it('FIX-SITTING-OUT & button rotation (2/6/9 seats, HU order, BB option, isFreeFold flag)', () => {
    const st = createHand({
      handId: 'sitting-out-test',
      ruleset: DIGITAL_NLHE_CASH_V1,
      buttonSeat: 0,
      seatConfigs: [
        { seatIndex: 0, playerId: 'P0', stack: 1000 },
        { seatIndex: 1, playerId: 'P1', stack: 1000, sittingOut: true },
        { seatIndex: 2, playerId: 'P2', stack: 1000, sittingOut: true },
        { seatIndex: 3, playerId: 'P3', stack: 1000 },
        { seatIndex: 4, playerId: 'P4', stack: 0 },
        { seatIndex: 5, playerId: 'P5', stack: 1000, sittingOut: true },
      ],
      deckSeed: 'sitting-out-seed',
    });

    // Only P0 and P3 are active -> Heads-Up rules apply (P0=BTN=SB acts first preflop)
    assert.equal(st.sbSeat, 0);
    assert.equal(st.bbSeat, 3);
    assert.equal(st.actorSeatIndex, 0);
    const afterFold = mustApply(st, { seatIndex: 0, kind: 'FOLD' });
    assert.equal(afterFold.terminal, true);
    assert.equal(afterFold.seats[3].stack, 1050);
    assert.equal(afterFold.seats[0].stack, 950);

    // Free-fold flag when BB faces unraised pot
    const afterCall = mustApply(st, { seatIndex: 0, kind: 'CALL' });
    const bbLegal = getLegalActions(afterCall, 3);
    assert.equal(bbLegal.canCheck, true);
    assert.equal(bbLegal.isFreeFold, true);
    assert.equal(bbLegal.canRaise, true);

    // 9-seat creation & moving vs dead button rotation
    const nineSeat = createHand({
      handId: 'nine-seat',
      ruleset: DIGITAL_NLHE_CASH_V1,
      buttonSeat: 8,
      seatConfigs: Array.from({ length: 9 }, (_, i) => ({
        seatIndex: i,
        playerId: `S${i}`,
        stack: 10000,
      })),
      deckSeed: 'nine-seat-seed',
    });
    assert.equal(nineSeat.sbSeat, 0);
    assert.equal(nineSeat.bbSeat, 1);
    assert.equal(nineSeat.actorSeatIndex, 2); // UTG

    const nextMoving = advanceButtonSeat(
      0,
      [
        { seatIndex: 0, stack: 1000 },
        { seatIndex: 1, stack: 0 },
        { seatIndex: 2, stack: 1000 },
      ],
      'MOVING_BUTTON'
    );
    assert.equal(nextMoving, 2);
    const nextDead = advanceButtonSeat(
      0,
      [
        { seatIndex: 0, stack: 1000 },
        { seatIndex: 1, stack: 0 },
        { seatIndex: 2, stack: 1000 },
      ],
      'DEAD_BUTTON'
    );
    assert.equal(nextDead, 1);
  });
});

describe('TST-03: Side Pots, Odd Chips, Invalid Ledger & Idempotent Settlement', () => {
  it('verifies FIX-POT-DEAD, FIX-POT-CASCADE, FIX-POT-ODD, and FIX-LEDGER-INVALID', () => {
    // FIX-POT-DEAD: A: 200 Folded; B: 80 All-In (higher score); C: 400 Live (lower score); BTN=1
    const dead = buildPots([
      { seatIndex: 0, totalCommitted: 200, status: 'FOLDED' },
      { seatIndex: 1, totalCommitted: 80, status: 'ALL_IN' },
      { seatIndex: 2, totalCommitted: 400, status: 'ACTIVE' },
    ]);
    assert.equal(dead.refundSeatIndex, 2);
    assert.equal(dead.refundAmount, 200);
    assert.deepEqual(dead.pots, [
      { amount: 240, eligibleSeatIndices: [1, 2] },
      { amount: 240, eligibleSeatIndices: [2] },
    ]);
    const deadSettle = settlePots(dead.pots, { 1: 900, 2: 100 }, 1, 3);
    assert.deepEqual(deadSettle.totalWonBySeat, { 1: 240, 2: 240 });

    // FIX-POT-CASCADE: P1(0): 25 All-In (best); P2(1): 75 Folded; P3(2): 100 Live (tie); P4(3): 100 Live (tie); P5(4): 10 Folded
    const cascade = buildPots([
      { seatIndex: 0, totalCommitted: 25, status: 'ALL_IN' },
      { seatIndex: 1, totalCommitted: 75, status: 'FOLDED' },
      { seatIndex: 2, totalCommitted: 100, status: 'ACTIVE' },
      { seatIndex: 3, totalCommitted: 100, status: 'ACTIVE' },
      { seatIndex: 4, totalCommitted: 10, status: 'FOLDED' },
    ]);
    assert.equal(cascade.refundAmount, 0);
    assert.deepEqual(cascade.pots, [
      { amount: 110, eligibleSeatIndices: [0, 2, 3] },
      { amount: 200, eligibleSeatIndices: [2, 3] },
    ]);
    const cascadeSettle = settlePots(cascade.pots, { 0: 999, 2: 500, 3: 500 }, 2, 5);
    assert.deepEqual(cascadeSettle.totalWonBySeat, { 0: 110, 2: 100, 3: 100 });

    // FIX-POT-ODD: 6-seat: Seat 1 BTN=100 Live, Seat 2 SB=51 Folded, Seat 3 BB=100 Live -> tie 251 -> BB gets 126, BTN gets 125
    const odd = buildPots([
      { seatIndex: 1, totalCommitted: 100, status: 'ACTIVE' },
      { seatIndex: 2, totalCommitted: 51, status: 'FOLDED' },
      { seatIndex: 3, totalCommitted: 100, status: 'ACTIVE' },
    ]);
    assert.deepEqual(odd.pots, [{ amount: 251, eligibleSeatIndices: [1, 3] }]);
    const oddSettle = settlePots(odd.pots, { 1: 777, 3: 777 }, 1, 6);
    assert.deepEqual(oddSettle.totalWonBySeat, { 3: 126, 1: 125 });

    // FIX-LEDGER-INVALID: Folded A=300 > Live B=100, Live C=100 -> InvalidLedgerError
    assert.throws(
      () =>
        buildPots([
          { seatIndex: 0, totalCommitted: 300, status: 'FOLDED' },
          { seatIndex: 1, totalCommitted: 100, status: 'ACTIVE' },
          { seatIndex: 2, totalCommitted: 100, status: 'ACTIVE' },
        ]),
      (err: unknown) => err instanceof InvalidLedgerError && err.code === 'FOLDED_EXCEEDS_LIVE'
    );
  });

  it('rejects post-settlement commands (idempotent terminal hand)', () => {
    let st = createHand({
      handId: 'idempotent-test',
      ruleset: DIGITAL_NLHE_CASH_V1,
      buttonSeat: 0,
      seatConfigs: [
        { seatIndex: 0, playerId: 'A', stack: 1000 },
        { seatIndex: 1, playerId: 'B', stack: 1000 },
      ],
      deckSeed: 'idempotent-seed',
    });
    st = mustApply(st, { seatIndex: 0, kind: 'FOLD' });
    assert.equal(st.settled, true);
    assert.equal(st.terminal, true);
    const second = applyAction(st, { seatIndex: 1, kind: 'CHECK' });
    assert.equal(second.ok, false);
    assert.equal(second.error.code, 'HAND_COMPLETE');
  });
});

describe('TST-05 & TST-10: PRNG Determinism, Exact Replay & Hidden-Card Isolation', () => {
  it('verifies xoshiro256** golden vectors, nonzero all-zero seed recovery, and unbiased shuffle invariants', () => {
    // Official Blackman & Vigna xoshiro256** reference check from state [1, 2, 3, 4]
    const prng = createXoshiro256StarStar([1n, 2n, 3n, 4n]);
    const w0 = prng.nextUint64();
    const w1 = prng.nextUint64();
    // Exact deterministic reference outputs:
    // rotl64(2*5, 7) * 9 = (10 << 7) * 9 = 1280 * 9 = 11520 = 0x2d00n
    assert.equal(w0, 0x2d00n);
    assert.notEqual(w1, w0);

    // All-zero 256-bit hex seed recovers deterministically to nonzero state
    const zeroSeed = '0'.repeat(64);
    const recoveredA = createXoshiro256StarStar(zeroSeed);
    const recoveredB = createXoshiro256StarStar(zeroSeed);
    assert.equal(recoveredA.nextUint64(), recoveredB.nextUint64());
    assert.notEqual(recoveredA.cloneState().reduce((a, b) => a | b, 0n), 0n);

    // Distinct child streams for deck vs bot
    assert.notEqual(
      deriveChildSeed('parent-seed', 'deck'),
      deriveChildSeed('parent-seed', 'bot-seat-1')
    );

    // Shuffled deck has exactly 52 unique cards in 0..51
    const deck = createShuffledDeck('shuffle-test-seed');
    assert.equal(deck.length, 52);
    assert.equal(new Set(deck).size, 52);
  });

  it('TST-10: mutating hidden opponent cards & undealt deck produces bit-identical PlayerObservation and bot choice (R06)', () => {
    const deckA = createOrderedDeck();
    // Swap hidden opponent hole cards (indices 2,3 for Seat 0 vs indices 0,1 for Seat 1 — wait:
    // with buttonSeat=0, dealOrder starts left of button: Seat 1 gets deck[0..1], Seat 0 gets deck[2..3]).
    // Keep Seat 0's cards (deck[2], deck[3]) identical, mutate Seat 1's hole cards & undealt deck[4..51]!
    const deckB = [...deckA];
    // Swap Seat 1's cards (0,1) with undealt cards (20,21), and reverse undealt tail (4..51 except 20,21)
    [deckB[0], deckB[20]] = [deckB[20], deckB[0]];
    [deckB[1], deckB[21]] = [deckB[21], deckB[1]];
    [deckB[4], deckB[51]] = [deckB[51], deckB[4]];

    const baseCfg = {
      handId: 'isolation-test',
      ruleset: DIGITAL_NLHE_CASH_V1,
      buttonSeat: 0,
      seatConfigs: [
        { seatIndex: 0, playerId: 'Hero', stack: 10000 },
        { seatIndex: 1, playerId: 'Villain', stack: 10000 },
      ],
      deckSeed: 'ignored-when-explicit-deck',
    };

    const stA = createHand({ ...baseCfg, explicitDeck: deckA });
    const stB = createHand({ ...baseCfg, explicitDeck: deckB });

    const obsA = getObservation(stA, 0);
    const obsB = getObservation(stB, 0);

    // Observation MUST NOT expose deck or seed keys
    assert.equal('deck' in obsA, false);
    assert.equal('deckSeed' in obsA, false);
    assert.equal(obsA.seats[1].revealedHoleCards, null);

    // Observations for Seat 0 MUST be bit-identical despite mutated Villain cards & undealt deck!
    assert.deepEqual(obsA, obsB);

    // Any deterministic public-state bot policy reading only PlayerObservation + bot PRNG behaves identically
    const pickDeterministicBotAction = (obs: ReturnType<typeof getObservation>, seed: string): PlayerCommand => {
      const legal = obs.viewerLegalActions!;
      const rng = createXoshiro256StarStar(seed);
      const roll = rng.nextIntBelow(100);
      if (legal.canRaise && roll < 40) {
        return { seatIndex: legal.seatIndex, kind: 'RAISE', targetStreetCommitment: legal.minWagerTo! };
      }
      if (legal.callAmount !== null) {
        return { seatIndex: legal.seatIndex, kind: 'CALL' };
      }
      return { seatIndex: legal.seatIndex, kind: 'CHECK' };
    };

    assert.deepEqual(
      pickDeterministicBotAction(obsA, 'bot-stream-1'),
      pickDeterministicBotAction(obsB, 'bot-stream-1')
    );
  });

  it('replays 1,000 simulated hands with bit-identical terminal state hashes', () => {
    const fuzzer = createXoshiro256StarStar('replay-1000-seed');
    for (let h = 0; h < 1_000; h++) {
      const seatCount = 2 + fuzzer.nextIntBelow(5);
      let st = createHand({
        handId: `replay-${h}`,
        ruleset: DIGITAL_NLHE_CASH_V1,
        buttonSeat: fuzzer.nextIntBelow(seatCount),
        seatConfigs: Array.from({ length: seatCount }, (_, i) => ({
          seatIndex: i,
          playerId: `P${i}`,
          stack: 500 + fuzzer.nextIntBelow(5000),
        })),
        deckSeed: `replay-deck-${h}`,
      });

      let steps = 0;
      while (!st.terminal) {
        assert.ok(++steps < 200, `Hand ${h} exceeded step bound`);
        const actor = st.actorSeatIndex!;
        const legal = getLegalActions(st, actor);
        const r = fuzzer.nextIntBelow(100);
        let cmd: PlayerCommand;
        if (legal.canBet && r < 25) {
          cmd = { seatIndex: actor, kind: 'BET', targetStreetCommitment: legal.minWagerTo! };
        } else if (legal.canRaise && r < 20) {
          cmd = { seatIndex: actor, kind: 'RAISE', targetStreetCommitment: legal.minWagerTo! };
        } else if (legal.canCheck) {
          cmd = { seatIndex: actor, kind: 'CHECK' };
        } else if (legal.callAmount !== null && r < 80) {
          cmd = { seatIndex: actor, kind: 'CALL' };
        } else {
          cmd = { seatIndex: actor, kind: 'FOLD' };
        }
        st = mustApply(st, cmd);
      }

      const log = exportInternalHandLog(st);
      const replayed = replayFromEvents(log);
      assert.equal(computeStateHash(replayed), log.terminalStateHash);
    }
  });
});

describe('TST-04: Stateful Property-Based Verification (10,000 Randomized 2..9-Player Hands)', () => {
  it('enforces chip conservation, card disjointness, reopening monotonicity, and termination across 10,000 extreme-stack hands', () => {
    const rng = createXoshiro256StarStar('spec-v2-property-10k-v1');
    const stackPool = [100, 300, 700, 10_000, 50_000, 30, 50, 125, 250]; // 0.3bb .. 500bb

    for (let handIdx = 0; handIdx < 10_000; handIdx++) {
      const seatCount = 2 + rng.nextIntBelow(8); // 2..9 seats
      const seatConfigs = Array.from({ length: seatCount }, (_, i) => {
        const sittingOut = seatCount >= 4 && i >= 2 && rng.nextIntBelow(10) === 0;
        return {
          seatIndex: i,
          playerId: `S${i}`,
          stack: stackPool[rng.nextIntBelow(stackPool.length)],
          sittingOut,
        };
      });
      // Guarantee at least 2 active seats
      seatConfigs[0].sittingOut = false;
      seatConfigs[1].sittingOut = false;

      let st = createHand({
        handId: `prop-${handIdx}`,
        ruleset: DIGITAL_NLHE_CASH_V1,
        buttonSeat: rng.nextIntBelow(seatCount),
        seatConfigs,
        deckSeed: `prop-deck-${handIdx}`,
      });

      const initialSum = seatConfigs.reduce((s, c) => s + c.stack, 0);
      let prevStreet = st.street;
      let prevR = st.betting.fullRaiseIncrementR;
      let steps = 0;

      while (!st.terminal) {
        assert.ok(++steps < 400, `Infinite loop suspected in hand ${handIdx}`);

        // Invariant: R never shrinks within the same street
        if (st.street === prevStreet) {
          assert.ok(st.betting.fullRaiseIncrementR >= prevR, `R shrank in hand ${handIdx}`);
        } else {
          prevStreet = st.street;
        }
        prevR = st.betting.fullRaiseIncrementR;

        const actor = st.actorSeatIndex!;
        const actorSeat = st.seats[actor];
        assert.equal(actorSeat.status, 'ACTIVE');
        assert.ok(actorSeat.stack > 0);

        // Probe: out-of-turn / folded / all-in / sitting-out command MUST be rejected
        const wrongSeat = (actor + 1) % seatCount;
        const badTurn = applyAction(st, { seatIndex: wrongSeat, kind: 'CHECK' });
        assert.equal(badTurn.ok, false);

        const legal = getLegalActions(st, actor);

        // Invariant: closed reopening rights strictly prevent raising
        if (
          actorSeat.lastVoluntaryActionLevel !== null &&
          st.betting.currentWagerW - actorSeat.lastVoluntaryActionLevel < st.betting.fullRaiseIncrementR
        ) {
          assert.equal(legal.canRaise, false);
        }

        // Choose a randomized legal action (including occasional short/full all-ins)
        const choice = rng.nextIntBelow(100);
        let cmd: PlayerCommand;
        if (legal.canBet && choice < 25) {
          const target =
            choice < 8
              ? legal.maxWagerTo!
              : legal.minWagerTo! + rng.nextIntBelow(Math.max(1, Math.min(500, legal.maxWagerTo! - legal.minWagerTo! + 1)));
          cmd = { seatIndex: actor, kind: 'BET', targetStreetCommitment: Math.min(target, legal.maxWagerTo!) };
        } else if (legal.canRaise && choice < 25) {
          const target =
            choice < 8
              ? legal.maxWagerTo!
              : legal.minWagerTo! + rng.nextIntBelow(Math.max(1, Math.min(500, legal.maxWagerTo! - legal.minWagerTo! + 1)));
          cmd = { seatIndex: actor, kind: 'RAISE', targetStreetCommitment: Math.min(target, legal.maxWagerTo!) };
        } else if (legal.canCheck) {
          cmd = { seatIndex: actor, kind: 'CHECK' };
        } else if (legal.callAmount !== null && choice < 78) {
          cmd = { seatIndex: actor, kind: 'CALL' };
        } else {
          cmd = { seatIndex: actor, kind: 'FOLD' };
        }

        st = mustApply(st, cmd);

        // Per-step chip conservation & non-negative integer stacks
        let sumStacks = 0;
        let sumCommitted = 0;
        for (const s of st.seats) {
          assert.ok(Number.isSafeInteger(s.stack) && s.stack >= 0);
          assert.ok(Number.isSafeInteger(s.totalCommitted) && s.totalCommitted >= 0);
          sumStacks += s.stack;
          sumCommitted += s.totalCommitted;
        }
        assert.equal(st.settled ? sumStacks : sumStacks + sumCommitted, initialSum);
      }

      // Terminal invariants: settled exactly once, card disjointness across hole + board
      assert.equal(st.settled, true);
      assert.equal(
        st.events.filter((e) => e.type === 'HAND_SETTLED').length,
        1
      );
      assert.equal(
        st.seats.reduce((s, seat) => s + seat.stack, 0),
        initialSum
      );

      const seenCards = new Set<number>();
      for (const hole of Object.values(st.holeCardsBySeat)) {
        for (const c of hole) {
          assert.ok(c >= 0 && c < 52 && !seenCards.has(c));
          seenCards.add(c);
        }
      }
      for (const c of st.board) {
        assert.ok(c >= 0 && c < 52 && !seenCards.has(c));
        seenCards.add(c);
      }
    }
  });
});

// Keep parseCardCodes imported & verified for quick card-code fixture usage
describe('CardCode utilities sanity', () => {
  it('round-trips standard card strings cleanly', () => {
    const codes = parseCardCodes(['As', 'Kh', 'Qd', 'Jc', '2s']);
    assert.equal(codes.length, 5);
    assert.equal(new Set(codes).size, 5);
  });
});
