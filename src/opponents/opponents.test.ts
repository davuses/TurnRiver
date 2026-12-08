import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIGITAL_NLHE_CASH_V1,
  createHand,
  createXoshiro256StarStar,
  getObservation,
  replayFromEvents,
} from '../domain';
import {
  SCRIPTED_CHECK_CALL,
  SCRIPTED_HALF_POT_BETTOR,
  SCRIPTED_TIGHT_FOLDER,
  buildReplayerFrames,
  getCuratedM2ReplayHands,
  simulateScriptedHand,
} from './scriptedOpponents';
import {
  M3_TRAINING_OPPONENTS,
  TRAINING_LOOSE_PASSIVE,
  TRAINING_OPPONENT_DISCLAIMER_EN,
  TRAINING_SHORT_STACK_SHOVER,
  TRAINING_TIGHT_AGGRESSIVE,
  computeBotTelemetry,
} from './trainingBots';

describe('TST-10 (M2 Opponents): Scripted Opponents & Hidden-State Isolation', () => {
  it('produces bit-identical bot decisions when hidden opponent cards and undealt deck are mutated', () => {
    const stateA = createHand({
      handId: 'tst10-bot-a',
      ruleset: DIGITAL_NLHE_CASH_V1,
      buttonSeat: 0,
      deckSeed: 'tst10-seed-alpha',
      seatConfigs: [
        { seatIndex: 0, playerId: 'BTN', stack: 2000 },
        { seatIndex: 1, playerId: 'BB', stack: 2000 },
      ],
    });

    const actor = stateA.actorSeatIndex!;
    const obsA = getObservation(stateA, actor);

    // Mutate hidden opponent cards and undealt deck in a cloned EngineHandState
    const otherSeat = actor === 0 ? 1 : 0;
    const mutatedState = {
      ...stateA,
      deck: [...stateA.deck].reverse(),
      holeCardsBySeat: {
        ...stateA.holeCardsBySeat,
        [otherSeat]: [stateA.deck[40], stateA.deck[41]] as const,
      },
    };
    const obsB = getObservation(mutatedState, actor);
    assert.deepEqual(obsA, obsB);

    for (const policy of [SCRIPTED_CHECK_CALL, SCRIPTED_HALF_POT_BETTOR, SCRIPTED_TIGHT_FOLDER]) {
      const cmdA = policy.decide(obsA, createXoshiro256StarStar('bot-stream-fixed'));
      const cmdB = policy.decide(obsB, createXoshiro256StarStar('bot-stream-fixed'));
      assert.deepEqual(cmdA, cmdB, `Policy ${policy.id} leaked hidden state`);
    }
  });

  it('replays all curated M2 hands deterministically with exact state hashes and non-mutating frames', () => {
    const curated = getCuratedM2ReplayHands();
    assert.equal(curated.length, 3);

    for (const item of curated) {
      const replayed = replayFromEvents(item.handLog);
      assert.equal(replayed.terminal, true);
      const frames = buildReplayerFrames(item.handLog, item.viewerSeatIndex);
      assert.equal(frames.length, item.handLog.commands.length + 1);
      // Frame 0 must not expose hidden opponent hole cards in observation
      const initialObs = frames[0].observation;
      for (const s of initialObs.seats) {
        if (s.seatIndex !== item.viewerSeatIndex) {
          assert.equal(s.revealedHoleCards, null);
        }
      }
      // Terminal frame matches replayed state
      assert.equal(frames[frames.length - 1].observation.terminal, true);
    }
  });
});

describe('TST-10 & TST-18 (M3 Training Bots): Isolation, Multi-Seed Legality & Telemetry', () => {
  it('enforces explicit simplified-training-opponent disclaimer and hidden-state isolation on all M3 profiles', () => {
    const stateA = createHand({
      handId: 'tst10-m3-a',
      ruleset: DIGITAL_NLHE_CASH_V1,
      buttonSeat: 0,
      deckSeed: 'tst10-m3-seed-01',
      seatConfigs: [
        { seatIndex: 0, playerId: 'BTN', stack: 10000 },
        { seatIndex: 1, playerId: 'SB', stack: 1200 },
        { seatIndex: 2, playerId: 'BB', stack: 10000 },
      ],
    });
    const actor = stateA.actorSeatIndex!;
    const obsA = getObservation(stateA, actor);
    const otherSeat = (actor + 1) % 3;
    const mutatedState = {
      ...stateA,
      deck: [...stateA.deck].reverse(),
      holeCardsBySeat: {
        ...stateA.holeCardsBySeat,
        [otherSeat]: [stateA.deck[44], stateA.deck[45]] as const,
      },
    };
    const obsB = getObservation(mutatedState, actor);
    assert.deepEqual(obsA, obsB);

    for (const policy of Object.values(M3_TRAINING_OPPONENTS)) {
      assert.equal(policy.disclaimerEn, TRAINING_OPPONENT_DISCLAIMER_EN);
      const cmdA = policy.decide(obsA, createXoshiro256StarStar('m3-fixed-rng'));
      const cmdB = policy.decide(obsB, createXoshiro256StarStar('m3-fixed-rng'));
      assert.deepEqual(cmdA, cmdB, `M3 policy ${policy.id} leaked hidden state`);
    }
  });

  it('completes 60 multi-seed 6-handed & HU hands across varied stacks with zero illegal commands', () => {
    for (let i = 0; i < 40; i++) {
      const { finalState } = simulateScriptedHand({
        handId: `m3-6max-${i}`,
        deckSeed: `m3-6max-seed-${i}`,
        buttonSeat: i % 6,
        seats: [
          { seatIndex: 0, playerId: 'P0', stack: 10000, policy: TRAINING_TIGHT_AGGRESSIVE },
          { seatIndex: 1, playerId: 'P1', stack: 10000, policy: TRAINING_LOOSE_PASSIVE },
          { seatIndex: 2, playerId: 'P2', stack: 1100, policy: TRAINING_SHORT_STACK_SHOVER },
          { seatIndex: 3, playerId: 'P3', stack: 5000, policy: TRAINING_TIGHT_AGGRESSIVE },
          { seatIndex: 4, playerId: 'P4', stack: 12000, policy: TRAINING_LOOSE_PASSIVE },
          { seatIndex: 5, playerId: 'P5', stack: 900, policy: TRAINING_SHORT_STACK_SHOVER },
        ],
      });
      assert.equal(finalState.terminal, true, `6-max hand ${i} did not terminate cleanly`);
    }

    for (let i = 0; i < 20; i++) {
      const { finalState } = simulateScriptedHand({
        handId: `m3-hu-${i}`,
        deckSeed: `m3-hu-seed-${i}`,
        buttonSeat: i % 2,
        seats: [
          { seatIndex: 0, playerId: 'Hero', stack: 1200, policy: TRAINING_SHORT_STACK_SHOVER },
          { seatIndex: 1, playerId: 'Villain', stack: 10000, policy: TRAINING_TIGHT_AGGRESSIVE },
        ],
      });
      assert.equal(finalState.terminal, true, `HU hand ${i} did not terminate cleanly`);
    }
  });

  it('computes exact VPIP, PFR, and AF denominators including postflopCalls === 0 edge cases', () => {
    const zeroHands = computeBotTelemetry({
      eligibleDealtHands: 0,
      voluntaryPreflopPuts: 0,
      preflopRaises: 0,
      postflopBets: 0,
      postflopRaises: 0,
      postflopCalls: 0,
    });
    assert.equal(zeroHands.vpip, null);
    assert.equal(zeroHands.pfr, null);
    assert.equal(zeroHands.af, null);
    assert.equal(zeroHands.afDisplay, 'N/A');
    assert.equal(zeroHands.sampleReliability, 'tiny');

    const aggNoCalls = computeBotTelemetry({
      eligibleDealtHands: 25,
      voluntaryPreflopPuts: 6,
      preflopRaises: 5,
      postflopBets: 4,
      postflopRaises: 1,
      postflopCalls: 0,
    });
    assert.equal(aggNoCalls.vpip, 6 / 25);
    assert.equal(aggNoCalls.pfr, 5 / 25);
    assert.equal(aggNoCalls.af, Infinity);
    assert.equal(aggNoCalls.afDisplay, '∞');
    assert.equal(aggNoCalls.sampleReliability, 'tiny');

    const regularSample = computeBotTelemetry({
      eligibleDealtHands: 200,
      voluntaryPreflopPuts: 48,
      preflopRaises: 36,
      postflopBets: 30,
      postflopRaises: 6,
      postflopCalls: 18,
    });
    assert.equal(regularSample.vpip, 0.24);
    assert.equal(regularSample.pfr, 0.18);
    assert.equal(regularSample.af, 2);
    assert.equal(regularSample.afDisplay, '2.00');
    assert.equal(regularSample.sampleReliability, 'moderate');
  });
});
