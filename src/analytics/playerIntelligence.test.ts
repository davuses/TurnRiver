import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePlayerIntelligence,
  computeRegularizedRate,
  PREFLOP_MIN_SAMPLE,
  STYLE_MIN_SAMPLE,
} from './playerIntelligence';
import {
  buildArchivedHandRecord,
  createMemoryHandArchiveStore,
  sanitizeArchivedHandRecord,
  type ArchivedHandRecord,
} from '../storage/handArchiveDb';
import {
  encodeFullBackupCode,
  encodeProgressBackupCode,
  exportFullBackupJson,
  parseProgressBackup,
  restoreFullProgressBackup,
} from '../utils/progressBackup';
import {
  applyPlayerAction,
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  startNewHand,
} from '../poker/tableEngine';
import { CLUB_PUZZLES } from '../data/puzzlesCatalog';

function createMockStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

function makeHand(overrides: Partial<ArchivedHandRecord> = {}, idx = 1): ArchivedHandRecord {
  const playedAt = 1765000000000 + idx * 60_000;
  return {
    id: `test-hand-${idx}`,
    schemaVersion: 1,
    playedAt,
    dateKey: '2026-12-17',
    source: 'solo',
    presetId: 'welcome_6max',
    venueId: 'brooklyn',
    arenaFormat: 'cash',
    tableSize: 6,
    botDifficulty: 'balanced',
    handNumber: idx,
    bigBlindChips: 20,
    opponentsCount: 5,
    heroPosition: idx % 2 === 0 ? 'BTN' : 'CO',
    heroCards: [
      { rank: 'A', suit: 's' },
      { rank: 'K', suit: 'h' },
    ],
    board: [
      { rank: 'A', suit: 'd' },
      { rank: '8', suit: 'c' },
      { rank: '3', suit: 's' },
    ],
    finalStreet: 'flop',
    potBb: 12,
    deltaBb: 4,
    deltaChips: 80,
    heroWon: true,
    uncontested: false,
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
    winnerSummary: 'You won 12 BB',
    audits: [],
    actionLog: [],
    ...overrides,
  };
}

describe('Local-First Hand Archive & Full Backup v2', () => {
  it('builds a clean ArchivedHandRecord from a finished tableEngine hand', () => {
    let table = startNewHand(
      createTableFromConfig({ ...DEFAULT_ARENA_CONFIG, tableSize: 2, botDifficulty: 'sharp' })
    );
    const startBb = table.seats[0].stackBb;

    // Advance until hero acts or hand finishes
    let safety = 0;
    while (table.phase !== 'SHOWDOWN' && safety < 20) {
      safety += 1;
      const actor = table.actingSeatIndex;
      if (actor === null) break;
      table = applyPlayerAction(table, actor, actor === 0 ? 'fold' : 'call');
    }

    const rec = buildArchivedHandRecord({
      table,
      presetId: 'heads_up',
      venueId: 'tokyo',
      bigBlindChips: 50,
      handStartHeroBb: startBb,
    });
    assert.ok(rec);
    assert.equal(rec.schemaVersion, 1);
    assert.equal(rec.tableSize, 2);
    assert.equal(rec.botDifficulty, 'sharp');
    assert.equal(rec.venueId, 'tokyo');
    assert.ok(rec.heroCards && rec.heroCards.length === 2);
  });

  it('prunes old hands beyond maxHands and rejects malformed records', async () => {
    const store = createMemoryHandArchiveStore(3);
    for (let i = 1; i <= 5; i++) {
      await store.saveHand(makeHand({}, i));
    }
    const all = await store.getAllHands();
    assert.equal(all.length, 3);
    assert.deepEqual(
      all.map((h) => h.id),
      ['test-hand-3', 'test-hand-4', 'test-hand-5']
    );

    assert.equal(sanitizeArchivedHandRecord(null), null);
    assert.equal(sanitizeArchivedHandRecord({ schemaVersion: 2, id: 'bad' }), null);
    assert.equal(
      sanitizeArchivedHandRecord({
        ...makeHand({}, 9),
        heroCards: [{ rank: 'Z', suit: 's' }, { rank: 'A', suit: 'h' }],
      }),
      null
    );
  });

  it('round-trips v2 backup (localStorage + IndexedDB hand archive) and keeps v1 compatibility', async () => {
    const srcStorage = createMockStorage();
    srcStorage.setItem(
      'turnriver_club_v1',
      JSON.stringify({ nickname: 'AcePlayer', bankrollChips: 12500, handsPlayed: 4 })
    );
    const srcStore = createMemoryHandArchiveStore();
    await srcStore.saveHand(makeHand({ deltaBb: 6.5, heroWon: true }, 1));
    await srcStore.saveHand(makeHand({ deltaBb: -2.0, heroWon: false }, 2));

    // Legacy TR1 code still parses cleanly
    const v1Code = encodeProgressBackupCode(srcStorage);
    const parsedV1 = parseProgressBackup(v1Code);
    assert.equal(parsedV1.version, 1);
    assert.ok(parsedV1.entries['turnriver_club_v1']);

    // New TR2 code & JSON file preserve both club profile and hand archive
    const v2Code = await encodeFullBackupCode(srcStorage, srcStore);
    const v2Json = await exportFullBackupJson(srcStorage, srcStore);
    assert.equal(parseProgressBackup(v2Code).version, 2);

    const dstStorage = createMockStorage();
    const dstStore = createMemoryHandArchiveStore();
    const restored = await restoreFullProgressBackup(v2Json, dstStorage, dstStore);

    assert.equal(restored.importedHands, 2);
    assert.equal(restored.totalHands, 2);
    assert.ok(restored.restoredKeys.includes('turnriver_club_v1'));
    const dstHands = await dstStore.getAllHands();
    assert.equal(dstHands.length, 2);
    assert.equal(dstHands[0].deltaBb, 6.5);
  });
});

describe('Regularized Player Intelligence & Leak Diagnostics', () => {
  it('shrinks tiny samples smoothly toward the prior and respects sample unlock thresholds', () => {
    const tiny = computeRegularizedRate(1, 1, 0.26, 14);
    assert.ok(tiny > 0.26 && tiny < 0.35, `Expected shrinkage near prior, got ${tiny}`);

    const sevenHands = Array.from({ length: 7 }, (_, i) =>
      makeHand({ didEnterPot: true, didRaisePreflop: false }, i + 1)
    );
    const sevenReport = analyzePlayerIntelligence(sevenHands);
    assert.equal(sevenReport.style, null);
    assert.equal(sevenReport.insights.length, 0);
    for (const metric of sevenReport.metrics) {
      assert.equal(metric.status, 'locked');
      assert.equal(metric.confidence, 'insufficient');
    }

    const nineHands = Array.from({ length: STYLE_MIN_SAMPLE - 1 }, (_, i) =>
      makeHand({ didEnterPot: true, didRaisePreflop: false }, i + 1)
    );
    const report = analyzePlayerIntelligence(nineHands);
    assert.equal(report.style, null);
    assert.equal(report.insights.length, 0);
    assert.equal(report.handsUntilStyleUnlock, 1);
    assert.equal(report.handsUntilCoachingUnlock, PREFLOP_MIN_SAMPLE - nineHands.length);
    assert.equal(report.metrics.find((m) => m.id === 'entry_rate')?.status, 'locked');
    assert.equal(report.metrics.find((m) => m.id === 'raise_rate')?.status, 'locked');
  });

  it('normalizes target zones by table size so 65% entry is balanced in Heads-Up but loose in 6-Max', () => {
    const huHands = Array.from({ length: 24 }, (_, i) =>
      makeHand(
        {
          presetId: 'heads_up',
          tableSize: 2,
          opponentsCount: 1,
          didEnterPot: i < 16, // 66.7%
          didRaisePreflop: i < 12, // 50%
          sawFlop: false,
          hadCbetOpp: false,
          didCbet: false,
        },
        i + 1
      )
    );
    const huReport = analyzePlayerIntelligence(huHands);
    const huEntry = huReport.metrics.find((m) => m.id === 'entry_rate')!;
    assert.equal(huEntry.status, 'balanced');
    assert.ok(!huReport.insights.some((ins) => ins.id === 'loose_preflop'));

    const ringHands = Array.from({ length: 24 }, (_, i) =>
      makeHand(
        {
          presetId: 'welcome_6max',
          tableSize: 6,
          opponentsCount: 5,
          didEnterPot: i < 18, // 75% in 6-Max -> clearly too loose
          didRaisePreflop: i < 4, // mostly calling -> passive preflop
          sawFlop: true,
          wentToShowdown: i < 14,
          wonAtShowdown: i < 4,
          hadCbetOpp: false,
          didCbet: false,
        },
        i + 1
      )
    );
    const ringReport = analyzePlayerIntelligence(ringHands);
    const ringEntry = ringReport.metrics.find((m) => m.id === 'entry_rate')!;
    assert.equal(ringEntry.status, 'high');
    assert.ok(ringReport.insights.some((ins) => ins.id === 'loose_preflop'));
    assert.ok(ringReport.insights.some((ins) => ins.id === 'passive_preflop_calling'));
    assert.ok(ringReport.insights.some((ins) => ins.id === 'over_calling_showdown'));

    // Every puzzle deep-link referenced by insights must exist in CLUB_PUZZLES
    const validPuzzleIds = new Set(CLUB_PUZZLES.map((p) => p.id));
    for (const ins of ringReport.insights) {
      if (ins.actionLink.type === 'puzzle') {
        assert.ok(
          validPuzzleIds.has(ins.actionLink.puzzleId),
          `Unknown puzzleId ${ins.actionLink.puzzleId} in insight ${ins.id}`
        );
      }
    }
  });

  it('computes cumulative trend, positional breakdown, difficulty breakdown, and filters accurately', () => {
    const hands: ArchivedHandRecord[] = [
      makeHand({ heroPosition: 'BTN', botDifficulty: 'relaxed', deltaBb: 10, heroWon: true, arenaFormat: 'cash' }, 1),
      makeHand({ heroPosition: 'BTN', botDifficulty: 'expert', deltaBb: -4, heroWon: false, arenaFormat: 'cash' }, 2),
      makeHand({ heroPosition: 'BB', botDifficulty: 'expert', deltaBb: 6, heroWon: true, arenaFormat: 'sng_turbo_3', presetId: 'cup_sprint_3', tableSize: 3 }, 3),
    ];

    const all = analyzePlayerIntelligence(hands);
    assert.equal(all.totalHands, 3);
    assert.equal(all.netBb, 12);
    assert.deepEqual(
      all.trendPoints.map((p) => p.cumNetBb),
      [10, 6, 12]
    );
    const btn = all.byPosition.find((p) => p.position === 'BTN')!;
    assert.equal(btn.hands, 2);
    assert.equal(btn.netBb, 6);

    const expertOnly = analyzePlayerIntelligence(hands, { difficulty: 'expert' });
    assert.equal(expertOnly.totalHands, 2);
    assert.equal(expertOnly.netBb, 2);

    const cupsOnly = analyzePlayerIntelligence(hands, { format: 'cups' });
    assert.equal(cupsOnly.totalHands, 1);
    assert.equal(cupsOnly.netBb, 6);

    const mixedWithFriends: ArchivedHandRecord[] = [
      ...hands,
      makeHand({ source: 'friends', heroPosition: 'CO', botDifficulty: 'sharp', deltaBb: 8.5, heroWon: true, arenaFormat: 'cash' }, 4),
    ];
    const friendsOnly = analyzePlayerIntelligence(mixedWithFriends, { format: 'friends' });
    assert.equal(friendsOnly.totalHands, 1);
    assert.equal(friendsOnly.netBb, 8.5);
  });
});
