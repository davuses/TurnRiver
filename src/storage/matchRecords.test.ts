import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  getActiveBlindUnitBb,
  getSngBlindLevel,
  getSngTournamentStatus,
  isFreezeoutFormat,
  isSngFormat,
  rebuyHeroTo100,
  startNewHand,
} from '../poker/tableEngine';
import {
  advanceActiveMatchAfterHand,
  computeMatchBbPer100,
  computeMatchLedgerSummary,
  createActiveMatchProgress,
  sanitizeActiveMatchProgress,
  sanitizeMatchHistory,
  type CompletedMatchRecord,
} from './matchRecords';
import {
  buildArchivedHandRecord,
  createMemoryHandArchiveStore,
  sanitizeArchivedHandRecord,
} from './handArchiveDb';
import { filterArchivedHands } from '../analytics/playerIntelligence';
import { sanitizeSavedActiveTable } from '../store/useClubStore';
import { exportFullBackupJson, restoreFullProgressBackup } from '../utils/progressBackup';

function createMockStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('Heads-Up Freezeout Duel Engine Rules', () => {
  it('enforces fixed 1x blinds, zero rebuys, and exact knockout completion', () => {
    assert.equal(isSngFormat('hu_freezeout'), true);
    assert.equal(isFreezeoutFormat('hu_freezeout'), true);
    assert.equal(isFreezeoutFormat('sng_turbo_3'), false);

    // Fixed blinds even at hand 50
    assert.equal(getSngBlindLevel(1, 'hu_freezeout').multiplier, 1);
    assert.equal(getSngBlindLevel(50, 'hu_freezeout').multiplier, 1);

    const base = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 2,
      startingStackBb: 100,
      arenaFormat: 'hu_freezeout',
      botDifficulty: 'expert',
    });
    const hand1 = startNewHand(base);
    assert.equal(getActiveBlindUnitBb({ config: hand1.config, handNumber: 42 }), 1);

    // Simulate hero short stack at showdown: rebuyHeroTo100 MUST be a no-op
    const shortShowdown = {
      ...hand1,
      phase: 'SHOWDOWN' as const,
      seats: hand1.seats.map((s, idx) => ({ ...s, stackBb: idx === 0 ? 12 : 188 })),
    };
    const afterRebuy = rebuyHeroTo100(shortShowdown);
    assert.equal(afterRebuy.seats[0].stackBb, 12);

    // Simulate opponent busted at showdown -> hero wins Freezeout, startNewHand refuses to deal again
    const wonShowdown = {
      ...hand1,
      phase: 'SHOWDOWN' as const,
      seats: hand1.seats.map((s, idx) => ({ ...s, stackBb: idx === 0 ? 200 : 0 })),
      winnerSeatIndices: [0],
    };
    const status = getSngTournamentStatus(wonShowdown);
    assert.equal(status.isSng, true);
    assert.equal(status.isFinished, true);
    assert.equal(status.heroWon, true);
    assert.equal(status.heroFinishPlace, 1);

    const blockedNext = startNewHand(wonShowdown);
    assert.equal(blockedNext.handNumber, wonShowdown.handNumber);
    assert.equal(blockedNext.phase, 'SHOWDOWN');
  });
});

describe('Match Lifecycle, BB/100 Scoring & Ledger', () => {
  it('completes a 50-Hand Rated Cash Challenge with exact BB/100 and bonus chips', () => {
    let match = createActiveMatchProgress({
      presetId: 'rated_cash_50',
      venueId: 'brooklyn',
      tableSize: 2,
      startingStackBb: 100,
      botDifficulty: 'expert',
      opponentBotIds: ['ace'],
      now: 1765000000000,
      matchId: 'm-rated-test-50',
    });
    assert.ok(match);
    assert.equal(match.targetHands, 50);

    let completed: CompletedMatchRecord | null = null;
    for (let i = 1; i <= 50; i++) {
      const res = advanceActiveMatchAfterHand(match!, {
        deltaBb: i % 2 === 0 ? 1.5 : -1.0, // +0.5 BB per 2 hands => +12.5 BB over 50 hands => +25 BB/100
        deltaChips: i % 2 === 0 ? 30 : -20,
        heroWon: i % 2 === 0,
        gradedCount: 1,
        accuracySum: 88,
        now: 1765000000000 + i * 1000,
      });
      match = res.next;
      if (i < 50) {
        assert.equal(res.completedRecord, null);
        assert.equal(match.finished, false);
      } else {
        completed = res.completedRecord;
      }
    }

    assert.ok(completed);
    assert.equal(match!.finished, true);
    assert.equal(completed.handsPlayed, 50);
    assert.equal(completed.handsWon, 25);
    assert.equal(completed.netBb, 12.5);
    assert.equal(completed.bbPer100, 25);
    assert.equal(completed.won, true);
    assert.equal(completed.ratingTier, 'master');
    assert.equal(completed.avgDecisionAccuracy, 88);
    assert.ok(completed.bonusChips > 0);

    // Further calls after completion are strict no-ops
    const extra = advanceActiveMatchAfterHand(match!, {
      deltaBb: 10,
      deltaChips: 200,
      heroWon: true,
      gradedCount: 0,
      accuracySum: 0,
    });
    assert.equal(extra.completedRecord, null);
    assert.equal(extra.next.handsPlayed, 50);
  });

  it('tracks Freezeout wins/losses, Expert wins, win streaks, and best Rated BB/100', () => {
    const history: CompletedMatchRecord[] = [
      {
        id: 'm1',
        schemaVersion: 1,
        kind: 'hu_freezeout',
        startedAt: 1000,
        finishedAt: 2000,
        dateKey: '2026-12-17',
        venueId: 'brooklyn',
        tableSize: 2,
        botDifficulty: 'expert',
        opponentBotIds: ['ace'],
        handsPlayed: 22,
        handsWon: 14,
        targetHands: null,
        netBb: 100,
        bbPer100: computeMatchBbPer100(100, 22),
        netChips: 2000,
        avgDecisionAccuracy: 90,
        won: true,
        bonusChips: 3000,
        ratingTier: 'master',
      },
      {
        id: 'm2',
        schemaVersion: 1,
        kind: 'hu_freezeout',
        startedAt: 3000,
        finishedAt: 4000,
        dateKey: '2026-12-17',
        venueId: 'tokyo',
        tableSize: 2,
        botDifficulty: 'expert',
        opponentBotIds: ['ace'],
        handsPlayed: 18,
        handsWon: 11,
        targetHands: null,
        netBb: 100,
        bbPer100: computeMatchBbPer100(100, 18),
        netChips: 5000,
        avgDecisionAccuracy: 86,
        won: true,
        bonusChips: 3000,
        ratingTier: 'master',
      },
      {
        id: 'm3',
        schemaVersion: 1,
        kind: 'hu_freezeout',
        startedAt: 5000,
        finishedAt: 6000,
        dateKey: '2026-12-17',
        venueId: 'brooklyn',
        tableSize: 2,
        botDifficulty: 'sharp',
        opponentBotIds: ['viktor'],
        handsPlayed: 15,
        handsWon: 5,
        targetHands: null,
        netBb: -100,
        bbPer100: computeMatchBbPer100(-100, 15),
        netChips: -2000,
        avgDecisionAccuracy: 74,
        won: false,
        bonusChips: 0,
        ratingTier: 'tough',
      },
      {
        id: 'm4',
        schemaVersion: 1,
        kind: 'rated_cash_50',
        startedAt: 7000,
        finishedAt: 8000,
        dateKey: '2026-12-17',
        venueId: 'brooklyn',
        tableSize: 2,
        botDifficulty: 'expert',
        opponentBotIds: ['ace'],
        handsPlayed: 50,
        handsWon: 28,
        targetHands: 50,
        netBb: 9.5,
        bbPer100: 19,
        netChips: 190,
        avgDecisionAccuracy: 84,
        won: true,
        bonusChips: 1256,
        ratingTier: 'master',
      },
      {
        id: 'm5',
        schemaVersion: 1,
        kind: 'rated_cash_100',
        startedAt: 9000,
        finishedAt: 10000,
        dateKey: '2026-12-17',
        venueId: 'brooklyn',
        tableSize: 2,
        botDifficulty: 'expert',
        opponentBotIds: ['ace'],
        handsPlayed: 100,
        handsWon: 49,
        targetHands: 100,
        netBb: -3.5,
        bbPer100: -3.5,
        netChips: -70,
        avgDecisionAccuracy: 81,
        won: false,
        bonusChips: 1800,
        ratingTier: 'even',
      },
    ];

    const sanitized = sanitizeMatchHistory([...history, history[0], { bad: true }]);
    assert.equal(sanitized.length, 5);
    assert.equal(sanitized[0].id, 'm5'); // newest first

    const summary = computeMatchLedgerSummary(sanitized);
    assert.equal(summary.totalMatches, 5);
    assert.equal(summary.freezeoutWins, 2);
    assert.equal(summary.freezeoutLosses, 1);
    assert.equal(summary.freezeoutExpertWins, 2);
    assert.equal(summary.freezeoutWinStreak, 2);
    assert.equal(summary.ratedCompleted, 2);
    assert.equal(summary.ratedHandsTotal, 150);
    assert.equal(summary.ratedNetBbTotal, 6);
    assert.equal(summary.ratedAvgBbPer100, 4);
    assert.equal(summary.bestRatedBbPer100, 19);
  });

  it('archives match hands with matchId/matchKind, filters by matches, and survives reload & v2 backup', async () => {
    const base = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 2,
      startingStackBb: 100,
      arenaFormat: 'hu_freezeout',
      botDifficulty: 'expert',
    });
    const dealt = startNewHand(base);
    const activeMatch = createActiveMatchProgress({
      presetId: 'hu_freezeout',
      venueId: 'brooklyn',
      tableSize: 2,
      startingStackBb: 100,
      botDifficulty: 'expert',
      opponentBotIds: ['ace'],
      matchId: 'm-fo-1',
    });
    assert.ok(activeMatch);

    // Reload snapshot sanitization preserves activeMatch
    const snap = sanitizeSavedActiveTable({
      version: 1,
      presetId: 'hu_freezeout',
      venueId: 'brooklyn',
      arenaSettings: {
        tableSize: 2,
        startingStackBb: 100,
        botDifficulty: 'expert',
        speed: 'fast',
        anteBb: 0,
        straddleEnabled: false,
        runItTwiceEnabled: false,
        fastFold: false,
        heroPositionLock: 'ROTATE',
        botIds: ['ace'],
      },
      botIds: ['ace'],
      table: dealt,
      handStartHeroBb: 100,
      settledHandNumber: 0,
      guidedMode: false,
      guidedHandIdx: 1,
      activeMatch,
      updatedAt: Date.now(),
    });
    assert.ok(snap?.activeMatch);
    assert.equal(snap.activeMatch.matchId, 'm-fo-1');
    assert.equal(sanitizeActiveMatchProgress({ kind: 'invalid' }), null);

    // Hand archiving preserves matchId, matchKind & hu_freezeout format
    const archived = buildArchivedHandRecord({
      table: { ...dealt, phase: 'SHOWDOWN', winnerSeatIndices: [0] },
      presetId: 'hu_freezeout',
      venueId: 'brooklyn',
      bigBlindChips: 20,
      handStartHeroBb: 100,
      matchId: 'm-fo-1',
      matchKind: 'hu_freezeout',
      playedAt: 1765000001000,
    });
    assert.ok(archived);
    assert.equal(archived.arenaFormat, 'hu_freezeout');
    assert.equal(archived.matchId, 'm-fo-1');
    assert.equal(archived.matchKind, 'hu_freezeout');

    const cleanHand = sanitizeArchivedHandRecord(archived);
    assert.ok(cleanHand);
    assert.equal(cleanHand.matchId, 'm-fo-1');
    assert.equal(cleanHand.matchKind, 'hu_freezeout');

    // Filter separates matches vs cups
    assert.equal(filterArchivedHands([cleanHand], { format: 'matches' }).length, 1);
    assert.equal(filterArchivedHands([cleanHand], { format: 'cups' }).length, 0);

    // Full v2 backup round-trips both hand archive match tags and club matchHistory
    const storeA = createMemoryHandArchiveStore();
    await storeA.saveHand(cleanHand);
    const storageA = createMockStorage();
    storageA.setItem(
      'turnriver_club_v1',
      JSON.stringify({
        nickname: 'You',
        bankrollChips: 13000,
        matchHistory: [
          {
            id: 'm-fo-1',
            schemaVersion: 1,
            kind: 'hu_freezeout',
            startedAt: 1765000000000,
            finishedAt: 1765000010000,
            dateKey: '2026-12-17',
            venueId: 'brooklyn',
            tableSize: 2,
            botDifficulty: 'expert',
            opponentBotIds: ['ace'],
            handsPlayed: 14,
            handsWon: 9,
            targetHands: null,
            netBb: 100,
            bbPer100: 714.29,
            netChips: 2000,
            avgDecisionAccuracy: 88,
            won: true,
            bonusChips: 3000,
            ratingTier: 'master',
          },
        ],
      })
    );

    const backupJson = await exportFullBackupJson(storageA, storeA);
    const storageB = createMockStorage();
    const storeB = createMemoryHandArchiveStore();
    const restored = await restoreFullProgressBackup(backupJson, storageB, storeB);
    assert.equal(restored.importedHands, 1);
    const handsB = await storeB.getAllHands();
    assert.equal(handsB[0].matchId, 'm-fo-1');
    assert.equal(handsB[0].matchKind, 'hu_freezeout');
    const clubB = JSON.parse(storageB.getItem('turnriver_club_v1') ?? '{}');
    assert.equal(clubB.matchHistory.length, 1);
    assert.equal(clubB.matchHistory[0].id, 'm-fo-1');
  });
});
