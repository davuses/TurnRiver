import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXACT_FLOP_SET_OR_BETTER_PROB,
  TOTAL_STARTING_COMBOS,
  ImpossibleRangeError,
  analyzeNextCardOuts,
  computeDrawOdds,
  computeEquity,
  computeSPR,
  countAvailableCombos,
  createOrderedDeck,
  createRangeSpecFromNotation,
  createXoshiro256StarStar,
  evaluateBestFromOracle,
  evaluateSevenScoreFast,
  exactHitNextCard,
  exactHitTwoCards,
  expandHandClassCombos,
  expandRangeNotation,
  geometricBetFraction,
  parseCardCode,
  parseCardCodes,
  pureBluffBreakevenAlpha,
  requiredEquityForPotFraction,
  requiredEquityToCall,
  requiredImpliedWinnings,
  ruleOf4AdjustedPercent,
  ruleOf4RawPercent,
  shuffleArray,
  terminalCallEV,
  terminalPureBluffEV,
  terminalSemiBluffEV,
} from './index';
import {
  EquityWorkerClient,
  StaleJobError,
  type WorkerLike,
} from '../workers/equityClient';
import type {
  EquityWorkerRequestMessage,
  EquityWorkerResponseMessage,
} from '../workers/equityWorker';

describe('TST-06: Math Reference Fixtures (SPEC_V2 §4.1)', () => {
  it('verifies 1,326 total starting combos (78 pairs + 312 suited + 936 offsuit) and blocker removal', () => {
    const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
    let pairs = 0;
    let suited = 0;
    let offsuit = 0;
    for (let i = 0; i < ranks.length; i++) {
      pairs += expandHandClassCombos(`${ranks[i]}${ranks[i]}`).length;
      for (let j = i + 1; j < ranks.length; j++) {
        suited += expandHandClassCombos(`${ranks[j]}${ranks[i]}s`).length;
        offsuit += expandHandClassCombos(`${ranks[j]}${ranks[i]}o`).length;
      }
    }
    assert.equal(pairs, 78);
    assert.equal(suited, 312);
    assert.equal(offsuit, 936);
    assert.equal(pairs + suited + offsuit, TOTAL_STARTING_COMBOS);

    // Blockers: holding As leaves 3 AA combos, 3 AKs combos, 9 AKo combos
    const as = parseCardCode('As');
    assert.equal(countAvailableCombos('AA', [as]), 3);
    assert.equal(countAvailableCombos('AKs', [as]), 3);
    assert.equal(countAvailableCombos('AKo', [as]), 9);
    // Holding As and Ks leaves 6 AKo combos
    assert.equal(countAvailableCombos('AKo', parseCardCodes(['As', 'Ks'])), 6);

    // Range notation expansion
    assert.equal(expandRangeNotation('QQ+, AKs').length, 6 * 3 + 4);
    assert.equal(expandRangeNotation('QQ+, AKs', [as]).length, 3 + 6 + 6 + 3);
  });

  it('verifies exact draw hit probabilities for U=47, U=46, and U=45 (known villain cards)', () => {
    // 9 outs at U=47 (Hero + flop only)
    assert.ok(Math.abs(exactHitNextCard(9, 47) * 100 - 19.148936) < 1e-4);
    assert.ok(Math.abs(exactHitTwoCards(9, 47) * 100 - 34.967622) < 1e-4);

    // 9 outs at U=46 (Hero + turn only)
    assert.ok(Math.abs(exactHitNextCard(9, 46) * 100 - 19.565217) < 1e-4);

    // 9 outs at U=45 (Hero + flop + 1 known villain hand => U=45, NOT 47!)
    assert.ok(Math.abs(exactHitNextCard(9, 45) * 100 - 20.0) < 1e-6);
  });

  it('verifies Rule of 2 and Adjusted Rule of 4 error bounds across k in [1, 21] at U=47', () => {
    let maxAbsAdjustedErr = 0;
    let errAt14 = 0;
    for (let k = 1; k <= 21; k++) {
      const summary = computeDrawOdds(k, 47);
      const adjErr = summary.ruleOf4AdjustedErrorPp!;
      if (Math.abs(adjErr) > maxAbsAdjustedErr) {
        maxAbsAdjustedErr = Math.abs(adjErr);
      }
      if (k === 14) errAt14 = adjErr;
    }
    // SPEC_V2 §4.1: max error -1.16 pp at k=14
    assert.ok(Math.abs(errAt14 - -1.1563) < 0.02, `Expected ~-1.16 pp at k=14, got ${errAt14}`);
    assert.ok(maxAbsAdjustedErr < 1.2, `Expected max adjusted error < 1.2 pp, got ${maxAbsAdjustedErr}`);

    // Unadjusted 4k% errs by +5.88 pp at k=15 and +14.06 pp at k=21
    const raw15Err = ruleOf4RawPercent(15) - exactHitTwoCards(15, 47) * 100;
    const raw21Err = ruleOf4RawPercent(21) - exactHitTwoCards(21, 47) * 100;
    assert.ok(Math.abs(raw15Err - 5.88) < 0.02, `Expected +5.88 pp at k=15, got ${raw15Err}`);
    assert.ok(Math.abs(raw21Err - 14.06) < 0.02, `Expected +14.06 pp at k=21, got ${raw21Err}`);
    assert.equal(ruleOf4AdjustedPercent(8), 32);
    assert.equal(ruleOf4AdjustedPercent(9), 35);
    assert.equal(ruleOf4AdjustedPercent(15), 53);
  });

  it('verifies 11.76% set-or-better flop probability', () => {
    assert.ok(Math.abs(EXACT_FLOP_SET_OR_BETTER_PROB * 100 - 11.755102) < 1e-4);
  });

  it('verifies canonical pot odds (P_elig/C vs P_prior/B, 1/3 vs 0.33), terminal EV, alpha, W=61.11, and geometric sizing', () => {
    // Exact rational benchmarks vs rounded decimals
    assert.ok(Math.abs(requiredEquityForPotFraction(1 / 4) * 100 - 16.6667) < 0.01);
    assert.ok(Math.abs(requiredEquityForPotFraction(1 / 3) * 100 - 20.0) < 1e-6);
    assert.ok(Math.abs(requiredEquityForPotFraction(0.33) * 100 - 19.8795) < 0.01);
    assert.ok(Math.abs(requiredEquityForPotFraction(1 / 2) * 100 - 25.0) < 1e-6);
    assert.ok(Math.abs(requiredEquityForPotFraction(2 / 3) * 100 - 28.5714) < 0.01);
    assert.ok(Math.abs(requiredEquityForPotFraction(0.66) * 100 - 28.4483) < 0.01);
    assert.ok(Math.abs(requiredEquityForPotFraction(3 / 4) * 100 - 30.0) < 1e-6);
    assert.ok(Math.abs(requiredEquityForPotFraction(1) * 100 - 33.3333) < 0.01);
    assert.ok(Math.abs(requiredEquityForPotFraction(1.5) * 100 - 37.5) < 1e-6);
    assert.ok(Math.abs(requiredEquityForPotFraction(2) * 100 - 40.0) < 1e-6);

    // P_elig = 150 (P_prior=100 + B=50), C = 50 => ReqEq = 50 / 200 = 25%
    assert.equal(requiredEquityToCall(150, 50), 0.25);
    assert.equal(terminalCallEV(0.25, 150, 50), 0);
    assert.equal(terminalCallEV(0.35, 150, 50), 20);

    // Pure bluff break-even alpha: bet 50 into 100 => 33.33%
    assert.ok(Math.abs(pureBluffBreakevenAlpha(50, 100) - 1 / 3) < 1e-9);
    assert.ok(Math.abs(terminalPureBluffEV(1 / 3, 100, 50)) < 1e-9);
    assert.ok(terminalSemiBluffEV(0.3, 0.2, 100, 50) > terminalPureBluffEV(0.3, 100, 50));

    // Simplified implied winnings: P_prior=100, B=C=50 => P_elig=150, p=9/47 => W = 61.1111...
    const w = requiredImpliedWinnings(50, 9 / 47, 150);
    assert.ok(Math.abs(w - 61.111111) < 1e-4, `Expected W=61.1111, got ${w}`);

    // Geometric sizing: SPR=4, n=2 => 100%; SPR=4, n=3 => 54.0%; SPR=13, n=3 => 100%
    assert.equal(computeSPR(400, 100), 4);
    assert.ok(Math.abs(geometricBetFraction(4, 2) - 1.0) < 1e-9);
    assert.ok(Math.abs(geometricBetFraction(4, 3) - 0.540042) < 1e-4);
    assert.ok(Math.abs(geometricBetFraction(13, 3) - 1.0) < 1e-9);
  });

  it('classifies clean vs dirty outs accurately in analyzeNextCardOuts', () => {
    // Hero holds Jh Th (OESD on 9s 8d 2h); Villain holds As Ks (flush draw? Wait: make board 9s 8s 2d, Villain As Qs)
    // With board 9s 8s 2d, Hero Jh Th vs Villain As Qs:
    // Any non-spade Q or 7 gives Hero a straight (clean out), EXCEPT Qs / 7s give Villain Ace-high flush (dirty out!).
    // Wait: Villain has A-high (no pair), Hero has J-high, so J/T also pair Hero!
    // Better classic dirty-out spot: Hero 9c 8c (OESD) vs Villain As Ks on 7s 6s 2d:
    // Wait Villain only has A-high, let's give Villain Ts 7s (top pair + flush draw) on 7c 6s 2s? No, 7c 6s 2s -> Ts 7s has 2 spades + 2 board spades = flush draw + pair of 7s!
    // Hero 9d 8d on 7c 6s 2s vs Villain As 7s:
    // Clean outs for Hero: 5c, 5d, 5h (3) + Tc, Td, Th (3) + 9c/9h/9s? (9s makes Villain Ace-high flush -> dirty!).
    const hero = parseCardCodes(['9d', '8d']) as [number, number];
    const villain = parseCardCodes(['As', '7s']) as [number, number];
    const board = parseCardCodes(['7c', '6s', '2s']);

    const analysis = analyzeNextCardOuts(hero, board, villain);
    assert.equal(analysis.unseenCount, 45); // 52 - 2 - 2 - 3
    // 5s and Ts complete Hero's straight BUT give Villain the Ace-high flush => dirty outs!
    assert.ok(analysis.dirtyOuts.includes(parseCardCode('5s')));
    assert.ok(analysis.dirtyOuts.includes(parseCardCode('Ts')));
    // 5h and Td give Hero a clean winning straight
    assert.ok(analysis.cleanOuts.includes(parseCardCode('5h')));
    assert.ok(analysis.cleanOuts.includes(parseCardCode('Td')));
  });
});

describe('TST-07: Fast 7-Card Evaluator & Equity Exactness / Monte Carlo', () => {
  it('differentially cross-checks evaluateSevenScoreFast against evaluateBestFromOracle on 25,000 random hands', () => {
    const prng = createXoshiro256StarStar('tst-07-diff-7card-seed');
    const deck = createOrderedDeck();

    for (let i = 0; i < 25_000; i++) {
      const shuffled = shuffleArray(deck, prng);
      const seven = shuffled.slice(0, 7);
      const oracle = evaluateBestFromOracle(seven);
      const fast = evaluateSevenScoreFast(
        seven[0],
        seven[1],
        seven[2],
        seven[3],
        seven[4],
        seven[5],
        seven[6]
      );
      assert.equal(fast, oracle.score, `Mismatch on hand #${i}: ${seven.join(',')}`);
    }
  });

  it('computes exact river, turn, and flop equities (including forced ties and 3-way splits)', () => {
    // River forced 3-way tie (board plays Royal Flush)
    const royalBoard = parseCardCodes(['As', 'Ks', 'Qs', 'Js', 'Ts']);
    const riverTie = computeEquity({
      players: [
        { id: 'P1', kind: 'hand', cards: parseCardCodes(['2c', '3d']) as [number, number] },
        { id: 'P2', kind: 'hand', cards: parseCardCodes(['4c', '5d']) as [number, number] },
        { id: 'P3', kind: 'hand', cards: parseCardCodes(['6c', '7d']) as [number, number] },
      ],
      board: royalBoard,
    });
    assert.equal(riverTie.method, 'exact');
    for (const p of riverTie.players) {
      assert.equal(p.winRate, 0);
      assert.equal(p.tieRate, 1);
      assert.ok(Math.abs(p.equity - 1 / 3) < 1e-9);
    }

    // Turn exact known hands: Ah Kh (nut flush draw + 2 overcards) vs Qs Qd on 9h 4h 2c 6d
    // Unseen = 44 cards.
    // Hero wins on: 9 remaining hearts (flush) + 3 non-heart Aces + 3 non-heart Kings = 15 outs.
    // Exact equity = 15 / 44 = 0.340909...
    const turnExact = computeEquity({
      players: [
        { id: 'Hero', kind: 'hand', cards: parseCardCodes(['Ah', 'Kh']) as [number, number] },
        { id: 'Villain', kind: 'hand', cards: parseCardCodes(['Qs', 'Qd']) as [number, number] },
      ],
      board: parseCardCodes(['9h', '4h', '2c', '6d']),
    });
    assert.equal(turnExact.method, 'exact');
    assert.equal(turnExact.samples, 44);
    assert.ok(Math.abs(turnExact.players[0].equity - 15 / 44) < 1e-9);
    assert.ok(Math.abs(turnExact.players[0].equity + turnExact.players[1].equity - 1) < 1e-9);

    // Flop exact known 2-way (990 runouts) vs seeded MC within 3*SE
    const flopBoard = parseCardCodes(['9h', '4h', '2c']);
    const flopExact = computeEquity({
      players: [
        { id: 'Hero', kind: 'hand', cards: parseCardCodes(['Ah', 'Kh']) as [number, number] },
        { id: 'Villain', kind: 'hand', cards: parseCardCodes(['Qs', 'Qd']) as [number, number] },
      ],
      board: flopBoard,
      mode: 'auto',
    });
    assert.equal(flopExact.method, 'exact');
    assert.equal(flopExact.samples, 990);

    const flopMc = computeEquity({
      players: [
        { id: 'Hero', kind: 'hand', cards: parseCardCodes(['Ah', 'Kh']) as [number, number] },
        { id: 'Villain', kind: 'hand', cards: parseCardCodes(['Qs', 'Qd']) as [number, number] },
      ],
      board: flopBoard,
      mode: 'monte_carlo',
      samples: 12_000,
      seed: 'tst-07-mc-agreement-seed',
    });
    assert.equal(flopMc.method, 'monte_carlo');
    assert.ok(flopMc.players[0].standardError > 0);
    const diff = Math.abs(flopMc.players[0].equity - flopExact.players[0].equity);
    assert.ok(
      diff <= 3 * flopMc.players[0].standardError,
      `MC (${flopMc.players[0].equity}) deviated from exact (${flopExact.players[0].equity}) by ${diff} > 3*SE (${3 * flopMc.players[0].standardError})`
    );
  });

  it('never labels preflop hand-vs-hand as exact via class averages and throws ImpossibleRangeError on empty/impossible ranges', () => {
    const preflop = computeEquity({
      players: [
        { id: 'Hero', kind: 'hand', cards: parseCardCodes(['As', 'Ks']) as [number, number] },
        { id: 'Villain', kind: 'hand', cards: parseCardCodes(['Qs', 'Js']) as [number, number] },
      ],
      board: [],
      samples: 4000,
      seed: 'tst-07-preflop-seed',
    });
    // Workload = 1 * C(48,5) * 2 = 3.42M > 150k budget => dispatches to MC
    assert.equal(preflop.method, 'monte_carlo');
    assert.ok(preflop.players[0].ci95HalfWidth > 0);
    assert.ok(Math.abs(preflop.players[0].equity + preflop.players[1].equity - 1) < 1e-9);

    // Impossible range: Villain range is strictly AA, but 3 Aces are on the board + Hero has 1 Ace
    assert.throws(
      () =>
        computeEquity({
          players: [
            { id: 'Hero', kind: 'hand', cards: parseCardCodes(['As', 'Kd']) as [number, number] },
            createRangeSpecFromNotation('AA', { id: 'Villain' }),
          ],
          board: parseCardCodes(['Ah', 'Ad', 'Ac']),
        }),
      (err: unknown) => err instanceof ImpossibleRangeError && err.code === 'EMPTY_RANGE'
    );

    // No disjoint assignment: 3 players all strictly hold AA (only 4 Aces exist!)
    assert.throws(
      () =>
        computeEquity({
          players: [
            createRangeSpecFromNotation('AA', { id: 'P1' }),
            createRangeSpecFromNotation('AA', { id: 'P2' }),
            createRangeSpecFromNotation('AA', { id: 'P3' }),
          ],
          board: parseCardCodes(['2c', '7d', '9h', 'Js', 'Kd']),
        }),
      (err: unknown) => err instanceof ImpossibleRangeError && err.code === 'NO_DISJOINT_ASSIGNMENT'
    );
  });
});

describe('TST-08: Unbiased Multiway Joint Range Sampling (R06)', () => {
  it('matches exact joint distribution prod(w_j) under asymmetric card-collision overlap', () => {
    // Classic sequential-renormalization trap:
    // Board: 2c 3d 4h 9s Td (river)
    // P1 range: [As Ks (weight 1), Qh Jh (weight 1)]
    // P2 range: [As Qc (weight 1), 8c 7c (weight 1)]
    // Disjoint pairs (all weight 1):
    //   1. (AsKs, 8c7c) -> P1 wins (Ace-high vs 8-high)
    //   2. (QhJh, AsQc) -> P2 wins (Ace-high vs Q-high)
    //   3. (QhJh, 8c7c) -> P1 wins (Q-high vs 8-high)
    // Exact joint probability:
    //   P1 wins 2/3 (66.6667%), P2 wins 1/3 (33.3333%).
    // NOTE: A buggy sequential sampler picks P1=AsKs with 50% (forced P2=8c7c => P1 wins 50%),
    //   and P1=QhJh with 50% (50% P2=AsQc => P2 wins 25%, 50% P2=8c7c => P1 wins 25%) => WRONG 75% vs 25%!
    const board = parseCardCodes(['2c', '3d', '4h', '9s', 'Td']);
    const p1 = {
      id: 'P1',
      kind: 'range' as const,
      combos: [
        { cards: parseCardCodes(['As', 'Ks']) as [number, number], weight: 1 },
        { cards: parseCardCodes(['Qh', 'Jh']) as [number, number], weight: 1 },
      ],
    };
    const p2 = {
      id: 'P2',
      kind: 'range' as const,
      combos: [
        { cards: parseCardCodes(['As', 'Qc']) as [number, number], weight: 1 },
        { cards: parseCardCodes(['8c', '7c']) as [number, number], weight: 1 },
      ],
    };

    const exact = computeEquity({ players: [p1, p2], board, mode: 'exact' });
    assert.ok(Math.abs(exact.players[0].equity - 2 / 3) < 1e-9);
    assert.ok(Math.abs(exact.players[1].equity - 1 / 3) < 1e-9);

    const mc = computeEquity({
      players: [p1, p2],
      board,
      mode: 'monte_carlo',
      samples: 15_000,
      seed: 'tst-08-unbiased-joint-seed',
    });
    const diff = Math.abs(mc.players[0].equity - 2 / 3);
    assert.ok(
      diff <= 3 * mc.players[0].standardError,
      `MC joint equity ${mc.players[0].equity} drifted from unbiased 0.6667 (diff=${diff})`
    );
    // Explicitly confirm it is nowhere near the biased 0.75 sequential result!
    assert.ok(mc.players[0].equity < 0.70, `Detected sequential-renormalization bias: ${mc.players[0].equity}`);
  });
});

describe('TST-09: Worker Cancellation & Monotonic Job-ID Rejection', () => {
  it('drops stale/cancelled worker responses cleanly and resolves only the latest job', async () => {
    const sentMessages: EquityWorkerRequestMessage[] = [];
    let mockWorkerRef: WorkerLike | null = null;

    const client = new EquityWorkerClient({
      createWorker: () => {
        const w: WorkerLike = {
          onmessage: null,
          onerror: null,
          postMessage(msg) {
            sentMessages.push(msg);
          },
          terminate() {
            // no-op
          },
        };
        mockWorkerRef = w;
        return w;
      },
    });

    const baseReq = {
      players: [
        { id: 'Hero', kind: 'hand' as const, cards: parseCardCodes(['As', 'Ks']) as [number, number] },
        { id: 'Villain', kind: 'hand' as const, cards: parseCardCodes(['Qd', 'Qc']) as [number, number] },
      ],
      board: parseCardCodes(['9h', '4h', '2c', '3d']),
    };

    const p1 = client.computeLatest(baseReq);
    const p2 = client.computeLatest(baseReq);
    const p3 = client.computeLatest(baseReq);

    // Jobs 1 and 2 must be rejected immediately with StaleJobError
    await assert.rejects(p1, (err: unknown) => err instanceof StaleJobError && err.jobId === 1);
    await assert.rejects(p2, (err: unknown) => err instanceof StaleJobError && err.jobId === 2);

    // Verify CANCEL messages were posted for superseded jobs
    assert.ok(sentMessages.some((m) => m.type === 'CANCEL' && m.jobId === 1));
    assert.ok(sentMessages.some((m) => m.type === 'CANCEL' && m.jobId === 2));

    // Simulate a late/stale RESULT arriving from job 1 out-of-order (must be ignored safely)
    const exactResult = computeEquity(baseReq);
    const staleMsg: EquityWorkerResponseMessage = {
      type: 'RESULT',
      jobId: 1,
      result: exactResult,
    };
    mockWorkerRef!.onmessage?.({ data: staleMsg });

    // Deliver the valid latest job 3 result
    const latestMsg: EquityWorkerResponseMessage = {
      type: 'RESULT',
      jobId: 3,
      result: exactResult,
    };
    mockWorkerRef!.onmessage?.({ data: latestMsg });

    const res = await p3;
    assert.equal(res.method, 'exact');
    assert.equal(client.currentJobId, 3);
    client.dispose();
  });

  it('supports synchronous main-thread fallback and AbortSignal cancellation', async () => {
    const syncClient = new EquityWorkerClient({ forceSyncFallback: true });
    const ac = new AbortController();
    ac.abort();

    await assert.rejects(
      syncClient.computeLatest(
        {
          players: [
            { kind: 'hand', cards: parseCardCodes(['As', 'Ks']) as [number, number] },
            { kind: 'hand', cards: parseCardCodes(['Qd', 'Qc']) as [number, number] },
          ],
          board: parseCardCodes(['9h', '4h', '2c', '3d']),
        },
        ac.signal
      ),
      (err: unknown) => err instanceof StaleJobError
    );

    const res = await syncClient.computeLatest({
      players: [
        { kind: 'hand', cards: parseCardCodes(['As', 'Ks']) as [number, number] },
        { kind: 'hand', cards: parseCardCodes(['Qd', 'Qc']) as [number, number] },
      ],
      board: parseCardCodes(['9h', '4h', '2c', '3d']),
    });
    assert.equal(res.method, 'exact');
    assert.equal(res.samples, 44);
  });
});

describe('Audit Phase 1 Regressions: S12 Price/Bluff (C1) & M03 Unknown-Villain Flush Outs (C2)', () => {
  it('C1: S12 terminal call price is 200/700 = 28.57% with exact EV sign boundary and subset bluff EV -3.45 BB', () => {
    const req = requiredEquityToCall(500, 200);
    assert.ok(Math.abs(req - 200 / 700) < 1e-12);
    assert.equal((req * 100).toFixed(2), '28.57');
    assert.ok(terminalCallEV(0.28, 500, 200) < 0);
    assert.ok(Math.abs(terminalCallEV(2 / 7, 500, 200)) < 1e-9);
    assert.ok(terminalCallEV(0.29, 500, 200) > 0);

    // 15 into 20 bluff needs 42.9% whole-range folds; 55% of 60% = 33% loses 3.45 BB
    const alpha = pureBluffBreakevenAlpha(15, 20);
    assert.equal((alpha * 100).toFixed(1), '42.9');
    const ev = terminalPureBluffEV(0.6 * 0.55, 20, 15);
    assert.ok(Math.abs(ev - -3.45) < 1e-9, `Expected -3.45, got ${ev}`);
  });

  it('C2: M03 unknown-villain flush draw Ah Kh on 9h 4h 2c counts exact 9 hearts (19.15% / 34.97%), excluding board pairs', () => {
    const hero = parseCardCodes(['Ah', 'Kh']) as [number, number];
    const board = parseCardCodes(['9h', '4h', '2c']);
    const result = analyzeNextCardOuts(hero, board);
    assert.equal(result.unseenCount, 47);
    assert.equal(result.cleanOuts.length, 9);
    assert.equal(result.dirtyOuts.length, 0);
    assert.equal((exactHitNextCard(result.cleanOuts.length, 47) * 100).toFixed(2), '19.15');
    assert.equal((exactHitTwoCards(result.cleanOuts.length, 47) * 100).toFixed(2), '34.97');
  });
});
