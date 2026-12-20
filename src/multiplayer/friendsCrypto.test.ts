import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createPeerCryptoSession,
  isEncryptedCardEnvelope,
} from './friendsCrypto';
import {
  createConnectionPeerId,
  FRIENDS_RTC_ICE_SERVERS,
  type PrivateHolePayload,
} from './friendsEngine';

describe('Friends Realtime E2E Hole-Card Encryption', () => {
  it('round-trips private hole cards between host and target guest using ECDH + AES-GCM', async () => {
    const host = await createPeerCryptoSession();
    const guest = await createPeerCryptoSession();

    host.setPeerPublicKey('guest-1', guest.publicKeySpki);
    guest.setPeerPublicKey('host-1', host.publicKeySpki);

    const payload: PrivateHolePayload = {
      handNumber: 7,
      seatIndex: 1,
      cards: [
        { rank: 'A', suit: 's' },
        { rank: 'K', suit: 's' },
      ],
    };

    const envelope = await host.encryptForPeer('host-1', 'guest-1', payload);
    assert.equal(isEncryptedCardEnvelope(envelope), true);
    assert.equal(envelope.to, 'guest-1');
    assert.equal(envelope.from, 'host-1');
    assert.equal(envelope.seq, 1);
    assert.equal(JSON.stringify(envelope).includes('"rank":"A"'), false);
    assert.equal(JSON.stringify(envelope).includes('"suit":"s"'), false);

    const decrypted = await guest.decryptFromPeer<PrivateHolePayload>(envelope);
    assert.ok(decrypted);
    assert.equal(decrypted.from, 'host-1');
    assert.equal(decrypted.seq, 1);
    assert.deepEqual(decrypted.payload, payload);
  });

  it('prevents a third subscriber (eavesdropper / other seat) from decrypting another seat cards', async () => {
    const host = await createPeerCryptoSession();
    const guestA = await createPeerCryptoSession();
    const guestB = await createPeerCryptoSession();

    host.setPeerPublicKey('guest-A', guestA.publicKeySpki);
    host.setPeerPublicKey('guest-B', guestB.publicKeySpki);
    guestA.setPeerPublicKey('host-1', host.publicKeySpki);
    guestB.setPeerPublicKey('host-1', host.publicKeySpki);

    const secretA: PrivateHolePayload = {
      handNumber: 3,
      seatIndex: 1,
      cards: [
        { rank: 'Q', suit: 'h' },
        { rank: 'Q', suit: 'd' },
      ],
    };

    const envelope = await host.encryptForPeer('host-1', 'guest-A', secretA);

    // Even if Guest B ignores the `to` filter and attempts to decrypt using Host's public key
    const eavesdrop = await guestB.decryptFromPeer<PrivateHolePayload>(envelope);
    assert.equal(eavesdrop, null);

    // Legitimate recipient decrypts cleanly
    const leg = await guestA.decryptFromPeer<PrivateHolePayload>(envelope);
    assert.ok(leg);
    assert.deepEqual(leg.payload, secretA);
  });

  it('rejects tampered ciphertexts, replays, and stale out-of-order sequences', async () => {
    const host = await createPeerCryptoSession();
    const guest = await createPeerCryptoSession();

    host.setPeerPublicKey('guest-1', guest.publicKeySpki);
    guest.setPeerPublicKey('host-1', host.publicKeySpki);

    const env1 = await host.encryptForPeer('host-1', 'guest-1', {
      handNumber: 1,
      seatIndex: 1,
      cards: [
        { rank: '7', suit: 'c' },
        { rank: '2', suit: 'd' },
      ],
    });
    const env2 = await host.encryptForPeer('host-1', 'guest-1', {
      handNumber: 2,
      seatIndex: 1,
      cards: [
        { rank: 'A', suit: 'h' },
        { rank: 'A', suit: 'c' },
      ],
    });

    // Tampered ciphertext must fail AES-GCM auth tag
    const tampered = {
      ...env1,
      ct: env1.ct.slice(0, -2) + (env1.ct.endsWith('AA') ? 'BB' : 'AA'),
    };
    assert.equal(await guest.decryptFromPeer(tampered), null);

    // Deliver seq 2 first
    const dec2 = await guest.decryptFromPeer(env2);
    assert.ok(dec2);
    assert.equal(dec2.seq, 2);

    // Replay of seq 2 rejected
    assert.equal(await guest.decryptFromPeer(env2), null);

    // Stale seq 1 rejected
    assert.equal(await guest.decryptFromPeer(env1), null);
  });

  it('handles peer key rotation cleanly on reconnect', async () => {
    const host = await createPeerCryptoSession();
    const guestV1 = await createPeerCryptoSession();
    const guestV2 = await createPeerCryptoSession();

    host.setPeerPublicKey('guest-1', guestV1.publicKeySpki);
    guestV1.setPeerPublicKey('host-1', host.publicKeySpki);
    const e1 = await host.encryptForPeer('host-1', 'guest-1', { handNumber: 1, seatIndex: 1, cards: null });
    assert.ok(await guestV1.decryptFromPeer(e1));

    // Rotate guest keypair (tab reload / reconnect)
    host.setPeerPublicKey('guest-1', guestV2.publicKeySpki);
    guestV2.setPeerPublicKey('host-1', host.publicKeySpki);
    const e2 = await host.encryptForPeer('host-1', 'guest-1', { handNumber: 2, seatIndex: 1, cards: null });
    assert.equal(await guestV1.decryptFromPeer(e2), null);
    assert.ok(await guestV2.decryptFromPeer(e2));
  });

  it('keeps outboundSeq monotonic after a transient Presence drop/re-register so next-hand cards are never dropped', async () => {
    const host = await createPeerCryptoSession();
    const guest = await createPeerCryptoSession();

    host.setPeerPublicKey('guest-1', guest.publicKeySpki);
    guest.setPeerPublicKey('host-1', host.publicKeySpki);

    // Hand 1 sends multiple state/card updates (seq 1..3)
    for (let i = 1; i <= 3; i++) {
      const env = await host.encryptForPeer('host-1', 'guest-1', {
        handNumber: 1,
        seatIndex: 1,
        cards: [
          { rank: '8', suit: 's' },
          { rank: 'J', suit: 'd' },
        ],
      });
      const dec = await guest.decryptFromPeer<PrivateHolePayload>(env);
      assert.ok(dec);
      assert.equal(dec.seq, i);
    }

    // Transient Presence blip calls removePeer on host, then guest reappears with same peerId/key
    host.removePeer('guest-1');
    host.setPeerPublicKey('guest-1', guest.publicKeySpki);

    // Hand 2 MUST arrive with seq > 3 and decrypt cleanly on guest
    const hand2Payload: PrivateHolePayload = {
      handNumber: 2,
      seatIndex: 1,
      cards: [
        { rank: 'A', suit: 'h' },
        { rank: 'K', suit: 'c' },
      ],
    };
    const envHand2 = await host.encryptForPeer('host-1', 'guest-1', hand2Payload);
    assert.ok(envHand2.seq > 3, `Expected monotonic seq > 3, got ${envHand2.seq}`);
    const decHand2 = await guest.decryptFromPeer<PrivateHolePayload>(envHand2);
    assert.ok(decHand2, 'Guest must decrypt Hand 2 cards after host removePeer blip');
    assert.deepEqual(decHand2.payload, hand2Payload);
  });

  it('prioritizes non-Google STUN servers for P2P fallback and generates unique connection peer IDs', () => {
    const urls = FRIENDS_RTC_ICE_SERVERS.flatMap((s) =>
      Array.isArray(s.urls) ? s.urls : [s.urls]
    );
    assert.ok(urls.length >= 4);
    assert.ok(!urls[0].includes('google.com'), `First STUN server should be non-Google, got ${urls[0]}`);
    assert.ok(urls.some((u) => u.includes('cloudflare.com')));
    assert.ok(urls.some((u) => u.includes('qq.com')));
    assert.ok(urls.some((u) => u.includes('miwifi.com')));

    const id1 = createConnectionPeerId('tok-abc');
    const id2 = createConnectionPeerId('tok-abc');
    assert.ok(id1.startsWith('tok-abc-'));
    assert.ok(id2.startsWith('tok-abc-'));
    assert.notEqual(id1, id2);
  });
});
