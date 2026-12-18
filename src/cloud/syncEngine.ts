import {
  MAX_ARCHIVED_HANDS,
  sanitizeArchivedHandRecord,
  type ArchivedHandRecord,
  type HandArchiveStore,
} from '../storage/handArchiveDb';
import { MAX_MATCH_HISTORY, sanitizeMatchHistory } from '../storage/matchRecords';
import {
  STARTING_BANKROLL,
  isDefaultOrFallbackNickname,
  sanitizeClubProfile,
  type ClubProfileState,
} from '../store/useClubStore';
import type {
  CloudSyncMeta,
  CloudSyncProvider,
  CloudSyncSummary,
  ClubProfileSyncEnvelope,
  HandArchiveBatch,
  HandArchiveBatchMeta,
} from './types';

export const CLOUD_SYNC_META_STORAGE_KEY = 'turnriver_cloud_sync_meta_v1';
export const HANDS_PER_CLOUD_BATCH = 100;

export function createDefaultCloudSyncMeta(): CloudSyncMeta {
  return {
    autoSync: true,
    lastSyncedAt: null,
    lastSummary: null,
    lastUserId: null,
  };
}

export function loadCloudSyncMeta(
  storage?: Pick<Storage, 'getItem'>
): CloudSyncMeta {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  const fallback = createDefaultCloudSyncMeta();
  if (!target) return fallback;
  try {
    const raw = target.getItem(CLOUD_SYNC_META_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CloudSyncMeta>;
    return {
      autoSync: typeof parsed.autoSync === 'boolean' ? parsed.autoSync : true,
      lastSyncedAt:
        typeof parsed.lastSyncedAt === 'number' && Number.isFinite(parsed.lastSyncedAt)
          ? parsed.lastSyncedAt
          : null,
      lastSummary:
        parsed.lastSummary && typeof parsed.lastSummary === 'object'
          ? parsed.lastSummary
          : null,
      lastUserId: typeof parsed.lastUserId === 'string' ? parsed.lastUserId : null,
    };
  } catch {
    return fallback;
  }
}

export function saveCloudSyncMeta(
  meta: CloudSyncMeta,
  storage?: Pick<Storage, 'setItem'>
): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return;
  try {
    target.setItem(CLOUD_SYNC_META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore quota / privacy mode storage errors
  }
}

/**
 * Deterministic 64-bit dual-lane FNV-1a hex checksum for batch change detection.
 */
function fnv1aHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function computeHandsBatchChecksum(hands: ArchivedHandRecord[]): string {
  const canonical = hands
    .map(
      (h) =>
        `${h.id}|${h.playedAt}|${h.deltaBb}|${h.potBb}|${h.source}|${h.audits.length}|${h.matchId ?? ''}`
    )
    .join('\n');
  return `${hands.length}:${fnv1aHex(canonical)}`;
}

/**
 * Computes a stable fingerprint of synced profile fields (excluding volatile updatedAt).
 */
export function computeProfileFingerprint(profile: ClubProfileState): string {
  const clean = sanitizeClubProfile(profile);
  const { updatedAt: _ignored, ...stable } = clean;
  return fnv1aHex(JSON.stringify(stable));
}

function hasMeaningfulProgress(p: ClubProfileState): boolean {
  return (
    p.handsPlayed > 0 ||
    p.cupsWon > 0 ||
    p.xp > 0 ||
    p.guidedHandsDone > 0 ||
    p.solvedPuzzleIds.length > 0 ||
    p.matchHistory.length > 0 ||
    p.bankrollChips !== STARTING_BANKROLL ||
    !isDefaultOrFallbackNickname(p.nickname)
  );
}

/**
 * Conflict-safe, monotonic-progress-preserving merge between local and remote ClubProfileState.
 * Never loses solved puzzles, XP, guided progress, hands played, cups won, or completed matches.
 */
export function mergeClubProfiles(
  localEnvelope: ClubProfileSyncEnvelope,
  remoteEnvelope: ClubProfileSyncEnvelope | null
): {
  merged: ClubProfileSyncEnvelope;
  localChanged: boolean;
  remoteChanged: boolean;
} {
  const local = sanitizeClubProfile(localEnvelope.profile);
  const localTs = Math.max(0, Math.round(localEnvelope.updatedAt || local.updatedAt || 0));

  if (!remoteEnvelope) {
    const outTs = localTs > 0 ? localTs : Date.now();
    return {
      merged: {
        schemaVersion: 1,
        updatedAt: outTs,
        profile: { ...local, updatedAt: outTs },
      },
      localChanged: false,
      remoteChanged: true,
    };
  }

  const remote = sanitizeClubProfile(remoteEnvelope.profile);
  const remoteTs = Math.max(0, Math.round(remoteEnvelope.updatedAt || remote.updatedAt || 0));

  // If one side is a fresh untouched device and the other has progress, treat the played side as fresher.
  const localPlayed = hasMeaningfulProgress(local);
  const remotePlayed = hasMeaningfulProgress(remote);
  let preferRemote = remoteTs > localTs;
  if (!localPlayed && remotePlayed) {
    preferRemote = true;
  } else if (localPlayed && !remotePlayed) {
    preferRemote = false;
  }

  const primary = preferRemote ? remote : local;
  const secondary = preferRemote ? local : remote;

  // Preserve custom nickname if primary still uses default/fallback
  const nickname =
    !isDefaultOrFallbackNickname(primary.nickname)
      ? primary.nickname
      : !isDefaultOrFallbackNickname(secondary.nickname)
        ? secondary.nickname
        : 'You';

  // Monotonic progression fields
  const guidedHandsDone = Math.max(local.guidedHandsDone, remote.guidedHandsDone);
  const guidedCompleted = local.guidedCompleted || remote.guidedCompleted || guidedHandsDone >= 5;
  const handsPlayed = Math.max(local.handsPlayed, remote.handsPlayed);
  const handsWon = Math.min(handsPlayed, Math.max(local.handsWon, remote.handsWon));
  const cupsWon = Math.max(local.cupsWon, remote.cupsWon);
  const xp = Math.max(local.xp, remote.xp);

  const solvedPuzzleIds = Array.from(
    new Set([...local.solvedPuzzleIds, ...remote.solvedPuzzleIds])
  ).slice(0, 500);

  let dailyDateKey = local.dailyDateKey;
  let dailySolvedSlots = local.dailySolvedSlots;
  if (remote.dailyDateKey > local.dailyDateKey) {
    dailyDateKey = remote.dailyDateKey;
    dailySolvedSlots = remote.dailySolvedSlots;
  } else if (remote.dailyDateKey === local.dailyDateKey) {
    dailySolvedSlots = Array.from(
      new Set([...local.dailySolvedSlots, ...remote.dailySolvedSlots])
    ).slice(0, 12);
  }

  // Union matchHistory by match id, sorted newest-first
  const matchById = new Map(local.matchHistory.map((m) => [m.id, m]));
  for (const rm of remote.matchHistory) {
    const existing = matchById.get(rm.id);
    if (!existing || rm.finishedAt > existing.finishedAt) {
      matchById.set(rm.id, rm);
    }
  }
  const matchHistory = sanitizeMatchHistory(
    [...matchById.values()]
      .sort((a, b) => b.finishedAt - a.finishedAt)
      .slice(0, MAX_MATCH_HISTORY)
  );

  // Pick fresher savedTable if both exist
  let savedTable = primary.savedTable ?? secondary.savedTable;
  if (local.savedTable && remote.savedTable) {
    savedTable =
      remote.savedTable.updatedAt > local.savedTable.updatedAt
        ? remote.savedTable
        : local.savedTable;
  }

  const mergedTs = Math.max(localTs, remoteTs);
  const mergedProfile = sanitizeClubProfile({
    nickname,
    bankrollChips: primary.bankrollChips,
    fourColorDeck: primary.fourColorDeck,
    soundEnabled: primary.soundEnabled,
    tableViewMode: primary.tableViewMode,
    activeVenueId: primary.activeVenueId,
    guidedHandsDone,
    guidedCompleted,
    handsPlayed,
    handsWon,
    cupsWon,
    xp,
    solvedPuzzleIds,
    dailyDateKey,
    dailySolvedSlots,
    savedTable,
    savedArenaSettings: primary.savedArenaSettings ?? secondary.savedArenaSettings,
    matchHistory,
    updatedAt: mergedTs || Date.now(),
  });

  const localFp = computeProfileFingerprint(local);
  const remoteFp = computeProfileFingerprint(remote);
  const mergedFp = computeProfileFingerprint(mergedProfile);
  const baseTs = mergedTs > 0 ? mergedTs : Date.now();
  const finalTs =
    mergedFp !== localFp || mergedFp !== remoteFp ? baseTs + 1 : baseTs;

  const finalProfile: ClubProfileState = {
    ...mergedProfile,
    updatedAt: finalTs,
  };

  return {
    merged: {
      schemaVersion: 1,
      updatedAt: finalTs,
      profile: finalProfile,
    },
    localChanged: mergedFp !== localFp,
    remoteChanged: mergedFp !== remoteFp,
  };
}

/**
 * Unions local and remote ArchivedHandRecord arrays by hand ID, sorted ascending by playedAt
 * and pruned to the newest maxHands records.
 */
export function mergeArchivedHands(
  localHands: ArchivedHandRecord[],
  remoteHands: ArchivedHandRecord[],
  maxHands: number = MAX_ARCHIVED_HANDS
): {
  merged: ArchivedHandRecord[];
  addedFromRemote: number;
  localOnlyCount: number;
} {
  const byId = new Map<string, ArchivedHandRecord>();
  const localIds = new Set<string>();
  const remoteIds = new Set<string>();

  for (const raw of localHands) {
    const clean = sanitizeArchivedHandRecord(raw);
    if (!clean) continue;
    byId.set(clean.id, clean);
    localIds.add(clean.id);
  }

  let addedFromRemote = 0;
  for (const raw of remoteHands) {
    const clean = sanitizeArchivedHandRecord(raw);
    if (!clean) continue;
    remoteIds.add(clean.id);
    if (!byId.has(clean.id)) {
      byId.set(clean.id, clean);
      addedFromRemote += 1;
    }
  }

  let localOnlyCount = 0;
  for (const id of localIds) {
    if (!remoteIds.has(id)) localOnlyCount += 1;
  }

  const sorted = [...byId.values()].sort((a, b) => {
    if (a.playedAt !== b.playedAt) return a.playedAt - b.playedAt;
    return a.id.localeCompare(b.id);
  });

  const merged = sorted.length > maxHands ? sorted.slice(sorted.length - maxHands) : sorted;

  return {
    merged,
    addedFromRemote,
    localOnlyCount,
  };
}

/**
 * Deterministically partitions hands into lean month-scoped batches (<= batchSize hands each).
 * Batch keys look like `2026-12#00`, `2026-12#01`, keeping each JSONB row compact and diffable.
 */
export function partitionHandsIntoBatches(
  hands: ArchivedHandRecord[],
  batchSize: number = HANDS_PER_CLOUD_BATCH
): HandArchiveBatch[] {
  const safeBatchSize = Math.max(10, Math.min(200, Math.round(batchSize)));
  const byMonth = new Map<string, ArchivedHandRecord[]>();

  const sorted = [...hands].sort((a, b) => {
    if (a.playedAt !== b.playedAt) return a.playedAt - b.playedAt;
    return a.id.localeCompare(b.id);
  });

  for (const hand of sorted) {
    const month = /^\d{4}-\d{2}/.test(hand.dateKey) ? hand.dateKey.slice(0, 7) : '1970-01';
    let bucket = byMonth.get(month);
    if (!bucket) {
      bucket = [];
      byMonth.set(month, bucket);
    }
    bucket.push(hand);
  }

  const batches: HandArchiveBatch[] = [];
  const sortedMonths = [...byMonth.keys()].sort();

  for (const month of sortedMonths) {
    const list = byMonth.get(month)!;
    for (let offset = 0, part = 0; offset < list.length; offset += safeBatchSize, part += 1) {
      const slice = list.slice(offset, offset + safeBatchSize);
      const batchKey = `${month}#${String(part).padStart(2, '0')}`;
      batches.push({
        batchKey,
        schemaVersion: 1,
        handCount: slice.length,
        minPlayedAt: slice[0]?.playedAt ?? 0,
        maxPlayedAt: slice[slice.length - 1]?.playedAt ?? 0,
        checksum: computeHandsBatchChecksum(slice),
        hands: slice,
      });
    }
  }

  return batches;
}

/**
 * Compares desired batches against remote batch metadata to compute minimal network transfers.
 */
export function diffHandBatches(
  desiredBatches: HandArchiveBatch[],
  remoteMetas: HandArchiveBatchMeta[]
): {
  toPullKeys: string[];
  toUpsert: HandArchiveBatch[];
  toDeleteKeys: string[];
} {
  const remoteByKey = new Map(remoteMetas.map((m) => [m.batchKey, m]));
  const desiredByKey = new Map(desiredBatches.map((b) => [b.batchKey, b]));

  const toPullKeys: string[] = [];
  for (const meta of remoteMetas) {
    const local = desiredByKey.get(meta.batchKey);
    if (!local || local.checksum !== meta.checksum || local.handCount !== meta.handCount) {
      toPullKeys.push(meta.batchKey);
    }
  }

  const toUpsert: HandArchiveBatch[] = [];
  for (const batch of desiredBatches) {
    const remote = remoteByKey.get(batch.batchKey);
    if (!remote || remote.checksum !== batch.checksum || remote.handCount !== batch.handCount) {
      toUpsert.push(batch);
    }
  }

  const toDeleteKeys: string[] = [];
  for (const meta of remoteMetas) {
    if (!desiredByKey.has(meta.batchKey)) {
      toDeleteKeys.push(meta.batchKey);
    }
  }

  return { toPullKeys, toUpsert, toDeleteKeys };
}

export interface RunCloudSyncParams {
  provider: CloudSyncProvider;
  userId: string;
  localProfile: ClubProfileState;
  archiveStore: HandArchiveStore;
  onApplyProfile: (merged: ClubProfileState) => void;
  maxHands?: number;
  batchSize?: number;
}

/**
 * Executes a full local-first pull -> merge -> local commit -> incremental push cycle.
 */
export async function runCloudSync(params: RunCloudSyncParams): Promise<CloudSyncSummary> {
  const {
    provider,
    userId,
    localProfile,
    archiveStore,
    onApplyProfile,
    maxHands = MAX_ARCHIVED_HANDS,
    batchSize = HANDS_PER_CLOUD_BATCH,
  } = params;

  // 1. Pull remote profile + remote hand batch metadata in parallel
  const [remoteProfile, remoteMetas, localHands] = await Promise.all([
    provider.fetchRemoteProfile(userId),
    provider.listRemoteBatchMetas(userId),
    archiveStore.getAllHands(),
  ]);

  // 2. Merge Club Profile
  const localEnvelope: ClubProfileSyncEnvelope = {
    schemaVersion: 1,
    updatedAt: localProfile.updatedAt ?? 0,
    profile: localProfile,
  };
  const profileMerge = mergeClubProfiles(localEnvelope, remoteProfile);

  if (profileMerge.localChanged) {
    onApplyProfile(profileMerge.merged.profile);
  }
  if (profileMerge.remoteChanged) {
    await provider.upsertRemoteProfile(userId, profileMerge.merged);
  }

  // 3. Determine which remote hand batches differ from our current local partitions
  const initialLocalBatches = partitionHandsIntoBatches(localHands, batchSize);
  const initialDiff = diffHandBatches(initialLocalBatches, remoteMetas);

  let remoteHandsToMerge: ArchivedHandRecord[] = [];
  if (initialDiff.toPullKeys.length > 0) {
    const pulledBatches = await provider.fetchRemoteBatches(userId, initialDiff.toPullKeys);
    for (const batch of pulledBatches) {
      for (const h of batch.hands) {
        remoteHandsToMerge.push(h);
      }
    }
  }

  // 4. Merge hands by ID and commit newly pulled hands locally
  const handMerge = mergeArchivedHands(localHands, remoteHandsToMerge, maxHands);
  if (handMerge.addedFromRemote > 0) {
    await archiveStore.importHands(handMerge.merged, { replace: false, source: 'cloud' });
  }

  // 5. Re-partition merged hands and upsert only changed batches + prune obsolete keys
  const finalBatches = partitionHandsIntoBatches(handMerge.merged, batchSize);
  const uploadDiff = diffHandBatches(finalBatches, remoteMetas);

  if (uploadDiff.toUpsert.length > 0) {
    await provider.upsertRemoteBatches(userId, uploadDiff.toUpsert);
  }
  if (uploadDiff.toDeleteKeys.length > 0) {
    await provider.deleteRemoteBatches(userId, uploadDiff.toDeleteKeys);
  }

  const handsUploaded = uploadDiff.toUpsert.reduce((acc, b) => acc + b.handCount, 0);

  return {
    syncedAt: Date.now(),
    handsMergedFromCloud: handMerge.addedFromRemote,
    handsUploaded,
    batchesUploaded: uploadDiff.toUpsert.length,
    batchesDeleted: uploadDiff.toDeleteKeys.length,
    totalHands: handMerge.merged.length,
    profilePulled: profileMerge.localChanged,
    profilePushed: profileMerge.remoteChanged,
  };
}
