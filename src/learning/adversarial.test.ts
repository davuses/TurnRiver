import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_SHIPPED_MODULES, PLACEMENT_QUESTIONS, evaluatePlacementDiagnostic } from '../content/index';
import { gradeExactChoiceItem, gradeRubricItem } from './grader';
import {
  createEmptyModuleRecord,
  evaluateModuleMastery,
  recordExactAttempt,
  recordRubricAttempt,
} from './mastery';
import { ordered } from './options';
import {
  POSTFLOP_BLUEPRINTS,
  evaluatePostflopDecision,
  generatePostflopSpotById,
} from '../poker/postflopSpots';

const CORE_MODULES = ALL_SHIPPED_MODULES.filter((m) => !m.moduleId.startsWith('A'));

type SelectorPolicy = (
  options: readonly { id: string; label: { en: string } }[],
  rng: () => number
) => string;

function runCurriculumPolicy(seed: number, select: SelectorPolicy): number {
  let state = (seed ^ 0x9e3779b9) >>> 0;
  const rng = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };

  let demonstrated = 0;
  for (let mIdx = 0; mIdx < CORE_MODULES.length; mIdx++) {
    const mod = CORE_MODULES[mIdx];
    let rec = createEmptyModuleRecord(mod.moduleId);
    const modSeed = (seed + mIdx * 7919) >>> 0;

    mod.assessmentItems.forEach((item, idx) => {
      const disp = ordered(item.options, (o) => o.id === item.expectedOptionId, modSeed, idx);
      const chosenId = select(disp, rng);
      const grade = gradeExactChoiceItem(item, chosenId, { hinted: false });
      rec = recordExactAttempt(rec, mod, grade);
    });

    (mod.rubricItems ?? []).forEach((item, idx) => {
      const dispActions = ordered(
        item.actionOptions,
        (o) => item.acceptedAlternatives.includes(o.id),
        modSeed + 17,
        idx
      );
      const dispReasons = ordered(
        item.reasoningOptions,
        (o) => item.requiredReasoningIds.includes(o.id),
        modSeed + 31,
        idx
      );
      const chosenAction = select(dispActions, rng);
      const chosenReason = select(dispReasons, rng);
      const grade = gradeRubricItem(item, chosenAction, [chosenReason], { hinted: false });
      rec = recordRubricAttempt(rec, mod, grade);
    });

    if (evaluateModuleMastery(rec, mod).isDemonstrated) {
      demonstrated += 1;
    }
  }
  return demonstrated;
}

describe('Phase 2 Adversarial Assessment Verification (A1, A2, A4)', () => {
  it('A1: always-first, always-last, and random displayed policies cannot certify core curriculum or placement', () => {
    const seeds = [101, 2023, 44917, 88213, 133791];
    for (const seed of seeds) {
      // Placement always-first on displayed order must not skip all 6 modules
      const placementAnswers: Record<string, string> = {};
      PLACEMENT_QUESTIONS.forEach((q, idx) => {
        const disp = ordered(q.options, (o) => o.id === q.expectedOptionId, seed, idx);
        placementAnswers[q.id] = disp[0].id;
      });
      const placementRes = evaluatePlacementDiagnostic(placementAnswers);
      assert.ok(
        placementRes.suggestedSkipModules.length < 6,
        `Seed ${seed}: always-first placement unexpectedly skipped all 6 modules`
      );

      // Core modules: none of the blind positional/random policies may certify >= 25% of core
      const firstCount = runCurriculumPolicy(seed, (opts) => opts[0].id);
      const lastCount = runCurriculumPolicy(seed, (opts) => opts[opts.length - 1].id);
      const randomCount = runCurriculumPolicy(
        seed,
        (opts, rng) => opts[Math.floor(rng() * opts.length)].id
      );

      assert.ok(firstCount <= 4, `Seed ${seed}: always-first certified ${firstCount}/29 core modules`);
      assert.ok(lastCount <= 4, `Seed ${seed}: always-last certified ${lastCount}/29 core modules`);
      assert.ok(randomCount <= 4, `Seed ${seed}: random certified ${randomCount}/29 core modules`);
    }
  });

  it('A1: 12/12 genuine placement routes to S01 (Stage 2) instead of falling back to F01', () => {
    const perfect: Record<string, string> = {};
    for (const q of PLACEMENT_QUESTIONS) perfect[q.id] = q.expectedOptionId;
    const res = evaluatePlacementDiagnostic(perfect);
    assert.equal(res.suggestedSkipModules.length, 6);
    assert.equal(res.firstRecommendedModule, 'S01');
  });

  it('A2: immediate retry after wrong answer or after hint reveal NEVER earns independent mastery', () => {
    let retryCertified = 0;
    let hintRetryCertified = 0;

    for (const mod of CORE_MODULES) {
      // Policy 1: wrong first attempt -> immediate correct retry
      let recRetry = createEmptyModuleRecord(mod.moduleId);
      for (const item of mod.assessmentItems) {
        const wrong = item.options.find((o) => o.id !== item.expectedOptionId) ?? item.options[0];
        recRetry = recordExactAttempt(recRetry, mod, gradeExactChoiceItem(item, wrong.id, { hinted: false }));
        recRetry = recordExactAttempt(
          recRetry,
          mod,
          gradeExactChoiceItem(item, item.expectedOptionId, { hinted: false })
        );
      }
      for (const item of mod.rubricItems ?? []) {
        const wrongAct =
          item.actionOptions.find((o) => !item.acceptedAlternatives.includes(o.id)) ??
          item.actionOptions[0];
        recRetry = recordRubricAttempt(
          recRetry,
          mod,
          gradeRubricItem(item, wrongAct.id, [], { hinted: false })
        );
        recRetry = recordRubricAttempt(
          recRetry,
          mod,
          gradeRubricItem(item, item.acceptedAlternatives[0], [...item.requiredReasoningIds], { hinted: false })
        );
      }
      if (evaluateModuleMastery(recRetry, mod).isDemonstrated) retryCertified += 1;

      // Policy 2: hinted correct first attempt -> immediate unhinted retry
      let recHint = createEmptyModuleRecord(mod.moduleId);
      for (const item of mod.assessmentItems) {
        recHint = recordExactAttempt(
          recHint,
          mod,
          gradeExactChoiceItem(item, item.expectedOptionId, { hinted: true })
        );
        recHint = recordExactAttempt(
          recHint,
          mod,
          gradeExactChoiceItem(item, item.expectedOptionId, { hinted: false })
        );
      }
      for (const item of mod.rubricItems ?? []) {
        recHint = recordRubricAttempt(
          recHint,
          mod,
          gradeRubricItem(item, item.acceptedAlternatives[0], [...item.requiredReasoningIds], { hinted: true })
        );
        recHint = recordRubricAttempt(
          recHint,
          mod,
          gradeRubricItem(item, item.acceptedAlternatives[0], [...item.requiredReasoningIds], { hinted: false })
        );
      }
      if (evaluateModuleMastery(recHint, mod).isDemonstrated) hintRetryCertified += 1;
    }

    assert.equal(retryCertified, 0, 'Retry-after-wrong must certify 0 core modules');
    assert.equal(hintRetryCertified, 0, 'Hinted-then-retry must certify 0 core modules');
  });

  it('A2: genuinely correct first-attempt unhinted responses certify all 29 core modules', () => {
    let certified = 0;
    for (const mod of CORE_MODULES) {
      let rec = createEmptyModuleRecord(mod.moduleId);
      for (const item of mod.assessmentItems) {
        rec = recordExactAttempt(
          rec,
          mod,
          gradeExactChoiceItem(item, item.expectedOptionId, { hinted: false })
        );
      }
      for (const item of mod.rubricItems ?? []) {
        rec = recordRubricAttempt(
          rec,
          mod,
          gradeRubricItem(item, item.acceptedAlternatives[0], [...item.requiredReasoningIds], { hinted: false })
        );
      }
      if (evaluateModuleMastery(rec, mod).isDemonstrated) certified += 1;
    }
    assert.equal(certified, CORE_MODULES.length);
  });

  it('A4: postflop trainer rejects river draw-outs contradiction and caps score on wrong reasoning', () => {
    let riverChecked = 0;
    for (const bp of POSTFLOP_BLUEPRINTS) {
      const spot = generatePostflopSpotById(bp.id, { preserveSuits: true })!;
      const bestAction = [...spot.actions].sort((a, b) => b.frequency - a.frequency)[0].action;

      if (spot.street === 'river') {
        riverChecked += 1;
        const contradictory = evaluatePostflopDecision(spot, bestAction, 'draws_implied_odds');
        assert.equal(contradictory.reasoningPassed, false);
        assert.equal(contradictory.reasoningContradiction, true);
        assert.notEqual(contradictory.grade, 'Optimal');
        assert.notEqual(contradictory.grade, 'Acceptable');
        assert.ok(contradictory.accuracyScore <= 40);
      }

      const aligned = evaluatePostflopDecision(spot, bestAction, spot.decisiveDetail);
      assert.equal(aligned.reasoningPassed, true);
      assert.equal(aligned.grade, 'Optimal');
      assert.equal(aligned.accuracyScore, 100);
    }
    assert.ok(riverChecked >= 5);
  });
});
