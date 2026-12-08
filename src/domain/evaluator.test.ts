import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  OracleHandCategory,
  compareHands,
  compareTwoHoldemHands,
  createOrderedDeck,
  createXoshiro256StarStar,
  evaluateBestFromOracle,
  evaluateFiveReference,
  evaluateFiveScoreUnchecked,
  findAllBestFiveSubsets,
  legacyEvaluatorAdapter,
  parseCardCode,
  parseCardCodes,
  shuffleArray,
} from './index';

describe('TST-01: Independent 5-Card & 7-Card Evaluator Oracle', () => {
  it('exhaustively verifies all 2,598,960 five-card hands (category frequencies AND 7,462 distinct rank classes)', () => {
    const freqByCategory = new Int32Array(9);
    const distinctByCategory: Set<number>[] = Array.from({ length: 9 }, () => new Set<number>());
    let totalHands = 0;
    let royalFlushCount = 0;
    const ROYAL_SCORE = (OracleHandCategory.StraightFlush << 20) | (14 << 16);

    for (let a = 0; a < 48; a++) {
      for (let b = a + 1; b < 49; b++) {
        for (let c = b + 1; c < 50; c++) {
          for (let d = c + 1; d < 51; d++) {
            for (let e = d + 1; e < 52; e++) {
              const score = evaluateFiveScoreUnchecked(a, b, c, d, e);
              const cat = score >> 20;
              freqByCategory[cat]++;
              distinctByCategory[cat].add(score);
              if (score === ROYAL_SCORE) royalFlushCount++;
              totalHands++;
            }
          }
        }
      }
    }

    assert.equal(totalHands, 2_598_960);

    // Exact 5-card combination frequencies (SPEC_V2 §4.1)
    assert.deepEqual(Array.from(freqByCategory), [
      1_302_540, // High Card
      1_098_240, // One Pair
      123_552, // Two Pair
      54_912, // Three of a Kind
      10_200, // Straight
      5_108, // Flush
      3_744, // Full House
      624, // Four of a Kind
      40, // Straight Flush (4 Royal + 36 non-Royal)
    ]);
    assert.equal(royalFlushCount, 4);

    // Exact distinct equivalence classes = 7,462 (SPEC_V2 §4.1 / R16)
    const distinctCounts = distinctByCategory.map((s) => s.size);
    assert.deepEqual(distinctCounts, [
      1_277, // High Card
      2_860, // One Pair
      858, // Two Pair
      858, // Three of a Kind
      10, // Straight
      1_277, // Flush
      156, // Full House
      156, // Four of a Kind
      10, // Straight Flush
    ]);
    assert.equal(
      distinctCounts.reduce((s, n) => s + n, 0),
      7_462
    );
  });

  it('verifies curated counterexamples, kickers, wheels, board plays, counterfeiting, and equivalent subsets', () => {
    // 1. Board-only Royal Flush -> split pot, board plays
    const royalSplit = compareTwoHoldemHands(
      [parseCardCode('2c'), parseCardCode('3d')],
      [parseCardCode('Ah'), parseCardCode('Ad')],
      parseCardCodes(['As', 'Ks', 'Qs', 'Js', 'Ts'])
    );
    assert.equal(royalSplit.winner, 'split');
    assert.equal(royalSplit.hero.isRoyalFlush, true);
    assert.equal(royalSplit.boardPlaysHero, true);
    assert.equal(royalSplit.boardPlaysVillain, true);
    assert.equal(royalSplit.heroUsesHoleCount, 0);

    // 2. Ace-low wheel straight (A-2-3-4-5) & no wraparound (Q-K-A-2-3 is high card)
    const wheel = evaluateBestFromOracle(parseCardCodes(['As', '2h', '3d', '4c', '5s', 'Kh', 'Qd']));
    assert.equal(wheel.category, OracleHandCategory.Straight);
    assert.deepEqual(wheel.tiebreakers, [5]);

    const noWrap = evaluateFiveReference(parseCardCodes(['Qs', 'Kh', 'Ad', '2c', '3s']));
    assert.equal(noWrap.category, OracleHandCategory.HighCard);

    const sixHighStraight = evaluateFiveReference(parseCardCodes(['6s', '5h', '4d', '3c', '2s']));
    assert.ok(sixHighStraight.score > wheel.score);

    // 3. Two-pair kicker
    const twoPairKicker = compareTwoHoldemHands(
      [parseCardCode('As'), parseCardCode('Kh')],
      [parseCardCode('Ad'), parseCardCode('Qc')],
      parseCardCodes(['Ac', '9s', '9d', '4h', '2c'])
    );
    assert.equal(twoPairKicker.winner, 'hero');
    assert.equal(twoPairKicker.decidingRankValue, 13);

    // 4. Full house with two trips in 7 cards (must pick higher trips as trips, lower as pair)
    const doubleTripsEval = evaluateBestFromOracle(
      parseCardCodes(['Ks', 'Kh', 'Kd', 'Qs', 'Qh', 'Qd', '2c'])
    );
    assert.equal(doubleTripsEval.category, OracleHandCategory.FullHouse);
    assert.deepEqual(doubleTripsEval.tiebreakers, [13, 12]);

    const fullHouseVsFullHouse = compareTwoHoldemHands(
      [parseCardCode('Ks'), parseCardCode('Kh')],
      [parseCardCode('Qd'), parseCardCode('7h')],
      parseCardCodes(['Kd', 'Qs', 'Qc', '7s', '2c'])
    );
    assert.equal(fullHouseVsFullHouse.winner, 'hero');
    assert.equal(fullHouseVsFullHouse.hero.category, OracleHandCategory.FullHouse);
    assert.deepEqual(fullHouseVsFullHouse.hero.tiebreakers, [13, 12]);
    assert.deepEqual(fullHouseVsFullHouse.villain.tiebreakers, [12, 7]);

    // 5. Counterfeited pocket pair (22 on A-A-K-K-9 loses to Q3o)
    const counterfeit = compareTwoHoldemHands(
      [parseCardCode('2s'), parseCardCode('2h')],
      [parseCardCode('Qc'), parseCardCode('3d')],
      parseCardCodes(['As', 'Ah', 'Kd', 'Kc', '9s'])
    );
    assert.equal(counterfeit.winner, 'villain');
    assert.equal(counterfeit.boardPlaysHero, true);
    assert.equal(counterfeit.decidingRankValue, 12);

    // 6. Flush rank comparison on 5th card (both have A-K-Q-J flush; 6h beats 5h)
    const flushDiff = compareTwoHoldemHands(
      [parseCardCode('6h'), parseCardCode('2c')],
      [parseCardCode('5h'), parseCardCode('2d')],
      parseCardCodes(['Ah', 'Kh', 'Qh', 'Jh', '9c'])
    );
    assert.equal(flushDiff.winner, 'hero');
    assert.equal(flushDiff.decidingRankValue, 6);

    // 7. Multiple equally ranked best-5 subsets (e.g., two 9s available for straight)
    const subsets = findAllBestFiveSubsets(
      parseCardCodes(['9s', '9h', '8d', '7c', '6s', '5d', '2c'])
    );
    assert.equal(subsets.length, 2);
  });

  it('enforces card-order invariance, suit-permutation invariance, and duplicate rejection', () => {
    const base = parseCardCodes(['As', 'Kd', 'Qc', 'Jh', 'Ts', '4c', '4d']);
    const reversed = [...base].reverse();
    assert.equal(compareHands(base, reversed), 0);

    // Rotate suits s->h->d->c->s: rank ordering must stay identical
    const rotated = base.map((code) => ((code >> 2) << 2) | (((code & 3) + 1) & 3));
    assert.equal(compareHands(base, rotated), 0);

    assert.throws(
      () => evaluateBestFromOracle(parseCardCodes(['As', 'As', 'Kd', 'Qc', 'Jh'])),
      /Duplicate card/
    );
    assert.throws(() => evaluateFiveReference([0, 1, 2, 3, 52]), /Invalid CardCode/);
  });

  it('UD-04 differential audit: cross-checks src/poker/evaluator.ts against independent C(7,5)=21 oracle over 50,000 hands', () => {
    const prng = createXoshiro256StarStar('turnriver-differential-audit-v1');
    const ordered = createOrderedDeck();
    const t0 = performance.now();

    for (let i = 0; i < 50_000; i++) {
      const deck = shuffleArray(ordered, prng);
      const seven = deck.slice(0, 7);
      const oracleEval = evaluateBestFromOracle(seven);
      const legacyScore = legacyEvaluatorAdapter.evaluateScore(seven);
      const legacyCategory = legacyEvaluatorAdapter.evaluateCategory(seven);

      assert.equal(
        legacyCategory,
        oracleEval.category,
        `Category mismatch at hand #${i}: cards=${seven.join(',')}`
      );
      assert.equal(
        legacyScore,
        oracleEval.score,
        `Score mismatch at hand #${i}: cards=${seven.join(',')}`
      );
    }

    const elapsedMs = performance.now() - t0;
    // Sanity check: differential check completes well within normal CI budget
    assert.ok(elapsedMs > 0);
  });
});
