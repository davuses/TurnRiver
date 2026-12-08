import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRICULUM_STORAGE_KEY,
  LEGACY_FUNDAMENTALS_KEY,
  createDefaultCurriculumState,
  exportCurriculumJson,
  importCurriculumJson,
  loadCurriculumState,
  migrateToV2,
  resetCurriculumState,
  saveCurriculumState,
  type StorageLike,
} from './index';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('TST-11: Versioned Local Storage, Migration, Backup & Guarded Reset', () => {
  it('round-trips v2 state across reload', () => {
    const storage = createMemoryStorage();
    const state = createDefaultCurriculumState('2026-12-09T00:00:00.000Z');
    state.onboardingMode = 'start_from_zero';
    state.activeModuleId = 'F04';

    saveCurriculumState(state, storage);
    const loaded = loadCurriculumState(storage);
    assert.equal(loaded.schemaVersion, 2);
    assert.equal(loaded.onboardingMode, 'start_from_zero');
    assert.equal(loaded.activeModuleId, 'F04');
  });

  it('migrates legacy turnriver_fundamentals_v1 and schemaVersion 1 cleanly to v2', () => {
    const storage = createMemoryStorage();
    storage.setItem(
      LEGACY_FUNDAMENTALS_KEY,
      JSON.stringify({
        completedIds: ['hand_rankings', 'positions_action'],
        bestScores: { hand_rankings: 100 },
      })
    );

    const loaded = loadCurriculumState(storage);
    assert.equal(loaded.schemaVersion, 2);
    assert.equal(loaded.modules.F02?.placementStatus, 'suggested_skip');
    assert.equal(loaded.modules.F04?.placementStatus, 'suggested_skip');
    assert.ok(storage.getItem(CURRICULUM_STORAGE_KEY), 'Should persist migrated v2 payload');

    const migratedV1 = migrateToV2({
      schemaVersion: 1,
      onboardingMode: 'placement_completed',
      activeModuleId: 'F03',
      modules: {
        F03: { placementStatus: 'routed', predictionCompleted: true },
      },
    });
    assert.equal(migratedV1.schemaVersion, 2);
    assert.equal(migratedV1.activeModuleId, 'F03');
    assert.equal(migratedV1.modules.F03?.predictionCompleted, true);
  });

  it('exports and imports JSON backup while rejecting malformed payloads', () => {
    const state = createDefaultCurriculumState('2026-12-09T00:00:00.000Z');
    state.activeModuleId = 'F06';
    state.onboardingMode = 'placement_completed';

    const exported = exportCurriculumJson(state);
    const restored = importCurriculumJson(exported);
    assert.equal(restored.schemaVersion, 2);
    assert.equal(restored.activeModuleId, 'F06');
    assert.equal(restored.onboardingMode, 'placement_completed');

    assert.throws(() => importCurriculumJson(''), /empty/i);
    assert.throws(() => importCurriculumJson('not-json'));
    assert.throws(() => importCurriculumJson(JSON.stringify({ schemaVersion: 99 })), /Unsupported/);
  });

  it('enforces confirmation-guarded reset', () => {
    const storage = createMemoryStorage();
    const state = createDefaultCurriculumState();
    state.activeModuleId = 'F05';
    saveCurriculumState(state, storage);

    const unconfirmed = resetCurriculumState({ confirmed: false }, storage);
    assert.equal(unconfirmed.reset, false);
    assert.equal(unconfirmed.state.activeModuleId, 'F05');

    const confirmed = resetCurriculumState({ confirmed: true }, storage);
    assert.equal(confirmed.reset, true);
    assert.equal(confirmed.state.activeModuleId, 'R01-intro');
    assert.equal(storage.getItem(CURRICULUM_STORAGE_KEY), null);
  });
});
