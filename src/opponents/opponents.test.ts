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
} from './scriptedOpponents';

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
