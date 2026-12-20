import {
  createPeerCryptoSession,
  isEncryptedCardEnvelope,
  type PeerCryptoSession,
} from './friendsCrypto';
import type {
  RealtimeFriendsTransport,
  RealtimeFriendsTransportHooks,
  RealtimeRoomEnvelope,
} from './friendsRealtimeChannel';

export type FriendsMockRelayMessage =
  | { kind: 'broadcast'; event: string; payload: unknown }
  | { kind: 'presence_sync'; peers: Record<string, { pk?: string; joinedAt?: number }> }
  | { kind: 'presence_join'; peerId: string; meta: { pk?: string; joinedAt?: number } }
  | { kind: 'presence_leave'; peerId: string };

export interface FriendsMockRelayBridge {
  join: (
    topic: string,
    peerId: string,
    meta: { pk: string; joinedAt: number },
    onMessage: (msg: FriendsMockRelayMessage) => void
  ) => (() => void) | void;
  broadcast: (topic: string, event: string, payload: unknown) => void;
  leave: (topic: string, peerId: string) => void;
}

type EventKind = 'state' | 'join' | 'act' | 'chat' | 'ctrl';

interface QueuedBroadcast {
  event: EventKind;
  envelope: RealtimeRoomEnvelope;
}

function normalizeTopicCode(roomCode: string): string {
  return roomCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

function isRoomEnvelope(value: unknown): value is RealtimeRoomEnvelope {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return typeof obj.from === 'string' && obj.from.length > 0 && 'data' in obj;
}

function readBridge(): FriendsMockRelayBridge | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { __TURNRIVER_FRIENDS_RELAY__?: unknown })
    .__TURNRIVER_FRIENDS_RELAY__;
  if (!candidate || typeof candidate !== 'object') return null;
  const b = candidate as Partial<FriendsMockRelayBridge>;
  if (
    typeof b.join !== 'function' ||
    typeof b.broadcast !== 'function' ||
    typeof b.leave !== 'function'
  ) {
    return null;
  }
  return b as FriendsMockRelayBridge;
}

/**
 * Localhost-only test transport injected by Playwright multi-context E2E specs.
 * Uses the exact same WebCrypto ECDH (P-256) + AES-GCM (256-bit) hole-card encryption,
 * monotonic sequence tracking, and Presence-blip key retention as Supabase Realtime.
 */
export function openMockFriendsTransport(params: {
  roomCode: string;
  selfPeerId: string;
  hooks: RealtimeFriendsTransportHooks;
}): RealtimeFriendsTransport {
  const { roomCode, selfPeerId, hooks } = params;
  const topic = `turnriver:room:${normalizeTopicCode(roomCode)}`;
  const bridge = readBridge();

  let disposed = false;
  let subscribed = false;
  let cryptoSession: PeerCryptoSession | null = null;
  let unsubscribeFn: (() => void) | null = null;

  const knownPeers = new Set<string>();
  const outboundQueue: QueuedBroadcast[] = [];
  const pendingPrivateCards = new Map<string, unknown>();

  const sendRawBroadcast = (event: string, payload: unknown) => {
    if (disposed || !subscribed || !bridge) return;
    bridge.broadcast(topic, event, payload);
  };

  const flushPendingPrivateCards = (targetPeer?: string) => {
    if (!subscribed || !cryptoSession || disposed || !bridge) return;
    const entries = targetPeer
      ? pendingPrivateCards.has(targetPeer)
        ? [[targetPeer, pendingPrivateCards.get(targetPeer)] as const]
        : []
      : Array.from(pendingPrivateCards.entries());

    for (const [peerId, payload] of entries) {
      if (!cryptoSession.hasPeerPublicKey(peerId)) continue;
      pendingPrivateCards.delete(peerId);
      void cryptoSession
        .encryptForPeer(selfPeerId, peerId, payload)
        .then((encrypted) => {
          if (disposed) return;
          sendRawBroadcast('cards', encrypted);
        })
        .catch(() => {
          // Never fall back to plaintext over broadcast
        });
    }
  };

  const registerPeerPresence = (peerId: string, meta: { pk?: string } | undefined) => {
    if (!peerId || peerId === selfPeerId) return;
    const pk = typeof meta?.pk === 'string' ? meta.pk.trim() : '';
    if (pk && cryptoSession) {
      cryptoSession.setPeerPublicKey(peerId, pk);
    }
    if (!knownPeers.has(peerId)) {
      knownPeers.add(peerId);
      hooks.onPeerJoin(peerId);
    }
    if (pk) {
      flushPendingPrivateCards(peerId);
    }
  };

  const sendOrQueue = (event: EventKind, data: unknown, targetPeer?: string) => {
    if (disposed) return;
    const envelope: RealtimeRoomEnvelope = {
      from: selfPeerId,
      ...(targetPeer ? { to: targetPeer } : {}),
      ...(cryptoSession ? { fromPk: cryptoSession.publicKeySpki } : {}),
      data,
    };
    if (subscribed && bridge) {
      sendRawBroadcast(event, envelope);
      return;
    }
    if (outboundQueue.length >= 40) outboundQueue.shift();
    outboundQueue.push({ event, envelope });
  };

  const flushOutboundQueue = () => {
    if (!subscribed || disposed || !bridge) return;
    while (outboundQueue.length > 0) {
      const item = outboundQueue.shift();
      if (!item) continue;
      if (cryptoSession && !item.envelope.fromPk) {
        item.envelope.fromPk = cryptoSession.publicKeySpki;
      }
      sendRawBroadcast(item.event, item.envelope);
    }
  };

  const shouldAcceptEnvelope = (env: RealtimeRoomEnvelope): boolean => {
    if (env.from === selfPeerId) return false;
    if (env.to && env.to !== selfPeerId) return false;
    if (env.fromPk && cryptoSession) {
      cryptoSession.setPeerPublicKey(env.from, env.fromPk);
      flushPendingPrivateCards(env.from);
    }
    return true;
  };

  hooks.onStatus('connecting');

  if (!bridge) {
    hooks.onStatus('error', 'Mock Friends relay bridge is unavailable.');
  } else {
    void createPeerCryptoSession()
      .then((crypto) => {
        if (disposed) return;
        cryptoSession = crypto;

        const handleEvent = (event: EventKind, payload: unknown) => {
          if (disposed || !isRoomEnvelope(payload)) return;
          if (!shouldAcceptEnvelope(payload)) return;
          if (
            event === 'join' &&
            payload.data &&
            typeof payload.data === 'object' &&
            typeof (payload.data as Record<string, unknown>).publicKey === 'string' &&
            cryptoSession
          ) {
            const pk = ((payload.data as Record<string, unknown>).publicKey as string).trim();
            if (pk) {
              cryptoSession.setPeerPublicKey(payload.from, pk);
              flushPendingPrivateCards(payload.from);
            }
          }
          switch (event) {
            case 'state':
              hooks.onState(payload.data, payload.from);
              break;
            case 'join':
              hooks.onJoin(payload.data, payload.from);
              break;
            case 'act':
              hooks.onAction(payload.data, payload.from);
              break;
            case 'chat':
              hooks.onChat(payload.data, payload.from);
              break;
            case 'ctrl':
              hooks.onControl(payload.data, payload.from);
              break;
          }
        };

        const maybeUnsub = bridge.join(
          topic,
          selfPeerId,
          { pk: crypto.publicKeySpki, joinedAt: Date.now() },
          (msg) => {
            if (disposed) return;
            if (msg.kind === 'broadcast') {
              if (msg.event === 'cards') {
                if (!cryptoSession || !isEncryptedCardEnvelope(msg.payload)) return;
                if (msg.payload.to !== selfPeerId || msg.payload.from === selfPeerId) return;
                void cryptoSession.decryptFromPeer(msg.payload).then((decrypted) => {
                  if (disposed || !decrypted) return;
                  hooks.onPrivateCards(decrypted.payload, decrypted.from);
                });
                return;
              }
              if (
                msg.event === 'state' ||
                msg.event === 'join' ||
                msg.event === 'act' ||
                msg.event === 'chat' ||
                msg.event === 'ctrl'
              ) {
                handleEvent(msg.event, msg.payload);
              }
            } else if (msg.kind === 'presence_sync') {
              const activeKeys = new Set<string>();
              for (const [peerId, meta] of Object.entries(msg.peers)) {
                if (!peerId || peerId === selfPeerId) continue;
                activeKeys.add(peerId);
                registerPeerPresence(peerId, meta);
              }
              for (const existing of Array.from(knownPeers)) {
                if (!activeKeys.has(existing)) {
                  knownPeers.delete(existing);
                  // Match production Realtime behavior: keep peer public key & monotonic seq
                  hooks.onPeerLeave(existing);
                }
              }
            } else if (msg.kind === 'presence_join') {
              registerPeerPresence(msg.peerId, msg.meta);
            } else if (msg.kind === 'presence_leave') {
              if (msg.peerId && msg.peerId !== selfPeerId && knownPeers.delete(msg.peerId)) {
                // Match production Realtime behavior: keep peer public key & monotonic seq
                hooks.onPeerLeave(msg.peerId);
              }
            }
          }
        );

        if (typeof maybeUnsub === 'function') {
          unsubscribeFn = maybeUnsub;
        }

        subscribed = true;
        flushOutboundQueue();
        flushPendingPrivateCards();
        hooks.onStatus('connected');
      })
      .catch((err) => {
        if (disposed) return;
        hooks.onStatus('error', err instanceof Error ? err.message : undefined);
      });
  }

  return {
    sendState: (data, targetPeer) => {
      sendOrQueue('state', data, targetPeer);
    },
    sendPrivateCards: (data, targetPeer) => {
      if (disposed || !targetPeer) return;
      pendingPrivateCards.set(targetPeer, data);
      flushPendingPrivateCards(targetPeer);
    },
    sendJoin: (data, targetPeer) => {
      const enriched =
        cryptoSession && data && typeof data === 'object'
          ? { ...(data as Record<string, unknown>), publicKey: cryptoSession.publicKeySpki }
          : data;
      sendOrQueue('join', enriched, targetPeer);
    },
    sendAction: (data, targetPeer) => {
      sendOrQueue('act', data, targetPeer);
    },
    sendChat: (data) => {
      sendOrQueue('chat', data);
    },
    sendControl: (data, targetPeer) => {
      sendOrQueue('ctrl', data, targetPeer);
    },
    leave: () => {
      if (disposed) return;
      disposed = true;
      subscribed = false;
      outboundQueue.length = 0;
      pendingPrivateCards.clear();
      knownPeers.clear();
      unsubscribeFn?.();
      unsubscribeFn = null;
      bridge?.leave(topic, selfPeerId);
    },
  };
}
