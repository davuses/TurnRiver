/**
 * Ephemeral end-to-end encryption for private hole cards sent over
 * Supabase Realtime Broadcast (which fans messages out to all channel peers).
 *
 * Uses WebCrypto ECDH (P-256) key exchange + AES-GCM (256-bit) per session.
 * Private keys are non-extractable and live only in tab memory.
 */

export interface EncryptedCardEnvelope {
  v: 1;
  to: string;
  from: string;
  fromPk: string;
  seq: number;
  iv: string;
  ct: string;
}

export interface PeerCryptoSession {
  readonly publicKeySpki: string;
  setPeerPublicKey: (peerId: string, spkiBase64Url: string) => void;
  hasPeerPublicKey: (peerId: string) => boolean;
  removePeer: (peerId: string) => void;
  encryptForPeer: (
    fromPeerId: string,
    targetPeerId: string,
    payload: unknown
  ) => Promise<EncryptedCardEnvelope>;
  decryptFromPeer: <T>(
    envelope: EncryptedCardEnvelope
  ) => Promise<{ payload: T; from: string; seq: number } | null>;
}

const ECDH_PARAMS: EcKeyGenParams = { name: 'ECDH', namedCurve: 'P-256' };
const AES_KEY_PARAMS: AesKeyGenParams = { name: 'AES-GCM', length: 256 };
const IV_LENGTH_BYTES = 12;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getSubtleCrypto(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c?.subtle) {
    throw new Error('WebCrypto subtle API is unavailable in this environment.');
  }
  return c.subtle;
}

export function isEncryptedCardEnvelope(value: unknown): value is EncryptedCardEnvelope {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    obj.v === 1 &&
    typeof obj.to === 'string' &&
    obj.to.length > 0 &&
    typeof obj.from === 'string' &&
    obj.from.length > 0 &&
    typeof obj.fromPk === 'string' &&
    obj.fromPk.length > 0 &&
    typeof obj.seq === 'number' &&
    Number.isFinite(obj.seq) &&
    typeof obj.iv === 'string' &&
    obj.iv.length > 0 &&
    typeof obj.ct === 'string' &&
    obj.ct.length > 0
  );
}

export async function createPeerCryptoSession(): Promise<PeerCryptoSession> {
  const subtle = getSubtleCrypto();
  const keyPair = await subtle.generateKey(ECDH_PARAMS, false, ['deriveKey']);
  const spkiBuffer = await subtle.exportKey('spki', keyPair.publicKey);
  const publicKeySpki = bytesToBase64Url(new Uint8Array(spkiBuffer));

  const peerPublicKeys = new Map<string, string>();
  const derivedKeyCache = new Map<string, { pk: string; keyPromise: Promise<CryptoKey> }>();
  const outboundSeq = new Map<string, number>();
  const lastInboundSeq = new Map<string, number>();

  const deriveAesKeyForPublicKey = (spki: string): Promise<CryptoKey> => {
    return (async () => {
      const peerKey = await subtle.importKey(
        'spki',
        base64UrlToBytes(spki),
        ECDH_PARAMS,
        false,
        []
      );
      return subtle.deriveKey(
        { name: 'ECDH', public: peerKey },
        keyPair.privateKey,
        AES_KEY_PARAMS,
        false,
        ['encrypt', 'decrypt']
      );
    })();
  };

  const getAesKey = (peerId: string, spkiOverride?: string): Promise<CryptoKey> => {
    const spki = spkiOverride ?? peerPublicKeys.get(peerId);
    if (!spki) {
      return Promise.reject(new Error(`Missing ECDH public key for peer ${peerId}`));
    }
    const cached = derivedKeyCache.get(peerId);
    if (cached && cached.pk === spki) {
      return cached.keyPromise;
    }
    peerPublicKeys.set(peerId, spki);
    const keyPromise = deriveAesKeyForPublicKey(spki);
    derivedKeyCache.set(peerId, { pk: spki, keyPromise });
    void keyPromise.catch(() => {
      const cur = derivedKeyCache.get(peerId);
      if (cur?.keyPromise === keyPromise) {
        derivedKeyCache.delete(peerId);
      }
    });
    return keyPromise;
  };

  return {
    publicKeySpki,

    setPeerPublicKey(peerId, spkiBase64Url) {
      if (!peerId || !spkiBase64Url) return;
      const existing = peerPublicKeys.get(peerId);
      if (existing === spkiBase64Url) return;
      peerPublicKeys.set(peerId, spkiBase64Url);
      derivedKeyCache.delete(peerId);
      lastInboundSeq.delete(peerId);
    },

    hasPeerPublicKey(peerId) {
      return peerPublicKeys.has(peerId);
    },

    removePeer(peerId) {
      // Keep outboundSeq & lastInboundSeq monotonic for the lifetime of this session so a
      // transient Presence reconnect for the same peerId can never reset seq back to 1
      // and cause the receiver to drop newer hole-card packets as stale.
      peerPublicKeys.delete(peerId);
      derivedKeyCache.delete(peerId);
    },

    async encryptForPeer(fromPeerId, targetPeerId, payload) {
      const seq = (outboundSeq.get(targetPeerId) ?? 0) + 1;
      outboundSeq.set(targetPeerId, seq);
      const aesKey = await getAesKey(targetPeerId);
      const ivBuffer = new ArrayBuffer(IV_LENGTH_BYTES);
      const iv = new Uint8Array(ivBuffer);
      globalThis.crypto.getRandomValues(iv);
      const plaintext = textEncoder.encode(JSON.stringify(payload));
      const cipherBuffer = await subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, plaintext);
      return {
        v: 1,
        to: targetPeerId,
        from: fromPeerId,
        fromPk: publicKeySpki,
        seq,
        iv: bytesToBase64Url(iv),
        ct: bytesToBase64Url(new Uint8Array(cipherBuffer)),
      };
    },

    async decryptFromPeer<T>(envelope: EncryptedCardEnvelope) {
      try {
        const knownPk = peerPublicKeys.get(envelope.from);
        const pkToUse = knownPk ?? envelope.fromPk;
        const aesKey = await getAesKey(envelope.from, pkToUse);
        const iv = base64UrlToBytes(envelope.iv);
        const ct = base64UrlToBytes(envelope.ct);
        const plainBuffer = await subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ct);
        const parsed = JSON.parse(textDecoder.decode(plainBuffer)) as T;
        const prevSeq = lastInboundSeq.get(envelope.from) ?? 0;
        if (envelope.seq <= prevSeq) {
          return null;
        }
        lastInboundSeq.set(envelope.from, envelope.seq);
        return { payload: parsed, from: envelope.from, seq: envelope.seq };
      } catch {
        return null;
      }
    },
  };
}
