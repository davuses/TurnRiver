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
import {
  cardCodeToCard,
  cardToCardCode,
  verifyEvaluatorEquivalence,
} from './cardBridge';
import { createPokerObservation } from './observation';
import { normalizeAiDifficulty } from './types';

describe('AI Milestone 1: Card Bridge & Differential Evaluator Equivalence', () => {
  it('round-trips all 52 poker Cards <-> domain CardCodes losslessly', () => {
    const deck = createDeck();
    assert.equal(deck.length, 52);
    const seenCodes = new Set<number>();

    for (const card of deck) {
      const code = cardToCardCode(card);
      assert.ok(Number.isInteger(code) && code >= 0 && code < 52);
      assert.ok(!seenCodes.has(code), `Duplicate code ${code}`);
      seenCodes.add(code);

      const back = cardCodeToCard(code);
      assert.deepEqual(back, card);
    }
    assert.equal(seenCodes.size, 52);
  });

  it('matches evaluateHand vs evaluateSevenScoreFast ordering across 2,000 random 7-card pairs', () => {
    const prng = createXoshiro256StarStar('m1-diff-eval-2000');
    const rng = () => prng.nextFloat();
    const baseDeck = createDeck();

    for (let i = 0; i < 2000; i++) {
      const shuffled = shuffleDeck(baseDeck, rng);
      const board = shuffled.slice(0, 5);
      const handA = [...board, shuffled[5], shuffled[6]];
      const handB = [...board, shuffled[7], shuffled[8]];
      const res = verifyEvaluatorEquivalence(handA, handB);
      assert.equal(
        res.equal,
        true,
        `Mismatch at iter ${i}: pokerCmp=${res.pokerCmp}, domainCmp=${res.domainCmp}`
      );
    }
  });
});

describe('AI Milestone 1: Sanitized PokerObservation & Hidden-Card Invariance', () => {
  it('normalizes legacy and v3 difficulty strings safely', () => {
    assert.equal(normalizeAiDifficulty('casual'), 'relaxed');
    assert.equal(normalizeAiDifficulty('relaxed'), 'relaxed');
    assert.equal(normalizeAiDifficulty('standard'), 'balanced');
    assert.equal(normalizeAiDifficulty('balanced'), 'balanced');
    assert.equal(normalizeAiDifficulty('pro'), 'sharp');
    assert.equal(normalizeAiDifficulty('sharp'), 'sharp');
    assert.equal(normalizeAiDifficulty('expert'), 'expert');
    assert.equal(normalizeAiDifficulty('unknown'), 'balanced');
  });

  it('strips opponent private cards and undealt deck from PokerObservation', () => {
    const prng = createXoshiro256StarStar('m1-obs-strip');
    const table = startNewHand(createTableFromConfig(DEFAULT_ARENA_CONFIG), () =>
      prng.nextFloat()
    );
    const actor = table.actingSeatIndex ?? 0;
    const obs = createPokerObservation(table, actor);

    assert.equal('deck' in obs, false);
    assert.equal('rabbitHuntBoard' in obs, false);
    assert.equal('runItTwiceBoards' in obs, false);
    for (const s of obs.seats) {
      assert.equal('cards' in s, false);
    }
    assert.deepEqual(obs.heroCards, table.seats[actor].cards);
  });

  it('produces identical BaselinePolicy outputs when opponent hole cards and undealt deck are mutated across 150 decision spots', () => {
    const prng = createXoshiro256StarStar('m1-invariance-spots');
    const rng = () => prng.nextFloat();
    const policy = createBaselinePolicy('balanced');

    let checkedSpots = 0;
    let table = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 6,
      botDifficulty: 'standard',
    });

    for (let hand = 0; hand < 40 && checkedSpots < 150; hand++) {
      table = startNewHand(table, rng);
      let step = 0;
      while (
        table.phase !== 'SHOWDOWN' &&
        table.phase !== 'IDLE' &&
        table.actingSeatIndex !== null &&
        step < 40 &&
        checkedSpots < 150
      ) {
        step++;
        const actor = table.actingSeatIndex;
        const obsOriginal = createPokerObservation(table, actor);

        // Build a mutated table with completely different opponent hole cards & reshuffled undealt deck
        const usedKeys = new Set<string>([
          ...table.board.map((c) => `${c.rank}${c.suit}`),
          ...(table.seats[actor].cards ?? []).map((c) => `${c.rank}${c.suit}`),
        ]);
        const remaining = shuffleDeck(
          createDeck().filter((c) => !usedKeys.has(`${c.rank}${c.suit}`)),
          rng
        );
        let cursor = 0;
        const mutatedState: PokerTableState = {
          ...table,
          seats: table.seats.map((s) =>
            s.seatIndex === actor || !s.cards
              ? s
              : { ...s, cards: [remaining[cursor++], remaining[cursor++]] }
          ),
          deck: remaining.slice(cursor),
        };

        const obsMutated = createPokerObservation(mutatedState, actor);
        const seedKey = `invariance-${hand}-${step}`;
        const r1 = createXoshiro256StarStar(seedKey);
        const r2 = createXoshiro256StarStar(seedKey);

        const d1 = policy.decide(obsOriginal, { rng: () => r1.nextFloat() });
        const d2 = policy.decide(obsMutated, { rng: () => r2.nextFloat() });

        assert.deepEqual(
          d1.action,
          d2.action,
          `Hidden-card leak detected at hand ${hand} step ${step}`
        );
        checkedSpots++;

        table = applyPlayerAction(table, actor, d1.action.type, d1.action.raiseToBb);
      }
    }

    assert.ok(checkedSpots >= 150, `Expected >=150 spots, checked ${checkedSpots}`);
  });
});

describe('AI Milestone 1: Headless Benchmark Harness', () => {
  it('runs HU 100BB, 6-Max 100BB, and 3-Seat Cup with 0% illegal actions and strict chip conservation', () => {
    const baseline = createBaselinePolicy('balanced');

    const hu = runHeadlessBenchmark({
      mode: 'hu_100bb',
      candidate: baseline,
      opponent: baseline,
      dealSets: 30,
      seed: 'm1-smoke-hu',
    });
    assert.equal(hu.totalHands, 60);
    assert.equal(hu.illegalActionCount, 0);
    assert.equal(hu.chipConservationFailures, 0);
    assert.ok(hu.candidateDecisions > 0);
    assert.ok(Math.abs(hu.bbPer100) < 60, `Mirror HU BB/100 unexpectedly skewed: ${hu.bbPer100}`);

    const sixmax = runHeadlessBenchmark({
      mode: 'sixmax_100bb',
      candidate: baseline,
      opponent: baseline,
      dealSets: 8,
      seed: 'm1-smoke-6max',
    });
    assert.equal(sixmax.totalHands, 48);
    assert.equal(sixmax.illegalActionCount, 0);
    assert.equal(sixmax.chipConservationFailures, 0);

    const cup = runHeadlessBenchmark({
      mode: 'cup_3seat',
      candidate: baseline,
      opponent: baseline,
      dealSets: 4,
      seed: 'm1-smoke-cup',
    });
    assert.equal(cup.totalTournaments, 12);
    assert.equal(cup.illegalActionCount, 0);
    assert.equal(cup.chipConservationFailures, 0);
    assert.ok(cup.cupWinRatePct !== undefined && cup.cupWinRatePct >= 0 && cup.cupWinRatePct <= 100);
  });
});
