import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseEnvConfig } from '../cloud/supabaseAdapter';
import {
  createPeerCryptoSession,
  isEncryptedCardEnvelope,
  type PeerCryptoSession,
} from './friendsCrypto';

export type FriendsTransportStatus = 'connecting' | 'connected' | 'error' | 'timeout';

export interface RealtimeRoomEnvelope<T = unknown> {
  from: string;
  to?: string;
  fromPk?: string;
  data: T;
}

export interface RealtimeFriendsTransportHooks {
  onState: (data: unknown, peerId: string) => void;
  onPrivateCards: (data: unknown, peerId: string) => void;
  onJoin: (data: unknown, peerId: string) => void;
  onAction: (data: unknown, peerId: string) => void;
  onChat: (data: unknown, peerId: string) => void;
  onControl: (data: unknown, peerId: string) => void;
  onPeerJoin: (peerId: string) => void;
  onPeerLeave: (peerId: string) => void;
  onStatus: (status: FriendsTransportStatus, detail?: string) => void;
}

export interface RealtimeFriendsTransport {
  sendState: (data: unknown, targetPeer?: string) => void;
  sendPrivateCards: (data: unknown, targetPeer: string) => void;
  sendJoin: (data: unknown, targetPeer?: string) => void;
  sendAction: (data: unknown, targetPeer?: string) => void;
  sendChat: (data: unknown) => void;
  sendControl: (data: unknown, targetPeer?: string) => void;
  leave: () => void;
}

type EventKind = 'state' | 'join' | 'act' | 'chat' | 'ctrl';

interface QueuedBroadcast {
  event: EventKind;
  envelope: RealtimeRoomEnvelope;
}

let cachedClientPromise: Promise<SupabaseClient> | null = null;
let cachedConfigKey = '';

function getRealtimeClient(config: SupabaseEnvConfig): Promise<SupabaseClient> {
  const key = `${config.url}|${config.anonKey}`;
  if (cachedClientPromise && cachedConfigKey === key) {
    return cachedClientPromise;
  }
  cachedConfigKey = key;
  cachedClientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(config.url, config.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: 'turnriver-realtime-ephemeral',
      },
      realtime: {
        params: {
          eventsPerSecond: 20,
        },
      },
    })
  );
  return cachedClientPromise;
}

function normalizeTopicCode(roomCode: string): string {
  return roomCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

function extractPkFromPresenceMetas(metas: unknown): string | undefined {
  if (!Array.isArray(metas)) return undefined;
  for (let i = metas.length - 1; i >= 0; i--) {
    const m = metas[i];
    if (m && typeof m === 'object' && typeof (m as Record<string, unknown>).pk === 'string') {
      const pk = ((m as Record<string, unknown>).pk as string).trim();
      if (pk) return pk;
    }
  }
  return undefined;
}

function isRoomEnvelope(value: unknown): value is RealtimeRoomEnvelope {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return typeof obj.from === 'string' && obj.from.length > 0 && 'data' in obj;
}

export function openSupabaseRealtimeTransport(params: {
  roomCode: string;
  selfPeerId: string;
  config: SupabaseEnvConfig;
  hooks: RealtimeFriendsTransportHooks;
  /** Optional isolated client instance (e.g., for multi-peer Node smoke tests). */
  clientOverride?: SupabaseClient;
}): RealtimeFriendsTransport {
  const { roomCode, selfPeerId, config, hooks, clientOverride } = params;
  const topic = `turnriver:room:${normalizeTopicCode(roomCode)}`;

  let disposed = false;
  let subscribed = false;
  let cryptoSession: PeerCryptoSession | null = null;
  let supabaseClient: SupabaseClient | null = null;
  let channel: RealtimeChannel | null = null;

  const knownPeers = new Set<string>();
  const outboundQueue: QueuedBroadcast[] = [];
  // Keep only the latest private cards payload per recipient while waiting for subscription or peer key
  const pendingPrivateCards = new Map<string, unknown>();

  const registerPeerPresence = (peerId: string, metas: unknown) => {
    if (!peerId || peerId === selfPeerId) return;
    const pk = extractPkFromPresenceMetas(metas);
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

  const sendRawBroadcast = (event: string, payload: unknown) => {
    if (disposed || !channel || !subscribed) return;
    void channel
      .send({
        type: 'broadcast',
        event,
        payload,
      })
      .catch(() => {
        // Ignore transient disconnect errors
      });
  };

  const sendOrQueue = (event: EventKind, data: unknown, targetPeer?: string) => {
    if (disposed) return;
    const envelope: RealtimeRoomEnvelope = {
      from: selfPeerId,
      ...(targetPeer ? { to: targetPeer } : {}),
      ...(cryptoSession ? { fromPk: cryptoSession.publicKeySpki } : {}),
      data,
    };
    if (subscribed && channel) {
      sendRawBroadcast(event, envelope);
      return;
    }
    // Keep queue bounded while connecting
    if (outboundQueue.length >= 40) {
      outboundQueue.shift();
    }
    outboundQueue.push({ event, envelope });
  };

  const flushOutboundQueue = () => {
    if (!subscribed || !channel || disposed) return;
    while (outboundQueue.length > 0) {
      const item = outboundQueue.shift();
      if (!item) continue;
      if (cryptoSession && !item.envelope.fromPk) {
        item.envelope.fromPk = cryptoSession.publicKeySpki;
      }
      sendRawBroadcast(item.event, item.envelope);
    }
  };

  const flushPendingPrivateCards = (targetPeer?: string) => {
    if (!subscribed || !channel || !cryptoSession || disposed) return;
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

  void (async () => {
    try {
      const [client, crypto] = await Promise.all([
        clientOverride ? Promise.resolve(clientOverride) : getRealtimeClient(config),
        createPeerCryptoSession(),
      ]);
      if (disposed) return;
      supabaseClient = client;
      cryptoSession = crypto;

      // Ensure a stale channel for the same room is fully removed on rapid Leave -> Retry/Rejoin
      const staleChannels = client
        .getChannels()
        .filter((existing) => existing.topic === `realtime:${topic}`);
      if (staleChannels.length > 0) {
        await Promise.allSettled(staleChannels.map((existing) => client.removeChannel(existing)));
        if (disposed) return;
      }

      const ch = client.channel(topic, {
        config: {
          broadcast: { self: false, ack: false },
          presence: { key: selfPeerId },
          private: false,
        },
      });
      channel = ch;

      const handleEvent = (event: EventKind, cb: (data: unknown, peerId: string) => void) => {
        ch.on('broadcast', { event }, ({ payload }) => {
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
          cb(payload.data, payload.from);
        });
      };

      handleEvent('state', hooks.onState);
      handleEvent('join', hooks.onJoin);
      handleEvent('act', hooks.onAction);
      handleEvent('chat', hooks.onChat);
      handleEvent('ctrl', hooks.onControl);

      ch.on('broadcast', { event: 'cards' }, ({ payload }) => {
        if (disposed || !cryptoSession || !isEncryptedCardEnvelope(payload)) return;
        if (payload.to !== selfPeerId || payload.from === selfPeerId) return;
        void cryptoSession.decryptFromPeer(payload).then((decrypted) => {
          if (disposed || !decrypted) return;
          hooks.onPrivateCards(decrypted.payload, decrypted.from);
        });
      });

      ch.on('presence', { event: 'sync' }, () => {
        if (disposed) return;
        const state = ch.presenceState();
        const activeKeys = new Set<string>();
        for (const [peerId, metas] of Object.entries(state)) {
          if (!peerId || peerId === selfPeerId) continue;
          activeKeys.add(peerId);
          registerPeerPresence(peerId, metas);
        }
        for (const existing of Array.from(knownPeers)) {
          if (!activeKeys.has(existing)) {
            knownPeers.delete(existing);
            // Retain the peer's public key & monotonic seq in cryptoSession so a transient
            // Presence sync blip cannot starve or desync encrypted hole-card delivery.
            hooks.onPeerLeave(existing);
          }
        }
      });

      ch.on('presence', { event: 'join' }, ({ key, newPresences }) => {
        if (disposed) return;
        registerPeerPresence(key, newPresences);
      });

      ch.on('presence', { event: 'leave' }, ({ key }) => {
        if (disposed || !key || key === selfPeerId) return;
        // Double-check presenceState before emitting leave to ignore stale reconciliation diffs
        const state = ch.presenceState();
        if (state[key] && state[key].length > 0) return;
        if (knownPeers.delete(key)) {
          // Retain the peer's public key & monotonic seq in cryptoSession (peerId is ephemeral per connection).
          hooks.onPeerLeave(key);
        }
      });

      ch.subscribe((status, err) => {
        if (disposed) return;
        if (status === 'SUBSCRIBED') {
          subscribed = true;
          void ch
            .track({
              pk: crypto.publicKeySpki,
              joinedAt: Date.now(),
            })
            .catch(() => {
              // Presence track failures still allow broadcast messages with fromPk
            });
          flushOutboundQueue();
          flushPendingPrivateCards();
          hooks.onStatus('connected');
        } else if (status === 'CHANNEL_ERROR') {
          subscribed = false;
          hooks.onStatus('error', err?.message);
        } else if (status === 'TIMED_OUT') {
          subscribed = false;
          hooks.onStatus('timeout', err?.message);
        } else if (status === 'CLOSED') {
          subscribed = false;
        }
      });
    } catch (err) {
      if (disposed) return;
      hooks.onStatus('error', err instanceof Error ? err.message : undefined);
    }
  })();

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
      // Attach our ECDH public key to join payload for zero-wait key exchange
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
      const ch = channel;
      const client = supabaseClient;
      channel = null;
      if (ch && client) {
        void client.removeChannel(ch).catch(() => {});
      }
    },
  };
}
