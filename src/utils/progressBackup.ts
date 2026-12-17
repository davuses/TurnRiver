import {
  sanitizeArchivedHandRecord,
  sharedHandArchiveStore,
  type ArchivedHandRecord,
  type HandArchiveStore,
} from '../storage/handArchiveDb';

export const BACKUP_STORAGE_KEYS = [
  'turnriver_club_v1',
  'feltlab_attempts_v1',
  'feltlab_summary_v1',
  'feltlab_prefs_v1',
  'turnriver_arena_session_v1',
  'turnriver_opponent_notes_v1',
  'turnriver_fundamentals_v1',
  'turnriver_curriculum_v2',
  'turnriver_daily_v1',
  'turnriver_live_table_v1',
] as const;

export interface ProgressBackupPayloadV1 {
  version: 1;
  exportedAt: string;
  entries: Record<string, string>;
}

export interface ProgressBackupPayloadV2 {
  version: 2;
  exportedAt: string;
  entries: Record<string, string>;
  handArchive: ArchivedHandRecord[];
}

export type ProgressBackupPayload = ProgressBackupPayloadV1 | ProgressBackupPayloadV2;

const PREFIX_V1 = 'TR1:';
const PREFIX_V2 = 'TR2:';

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function collectStorageEntries(
  storage: Pick<Storage, 'getItem'> = window.localStorage
): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const key of BACKUP_STORAGE_KEYS) {
    try {
      const val = storage.getItem(key);
      if (typeof val === 'string' && val.length > 0) {
        entries[key] = val;
      }
    } catch {
      // Ignore storage read errors
    }
  }
  return entries;
}

export function buildProgressBackupPayload(
  storage: Pick<Storage, 'getItem'> = window.localStorage
): ProgressBackupPayloadV1 {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    entries: collectStorageEntries(storage),
  };
}

export async function buildFullProgressBackupPayload(
  storage: Pick<Storage, 'getItem'> = window.localStorage,
  archiveStore: HandArchiveStore = sharedHandArchiveStore
): Promise<ProgressBackupPayloadV2> {
  const handArchive = await archiveStore.getAllHands();
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    entries: collectStorageEntries(storage),
    handArchive,
  };
}

export function encodeProgressBackupCode(
  storage: Pick<Storage, 'getItem'> = window.localStorage
): string {
  const payload = buildProgressBackupPayload(storage);
  return PREFIX_V1 + utf8ToBase64(JSON.stringify(payload));
}

export async function exportFullBackupJson(
  storage: Pick<Storage, 'getItem'> = window.localStorage,
  archiveStore: HandArchiveStore = sharedHandArchiveStore
): Promise<string> {
  const payload = await buildFullProgressBackupPayload(storage, archiveStore);
  return JSON.stringify(payload, null, 2);
}

export async function encodeFullBackupCode(
  storage: Pick<Storage, 'getItem'> = window.localStorage,
  archiveStore: HandArchiveStore = sharedHandArchiveStore
): Promise<string> {
  const payload = await buildFullProgressBackupPayload(storage, archiveStore);
  return PREFIX_V2 + utf8ToBase64(JSON.stringify(payload));
}

export function parseProgressBackup(raw: string): ProgressBackupPayload {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Empty backup code');
  }
  let jsonText = trimmed;
  if (trimmed.startsWith(PREFIX_V2)) {
    jsonText = base64ToUtf8(trimmed.slice(PREFIX_V2.length));
  } else if (trimmed.startsWith(PREFIX_V1)) {
    jsonText = base64ToUtf8(trimmed.slice(PREFIX_V1.length));
  }

  const parsed = JSON.parse(jsonText) as {
    version?: unknown;
    exportedAt?: unknown;
    entries?: unknown;
    handArchive?: unknown;
  } | null;
  if (
    !parsed ||
    (parsed.version !== 1 && parsed.version !== 2) ||
    typeof parsed.entries !== 'object' ||
    parsed.entries === null
  ) {
    throw new Error('Invalid TurnRiver backup format');
  }

  const allowed = new Set<string>(BACKUP_STORAGE_KEYS);
  const cleanEntries: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed.entries as Record<string, unknown>)) {
    if (allowed.has(k) && typeof v === 'string') {
      // Validate each stored entry is valid JSON
      JSON.parse(v);
      cleanEntries[k] = v;
    }
  }

  const exportedAt =
    typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString();

  if (parsed.version === 2) {
    const cleanHands: ArchivedHandRecord[] = [];
    if (Array.isArray(parsed.handArchive)) {
      for (const item of parsed.handArchive) {
        const sanitized = sanitizeArchivedHandRecord(item);
        if (sanitized) cleanHands.push(sanitized);
      }
    }
    return {
      version: 2,
      exportedAt,
      entries: cleanEntries,
      handArchive: cleanHands,
    };
  }

  return {
    version: 1,
    exportedAt,
    entries: cleanEntries,
  };
}

export function restoreProgressBackup(
  raw: string,
  storage: Pick<Storage, 'setItem'> = window.localStorage
): { restoredKeys: string[] } {
  const payload = parseProgressBackup(raw);
  const restoredKeys: string[] = [];
  for (const [k, v] of Object.entries(payload.entries)) {
    storage.setItem(k, v);
    restoredKeys.push(k);
  }
  return { restoredKeys };
}

export async function restoreFullProgressBackup(
  raw: string,
  storage: Pick<Storage, 'setItem'> = window.localStorage,
  archiveStore: HandArchiveStore = sharedHandArchiveStore,
  options?: { replaceHands?: boolean }
): Promise<{ restoredKeys: string[]; importedHands: number; totalHands: number }> {
  const payload = parseProgressBackup(raw);
  const restoredKeys: string[] = [];
  for (const [k, v] of Object.entries(payload.entries)) {
    storage.setItem(k, v);
    restoredKeys.push(k);
  }

  if (payload.version === 2) {
    const result = await archiveStore.importHands(payload.handArchive, {
      replace: options?.replaceHands,
    });
    return {
      restoredKeys,
      importedHands: result.imported,
      totalHands: result.total,
    };
  }

  const totalHands = await archiveStore.getHandCount();
  return {
    restoredKeys,
    importedHands: 0,
    totalHands,
  };
}
