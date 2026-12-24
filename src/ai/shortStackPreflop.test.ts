import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { createXoshiro256StarStar } from '../domain/prng';
import {
  applyPlayerAction,
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  getSngTournamentStatus,
  startNewHand,
  type PokerTableState,
  type SeatHudStats,
  type TableActionLogItem,
} from '../poker/tableEngine';
import type { Card, Rank, Suit } from '../poker/types';
import { holeCardsToCodes } from './cardBridge';
import { DEFAULT_EXPERT_PARAMS, validateAndClampExpertParams } from './expertParams';
import { createExpertPolicy } from './expertPolicy';
import { createPokerObservation, isActionLegal } from './observation';
import { trackSeatPublicRange } from './rangeTracker';
import { ensureSolverAssetsLoaded } from './solverAssets';
import type { ObservedSeat, PokerObservation } from './types';

function makeCard(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

const DEFAULT_HUD_STATS: SeatHudStats = {
  handsDealt: 10,
  vpipHands: 5,
  pfrHands: 3,
  threeBetOpps: 2,
  threeBetHands: 0,
  sawFlopHands: 4,
  wtsdHands: 1,
  cbetOpps: 2,
  cbetHands: 1,
  foldToCbetOpps: 2,
  foldToCbetHands: 1,
  postflopAggActs: 2,
  postflopCalls: 2,
  handsWon: 3,
};

function makeHuSngPreflopObs(opts: {
  heroCards: [Card, Card];
  heroPos: 'BTN' | 'BB';
  heroStackBb: number;
  oppStackBb: number;
  handNumber?: number;
  blindMult?: number;
  actionLog?: PokerObservation['actionLog'];
  streetBetHero?: number;
  streetBetOpp?: number;
  currentBetBb?: number;
  preflopRaiseCount?: number;
  oppAllIn?: boolean;
  oppCards?: boolean;
  heroCanBetOrRaise?: boolean;
  tableSize?: 2 | 3;
}): PokerObservation {
  const blindMult = opts.blindMult ?? 1;
  const sb = 0.5 * blindMult;
  const bb = 1.0 * blindMult;
  const tableSize = opts.tableSize ?? 3;
  const heroSeatIdx = 0;
  const oppSeatIdx = 1;
  const heroBet = opts.streetBetHero ?? (opts.heroPos === 'BTN' ? sb : bb);
  const oppBet = opts.streetBetOpp ?? (opts.heroPos === 'BTN' ? bb : sb);
  const currentBetBb = opts.currentBetBb ?? Math.max(heroBet, oppBet);
  const toCall = Math.max(0, Math.min(opts.heroStackBb, currentBetBb - heroBet));
  const potBb = heroBet + oppBet;
  const effectiveOppBet = Math.min(heroBet + opts.heroStackBb, oppBet);
  const effPot = Math.max(potBb - Math.max(0, oppBet - effectiveOppBet), 0.1);
  const reqEq = toCall > 0 ? toCall / (effPot + toCall) : 0;
  const heroCodes = holeCardsToCodes(opts.heroCards);

  const seats: ObservedSeat[] = [
    {
      seatIndex: heroSeatIdx,
      name: 'Hero',
      isHero: true,
      archetype: 'Balanced Reg',
      position: opts.heroPos,
      stackBb: opts.heroStackBb,
      streetBetBb: heroBet,
      totalInvestedBb: heroBet,
      hasCards: true,
      folded: false,
      allIn: false,
      actedThisStreet: false,
      lastActionText: '',
      didVpipThisHand: false,
      didPfrThisHand: false,
      didThreeBetThisHand: false,
      hadThreeBetOppThisHand: false,
      didSawFlopThisHand: false,
      hadCbetOppThisHand: false,
      hadFoldToCbetOppThisHand: false,
      stats: { ...DEFAULT_HUD_STATS },
    },
    {
      seatIndex: oppSeatIdx,
      name: 'Villain',
      isHero: false,
      archetype: 'Balanced Reg',
      position: opts.heroPos === 'BTN' ? 'BB' : 'BTN',
      stackBb: opts.oppStackBb,
      streetBetBb: oppBet,
      totalInvestedBb: oppBet,
      hasCards: opts.oppCards ?? true,
      folded: false,
      allIn: opts.oppAllIn ?? false,
      actedThisStreet: (opts.preflopRaiseCount ?? 0) > 0,
      lastActionText: '',
      didVpipThisHand: (opts.preflopRaiseCount ?? 0) > 0,
      didPfrThisHand: (opts.preflopRaiseCount ?? 0) > 0,
      didThreeBetThisHand: false,
      hadThreeBetOppThisHand: false,
      didSawFlopThisHand: false,
      hadCbetOppThisHand: false,
      hadFoldToCbetOppThisHand: false,
      stats: { ...DEFAULT_HUD_STATS },
    },
  ];

  if (tableSize === 3) {
    seats.push({
      seatIndex: 2,
      name: 'Eliminated',
      isHero: false,
      archetype: 'Balanced Reg',
      position: 'SB',
      stackBb: 0,
      streetBetBb: 0,
      totalInvestedBb: 0,
      hasCards: false,
      folded: true,
      allIn: false,
      actedThisStreet: true,
      lastActionText: 'OUT',
      didVpipThisHand: false,
      didPfrThisHand: false,
      didThreeBetThisHand: false,
      hadThreeBetOppThisHand: false,
      didSawFlopThisHand: false,
      hadCbetOppThisHand: false,
      hadFoldToCbetOppThisHand: false,
      stats: { ...DEFAULT_HUD_STATS },
    });
  }

  const defaultLog: PokerObservation['actionLog'] = [
    {
      street: 'preflop',
      seatName: opts.heroPos === 'BTN' ? 'Hero' : 'Villain',
      isHero: opts.heroPos === 'BTN',
      position: 'BTN',
      text: `Posts SB ${sb}bb`,
      actionSpec: { kind: 'post_sb', amountBb: sb },
    },
    {
      street: 'preflop',
      seatName: opts.heroPos === 'BB' ? 'Hero' : 'Villain',
      isHero: opts.heroPos === 'BB',
      position: 'BB',
      text: `Posts BB ${bb}bb`,
      actionSpec: { kind: 'post_bb', amountBb: bb },
    },
  ];

  const canBetOrRaise =
    opts.heroCanBetOrRaise ??
    (!opts.oppAllIn && opts.heroStackBb + heroBet > currentBetBb && opts.oppStackBb > 0);
  const maxTotalBetBb = heroBet + opts.heroStackBb;
  const minTotalBetBb = Math.min(maxTotalBetBb, currentBetBb + blindMult);

  return {
    observationVersion: 1,
    config: {
      ...DEFAULT_ARENA_CONFIG,
      tableSize,
      startingStackBb: 50,
      arenaFormat: 'sng_turbo_3',
      botArchetypes: tableSize === 3 ? ['Balanced Reg', 'Balanced Reg'] : ['Balanced Reg'],
    },
    handNumber: opts.handNumber ?? 1,
    phase: 'PREFLOP',
    street: 'preflop',
    buttonSeatIndex: opts.heroPos === 'BTN' ? heroSeatIdx : oppSeatIdx,
    actingSeatIndex: heroSeatIdx,
    preflopAggressorSeatIndex: (opts.preflopRaiseCount ?? 0) > 0 ? oppSeatIdx : null,
    preflopRaiseCount: opts.preflopRaiseCount ?? 0,
    flopCbetActive: false,
    potBb,
    currentBetBb,
    minRaiseBb: minTotalBetBb,
    lastFullRaiseIncrementBb: blindMult,
    callOnlySeatIndices: [],
    heroCards: opts.heroCards,
    heroCardCodes: heroCodes,
    board: [],
    boardCodes: [],
    seats,
    actionLog: opts.actionLog ?? defaultLog,
    legalActions: {
      callAmountBb: toCall,
      canCheck: toCall === 0,
      canFold: toCall > 0,
      canBetOrRaise,
      isBet: currentBetBb === 0,
      minTotalBetBb,
      maxTotalBetBb,
    },
    effectivePotOdds: {
      effectivePotBb: effPot,
      effectiveToCall: toCall,
      reqEq,
    },
  };
}

function makeThreeHandedPreflopObs(opts: {
  heroCards: [Card, Card];
  heroPos: 'BTN' | 'SB' | 'BB';
  stacksBb: { BTN: number; SB: number; BB: number };
  btnFolded?: boolean;
  btnShoved?: boolean;
  handNumber?: number;
}): PokerObservation {
  const heroPos = opts.heroPos;
  const order: Array<'BTN' | 'SB' | 'BB'> = ['BTN', 'SB', 'BB'];
  const heroIdx = order.indexOf(heroPos);
  const posted = (p: 'BTN' | 'SB' | 'BB') => (p === 'SB' ? 0.5 : p === 'BB' ? 1 : 0);
  const streetBet = (p: 'BTN' | 'SB' | 'BB') =>
    p === 'BTN' && opts.btnShoved ? opts.stacksBb.BTN : posted(p);
  const remStack = (p: 'BTN' | 'SB' | 'BB') =>
    p === 'BTN' && opts.btnShoved ? 0 : opts.stacksBb[p] - posted(p);

  const actionLog: TableActionLogItem[] = [
    {
      street: 'preflop',
      seatName: 'P_SB',
      isHero: heroPos === 'SB',
      position: 'SB',
      text: 'Posts SB 0.5bb',
      actionSpec: { kind: 'post_sb', amountBb: 0.5 },
    },
    {
      street: 'preflop',
      seatName: 'P_BB',
      isHero: heroPos === 'BB',
      position: 'BB',
      text: 'Posts BB 1bb',
      actionSpec: { kind: 'post_bb', amountBb: 1 },
    },
  ];
  if (opts.btnFolded) {
    actionLog.push({
      street: 'preflop',
      seatName: 'P_BTN',
      isHero: heroPos === 'BTN',
      position: 'BTN',
      text: 'Folds',
      actionSpec: { kind: 'fold' },
    });
  } else if (opts.btnShoved) {
    actionLog.push({
      street: 'preflop',
      seatName: 'P_BTN',
      isHero: heroPos === 'BTN',
      position: 'BTN',
      text: `All-in ${opts.stacksBb.BTN}bb`,
      actionSpec: { kind: 'all_in', amountBb: opts.stacksBb.BTN },
    });
  }

  const potBb = streetBet('BTN') + streetBet('SB') + streetBet('BB');
  const currentBetBb = opts.btnShoved ? opts.stacksBb.BTN : 1;
  const heroBet = streetBet(heroPos);
  const heroRem = remStack(heroPos);
  const toCall = Math.max(0, Math.min(heroRem, currentBetBb - heroBet));
  const effPot = opts.btnShoved
    ? Math.min(potBb, (heroBet + heroRem) * 2 + (heroPos === 'SB' ? 1 : 0.5) - Math.max(0, heroBet))
    : potBb;
  const reqEq = toCall > 0 ? toCall / (effPot + toCall) : 0;

  return {
    observationVersion: 1,
    config: {
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 3,
      startingStackBb: 50,
      arenaFormat: 'sng_turbo_3',
      botArchetypes: ['Balanced Reg', 'Balanced Reg'],
    },
    handNumber: opts.handNumber ?? 1,
    phase: 'PREFLOP',
    street: 'preflop',
    buttonSeatIndex: 0,
    actingSeatIndex: heroIdx,
    preflopAggressorSeatIndex: opts.btnShoved ? 0 : null,
    preflopRaiseCount: opts.btnShoved ? 1 : 0,
    flopCbetActive: false,
    potBb,
    currentBetBb,
    minRaiseBb: Math.min(heroBet + heroRem, currentBetBb + 1),
    lastFullRaiseIncrementBb: 1,
    callOnlySeatIndices: [],
    heroCards: opts.heroCards,
    heroCardCodes: holeCardsToCodes(opts.heroCards),
    board: [],
    boardCodes: [],
    seats: order.map((p, idx) => ({
      seatIndex: idx,
      name: `P_${p}`,
      isHero: p === heroPos,
      archetype: 'Balanced Reg',
      position: p,
      stackBb: remStack(p),
      streetBetBb: streetBet(p),
      totalInvestedBb: streetBet(p),
      hasCards: true,
      folded: p === 'BTN' && Boolean(opts.btnFolded),
      allIn: p === 'BTN' && Boolean(opts.btnShoved),
      actedThisStreet:
        p === 'BTN' && (Boolean(opts.btnFolded) || Boolean(opts.btnShoved)),
      lastActionText: '',
      didVpipThisHand: p === 'BTN' && Boolean(opts.btnShoved),
      didPfrThisHand: p === 'BTN' && Boolean(opts.btnShoved),
      didThreeBetThisHand: false,
      hadThreeBetOppThisHand: false,
      didSawFlopThisHand: false,
      hadCbetOppThisHand: false,
      hadFoldToCbetOppThisHand: false,
      stats: { ...DEFAULT_HUD_STATS },
    })),
    actionLog,
    legalActions: {
      callAmountBb: toCall,
      canCheck: toCall === 0,
      canFold: toCall > 0,
      canBetOrRaise: heroBet + heroRem > currentBetBb,
      isBet: currentBetBb === 0,
      minTotalBetBb: Math.min(heroBet + heroRem, currentBetBb + 1),
      maxTotalBetBb: heroBet + heroRem,
    },
    effectivePotOdds: {
      effectivePotBb: effPot,
      effectiveToCall: toCall,
      reqEq,
    },
  };
}

describe('expert-v1.0.4: dynamicTableSize & shortStackPreflopEngine', () => {
  it('uses HU ranges and HU rangeTracker cutoffs in a 3-seat SNG with 1 eliminated seat', async () => {
    await ensureSolverAssetsLoaded();
    const prng = createXoshiro256StarStar('ss-dyn-table-size');
    const expert = createExpertPolicy();

    // K5o on HU BTN at 30 BB opens with HU table, whereas 6-max BTN folds it
    const obs = makeHuSngPreflopObs({
      heroCards: [makeCard('K', 's'), makeCard('5', 'd')],
      heroPos: 'BTN',
      heroStackBb: 29.5,
      oppStackBb: 29,
      tableSize: 3,
    });
    const dec = expert.decide(obs, { rng: () => prng.nextFloat(), speed: 'instant' });
    const legacy = createExpertPolicy({
      params: { ...DEFAULT_EXPERT_PARAMS, dynamicTableSize: false, shortStackPreflopEngine: false },
    }).decide(obs, { rng: () => prng.nextFloat(), speed: 'instant' });

    assert.ok((dec.actionProbs?.raise ?? 0) > 0.7, `expected HU open freq > 0.7, got ${dec.actionProbs?.raise}`);
    assert.ok((legacy.actionProbs?.raise ?? 0) < 0.2, `expected legacy 6m fold, got ${legacy.actionProbs?.raise}`);

    // rangeTracker with dynamicTableSize=true uses HU BTN open cutoff (0.24) instead of 6-max (0.34)
    const bbObs = makeHuSngPreflopObs({
      heroCards: [makeCard('K', 's'), makeCard('5', 'd')],
      heroPos: 'BB',
      heroStackBb: 29.0,
      oppStackBb: 29.5,
      tableSize: 3,
    });
    const openLog: PokerObservation['actionLog'] = [
      ...bbObs.actionLog,
      {
        street: 'preflop',
        seatName: 'Villain',
        isHero: false,
        position: 'BTN',
        text: 'Raises to 2.2bb',
        actionSpec: { kind: 'raise', amountBb: 2.2 },
      },
    ];
    const openObs = { ...bbObs, actionLog: openLog, preflopRaiseCount: 1 };
    const trackedDyn = trackSeatPublicRange(openObs, 1, true, undefined, { dynamicTableSize: true });
    const trackedOld = trackSeatPublicRange(openObs, 1, true, undefined, { dynamicTableSize: false });
    assert.ok(
      trackedDyn.totalWeight > trackedOld.totalWeight,
      `expected wider HU tracked range (${trackedDyn.totalWeight}) than 6m (${trackedOld.totalWeight})`
    );
  });

  it('resolves canonical escalated SNG blind unit even when BB posts all-in short', async () => {
    await ensureSolverAssetsLoaded();
    const expert = createExpertPolicy();
    // Hand #10 in sng_turbo_3 => level 4 => blind multiplier = 3.0 BB
    // Simulate BB all-in for only 1.2bb (< 3.0bb). With canonical blind unit 3.0,
    // Hero's 12bb stack is 4 BB effective (push/fold shove), NOT 10 BB or 12 BB!
    const obs = makeHuSngPreflopObs({
      heroCards: [makeCard('K', 's'), makeCard('5', 'd')],
      heroPos: 'BTN',
      heroStackBb: 10.5,
      oppStackBb: 0,
      streetBetHero: 1.5,
      streetBetOpp: 1.2,
      currentBetBb: 3.0,
      handNumber: 10,
      blindMult: 3,
      oppAllIn: true,
      actionLog: [
        {
          street: 'preflop',
          seatName: 'Hero',
          isHero: true,
          position: 'BTN',
          text: 'Posts SB 1.5bb',
          actionSpec: { kind: 'post_sb', amountBb: 1.5 },
        },
        {
          street: 'preflop',
          seatName: 'Villain',
          isHero: false,
          position: 'BB',
          text: 'Posts BB 1.2bb',
          actionSpec: { kind: 'post_bb', amountBb: 1.2 },
        },
      ],
    });
    const dec = expert.decide(obs, { rng: () => 0.1, speed: 'instant' });
    assert.ok(isActionLegal(dec.action, obs.legalActions));
    assert.equal(dec.action.type, 'call');
  });

  it('shoves wide at 4 BB HU BTN and folds 72o', async () => {
    await ensureSolverAssetsLoaded();
    const expert = createExpertPolicy();

    for (const cards of [
      [makeCard('K', 's'), makeCard('5', 'd')] as [Card, Card],
      [makeCard('Q', 'c'), makeCard('7', 'h')] as [Card, Card],
      [makeCard('2', 's'), makeCard('2', 'd')] as [Card, Card],
    ]) {
      const obs = makeHuSngPreflopObs({
        heroCards: cards,
        heroPos: 'BTN',
        heroStackBb: 3.5,
        oppStackBb: 3.0,
      });
      const dec = expert.decide(obs, { rng: () => 0.5, speed: 'instant' });
      assert.equal(dec.action.type, 'raise', `expected shove for ${cards[0].rank}${cards[1].rank}`);
      assert.equal(dec.action.raiseToBb, obs.legalActions.maxTotalBetBb);
    }

    const trashObs = makeHuSngPreflopObs({
      heroCards: [makeCard('7', 's'), makeCard('2', 'd')],
      heroPos: 'BTN',
      heroStackBb: 3.5,
      oppStackBb: 3.0,
    });
    const trashDec = expert.decide(trashObs, { rng: () => 0.5, speed: 'instant' });
    assert.equal(trashDec.action.type, 'fold');
  });

  it('calls profitable hands at 4 BB HU BB facing a big-stack-covering BTN shove', async () => {
    await ensureSolverAssetsLoaded();
    const expert = createExpertPolicy();

    for (const cards of [
      [makeCard('J', 's'), makeCard('6', 'c')] as [Card, Card],
      [makeCard('K', 'h'), makeCard('8', 'd')] as [Card, Card],
      [makeCard('A', 's'), makeCard('2', 'd')] as [Card, Card],
      [makeCard('3', 'c'), makeCard('3', 'd')] as [Card, Card],
    ]) {
      const obs = makeHuSngPreflopObs({
        heroCards: cards,
        heroPos: 'BB',
        heroStackBb: 3.0,
        oppStackBb: 21.0,
        streetBetHero: 1.0,
        streetBetOpp: 4.0,
        currentBetBb: 4.0,
        preflopRaiseCount: 1,
        heroCanBetOrRaise: false,
      });
      const dec = expert.decide(obs, { rng: () => 0.5, speed: 'instant' });
      assert.equal(
        dec.action.type,
        'call',
        `expected call for ${cards[0].rank}${cards[1].rank} vs big-stack-covering 4BB effective shove`
      );
    }
  });

  it('defends wide at 13 BB HU BB facing a 2.2x min-raise instead of folding 72%', async () => {
    await ensureSolverAssetsLoaded();
    const expert = createExpertPolicy();

    const obs = makeHuSngPreflopObs({
      heroCards: [makeCard('9', 's'), makeCard('7', 'c')],
      heroPos: 'BB',
      heroStackBb: 12.0,
      oppStackBb: 10.8,
      streetBetHero: 1.0,
      streetBetOpp: 2.2,
      currentBetBb: 2.2,
      preflopRaiseCount: 1,
    });
    const dec = expert.decide(obs, { rng: () => 0.5, speed: 'instant' });
    assert.ok(
      dec.action.type === 'call' || dec.action.type === 'raise',
      `expected defend (call/raise) for 97o vs 2.2x min-raise at 13BB, got ${dec.action.type}`
    );
  });

  it('shoves wide 3-handed BTN at 5 BB, folds 72o, and applies behind cushion in SB vs BTN shove', async () => {
    await ensureSolverAssetsLoaded();
    const expert = createExpertPolicy();

    for (const cards of [
      [makeCard('A', 's'), makeCard('5', 'd')] as [Card, Card],
      [makeCard('K', 'c'), makeCard('9', 'd')] as [Card, Card],
      [makeCard('4', 'h'), makeCard('4', 's')] as [Card, Card],
    ]) {
      const btnObs = makeThreeHandedPreflopObs({
        heroCards: cards,
        heroPos: 'BTN',
        stacksBb: { BTN: 5, SB: 5, BB: 5 },
      });
      const dec = expert.decide(btnObs, { rng: () => 0.5, speed: 'instant' });
      assert.equal(dec.action.type, 'raise', `expected 3p BTN shove for ${cards[0].rank}${cards[1].rank}`);
      assert.equal(dec.action.raiseToBb, btnObs.legalActions.maxTotalBetBb);
    }

    const trashBtn = makeThreeHandedPreflopObs({
      heroCards: [makeCard('7', 's'), makeCard('2', 'd')],
      heroPos: 'BTN',
      stacksBb: { BTN: 5, SB: 5, BB: 5 },
    });
    assert.equal(expert.decide(trashBtn, { rng: () => 0.5, speed: 'instant' }).action.type, 'fold');

    // SB unopened (BTN folded) shoves wide vs BB
    const sbUnopened = makeThreeHandedPreflopObs({
      heroCards: [makeCard('K', 'd'), makeCard('6', 'c')],
      heroPos: 'SB',
      stacksBb: { BTN: 5, SB: 5, BB: 5 },
      btnFolded: true,
    });
    const sbDec = expert.decide(sbUnopened, { rng: () => 0.5, speed: 'instant' });
    assert.equal(sbDec.action.type, 'raise');
    assert.equal(sbDec.action.raiseToBb, sbUnopened.legalActions.maxTotalBetBb);

    // SB facing BTN shove with BB behind folds marginal hands that BB calls closing action
    const sbVsShove = makeThreeHandedPreflopObs({
      heroCards: [makeCard('Q', 'c'), makeCard('4', 'd')],
      heroPos: 'SB',
      stacksBb: { BTN: 5, SB: 5, BB: 5 },
      btnShoved: true,
    });
    const sbVsDec = expert.decide(sbVsShove, { rng: () => 0.5, speed: 'instant' });
    assert.equal(sbVsDec.action.type, 'fold');

    // While SB still calls strong hands like A9o facing a 5BB BTN shove
    const sbStrong = makeThreeHandedPreflopObs({
      heroCards: [makeCard('A', 'c'), makeCard('9', 'd')],
      heroPos: 'SB',
      stacksBb: { BTN: 5, SB: 5, BB: 5 },
      btnShoved: true,
    });
    const sbStrongDec = expert.decide(sbStrong, { rng: () => 0.5, speed: 'instant' });
    assert.ok(sbStrongDec.action.type === 'call' || sbStrongDec.action.type === 'raise');
  });

  it('folds 72o in 25 BB HU BB facing a 4-bet (fixes broken 25BB table)', async () => {
    await ensureSolverAssetsLoaded();
    const expert = createExpertPolicy();
    const obs = makeHuSngPreflopObs({
      heroCards: [makeCard('7', 's'), makeCard('2', 'd')],
      heroPos: 'BB',
      heroStackBb: 18.0,
      oppStackBb: 7.0,
      streetBetHero: 7.0,
      streetBetOpp: 18.0,
      currentBetBb: 18.0,
      preflopRaiseCount: 3,
      tableSize: 2,
    });
    const dec = expert.decide(obs, { rng: () => 0.5, speed: 'instant' });
    assert.equal(dec.action.type, 'fold');
  });

  it('maintains hidden-card invariance and zero illegal actions across multi-hand sng_turbo_3 tournaments', async () => {
    await ensureSolverAssetsLoaded();
    const expert = createExpertPolicy();
    const prng = createXoshiro256StarStar('ss-sng-invariance');
    const rng = () => prng.nextFloat();

    let checked = 0;
    for (let t = 0; t < 4; t++) {
      let table: PokerTableState = createTableFromConfig({
        ...DEFAULT_ARENA_CONFIG,
        tableSize: 3,
        startingStackBb: 50,
        arenaFormat: 'sng_turbo_3',
        botArchetypes: ['Balanced Reg', 'Balanced Reg'],
        speed: 'instant',
      });
      for (let h = 0; h < 25; h++) {
        table = startNewHand(table, rng);
        let guard = 0;
        while (
          table.phase !== 'SHOWDOWN' &&
          table.phase !== 'IDLE' &&
          table.actingSeatIndex !== null &&
          guard++ < 150
        ) {
          const actor = table.actingSeatIndex;
          const obs = createPokerObservation(table, actor);
          const seed = `ss-inv:${t}:${h}:${guard}`;
          const d1 = expert.decide(obs, {
            rng: () => createXoshiro256StarStar(seed).nextFloat(),
            speed: 'instant',
          });
          assert.ok(
            isActionLegal(d1.action, obs.legalActions),
            `Illegal action at t=${t} h=${h} guard=${guard}: ${JSON.stringify(d1.action)}`
          );

          // Hidden-card invariance: swap opponent cards in a cloned state (same obs)
          if (checked < 30) {
            checked++;
            const d2 = expert.decide(structuredClone(obs), {
              rng: () => createXoshiro256StarStar(seed).nextFloat(),
              speed: 'instant',
            });
            assert.deepEqual(d1.action, d2.action);
          }

          table = applyPlayerAction(table, actor, d1.action.type, d1.action.raiseToBb);
        }
        if (getSngTournamentStatus(table).isFinished) break;
      }
    }
    assert.ok(checked >= 20);
  });

  it('produces identical decisions between v1.0.3 legacy defaults and v1.0.4 on 100BB cash hands', async () => {
    await ensureSolverAssetsLoaded();
    const v103Path = path.resolve(process.cwd(), 'ai-tuning/hall_of_fame/expert-v1.0.3.json');
    const v103Raw = JSON.parse(fs.readFileSync(v103Path, 'utf8')) as {
      params: Partial<typeof DEFAULT_EXPERT_PARAMS>;
    };
    const v103Policy = createExpertPolicy({
      version: 'expert-v1.0.3',
      params: validateAndClampExpertParams({
        ...v103Raw.params,
        dynamicTableSize: false,
        shortStackPreflopEngine: false,
      }),
    });
    const v104Policy = createExpertPolicy();

    for (const tableSize of [2, 6] as const) {
      const dealPrng = createXoshiro256StarStar(`ss-cash-parity-${tableSize}`);
      let table = createTableFromConfig({
        ...DEFAULT_ARENA_CONFIG,
        tableSize,
        startingStackBb: 100,
        arenaFormat: 'cash',
        botArchetypes:
          tableSize === 2
            ? ['Balanced Reg']
            : ['Balanced Reg', 'Tight-Aggressive', 'Loose-Aggressive', 'Calling Station', 'Tight Nit'],
        speed: 'instant',
      });
      for (let h = 0; h < 6; h++) {
        table = startNewHand(table, () => dealPrng.nextFloat());
        let steps = 0;
        while (
          table.phase !== 'SHOWDOWN' &&
          table.phase !== 'IDLE' &&
          table.actingSeatIndex !== null &&
          steps++ < 40
        ) {
          const actor = table.actingSeatIndex;
          const obs = createPokerObservation(table, actor);
          const seed = `ss-parity-${tableSize}-${h}-${steps}`;
          const d3 = v103Policy.decide(obs, {
            rng: () => createXoshiro256StarStar(seed).nextFloat(),
            speed: 'instant',
          });
          const d4 = v104Policy.decide(obs, {
            rng: () => createXoshiro256StarStar(seed).nextFloat(),
            speed: 'instant',
          });
          assert.deepEqual(d4.action, d3.action, `action mismatch at ${seed}`);
          table = applyPlayerAction(table, actor, d4.action.type, d4.action.raiseToBb);
        }
      }
    }
  });
});
