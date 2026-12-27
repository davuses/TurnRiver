import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createXoshiro256StarStar } from '../domain/prng';
import { DEFAULT_ARENA_CONFIG, type SeatHudStats, type TableActionLogItem } from '../poker/tableEngine';
import type { Card, Position, Rank, Suit } from '../poker/types';
import { runHeadlessBenchmark } from './benchmark';
import { holeCardsToCodes } from './cardBridge';
import {
  cloneExpertParams,
  DEFAULT_EXPERT_PARAMS,
  validateAndClampExpertParams,
  type SixMaxPreflopOverrides,
} from './expertParams';
import { createExpertPolicy } from './expertPolicy';
import { isActionLegal } from './observation';
import { ALL_COMBOS } from './rangeTracker';
import { analyzeSixMaxPreflopSpot, getHandProfile } from './sixMaxPreflop';
import { ensureSolverAssetsLoaded } from './solverAssets';
import type { ObservedSeat, PokerObservation } from './types';
import { cardCodeToCard } from './cardBridge';

function makeCard(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

const DEFAULT_HUD_STATS: SeatHudStats = {
  handsDealt: 10,
  vpipHands: 3,
  pfrHands: 2,
  threeBetOpps: 2,
  threeBetHands: 0,
  sawFlopHands: 2,
  wtsdHands: 1,
  cbetOpps: 1,
  cbetHands: 1,
  foldToCbetOpps: 1,
  foldToCbetHands: 1,
  postflopAggActs: 1,
  postflopCalls: 1,
  handsWon: 2,
};

const SIXMAX_POSITIONS: readonly Position[] = ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'];

function makeSixMaxPreflopObs(opts: {
  heroCards: [Card, Card];
  heroPos: Position;
  actionLog: TableActionLogItem[];
  preflopRaiseCount: number;
  currentBetBb: number;
  potBb: number;
  streetBetByPos?: Partial<Record<Position, number>>;
  foldedPositions?: readonly Position[];
  stackBb?: number;
}): PokerObservation {
  const stackBb = opts.stackBb ?? 100;
  const heroIdx = SIXMAX_POSITIONS.indexOf(opts.heroPos);
  const foldedSet = new Set(opts.foldedPositions ?? []);
  const streetBets = opts.streetBetByPos ?? {};

  const seats: ObservedSeat[] = SIXMAX_POSITIONS.map((pos, idx) => {
    const bet = streetBets[pos] ?? (pos === 'SB' ? 0.5 : pos === 'BB' ? 1 : 0);
    return {
      seatIndex: idx,
      name: `Seat_${pos}`,
      isHero: idx === heroIdx,
      archetype: 'Balanced Reg',
      position: pos,
      stackBb: Math.max(0, stackBb - bet),
      streetBetBb: bet,
      totalInvestedBb: bet,
      hasCards: true,
      folded: foldedSet.has(pos),
      allIn: false,
      actedThisStreet: idx !== heroIdx && bet > 0,
      lastActionText: '',
      didVpipThisHand: bet >= 1 && !(pos === 'BB' && bet === 1),
      didPfrThisHand: false,
      didThreeBetThisHand: false,
      hadThreeBetOppThisHand: false,
      didSawFlopThisHand: false,
      hadCbetOppThisHand: false,
      hadFoldToCbetOppThisHand: false,
      stats: { ...DEFAULT_HUD_STATS },
    };
  });

  const heroSeat = seats[heroIdx];
  const toCall = Math.max(0, Math.min(heroSeat.stackBb, opts.currentBetBb - heroSeat.streetBetBb));
  const minRaiseBb = opts.preflopRaiseCount === 0 ? 1 : Math.max(1, opts.currentBetBb - 1);
  const minTotalBetBb = Math.min(
    heroSeat.streetBetBb + heroSeat.stackBb,
    Math.max(opts.currentBetBb + minRaiseBb, 2)
  );
  const maxTotalBetBb = heroSeat.streetBetBb + heroSeat.stackBb;
  const reqEq = toCall > 0 ? toCall / (opts.potBb + toCall) : 0;

  return {
    observationVersion: 1,
    config: {
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 6,
      startingStackBb: 100,
      arenaFormat: 'cash',
      speed: 'instant',
      botDifficulty: 'pro',
      botArchetypes: ['Balanced Reg', 'Balanced Reg', 'Balanced Reg', 'Balanced Reg', 'Balanced Reg'],
      anteBb: 0,
      straddleEnabled: false,
    },
    handNumber: 1,
    phase: 'PREFLOP',
    street: 'preflop',
    buttonSeatIndex: 0,
    actingSeatIndex: heroIdx,
    preflopAggressorSeatIndex: null,
    preflopRaiseCount: opts.preflopRaiseCount,
    flopCbetActive: false,
    potBb: opts.potBb,
    currentBetBb: opts.currentBetBb,
    minRaiseBb,
    lastFullRaiseIncrementBb: minRaiseBb,
    callOnlySeatIndices: [],
    heroCards: opts.heroCards,
    heroCardCodes: holeCardsToCodes(opts.heroCards),
    board: [],
    boardCodes: [],
    seats,
    actionLog: opts.actionLog,
    legalActions: {
      canFold: toCall > 0,
      canCheck: toCall === 0,
      callAmountBb: toCall,
      canBetOrRaise: heroSeat.stackBb > toCall,
      isBet: opts.currentBetBb === 0,
      minTotalBetBb,
      maxTotalBetBb,
    },
    effectivePotOdds: {
      effectiveToCall: toCall,
      effectivePotBb: opts.potBb,
      reqEq,
    },
  };
}

function logBlinds(): TableActionLogItem[] {
  return [
    { street: 'preflop', seatName: 'Seat_SB', position: 'SB', text: 'Posts SB 0.5bb', actionSpec: { kind: 'post_sb', amountBb: 0.5 } },
    { street: 'preflop', seatName: 'Seat_BB', position: 'BB', text: 'Posts BB 1bb', actionSpec: { kind: 'post_bb', amountBb: 1 } },
  ];
}

function logAction(
  pos: Position,
  kind: 'raise' | 'three_bet' | 'call' | 'fold',
  amountBb?: number
): TableActionLogItem {
  return {
    street: 'preflop',
    seatName: `Seat_${pos}`,
    position: pos,
    text: `${kind} ${amountBb ?? ''}`,
    actionSpec: amountBb !== undefined ? { kind, amountBb } : { kind },
  };
}

const ALL_PF_OVERRIDES: SixMaxPreflopOverrides = {
  openerAwareDefense: true,
  squeezeAndMwDefend: true,
  limpIsolation: true,
  coldAndPosition3BetDefense: true,
};

describe('sixMaxPreflop v2', () => {
  it('omits sixMaxPreflopOverrides from DEFAULT_EXPERT_PARAMS and preserves it on validate/clone', () => {
    assert.equal(DEFAULT_EXPERT_PARAMS.sixMaxPreflopOverrides, undefined);
    const def = validateAndClampExpertParams({});
    assert.equal(def.sixMaxPreflopOverrides, undefined);

    const validated = validateAndClampExpertParams({
      sixMaxPreflopOverrides: {
        openerAwareDefense: true,
        squeezeAndMwDefend: false,
        limpIsolation: true,
      },
    });
    assert.deepEqual(validated.sixMaxPreflopOverrides, {
      openerAwareDefense: true,
      squeezeAndMwDefend: false,
      limpIsolation: true,
    });
    const cloned = cloneExpertParams(validated);
    assert.deepEqual(cloned.sixMaxPreflopOverrides, validated.sixMaxPreflopOverrides);
    assert.notEqual(cloned.sixMaxPreflopOverrides, validated.sixMaxPreflopOverrides);
  });

  it('analyzes single open, open+cold-callers, SB limp, multi-limp, and cold vs opener 3-bet spots', () => {
    // Single open by UTG
    const obsOpen = makeSixMaxPreflopObs({
      heroCards: [makeCard('A', 's'), makeCard('K', 'h')],
      heroPos: 'BB',
      actionLog: [...logBlinds(), logAction('UTG', 'raise', 2.3)],
      preflopRaiseCount: 1,
      currentBetBb: 2.3,
      potBb: 3.8,
      streetBetByPos: { UTG: 2.3 },
    });
    const sOpen = analyzeSixMaxPreflopSpot(obsOpen, 1);
    assert.equal(sOpen.raisesSeen, 1);
    assert.equal(sOpen.openerPosition, 'UTG');
    assert.equal(sOpen.openerSeatIndex, 3);
    assert.equal(sOpen.coldCallersCount, 0);
    assert.equal(sOpen.limpersCount, 0);

    // Open + 2 cold callers
    const obsSqz = makeSixMaxPreflopObs({
      heroCards: [makeCard('A', 's'), makeCard('Q', 's')],
      heroPos: 'BB',
      actionLog: [
        ...logBlinds(),
        logAction('UTG', 'raise', 2.3),
        logAction('CO', 'call', 2.3),
        logAction('BTN', 'call', 2.3),
      ],
      preflopRaiseCount: 1,
      currentBetBb: 2.3,
      potBb: 8.4,
      streetBetByPos: { UTG: 2.3, CO: 2.3, BTN: 2.3 },
    });
    const sSqz = analyzeSixMaxPreflopSpot(obsSqz, 1);
    assert.equal(sSqz.openerPosition, 'UTG');
    assert.equal(sSqz.coldCallersCount, 2);
    assert.deepEqual(sSqz.coldCallerPositions, ['CO', 'BTN']);

    // SB limp
    const obsSbLimp = makeSixMaxPreflopObs({
      heroCards: [makeCard('K', 's'), makeCard('9', 's')],
      heroPos: 'BB',
      actionLog: [
        ...logBlinds(),
        logAction('UTG', 'fold'),
        logAction('HJ', 'fold'),
        logAction('CO', 'fold'),
        logAction('BTN', 'fold'),
        logAction('SB', 'call', 0.5),
      ],
      preflopRaiseCount: 0,
      currentBetBb: 1,
      potBb: 2,
      streetBetByPos: { SB: 1, BB: 1 },
      foldedPositions: ['UTG', 'HJ', 'CO', 'BTN'],
    });
    const sSbLimp = analyzeSixMaxPreflopSpot(obsSbLimp, 1);
    assert.equal(sSbLimp.limpersCount, 1);
    assert.deepEqual(sSbLimp.limperPositions, ['SB']);

    // Multi-limper pot
    const obsMultiLimp = makeSixMaxPreflopObs({
      heroCards: [makeCard('5', 'd'), makeCard('5', 'c')],
      heroPos: 'BTN',
      actionLog: [
        ...logBlinds(),
        logAction('UTG', 'call', 1),
        logAction('CO', 'call', 1),
      ],
      preflopRaiseCount: 0,
      currentBetBb: 1,
      potBb: 3.5,
      streetBetByPos: { UTG: 1, CO: 1 },
    });
    const sMultiLimp = analyzeSixMaxPreflopSpot(obsMultiLimp, 1);
    assert.equal(sMultiLimp.limpersCount, 2);
    assert.deepEqual(sMultiLimp.limperPositions, ['UTG', 'CO']);

    // Cold facing 3-bet
    const obsCold3b = makeSixMaxPreflopObs({
      heroCards: [makeCard('K', 's'), makeCard('Q', 'h')],
      heroPos: 'BB',
      actionLog: [
        ...logBlinds(),
        logAction('UTG', 'raise', 2.3),
        logAction('BTN', 'three_bet', 7.5),
      ],
      preflopRaiseCount: 2,
      currentBetBb: 7.5,
      potBb: 11.3,
      streetBetByPos: { UTG: 2.3, BTN: 7.5 },
    });
    const sCold3b = analyzeSixMaxPreflopSpot(obsCold3b, 1);
    assert.equal(sCold3b.heroOpened, false);
    assert.equal(sCold3b.openerPosition, 'UTG');
    assert.equal(sCold3b.threeBettorPosition, 'BTN');

    // Opener facing 3-bet
    const obsOpen3b = makeSixMaxPreflopObs({
      heroCards: [makeCard('A', 's'), makeCard('J', 's')],
      heroPos: 'BTN',
      actionLog: [
        ...logBlinds(),
        logAction('BTN', 'raise', 2.3),
        logAction('BB', 'three_bet', 9.0),
      ],
      preflopRaiseCount: 2,
      currentBetBb: 9.0,
      potBb: 11.8,
      streetBetByPos: { BTN: 2.3, BB: 9.0 },
    });
    const sOpen3b = analyzeSixMaxPreflopSpot(obsOpen3b, 1);
    assert.equal(sOpen3b.heroOpened, true);
    assert.equal(sOpen3b.openerPosition, 'BTN');
    assert.equal(sOpen3b.threeBettorPosition, 'BB');
  });

  it('implements opener-aware defense: BB tighter vs UTG than BTN, IP 3-bet sizing vs SB, tight SB', async () => {
    await ensureSolverAssetsLoaded();
    const policy = createExpertPolicy({
      id: 'pf_opener_test',
      params: { sixMaxPreflopOverrides: { openerAwareDefense: true } },
    });
    const rng = createXoshiro256StarStar('pf-opener-unit');

    // BB with 65s facing UTG open vs BTN open vs SB open
    const k9o = [makeCard('K', 's'), makeCard('9', 'h')] as [Card, Card];
    const obsVsUtg = makeSixMaxPreflopObs({
      heroCards: k9o,
      heroPos: 'BB',
      actionLog: [...logBlinds(), logAction('UTG', 'raise', 2.3)],
      preflopRaiseCount: 1,
      currentBetBb: 2.3,
      potBb: 3.8,
      streetBetByPos: { UTG: 2.3, BB: 1 },
    });
    const obsVsBtn = makeSixMaxPreflopObs({
      heroCards: k9o,
      heroPos: 'BB',
      actionLog: [...logBlinds(), logAction('BTN', 'raise', 2.3)],
      preflopRaiseCount: 1,
      currentBetBb: 2.3,
      potBb: 3.8,
      streetBetByPos: { BTN: 2.3, BB: 1 },
    });
    const dUtg = policy.decide(obsVsUtg, { rng: () => rng.nextFloat(), speed: 'instant' });
    const dBtn = policy.decide(obsVsBtn, { rng: () => rng.nextFloat(), speed: 'instant' });
    assert.ok(
      (dUtg.actionProbs?.fold ?? 0) > (dBtn.actionProbs?.fold ?? 0),
      `Expected BB to fold K9o more vs UTG (${dUtg.actionProbs?.fold}) than vs BTN (${dBtn.actionProbs?.fold})`
    );

    // BB vs SB open with AA uses IP 3-bet sizing (~3.0x = 6.9bb)
    const obsBbVsSb = makeSixMaxPreflopObs({
      heroCards: [makeCard('A', 's'), makeCard('A', 'h')],
      heroPos: 'BB',
      actionLog: [...logBlinds(), logAction('SB', 'raise', 2.3)],
      preflopRaiseCount: 1,
      currentBetBb: 2.3,
      potBb: 3.8,
      streetBetByPos: { SB: 2.3, BB: 1 },
    });
    const dBbVsSb = policy.decide(obsBbVsSb, { rng: () => 0.01, speed: 'instant' });
    assert.equal(dBbVsSb.action.type, 'raise');
    assert.ok(
      dBbVsSb.action.raiseToBb !== undefined && Math.abs(dBbVsSb.action.raiseToBb - 6.9) < 0.15,
      `Expected BB IP 3-bet vs SB ~6.9bb, got ${dBbVsSb.action.raiseToBb}`
    );

    // SB vs UTG open with T9s mostly folds (tight 3-bet-or-fold)
    const obsSbVsUtg = makeSixMaxPreflopObs({
      heroCards: [makeCard('T', 's'), makeCard('9', 's')],
      heroPos: 'SB',
      actionLog: [...logBlinds(), logAction('UTG', 'raise', 2.3)],
      preflopRaiseCount: 1,
      currentBetBb: 2.3,
      potBb: 3.8,
      streetBetByPos: { UTG: 2.3, SB: 0.5 },
    });
    const dSbVsUtg = policy.decide(obsSbVsUtg, { rng: () => 0.99, speed: 'instant' });
    assert.ok(
      (dSbVsUtg.actionProbs?.fold ?? 0) >= 0.7,
      `Expected SB vs UTG T9s mostly fold, got ${JSON.stringify(dSbVsUtg.actionProbs)}`
    );
  });

  it('scales squeeze sizing with cold-callers and defends playable hands in BB multiway', async () => {
    await ensureSolverAssetsLoaded();
    const policy = createExpertPolicy({
      id: 'pf_sqz_test',
      params: { sixMaxPreflopOverrides: { squeezeAndMwDefend: true } },
    });

    // Squeeze sizing with AA in BB facing BTN open 2.3 + SB call
    const obsSqz = makeSixMaxPreflopObs({
      heroCards: [makeCard('A', 's'), makeCard('A', 'h')],
      heroPos: 'BB',
      actionLog: [
        ...logBlinds(),
        logAction('BTN', 'raise', 2.3),
        logAction('SB', 'call', 1.8),
      ],
      preflopRaiseCount: 1,
      currentBetBb: 2.3,
      potBb: 5.6,
      streetBetByPos: { BTN: 2.3, SB: 2.3, BB: 1 },
    });
    const dSqz = policy.decide(obsSqz, { rng: () => 0.01, speed: 'instant' });
    assert.equal(dSqz.action.type, 'raise');
    assert.ok(
      dSqz.action.raiseToBb !== undefined && dSqz.action.raiseToBb > 2.3 * 3.5,
      `Expected squeeze size > 3.5x open (8.05bb), got ${dSqz.action.raiseToBb}`
    );

    // BB facing CO open + BTN call: calls 76s, folds dominated J4o
    const obsCall76s = makeSixMaxPreflopObs({
      heroCards: [makeCard('7', 's'), makeCard('6', 's')],
      heroPos: 'BB',
      actionLog: [
        ...logBlinds(),
        logAction('CO', 'raise', 2.3),
        logAction('BTN', 'call', 2.3),
      ],
      preflopRaiseCount: 1,
      currentBetBb: 2.3,
      potBb: 6.1,
      streetBetByPos: { CO: 2.3, BTN: 2.3, BB: 1 },
    });
    const obsFoldJ4o = makeSixMaxPreflopObs({
      heroCards: [makeCard('J', 's'), makeCard('4', 'h')],
      heroPos: 'BB',
      actionLog: [
        ...logBlinds(),
        logAction('CO', 'raise', 2.3),
        logAction('BTN', 'call', 2.3),
      ],
      preflopRaiseCount: 1,
      currentBetBb: 2.3,
      potBb: 6.1,
      streetBetByPos: { CO: 2.3, BTN: 2.3, BB: 1 },
    });
    const d76s = policy.decide(obsCall76s, { rng: () => 0.5, speed: 'instant' });
    const dJ4o = policy.decide(obsFoldJ4o, { rng: () => 0.5, speed: 'instant' });
    assert.ok(
      (d76s.actionProbs?.call ?? 0) > 0.7,
      `Expected BB to call 76s multiway, got ${JSON.stringify(d76s.actionProbs)}`
    );
    assert.ok(
      (dJ4o.actionProbs?.fold ?? 0) > 0.8,
      `Expected BB to fold J4o multiway, got ${JSON.stringify(dJ4o.actionProbs)}`
    );
  });

  it('handles limp isolation for BB vs SB limp and BTN vs multi-limpers', async () => {
    await ensureSolverAssetsLoaded();
    const policy = createExpertPolicy({
      id: 'pf_limp_test',
      params: { sixMaxPreflopOverrides: { limpIsolation: true } },
    });

    // BB vs SB limp with AJs iso-raises ~3.5bb and never folds
    const obsBbIso = makeSixMaxPreflopObs({
      heroCards: [makeCard('A', 's'), makeCard('J', 's')],
      heroPos: 'BB',
      actionLog: [
        ...logBlinds(),
        logAction('UTG', 'fold'),
        logAction('HJ', 'fold'),
        logAction('CO', 'fold'),
        logAction('BTN', 'fold'),
        logAction('SB', 'call', 0.5),
      ],
      preflopRaiseCount: 0,
      currentBetBb: 1,
      potBb: 2,
      streetBetByPos: { SB: 1, BB: 1 },
      foldedPositions: ['UTG', 'HJ', 'CO', 'BTN'],
    });
    const dBbIso = policy.decide(obsBbIso, { rng: () => 0.01, speed: 'instant' });
    assert.equal(dBbIso.action.type, 'raise');
    assert.equal(dBbIso.actionProbs?.fold ?? 0, 0);
    assert.ok(
      dBbIso.action.raiseToBb !== undefined && Math.abs(dBbIso.action.raiseToBb - 3.5) < 0.15,
      `Expected BB iso vs SB ~3.5bb, got ${dBbIso.action.raiseToBb}`
    );

    // BTN vs 2 limpers with AKs sizes up to ~5bb
    const obsBtnIso = makeSixMaxPreflopObs({
      heroCards: [makeCard('A', 'h'), makeCard('K', 'h')],
      heroPos: 'BTN',
      actionLog: [
        ...logBlinds(),
        logAction('UTG', 'call', 1),
        logAction('CO', 'call', 1),
      ],
      preflopRaiseCount: 0,
      currentBetBb: 1,
      potBb: 3.5,
      streetBetByPos: { UTG: 1, CO: 1 },
    });
    const dBtnIso = policy.decide(obsBtnIso, { rng: () => 0.01, speed: 'instant' });
    assert.equal(dBtnIso.action.type, 'raise');
    assert.ok(
      dBtnIso.action.raiseToBb !== undefined && Math.abs(dBtnIso.action.raiseToBb - 5.0) < 0.15,
      `Expected BTN iso vs 2 limpers ~5.0bb, got ${dBtnIso.action.raiseToBb}`
    );

    // BTN vs 2 limpers with speculative 76s overlimps
    const p76s = getHandProfile('76s');
    assert.ok(p76s && p76s.playabilityPct <= 0.42);
    const obsBtnOverlimp = makeSixMaxPreflopObs({
      heroCards: [makeCard('7', 's'), makeCard('6', 's')],
      heroPos: 'BTN',
      actionLog: [
        ...logBlinds(),
        logAction('UTG', 'call', 1),
        logAction('CO', 'call', 1),
      ],
      preflopRaiseCount: 0,
      currentBetBb: 1,
      potBb: 3.5,
      streetBetByPos: { UTG: 1, CO: 1 },
    });
    const dOverlimp = policy.decide(obsBtnOverlimp, { rng: () => 0.5, speed: 'instant' });
    assert.ok(
      (dOverlimp.actionProbs?.call ?? 0) >= 0.8,
      `Expected BTN overlimp with 76s, got ${JSON.stringify(dOverlimp.actionProbs)}`
    );
  });

  it('tightens cold-facing-3bet dramatically and separates IP vs OOP opener 3-bet defense', async () => {
    await ensureSolverAssetsLoaded();
    const policy = createExpertPolicy({
      id: 'pf_3bet_test',
      params: { sixMaxPreflopOverrides: { coldAndPosition3BetDefense: true } },
    });

    // Cold facing UTG open + BTN 3-bet in BB: folds KQo, AJo, 99; continues with AA
    for (const [c0, c1] of [
      [makeCard('K', 's'), makeCard('Q', 'h')],
      [makeCard('A', 's'), makeCard('J', 'h')],
      [makeCard('9', 's'), makeCard('9', 'h')],
    ] as [Card, Card][]) {
      const obsCold = makeSixMaxPreflopObs({
        heroCards: [c0, c1],
        heroPos: 'BB',
        actionLog: [
          ...logBlinds(),
          logAction('UTG', 'raise', 2.3),
          logAction('BTN', 'three_bet', 7.5),
        ],
        preflopRaiseCount: 2,
        currentBetBb: 7.5,
        potBb: 11.3,
        streetBetByPos: { UTG: 2.3, BTN: 7.5, BB: 1 },
      });
      const dec = policy.decide(obsCold, { rng: () => 0.5, speed: 'instant' });
      assert.ok(isActionLegal(dec.action, obsCold.legalActions));
      assert.ok(
        (dec.actionProbs?.fold ?? 0) >= 0.9,
        `Expected BB cold-facing 3-bet to fold ${c0.rank}${c1.rank}, got ${JSON.stringify(dec.actionProbs)}`
      );
    }

    const obsColdAa = makeSixMaxPreflopObs({
      heroCards: [makeCard('A', 's'), makeCard('A', 'h')],
      heroPos: 'BB',
      actionLog: [
        ...logBlinds(),
        logAction('UTG', 'raise', 2.3),
        logAction('BTN', 'three_bet', 7.5),
      ],
      preflopRaiseCount: 2,
      currentBetBb: 7.5,
      potBb: 11.3,
      streetBetByPos: { UTG: 2.3, BTN: 7.5, BB: 1 },
    });
    const dColdAa = policy.decide(obsColdAa, { rng: () => 0.01, speed: 'instant' });
    assert.equal(dColdAa.action.type, 'raise');

    // BTN opener IP defends wider vs BB 3-bet than UTG opener OOP vs BTN 3-bet (T9s)
    const obsBtnIp = makeSixMaxPreflopObs({
      heroCards: [makeCard('T', 's'), makeCard('9', 's')],
      heroPos: 'BTN',
      actionLog: [
        ...logBlinds(),
        logAction('BTN', 'raise', 2.3),
        logAction('BB', 'three_bet', 9.0),
      ],
      preflopRaiseCount: 2,
      currentBetBb: 9.0,
      potBb: 11.8,
      streetBetByPos: { BTN: 2.3, BB: 9.0 },
    });
    const obsUtgOop = makeSixMaxPreflopObs({
      heroCards: [makeCard('T', 's'), makeCard('9', 's')],
      heroPos: 'UTG',
      actionLog: [
        ...logBlinds(),
        logAction('UTG', 'raise', 2.3),
        logAction('BTN', 'three_bet', 7.5),
      ],
      preflopRaiseCount: 2,
      currentBetBb: 7.5,
      potBb: 11.3,
      streetBetByPos: { UTG: 2.3, BTN: 7.5 },
    });
    const dBtnIp = policy.decide(obsBtnIp, { rng: () => 0.5, speed: 'instant' });
    const dUtgOop = policy.decide(obsUtgOop, { rng: () => 0.5, speed: 'instant' });
    assert.ok(
      (dBtnIp.actionProbs?.fold ?? 0) < (dUtgOop.actionProbs?.fold ?? 0),
      `Expected BTN IP (${dBtnIp.actionProbs?.fold}) to fold T9s less vs 3-bet than UTG OOP (${dUtgOop.actionProbs?.fold})`
    );
  });

  it('supports standalone coldVs3BetFix without touching opener-vs-3bet, and fixes SB OOP 3-bet defense rate', async () => {
    await ensureSolverAssetsLoaded();
    const basePolicy = createExpertPolicy({ id: 'v106_base_3b' });
    const coldOnlyPolicy = createExpertPolicy({
      id: 'pf_cold_only',
      params: { sixMaxPreflopOverrides: { coldVs3BetFix: true } },
    });
    const full3bPolicy = createExpertPolicy({
      id: 'pf_full_3b',
      params: { sixMaxPreflopOverrides: { coldAndPosition3BetDefense: true } },
    });

    // coldVs3BetFix folds cold KQo and 99 vs UTG open + BTN 3-bet
    for (const [c0, c1] of [
      [makeCard('K', 's'), makeCard('Q', 'h')],
      [makeCard('9', 's'), makeCard('9', 'h')],
    ] as [Card, Card][]) {
      const obsCold = makeSixMaxPreflopObs({
        heroCards: [c0, c1],
        heroPos: 'BB',
        actionLog: [
          ...logBlinds(),
          logAction('UTG', 'raise', 2.3),
          logAction('BTN', 'three_bet', 7.5),
        ],
        preflopRaiseCount: 2,
        currentBetBb: 7.5,
        potBb: 11.3,
        streetBetByPos: { UTG: 2.3, BTN: 7.5, BB: 1 },
      });
      const dec = coldOnlyPolicy.decide(obsCold, { rng: () => 0.5, speed: 'instant' });
      assert.ok(
        (dec.actionProbs?.fold ?? 0) >= 0.9,
        `Expected coldVs3BetFix to fold cold ${c0.rank}${c1.rank}, got ${JSON.stringify(dec.actionProbs)}`
      );
    }

    // coldVs3BetFix falls through identically to v1.0.6 when Hero IS the original opener facing a 3-bet
    const obsOpener = makeSixMaxPreflopObs({
      heroCards: [makeCard('K', 's'), makeCard('J', 's')],
      heroPos: 'CO',
      actionLog: [
        ...logBlinds(),
        logAction('CO', 'raise', 2.3),
        logAction('BTN', 'three_bet', 7.5),
      ],
      preflopRaiseCount: 2,
      currentBetBb: 7.5,
      potBb: 11.3,
      streetBetByPos: { CO: 2.3, BTN: 7.5 },
    });
    const dBase = basePolicy.decide(obsOpener, { rng: () => 0.42, speed: 'instant' });
    const dColdOnly = coldOnlyPolicy.decide(obsOpener, { rng: () => 0.42, speed: 'instant' });
    assert.deepEqual(dColdOnly.action, dBase.action);
    assert.deepEqual(dColdOnly.actionProbs, dBase.actionProbs);

    // SB opener vs BB 3-bet combo-weighted defense rate across SB's 42% opening range must be in [40%, 56%]
    const handMap = new Map<string, { cards: [Card, Card]; combos: number }>();
    for (const c of ALL_COMBOS) {
      const existing = handMap.get(c.handKey);
      if (existing) {
        existing.combos++;
      } else {
        handMap.set(c.handKey, { cards: [cardCodeToCard(c.c0), cardCodeToCard(c.c1)], combos: 1 });
      }
    }
    let openCombos = 0;
    let defendCombos = 0;
    for (const [key, entry] of handMap) {
      const profile = getHandProfile(key);
      if (!profile || profile.linearPct > 0.42) continue;
      openCombos += entry.combos;
      const obsSb = makeSixMaxPreflopObs({
        heroCards: entry.cards,
        heroPos: 'SB',
        actionLog: [
          ...logBlinds(),
          logAction('SB', 'raise', 3.0),
          logAction('BB', 'three_bet', 9.0),
        ],
        preflopRaiseCount: 2,
        currentBetBb: 9.0,
        potBb: 12.0,
        streetBetByPos: { SB: 3.0, BB: 9.0 },
      });
      const dec = full3bPolicy.decide(obsSb, { rng: () => 0.5, speed: 'instant' });
      const foldProb = dec.actionProbs?.fold ?? 0;
      defendCombos += entry.combos * (1 - foldProb);
    }
    const defRate = defendCombos / openCombos;
    assert.ok(
      defRate >= 0.40 && defRate <= 0.56,
      `Expected SB opener vs BB 3-bet defense rate in [0.40, 0.56], got ${(defRate * 100).toFixed(1)}%`
    );
  });

  it('maintains exact HU bit-for-bit parity vs v1.0.6 and clean 6-max execution', async () => {
    await ensureSolverAssetsLoaded();
    const basePolicy = createExpertPolicy({ id: 'v106_base' });
    const pfAllPolicy = createExpertPolicy({
      id: 'pf_all',
      params: { sixMaxPreflopOverrides: ALL_PF_OVERRIDES },
    });

    const origNow = performance.now;
    performance.now = () => 0;
    let huParity: ReturnType<typeof runHeadlessBenchmark>;
    let sixMax: ReturnType<typeof runHeadlessBenchmark>;
    try {
      huParity = runHeadlessBenchmark({
        mode: 'hu_100bb',
        candidate: pfAllPolicy,
        opponent: basePolicy,
        dealSets: 40,
        seed: 'pf-all-hu-parity',
        speed: 'instant',
      });
      sixMax = runHeadlessBenchmark({
        mode: 'sixmax_100bb',
        candidate: pfAllPolicy,
        opponent: basePolicy,
        dealSets: 30,
        seed: 'pf-all-6m-smoke',
        speed: 'instant',
      });
    } finally {
      performance.now = origNow;
    }
    assert.equal(huParity.illegalActionCount, 0);
    assert.equal(huParity.chipConservationFailures, 0);
    assert.ok(Math.abs(huParity.evBbPer100) < 1e-6, `Expected HU EV delta 0, got ${huParity.evBbPer100}`);
    assert.ok(Math.abs(huParity.bbPer100) < 1e-6, `Expected HU raw delta 0, got ${huParity.bbPer100}`);

    assert.equal(sixMax.illegalActionCount, 0);
    assert.equal(sixMax.chipConservationFailures, 0);
    assert.ok((sixMax.provenanceCounts.preflop_gto_table ?? 0) > 0);
  });
});
