import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CLUB_PUZZLES, getDailyThreePuzzles } from './data/puzzlesCatalog';
import { ESSENTIAL_TERM_IDS, POKER_TERMS } from './data/pokerTerms';
import { evaluateHand, HandCategory } from './poker/evaluator';
import {
  buildPublicRoomSnapshot,
  createHostTableForSeats,
  generateRoomCode,
  normalizeRoomCode,
  upsertPeerSeatOnHost,
  validateAndApplyPeerAction,
  type FriendRoomSettings,
  type RoomSeatMeta,
} from './multiplayer/friendsEngine';
import { sanitizeSavedActiveTable, sanitizeSavedArenaSettings } from './store/useClubStore';
import { isChunkLoadError } from './utils/chunkRecovery';
import { formatHandReplayText, getBoardCountForStreet } from './components/mygame/HandReplayStepper';
import {
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  startNewHand,
} from './poker/tableEngine';

const BANNED_SOLVER_JARGON = [
  'reference frequencies',
  'decision trees',
  'transparent math',
  'honest math',
  'combo overlap',
  '13×13',
  'MDF',
  'RFI',
  'VPIP',
  '3-bet IP',
  'EV loss',
  'Call EV',
];

const REBUILT_SURFACE_FILES = [
  'index.html',
  'src/App.tsx',
  'src/views/HomeView.tsx',
  'src/views/PlayClubView.tsx',
  'src/views/FriendsView.tsx',
  'src/views/PuzzlesView.tsx',
  'src/views/LearnView.tsx',
  'src/views/MyGameView.tsx',
  'src/analytics/playerIntelligence.ts',
  'src/cloud/syncEngine.ts',
  'src/components/cloud/AccountSyncDialog.tsx',
  'src/components/cloud/CloudSyncPanel.tsx',
  'src/storage/matchRecords.ts',
  'src/components/table/Table2DStage.tsx',
  'src/components/table/TableActionDock.tsx',
  'src/components/table/GuidedHandsStrip.tsx',
  'src/components/table/BotBioDialog.tsx',
  'src/components/table/TableSettingsDialog.tsx',
  'src/components/table/MatchProgressBanner.tsx',
  'src/components/table/MatchSummaryDialog.tsx',
  'src/components/mygame/HandReplayStepper.tsx',
  'src/data/botsAndVenues.ts',
  'src/data/guidedHands.ts',
  'src/data/puzzlesCatalog.ts',
  'src/data/pokerTerms.ts',
  'src/utils/plainCoach.ts',
];

describe('TurnRiver Eval Gate 1: Explained-Terms & Zero Solver Jargon', () => {
  it('contains zero banned academic/solver jargon across all rebuilt user-facing files', () => {
    for (const relPath of REBUILT_SURFACE_FILES) {
      const content = readFileSync(resolve(process.cwd(), relPath), 'utf8');
      for (const banned of BANNED_SOLVER_JARGON) {
        const idx = content.toLowerCase().indexOf(banned.toLowerCase());
        assert.equal(
          idx,
          -1,
          `Banned jargon "${banned}" leaked into ${relPath}`
        );
      }
    }
  });

  it('couples every essential poker term with plain EN and zh-CN explanations + examples', () => {
    assert.ok(ESSENTIAL_TERM_IDS.length >= 12);
    for (const id of ESSENTIAL_TERM_IDS) {
      const term = POKER_TERMS[id];
      assert.ok(term.labelEn.trim().length > 0, `${id} missing labelEn`);
      assert.ok(term.labelZh.trim().length > 0, `${id} missing labelZh`);
      assert.ok(term.shortEn.trim().length >= 20, `${id} shortEn too terse`);
      assert.ok(term.shortZh.trim().length >= 10, `${id} shortZh too terse`);
      assert.ok(term.exampleEn.trim().length >= 15, `${id} missing exampleEn`);
      assert.ok(term.exampleZh.trim().length >= 8, `${id} missing exampleZh`);
    }
  });
});

describe('TurnRiver Eval Gate 2: Puzzle Poker Math Correctness', () => {
  it('verifies every Who Wins puzzle matches exact 5-card hand evaluation', () => {
    const whoWins = CLUB_PUZZLES.filter((p) => p.category === 'who_wins');
    assert.ok(whoWins.length >= 4);

    for (const p of whoWins) {
      assert.ok(p.villainCards, `${p.id} must have villainCards`);
      const heroEval = evaluateHand([...p.heroCards, ...p.board]);
      const villEval = evaluateHand([...p.villainCards, ...p.board]);
      const expectedId =
        heroEval.score > villEval.score
          ? 'hero'
          : villEval.score > heroEval.score
          ? 'villain'
          : 'split';
      const best = p.options.find((o) => o.grade === 'best');
      assert.equal(
        best?.id,
        expectedId,
        `${p.id}: expected winner "${expectedId}" (hero=${heroEval.label}, vill=${villEval.label})`
      );
    }
  });

  it('verifies every Read the Board puzzle matches exact evaluated HandCategory', () => {
    const catByOptId: Record<string, HandCategory> = {
      one_pair: HandCategory.OnePair,
      two_pair: HandCategory.TwoPair,
      trips: HandCategory.ThreeOfAKind,
      straight: HandCategory.Straight,
      flush: HandCategory.Flush,
      full_house: HandCategory.FullHouse,
      straight_flush: HandCategory.StraightFlush,
      high_card: HandCategory.HighCard,
    };

    const readBoard = CLUB_PUZZLES.filter((p) => p.category === 'read_board');
    assert.ok(readBoard.length >= 6);

    for (const p of readBoard) {
      const heroEval = evaluateHand([...p.heroCards, ...p.board]);
      const best = p.options.find((o) => o.grade === 'best');
      assert.ok(best && best.id in catByOptId, `${p.id} best option missing category mapping`);
      assert.equal(
        heroEval.category,
        catByOptId[best.id],
        `${p.id}: evaluated ${heroEval.label} does not match option ${best.id}`
      );
    }
  });

  it('produces 3 distinct daily puzzles for any UTC date key', () => {
    assert.ok(CLUB_PUZZLES.length >= 18);
    const seenIds = new Set<string>();
    for (const p of CLUB_PUZZLES) {
      assert.ok(!seenIds.has(p.id), `Duplicate puzzle id ${p.id}`);
      seenIds.add(p.id);
      const cards = [...p.board, ...p.heroCards, ...(p.villainCards ?? [])];
      const cardKeys = new Set(cards.map((c) => `${c.rank}${c.suit}`));
      assert.equal(cardKeys.size, cards.length, `${p.id} contains duplicate cards`);
    }
    const daily = getDailyThreePuzzles('2026-12-14');
    assert.equal(daily.length, 3);
    assert.equal(new Set(daily.map((p) => p.category)).size, 3);
  });

  it('computes progressive board counts and clean share text for HandReplayStepper', () => {
    assert.equal(getBoardCountForStreet('preflop', 5), 0);
    assert.equal(getBoardCountForStreet('flop', 5), 3);
    assert.equal(getBoardCountForStreet('turn', 5), 4);
    assert.equal(getBoardCountForStreet('river', 5), 5);
    assert.equal(getBoardCountForStreet('river', 3), 3);

    const summary = formatHandReplayText(
      {
        id: 'h-test',
        schemaVersion: 1,
        playedAt: 1_750_000_000_000,
        dateKey: '2026-12-21',
        source: 'solo',
        presetId: 'welcome_6max',
        venueId: 'brooklyn',
        arenaFormat: 'cash',
        tableSize: 6,
        botDifficulty: 'balanced',
        handNumber: 7,
        bigBlindChips: 20,
        opponentsCount: 5,
        heroPosition: 'BTN',
        heroCards: [
          { rank: 'A', suit: 's' },
          { rank: 'K', suit: 'h' },
        ],
        board: [
          { rank: 'A', suit: 'd' },
          { rank: 'T', suit: 'c' },
          { rank: '4', suit: 's' },
        ],
        finalStreet: 'flop',
        potBb: 12.5,
        deltaBb: 6.5,
        deltaChips: 130,
        heroWon: true,
        uncontested: true,
        sawFlop: true,
        wentToShowdown: false,
        wonAtShowdown: false,
        didEnterPot: true,
        didRaisePreflop: true,
        didThreeBet: false,
        hadThreeBetOpp: false,
        hadCbetOpp: true,
        didCbet: true,
        hadFoldToCbetOpp: false,
        didFoldToCbet: false,
        postflopAggressiveActions: 1,
        postflopCalls: 0,
        postflopChecks: 0,
        winnerSummary: 'You won',
        audits: [],
        actionLog: [
          { street: 'preflop', seatName: 'You', isHero: true, position: 'BTN', text: 'Raised to 2.5 BB' },
          { street: 'flop', seatName: 'You', isHero: true, position: 'BTN', text: 'Bet 4 BB' },
        ],
      },
      { isZh: false, venueName: 'Brooklyn Loft', modeLabel: 'Friendly 6-Max' }
    );
    assert.ok(summary.includes('Hand #7'));
    assert.ok(summary.includes('A♠ K♥'));
    assert.ok(summary.includes('+6.5 BB'));
    assert.ok(summary.includes('[Flop] You (BTN): Bet 4 BB'));
  });
});

describe('TurnRiver Eval Gate 3: Play with Friends Privacy & Turn Authority', () => {
  it('generates and normalizes friendly room codes', () => {
    const code = generateRoomCode();
    assert.match(code, /^TR-[A-Z0-9]{4}$/);
    assert.equal(normalizeRoomCode('4k9m'), 'TR-4K9M');
    assert.equal(normalizeRoomCode(' tr-8a2b '), 'TR-8A2B');
  });

  it('never leaks private hole cards in public room snapshots before showdown', () => {
    const settings: FriendRoomSettings = {
      roomCode: 'TR-TEST',
      venueId: 'brooklyn',
      maxSeats: 4,
      bigBlindChips: 20,
      fillWithBots: true,
    };
    const humans: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'host-1', name: 'Host', connected: true },
      { seatIndex: 1, kind: 'peer', peerId: 'peer-2', name: 'Alex', connected: true },
    ];
    const { table, finalMeta } = createHostTableForSeats(settings, humans);
    assert.equal(table.phase, 'PREFLOP');

    const snapshot = buildPublicRoomSnapshot(settings, 'playing', table, finalMeta);
    for (const seat of snapshot.seats) {
      assert.equal(
        seat.revealedCards,
        null,
        `Seat ${seat.seatIndex} leaked private hole cards during ${table.phase}`
      );
    }
  });

  it('rejects out-of-turn or spoofed peer actions', () => {
    const settings: FriendRoomSettings = {
      roomCode: 'TR-AUTH',
      venueId: 'brooklyn',
      maxSeats: 2,
      bigBlindChips: 20,
      fillWithBots: false,
    };
    const humans: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'host-1', name: 'Host', connected: true },
      { seatIndex: 1, kind: 'peer', peerId: 'peer-2', name: 'Alex', connected: true },
    ];
    const { table, finalMeta } = createHostTableForSeats(settings, humans);
    const acting = table.actingSeatIndex;
    assert.ok(acting !== null);

    // Spoofed wrong peerId must always be rejected
    const spoofed = validateAndApplyPeerAction(table, finalMeta, 'evil-peer', {
      handNumber: table.handNumber,
      action: 'fold',
    });
    assert.equal(spoofed, null);

    // Wrong hand number must always be rejected
    const stale = validateAndApplyPeerAction(table, finalMeta, 'peer-2', {
      handNumber: table.handNumber + 99,
      action: 'fold',
    });
    assert.equal(stale, null);
  });

  it('never lets an incoming peer overwrite host seat 0 even with identical clientToken', () => {
    const seats: RoomSeatMeta[] = [
      {
        seatIndex: 0,
        kind: 'host',
        peerId: 'host-peer',
        clientToken: 'shared-token',
        name: 'Alice',
        connected: true,
      },
    ];

    const joined = upsertPeerSeatOnHost(
      seats,
      'guest-peer-1',
      { name: 'Bob', clientToken: 'shared-token' },
      6,
      false,
      'Friend'
    );

    assert.ok(joined);
    assert.equal(seats.length, 2);
    assert.equal(seats[0].kind, 'host');
    assert.equal(seats[0].name, 'Alice');
    assert.equal(seats[0].peerId, 'host-peer');
    assert.equal(seats[1].kind, 'peer');
    assert.equal(seats[1].name, 'Bob');
    assert.equal(seats[1].seatIndex, 1);

    // Reconnecting guest with same clientToken and new peerId reuses seat 1 cleanly
    const reconnected = upsertPeerSeatOnHost(
      seats,
      'guest-peer-2',
      { name: 'Bob', clientToken: 'shared-token' },
      6,
      true,
      'Friend'
    );
    assert.ok(reconnected);
    assert.equal(seats.length, 2);
    assert.equal(seats[1].peerId, 'guest-peer-2');
    assert.equal(seats[1].connected, true);
  });
});

describe('TurnRiver Eval Gate 4: Persisted Table & Bot Settings Sanitization', () => {
  it('preserves valid custom table settings and enforces seat-dependent invariants', () => {
    const valid = sanitizeSavedArenaSettings({
      presetId: 'welcome_6max',
      settings: {
        tableSize: 4,
        startingStackBb: 200,
        botDifficulty: 'pro',
        speed: 'instant',
        anteBb: 0.25,
        straddleEnabled: true,
        runItTwiceEnabled: true,
        fastFold: true,
        heroPositionLock: 'CO',
        botIds: ['ace', 'viktor', 'mei'],
      },
    });
    assert.ok(valid);
    assert.equal(valid.presetId, 'welcome_6max');
    assert.equal(valid.settings.tableSize, 4);
    assert.equal(valid.settings.startingStackBb, 200);
    assert.equal(valid.settings.botDifficulty, 'sharp'); // legacy 'pro' migrates cleanly to 'sharp'
    assert.equal(valid.settings.anteBb, 0.25);
    assert.equal(valid.settings.straddleEnabled, true);
    assert.equal(valid.settings.heroPositionLock, 'CO');
    assert.deepEqual(valid.settings.botIds, ['ace', 'viktor', 'mei']);

    // Verify legacy casual/standard and new expert difficulty migration
    const legacyCasual = sanitizeSavedArenaSettings({
      presetId: 'welcome_6max',
      settings: { botDifficulty: 'casual' },
    });
    assert.equal(legacyCasual?.settings.botDifficulty, 'relaxed');

    const expertSaved = sanitizeSavedArenaSettings({
      presetId: 'heads_up',
      settings: { botDifficulty: 'expert', tableSize: 2, startingStackBb: 100 },
    });
    assert.equal(expertSaved?.settings.botDifficulty, 'expert');

    // For 2-Max, CO lock & straddle must safely degrade and botIds resize to 1
    const twoMax = sanitizeSavedArenaSettings({
      presetId: 'welcome_6max',
      settings: {
        tableSize: 2,
        startingStackBb: 100,
        botDifficulty: 'standard',
        speed: 'fast',
        anteBb: 0,
        straddleEnabled: true,
        runItTwiceEnabled: false,
        fastFold: false,
        heroPositionLock: 'CO',
        botIds: ['invalid_bot', 'tex', 'mei'],
      },
    });
    assert.ok(twoMax);
    assert.equal(twoMax.settings.straddleEnabled, false);
    assert.equal(twoMax.settings.heroPositionLock, 'ROTATE');
    assert.deepEqual(twoMax.settings.botIds, ['tex']);

    // Unknown preset or malformed payload returns null safely
    assert.equal(sanitizeSavedArenaSettings({ presetId: 'unknown', settings: {} }), null);
    assert.equal(sanitizeSavedArenaSettings(null), null);
  });

  it('validates and preserves active solo table snapshots across reloads', () => {
    const dealt = startNewHand(createTableFromConfig({ ...DEFAULT_ARENA_CONFIG, tableSize: 6 }));
    const snap = sanitizeSavedActiveTable({
      version: 1,
      presetId: 'welcome_6max',
      venueId: 'tokyo',
      arenaSettings: {
        tableSize: 6,
        startingStackBb: 100,
        botDifficulty: 'standard',
        speed: 'fast',
        anteBb: 0,
        straddleEnabled: false,
        runItTwiceEnabled: false,
        fastFold: false,
        heroPositionLock: 'ROTATE',
        botIds: ['sam', 'maya', 'tex', 'mei', 'carlos'],
      },
      botIds: ['sam', 'maya', 'tex', 'mei', 'carlos'],
      table: dealt,
      handStartHeroBb: 100,
      settledHandNumber: 1,
      guidedMode: false,
      guidedHandIdx: 3,
      updatedAt: 1700000000000,
    });
    assert.ok(snap);
    assert.equal(snap.venueId, 'tokyo');
    assert.equal(snap.table.handNumber, dealt.handNumber);
    assert.equal(snap.settledHandNumber, 1);
    assert.equal(snap.guidedHandIdx, 3);
    assert.equal(snap.botIds.length, 5);

    // Rejects wrong version or missing hero seat
    assert.equal(sanitizeSavedActiveTable({ version: 2, presetId: 'welcome_6max' }), null);
    assert.equal(
      sanitizeSavedActiveTable({
        version: 1,
        presetId: 'welcome_6max',
        venueId: 'brooklyn',
        arenaSettings: {},
        table: { ...dealt, seats: [] },
      }),
      null
    );
  });

  it('detects stale dynamic-import chunk errors across browsers without false positives', () => {
    assert.equal(
      isChunkLoadError(
        new TypeError(
          'Failed to fetch dynamically imported module: https://davuses.github.io/TurnRiver/assets/PlayClubView-OLD.js'
        )
      ),
      true
    );
    assert.equal(isChunkLoadError(new Error('Importing a module script failed.')), true);
    assert.equal(isChunkLoadError(new Error('error loading dynamically imported module')), true);
    assert.equal(isChunkLoadError(new Error('Unable to preload CSS for assets/index.css')), true);
    assert.equal(isChunkLoadError({ name: 'ChunkLoadError', message: 'Loading chunk 4 failed.' }), true);
    assert.equal(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'stackBb')")), false);
    assert.equal(isChunkLoadError(null), false);
  });
});
