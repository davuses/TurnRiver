import { REGISTRY_BY_ID } from '../content/curriculumRegistry';
import type { CanonicalModuleId } from '../content/types';
import {
  createEmptyModuleRecord,
  type ModuleMasteryRecord,
  type ReviewScheduleItem,
} from '../learning';

export const CURRICULUM_STORAGE_KEY = 'turnriver_curriculum_v2';
export const LEGACY_FUNDAMENTALS_KEY = 'turnriver_fundamentals_v1';
export const CURRENT_STORAGE_SCHEMA_VERSION = 2;

export type OnboardingMode = 'undecided' | 'start_from_zero' | 'placement_completed';
export type SchedulerMode = 'expanding' | 'fsrs_recall';

export interface PersistedCurriculumStateV2 {
  schemaVersion: 2;
  onboardingMode: OnboardingMode;
  placementCompletedAt: string | null;
  activeModuleId: CanonicalModuleId;
  modules: Partial<Record<CanonicalModuleId, ModuleMasteryRecord>>;
  reviewQueue: Record<string, ReviewScheduleItem>;
  schedulerMode?: SchedulerMode;
  updatedAt: string;
}

/** Legacy v1 shape (from earlier TurnRiver fundamentals store or v1 curriculum export) */
export interface PersistedCurriculumStateV1 {
  schemaVersion: 1;
  onboardingMode?: OnboardingMode;
  activeModuleId?: string;
  completedIds?: string[];
  modules?: Record<string, Partial<ModuleMasteryRecord>>;
  updatedAt?: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createDefaultCurriculumState(
  nowIso: string = new Date().toISOString()
): PersistedCurriculumStateV2 {
  return {
    schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
    onboardingMode: 'undecided',
    placementCompletedAt: null,
    activeModuleId: 'R01-intro',
    modules: {},
    reviewQueue: {},
    schedulerMode: 'expanding',
    updatedAt: nowIso,
  };
}

function isValidModuleId(id: unknown): id is CanonicalModuleId {
  return typeof id === 'string' && Object.hasOwn(REGISTRY_BY_ID, id);
}

function sanitizeModuleRecord(
  id: CanonicalModuleId,
  raw: Partial<ModuleMasteryRecord> | undefined
): ModuleMasteryRecord {
  const base = createEmptyModuleRecord(id);
  if (!raw || typeof raw !== 'object') return base;
  return {
    moduleId: id,
    placementStatus:
      raw.placementStatus === 'suggested_skip' || raw.placementStatus === 'routed'
        ? raw.placementStatus
        : 'none',
    hints: raw.hints && typeof raw.hints === "object" ? raw.hints : {},
    predictionCompleted: Boolean(raw.predictionCompleted),
    itemAttempts:
      raw.itemAttempts && typeof raw.itemAttempts === 'object' ? { ...raw.itemAttempts } : {},
    objectiveUnhintedPasses:
      raw.objectiveUnhintedPasses && typeof raw.objectiveUnhintedPasses === 'object'
        ? { ...raw.objectiveUnhintedPasses }
        : {},
    misconceptionCounts:
      raw.misconceptionCounts && typeof raw.misconceptionCounts === 'object'
        ? { ...raw.misconceptionCounts }
        : {},
    unresolvedCriticalTags: Array.isArray(raw.unresolvedCriticalTags)
      ? raw.unresolvedCriticalTags.filter((t): t is string => typeof t === 'string')
      : [],
    delayedRetentionPasses:
      typeof raw.delayedRetentionPasses === 'number' && Number.isFinite(raw.delayedRetentionPasses)
        ? Math.max(0, Math.floor(raw.delayedRetentionPasses))
        : 0,
    lastPracticedAt: typeof raw.lastPracticedAt === 'string' ? raw.lastPracticedAt : null,
  };
}

/**
 * Migrates v1 (or legacy turnriver_fundamentals_v1) payloads cleanly into schemaVersion 2.
 */
export function migrateToV2(
  raw: unknown,
  nowIso: string = new Date().toISOString()
): PersistedCurriculumStateV2 {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid curriculum storage payload: expected JSON object');
  }
  const obj = raw as Record<string, unknown>;

  if (obj.schemaVersion === 2) {
    const activeModuleId: CanonicalModuleId = isValidModuleId(obj.activeModuleId)
      ? obj.activeModuleId
      : 'R01-intro';
    const rawModules =
      obj.modules && typeof obj.modules === 'object'
        ? (obj.modules as Record<string, Partial<ModuleMasteryRecord>>)
        : {};
    const modules: Partial<Record<CanonicalModuleId, ModuleMasteryRecord>> = {};
    for (const [k, v] of Object.entries(rawModules)) {
      if (isValidModuleId(k)) {
        modules[k] = sanitizeModuleRecord(k, v);
      }
    }
    const reviewQueue: Record<string, ReviewScheduleItem> = {};
    if (obj.reviewQueue && typeof obj.reviewQueue === 'object') {
      for (const [k, v] of Object.entries(obj.reviewQueue as Record<string, ReviewScheduleItem>)) {
        if (v && typeof v === 'object' && typeof v.conceptId === 'string' && typeof v.dueAt === 'string') {
          if (!isValidModuleId(v.conceptId) || !Number.isFinite(Date.parse(v.dueAt))) continue;
          const kind = v.reviewType === 'transfer' ? 'transfer' : 'recall';
          const key = v.conceptId + ':' + kind;
          // v2 originally advanced once per answer. Preserve the history but
          // ask for one real retrieval before expanding a legacy interval.
          const last = Date.parse(v.lastReviewedAt);
          if (!Number.isFinite(last)) continue;
          reviewQueue[key] = k === key ? v : {
            ...v, reviewType: kind, stepIndex: 0, intervalDays: 1, fsrsCard: undefined,
            dueAt: new Date(last + 86400000).toISOString(),
          };
        }
      }
    }
    return {
      schemaVersion: 2,
      onboardingMode:
        obj.onboardingMode === 'start_from_zero' || obj.onboardingMode === 'placement_completed'
          ? obj.onboardingMode
          : 'undecided',
      placementCompletedAt:
        typeof obj.placementCompletedAt === 'string' ? obj.placementCompletedAt : null,
      activeModuleId,
      modules,
      reviewQueue,
      schedulerMode: obj.schedulerMode === 'fsrs_recall' ? 'fsrs_recall' : 'expanding',
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : nowIso,
    };
  }

  if (obj.schemaVersion === 1 || Array.isArray(obj.completedIds)) {
    const v1 = obj as unknown as PersistedCurriculumStateV1;
    const modules: Partial<Record<CanonicalModuleId, ModuleMasteryRecord>> = {};

    if (v1.modules && typeof v1.modules === 'object') {
      for (const [k, v] of Object.entries(v1.modules)) {
        if (isValidModuleId(k)) {
          modules[k] = sanitizeModuleRecord(k, v);
        }
      }
    }

    // Map legacy fundamentals lesson IDs if migrating from turnriver_fundamentals_v1
    const legacyMap: Record<string, CanonicalModuleId> = {
      hand_rankings: 'F02',
      positions_action: 'F04',
      betting_streets: 'F05',
    };
    if (Array.isArray(v1.completedIds)) {
      for (const legacyId of v1.completedIds) {
        const mapped = legacyMap[legacyId] ?? (isValidModuleId(legacyId) ? legacyId : undefined);
        if (mapped && !modules[mapped]) {
          // Legacy quick-checks do not grant full unhinted M1 mastery, only mark suggested_skip for review
          const rec = createEmptyModuleRecord(mapped);
          rec.placementStatus = 'suggested_skip';
          modules[mapped] = rec;
        }
      }
    }

    return {
      schemaVersion: 2,
      onboardingMode: v1.onboardingMode ?? 'undecided',
      placementCompletedAt: null,
      activeModuleId: isValidModuleId(v1.activeModuleId) ? v1.activeModuleId : 'R01-intro',
      modules,
      reviewQueue: {},
      updatedAt: typeof v1.updatedAt === 'string' ? v1.updatedAt : nowIso,
    };
  }

  throw new Error(`Unsupported curriculum schemaVersion: ${String(obj.schemaVersion)}`);
}

export function loadCurriculumState(
  storage: StorageLike | undefined = typeof window !== 'undefined' ? window.localStorage : undefined
): PersistedCurriculumStateV2 {
  if (!storage) return createDefaultCurriculumState();
  try {
    const rawV2 = storage.getItem(CURRICULUM_STORAGE_KEY);
    if (rawV2) {
      return migrateToV2(JSON.parse(rawV2));
    }
    const rawLegacy = storage.getItem(LEGACY_FUNDAMENTALS_KEY);
    if (rawLegacy) {
      const migrated = migrateToV2(JSON.parse(rawLegacy));
      saveCurriculumState(migrated, storage);
      return migrated;
    }
  } catch {
    return createDefaultCurriculumState();
  }
  return createDefaultCurriculumState();
}

export function saveCurriculumState(
  state: PersistedCurriculumStateV2,
  storage: StorageLike | undefined = typeof window !== 'undefined' ? window.localStorage : undefined
): void {
  if (!storage) return;
  try {
    storage.setItem(CURRICULUM_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function exportCurriculumJson(state: PersistedCurriculumStateV2): string {
  return JSON.stringify(
    {
      format: 'turnriver-curriculum-backup',
      exportedAt: new Date().toISOString(),
      data: state,
    },
    null,
    2
  );
}

export function importCurriculumJson(rawJson: string): PersistedCurriculumStateV2 {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    throw new Error('Backup JSON is empty');
  }
  const parsed = JSON.parse(trimmed) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup JSON must be an object');
  }
  // Support both wrapped export envelope and raw v1/v2 state
  const payload =
    parsed.format === 'turnriver-curriculum-backup' && parsed.data && typeof parsed.data === 'object'
      ? parsed.data
      : parsed;
  return migrateToV2(payload);
}

/**
 * Confirmation-guarded reset (SPEC_V2 TST-11).
 * Refuses to wipe storage unless confirmed === true.
 */
export function resetCurriculumState(
  options: { confirmed: boolean },
  storage: StorageLike | undefined = typeof window !== 'undefined' ? window.localStorage : undefined
): { reset: boolean; state: PersistedCurriculumStateV2 } {
  if (!options.confirmed) {
    return { reset: false, state: loadCurriculumState(storage) };
  }
  const fresh = createDefaultCurriculumState();
  if (storage) {
    try {
      storage.removeItem(CURRICULUM_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return { reset: true, state: fresh };
}
