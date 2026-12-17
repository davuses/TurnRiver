import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyPlayerAction } from '../poker/tableEngine';
import { sanitizeArchivedHandRecord } from '../storage/handArchiveDb';
import {
  applyTimeoutOrHostRecoveryAction,
  buildFriendsGuestArchivedHandRecord,
  buildFriendsHostArchivedHandRecord,
  buildPublicRoomSnapshot,
  createHostTableForSeats,
  dealNextHostHand,
  FRIENDS_SESSION_MAX_AGE_MS,
  normalizeFriendRoomSettings,
  resolveTimeoutAction,
  sanitizeFriendsSession,
  upsertPeerSeatOnHost,
  type FriendRoomSettings,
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
});
