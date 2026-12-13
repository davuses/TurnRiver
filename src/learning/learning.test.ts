import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SHIPPED_MODULE_BY_ID } from '../content';
import { parseCardCodes } from '../domain';
import {
  ExpandingIntervalScheduler,
  createEmptyModuleRecord,
  evaluateModuleMastery,
  gradeBestFiveSubset,
  gradeExactChoiceItem,
  gradeRubricItem,
  recordExactAttempt,
  recordRubricAttempt,
} from './index';

describe('Learning Engine: Exact Grader, Mastery (UD-06) & Spaced Review (UD-07)', () => {
  it('grades exact choice items deterministically with error-specific feedback', () => {
    const f03 = SHIPPED_MODULE_BY_ID.F03!;
    const q1 = f03.assessmentItems[0]; // board Royal Flush -> split

    const wrong = gradeExactChoiceItem(q1, 'villain');
    assert.equal(wrong.correct, false);
    assert.deepEqual(wrong.triggeredCriticalTags, ['BEST_FIVE_BOARD_PLAY']);
    assert.ok(wrong.feedback.en.includes('6th/7th'));

    const right = gradeExactChoiceItem(q1, 'split');
    assert.equal(right.correct, true);
    assert.deepEqual(right.triggeredCriticalTags, []);
  });

  it('accepts any equally ranked winning 5-card subset in gradeBestFiveSubset', () => {
    // 7 cards with two equally ranked K-high flushes or tied kickers (two 9s on board)
    // Board + hole: As Ah Kd Kc 9s 9h 2c -> Best 5 is A-A-K-K-9 (either 9s or 9h is equally valid!)
    const seven = parseCardCodes(['As', 'Ah', 'Kd', 'Kc', '9s', '9h', '2c']);
    const subsetWith9s = parseCardCodes(['As', 'Ah', 'Kd', 'Kc', '9s']);
    const subsetWith9h = parseCardCodes(['As', 'Ah', 'Kd', 'Kc', '9h']);
    const suboptimalWith2c = parseCardCodes(['As', 'Ah', 'Kd', 'Kc', '2c']);

    assert.equal(gradeBestFiveSubset(seven, subsetWith9s).correct, true);
    assert.equal(gradeBestFiveSubset(seven, subsetWith9h).correct, true);
    assert.equal(gradeBestFiveSubset(seven, suboptimalWith2c).correct, false);
  });

  it('excludes hinted attempts from mastery and requires fresh remediation pass to clear critical errors', () => {
    const r01 = SHIPPED_MODULE_BY_ID['R01-intro']!;
    let rec = createEmptyModuleRecord('R01-intro');

    // Answer item 1 with a hint -> should NOT grant unhinted pass
    const hintedGrade = gradeExactChoiceItem(r01.assessmentItems[0], r01.assessmentItems[0].expectedOptionId, {
      hinted: true,
    });
    rec = recordExactAttempt(rec, r01, hintedGrade);
    let summary = evaluateModuleMastery(rec, r01);
    assert.equal(summary.unhintedNovelPassed, 0);
    assert.equal(summary.isDemonstrated, false);

    // Miss item 1 unhinted -> triggers OUTCOME_BIAS critical tag
    const wrongGrade = gradeExactChoiceItem(r01.assessmentItems[0], 'yes', { hinted: false });
    rec = recordExactAttempt(rec, r01, wrongGrade);
    assert.ok(rec.unresolvedCriticalTags.includes('OUTCOME_BIAS'));

    // Now pass all 6 novel items unhinted (item 0 is a retry after hint+miss, so only items 1..5 are first-attempt independent passes)
    for (const item of r01.assessmentItems) {
      const pass = gradeExactChoiceItem(item, item.expectedOptionId, { hinted: false });
      rec = recordExactAttempt(rec, r01, pass);
    }

    // Immediate retry of revealed/hinted item 0 does NOT grant independent mastery credit (5/6 < 85%)
    summary = evaluateModuleMastery(rec, r01);
    assert.equal(summary.unhintedNovelPassed, 5);
    assert.equal(summary.isDemonstrated, false);
    assert.ok(summary.unresolvedCriticalTags.includes('OUTCOME_BIAS'));

    // Pass fresh remediation item unhinted -> clears OUTCOME_BIAS AND recovers independent mastery
    const remItem = r01.remediationItems.find((r) => r.criticalTags.includes('OUTCOME_BIAS'))!;
    const remPass = gradeExactChoiceItem(remItem, remItem.expectedOptionId, { hinted: false });
    rec = recordExactAttempt(rec, r01, remPass);

    summary = evaluateModuleMastery(rec, r01);
    assert.equal(summary.unresolvedCriticalTags.length, 0);
    assert.equal(summary.isDemonstrated, true);
    assert.equal(summary.band, 'demonstrated');
  });

  it('recovers mastery and clears non-first critical tags via fresh unhinted remediation (F01, F03, F06)', () => {
    const cases: Array<{ moduleId: 'F01' | 'F03' | 'F06'; missItemId: string; expectedTag: string }> = [
      { moduleId: 'F01', missItemId: 'f01-q2', expectedTag: 'SUIT_EQUALITY' },
      { moduleId: 'F03', missItemId: 'f03-q2', expectedTag: 'KICKER_LOGIC' },
      { moduleId: 'F06', missItemId: 'f06-q1', expectedTag: 'LEGAL_ACTION' },
    ];

    for (const c of cases) {
      const mod = SHIPPED_MODULE_BY_ID[c.moduleId]!;
      let rec = createEmptyModuleRecord(c.moduleId);

      for (const item of mod.assessmentItems) {
        if (item.itemId === c.missItemId) {
          const wrong = item.options.find((o) => o.id !== item.expectedOptionId)!;
          rec = recordExactAttempt(rec, mod, gradeExactChoiceItem(item, wrong.id, { hinted: false }));
          // Retrying the same spoiled item must NOT grant mastery
          rec = recordExactAttempt(rec, mod, gradeExactChoiceItem(item, item.expectedOptionId, { hinted: false }));
        } else {
          rec = recordExactAttempt(rec, mod, gradeExactChoiceItem(item, item.expectedOptionId, { hinted: false }));
        }
      }

      let summary = evaluateModuleMastery(rec, mod);
      assert.ok(summary.unresolvedCriticalTags.includes(c.expectedTag), `${c.moduleId} should flag ${c.expectedTag}`);
      assert.equal(summary.isDemonstrated, false, `${c.moduleId} retry alone must not certify`);

      // Passing the matching fresh remediation item unhinted clears the tag and recovers mastery
      const remItem = mod.remediationItems.find((r) => r.criticalTags.includes(c.expectedTag))!;
      assert.ok(remItem, `${c.moduleId} must have remediation item for ${c.expectedTag}`);
      rec = recordExactAttempt(rec, mod, gradeExactChoiceItem(remItem, remItem.expectedOptionId, { hinted: false }));

      summary = evaluateModuleMastery(rec, mod);
      assert.equal(summary.unresolvedCriticalTags.length, 0, `${c.moduleId} tag ${c.expectedTag} should be cleared`);
      assert.equal(summary.isDemonstrated, true, `${c.moduleId} should reach demonstrated after fresh remediation`);
    }
  });

  it('schedules expanding intervals [1, 3, 7, 21] and resets on lapse', () => {
    const scheduler = new ExpandingIntervalScheduler([1, 3, 7, 21]);
    const t0 = Date.UTC(2026, 11, 9, 0, 0, 0);

    const s1 = scheduler.schedule(null, 'F02', 'recall', true, t0);
    assert.equal(s1.intervalDays, 1);
    assert.equal(scheduler.isDue(s1, t0), false);
    assert.equal(scheduler.isDue(s1, t0 + 24 * 60 * 60 * 1000), true);

    for (let n = 1; n <= 6; n++) {
      assert.deepEqual(scheduler.schedule(s1, 'F02', 'recall', n !== 3, t0 + n * 10000), s1);
    }
    const s2 = scheduler.schedule(s1, 'F02', 'recall', true, Date.parse(s1.dueAt));
    assert.equal(s2.intervalDays, 3);

    const s3 = scheduler.schedule(s2, 'F02', 'recall', true, Date.parse(s2.dueAt));
    assert.equal(s3.intervalDays, 7);

    const s4 = scheduler.schedule(s3, 'F02', 'recall', true, Date.parse(s3.dueAt));
    assert.equal(s4.intervalDays, 21);

    const lapsed = scheduler.schedule(s4, 'F02', 'recall', false, Date.parse(s4.dueAt));
    assert.equal(lapsed.intervalDays, 1);
    assert.equal(lapsed.lapses, 1);
  });

  it('evaluates mixed modules (exact + rubric, e.g. S02) requiring both exact accuracy and counterfactual rubric pass', () => {
    const s02 = SHIPPED_MODULE_BY_ID.S02!;
    let rec = createEmptyModuleRecord('S02');

    // Pass all exact items in S02 — still NOT demonstrated because rubric items are not passed yet
    for (const item of s02.assessmentItems) {
      rec = recordExactAttempt(rec, s02, gradeExactChoiceItem(item, item.expectedOptionId));
    }
    assert.equal(evaluateModuleMastery(rec, s02).isDemonstrated, false);

    // Pass both counterfactual rubric items
    for (const rItem of s02.rubricItems!) {
      rec = recordRubricAttempt(
        rec,
        s02,
        gradeRubricItem(rItem, rItem.acceptedAlternatives[0], rItem.requiredReasoningIds)
      );
    }
    const summary = evaluateModuleMastery(rec, s02);
    assert.equal(summary.isDemonstrated, true);
    assert.equal(summary.band, 'demonstrated');
  });
});
