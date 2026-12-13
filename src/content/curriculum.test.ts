import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_SHIPPED_MODULES,
  CANONICAL_31_IDS,
  CORE_SHIPPED_MODULE_IDS,
  CURRICULUM_REGISTRY,
  GLOSSARY_ENTRIES,
  LEARNING_PATH_ORDER,
  LEARNING_PATH_STAGES,
  M1_MODULE_IDS,
  M2_MODULE_IDS,
  M3_MODULE_IDS,
  M4_MODULE_IDS,
  PLACEMENT_QUESTIONS,
  REGISTRY_BY_ID,
  SHIPPED_MODULE_BY_ID,
  SHIPPED_MODULE_IDS,
  evaluatePlacementDiagnostic,
  validateCurriculumDag,
} from './index';
import { MODULE_MASTERY_META } from './moduleMasteryMeta';
import { loadModuleContent } from './moduleLoader';
import { getCuratedM2ReplayHands } from '../opponents/scriptedOpponents';
import { assertValidUniqueCards, compareTwoHoldemHands, parseCardCodes } from '../domain';
import { gradeRubricItem } from '../learning/grader';

describe('TST-12: Curriculum Graph, Schema & Provenance Verification (M1 + M2 + M3)', () => {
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

  it('orders LEARNING_PATH_STAGES with all 32 modules and zero prerequisite inversions', () => {
    assert.equal(LEARNING_PATH_STAGES.length, 4);
    assert.equal(LEARNING_PATH_ORDER.length, 32);
    assert.equal(new Set(LEARNING_PATH_ORDER).size, 32, 'Duplicate module in LEARNING_PATH_ORDER');

    const indexById = new Map(LEARNING_PATH_ORDER.map((id, idx) => [id, idx]));
    const inversions: string[] = [];
    for (const id of LEARNING_PATH_ORDER) {
      const idx = indexById.get(id)!;
      for (const prereq of REGISTRY_BY_ID[id].prerequisites) {
        const prereqIdx = indexById.get(prereq);
        if (prereqIdx === undefined || prereqIdx >= idx) {
          inversions.push(`${id} (pos ${idx}) depends on ${prereq} (pos ${prereqIdx})`);
        }
      }
    }
    assert.deepEqual(inversions, [], `Prerequisite inversions in LEARNING_PATH_ORDER:\n${inversions.join('\n')}`);
  });

  it('ships all 29 core M1-M3 modules plus 3 optional M4 electives with zero draft modules shipped', () => {
    const shippedInRegistry = CURRICULUM_REGISTRY.filter((m) => m.shipped).map((m) => m.id);
    assert.deepEqual(shippedInRegistry, [...SHIPPED_MODULE_IDS]);
    assert.equal(M1_MODULE_IDS.length, 7);
    assert.equal(M2_MODULE_IDS.length, 7);
    assert.equal(M3_MODULE_IDS.length, 15);
    assert.equal(M4_MODULE_IDS.length, 3);
    assert.equal(CORE_SHIPPED_MODULE_IDS.length, 29);
    assert.equal(SHIPPED_MODULE_IDS.length, 32);

    for (const entry of CURRICULUM_REGISTRY) {
      assert.equal(entry.shipped, true, `Module ${entry.id} should be shipped in M4`);
      assert.notEqual(entry.reviewStatus, 'draft', `Shipped module ${entry.id} cannot be draft`);
      assert.ok(SHIPPED_MODULE_BY_ID[entry.id], `Shipped module ${entry.id} missing content`);
    }
  });

  it('validates every shipped M1+M2+M3 module has objectives, worked example, prediction, full coverage, unique cards, and bilingual copy', () => {
    for (const mod of ALL_SHIPPED_MODULES) {
      assert.ok(mod.objectives.length >= 2, `${mod.moduleId} needs objectives`);
      assert.ok(mod.assumptions.length >= 1, `${mod.moduleId} needs assumptions`);
      assert.ok(mod.failureModes.length >= 1, `${mod.moduleId} needs failureModes`);
      assert.ok(mod.explanation.length >= 1, `${mod.moduleId} needs explanation`);
      assert.ok(mod.workedExample.walkthrough.length >= 1, `${mod.moduleId} needs worked example`);
      assert.ok(
        mod.predictionPrompt.options.some((o) => o.id === mod.predictionPrompt.correctOptionId),
        `${mod.moduleId} predictionPrompt must have valid correctOptionId`
      );

      const entry = REGISTRY_BY_ID[mod.moduleId];
      const coveredObjectives = new Set<string>();

      const validateRubricItems = (minCount: number) => {
        const rubricItems = mod.rubricItems ?? [];
        assert.ok(
          rubricItems.length >= minCount,
          `${mod.moduleId} needs >=${minCount} rubric items (got ${rubricItems.length})`
        );
        const byId = new Set(rubricItems.map((r) => r.itemId));
        let hasCounterfactual = false;
        for (const r of rubricItems) {
          assert.equal(r.moduleId, mod.moduleId);
          assert.notEqual(r.reviewStatus, 'draft');
          assert.ok(r.prompt.en.length > 0 && r.prompt['zh-CN'].length > 0);
          assert.ok(r.acceptedAlternatives.length >= 1);
          assert.ok(r.requiredReasoningIds.length >= 1);
          if (r.counterfactualVariantId) {
            hasCounterfactual = true;
            assert.ok(
              byId.has(r.counterfactualVariantId),
              `${r.itemId} counterfactualVariantId ${r.counterfactualVariantId} not found in ${mod.moduleId}`
            );
          }
          for (const alt of r.acceptedAlternatives) {
            assert.ok(
              r.actionOptions.some((o) => o.id === alt),
              `${r.itemId} acceptedAlternative ${alt} not in actionOptions`
            );
          }
          for (const objId of r.objectiveIds) coveredObjectives.add(objId);
          if (r.cards) {
            const allCards = [
              ...(r.cards.hero ?? []),
              ...(r.cards.villain ?? []),
              ...(r.cards.board ?? []),
            ];
            assertValidUniqueCards(parseCardCodes(allCards), r.itemId);
          }
        }
        assert.ok(hasCounterfactual, `${mod.moduleId} must include at least one counterfactual rubric pair`);
      };

      const validateExactItems = (minCount: number) => {
        assert.ok(
          mod.assessmentItems.length >= minCount,
          `${mod.moduleId} needs >=${minCount} unseen assessment items (got ${mod.assessmentItems.length})`
        );

        const criticalTagsUsed = new Set<string>();

        for (const item of mod.assessmentItems) {
          assert.equal(item.moduleId, mod.moduleId);
          assert.ok(item.prompt.en.length > 0 && item.prompt['zh-CN'].length > 0);
          assert.ok(
            item.options.some((o) => o.id === item.expectedOptionId),
            `${item.itemId} expectedOptionId not in options`
          );
          assert.ok(item.feedbackByError.default, `${item.itemId} missing default error feedback`);

          for (const objId of item.objectiveIds) coveredObjectives.add(objId);
          for (const tag of item.criticalTags) criticalTagsUsed.add(tag);

          if (item.cards) {
            const allCards = [
              ...(item.cards.hero ?? []),
              ...(item.cards.villain ?? []),
              ...(item.cards.board ?? []),
            ];
            assertValidUniqueCards(parseCardCodes(allCards), item.itemId);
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
            assert.equal(cmp.winner, item.oracleCheck.expectedWinner, `Oracle mismatch on ${item.itemId}`);
            assert.equal(item.expectedOptionId, item.oracleCheck.expectedWinner);
          }
        }

        // Every critical tag used in unseen items must have at least one fresh remediation item
        for (const tag of criticalTagsUsed) {
          const hasRem = mod.remediationItems.some(
            (r) => r.isRemediationPool && r.criticalTags.includes(tag)
          );
          assert.ok(hasRem, `${mod.moduleId} critical tag ${tag} has no fresh remediation item`);
        }
      };

      if (entry.assessmentKind === 'rubric') {
        validateRubricItems(3);
      } else if (entry.assessmentKind === 'mixed') {
        validateExactItems(2);
        validateRubricItems(2);
      } else {
        validateExactItems(6);
      }

      for (const obj of mod.objectives) {
        assert.ok(
          coveredObjectives.has(obj.id),
          `${mod.moduleId} objective ${obj.id} has no unseen assessment item`
        );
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

    const missF03 = { ...allCorrect, 'pl-f03-1': 'b' };
    const resMiss = evaluatePlacementDiagnostic(missF03);
    assert.ok(!resMiss.suggestedSkipModules.includes('F03'));
    assert.ok(resMiss.routedModules.includes('F03'));
    assert.equal(resMiss.firstRecommendedModule, 'F03');
  });

  it('provides non-censored glossary entries for M1, M2, M3 core, and advanced reference concepts', () => {
    const m1Core = GLOSSARY_ENTRIES.filter((g) => g.category === 'core_m1');
    const m2Core = GLOSSARY_ENTRIES.filter((g) => g.category === 'core_m2');
    const m3Core = GLOSSARY_ENTRIES.filter((g) => g.category === 'core_m3');
    const ref = GLOSSARY_ENTRIES.filter((g) => g.category === 'reference_advanced');
    assert.ok(m1Core.length >= 8);
    assert.ok(m2Core.length >= 6);
    assert.ok(m3Core.length >= 10);
    assert.ok(ref.length >= 3);
  });
});

describe('TST-13 (M2 + M3): Rubric Grading & Counterfactual Validity', () => {
  it('awards full credit to multiple equally supported alternatives and flips feedback across counterfactual seat variants', () => {
    const s01 = SHIPPED_MODULE_BY_ID['S01']!;
    const rubItems = s01.rubricItems!;

    // Counterfactual pair: same K9o in UTG (1A) vs BTN (1B)
    const utgItem = rubItems.find((i) => i.itemId === 'S01-RUB-1A')!;
    const btnItem = rubItems.find((i) => i.itemId === 'S01-RUB-1B')!;
    assert.equal(utgItem.counterfactualVariantId, btnItem.itemId);
    assert.notDeepEqual(utgItem.acceptedAlternatives, btnItem.acceptedAlternatives);

    const openUtg = gradeRubricItem(utgItem, 'open_raise', ['five_behind']);
    const openBtn = gradeRubricItem(btnItem, 'open_raise', ['only_blinds_ip']);
    assert.equal(openUtg.actionAccepted, false);
    assert.equal(openBtn.passed, true);

    // Multi-alternative rubric (S01-RUB-3): both bet_value and check_back earn full credit
    const ipItem = rubItems.find((i) => i.itemId === 'S01-RUB-3')!;
    const betRes = gradeRubricItem(ipItem, 'bet_value', ['ip_flexibility']);
    const checkRes = gradeRubricItem(ipItem, 'check_back', ['ip_flexibility']);
    const misconceptionRes = gradeRubricItem(ipItem, 'check_back', ['ip_flexibility', 'shove_to_protect']);
    assert.equal(betRes.passed, true);
    assert.equal(checkRes.passed, true);
    assert.equal(misconceptionRes.passed, false);
    assert.equal(misconceptionRes.disqualifiedByMisconception, true);
  });

  it('verifies M3 counterfactual opponent-profile flip (S05 & S11) and outcome-blind grading', () => {
    // S05: Identical river K9624 with QJh vs. Calling Station (check/give up) vs. Tight Folder (bluff 75%)
    const s05 = SHIPPED_MODULE_BY_ID['S05']!.rubricItems!;
    const vsStation = s05.find((i) => i.itemId === 'S05-RUB-1A')!;
    const vsFolder = s05.find((i) => i.itemId === 'S05-RUB-1B')!;
    assert.deepEqual(vsStation.cards, vsFolder.cards);
    assert.equal(vsStation.counterfactualVariantId, vsFolder.itemId);
    assert.notDeepEqual(vsStation.acceptedAlternatives, vsFolder.acceptedAlternatives);

    const stationGiveUp = gradeRubricItem(vsStation, 'check_giveup', ['no_fold_eq']);
    const folderGiveUp = gradeRubricItem(vsFolder, 'check_giveup', ['exceeds_alpha']);
    const folderBluff = gradeRubricItem(vsFolder, 'bluff_75', ['exceeds_alpha']);
    assert.equal(stationGiveUp.passed, true);
    assert.equal(folderGiveUp.passed, false);
    assert.equal(folderBluff.passed, true);

    // S11: Identical river K9624 with AK vs. Nit (fold) vs. LAG (call)
    const s11 = SHIPPED_MODULE_BY_ID['S11']!.rubricItems!;
    const vsNit = s11.find((i) => i.itemId === 'S11-RUB-1A')!;
    const vsLag = s11.find((i) => i.itemId === 'S11-RUB-1B')!;
    assert.deepEqual(vsNit.cards, vsLag.cards);
    assert.equal(gradeRubricItem(vsNit, 'fold_nit', ['nit_underbluffs_xr']).passed, true);
    assert.equal(gradeRubricItem(vsLag, 'call_lag', ['lag_overbluffs']).passed, true);
    assert.equal(gradeRubricItem(vsLag, 'fold_lag', ['lag_overbluffs']).passed, false);

    // M4 A01: Identical AJo 15bb cash (call) vs tournament stone bubble (fold)
    const a01 = SHIPPED_MODULE_BY_ID['A01']!.rubricItems!;
    const a01Cash = a01.find((i) => i.itemId === 'A01-RUB-1A')!;
    const a01Bubble = a01.find((i) => i.itemId === 'A01-RUB-1B')!;
    assert.deepEqual(a01Cash.cards, a01Bubble.cards);
    assert.equal(gradeRubricItem(a01Cash, 'call_cash', ['cash_linear']).passed, true);
    assert.equal(gradeRubricItem(a01Bubble, 'fold_bubble', ['icm_overrides']).passed, true);
    assert.equal(gradeRubricItem(a01Bubble, 'call_bubble', ['icm_overrides']).passed, false);

    // M4 A02: Identical river KQo vs balanced opponent (call) vs Nit (exploitative fold)
    const a02 = SHIPPED_MODULE_BY_ID['A02']!.rubricItems!;
    const a02Bal = a02.find((i) => i.itemId === 'A02-RUB-1A')!;
    const a02Nit = a02.find((i) => i.itemId === 'A02-RUB-1B')!;
    assert.deepEqual(a02Bal.cards, a02Nit.cards);
    assert.equal(gradeRubricItem(a02Bal, 'call_top_bc', ['balanced_mdf']).passed, true);
    assert.equal(gradeRubricItem(a02Nit, 'exploit_fold', ['underbluff_exploit']).passed, true);
    assert.equal(gradeRubricItem(a02Nit, 'call_for_mdf', ['underbluff_exploit']).passed, false);
  });

  it('keeps lightweight MODULE_MASTERY_META and dynamic moduleLoader in exact sync with ALL_SHIPPED_MODULES', async () => {
    for (const mod of ALL_SHIPPED_MODULES) {
      const meta = MODULE_MASTERY_META[mod.moduleId];
      assert.ok(meta, `Missing MODULE_MASTERY_META entry for ${mod.moduleId}`);
      assert.deepEqual(
        meta.objectiveIds,
        mod.objectives.map((o) => o.id)
      );
      assert.deepEqual(
        meta.exactItemIds,
        mod.assessmentItems.map((i) => i.itemId)
      );
      assert.deepEqual(
        meta.rubricItemIds,
        (mod.rubricItems ?? []).map((i) => i.itemId)
      );
      assert.deepEqual(
        meta.counterfactualRubricItemIds,
        (mod.rubricItems ?? []).filter((i) => Boolean(i.counterfactualVariantId)).map((i) => i.itemId)
      );

      const loaded = await loadModuleContent(mod.moduleId);
      assert.equal(loaded.moduleId, mod.moduleId);
    }
  });

  it('C7: validates that every module widgetPresetId resolves to a real registered preset (zero silent fallbacks)', () => {
    const validReplayIds = new Set(getCuratedM2ReplayHands().map((h) => h.id));
    const validContrastIds = new Set([
      'f08_cash_vs_live_etiquette',
      's04_texture_contrast',
      's05_bet_vs_check',
      's06_spr_geometry',
      's07_flop_contrast',
      's08_turn_scare_card',
      's09_river_terminal',
      's10_hu_vs_multiway',
      's11_opponent_exploit',
      's12_capstone_transfer',
      'r01_variance_tilt',
      'a01_icm_bubble_pressure',
    ]);
    const validRangeIds = new Set([
      'm01_combo_weights',
      's02_blocker_audit',
      's03_preflop_open',
      's02_board_removal',
    ]);
    const validGuidedTableIds = new Set([
      'f04_positions',
      'f05_lifecycle',
      'f06_sizing',
      'f06_short_bb',
    ]);
    const validSidePotIds = new Set([
      'FIX-POT-DEAD',
      'FIX-POT-CASCADE',
      'FIX-POT-ODD',
    ]);
    const validOutsLabIds = new Set([
      'dirty_oesd',
      'flush_draw_flop',
      'ak_vs_qq_turn',
    ]);
    const validPotOddsIds = new Set([
      'half_pot_river',
      'm05_half_pot',
      'third_pot',
      'bluff_alpha',
      'implied_odds',
    ]);

    for (const mod of ALL_SHIPPED_MODULES) {
      if (!mod.widgetPresetId) continue;
      if (mod.widgetKind === 'hand_replayer') {
        assert.ok(
          validReplayIds.has(mod.widgetPresetId),
          `Module ${mod.moduleId} references unknown hand_replayer preset "${mod.widgetPresetId}"`
        );
      } else if (mod.widgetKind === 'contrast_trainer') {
        assert.ok(
          validContrastIds.has(mod.widgetPresetId),
          `Module ${mod.moduleId} references unknown contrast_trainer preset "${mod.widgetPresetId}"`
        );
      } else if (mod.widgetKind === 'range_painter') {
        assert.ok(
          validRangeIds.has(mod.widgetPresetId),
          `Module ${mod.moduleId} references unknown range_painter preset "${mod.widgetPresetId}"`
        );
      } else if (mod.widgetKind === 'guided_table') {
        assert.ok(
          validGuidedTableIds.has(mod.widgetPresetId),
          `Module ${mod.moduleId} references unknown guided_table preset "${mod.widgetPresetId}"`
        );
      } else if (mod.widgetKind === 'sidepot_slicer') {
        assert.ok(
          validSidePotIds.has(mod.widgetPresetId),
          `Module ${mod.moduleId} references unknown sidepot_slicer preset "${mod.widgetPresetId}"`
        );
      } else if (mod.widgetKind === 'outs_lab') {
        assert.ok(
          validOutsLabIds.has(mod.widgetPresetId),
          `Module ${mod.moduleId} references unknown outs_lab preset "${mod.widgetPresetId}"`
        );
      } else if (mod.widgetKind === 'pot_odds_workbench') {
        assert.ok(
          validPotOddsIds.has(mod.widgetPresetId),
          `Module ${mod.moduleId} references unknown pot_odds_workbench preset "${mod.widgetPresetId}"`
        );
      }
    }
  });

  it('hygiene: zero internal spec markers leak into user-facing module content or glossary', () => {
    const forbidden = [
      /SPEC_V2/i,
      /\bREQ-[A-Z]+-\d+/i,
      /\bFIX-POT-[A-Z]+/i,
      /digital-nlhe-cash-v1/i,
      /\(R02\)/,
      /\(R08\)/,
      /Misconception #\d+/i,
      /误区 #\d+/,
      /reference oracle/i,
      /参考预言机/,
      /ts-fsrs/i,
      /Schema v2/i,
      /\bHIGH_CARD\b/,
      /\bSTRAIGHT_FLUSH\b/,
      /\bvoluntaryPreflopPuts\b/,
      /\beligibleDealtHands\b/,
      /\bInternalHandLog\b/,
      /\bPRNG\b/,
    ];

    const collectStrings = (val: unknown, path: string, out: Array<{ path: string; text: string }>) => {
      if (typeof val === 'string') {
        out.push({ path, text: val });
        return;
      }
      if (Array.isArray(val)) {
        val.forEach((v, i) => collectStrings(v, `${path}[${i}]`, out));
        return;
      }
      if (val && typeof val === 'object') {
        for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
          // Skip internal IDs (widgetPresetId, fixtureId, itemId, scenarioId, etc.)
          if (k === 'widgetPresetId' || k === 'fixtureId' || k === 'itemId' || k === 'id' || k === 'scenarioId') {
            continue;
          }
          collectStrings(v, `${path}.${k}`, out);
        }
      }
    };

    const hits: string[] = [];
    for (const mod of ALL_SHIPPED_MODULES) {
      const strs: Array<{ path: string; text: string }> = [];
      collectStrings(mod, mod.moduleId, strs);
      for (const { path, text } of strs) {
        for (const rx of forbidden) {
          if (rx.test(text)) {
            hits.push(`${path}: matched ${rx} in "${text.slice(0, 80)}"`);
          }
        }
      }
    }
    for (const entry of GLOSSARY_ENTRIES) {
      const strs: Array<{ path: string; text: string }> = [];
      collectStrings(entry, `glossary.${entry.id}`, strs);
      for (const { path, text } of strs) {
        for (const rx of forbidden) {
          if (rx.test(text)) {
            hits.push(`${path}: matched ${rx} in "${text.slice(0, 80)}"`);
          }
        }
      }
    }
    assert.deepEqual(hits, [], `Leaked internal spec tokens found:\n${hits.join('\n')}`);
  });
});
