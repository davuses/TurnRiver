import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_SHIPPED_MODULES,
  CORE_SHIPPED_MODULE_IDS,
  CURRICULUM_REGISTRY,
  M4_MODULE_IDS,
  REGISTRY_BY_ID,
} from '../content';
import {
  DIGITAL_NLHE_CASH_V1,
  applyAction,
  computeIcmEquity,
  computeMdf,
  createHand,
  exportInternalHandLog,
  exportInternalLogToOhh,
  importOhhToPublicSummary,
  validateOhhDocument,
} from '../domain';
import { getCuratedM2ReplayHands } from '../opponents';
import {
  ExpandingIntervalScheduler,
  FsrsRecallScheduler,
  gradeModelEvItem,
  type ModelEvAssessmentItem,
} from './index';

describe('TST-17 (M4 Optional Extensions): FSRS, OHH v1.4.9, modelEV, ICM & Non-Leakage Gate', () => {
  it('runs ts-fsrs deterministically on recall items, migrates from ExpandingIntervalScheduler, and keeps transfer items on expanding intervals', () => {
    const fsrs = new FsrsRecallScheduler();
    const expanding = new ExpandingIntervalScheduler([1, 3, 7, 21]);
    const t0 = Date.UTC(2026, 11, 9, 12, 0, 0);

    // Deterministic chrono: two fresh runs with identical timestamp yield bit-identical schedules
    const r1a = fsrs.schedule(null, 'M05', 'recall', true, t0);
    const r1b = fsrs.schedule(null, 'M05', 'recall', true, t0);
    assert.deepEqual(r1a, r1b);
    assert.equal(r1a.schedulerId, 'ts-fsrs-recall-v1');
    assert.ok(r1a.fsrsCard, 'Recall item should persist FSRS card snapshot');
    assert.ok(r1a.intervalDays >= 1);

    // Passing after due date expands interval
    const t1 = Date.parse(r1a.dueAt);
    const r2 = fsrs.schedule(r1a, 'M05', 'recall', true, t1);
    assert.ok(r2.intervalDays > r1a.intervalDays, 'Passing a due FSRS recall item should expand interval');

    // Lapsing increments lapses and shortens interval
    const t2 = Date.parse(r2.dueAt);
    const lapsed = fsrs.schedule(r2, 'M05', 'recall', false, t2);
    assert.equal(lapsed.lapses, 1);
    assert.ok(lapsed.intervalDays < r2.intervalDays, 'Lapsing should shorten interval');

    // Seamless migration from ExpandingIntervalScheduler record (no fsrsCard field)
    const legacy = expanding.schedule(null, 'F02', 'recall', true, t0);
    const migrated = fsrs.schedule(legacy, 'F02', 'recall', true, t0 + 24 * 60 * 60 * 1000);
    assert.equal(migrated.schedulerId, 'ts-fsrs-recall-v1');
    assert.ok(migrated.fsrsCard);

    // Transfer items MUST stay on ExpandingIntervalScheduler (R12)
    const transfer = fsrs.schedule(null, 'S07', 'transfer', true, t0);
    assert.equal(transfer.schedulerId, 'expanding-interval-v1');
    assert.equal(transfer.fsrsCard, undefined);
    assert.equal(transfer.intervalDays, 1);
  });

  it('exports & validates OHH v1.4.9 public history cleanly without fabricating or leaking folded/mucked hole cards', () => {
    // Curated showdown hand: verifies schema validity and public field semantic equivalence
    const curated = getCuratedM2ReplayHands()[0];
    const ohhDoc = exportInternalLogToOhh(curated.handLog);
    const validation = validateOhhDocument(ohhDoc);
    assert.equal(validation.valid, true, `OHH validation errors: ${validation.errors.join('; ')}`);
    assert.equal(ohhDoc.ohh.spec_version, '1.4.9');
    assert.equal(ohhDoc.ohh.game_type, 'Holdem');
    assert.equal(ohhDoc.ohh.bet_limit.bet_type, 'NL');

    const summary = importOhhToPublicSummary(JSON.stringify(ohhDoc));
    assert.equal(summary.gameNumber, curated.handLog.initialSetup.handId);
    assert.equal(summary.tableSize, curated.handLog.initialSetup.seatConfigs.length);
    assert.ok(summary.totalPot > 0);
    assert.ok(summary.localOnlyNotice.includes('locally'));

    // Folded hand (non-showdown): MUST NOT emit "Shows Cards" for unrevealed/folded hole cards!
    const initialFoldState = createHand({
      handId: 'tst17-fold-no-leak',
      ruleset: DIGITAL_NLHE_CASH_V1,
      buttonSeat: 0,
      deckSeed: 'tst17-fold-seed',
      seatConfigs: [
        { seatIndex: 0, playerId: 'Folder', stack: 2000 },
        { seatIndex: 1, playerId: 'Winner', stack: 2000 },
      ],
    });
    const foldRes = applyAction(initialFoldState, {
      seatIndex: initialFoldState.actorSeatIndex!,
      kind: 'FOLD',
    });
    assert.equal(foldRes.ok, true);
    const foldLog = exportInternalHandLog(foldRes.value.nextState);
    const foldOhh = exportInternalLogToOhh(foldLog);
    const foldSummary = importOhhToPublicSummary(foldOhh);
    assert.equal(
      Object.keys(foldSummary.shownCardsByPlayerId).length,
      0,
      'Folded/unshown hands must NEVER leak or fabricate hole cards in OHH export'
    );

    // Malformed OHH payload is cleanly rejected
    const bad = validateOhhDocument({ ohh: { spec_version: '0.1', game_type: 'Omaha' } });
    assert.equal(bad.valid, false);
    assert.ok(bad.errors.length >= 2);
  });

  it('enforces modelEV externally_reviewed provenance, exactMatchKey, modelId label, and overlapping-CI inconclusive band', () => {
    const baseItem: ModelEvAssessmentItem = {
      kind: 'modelEV',
      itemId: 'M4-MEV-1',
      moduleId: 'A02',
      scenarioId: 'RIVER-POLAR-100BB',
      oracleVersion: 'toy-solver-v1',
      modelId: 'GTO-6max-100bb-ZeroRake-v1',
      provenance: {
        source: 'Independent Solver Audit',
        license: 'CC-BY-4.0',
        reviewStatus: 'externally_reviewed',
      },
      exactMatchKey: '6max|100bb|zero-rake|Kd8h4s2c7d|KsQc|pot100',
      assumptions: ['6-max 100 BB', 'Zero rake', 'Polarized river sizing'],
      actionValues: {
        bet_33: { value: 1.02, standardError: 0.04 },
        check: { value: 1.0, standardError: 0.04 },
        shove: { value: 0.4, standardError: 0.02 },
      },
      scope: 'validatedNode',
    };

    // Overlapping 95% CIs (1.00 + 1.96*0.04 = 1.0784 >= 1.02 - 1.96*0.04 = 0.9416) -> inconclusive!
    const inc = gradeModelEvItem(baseItem, 'check', baseItem.exactMatchKey);
    assert.equal(inc.band, 'inconclusive');
    assert.ok(inc.label.includes(baseItem.modelId));

    // Clearly separated CIs -> suboptimal with modelId label
    const sub = gradeModelEvItem(baseItem, 'shove', baseItem.exactMatchKey);
    assert.equal(sub.band, 'suboptimal');
    assert.ok(Math.abs(sub.evLoss - 0.62) < 1e-9);
    assert.ok(sub.label.includes(baseItem.modelId));

    // Mismatched exactMatchKey throws (no nearest-node fallback)
    assert.throws(
      () => gradeModelEvItem(baseItem, 'check', '6max|40bb|rake|Kd8h4s2c7d|KsQc|pot100'),
      /exactMatchKey mismatch/
    );

    // Unreviewed provenance throws
    const unreviewed: ModelEvAssessmentItem = {
      ...baseItem,
      provenance: { ...baseItem.provenance, reviewStatus: 'author_verified' },
    };
    assert.throws(
      () => gradeModelEvItem(unreviewed, 'bet_33', baseItem.exactMatchKey),
      /externally_reviewed/
    );
  });

  it('verifies exact Malmuth-Harville ICM and river MDF toy-model formulas for A01/A02', () => {
    const icm = computeIcmEquity([6000, 2000, 2000], [60, 40]);
    assert.ok(Math.abs(icm[0] - 48) < 1e-9);
    assert.ok(Math.abs(icm[1] - 26) < 1e-9);
    assert.ok(Math.abs(icm[2] - 26) < 1e-9);
    assert.ok(Math.abs(icm.reduce((a, b) => a + b, 0) - 100) < 1e-9);

    assert.ok(Math.abs(computeMdf(100, 100) - 0.5) < 1e-9);
    assert.ok(Math.abs(computeMdf(100, 50) - 2 / 3) < 1e-9);
  });

  it('guarantees zero M4 optional elective leakage into M1-M3 core curriculum grading or prerequisites', () => {
    assert.equal(CORE_SHIPPED_MODULE_IDS.length, 29);
    assert.deepEqual([...M4_MODULE_IDS], ['A01', 'A02', 'A03']);

    const m4Set = new Set<string>(M4_MODULE_IDS);
    for (const coreId of CORE_SHIPPED_MODULE_IDS) {
      const entry = REGISTRY_BY_ID[coreId];
      assert.notEqual(entry.milestone, 'M4');
      assert.ok(!entry.optional, `Core module ${coreId} must not be marked optional`);
      for (const prereq of entry.prerequisites) {
        assert.ok(!m4Set.has(prereq), `Core module ${coreId} must never depend on M4 elective ${prereq}`);
      }
    }

    for (const m4Id of M4_MODULE_IDS) {
      assert.equal(REGISTRY_BY_ID[m4Id].optional, true, `M4 module ${m4Id} must be marked optional`);
    }

    // Ensure no core module contains modelEV items
    for (const mod of ALL_SHIPPED_MODULES) {
      if (!m4Set.has(mod.moduleId)) {
        for (const item of mod.assessmentItems) {
          assert.equal(item.kind, 'exact');
        }
      }
    }
    assert.equal(CURRICULUM_REGISTRY.length, 32);
  });
});
