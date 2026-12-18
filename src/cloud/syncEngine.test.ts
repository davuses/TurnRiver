import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createMemoryHandArchiveStore,
  type ArchivedHandRecord,
} from '../storage/handArchiveDb';
import {
  createDefaultClubProfile,
  sanitizeClubProfile,
  type ClubProfileState,
} from '../store/useClubStore';
import {
  formatAuthCallbackError,
  parseAuthCallbackError,
  stripAuthErrorParamsFromUrl,
} from './authCallback';
import {
  applyCashCarryoverToBaseTable,
  isCashCarryoverPreset,
  isUntouchedFreshTable,
  resolveCashCarryover,
  shouldPreferSyncedCarryoverOverSnapshot,
} from '../poker/cashCarryover';
import {
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  startNewHand,
} from '../poker/tableEngine';
import { createMockCloudProvider } from './mockAdapter';
import { createSupabaseCloudProvider } from './supabaseAdapter';
import {
  diffHandBatches,
  mergeArchivedHands,
  mergeClubProfiles,
  partitionHandsIntoBatches,
  runCloudSync,
} from './syncEngine';

function makeHand(overrides: Partial<ArchivedHandRecord> & { id: string }): ArchivedHandRecord {
  const playedAt = overrides.playedAt ?? 1765920000000; // 2025-12-17
  return {
    id: overrides.id,
    schemaVersion: 1,
    playedAt,
    dateKey: overrides.dateKey ?? new Date(playedAt).toISOString().slice(0, 10),
    source: overrides.source ?? 'solo',
    presetId: overrides.presetId ?? 'welcome_6max',
    venueId: overrides.venueId ?? 'brooklyn',
    arenaFormat: overrides.arenaFormat ?? 'cash',
    tableSize: overrides.tableSize ?? 6,
    botDifficulty: overrides.botDifficulty ?? 'balanced',
    handNumber: overrides.handNumber ?? 1,
    bigBlindChips: overrides.bigBlindChips ?? 20,
    opponentsCount: overrides.opponentsCount ?? 5,
    heroPosition: overrides.heroPosition ?? 'BTN',
    heroCards: overrides.heroCards ?? [
      { rank: 'A', suit: 's' },
      { rank: 'K', suit: 's' },
    ],
    board: overrides.board ?? [
      { rank: 'A', suit: 'h' },
      { rank: '7', suit: 'd' },
      { rank: '2', suit: 'c' },
    ],
    finalStreet: overrides.finalStreet ?? 'flop',
    potBb: overrides.potBb ?? 12.5,
    deltaBb: overrides.deltaBb ?? 6.5,
    deltaChips: overrides.deltaChips ?? 130,
    heroWon: overrides.heroWon ?? true,
    uncontested: overrides.uncontested ?? false,
    sawFlop: overrides.sawFlop ?? true,
    wentToShowdown: overrides.wentToShowdown ?? false,
    wonAtShowdown: overrides.wonAtShowdown ?? false,
    didEnterPot: overrides.didEnterPot ?? true,
    didRaisePreflop: overrides.didRaisePreflop ?? true,
    didThreeBet: overrides.didThreeBet ?? false,
    hadThreeBetOpp: overrides.hadThreeBetOpp ?? false,
    hadCbetOpp: overrides.hadCbetOpp ?? true,
    didCbet: overrides.didCbet ?? true,
    hadFoldToCbetOpp: overrides.hadFoldToCbetOpp ?? false,
    didFoldToCbet: overrides.didFoldToCbet ?? false,
    postflopAggressiveActions: overrides.postflopAggressiveActions ?? 1,
    postflopCalls: overrides.postflopCalls ?? 0,
    postflopChecks: overrides.postflopChecks ?? 0,
    winnerSummary: overrides.winnerSummary ?? 'You won',
    audits: overrides.audits ?? [],
    actionLog: overrides.actionLog ?? [],
  };
}

describe('Cloud Sync Engine: Profile Merge & Sanitization', () => {
  it('adopts established remote profile on a fresh untouched device', () => {
    const freshLocal = createDefaultClubProfile();
    const remoteProfile: ClubProfileState = {
      ...createDefaultClubProfile(),
      nickname: 'RiverShark',
      bankrollChips: 18450,
      activeVenueId: 'tokyo',
      tableViewMode: '3d',
      guidedHandsDone: 5,
      guidedCompleted: true,
      handsPlayed: 42,
      handsWon: 21,
      cupsWon: 2,
      xp: 980,
      solvedPuzzleIds: ['p-1', 'p-2'],
      updatedAt: 1766000000000,
    };

    const res = mergeClubProfiles(
      { schemaVersion: 1, updatedAt: 0, profile: freshLocal },
      { schemaVersion: 1, updatedAt: 1766000000000, profile: remoteProfile }
    );

    assert.equal(res.localChanged, true);
    assert.equal(res.merged.profile.nickname, 'RiverShark');
    assert.equal(res.merged.profile.bankrollChips, 18450);
    assert.equal(res.merged.profile.activeVenueId, 'tokyo');
    assert.equal(res.merged.profile.tableViewMode, '3d');
    assert.equal(res.merged.profile.guidedCompleted, true);
    assert.equal(res.merged.profile.handsPlayed, 42);
    assert.deepEqual(res.merged.profile.solvedPuzzleIds, ['p-1', 'p-2']);
  });

  it('merges concurrent two-device edits monotonically without losing puzzles, XP, or matches', () => {
    const today = createDefaultClubProfile().dailyDateKey;
    const localProfile: ClubProfileState = {
      ...createDefaultClubProfile(),
      nickname: 'Alice',
      bankrollChips: 14200,
      activeVenueId: 'montecarlo',
      guidedHandsDone: 3,
      handsPlayed: 20,
      handsWon: 9,
      cupsWon: 1,
      xp: 450,
      solvedPuzzleIds: ['p-a', 'p-b'],
      dailyDateKey: today,
      dailySolvedSlots: ['slot-1'],
      matchHistory: [
        {
          id: 'match-local',
          schemaVersion: 1,
          kind: 'hu_freezeout',
          venueId: 'brooklyn',
          tableSize: 2,
          botDifficulty: 'expert',
          opponentBotIds: ['viktor'],
          startedAt: 1765900000000,
          finishedAt: 1765901000000,
          dateKey: '2025-12-16',
          handsPlayed: 18,
          handsWon: 11,
          targetHands: null,
          netBb: 100,
          bbPer100: 555.6,
          netChips: 2000,
          avgDecisionAccuracy: 88,
          won: true,
          bonusChips: 500,
          ratingTier: 'master',
        },
      ],
      updatedAt: 1766000005000, // newer local
    };

    const remoteProfile: ClubProfileState = {
      ...createDefaultClubProfile(),
      nickname: 'You', // default nickname on other device
      bankrollChips: 11900,
      activeVenueId: 'tokyo',
      guidedHandsDone: 5,
      guidedCompleted: true,
      handsPlayed: 25,
      handsWon: 14,
      cupsWon: 3,
      xp: 720,
      solvedPuzzleIds: ['p-b', 'p-c'],
      dailyDateKey: today,
      dailySolvedSlots: ['slot-2'],
      matchHistory: [
        {
          id: 'match-remote',
          schemaVersion: 1,
          kind: 'rated_cash_50',
          venueId: 'tokyo',
          tableSize: 6,
          botDifficulty: 'sharp',
          opponentBotIds: ['sam', 'tex', 'mei', 'rico', 'nora'],
          startedAt: 1765910000000,
          finishedAt: 1765915000000,
          dateKey: '2025-12-17',
          handsPlayed: 50,
          handsWon: 28,
          targetHands: 50,
          netBb: 44.5,
          bbPer100: 89.0,
          netChips: 890,
          avgDecisionAccuracy: 82,
          won: true,
          bonusChips: 300,
          ratingTier: 'strong',
        },
      ],
      updatedAt: 1766000001000, // older remote
    };

    const res = mergeClubProfiles(
      { schemaVersion: 1, updatedAt: localProfile.updatedAt!, profile: localProfile },
      { schemaVersion: 1, updatedAt: remoteProfile.updatedAt!, profile: remoteProfile }
    );

    // Local was newer -> keeps local bankroll & venue & custom nickname
    assert.equal(res.merged.profile.nickname, 'Alice');
    assert.equal(res.merged.profile.bankrollChips, 14200);
    assert.equal(res.merged.profile.activeVenueId, 'montecarlo');
    // Monotonic maxima & set unions preserved
    assert.equal(res.merged.profile.guidedHandsDone, 5);
    assert.equal(res.merged.profile.guidedCompleted, true);
    assert.equal(res.merged.profile.handsPlayed, 25);
    assert.equal(res.merged.profile.handsWon, 14);
    assert.equal(res.merged.profile.cupsWon, 3);
    assert.equal(res.merged.profile.xp, 720);
    assert.deepEqual(res.merged.profile.solvedPuzzleIds.sort(), ['p-a', 'p-b', 'p-c']);
    assert.deepEqual(res.merged.profile.dailySolvedSlots.sort(), ['slot-1', 'slot-2']);
    assert.equal(res.merged.profile.matchHistory.length, 2);
    assert.equal(res.merged.profile.matchHistory[0].id, 'match-remote'); // newer finishedAt first
    assert.equal(res.localChanged, true);
    assert.equal(res.remoteChanged, true);
  });

  it('sanitizes malformed untrusted remote profiles safely', () => {
    const clean = sanitizeClubProfile({
      nickname: '   ',
      bankrollChips: Number.NaN,
      activeVenueId: 'mars_casino',
      tableViewMode: 'vr',
      guidedHandsDone: 99,
      handsPlayed: 10,
      handsWon: 500,
      xp: -100,
    });
    assert.equal(clean.nickname, 'You');
    assert.equal(clean.bankrollChips, 10000);
    assert.equal(clean.activeVenueId, 'brooklyn');
    assert.equal(clean.tableViewMode, '2d');
    assert.equal(clean.guidedHandsDone, 5);
    assert.equal(clean.guidedCompleted, true);
    assert.equal(clean.handsWon, 10);
    assert.equal(clean.xp, 0);
  });

  it('normalizes legacy role fallback nicknames back to default You', () => {
    for (const fallbackName of ['房主', 'Host', '牌友', 'Guest', 'You', '  房主  ']) {
      const clean = sanitizeClubProfile({ nickname: fallbackName });
      assert.equal(clean.nickname, 'You', `Expected "${fallbackName}" to reset to "You"`);
    }
    const custom = sanitizeClubProfile({ nickname: 'Alex' });
    assert.equal(custom.nickname, 'Alex');
  });
});

describe('Cloud Sync Engine: Hand Archive Partitioning, Diffing & End-to-End Sync', () => {
  it('partitions hands deterministically into month-scoped chunks and diffs only changed batches', () => {
    const hands: ArchivedHandRecord[] = [];
    // 12 hands in 2026-11 and 25 hands in 2026-12 with batchSize=10
    for (let i = 0; i < 12; i++) {
      hands.push(
        makeHand({
          id: `nov-${i}`,
          playedAt: Date.UTC(2026, 10, 10, 12, i),
          dateKey: '2026-11-10',
        })
      );
    }
    for (let i = 0; i < 25; i++) {
      hands.push(
        makeHand({
          id: `dec-${i}`,
          playedAt: Date.UTC(2026, 11, 15, 12, i),
          dateKey: '2026-12-15',
        })
      );
    }

    const batches = partitionHandsIntoBatches(hands, 10);
    assert.deepEqual(
      batches.map((b) => `${b.batchKey}:${b.handCount}`),
      ['2026-11#00:10', '2026-11#01:2', '2026-12#00:10', '2026-12#01:10', '2026-12#02:5']
    );

    // Adding 1 new hand in Dec only changes 2026-12#02
    const updatedBatches = partitionHandsIntoBatches(
      [
        ...hands,
        makeHand({
          id: 'dec-25',
          playedAt: Date.UTC(2026, 11, 15, 12, 25),
          dateKey: '2026-12-15',
        }),
      ],
      10
    );
    const diff = diffHandBatches(updatedBatches, batches);
    assert.deepEqual(
      diff.toUpsert.map((b) => b.batchKey),
      ['2026-12#02']
    );
    assert.deepEqual(diff.toDeleteKeys, []);
  });

  it('deduplicates and prunes merged hands deterministically', () => {
    const local = [
      makeHand({ id: 'h1', playedAt: 1000 }),
      makeHand({ id: 'h2', playedAt: 2000 }),
      makeHand({ id: 'h3', playedAt: 3000 }),
    ];
    const remote = [
      makeHand({ id: 'h2', playedAt: 2000 }), // duplicate
      makeHand({ id: 'h4', playedAt: 4000 }),
      makeHand({ id: 'h5', playedAt: 5000 }),
    ];

    const res = mergeArchivedHands(local, remote, 4);
    assert.equal(res.addedFromRemote, 2);
    assert.deepEqual(
      res.merged.map((h) => h.id),
      ['h2', 'h3', 'h4', 'h5']
    );
  });

  it('converges two independent devices via runCloudSync with zero duplicate hands and idempotent re-sync', async () => {
    const provider = createMockCloudProvider();
    const auth = await provider.signUpWithPassword('player@turnriver.app', 'secret123');
    assert.equal(auth.ok, true);
    const userId = auth.ok && auth.session ? auth.session.userId : '';
    assert.ok(userId);

    // Device A state
    let profileA: ClubProfileState = {
      ...createDefaultClubProfile(),
      nickname: 'AceDevA',
      bankrollChips: 13500,
      handsPlayed: 3,
      xp: 120,
      solvedPuzzleIds: ['p-1'],
      updatedAt: 1766000001000,
    };
    const storeA = createMemoryHandArchiveStore();
    await storeA.importHands([
      makeHand({ id: 'devA-1', playedAt: Date.UTC(2026, 11, 10, 10, 0), dateKey: '2026-12-10' }),
      makeHand({ id: 'devA-2', playedAt: Date.UTC(2026, 11, 10, 10, 5), dateKey: '2026-12-10' }),
      makeHand({ id: 'devA-3', playedAt: Date.UTC(2026, 11, 10, 10, 10), dateKey: '2026-12-10' }),
    ]);

    const syncA1 = await runCloudSync({
      provider,
      userId,
      localProfile: profileA,
      archiveStore: storeA,
      onApplyProfile: (next) => {
        profileA = next;
      },
    });
    assert.equal(syncA1.handsUploaded, 3);
    assert.equal(syncA1.totalHands, 3);
    assert.equal(syncA1.profilePushed, true);

    // Device B state (played offline on another device)
    let profileB: ClubProfileState = {
      ...createDefaultClubProfile(),
      bankrollChips: 15200,
      handsPlayed: 2,
      xp: 200,
      solvedPuzzleIds: ['p-2'],
      updatedAt: 1766000009000, // newer than A
    };
    const storeB = createMemoryHandArchiveStore();
    await storeB.importHands([
      makeHand({ id: 'devB-1', playedAt: Date.UTC(2026, 11, 11, 9, 0), dateKey: '2026-12-11', source: 'friends' }),
      makeHand({ id: 'devB-2', playedAt: Date.UTC(2026, 11, 11, 9, 5), dateKey: '2026-12-11' }),
    ]);

    const syncB1 = await runCloudSync({
      provider,
      userId,
      localProfile: profileB,
      archiveStore: storeB,
      onApplyProfile: (next) => {
        profileB = next;
      },
    });
    assert.equal(syncB1.handsMergedFromCloud, 3);
    assert.equal(syncB1.totalHands, 5);
    assert.equal(profileB.nickname, 'AceDevA'); // custom nickname preserved
    assert.equal(profileB.bankrollChips, 15200); // newer B bankroll kept
    assert.equal(profileB.xp, 200);
    assert.deepEqual(profileB.solvedPuzzleIds.sort(), ['p-1', 'p-2']);

    // Device A syncs again -> pulls B's 2 hands & merged profile
    const syncA2 = await runCloudSync({
      provider,
      userId,
      localProfile: profileA,
      archiveStore: storeA,
      onApplyProfile: (next) => {
        profileA = next;
      },
    });
    assert.equal(syncA2.handsMergedFromCloud, 2);
    assert.equal(syncA2.totalHands, 5);
    assert.equal(profileA.bankrollChips, 15200);
    assert.deepEqual(profileA.solvedPuzzleIds.sort(), ['p-1', 'p-2']);

    // Immediate idempotent re-sync on Device A uploads 0 batches & skips profile push
    const syncA3 = await runCloudSync({
      provider,
      userId,
      localProfile: profileA,
      archiveStore: storeA,
      onApplyProfile: (next) => {
        profileA = next;
      },
    });
    assert.equal(syncA3.handsMergedFromCloud, 0);
    assert.equal(syncA3.batchesUploaded, 0);
    assert.equal(syncA3.profilePushed, false);
    assert.equal(syncA3.profilePulled, false);
  });

  it('keeps unconfigured Supabase provider strictly local-first with zero network errors', async () => {
    const provider = createSupabaseCloudProvider(null);
    assert.equal(provider.isConfigured, false);
    assert.equal(provider.mode, 'unconfigured');
    assert.equal(await provider.getSession(), null);
    const res = await provider.signInWithPassword('a@b.com', '123456');
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.code, 'not_configured');
    const resetRes = await provider.requestPasswordReset('a@b.com');
    assert.equal(resetRes.ok, false);
    if (!resetRes.ok) assert.equal(resetRes.code, 'not_configured');
    const updateRes = await provider.updatePassword('newpass123');
    assert.equal(updateRes.ok, false);
    if (!updateRes.ok) assert.equal(updateRes.code, 'not_configured');
  });
});

describe('Cloud Auth Callback Error Parsing & Password Reset Flow', () => {
  it('parses Supabase query and hash auth callback errors and scrubs URL while preserving app params', () => {
    const search =
      '?cloudMock=1&lang=zh-CN&error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
    const hash =
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=';

    const parsed = parseAuthCallbackError(search, hash);
    assert.ok(parsed);
    assert.equal(parsed.error, 'access_denied');
    assert.equal(parsed.errorCode, 'otp_expired');
    assert.equal(parsed.description, 'Email link is invalid or has expired');

    const cleaned = stripAuthErrorParamsFromUrl(
      `https://davuses.github.io/TurnRiver/${search}${hash}`
    );
    assert.equal(cleaned, '/TurnRiver/?cloudMock=1&lang=zh-CN');
    assert.equal(stripAuthErrorParamsFromUrl('https://davuses.github.io/TurnRiver/?view=mygame'), null);

    const hashOnly = parseAuthCallbackError('', '#error=access_denied&error_code=otp_expired');
    assert.equal(hashOnly?.errorCode, 'otp_expired');
    assert.equal(parseAuthCallbackError('?view=mygame', ''), null);

    const formattedEn = formatAuthCallbackError(parsed, false);
    assert.equal(formattedEn.suggestRecovery, true);
    assert.match(formattedEn.title, /expired|already used/i);

    const formattedZh = formatAuthCallbackError(parsed, true);
    assert.equal(formattedZh.suggestRecovery, true);
    assert.match(formattedZh.title, /失效|已使用/);
  });

  it('supports password reset requests, same-password rejection, and updating password cleanly', async () => {
    const provider = createMockCloudProvider();
    const signup = await provider.signUpWithPassword('resetter@turnriver.app', 'oldpass123');
    assert.equal(signup.ok, true);

    const reset = await provider.requestPasswordReset('resetter@turnriver.app');
    assert.equal(reset.ok, true);
    if (reset.ok) assert.equal(reset.notice, 'reset_sent');

    const badReset = await provider.requestPasswordReset('not-an-email');
    assert.equal(badReset.ok, false);

    const weakUpdate = await provider.updatePassword('123');
    assert.equal(weakUpdate.ok, false);
    if (!weakUpdate.ok) assert.equal(weakUpdate.code, 'weak_password');

    const sameUpdate = await provider.updatePassword('oldpass123');
    assert.equal(sameUpdate.ok, false);
    if (!sameUpdate.ok) assert.equal(sameUpdate.code, 'same_password');

    const updated = await provider.updatePassword('freshpass999');
    assert.equal(updated.ok, true);
    if (updated.ok) assert.equal(updated.notice, 'password_updated');

    await provider.signOut();
    const oldLogin = await provider.signInWithPassword('resetter@turnriver.app', 'oldpass123');
    assert.equal(oldLogin.ok, false);

    const newLogin = await provider.signInWithPassword('resetter@turnriver.app', 'freshpass999');
    assert.equal(newLogin.ok, true);
  });
});

describe('Cross-Device Cash-Table Stack Carryover', () => {
  it('qualifies only free-play cash presets and excludes Cups, Freezeout, Rated Cash, and Guided mode', () => {
    assert.equal(isCashCarryoverPreset('welcome_6max'), true);
    assert.equal(isCashCarryoverPreset('heads_up'), true);
    assert.equal(isCashCarryoverPreset('allin_fold'), true);
    assert.equal(isCashCarryoverPreset('cup_sprint_3'), false);
    assert.equal(isCashCarryoverPreset('cup_champ_6'), false);
    assert.equal(isCashCarryoverPreset('hu_freezeout'), false);
    assert.equal(isCashCarryoverPreset('rated_cash_50'), false);
    assert.equal(isCashCarryoverPreset('rated_cash_100'), false);

    const saved = {
      presetId: 'welcome_6max' as const,
      venueId: 'tokyo' as const,
      handNumber: 15,
      stackChips: 9250, // 185 BB at Tokyo (50/BB)
      updatedAt: 2_000_000,
    };

    const resolved = resolveCashCarryover({
      savedTable: saved,
      presetId: 'welcome_6max',
      venueId: 'tokyo',
      guidedMode: false,
      startingStackBb: 100,
    });
    assert.deepEqual(resolved, { stackBb: 185, handNumber: 15, updatedAt: 2_000_000 });

    // Guided mode, mismatched venue, or mismatched preset do not carry over
    assert.equal(
      resolveCashCarryover({
        savedTable: saved,
        presetId: 'welcome_6max',
        venueId: 'tokyo',
        guidedMode: true,
        startingStackBb: 100,
      }),
      null
    );
    assert.equal(
      resolveCashCarryover({
        savedTable: saved,
        presetId: 'welcome_6max',
        venueId: 'brooklyn',
        guidedMode: false,
        startingStackBb: 100,
      }),
      null
    );

    // Sub-20% busted cash stack auto-tops back up to startingStackBb while preserving handNumber
    const busted = resolveCashCarryover({
      savedTable: { ...saved, stackChips: 200 }, // 4 BB < 20 BB threshold
      presetId: 'welcome_6max',
      venueId: 'tokyo',
      guidedMode: false,
      startingStackBb: 100,
    });
    assert.deepEqual(busted, { stackBb: 100, handNumber: 15, updatedAt: 2_000_000 });
  });

  it('applies carried stack and hand number cleanly onto base table before dealing and respects local freshness', () => {
    const base = createTableFromConfig({
      ...DEFAULT_ARENA_CONFIG,
      tableSize: 6,
      startingStackBb: 100,
      arenaFormat: 'cash',
    });
    const carriedBase = applyCashCarryoverToBaseTable(base, {
      stackBb: 185,
      handNumber: 15,
      updatedAt: 2_000_000,
    });
    const dealt = startNewHand(carriedBase);
    assert.equal(dealt.handNumber, 16);
    const heroTotalBb = Math.round((dealt.seats[0].stackBb + dealt.seats[0].totalInvestedBb) * 100) / 100;
    assert.equal(heroTotalBb, 185);

    // Untouched fresh Hand 1 yields to synced carryover; active same-device snapshot stays intact
    const freshHand1 = startNewHand(base);
    assert.equal(isUntouchedFreshTable(freshHand1, 0), true);

    const freshSnapshot = {
      version: 1 as const,
      presetId: 'welcome_6max' as const,
      venueId: 'tokyo' as const,
      arenaSettings: {
        tableSize: 6 as const,
        startingStackBb: 100 as const,
        botDifficulty: 'relaxed' as const,
        speed: 'fast' as const,
        anteBb: 0 as const,
        straddleEnabled: false,
        runItTwiceEnabled: false,
        fastFold: false,
        heroPositionLock: 'ROTATE' as const,
        botIds: ['sam', 'tex', 'mei', 'rico', 'nora'] as ('sam' | 'tex' | 'mei' | 'rico' | 'nora')[],
      },
      botIds: ['sam', 'tex', 'mei', 'rico', 'nora'] as ('sam' | 'tex' | 'mei' | 'rico' | 'nora')[],
      table: freshHand1,
      handStartHeroBb: 100,
      settledHandNumber: 0,
      guidedMode: false,
      guidedHandIdx: 1,
      activeMatch: null,
      updatedAt: 3_000_000,
    };

    const syncedTable = {
      presetId: 'welcome_6max' as const,
      venueId: 'tokyo' as const,
      handNumber: 15,
      stackChips: 9250,
      updatedAt: 2_500_000, // older wall-clock than fresh untouched boot, still preferred!
    };
    assert.equal(
      shouldPreferSyncedCarryoverOverSnapshot({
        localSnapshot: freshSnapshot,
        savedTable: syncedTable,
      }),
      true
    );

    // Same-device active Hand 2 within grace window is NOT clobbered
    const activeSnapshot = {
      ...freshSnapshot,
      table: { ...freshHand1, handNumber: 2 },
      settledHandNumber: 1,
      updatedAt: 2_500_000,
    };
    assert.equal(
      shouldPreferSyncedCarryoverOverSnapshot({
        localSnapshot: activeSnapshot,
        savedTable: { ...syncedTable, updatedAt: 2_500_200 },
      }),
      false
    );

    // Strictly newer remote session played on another device supersedes stale local snapshot
    assert.equal(
      shouldPreferSyncedCarryoverOverSnapshot({
        localSnapshot: activeSnapshot,
        savedTable: { ...syncedTable, updatedAt: 2_510_000 },
      }),
      true
    );
  });
});
