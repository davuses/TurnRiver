import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_31_IDS,
  CURRICULUM_REGISTRY,
  GLOSSARY_ENTRIES,
  M1_MODULE_IDS,
  PLACEMENT_QUESTIONS,
  REGISTRY_BY_ID,
  SHIPPED_M1_MODULES,
  SHIPPED_MODULE_BY_ID,
  evaluatePlacementDiagnostic,
  validateCurriculumDag,
} from './index';
import { assertValidUniqueCards, compareTwoHoldemHands, parseCardCodes } from '../domain';

describe('TST-12: Curriculum Graph, Schema & Provenance Verification', () => {
  it('preserves all 31 canonical module IDs plus R01-intro', () => {
    assert.equal(CANONICAL_31_IDS.length, 31);
    assert.ok(REGISTRY_BY_ID['R01-intro'], 'R01-intro must exist in registry');
    assert.equal(CURRICULUM_REGISTRY.length, 32);

    const expected31 = [
      'F01', 'F02', 'F03', 'F04', 'F05', 'F06', 'F07', 'F08',
      'M01', 'M02', 'M03', 'M04', 'M05', 'M06', 'M07',
      'S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10', 'S11', 'S12',
      'R01',
      'A01', 'A02', 'A03',
    ];
    for (const id of expected31) {
      assert.ok(id in REGISTRY_BY_ID, `Missing canonical module ID: ${id}`);
    }
  });

  it('has a valid acyclic prerequisite DAG', () => {
    const dag = validateCurriculumDag(CURRICULUM_REGISTRY);
    assert.equal(dag.valid, true, `DAG errors: ${dag.errors.join('; ')}`);
    assert.equal(dag.topologicalOrder.length, CURRICULUM_REGISTRY.length);
  });

  it('marks ONLY M1 modules (R01-intro, F01..F06) as shipped — zero placeholder lessons marked complete', () => {
    const shippedInRegistry = CURRICULUM_REGISTRY.filter((m) => m.shipped).map((m) => m.id);
    assert.deepEqual(shippedInRegistry, [...M1_MODULE_IDS]);

    for (const entry of CURRICULUM_REGISTRY) {
      if (entry.shipped) {
        assert.notEqual(entry.reviewStatus, 'draft', `Shipped module ${entry.id} cannot be draft`);
        assert.ok(SHIPPED_MODULE_BY_ID[entry.id], `Shipped module ${entry.id} missing content`);
      } else {
        assert.equal(
          SHIPPED_MODULE_BY_ID[entry.id],
          undefined,
          `Unshipped module ${entry.id} must not be in shipped map`
        );
      }
    }
  });

  it('validates every shipped M1 module has objectives, worked example, prediction, >=6 unseen items, objective coverage, remediation, and bilingual copy', () => {
    for (const mod of SHIPPED_M1_MODULES) {
      assert.ok(mod.objectives.length >= 2, `${mod.moduleId} needs objectives`);
      assert.ok(mod.assumptions.length >= 1, `${mod.moduleId} needs assumptions`);
      assert.ok(mod.failureModes.length >= 1, `${mod.moduleId} needs failureModes`);
      assert.ok(mod.explanation.length >= 1, `${mod.moduleId} needs explanation`);
      assert.ok(mod.workedExample.walkthrough.length >= 1, `${mod.moduleId} needs worked example`);
      assert.ok(
        mod.predictionPrompt.options.some((o) => o.id === mod.predictionPrompt.correctOptionId),
        `${mod.moduleId} predictionPrompt must have valid correctOptionId`
      );
      assert.ok(
        mod.assessmentItems.length >= 6,
        `${mod.moduleId} needs >=6 unseen assessment items (got ${mod.assessmentItems.length})`
      );

      // Every objective must be covered by >=1 unseen assessment item
      const coveredObjectives = new Set<string>();
      const criticalTagsUsed = new Set<string>();

      for (const item of mod.assessmentItems) {
        assert.equal(item.moduleId, mod.moduleId);
        assert.ok(item.prompt.en.length > 0 && item.prompt['zh-CN'].length > 0);
        assert.ok(
          item.options.some((o) => o.id === item.expectedOptionId),
          `${item.itemId} expectedOptionId not in options`
        );
        assert.ok(item.feedbackByError.default, `${item.itemId} missing default error feedback`);

        for (const objId of item.objectiveIds) {
          coveredObjectives.add(objId);
        }
        for (const tag of item.criticalTags) {
          criticalTagsUsed.add(tag);
        }

        // Validate cards uniqueness & oracle agreement if present
        if (item.cards) {
          const allCards = [
            ...(item.cards.hero ?? []),
            ...(item.cards.villain ?? []),
            ...(item.cards.board ?? []),
          ];
          const codes = parseCardCodes(allCards);
          assertValidUniqueCards(codes, item.itemId);
        }
        if (item.oracleCheck && item.oracleCheck.type === 'compare_two_hands') {
          const hero = parseCardCodes(item.oracleCheck.hero);
          const villain = parseCardCodes(item.oracleCheck.villain);
          const board = parseCardCodes(item.oracleCheck.board);
          const cmp = compareTwoHoldemHands(
            [hero[0], hero[1]],
            [villain[0], villain[1]],
            board
          );
          assert.equal(
            cmp.winner,
            item.oracleCheck.expectedWinner,
            `Oracle mismatch on ${item.itemId}`
          );
          assert.equal(item.expectedOptionId, item.oracleCheck.expectedWinner);
        }
      }

      for (const obj of mod.objectives) {
        assert.ok(
          coveredObjectives.has(obj.id),
          `${mod.moduleId} objective ${obj.id} has no unseen assessment item`
        );
      }

      // Every critical tag used in unseen items must have at least one fresh remediation item
      for (const tag of criticalTagsUsed) {
        const hasRem = mod.remediationItems.some(
          (r) => r.isRemediationPool && r.criticalTags.includes(tag)
        );
        assert.ok(hasRem, `${mod.moduleId} critical tag ${tag} has no fresh remediation item`);
      }
    }
  });

  it('validates Placement Diagnostic maps cleanly and never auto-bypasses R01-intro or S02..S12', () => {
    const allCorrect: Record<string, string> = {};
    for (const q of PLACEMENT_QUESTIONS) {
      assert.ok(q.targetModuleId in REGISTRY_BY_ID);
      assert.equal(
        REGISTRY_BY_ID[q.targetModuleId].bypassableByPlacement,
        true,
        `Placement question ${q.id} targets non-bypassable module ${q.targetModuleId}`
      );
      if (q.cards) {
        const allCards = [
          ...(q.cards.hero ?? []),
          ...(q.cards.villain ?? []),
          ...(q.cards.board ?? []),
        ];
        assertValidUniqueCards(parseCardCodes(allCards), q.id);
      }
      allCorrect[q.id] = q.expectedOptionId;
    }

    const res = evaluatePlacementDiagnostic(allCorrect);
    assert.ok(!res.suggestedSkipModules.includes('R01-intro'));
    assert.deepEqual(res.suggestedSkipModules.sort(), ['F01', 'F02', 'F03', 'F04', 'F05', 'F06']);

    // Failing one F03 question routes directly to F03 while keeping other modules suggested_skip
    const missF03 = { ...allCorrect, 'pl-f03-1': 'b' };
    const resMiss = evaluatePlacementDiagnostic(missF03);
    assert.ok(!resMiss.suggestedSkipModules.includes('F03'));
    assert.ok(resMiss.routedModules.includes('F03'));
    assert.equal(resMiss.firstRecommendedModule, 'F03');
  });

  it('provides non-censored glossary entries for both M1 core and advanced reference concepts', () => {
    const core = GLOSSARY_ENTRIES.filter((g) => g.category === 'core_m1');
    const ref = GLOSSARY_ENTRIES.filter((g) => g.category === 'reference_advanced');
    assert.ok(core.length >= 8);
    assert.ok(ref.length >= 3);
  });
});
