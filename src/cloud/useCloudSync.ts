import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HAND_ARCHIVE_CHANGED_EVENT,
  sharedHandArchiveStore,
  type HandArchiveChangeSource,
  type HandArchiveStore,
} from '../storage/handArchiveDb';
import type { ClubProfileState } from '../store/useClubStore';
import {
  parseAuthCallbackError,
  stripAuthErrorParamsFromUrl,
  type CloudAuthCallbackError,
} from './authCallback';
import {
  CLOUD_MOCK_STORAGE_KEY,
  createMockCloudProvider,
  isLocalhostCloudMockRequested,
} from './mockAdapter';
import { createSupabaseCloudProvider } from './supabaseAdapter';
import {
  loadCloudSyncMeta,
  runCloudSync,
  saveCloudSyncMeta,
} from './syncEngine';
import type {
  CloudAuthResult,
  CloudAuthSession,
  CloudProviderMode,
  CloudSyncMeta,
  CloudSyncProvider,
  CloudSyncStatus,
  CloudSyncSummary,
} from './types';

export interface CloudSyncController {
  isConfigured: boolean;
  providerMode: CloudProviderMode;
  session: CloudAuthSession | null;
  status: CloudSyncStatus;
  autoSync: boolean;
  lastSyncedAt: number | null;
  lastSummary: CloudSyncSummary | null;
  errorMessage: string | null;
  authCallbackError: CloudAuthCallbackError | null;
  passwordRecoveryRequired: boolean;
  setAutoSync: (enabled: boolean) => void;
  signInWithPassword: (email: string, password: string) => Promise<CloudAuthResult>;
  signUpWithPassword: (email: string, password: string) => Promise<CloudAuthResult>;
  sendMagicLink: (email: string) => Promise<CloudAuthResult>;
  requestPasswordReset: (email: string) => Promise<CloudAuthResult>;
  updatePassword: (newPassword: string) => Promise<CloudAuthResult>;
  cancelPasswordRecovery: () => void;
  dismissAuthCallbackError: () => void;
  signOut: () => Promise<void>;
  syncNow: () => Promise<CloudSyncSummary | null>;
  clearCloudArchive: () => Promise<boolean>;
  clearError: () => void;
}

export interface UseCloudSyncOptions {
  profile: ClubProfileState;
  onApplySyncedProfile: (next: ClubProfileState) => void;
  archiveStore?: HandArchiveStore;
  provider?: CloudSyncProvider;
  isOnline?: boolean;
}

const AUTO_SYNC_DEBOUNCE_MS = 4500;

function resolveDefaultCloudProvider(): CloudSyncProvider {
  if (isLocalhostCloudMockRequested()) {
    return createMockCloudProvider({ persistKey: CLOUD_MOCK_STORAGE_KEY });
  }
  return createSupabaseCloudProvider();
}

export function useCloudSync({
  profile,
  onApplySyncedProfile,
  archiveStore = sharedHandArchiveStore,
  provider: providerOverride,
  isOnline = true,
}: UseCloudSyncOptions): CloudSyncController {
  const provider = useMemo(
    () => providerOverride ?? resolveDefaultCloudProvider(),
    [providerOverride]
  );

  const [session, setSession] = useState<CloudAuthSession | null>(null);
  const [meta, setMeta] = useState<CloudSyncMeta>(() => loadCloudSyncMeta());
  const [syncing, setSyncing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [authCallbackError, setAuthCallbackError] = useState<CloudAuthCallbackError | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseAuthCallbackError(window.location.search, window.location.hash);
  });
  const [passwordRecoveryRequired, setPasswordRecoveryRequired] = useState(false);

  const profileRef = useRef(profile);
  profileRef.current = profile;

  const sessionRef = useRef(session);
  sessionRef.current = session;

  const metaRef = useRef(meta);
  metaRef.current = meta;

  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;

  const inFlightRef = useRef(false);
  const queuedSyncRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const suppressProfileAutoSyncRef = useRef(false);
  const lastProfileUpdatedAtRef = useRef<number | undefined>(profile.updatedAt);

  const updateMeta = useCallback((updater: (prev: CloudSyncMeta) => CloudSyncMeta) => {
    setMeta((prev) => {
      const next = updater(prev);
      saveCloudSyncMeta(next);
      return next;
    });
  }, []);

  const syncNow = useCallback(async (): Promise<CloudSyncSummary | null> => {
    const activeSession = sessionRef.current;
    if (!provider.isConfigured || !activeSession) return null;
    if (!isOnlineRef.current) {
      setErrorMessage(null);
      return null;
    }

    if (inFlightRef.current) {
      queuedSyncRef.current = true;
      return null;
    }

    inFlightRef.current = true;
    setSyncing(true);
    setErrorMessage(null);

    try {
      const summary = await runCloudSync({
        provider,
        userId: activeSession.userId,
        localProfile: profileRef.current,
        archiveStore,
        onApplyProfile: (merged) => {
          suppressProfileAutoSyncRef.current = true;
          lastProfileUpdatedAtRef.current = merged.updatedAt;
          onApplySyncedProfile(merged);
        },
      });

      updateMeta((prev) => ({
        ...prev,
        lastSyncedAt: summary.syncedAt,
        lastSummary: summary,
        lastUserId: activeSession.userId,
      }));
      return summary;
    } catch (err) {
      const msg =
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Cloud sync paused. Your progress remains saved on this device.';
      setErrorMessage(msg);
      return null;
    } finally {
      inFlightRef.current = false;
      setSyncing(false);
      if (queuedSyncRef.current) {
        queuedSyncRef.current = false;
        if (sessionRef.current && isOnlineRef.current) {
          void syncNow();
        }
      }
    }
  }, [archiveStore, onApplySyncedProfile, provider, updateMeta]);

  const scheduleAutoSync = useCallback(() => {
    if (!provider.isConfigured || !sessionRef.current || !metaRef.current.autoSync) return;
    if (!isOnlineRef.current) return;
    if (typeof window === 'undefined') return;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void syncNow();
    }, AUTO_SYNC_DEBOUNCE_MS);
  }, [provider.isConfigured, syncNow]);

  // Strip one-time auth callback error params from the address bar so reloads stay clean
  useEffect(() => {
    if (!authCallbackError || typeof window === 'undefined' || !window.history?.replaceState) {
      return;
    }
    const cleaned = stripAuthErrorParamsFromUrl(window.location.href);
    if (cleaned) {
      try {
        window.history.replaceState(window.history.state, '', cleaned);
      } catch {
        // Ignore sandboxed history restrictions
      }
    }
  }, [authCallbackError]);

  // Bootstrap session and subscribe to auth state changes (zero network calls when unconfigured)
  useEffect(() => {
    if (!provider.isConfigured) return;

    let mounted = true;
    const unsubscribe = provider.onAuthStateChange((nextSession, event) => {
      if (!mounted) return;
      const prevId = sessionRef.current?.userId ?? null;
      sessionRef.current = nextSession;
      setSession(nextSession);
      setErrorMessage(null);
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryRequired(true);
        setAuthCallbackError(null);
      } else if (event === 'SIGNED_OUT') {
        setPasswordRecoveryRequired(false);
      } else if (nextSession) {
        setAuthCallbackError(null);
      }
      if (nextSession && nextSession.userId !== prevId && isOnlineRef.current) {
        void syncNow();
      }
    });

    void provider
      .getSession()
      .then((initial) => {
        if (!mounted) return;
        const prevId = sessionRef.current?.userId ?? null;
        sessionRef.current = initial;
        setSession(initial);
        if (initial && initial.userId !== prevId && isOnlineRef.current) {
          void syncNow();
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
      unsubscribe();
      if (debounceTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [provider, syncNow]);

  // Auto-sync when local club profile mutates while signed in
  useEffect(() => {
    if (profile.updatedAt === lastProfileUpdatedAtRef.current) return;
    lastProfileUpdatedAtRef.current = profile.updatedAt;
    if (suppressProfileAutoSyncRef.current) {
      suppressProfileAutoSyncRef.current = false;
      return;
    }
    if (session && meta.autoSync && isOnline) {
      scheduleAutoSync();
    }
  }, [isOnline, meta.autoSync, profile.updatedAt, scheduleAutoSync, session]);

  // Auto-sync when a local hand is archived (Solo or Friends)
  useEffect(() => {
    if (typeof window === 'undefined' || !provider.isConfigured) return;
    const onArchiveChanged = (evt: Event) => {
      const detail = (evt as CustomEvent<{ source?: HandArchiveChangeSource }>).detail;
      if (detail?.source === 'cloud' || detail?.source === 'clear') return;
      scheduleAutoSync();
    };
    window.addEventListener(HAND_ARCHIVE_CHANGED_EVENT, onArchiveChanged);
    return () => window.removeEventListener(HAND_ARCHIVE_CHANGED_EVENT, onArchiveChanged);
  }, [provider.isConfigured, scheduleAutoSync]);

  // Catch-up sync when device comes back online
  useEffect(() => {
    if (isOnline && session && meta.autoSync) {
      scheduleAutoSync();
    }
  }, [isOnline, meta.autoSync, scheduleAutoSync, session]);

  const setAutoSync = useCallback(
    (enabled: boolean) => {
      updateMeta((prev) => ({ ...prev, autoSync: enabled }));
    },
    [updateMeta]
  );

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<CloudAuthResult> => {
      setErrorMessage(null);
      const res = await provider.signInWithPassword(email, password);
      if (res.ok && res.session) {
        sessionRef.current = res.session;
        setSession(res.session);
        await syncNow();
      }
      return res;
    },
    [provider, syncNow]
  );

  const signUpWithPassword = useCallback(
    async (email: string, password: string): Promise<CloudAuthResult> => {
      setErrorMessage(null);
      const res = await provider.signUpWithPassword(email, password);
      if (res.ok && res.session) {
        sessionRef.current = res.session;
        setSession(res.session);
        await syncNow();
      }
      return res;
    },
    [provider, syncNow]
  );

  const sendMagicLink = useCallback(
    async (email: string): Promise<CloudAuthResult> => {
      setErrorMessage(null);
      return provider.sendMagicLink(email);
    },
    [provider]
  );

  const requestPasswordReset = useCallback(
    async (email: string): Promise<CloudAuthResult> => {
      setErrorMessage(null);
      return provider.requestPasswordReset(email);
    },
    [provider]
  );

  const updatePassword = useCallback(
    async (newPassword: string): Promise<CloudAuthResult> => {
      setErrorMessage(null);
      const res = await provider.updatePassword(newPassword);
      if (res.ok) {
        if (res.session) {
          sessionRef.current = res.session;
          setSession(res.session);
        }
        setPasswordRecoveryRequired(false);
        setAuthCallbackError(null);
        if (sessionRef.current && isOnlineRef.current) {
          void syncNow();
        }
      }
      return res;
    },
    [provider, syncNow]
  );

  const cancelPasswordRecovery = useCallback(() => {
    setPasswordRecoveryRequired(false);
  }, []);

  const dismissAuthCallbackError = useCallback(() => {
    setAuthCallbackError(null);
  }, []);

  const signOut = useCallback(async () => {
    if (debounceTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    await provider.signOut();
    sessionRef.current = null;
    setSession(null);
    setPasswordRecoveryRequired(false);
    setErrorMessage(null);
  }, [provider]);

  const clearCloudArchive = useCallback(async (): Promise<boolean> => {
    const activeSession = sessionRef.current;
    if (!provider.isConfigured || !activeSession || !isOnlineRef.current) return false;
    setSyncing(true);
    setErrorMessage(null);
    try {
      await provider.clearRemoteArchive(activeSession.userId);
      updateMeta((prev) => ({
        ...prev,
        lastSyncedAt: Date.now(),
        lastSummary: prev.lastSummary
          ? { ...prev.lastSummary, totalHands: 0, handsMergedFromCloud: 0, handsUploaded: 0 }
          : null,
      }));
      return true;
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Could not clear cloud hand archive.'
      );
      return false;
    } finally {
      setSyncing(false);
    }
  }, [provider, updateMeta]);

  const clearError = useCallback(() => setErrorMessage(null), []);

  const status: CloudSyncStatus = useMemo(() => {
    if (!provider.isConfigured) return 'local_only';
    if (!session) return 'signed_out';
    if (!isOnline) return 'offline';
    if (syncing) return 'syncing';
    if (errorMessage) return 'error';
    return 'synced';
  }, [errorMessage, isOnline, provider.isConfigured, session, syncing]);

  return {
    isConfigured: provider.isConfigured,
    providerMode: provider.mode,
    session,
    status,
    autoSync: meta.autoSync,
    lastSyncedAt: meta.lastSyncedAt,
    lastSummary: meta.lastSummary,
    errorMessage,
    authCallbackError,
    passwordRecoveryRequired,
    setAutoSync,
    signInWithPassword,
    signUpWithPassword,
    sendMagicLink,
    requestPasswordReset,
    updatePassword,
    cancelPasswordRecovery,
    dismissAuthCallbackError,
    signOut,
    syncNow,
    clearCloudArchive,
    clearError,
  };
}
