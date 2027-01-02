import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyPlayerAction } from '../poker/tableEngine';
import { sanitizeArchivedHandRecord } from '../storage/handArchiveDb';
import {
  addLobbyBotSeatOnHost,
  allowKickedPeerRejoin,
  applyHostSettingsUpdate,
  applySeatRebuyOnHost,
  applyTimeoutOrHostRecoveryAction,
  buildFriendsGuestArchivedHandRecord,
  buildFriendsHostArchivedHandRecord,
  buildPublicRoomSnapshot,
  countNextHandEligibleSeats,
  computeSessionLedger,
  computeSettlementTransfers,
  computeTournamentStandings,
  createHostTableForSeats,
  dealNextHostHand,
  formatSessionLedgerText,
  formatTournamentStandingsText,
  FRIENDS_ARCHIVE_PREF_KEY,
  FRIENDS_SESSION_MAX_AGE_MS,
  kickOrReplaceSeatOnHost,
  loadFriendsArchivePreference,
  MAX_FRIEND_STACK_BB,
  moveLobbySeatOnHost,
  normalizeFriendRoomSettings,
  removeLobbyBotSeatOnHost,
  resetTableStacksOnHost,
  resolvePayoutPercentages,
  resolveTimeoutAction,
  sanitizeFriendsSession,
  saveFriendsArchivePreference,
  setSeatSitOutOnHost,
  swapBotPersonaOnHost,
  syncEliminationRecordsAfterHand,
  upsertPeerSeatOnHost,
  validateAndApplyPeerAction,
  type FriendRoomSettings,
  type KickedPeerRecord,
  type RoomSeatMeta,
} from './friendsEngine';

describe('Expanded Play with Friends Engine', () => {
  it('normalizes room settings, 4-tier bot difficulty, and enforces 4-max+ straddle invariant', () => {
    const defaults = normalizeFriendRoomSettings({ roomCode: '4k9m' });
    assert.equal(defaults.roomCode, 'TR-4K9M');
    assert.equal(defaults.venueId, 'brooklyn');
    assert.equal(defaults.maxSeats, 6);
    assert.equal(defaults.bigBlindChips, 20);
    assert.equal(defaults.startingStackBb, 100);
    assert.equal(defaults.anteBb, 0);
    assert.equal(defaults.straddleEnabled, false);
    assert.equal(defaults.turnTimerSec, 0);
    assert.equal(defaults.botDifficulty, 'balanced');

    const twoMaxWithStraddle = normalizeFriendRoomSettings({
      roomCode: 'TR-DUEL',
      maxSeats: 2,
      startingStackBb: 200,
      anteBb: 0.25,
      straddleEnabled: true,
      turnTimerSec: 15,
      botDifficulty: 'expert',
    });
    assert.equal(twoMaxWithStraddle.maxSeats, 2);
    assert.equal(twoMaxWithStraddle.startingStackBb, 200);
    assert.equal(twoMaxWithStraddle.anteBb, 0.25);
    assert.equal(twoMaxWithStraddle.straddleEnabled, false); // disabled on 2-Max
    assert.equal(twoMaxWithStraddle.turnTimerSec, 15);
    assert.equal(twoMaxWithStraddle.botDifficulty, 'expert');

    const fourMaxWithStraddle = normalizeFriendRoomSettings({
      roomCode: 'TR-RING',
      maxSeats: 4,
      straddleEnabled: true,
      botDifficulty: 'sharp',
    });
    assert.equal(fourMaxWithStraddle.straddleEnabled, true);
    assert.equal(fourMaxWithStraddle.botDifficulty, 'sharp');
  });

  it('applies custom stack, ante, straddle, and 4-tier bot difficulty to the dealt host table', () => {
    const settings: FriendRoomSettings = {
      roomCode: 'TR-RULE',
      venueId: 'tokyo',
      maxSeats: 4,
      bigBlindChips: 50,
      fillWithBots: true,
      botDifficulty: 'expert',
      startingStackBb: 200,
      anteBb: 0.25,
      straddleEnabled: true,
      turnTimerSec: 30,
    };
    const humans: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'host-1', name: 'Alice', connected: true },
    ];
    const { table, finalMeta, handStartStacksBb } = createHostTableForSeats(settings, humans);

    assert.equal(table.seats.length, 4);
    assert.equal(finalMeta.length, 4);
    assert.equal(table.config.startingStackBb, 200);
    assert.equal(table.config.anteBb, 0.25);
    assert.equal(table.config.straddleEnabled, true);
    assert.equal(table.config.botDifficulty, 'expert');
    assert.deepEqual(handStartStacksBb, [200, 200, 200, 200]);

    // 4 seats × 0.25 ante (1.0) + SB (0.5) + BB (1.0) + UTG Straddle (2.0) = 4.5 BB starting pot
    assert.equal(table.potBb, 4.5);
    assert.equal(table.currentBetBb, 2);
    assert.ok(table.seats.some((s) => s.lastActionSpec?.kind === 'post_straddle'));

    // Public snapshot never leaks hole cards and exposes turnTimerSec + handStartStackBb
    const snap = buildPublicRoomSnapshot(settings, 'playing', table, finalMeta, {
      turnRemainingMs: 28_500,
      handStartStacksBb,
    });
    assert.equal(snap.turnTimerSec, 30);
    assert.equal(snap.turnRemainingMs, 28_500);
    assert.equal(snap.seats[0].handStartStackBb, 200);
    for (const s of snap.seats) {
      assert.equal(s.revealedCards, null);
    }
  });

  it('resolves turn timer and offline-peer recovery safely (check if free, fold if facing bet)', () => {
    const settings: FriendRoomSettings = {
      roomCode: 'TR-TIME',
      venueId: 'brooklyn',
      maxSeats: 2,
      bigBlindChips: 20,
      fillWithBots: false,
      startingStackBb: 100,
      turnTimerSec: 15,
    };
    const humans: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'host-1', name: 'Host', connected: true },
      { seatIndex: 1, kind: 'peer', peerId: 'peer-2', clientToken: 'tok-2', name: 'Bob', connected: true },
    ];
    const { table, finalMeta } = createHostTableForSeats(settings, humans);
    const firstActor = table.actingSeatIndex!;

    // Preflop first actor (BTN/SB in HU) faces 0.5bb to call -> must auto-fold on timeout
    assert.equal(resolveTimeoutAction(table, firstActor), 'fold');

    // If first actor calls (limps), BB has option with 0 to call -> must auto-check on timeout
    const afterLimp = applyPlayerAction(table, firstActor, 'call');
    const bbActor = afterLimp.actingSeatIndex!;
    assert.notEqual(bbActor, firstActor);
    assert.equal(resolveTimeoutAction(afterLimp, bbActor), 'check');

    const recovered = applyTimeoutOrHostRecoveryAction(afterLimp, finalMeta, bbActor);
    assert.ok(recovered);
    assert.equal(recovered.action, 'check');
    assert.equal(recovered.nextTable.phase, 'FLOP');

    // Out-of-turn recovery is rejected cleanly
    assert.equal(applyTimeoutOrHostRecoveryAction(afterLimp, finalMeta, firstActor), null);
  });

  it('sanitizes Host and Guest mid-hand session snapshots and rejects stale/corrupt payloads', () => {
    const now = 1_750_000_000_000;
    const settings = normalizeFriendRoomSettings({
      roomCode: 'TR-REC1',
      venueId: 'montecarlo',
      maxSeats: 4,
      bigBlindChips: 100,
      startingStackBb: 50,
      anteBb: 0.1,
      straddleEnabled: true,
      turnTimerSec: 30,
      botDifficulty: 'sharp',
    });
    const seats: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h1', clientToken: 'htok', name: 'Alice', connected: true },
    ];
    upsertPeerSeatOnHost(seats, 'p1', { name: 'Bob', clientToken: 'btok' }, 4, false, 'Friend');
    const { table, finalMeta, handStartStacksBb } = createHostTableForSeats(settings, seats);

    const hostSanitized = sanitizeFriendsSession(
      {
        version: 1,
        role: 'host',
        roomCode: 'tr-rec1',
        nickname: 'Alice',
        settings,
        seatMeta: finalMeta,
        table,
        handStartStacksBb,
        archivedHandNumber: 0,
        archiveEnabled: true,
        turnDeadlineEpochMs: now + 20_000,
        updatedAt: now - 5_000,
      },
      now
    );

    assert.ok(hostSanitized && hostSanitized.role === 'host');
    assert.equal(hostSanitized.roomCode, 'TR-REC1');
    assert.equal(hostSanitized.archiveEnabled, true);
    assert.equal(hostSanitized.settings.botDifficulty, 'sharp');
    assert.equal(hostSanitized.table?.handNumber, table.handNumber);
    // Remote peer resets to connected: false until re-handshake, while host & bots stay connected
    assert.equal(hostSanitized.seatMeta[0].connected, true);
    assert.equal(hostSanitized.seatMeta[1].connected, false);
    assert.equal(hostSanitized.seatMeta[2].connected, true);

    const guestSanitized = sanitizeFriendsSession(
      {
        version: 1,
        role: 'guest',
        roomCode: 'TR-REC1',
        nickname: 'Bob',
        mySeatIndex: 1,
        archiveEnabled: true,
        updatedAt: now - 10_000,
      },
      now
    );
    assert.ok(guestSanitized && guestSanitized.role === 'guest');
    assert.equal(guestSanitized.mySeatIndex, 1);

    // Rejects expired session (> 2h old) and malformed version
    assert.equal(
      sanitizeFriendsSession(
        {
          version: 1,
          role: 'guest',
          roomCode: 'TR-REC1',
          nickname: 'Bob',
          mySeatIndex: 1,
          archiveEnabled: false,
          updatedAt: now - FRIENDS_SESSION_MAX_AGE_MS - 1_000,
        },
        now
      ),
      null
    );
    assert.equal(sanitizeFriendsSession({ version: 2, role: 'guest', roomCode: 'TR-REC1', updatedAt: now }, now), null);
  });

  it('builds schema-valid source="friends" archived hand records for both Host and Guest', () => {
    const settings: FriendRoomSettings = {
      roomCode: 'TR-ARCH',
      venueId: 'brooklyn',
      maxSeats: 2,
      bigBlindChips: 20,
      fillWithBots: false,
      botDifficulty: 'sharp',
      startingStackBb: 100,
    };
    const humans: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h1', name: 'Host', connected: true },
      { seatIndex: 1, kind: 'peer', peerId: 'p1', clientToken: 'tok-p1', name: 'Guest', connected: true },
    ];
    const { table, finalMeta, handStartStacksBb } = createHostTableForSeats(settings, humans);
    const actingIdx = table.actingSeatIndex!;
    const finished = applyPlayerAction(table, actingIdx, 'fold');
    assert.equal(finished.phase, 'SHOWDOWN');

    const hostRecord = buildFriendsHostArchivedHandRecord({
      table: finished,
      settings,
      handStartHeroBb: handStartStacksBb[0],
      playedAt: 1_750_000_000_000,
    });
    assert.ok(hostRecord);
    assert.equal(hostRecord.source, 'friends');
    assert.equal(hostRecord.presetId, 'heads_up');
    assert.equal(hostRecord.botDifficulty, 'sharp');
    assert.equal(hostRecord.bigBlindChips, 20);
    assert.ok(sanitizeArchivedHandRecord(hostRecord));

    const snap = buildPublicRoomSnapshot(settings, 'playing', finished, finalMeta, {
      handStartStacksBb,
    });
    const guestRecord = buildFriendsGuestArchivedHandRecord({
      snapshot: snap,
      mySeatIndex: 1,
      myCards: finished.seats[1].cards,
      handStartMyBb: handStartStacksBb[1],
      playedAt: 1_750_000_000_000,
    });
    assert.ok(guestRecord);
    assert.equal(guestRecord.source, 'friends');
    assert.equal(guestRecord.presetId, 'heads_up');
    assert.equal(guestRecord.botDifficulty, 'sharp');
    assert.equal(guestRecord.uncontested, true);
    assert.equal(guestRecord.deltaBb + hostRecord.deltaBb, 0);
    assert.ok(sanitizeArchivedHandRecord(guestRecord));

    // Verify dealNextHostHand preserves updated starting stacks accurately
    const nextDeal = dealNextHostHand(finished, finalMeta);
    assert.equal(nextDeal.table.handNumber, 2);
    assert.equal(nextDeal.handStartStacksBb.length, 2);
    assert.equal(nextDeal.handStartStacksBb[0] + nextDeal.handStartStacksBb[1], 200);
  });

  it('applies mid-room settings immediately in lobby and splits immediate vs next-hand rules during live play', () => {
    const initial = normalizeFriendRoomSettings({
      roomCode: 'TR-CTRL',
      venueId: 'brooklyn',
      maxSeats: 4,
      bigBlindChips: 20,
      startingStackBb: 100,
      anteBb: 0,
      straddleEnabled: false,
      turnTimerSec: 0,
      botDifficulty: 'balanced',
    });

    // Lobby: clamps maxSeats >= seated count (3 seats cannot shrink to 2)
    const lobbySeats: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h1', name: 'Host', connected: true },
      { seatIndex: 1, kind: 'peer', peerId: 'p1', clientToken: 't1', name: 'Bob', connected: true },
      { seatIndex: 2, kind: 'peer', peerId: 'p2', clientToken: 't2', name: 'Cara', connected: true },
    ];
    const lobbyUpdate = applyHostSettingsUpdate({
      currentSettings: initial,
      pendingSettings: null,
      patch: {
        venueId: 'tokyo',
        maxSeats: 2,
        bigBlindChips: 50,
        botDifficulty: 'sharp',
        turnTimerSec: 30,
      },
      table: null,
      seatMeta: lobbySeats,
    });
    assert.equal(lobbyUpdate.settings.venueId, 'tokyo');
    assert.equal(lobbyUpdate.settings.maxSeats, 3); // clamped to seated count
    assert.equal(lobbyUpdate.settings.bigBlindChips, 50);
    assert.equal(lobbyUpdate.settings.botDifficulty, 'sharp');
    assert.equal(lobbyUpdate.settings.turnTimerSec, 30);
    assert.equal(lobbyUpdate.pendingSettings, null);
    assert.equal(lobbyUpdate.queuedNextHand, false);

    // Live 4-player game: venue/botDifficulty/timer apply now; blinds/ante/straddle queue for next hand
    const startSettings = normalizeFriendRoomSettings({
      roomCode: 'TR-LIVE',
      venueId: 'brooklyn',
      maxSeats: 4,
      bigBlindChips: 20,
      startingStackBb: 100,
      anteBb: 0,
      straddleEnabled: false,
      turnTimerSec: 0,
      botDifficulty: 'balanced',
    });
    const { table, finalMeta } = createHostTableForSeats(startSettings, [lobbySeats[0]]);
    const liveUpdate = applyHostSettingsUpdate({
      currentSettings: startSettings,
      pendingSettings: null,
      patch: {
        venueId: 'montecarlo',
        botDifficulty: 'expert',
        turnTimerSec: 15,
        bigBlindChips: 100,
        startingStackBb: 200,
        anteBb: 0.25,
        straddleEnabled: true,
      },
      table,
      seatMeta: finalMeta,
    });
    assert.equal(liveUpdate.immediateChanged, true);
    assert.equal(liveUpdate.queuedNextHand, true);
    assert.equal(liveUpdate.settings.venueId, 'montecarlo');
    assert.equal(liveUpdate.settings.botDifficulty, 'expert');
    assert.equal(liveUpdate.settings.turnTimerSec, 15);
    assert.equal(liveUpdate.table?.config.botDifficulty, 'expert');
    // Structural rules stay unchanged on active hand until next deal
    assert.equal(liveUpdate.settings.bigBlindChips, 20);
    assert.equal(liveUpdate.settings.anteBb, 0);
    assert.equal(liveUpdate.pendingSettings?.bigBlindChips, 100);
    assert.equal(liveUpdate.pendingSettings?.anteBb, 0.25);
    assert.equal(liveUpdate.pendingSettings?.straddleEnabled, true);

    // Deal next hand -> applies queued structural rules cleanly
    const nextDeal = dealNextHostHand(liveUpdate.table!, finalMeta, {
      settings: liveUpdate.settings,
      pendingSettings: liveUpdate.pendingSettings,
    });
    assert.equal(nextDeal.appliedPendingSettings, true);
    assert.equal(nextDeal.settings?.bigBlindChips, 100);
    assert.equal(nextDeal.table.config.startingStackBb, 200);
    assert.equal(nextDeal.table.config.anteBb, 0.25);
    assert.equal(nextDeal.table.config.straddleEnabled, true);
    assert.equal(nextDeal.table.potBb, 4.5); // 4 × 0.25 ante + 0.5 SB + 1.0 BB + 2.0 Straddle
  });

  it('handles mid-hand queued rebuys, immediate showdown rebuys, stack cap, and reset-all-stacks', () => {
    const settings = normalizeFriendRoomSettings({
      roomCode: 'TR-REBU',
      venueId: 'brooklyn',
      maxSeats: 2,
      bigBlindChips: 20,
      fillWithBots: false,
      startingStackBb: 100,
    });
    const humans: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h1', name: 'Host', connected: true },
      { seatIndex: 1, kind: 'peer', peerId: 'p1', clientToken: 't1', name: 'Friend', connected: true },
    ];
    const { table, finalMeta } = createHostTableForSeats(settings, humans);
    const liveStackBefore = table.seats[0].stackBb;

    // Mid-hand: +50 BB queues into pendingRebuyBb without mutating live stack
    const midRebuy = applySeatRebuyOnHost({
      table,
      seatMeta: finalMeta,
      settings,
      seatIndex: 0,
      mode: 'add_50',
    });
    assert.ok(midRebuy);
    assert.equal(midRebuy.appliedImmediately, false);
    assert.equal(midRebuy.addedBb, 50);
    assert.equal(midRebuy.table.seats[0].stackBb, liveStackBefore);
    assert.equal(midRebuy.seatMeta[0].pendingRebuyBb, 50);

    // Reset stacks is rejected mid-hand
    assert.equal(resetTableStacksOnHost(midRebuy.table, midRebuy.seatMeta, settings), null);

    // Finish hand to showdown, then apply immediate +100 BB rebuy to seat 1
    const finished = applyPlayerAction(midRebuy.table, midRebuy.table.actingSeatIndex!, 'fold');
    assert.equal(finished.phase, 'SHOWDOWN');
    const seat1ShowdownStack = finished.seats[1].stackBb;

    const immediateRebuy = applySeatRebuyOnHost({
      table: finished,
      seatMeta: midRebuy.seatMeta,
      settings,
      seatIndex: 1,
      mode: 'add_100',
    });
    assert.ok(immediateRebuy);
    assert.equal(immediateRebuy.appliedImmediately, true);
    assert.equal(immediateRebuy.table.seats[1].stackBb, seat1ShowdownStack + 100);
    assert.equal(immediateRebuy.seatMeta[1].rebuyCount, 1);
    assert.equal(immediateRebuy.seatMeta[1].totalRebuyBb, 100);

    // Next hand applies seat 0's queued +50 BB rebuy and captures exact pre-blind stacks
    const nextDeal = dealNextHostHand(immediateRebuy.table, immediateRebuy.seatMeta, { settings });
    assert.equal(nextDeal.seatMeta[0].pendingRebuyBb, 0);
    assert.equal(nextDeal.seatMeta[0].rebuyCount, 1);
    assert.equal(nextDeal.seatMeta[0].totalRebuyBb, 50);
    assert.equal(nextDeal.handStartStacksBb[0], finished.seats[0].stackBb + 50);

    // Respects MAX_FRIEND_STACK_BB ceiling
    const cappedTable = {
      ...finished,
      seats: finished.seats.map((s, idx) => (idx === 0 ? { ...s, stackBb: MAX_FRIEND_STACK_BB } : s)),
    };
    assert.equal(
      applySeatRebuyOnHost({
        table: cappedTable,
        seatMeta: finalMeta,
        settings,
        seatIndex: 0,
        mode: 'add_100',
      }),
      null
    );

    // Reset stacks works cleanly at showdown
    const reset = resetTableStacksOnHost(immediateRebuy.table, immediateRebuy.seatMeta, settings);
    assert.ok(reset);
    assert.equal(reset.table.seats[0].stackBb, 100);
    assert.equal(reset.table.seats[1].stackBb, 100);
    assert.equal(reset.seatMeta[1].totalRebuyBb, 0);
  });

  it('supports host kick, bot replacement, allow-rejoin, bot persona swap, lobby seat order, and late-join takeover', () => {
    const settings = normalizeFriendRoomSettings({
      roomCode: 'TR-SEAT',
      venueId: 'brooklyn',
      maxSeats: 4,
      fillWithBots: true,
    });

    // Lobby seat management: add bot, move seats, kick peer & block rejoin, then allow rejoin
    let lobbyMeta: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h1', name: 'Host', connected: true },
    ];
    upsertPeerSeatOnHost(lobbyMeta, 'p1', { name: 'Bob', clientToken: 'tok-bob' }, 4, false, 'Friend');
    const withBot = addLobbyBotSeatOnHost(lobbyMeta, 4);
    assert.ok(withBot && withBot.length === 3 && withBot[2].kind === 'bot');
    lobbyMeta = withBot;

    // Move seat 2 up to seat 1 (host at seat 0 never moves)
    const moved = moveLobbySeatOnHost(lobbyMeta, 2, 'up');
    assert.ok(moved);
    assert.equal(moved[0].kind, 'host');
    assert.equal(moved[1].kind, 'bot');
    assert.equal(moved[2].name, 'Bob');
    assert.equal(moveLobbySeatOnHost(moved, 0, 'down'), null);

    // Kick host is always forbidden
    assert.equal(
      kickOrReplaceSeatOnHost({ seatMeta: moved, table: null, kickedPeers: [], seatIndex: 0 }),
      null
    );

    // Kick Bob in lobby -> removed & blocked from rejoining until Host allows rejoin
    let kickedPeers: KickedPeerRecord[] = [];
    const lobbyKick = kickOrReplaceSeatOnHost({
      seatMeta: moved,
      table: null,
      kickedPeers,
      seatIndex: 2,
      banRejoin: true,
      nowMs: 1_750_000_000_000,
    });
    assert.ok(lobbyKick);
    assert.equal(lobbyKick.seatMeta.length, 2);
    assert.equal(lobbyKick.kickedName, 'Bob');
    kickedPeers = lobbyKick.kickedPeers;
    assert.equal(
      upsertPeerSeatOnHost(lobbyKick.seatMeta, 'p1-new', { name: 'Bob', clientToken: 'tok-bob' }, 4, false, 'Friend', {
        kickedPeers,
      }),
      null
    );

    // Allow rejoin -> Bob can sit down again
    kickedPeers = allowKickedPeerRejoin(kickedPeers, 'tok-bob');
    const rejoined = upsertPeerSeatOnHost(
      lobbyKick.seatMeta,
      'p1-new',
      { name: 'Bob', clientToken: 'tok-bob' },
      4,
      false,
      'Friend',
      { kickedPeers }
    );
    assert.ok(rejoined && rejoined.name === 'Bob');

    // Remove lobby bot cleanly
    const withoutBot = removeLobbyBotSeatOnHost(lobbyKick.seatMeta, 1);
    assert.ok(withoutBot && withoutBot.length === 2);

    // Start live 4-player table -> kick Bob mid-game replaces him with an unused Bot without shifting seat indices
    const { table, finalMeta } = createHostTableForSeats(settings, withoutBot);
    assert.equal(finalMeta[1].kind, 'peer');
    const liveKick = kickOrReplaceSeatOnHost({
      seatMeta: finalMeta,
      table,
      kickedPeers,
      seatIndex: 1,
      banRejoin: true,
    });
    assert.ok(liveKick && liveKick.table);
    assert.equal(liveKick.seatMeta.length, 4);
    assert.equal(liveKick.seatMeta[1].kind, 'bot');
    assert.equal(liveKick.table.seats[1].name, liveKick.replacedWithBotName);

    // Swap bot persona on seat 1 -> changes to a different bot
    const prevBotId = liveKick.seatMeta[1].botId;
    const swapped = swapBotPersonaOnHost({
      seatMeta: liveKick.seatMeta,
      table: liveKick.table,
      seatIndex: 1,
    });
    assert.ok(swapped && swapped.table);
    assert.notEqual(swapped.seatMeta[1].botId, prevBotId);
    assert.equal(swapped.table.seats[1].name, swapped.botName);

    // Late join: when allowLateJoin is true, a new friend replaces an open bot seat cleanly
    const lateJoined = upsertPeerSeatOnHost(
      swapped.seatMeta,
      'p-late',
      { name: 'Dana', clientToken: 'tok-dana' },
      4,
      true,
      'Friend',
      { kickedPeers: liveKick.kickedPeers, allowLateJoin: true, table: swapped.table }
    );
    assert.ok(lateJoined && lateJoined.kind === 'peer' && lateJoined.name === 'Dana');
    assert.equal(swapped.table.seats[lateJoined.seatIndex].name, 'Dana');

    // Session persistence round-trip preserves pendingSettings, kickedPeers, allowLateJoin, and rebuy ledger
    const now = 1_750_000_000_000;
    swapped.seatMeta[0].pendingRebuyBb = 50;
    swapped.seatMeta[0].rebuyCount = 2;
    swapped.seatMeta[0].totalRebuyBb = 150;
    const sanitized = sanitizeFriendsSession(
      {
        version: 1,
        role: 'host',
        roomCode: settings.roomCode,
        nickname: 'Host',
        settings,
        pendingSettings: { ...settings, bigBlindChips: 100 },
        kickedPeers: liveKick.kickedPeers,
        allowLateJoin: true,
        seatMeta: swapped.seatMeta,
        table: swapped.table,
        handStartStacksBb: [100, 100, 100, 100],
        archivedHandNumber: 0,
        archiveEnabled: false,
        turnDeadlineEpochMs: null,
        updatedAt: now - 1000,
      },
      now
    );
    assert.ok(sanitized && sanitized.role === 'host');
    assert.equal(sanitized.pendingSettings?.bigBlindChips, 100);
    assert.equal(sanitized.kickedPeers?.length, 1);
    assert.equal(sanitized.allowLateJoin, true);
    assert.equal(sanitized.seatMeta[0].pendingRebuyBb, 50);
    assert.equal(sanitized.seatMeta[0].totalRebuyBb, 150);
  });

  it('normalizes optional custom roomName, updates it live mid-hand without queuing reset, and persists it', () => {
    const settings = normalizeFriendRoomSettings({
      roomCode: 'TR-NAME',
      roomName: '  Friday Night Hold\'em Extra Long Title That Trims  ',
      venueId: 'brooklyn',
      maxSeats: 4,
      bigBlindChips: 20,
      fillWithBots: true,
    });
    assert.equal(settings.roomName.length, 28);
    assert.equal(settings.roomName, "Friday Night Hold'em Extra L");

    const hostMeta: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'p0', clientToken: 't0', name: 'Alex', connected: true },
    ];
    const { table, finalMeta } = createHostTableForSeats(settings, hostMeta);
    const updated = applyHostSettingsUpdate({
      currentSettings: settings,
      pendingSettings: null,
      patch: { roomName: '  Salon VIP  ' },
      table,
      seatMeta: finalMeta,
    });
    assert.equal(updated.settings.roomName, 'Salon VIP');
    assert.equal(updated.immediateChanged, true);
    assert.equal(updated.queuedNextHand, false);
    assert.equal(updated.pendingSettings, null);

    const now = 1_750_000_000_000;
    const saved = sanitizeFriendsSession(
      {
        version: 1,
        role: 'host',
        roomCode: settings.roomCode,
        nickname: 'Alex',
        settings: updated.settings,
        seatMeta: finalMeta,
        table,
        handStartStacksBb: [100, 100, 100, 100],
        archivedHandNumber: 0,
        archiveEnabled: false,
        turnDeadlineEpochMs: null,
        updatedAt: now - 1000,
      },
      now
    );
    assert.ok(saved && saved.role === 'host');
    assert.equal(saved.settings.roomName, 'Salon VIP');
  });

  it('rejects duplicate/stale actionSeq across streets even when the same seat acts first', () => {
    const settings: FriendRoomSettings = {
      roomCode: 'TR-SEQ1',
      venueId: 'brooklyn',
      maxSeats: 2,
      bigBlindChips: 20,
      fillWithBots: false,
      startingStackBb: 100,
    };
    const humans: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h1', name: 'Host', connected: true },
      { seatIndex: 1, kind: 'peer', peerId: 'p1', clientToken: 't1', name: 'Guest', connected: true },
    ];
    const { table, finalMeta } = createHostTableForSeats(settings, humans);
    const snapPreflop = buildPublicRoomSnapshot(settings, 'playing', table, finalMeta);
    assert.equal(snapPreflop.actionSeq, table.actionLog.length);

    // Advance preflop to flop where seat 1 acts first (BB out of position)
    const sbIdx = table.actingSeatIndex!;
    const afterLimp = applyPlayerAction(table, sbIdx, 'call');
    const bbIdx = afterLimp.actingSeatIndex!;
    const bbSeq = afterLimp.actionLog.length;
    const bbMeta = finalMeta[bbIdx];

    if (bbMeta.kind === 'peer') {
      const flopTable = validateAndApplyPeerAction(afterLimp, finalMeta, bbMeta.peerId!, {
        handNumber: afterLimp.handNumber,
        actionSeq: bbSeq,
        action: 'check',
      });
      assert.ok(flopTable);
      assert.equal(flopTable.phase, 'FLOP');
      assert.equal(flopTable.actingSeatIndex, bbIdx);

      // Replayed preflop actionSeq MUST be rejected on flop even though same seat acts first
      const replayed = validateAndApplyPeerAction(flopTable, finalMeta, bbMeta.peerId!, {
        handNumber: flopTable.handNumber,
        actionSeq: bbSeq,
        action: 'check',
      });
      assert.equal(replayed, null);

      // Fresh flop actionSeq succeeds cleanly
      const flopSnap = buildPublicRoomSnapshot(settings, 'playing', flopTable, finalMeta);
      assert.equal(flopSnap.actionSeq, flopTable.actionLog.length);
      const afterFlopCheck = validateAndApplyPeerAction(flopTable, finalMeta, bbMeta.peerId!, {
        handNumber: flopTable.handNumber,
        actionSeq: flopSnap.actionSeq,
        action: 'check',
      });
      assert.ok(afterFlopCheck);
    } else {
      // Host is BB: verify host check -> flop -> guest stale seq rejected
      const flopTable = applyPlayerAction(afterLimp, bbIdx, 'check');
      assert.equal(flopTable.phase, 'FLOP');
      const guestMeta = finalMeta.find((m) => m.kind === 'peer')!;
      const afterHostCheck = applyPlayerAction(flopTable, flopTable.actingSeatIndex!, 'check');
      const staleOnFlop = validateAndApplyPeerAction(afterHostCheck, finalMeta, guestMeta.peerId!, {
        handNumber: afterHostCheck.handNumber,
        actionSeq: bbSeq,
        action: 'check',
      });
      assert.equal(staleOnFlop, null);
      const validOnFlop = validateAndApplyPeerAction(afterHostCheck, finalMeta, guestMeta.peerId!, {
        handNumber: afterHostCheck.handNumber,
        actionSeq: afterHostCheck.actionLog.length,
        action: 'check',
      });
      assert.ok(validOnFlop);
    }
  });

  it('late-join prefers folded bot -> non-acting bot -> first bot and clears inherited rebuy stats', () => {
    const settings = normalizeFriendRoomSettings({
      roomCode: 'TR-LATE',
      venueId: 'brooklyn',
      maxSeats: 4,
      fillWithBots: true,
    });
    const hostOnly: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h1', clientToken: 't0', name: 'Host', connected: true },
    ];
    const { table, finalMeta } = createHostTableForSeats(settings, hostOnly);
    const actingIdx = table.actingSeatIndex!;
    const actingBot = finalMeta.find((m) => m.kind === 'bot' && m.seatIndex === actingIdx);
    // Give bots dirty rebuy stats to ensure late-joining human starts clean
    for (const m of finalMeta) {
      if (m.kind === 'bot') {
        m.rebuyCount = 3;
        m.totalRebuyBb = 150;
        m.pendingRebuyBb = 50;
      }
    }

    // No bot has folded yet -> must pick a NON-acting bot seat
    const late1 = upsertPeerSeatOnHost(
      finalMeta,
      'p-late-1',
      { name: 'LateOne', clientToken: 'tok-l1' },
      4,
      true,
      'Friend',
      { allowLateJoin: true, table }
    );
    assert.ok(late1);
    if (actingBot) {
      assert.notEqual(late1.seatIndex, actingBot.seatIndex);
    }
    assert.equal(late1.rebuyCount, 0);
    assert.equal(late1.totalRebuyBb, 0);
    assert.equal(late1.pendingRebuyBb, 0);

    // Mark a remaining bot seat as folded -> next late join must prefer the folded bot
    const remainingBots = finalMeta.filter((m) => m.kind === 'bot');
    const foldedBot = remainingBots[remainingBots.length - 1];
    table.seats[foldedBot.seatIndex].folded = true;

    const late2 = upsertPeerSeatOnHost(
      finalMeta,
      'p-late-2',
      { name: 'LateTwo', clientToken: 'tok-l2' },
      4,
      true,
      'Friend',
      { allowLateJoin: true, table }
    );
    assert.ok(late2);
    assert.equal(late2.seatIndex, foldedBot.seatIndex);
    assert.equal(late2.rebuyCount, 0);
    assert.equal(late2.totalRebuyBb, 0);
  });

  it('defaults allowLateJoin to true on Host session restore when omitted and preserves explicit false', () => {
    const now = 1_750_000_000_000;
    const settings = normalizeFriendRoomSettings({ roomCode: 'TR-ALJ1' });
    const seatMeta: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h1', name: 'Host', connected: true },
    ];

    const omitted = sanitizeFriendsSession(
      {
        version: 1,
        role: 'host',
        roomCode: 'TR-ALJ1',
        nickname: 'Host',
        settings,
        seatMeta,
        table: null,
        handStartStacksBb: [],
        archivedHandNumber: 0,
        archiveEnabled: false,
        turnDeadlineEpochMs: null,
        updatedAt: now - 1000,
      },
      now
    );
    assert.ok(omitted && omitted.role === 'host');
    assert.equal(omitted.allowLateJoin, true);

    const closed = sanitizeFriendsSession(
      {
        version: 1,
        role: 'host',
        roomCode: 'TR-ALJ1',
        nickname: 'Host',
        settings,
        allowLateJoin: false,
        seatMeta,
        table: null,
        handStartStacksBb: [],
        archivedHandNumber: 0,
        archiveEnabled: false,
        turnDeadlineEpochMs: null,
        updatedAt: now - 1000,
      },
      now
    );
    assert.ok(closed && closed.role === 'host');
    assert.equal(closed.allowLateJoin, false);
  });

  it('creates 3-human tables accurately with fillWithBots off and on (4-max)', () => {
    const humans: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h1', name: 'Host', connected: true },
      { seatIndex: 1, kind: 'peer', peerId: 'p1', clientToken: 't1', name: 'Alice', connected: true },
      { seatIndex: 2, kind: 'peer', peerId: 'p2', clientToken: 't2', name: 'Bob', connected: true },
    ];

    const noBots = createHostTableForSeats(
      { roomCode: 'TR-3HNB', venueId: 'brooklyn', maxSeats: 4, bigBlindChips: 20, fillWithBots: false },
      humans
    );
    assert.equal(noBots.table.seats.length, 3);
    assert.equal(noBots.finalMeta.length, 3);
    assert.equal(noBots.finalMeta.filter((m) => m.kind === 'bot').length, 0);

    const withBot = createHostTableForSeats(
      { roomCode: 'TR-3HWB', venueId: 'brooklyn', maxSeats: 4, bigBlindChips: 20, fillWithBots: true },
      humans
    );
    assert.equal(withBot.table.seats.length, 4);
    assert.equal(withBot.finalMeta.length, 4);
    assert.equal(withBot.finalMeta.filter((m) => m.kind === 'bot').length, 1);
  });

  it('defaults Friends hand archive preference to true and persists opt-out/opt-in choices', () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
    };

    assert.equal(loadFriendsArchivePreference(storage), true);

    map.set(FRIENDS_ARCHIVE_PREF_KEY, 'unexpected');
    assert.equal(loadFriendsArchivePreference(storage), true);

    saveFriendsArchivePreference(false, storage);
    assert.equal(loadFriendsArchivePreference(storage), false);

    saveFriendsArchivePreference(true, storage);
    assert.equal(loadFriendsArchivePreference(storage), true);

    const now = 1_750_000_000_000;
    const omitted = sanitizeFriendsSession(
      {
        version: 1,
        role: 'guest',
        roomCode: 'TR-ARCV',
        nickname: 'Alex',
        mySeatIndex: 1,
        updatedAt: now - 1000,
      },
      now
    );
    assert.ok(omitted && omitted.role === 'guest');
    assert.equal(omitted.archiveEnabled, true);

    const optedOut = sanitizeFriendsSession(
      {
        version: 1,
        role: 'guest',
        roomCode: 'TR-ARCV',
        nickname: 'Alex',
        mySeatIndex: 1,
        archiveEnabled: false,
        updatedAt: now - 1000,
      },
      now
    );
    assert.ok(optedOut && optedOut.role === 'guest');
    assert.equal(optedOut.archiveEnabled, false);
  });

  it('enforces rebuyEnabled toggle: blocks manual & auto rebuys, clears pending, skips eliminated bots on late join, and rematches cleanly', () => {
    // 1. Normalization defaults to true and preserves explicit false
    assert.equal(normalizeFriendRoomSettings({ roomCode: 'RB01' }).rebuyEnabled, true);
    const noRebuySettings = normalizeFriendRoomSettings({
      roomCode: 'RB02',
      maxSeats: 4,
      startingStackBb: 100,
      fillWithBots: true,
      rebuyEnabled: false,
    });
    assert.equal(noRebuySettings.rebuyEnabled, false);

    // 2. Host creates a 4-seat no-rebuy table
    const initialMeta: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h', clientToken: 'th', name: 'Host', connected: true },
    ];
    const { table, finalMeta } = createHostTableForSeats(noRebuySettings, initialMeta);
    assert.equal(table.config.allowRebuy, false);

    // Manual rebuy blocked when rebuyEnabled is false
    assert.equal(
      applySeatRebuyOnHost({
        table,
        seatMeta: finalMeta,
        settings: noRebuySettings,
        seatIndex: 0,
        mode: 'add_50',
      }),
      null
    );

    // 3. Deal next hand with a short stack (<20%), a busted bot seat, and stale pendingRebuyBb
    const staleMeta = finalMeta.map((m, i) =>
      i === 1 ? { ...m, pendingRebuyBb: 50 } : m
    );
    const preNext = {
      ...table,
      phase: 'SHOWDOWN' as const,
      seats: table.seats.map((s, i) => {
        if (i === 1) return { ...s, stackBb: 10 }; // below 20% threshold
        if (i === 2) return { ...s, stackBb: 0, folded: true, cards: null }; // busted bot
        return { ...s, stackBb: 195 };
      }),
    };
    const nextRes = dealNextHostHand(preNext, staleMeta, { settings: noRebuySettings });
    assert.equal(nextRes.seatMeta[1].pendingRebuyBb, 0); // stale pending cleared without adding
    assert.ok(nextRes.table.seats[1].stackBb <= 10); // no auto top-up
    assert.equal(nextRes.table.seats[2].stackBb, 0);
    assert.equal(nextRes.table.seats[2].cards, null);

    // Late joiner must NOT replace the eliminated bot seat (seat 2)
    const lateJoiner = upsertPeerSeatOnHost(
      nextRes.seatMeta,
      'p-late',
      { name: 'LatePlayer', clientToken: 'tok-late' },
      4,
      true,
      'Guest',
      { allowLateJoin: true, table: nextRes.table }
    );
    assert.ok(lateJoiner);
    assert.notEqual(lateJoiner.seatIndex, 2);

    // Snapshot flags eliminated seat and freezeoutFinished=false while 3 survive
    const midSnap = buildPublicRoomSnapshot(
      noRebuySettings,
      'playing',
      nextRes.table,
      nextRes.seatMeta
    );
    assert.equal(midSnap.seats[2].eliminated, true);
    assert.equal(midSnap.freezeoutFinished, false);

    // When only 1 seat has chips at SHOWDOWN, snapshot marks freezeoutFinished=true
    const endedTable = {
      ...nextRes.table,
      phase: 'SHOWDOWN' as const,
      winnerSeatIndices: [0],
      seats: nextRes.table.seats.map((s, i) =>
        i === 0 ? { ...s, stackBb: 400 } : { ...s, stackBb: 0, cards: null, folded: true }
      ),
    };
    const endSnap = buildPublicRoomSnapshot(
      noRebuySettings,
      'playing',
      endedTable,
      nextRes.seatMeta
    );
    assert.equal(endSnap.freezeoutFinished, true);

    // Resetting stacks brings all busted seats back to life for a rematch
    const resetRes = resetTableStacksOnHost(endedTable, nextRes.seatMeta, noRebuySettings);
    assert.ok(resetRes);
    assert.equal(resetRes.table.seats.every((s) => s.stackBb === 100 && !s.folded), true);
    const rematchDealt = dealNextHostHand(resetRes.table, resetRes.seatMeta, {
      settings: noRebuySettings,
    });
    assert.equal(rematchDealt.table.seats.every((s) => s.cards !== null), true);

    // Mid-game settings update toggles rebuyEnabled off immediately & clears pending rebuys
    const rebuyOn = normalizeFriendRoomSettings({
      roomCode: 'RB03',
      maxSeats: 2,
      rebuyEnabled: true,
    });
    const onRoom = createHostTableForSeats(rebuyOn, [
      { seatIndex: 0, kind: 'host', peerId: 'h', clientToken: 'th', name: 'Host', connected: true },
    ]);
    const queuedMeta = onRoom.finalMeta.map((m, i) =>
      i === 0 ? { ...m, pendingRebuyBb: 50 } : m
    );
    const toggledOff = applyHostSettingsUpdate({
      currentSettings: rebuyOn,
      pendingSettings: null,
      patch: { rebuyEnabled: false },
      table: onRoom.table,
      seatMeta: queuedMeta,
    });
    assert.equal(toggledOff.immediateChanged, true);
    assert.equal(toggledOff.settings.rebuyEnabled, false);
    assert.equal(toggledOff.table?.config.allowRebuy, false);
    assert.equal(toggledOff.seatMeta[0].pendingRebuyBb, 0);
  });

  it('tracks zero-sum session ledger across auto top-ups, manual rebuys, mid-hand pots, kick/replace, late join, reset, and formatting', () => {
    const settings = normalizeFriendRoomSettings({
      roomCode: 'LED1',
      roomName: 'Friday Game',
      maxSeats: 4,
      bigBlindChips: 20,
      startingStackBb: 100,
      fillWithBots: true,
      rebuyEnabled: true,
    });
    const hostOnly: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h', clientToken: 'th', name: 'Host', connected: true },
    ];
    const { table, finalMeta, handStartStacksBb } = createHostTableForSeats(settings, hostOnly);
    assert.equal(finalMeta.every((m) => m.initialBuyInBb === 100), true);

    // Mid-hand snapshot stays zero-sum using handStartStackBb
    const midSnap = buildPublicRoomSnapshot(settings, 'playing', table, finalMeta, {
      handStartStacksBb,
    });
    const midLedger = computeSessionLedger(midSnap);
    assert.equal(midLedger.isMidHandSnapshot, true);
    assert.ok(midLedger.livePotBb > 0);
    assert.equal(midLedger.isBalanced, true);
    assert.equal(midLedger.totalBuyInBb, 400);
    assert.equal(midLedger.totalStackBb, 400);
    assert.equal(midLedger.transfers.length, 0);

    // Simulate auto top-up (< 20% stack) & manual showdown rebuy
    const bustedTable = {
      ...table,
      phase: 'SHOWDOWN' as const,
      seats: table.seats.map((s, i) => {
        if (i === 0) return { ...s, stackBb: 250 };
        if (i === 1) return { ...s, stackBb: 10 }; // triggers auto top-up of +90 BB
        if (i === 2) return { ...s, stackBb: 70 };
        return { ...s, stackBb: 70 };
      }),
    };
    const nextWithAutoTopUp = dealNextHostHand(bustedTable, finalMeta, { settings });
    assert.equal(nextWithAutoTopUp.seatMeta[1].rebuyCount, 1);
    assert.equal(nextWithAutoTopUp.seatMeta[1].totalRebuyBb, 90);
    const afterAutoSnap = buildPublicRoomSnapshot(
      settings,
      'playing',
      nextWithAutoTopUp.table,
      nextWithAutoTopUp.seatMeta,
      { handStartStacksBb: nextWithAutoTopUp.handStartStacksBb }
    );
    const afterAutoLedger = computeSessionLedger(afterAutoSnap);
    assert.equal(afterAutoLedger.isBalanced, true);
    assert.equal(afterAutoLedger.totalBuyInBb, 490);
    assert.equal(afterAutoLedger.totalStackBb, 490);

    // Kick a peer mid-session (seat 1) -> departedLedger keeps their P/L, replacement bot starts even
    const peerMeta = nextWithAutoTopUp.seatMeta.map((m, i) =>
      i === 1 ? { ...m, kind: 'peer' as const, peerId: 'p1', clientToken: 't1', name: 'Alice' } : m
    );
    const kickRes = kickOrReplaceSeatOnHost({
      seatMeta: peerMeta,
      table: nextWithAutoTopUp.table,
      kickedPeers: [],
      departedLedger: [],
      seatIndex: 1,
      banRejoin: true,
    });
    assert.ok(kickRes);
    assert.equal(kickRes.departedLedger.length, 1);
    assert.equal(kickRes.departedLedger[0].name, 'Alice');
    assert.equal(kickRes.departedLedger[0].buyInBb, 190);
    assert.equal(kickRes.departedLedger[0].cashOutBb, 100);
    assert.equal(kickRes.departedLedger[0].netBb, -90);
    assert.equal(kickRes.seatMeta[1].initialBuyInBb, 100);
    assert.equal(kickRes.seatMeta[1].totalRebuyBb, 0);

    const postKickSnap = buildPublicRoomSnapshot(
      settings,
      'playing',
      kickRes.table,
      kickRes.seatMeta,
      {
        handStartStacksBb: kickRes.table!.seats.map((s) => s.stackBb + s.totalInvestedBb),
        departedLedger: kickRes.departedLedger,
      }
    );
    const postKickLedger = computeSessionLedger(postKickSnap);
    assert.equal(postKickLedger.isBalanced, true);
    assert.ok(postKickLedger.rows.some((r) => !r.active && r.name === 'Alice' && r.netBb === -90));

    // Late joiner taking over a bot with non-zero P/L (mark seat 2 folded so it is deterministically selected)
    const lateDeparted = [...kickRes.departedLedger];
    const lateMeta = kickRes.seatMeta.map((m) => ({ ...m }));
    const lateTable = {
      ...kickRes.table!,
      seats: kickRes.table!.seats.map((s, i) => (i === 2 ? { ...s, folded: true } : s)),
    };
    const lateJoiner = upsertPeerSeatOnHost(
      lateMeta,
      'p-late',
      { name: 'Bob', clientToken: 't-bob' },
      4,
      true,
      'Guest',
      { allowLateJoin: true, table: lateTable, departedLedger: lateDeparted }
    );
    assert.ok(lateJoiner);
    assert.equal(lateJoiner.seatIndex, 2);
    assert.equal(lateJoiner.initialBuyInBb, 70);
    assert.equal(lateDeparted.length, 2);
    assert.equal(lateDeparted[1].kind, 'bot');
    assert.equal(lateDeparted[1].netBb, -30);

    const postLateSnap = buildPublicRoomSnapshot(
      settings,
      'playing',
      lateTable,
      lateMeta,
      {
        handStartStacksBb: lateTable.seats.map((s) => s.stackBb + s.totalInvestedBb),
        departedLedger: lateDeparted,
      }
    );
    const postLateLedger = computeSessionLedger(postLateSnap);
    assert.equal(postLateLedger.isBalanced, true);

    // Session persistence round-trip preserves departedLedger and initialBuyInBb
    const now = Date.now();
    const restored = sanitizeFriendsSession(
      {
        version: 1,
        role: 'host',
        roomCode: settings.roomCode,
        nickname: 'Host',
        settings,
        seatMeta: lateMeta,
        departedLedger: lateDeparted,
        table: kickRes.table,
        handStartStacksBb: kickRes.table!.seats.map((s) => s.stackBb + s.totalInvestedBb),
        archivedHandNumber: 0,
        archiveEnabled: true,
        turnDeadlineEpochMs: null,
        updatedAt: now - 1000,
      },
      now
    );
    assert.ok(restored && restored.role === 'host');
    assert.equal(restored.departedLedger?.length, 2);
    assert.equal(restored.seatMeta[lateJoiner.seatIndex].initialBuyInBb, 70);

    // Resetting stacks clears departedLedger & rebuys
    const showdownForReset = { ...kickRes.table!, phase: 'SHOWDOWN' as const };
    const resetRes = resetTableStacksOnHost(showdownForReset, lateMeta, settings);
    assert.ok(resetRes);
    assert.equal(resetRes.departedLedger.length, 0);
    assert.equal(resetRes.seatMeta.every((m) => m.initialBuyInBb === 100 && m.totalRebuyBb === 0), true);

    // Minimal transfers math & EN/zh-CN plain-text formatting
    const transfers = computeSettlementTransfers(
      [
        { name: 'Alice', kind: 'peer', netBb: -90 },
        { name: 'Cara', kind: 'peer', netBb: -30 },
        { name: 'Host', kind: 'host', netBb: 120 },
      ],
      20
    );
    assert.equal(transfers.length, 2);
    assert.equal(transfers[0].fromName, 'Alice');
    assert.equal(transfers[0].toName, 'Host');
    assert.equal(transfers[0].amountChips, 1800);
    assert.equal(transfers[1].fromName, 'Cara');
    assert.equal(transfers[1].toName, 'Host');
    assert.equal(transfers[1].amountChips, 600);

    const enText = formatSessionLedgerText(postLateLedger, 'en');
    const zhText = formatSessionLedgerText(postLateLedger, 'zh-CN');
    assert.ok(enText.includes('Friday Game (TR-LED1)'));
    assert.ok(enText.includes('Settle-Up:'));
    assert.ok(zhText.includes('TurnRiver 私人桌账单'));
    assert.ok(zhText.includes('建议结算方案：'));
  });

  it('supports Sit-&-Go blind escalation invariants, mid-game anchoring, rematch reset, TDA Rule 16 standings, zero-sum payouts, and session persistence', () => {
    // Normalization invariants: rebuyEnabled forces blindEscalationHands=0; escalating disables straddle
    const cashForced = normalizeFriendRoomSettings({
      roomCode: 'SNG1',
      rebuyEnabled: true,
      blindEscalationHands: 3,
      straddleEnabled: true,
      maxSeats: 6,
    });
    assert.equal(cashForced.blindEscalationHands, 0);
    assert.equal(cashForced.straddleEnabled, true);

    const sngSettings = normalizeFriendRoomSettings({
      roomCode: 'SNG2',
      roomName: 'Turbo Night',
      maxSeats: 6,
      bigBlindChips: 20,
      startingStackBb: 100,
      rebuyEnabled: false,
      blindEscalationHands: 3,
      straddleEnabled: true,
      payoutStructure: 'auto',
    });
    assert.equal(sngSettings.blindEscalationHands, 3);
    assert.equal(sngSettings.straddleEnabled, false);
    assert.equal(sngSettings.payoutStructure, 'auto');

    // Resolve payout percentages across seat counts & overrides
    assert.deepEqual(resolvePayoutPercentages(2, 'auto'), [100]);
    assert.deepEqual(resolvePayoutPercentages(4, 'auto'), [65, 35]);
    assert.deepEqual(resolvePayoutPercentages(6, 'auto'), [50, 30, 20]);
    assert.deepEqual(resolvePayoutPercentages(6, 'winner_take_all'), [100]);
    assert.deepEqual(resolvePayoutPercentages(6, 'top_2'), [65, 35]);
    assert.deepEqual(resolvePayoutPercentages(2, 'top_3'), [65, 35]);

    // Create 6-max Sit & Go table and verify Hand 1 -> Hand 4 escalation
    const hostMeta: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h', clientToken: 'th', name: 'Host', connected: true },
    ];
    const room = createHostTableForSeats(sngSettings, hostMeta);
    let tbl = room.table;
    let meta = room.finalMeta;
    const snap1 = buildPublicRoomSnapshot(sngSettings, 'playing', tbl, meta, {
      handStartStacksBb: room.handStartStacksBb,
    });
    assert.equal(snap1.blindLevel, 1);
    assert.equal(snap1.blindMultiplier, 1);
    assert.equal(snap1.handsUntilNextLevel, 3);
    assert.equal(snap1.nextBlindMultiplier, 1.5);

    // Advance to Hand 4 -> blindLevelIncreased === true
    let bumped = false;
    for (let i = 0; i < 3; i++) {
      const showdown = { ...tbl, phase: 'SHOWDOWN' as const, winnerSeatIndices: [0] };
      const dealt = dealNextHostHand(showdown, meta, { settings: sngSettings });
      tbl = dealt.table;
      meta = dealt.seatMeta;
      if (i === 2) {
        assert.equal(dealt.blindLevelIncreased, true);
        assert.equal(dealt.blindLevelAfter, 2);
        assert.equal(dealt.nextBlindMultiplier, 1.5);
        bumped = true;
      } else {
        assert.equal(dealt.blindLevelIncreased, false);
      }
    }
    assert.equal(bumped, true);

    // Mid-game activation anchors blindLevelStartHand so Level 1 starts on the next dealt hand
    const cashStart = normalizeFriendRoomSettings({
      roomCode: 'MID1',
      maxSeats: 4,
      rebuyEnabled: true,
      blindEscalationHands: 0,
    });
    const cashRoom = createHostTableForSeats(cashStart, hostMeta);
    const liveSwitch = applyHostSettingsUpdate({
      currentSettings: cashStart,
      pendingSettings: null,
      patch: { blindEscalationHands: 3 },
      table: cashRoom.table,
      seatMeta: cashRoom.finalMeta,
    });
    assert.equal(liveSwitch.settings.rebuyEnabled, false);
    assert.equal(liveSwitch.queuedNextHand, true);
    assert.equal(liveSwitch.pendingSettings?.blindEscalationHands, 3);

    const lateShowdown = { ...cashRoom.table, phase: 'SHOWDOWN' as const, handNumber: 19 };
    const anchoredDeal = dealNextHostHand(lateShowdown, liveSwitch.seatMeta, {
      settings: liveSwitch.settings,
      pendingSettings: liveSwitch.pendingSettings,
    });
    assert.equal(anchoredDeal.table.handNumber, 20);
    assert.equal(anchoredDeal.table.config.blindLevelStartHand, 20);
    assert.equal(anchoredDeal.blindLevelAfter, 1);

    // TDA Rule 16 simultaneous bustouts + exact tie payout split + integer chip conservation
    const finalTable = {
      ...tbl,
      phase: 'SHOWDOWN' as const,
      handNumber: 10,
      winnerSeatIndices: [0],
      seats: tbl.seats.map((s, idx) => {
        if (idx === 0) return { ...s, stackBb: 600, folded: false, cards: null }; // Champion
        if (idx === 1) return { ...s, stackBb: 0, folded: true, cards: null }; // Out H#10 (preHand 80) -> 2nd
        if (idx === 2) return { ...s, stackBb: 0, folded: true, cards: null }; // Out H#10 (preHand 40) -> T-3rd
        if (idx === 3) return { ...s, stackBb: 0, folded: true, cards: null }; // Out H#10 (preHand 40) -> T-3rd
        if (idx === 4) return { ...s, stackBb: 0, folded: true, cards: null }; // Out H#6 -> 5th
        return { ...s, stackBb: 0, folded: true, cards: null }; // Out H#4 -> 6th
      }),
    };
    const priorElims = [
      { seatIndex: 5, name: meta[5].name, kind: 'bot' as const, eliminatedOnHand: 4, preHandStackBb: 50, eliminatedByNames: ['Host'] },
      { seatIndex: 4, name: meta[4].name, kind: 'bot' as const, eliminatedOnHand: 6, preHandStackBb: 65, eliminatedByNames: ['Host'] },
    ];
    const syncedElims = syncEliminationRecordsAfterHand({
      table: finalTable,
      seatMeta: meta,
      handStartStacksBb: [390, 80, 40, 40, 0, 0],
      existingEliminations: priorElims,
    });
    assert.equal(syncedElims.length, 5);
    // Idempotency check
    const syncedAgain = syncEliminationRecordsAfterHand({
      table: finalTable,
      seatMeta: meta,
      handStartStacksBb: [390, 80, 40, 40, 0, 0],
      existingEliminations: syncedElims,
    });
    assert.equal(syncedAgain.length, 5);

    const endSnap = buildPublicRoomSnapshot(sngSettings, 'playing', finalTable, meta, {
      eliminations: syncedElims,
      tournamentStartHandNumber: 1,
    });
    assert.equal(endSnap.freezeoutFinished, true);

    const standings = computeTournamentStandings(endSnap, 'top_3');
    assert.equal(standings.isFinished, true);
    assert.equal(standings.isBalanced, true);
    assert.equal(standings.prizePoolChips, 12000);
    assert.equal(standings.totalPayoutChips, 12000);
    assert.equal(standings.rows[0].place, 1);
    assert.equal(standings.rows[0].knockouts, 5);
    assert.equal(standings.rows[1].place, 2); // preHand 80 beats preHand 40
    assert.equal(standings.rows[2].place, 3);
    assert.equal(standings.rows[2].isTiedPlace, true);
    assert.equal(standings.rows[3].place, 3);
    assert.equal(standings.rows[3].isTiedPlace, true);
    // T-3rd splits 3rd place's 20% = 10% each -> 1200 chips each
    assert.equal(standings.rows[2].payoutChips, 1200);
    assert.equal(standings.rows[3].payoutChips, 1200);
    assert.equal(standings.rows.reduce((s, r) => s + r.netChips, 0), 0);

    // Formatting (EN + zh-CN)
    const enText = formatTournamentStandingsText(standings, 'en');
    const zhText = formatTournamentStandingsText(standings, 'zh-CN');
    assert.ok(enText.includes('Sit & Go Final Standings — Turbo Night (TR-SNG2)'));
    assert.ok(enText.includes('T-3rd'));
    assert.ok(zhText.includes('SNG 锦标赛最终排名'));
    assert.ok(zhText.includes('(并列)'));

    // Rematch resets eliminations, advances tournamentStartHandNumber & resets to Level 1
    const resetRes = resetTableStacksOnHost(finalTable, meta, sngSettings);
    assert.ok(resetRes);
    assert.equal(resetRes.eliminations.length, 0);
    assert.equal(resetRes.tournamentStartHandNumber, 11);
    assert.equal(resetRes.table.config.blindLevelStartHand, 11);
    const rematchHand = dealNextHostHand(resetRes.table, resetRes.seatMeta, { settings: sngSettings });
    assert.equal(rematchHand.table.handNumber, 11);
    assert.equal(rematchHand.blindLevelAfter, 1);

    // Session persistence round-trip preserves Sit-&-Go fields
    const persisted = sanitizeFriendsSession({
      version: 1,
      role: 'host',
      roomCode: 'SNG2',
      nickname: 'Host',
      settings: sngSettings,
      seatMeta: meta,
      eliminations: syncedElims,
      tournamentStartHandNumber: 1,
      table: finalTable,
      handStartStacksBb: [390, 80, 40, 40, 0, 0],
      archivedHandNumber: 0,
      archiveEnabled: true,
      turnDeadlineEpochMs: null,
      updatedAt: Date.now(),
    });
    assert.ok(persisted && persisted.role === 'host');
    assert.equal(persisted.settings.blindEscalationHands, 3);
    assert.equal(persisted.settings.payoutStructure, 'auto');
    assert.equal(persisted.eliminations?.length, 5);
    assert.equal(persisted.tournamentStartHandNumber, 1);
  });

  it('supports Host Pause & Player Sit-Out (mid-hand queue, skipped deal, auto-top-up suppression, <2 player guard, ledger zero-sum)', () => {
    const settings = normalizeFriendRoomSettings({
      roomCode: 'TR-PAUS',
      venueId: 'brooklyn',
      maxSeats: 4,
      bigBlindChips: 20,
      fillWithBots: false,
      startingStackBb: 100,
      rebuyEnabled: true,
      turnTimerSec: 30,
    });
    const humans: RoomSeatMeta[] = [
      { seatIndex: 0, kind: 'host', peerId: 'h1', name: 'Host', connected: true },
      { seatIndex: 1, kind: 'peer', peerId: 'p1', name: 'Alice', connected: true },
      { seatIndex: 2, kind: 'peer', peerId: 'p2', name: 'Bob', connected: true },
    ];
    const { table, finalMeta } = createHostTableForSeats(settings, humans);

    // Pause blocks peer actions immediately
    const actingIdx = table.actingSeatIndex!;
    const actingPeer = finalMeta[actingIdx];
    if (actingPeer.kind === 'peer') {
      const blocked = validateAndApplyPeerAction(
        table,
        finalMeta,
        actingPeer.peerId!,
        { handNumber: table.handNumber, action: 'fold' },
        { paused: true }
      );
      assert.equal(blocked, null);
    }

    // Mid-hand sit-out for an active seat with cards queues sitOutNextHand
    const queued = setSeatSitOutOnHost({
      table,
      seatMeta: finalMeta,
      seatIndex: 1,
      sittingOut: true,
    });
    assert.ok(queued);
    assert.equal(queued.appliedImmediately, false);
    assert.equal(queued.queuedNextHand, true);
    assert.equal(queued.seatMeta[1].sittingOut, false);
    assert.equal(queued.seatMeta[1].sitOutNextHand, true);

    // Cancel queued sit-out cleanly
    const canceled = setSeatSitOutOnHost({
      table: queued.table,
      seatMeta: queued.seatMeta,
      seatIndex: 1,
      sittingOut: false,
    });
    assert.ok(canceled);
    assert.equal(canceled.seatMeta[1].sittingOut, false);
    assert.equal(canceled.seatMeta[1].sitOutNextHand, false);

    // Re-queue Alice, fold to showdown, then deal next hand
    const reQueued = setSeatSitOutOnHost({
      table: canceled.table,
      seatMeta: canceled.seatMeta,
      seatIndex: 1,
      sittingOut: true,
    });
    assert.ok(reQueued);

    let curr = reQueued.table;
    let guard = 0;
    while (curr.phase !== 'SHOWDOWN' && curr.actingSeatIndex !== null && guard < 20) {
      curr = applyPlayerAction(curr, curr.actingSeatIndex, 'fold');
      guard += 1;
    }
    assert.equal(curr.phase, 'SHOWDOWN');

    // Give Alice a short stack (10 BB) to confirm sitting-out skips auto-top-up
    const shortAliceTable = {
      ...curr,
      seats: curr.seats.map((s, idx) => (idx === 1 ? { ...s, stackBb: 10 } : s)),
    };

    const nextHand = dealNextHostHand(shortAliceTable, reQueued.seatMeta, { settings });
    assert.equal(nextHand.dealt, true);
    assert.equal(nextHand.seatMeta[1].sittingOut, true);
    assert.equal(nextHand.seatMeta[1].sitOutNextHand, false);
    assert.equal(nextHand.table.seats[1].cards, null);
    assert.equal(nextHand.table.seats[1].folded, true);
    assert.equal(nextHand.table.seats[1].sittingOut, true);
    assert.equal(nextHand.table.seats[1].stackBb, 10); // not auto-topped up
    assert.equal(nextHand.table.seats[1].totalInvestedBb, 0); // posted no blinds
    assert.equal(nextHand.table.seats[1].stats.handsDealt, 1); // not incremented
    // Remaining 2 active seats follow Heads-Up (pot = 1.5 BB)
    assert.equal(nextHand.table.potBb, 1.5);

    // Snapshot hides position for sitting-out folded seat & exposes paused flag
    const snap = buildPublicRoomSnapshot(settings, 'playing', nextHand.table, nextHand.seatMeta, {
      paused: true,
      turnRemainingMs: 14_000,
    });
    assert.equal(snap.paused, true);
    assert.equal(snap.activeSeatedCount, 2);
    assert.equal(snap.seats[1].sittingOut, true);
    assert.equal(snap.seats[1].position, '');

    // Ledger remains strictly accurate even with a sitting-out seat
    const ledger = computeSessionLedger(snap);
    assert.equal(ledger.rows.find((r) => r.seatIndex === 1)?.stackBb, 10);

    // Sitting out a 2nd seat drops active count to 1 -> dealNextHostHand returns dealt: false
    const secondOut = setSeatSitOutOnHost({
      table: nextHand.table,
      seatMeta: nextHand.seatMeta,
      seatIndex: 2,
      sittingOut: true,
    });
    assert.ok(secondOut);
    assert.equal(
      countNextHandEligibleSeats(secondOut.table, secondOut.seatMeta, settings),
      1
    );
    const blockedDeal = dealNextHostHand(secondOut.table, secondOut.seatMeta, { settings });
    assert.equal(blockedDeal.dealt, false);

    // Rejects bot sit-out
    const withBots = createHostTableForSeats(
      { ...settings, fillWithBots: true },
      [{ seatIndex: 0, kind: 'host', peerId: 'h1', name: 'Host', connected: true }]
    );
    assert.equal(
      setSeatSitOutOnHost({
        table: withBots.table,
        seatMeta: withBots.finalMeta,
        seatIndex: 1,
        sittingOut: true,
      }),
      null
    );

    // Session persistence preserves paused, pausedTurnRemainingMs, and sittingOut flags
    const persisted = sanitizeFriendsSession({
      version: 1,
      role: 'host',
      roomCode: 'PAUS',
      nickname: 'Host',
      settings,
      seatMeta: secondOut.seatMeta,
      table: secondOut.table,
      handStartStacksBb: nextHand.handStartStacksBb,
      archivedHandNumber: 0,
      archiveEnabled: true,
      paused: true,
      pausedTurnRemainingMs: 14_200,
      turnDeadlineEpochMs: null,
      updatedAt: Date.now(),
    });
    assert.ok(persisted && persisted.role === 'host');
    assert.equal(persisted.paused, true);
    assert.equal(persisted.pausedTurnRemainingMs, 14_200);
    assert.equal(persisted.seatMeta[1].sittingOut, true);
  });
});
