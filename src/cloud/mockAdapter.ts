import { sanitizeArchivedHandRecord, type ArchivedHandRecord } from '../storage/handArchiveDb';
import { sanitizeClubProfile } from '../store/useClubStore';
import { partitionHandsIntoBatches } from './syncEngine';
import type {
  CloudAuthChangeEvent,
  CloudAuthResult,
  CloudAuthSession,
  CloudSyncProvider,
  ClubProfileSyncEnvelope,
  HandArchiveBatch,
  HandArchiveBatchMeta,
} from './types';

export const CLOUD_MOCK_STORAGE_KEY = 'turnriver_cloud_mock_v1';

export interface MockCloudSeed {
  session?: CloudAuthSession | null;
  profiles?: Record<string, ClubProfileSyncEnvelope>;
  batches?: Record<string, HandArchiveBatch[]>;
  handsByUser?: Record<string, ArchivedHandRecord[]>;
}

interface PersistedMockState {
  session: CloudAuthSession | null;
  passwordsByEmail: Record<string, string>;
  profiles: Record<string, ClubProfileSyncEnvelope>;
  batches: Record<string, Record<string, HandArchiveBatch>>;
}

function userIdForEmail(email: string): string {
  return `mock-${email.trim().toLowerCase()}`;
}

export function isLocalhostCloudMockRequested(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  if (!isLocal) return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('cloudMock') === '1') return true;
  return Boolean(
    (window as unknown as { __TURNRIVER_CLOUD_MOCK__?: unknown }).__TURNRIVER_CLOUD_MOCK__
  );
}

function isLocalhostAuthRecoveryRequested(): boolean {
  if (typeof window === 'undefined') return false;
  if (!isLocalhostCloudMockRequested()) return false;
  return new URLSearchParams(window.location.search).get('authRecovery') === '1';
}

/**
 * Deterministic mock cloud provider for Node unit tests and localhost Playwright E2E gates.
 * Supports optional localStorage persistence so cross-reload auth & sync flows are testable end-to-end.
 */
export function createMockCloudProvider(options?: {
  persistKey?: string | null;
  seed?: MockCloudSeed;
  failNextSync?: boolean;
}): CloudSyncProvider & {
  getStateSnapshot(): PersistedMockState;
  setFailNextSync(fail: boolean): void;
} {
  const persistKey = options?.persistKey ?? null;
  let failNextSync = Boolean(options?.failNextSync);
  const listeners = new Set<
    (session: CloudAuthSession | null, event?: CloudAuthChangeEvent) => void
  >();

  const loadInitial = (): PersistedMockState => {
    if (persistKey && typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(persistKey);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedMockState>;
          if (parsed && typeof parsed === 'object') {
            return {
              session: parsed.session ?? null,
              passwordsByEmail: parsed.passwordsByEmail ?? {},
              profiles: parsed.profiles ?? {},
              batches: parsed.batches ?? {},
            };
          }
        }
      } catch {
        // Fall through to seed
      }
    }

    const seed = options?.seed;
    const batches: Record<string, Record<string, HandArchiveBatch>> = {};
    if (seed?.batches) {
      for (const [uid, list] of Object.entries(seed.batches)) {
        batches[uid] = {};
        for (const b of list) {
          batches[uid][b.batchKey] = b;
        }
      }
    }
    if (seed?.handsByUser) {
      for (const [uid, hands] of Object.entries(seed.handsByUser)) {
        const partitioned = partitionHandsIntoBatches(hands);
        batches[uid] = {};
        for (const b of partitioned) {
          batches[uid][b.batchKey] = b;
        }
      }
    }

    return {
      session: seed?.session ?? null,
      passwordsByEmail: {},
      profiles: seed?.profiles ? { ...seed.profiles } : {},
      batches,
    };
  };

  const state: PersistedMockState = loadInitial();

  const persist = () => {
    if (!persistKey || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(persistKey, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  };

  const emitAuth = (next: CloudAuthSession | null, event: CloudAuthChangeEvent) => {
    state.session = next;
    persist();
    for (const fn of listeners) {
      fn(next, event);
    }
  };

  const checkFail = () => {
    if (failNextSync) {
      failNextSync = false;
      throw new Error('Simulated cloud network failure');
    }
  };

  return {
    mode: 'mock',
    isConfigured: true,

    getStateSnapshot() {
      return state;
    },

    setFailNextSync(fail: boolean) {
      failNextSync = fail;
    },

    async getSession() {
      return state.session;
    },

    onAuthStateChange(listener) {
      listeners.add(listener);
      if (isLocalhostAuthRecoveryRequested()) {
        const recoveryEmail =
          state.session?.email ?? Object.keys(state.passwordsByEmail)[0] ?? 'player@turnriver.app';
        const recoverySession: CloudAuthSession = state.session ?? {
          userId: userIdForEmail(recoveryEmail),
          email: recoveryEmail,
          provider: 'mock',
          createdAt: new Date().toISOString(),
        };
        state.session = recoverySession;
        persist();
        queueMicrotask(() => {
          if (listeners.has(listener)) {
            listener(recoverySession, 'PASSWORD_RECOVERY');
          }
        });
      }
      return () => {
        listeners.delete(listener);
      };
    },

    async signInWithPassword(email: string, password: string): Promise<CloudAuthResult> {
      const normalized = email.trim().toLowerCase();
      if (!normalized || !normalized.includes('@')) {
        return { ok: false, code: 'invalid_credentials', message: 'Enter a valid email address.' };
      }
      if (password.length < 6) {
        return { ok: false, code: 'weak_password', message: 'Password must be at least 6 characters.' };
      }
      const existingPw = state.passwordsByEmail[normalized];
      if (existingPw && existingPw !== password) {
        return { ok: false, code: 'invalid_credentials', message: 'Incorrect email or password.' };
      }
      state.passwordsByEmail[normalized] = password;
      const session: CloudAuthSession = {
        userId: userIdForEmail(normalized),
        email: normalized,
        provider: 'mock',
        createdAt: new Date().toISOString(),
      };
      emitAuth(session, 'SIGNED_IN');
      return { ok: true, session, notice: 'signed_in' };
    },

    async signUpWithPassword(email: string, password: string): Promise<CloudAuthResult> {
      const normalized = email.trim().toLowerCase();
      if (!normalized || !normalized.includes('@')) {
        return { ok: false, code: 'invalid_credentials', message: 'Enter a valid email address.' };
      }
      if (password.length < 6) {
        return { ok: false, code: 'weak_password', message: 'Password must be at least 6 characters.' };
      }
      state.passwordsByEmail[normalized] = password;
      const session: CloudAuthSession = {
        userId: userIdForEmail(normalized),
        email: normalized,
        provider: 'mock',
        createdAt: new Date().toISOString(),
      };
      emitAuth(session, 'SIGNED_IN');
      return { ok: true, session, notice: 'signed_in' };
    },

    async sendMagicLink(email: string): Promise<CloudAuthResult> {
      const normalized = email.trim().toLowerCase();
      if (!normalized || !normalized.includes('@')) {
        return { ok: false, code: 'invalid_credentials', message: 'Enter a valid email address.' };
      }
      return { ok: true, session: null, notice: 'check_email' };
    },

    async requestPasswordReset(email: string): Promise<CloudAuthResult> {
      const normalized = email.trim().toLowerCase();
      if (!normalized || !normalized.includes('@')) {
        return { ok: false, code: 'invalid_credentials', message: 'Enter a valid email address.' };
      }
      return { ok: true, session: null, notice: 'reset_sent' };
    },

    async updatePassword(newPassword: string): Promise<CloudAuthResult> {
      if (newPassword.length < 6) {
        return {
          ok: false,
          code: 'weak_password',
          message: 'Please choose a password with at least 6 characters.',
        };
      }
      if (!state.session) {
        return {
          ok: false,
          code: 'invalid_credentials',
          message: 'Open the password reset link from your email first.',
        };
      }
      const normalized = state.session.email.trim().toLowerCase();
      if (state.passwordsByEmail[normalized] === newPassword) {
        return {
          ok: false,
          code: 'same_password',
          message: 'Please choose a new password that is different from your current one.',
        };
      }
      state.passwordsByEmail[normalized] = newPassword;
      persist();
      emitAuth(state.session, 'USER_UPDATED');
      return { ok: true, session: state.session, notice: 'password_updated' };
    },

    async signOut() {
      emitAuth(null, 'SIGNED_OUT');
    },

    async fetchRemoteProfile(userId: string) {
      checkFail();
      const row = state.profiles[userId];
      if (!row) return null;
      return {
        schemaVersion: 1,
        updatedAt: row.updatedAt,
        profile: sanitizeClubProfile(row.profile),
      };
    },

    async upsertRemoteProfile(userId: string, envelope: ClubProfileSyncEnvelope) {
      checkFail();
      state.profiles[userId] = {
        schemaVersion: 1,
        updatedAt: envelope.updatedAt,
        profile: sanitizeClubProfile(envelope.profile),
      };
      persist();
    },

    async listRemoteBatchMetas(userId: string): Promise<HandArchiveBatchMeta[]> {
      checkFail();
      const map = state.batches[userId] ?? {};
      return Object.values(map).map((b) => ({
        batchKey: b.batchKey,
        schemaVersion: 1,
        handCount: b.handCount,
        minPlayedAt: b.minPlayedAt,
        maxPlayedAt: b.maxPlayedAt,
        checksum: b.checksum,
        updatedAt: b.updatedAt,
      }));
    },

    async fetchRemoteBatches(userId: string, batchKeys: string[]): Promise<HandArchiveBatch[]> {
      checkFail();
      const map = state.batches[userId] ?? {};
      const out: HandArchiveBatch[] = [];
      for (const key of batchKeys) {
        const b = map[key];
        if (!b) continue;
        const cleanHands = b.hands
          .map((h) => sanitizeArchivedHandRecord(h))
          .filter((h): h is ArchivedHandRecord => h !== null);
        out.push({
          ...b,
          handCount: cleanHands.length,
          hands: cleanHands,
        });
      }
      return out;
    },

    async upsertRemoteBatches(userId: string, batches: HandArchiveBatch[]) {
      checkFail();
      if (!state.batches[userId]) state.batches[userId] = {};
      for (const b of batches) {
        state.batches[userId][b.batchKey] = {
          ...b,
          updatedAt: Date.now(),
        };
      }
      persist();
    },

    async deleteRemoteBatches(userId: string, batchKeys: string[]) {
      checkFail();
      const map = state.batches[userId];
      if (!map) return;
      for (const key of batchKeys) {
        delete map[key];
      }
      persist();
    },

    async clearRemoteArchive(userId: string) {
      checkFail();
      state.batches[userId] = {};
      persist();
    },
  };
}
