import type { ArchivedHandRecord } from '../storage/handArchiveDb';
import type { ClubProfileState } from '../store/useClubStore';

export type CloudProviderMode = 'supabase' | 'mock' | 'unconfigured';

export type CloudErrorCode =
  | 'not_configured'
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'already_registered'
  | 'weak_password'
  | 'same_password'
  | 'rate_limited'
  | 'network_error'
  | 'unknown';

export type CloudAuthChangeEvent =
  | 'INITIAL_SESSION'
  | 'SIGNED_IN'
  | 'SIGNED_OUT'
  | 'PASSWORD_RECOVERY'
  | 'TOKEN_REFRESHED'
  | 'USER_UPDATED'
  | 'UNKNOWN';

export interface CloudAuthSession {
  userId: string;
  email: string;
  provider: 'supabase' | 'mock';
  createdAt?: string;
}

export type CloudAuthResult =
  | {
      ok: true;
      session?: CloudAuthSession | null;
      notice: 'signed_in' | 'check_email' | 'reset_sent' | 'password_updated';
    }
  | {
      ok: false;
      code: CloudErrorCode;
      message: string;
    };

export interface ClubProfileSyncEnvelope {
  schemaVersion: 1;
  updatedAt: number;
  profile: ClubProfileState;
}

export interface HandArchiveBatchMeta {
  batchKey: string;
  schemaVersion: 1;
  handCount: number;
  minPlayedAt: number;
  maxPlayedAt: number;
  checksum: string;
  updatedAt?: number;
}

export interface HandArchiveBatch extends HandArchiveBatchMeta {
  hands: ArchivedHandRecord[];
}

export type CloudSyncStatus =
  | 'local_only'
  | 'signed_out'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error';

export interface CloudSyncSummary {
  syncedAt: number;
  handsMergedFromCloud: number;
  handsUploaded: number;
  batchesUploaded: number;
  batchesDeleted: number;
  totalHands: number;
  profilePulled: boolean;
  profilePushed: boolean;
}

export interface CloudSyncMeta {
  autoSync: boolean;
  lastSyncedAt: number | null;
  lastSummary: CloudSyncSummary | null;
  lastUserId: string | null;
}

export interface CloudSyncProvider {
  readonly mode: CloudProviderMode;
  readonly isConfigured: boolean;
  getSession(): Promise<CloudAuthSession | null>;
  onAuthStateChange(
    listener: (session: CloudAuthSession | null, event?: CloudAuthChangeEvent) => void
  ): () => void;
  signInWithPassword(email: string, password: string): Promise<CloudAuthResult>;
  signUpWithPassword(email: string, password: string): Promise<CloudAuthResult>;
  sendMagicLink(email: string): Promise<CloudAuthResult>;
  requestPasswordReset(email: string): Promise<CloudAuthResult>;
  updatePassword(newPassword: string): Promise<CloudAuthResult>;
  signOut(): Promise<void>;
  fetchRemoteProfile(userId: string): Promise<ClubProfileSyncEnvelope | null>;
  upsertRemoteProfile(userId: string, envelope: ClubProfileSyncEnvelope): Promise<void>;
  listRemoteBatchMetas(userId: string): Promise<HandArchiveBatchMeta[]>;
  fetchRemoteBatches(userId: string, batchKeys: string[]): Promise<HandArchiveBatch[]>;
  upsertRemoteBatches(userId: string, batches: HandArchiveBatch[]): Promise<void>;
  deleteRemoteBatches(userId: string, batchKeys: string[]): Promise<void>;
  clearRemoteArchive(userId: string): Promise<void>;
}
