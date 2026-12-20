import type { SupabaseClient, Session } from '@supabase/supabase-js';
import { sanitizeArchivedHandRecord, type ArchivedHandRecord } from '../storage/handArchiveDb';
import { sanitizeClubProfile } from '../store/useClubStore';
import type {
  CloudAuthChangeEvent,
  CloudAuthResult,
  CloudAuthSession,
  CloudErrorCode,
  CloudSyncProvider,
  ClubProfileSyncEnvelope,
  HandArchiveBatch,
  HandArchiveBatchMeta,
} from './types';

export interface SupabaseEnvConfig {
  url: string;
  anonKey: string;
}

export function readSupabaseEnvConfig(): SupabaseEnvConfig | null {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const url = (metaEnv?.VITE_SUPABASE_URL ?? '').trim();
    const anonKey = (
      metaEnv?.VITE_SUPABASE_PUBLISHABLE_KEY ??
      metaEnv?.VITE_SUPABASE_ANON_KEY ??
      ''
    ).trim();
    if (!url || !anonKey) return null;
    if (!/^https?:\/\//i.test(url)) return null;
    return { url, anonKey };
  } catch {
    return null;
  }
}

function mapSupabaseSession(session: Session | null): CloudAuthSession | null {
  if (!session?.user?.id || !session.user.email) return null;
  return {
    userId: session.user.id,
    email: session.user.email,
    provider: 'supabase',
    createdAt: session.user.created_at,
  };
}

function mapSupabaseAuthEvent(event: string): CloudAuthChangeEvent {
  if (
    event === 'INITIAL_SESSION' ||
    event === 'SIGNED_IN' ||
    event === 'SIGNED_OUT' ||
    event === 'PASSWORD_RECOVERY' ||
    event === 'TOKEN_REFRESHED' ||
    event === 'USER_UPDATED'
  ) {
    return event;
  }
  return 'UNKNOWN';
}

function mapSupabaseError(err: { message?: string; status?: number } | null | undefined): {
  code: CloudErrorCode;
  message: string;
} {
  const raw = (err?.message ?? '').trim();
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return { code: 'invalid_credentials', message: 'Incorrect email or password.' };
  }
  if (lower.includes('email not confirmed')) {
    return {
      code: 'email_not_confirmed',
      message: 'Please confirm your email link before signing in.',
    };
  }
  if (lower.includes('already registered') || lower.includes('user already exists')) {
    return {
      code: 'already_registered',
      message: 'An account with this email already exists. Try signing in instead.',
    };
  }
  if (lower.includes('different from the old password') || lower.includes('same password')) {
    return {
      code: 'same_password',
      message: 'Please choose a new password that is different from your current one.',
    };
  }
  if (lower.includes('password') && (lower.includes('6') || lower.includes('weak') || lower.includes('short'))) {
    return {
      code: 'weak_password',
      message: 'Please choose a password with at least 6 characters.',
    };
  }
  if (err?.status === 429 || lower.includes('rate limit') || lower.includes('too many')) {
    return {
      code: 'rate_limited',
      message: 'Too many attempts. Wait a minute and try again.',
    };
  }
  if (lower.includes('fetch') || lower.includes('network') || lower.includes('offline')) {
    return {
      code: 'network_error',
      message: 'Unable to reach the cloud right now. Your progress stays safely saved on this device.',
    };
  }
  return {
    code: 'unknown',
    message: raw || 'Something went wrong while connecting to cloud sync.',
  };
}

function getRedirectUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return `${window.location.origin}${window.location.pathname}`;
}

function hasPersistedSupabaseAuthHint(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const search = window.location.search;
    const hash = window.location.hash;
    if (
      /[?&](code|token_hash|type|access_token)=/i.test(search) ||
      /(access_token|refresh_token|type=recovery|error_code)=/i.test(hash)
    ) {
      return true;
    }
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('sb-') && k.includes('auth-token')) {
        return true;
      }
    }
  } catch {
    return true;
  }
  return false;
}

export function createSupabaseCloudProvider(
  configOverride?: SupabaseEnvConfig | null
): CloudSyncProvider {
  const config = configOverride === undefined ? readSupabaseEnvConfig() : configOverride;

  if (!config) {
    return {
      mode: 'unconfigured',
      isConfigured: false,
      async getSession() {
        return null;
      },
      onAuthStateChange() {
        return () => {};
      },
      async signInWithPassword() {
        return {
          ok: false,
          code: 'not_configured',
          message: 'Cloud sync is not configured in this deployment.',
        };
      },
      async signUpWithPassword() {
        return {
          ok: false,
          code: 'not_configured',
          message: 'Cloud sync is not configured in this deployment.',
        };
      },
      async sendMagicLink() {
        return {
          ok: false,
          code: 'not_configured',
          message: 'Cloud sync is not configured in this deployment.',
        };
      },
      async requestPasswordReset() {
        return {
          ok: false,
          code: 'not_configured',
          message: 'Cloud sync is not configured in this deployment.',
        };
      },
      async updatePassword() {
        return {
          ok: false,
          code: 'not_configured',
          message: 'Cloud sync is not configured in this deployment.',
        };
      },
      async signOut() {},
      async fetchRemoteProfile() {
        return null;
      },
      async upsertRemoteProfile() {},
      async listRemoteBatchMetas() {
        return [];
      },
      async fetchRemoteBatches() {
        return [];
      },
      async upsertRemoteBatches() {},
      async deleteRemoteBatches() {},
      async clearRemoteArchive() {},
    };
  }

  let clientPromise: Promise<SupabaseClient> | null = null;
  const authListeners = new Set<
    (session: CloudAuthSession | null, event?: CloudAuthChangeEvent) => void
  >();
  let authSubscriptionAttached = false;

  const getClient = (): Promise<SupabaseClient> => {
    if (!clientPromise) {
      clientPromise = import('@supabase/supabase-js').then(({ createClient }) => {
        const client = createClient(config.url, config.anonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
            flowType: 'pkce',
          },
        });
        if (!authSubscriptionAttached) {
          authSubscriptionAttached = true;
          client.auth.onAuthStateChange((event, session) => {
            const mappedSession = mapSupabaseSession(session);
            const mappedEvent = mapSupabaseAuthEvent(event);
            for (const fn of authListeners) {
              fn(mappedSession, mappedEvent);
            }
          });
        }
        return client;
      });
    }
    return clientPromise;
  };

  return {
    mode: 'supabase',
    isConfigured: true,

    async getSession(): Promise<CloudAuthSession | null> {
      if (!clientPromise && !hasPersistedSupabaseAuthHint()) {
        return null;
      }
      try {
        const client = await getClient();
        const { data, error } = await client.auth.getSession();
        if (error) return null;
        return mapSupabaseSession(data.session);
      } catch {
        return null;
      }
    },

    onAuthStateChange(
      listener: (session: CloudAuthSession | null, event?: CloudAuthChangeEvent) => void
    ): () => void {
      authListeners.add(listener);
      if (clientPromise || hasPersistedSupabaseAuthHint()) {
        void getClient().catch(() => {});
      }
      return () => {
        authListeners.delete(listener);
      };
    },

    async signInWithPassword(email: string, password: string): Promise<CloudAuthResult> {
      try {
        const client = await getClient();
        const { data, error } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          const mapped = mapSupabaseError(error);
          return { ok: false, ...mapped };
        }
        return {
          ok: true,
          session: mapSupabaseSession(data.session),
          notice: 'signed_in',
        };
      } catch (err) {
        const mapped = mapSupabaseError(err as { message?: string });
        return { ok: false, ...mapped };
      }
    },

    async signUpWithPassword(email: string, password: string): Promise<CloudAuthResult> {
      try {
        const client = await getClient();
        const { data, error } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: getRedirectUrl(),
          },
        });
        if (error) {
          const mapped = mapSupabaseError(error);
          return { ok: false, ...mapped };
        }
        const session = mapSupabaseSession(data.session);
        return {
          ok: true,
          session,
          notice: session ? 'signed_in' : 'check_email',
        };
      } catch (err) {
        const mapped = mapSupabaseError(err as { message?: string });
        return { ok: false, ...mapped };
      }
    },

    async sendMagicLink(email: string): Promise<CloudAuthResult> {
      try {
        const client = await getClient();
        const { error } = await client.auth.signInWithOtp({
          email: email.trim(),
          options: {
            emailRedirectTo: getRedirectUrl(),
          },
        });
        if (error) {
          const mapped = mapSupabaseError(error);
          return { ok: false, ...mapped };
        }
        return {
          ok: true,
          session: null,
          notice: 'check_email',
        };
      } catch (err) {
        const mapped = mapSupabaseError(err as { message?: string });
        return { ok: false, ...mapped };
      }
    },

    async requestPasswordReset(email: string): Promise<CloudAuthResult> {
      try {
        const client = await getClient();
        const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: getRedirectUrl(),
        });
        if (error) {
          const mapped = mapSupabaseError(error);
          return { ok: false, ...mapped };
        }
        return {
          ok: true,
          session: null,
          notice: 'reset_sent',
        };
      } catch (err) {
        const mapped = mapSupabaseError(err as { message?: string });
        return { ok: false, ...mapped };
      }
    },

    async updatePassword(newPassword: string): Promise<CloudAuthResult> {
      try {
        const client = await getClient();
        const { error } = await client.auth.updateUser({
          password: newPassword,
        });
        if (error) {
          const mapped = mapSupabaseError(error);
          return { ok: false, ...mapped };
        }
        const { data: sessionData } = await client.auth.getSession();
        return {
          ok: true,
          session: mapSupabaseSession(sessionData.session),
          notice: 'password_updated',
        };
      } catch (err) {
        const mapped = mapSupabaseError(err as { message?: string });
        return { ok: false, ...mapped };
      }
    },

    async signOut(): Promise<void> {
      try {
        const client = await getClient();
        await client.auth.signOut();
      } catch {
        // Best-effort sign-out
      }
    },

    async fetchRemoteProfile(userId: string): Promise<ClubProfileSyncEnvelope | null> {
      const client = await getClient();
      const { data, error } = await client
        .from('club_profiles')
        .select('schema_version, profile_json, profile_updated_at')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw new Error(error.message);
      if (!data) return null;

      return {
        schemaVersion: 1,
        updatedAt:
          typeof data.profile_updated_at === 'number' && Number.isFinite(data.profile_updated_at)
            ? data.profile_updated_at
            : 0,
        profile: sanitizeClubProfile(data.profile_json),
      };
    },

    async upsertRemoteProfile(userId: string, envelope: ClubProfileSyncEnvelope): Promise<void> {
      const client = await getClient();
      const { error } = await client.from('club_profiles').upsert(
        {
          user_id: userId,
          schema_version: 1,
          profile_json: sanitizeClubProfile(envelope.profile),
          profile_updated_at: Math.max(0, Math.round(envelope.updatedAt)),
        },
        { onConflict: 'user_id' }
      );
      if (error) throw new Error(error.message);
    },

    async listRemoteBatchMetas(userId: string): Promise<HandArchiveBatchMeta[]> {
      const client = await getClient();
      const { data, error } = await client
        .from('hand_archive_batches')
        .select('batch_key, schema_version, hand_count, min_played_at, max_played_at, checksum, updated_at')
        .eq('user_id', userId);

      if (error) throw new Error(error.message);
      if (!Array.isArray(data)) return [];

      return data.map((row) => ({
        batchKey: String(row.batch_key),
        schemaVersion: 1,
        handCount: Number(row.hand_count) || 0,
        minPlayedAt: Number(row.min_played_at) || 0,
        maxPlayedAt: Number(row.max_played_at) || 0,
        checksum: String(row.checksum ?? ''),
        updatedAt: row.updated_at ? Date.parse(String(row.updated_at)) : undefined,
      }));
    },

    async fetchRemoteBatches(userId: string, batchKeys: string[]): Promise<HandArchiveBatch[]> {
      if (batchKeys.length === 0) return [];
      const client = await getClient();
      const results: HandArchiveBatch[] = [];

      // Query in slices of 12 batch keys to keep PostgREST responses snappy
      for (let i = 0; i < batchKeys.length; i += 12) {
        const chunk = batchKeys.slice(i, i + 12);
        const { data, error } = await client
          .from('hand_archive_batches')
          .select('batch_key, schema_version, hand_count, min_played_at, max_played_at, checksum, hands_json')
          .eq('user_id', userId)
          .in('batch_key', chunk);

        if (error) throw new Error(error.message);
        for (const row of data ?? []) {
          const cleanHands: ArchivedHandRecord[] = [];
          if (Array.isArray(row.hands_json)) {
            for (const item of row.hands_json) {
              const sanitized = sanitizeArchivedHandRecord(item);
              if (sanitized) cleanHands.push(sanitized);
            }
          }
          results.push({
            batchKey: String(row.batch_key),
            schemaVersion: 1,
            handCount: cleanHands.length,
            minPlayedAt: Number(row.min_played_at) || 0,
            maxPlayedAt: Number(row.max_played_at) || 0,
            checksum: String(row.checksum ?? ''),
            hands: cleanHands,
          });
        }
      }

      return results;
    },

    async upsertRemoteBatches(userId: string, batches: HandArchiveBatch[]): Promise<void> {
      if (batches.length === 0) return;
      const client = await getClient();
      for (let i = 0; i < batches.length; i += 5) {
        const chunk = batches.slice(i, i + 5).map((b) => ({
          user_id: userId,
          batch_key: b.batchKey,
          schema_version: 1,
          hand_count: b.handCount,
          min_played_at: b.minPlayedAt,
          max_played_at: b.maxPlayedAt,
          checksum: b.checksum,
          hands_json: b.hands,
        }));
        const { error } = await client
          .from('hand_archive_batches')
          .upsert(chunk, { onConflict: 'user_id,batch_key' });
        if (error) throw new Error(error.message);
      }
    },

    async deleteRemoteBatches(userId: string, batchKeys: string[]): Promise<void> {
      if (batchKeys.length === 0) return;
      const client = await getClient();
      const { error } = await client
        .from('hand_archive_batches')
        .delete()
        .eq('user_id', userId)
        .in('batch_key', batchKeys);
      if (error) throw new Error(error.message);
    },

    async clearRemoteArchive(userId: string): Promise<void> {
      const client = await getClient();
      const { error } = await client
        .from('hand_archive_batches')
        .delete()
        .eq('user_id', userId);
      if (error) throw new Error(error.message);
    },
  };
}
