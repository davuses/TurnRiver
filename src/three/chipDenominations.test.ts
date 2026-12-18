import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  breakdownChipsByDenomination,
  buildCenterPotChipSpecs,
  buildSeatChipSpecs,
  getBetChipColorHex,
} from './chipDenominations';

describe('chipDenominations', () => {
  it('returns empty piles for zero, negative, or non-finite amounts (no ghost chips)', () => {
    assert.deepEqual(breakdownChipsByDenomination(0), []);
    assert.deepEqual(breakdownChipsByDenomination(-5), []);
    assert.deepEqual(breakdownChipsByDenomination(Number.NaN), []);
    assert.deepEqual(buildCenterPotChipSpecs(0), []);
    assert.deepEqual(buildSeatChipSpecs(0, 0, 0, 0.2, 0), []);
  });

  it('breaks a 100bb starting stack into rich multi-denomination piles instead of 2 sparse chips', () => {
    const piles = breakdownChipsByDenomination(100, { maxStacks: 3, minTotalChips: 4 });
    assert.ok(piles.length >= 2);
    const totalChips = piles.reduce((sum, p) => sum + p.chips, 0);
    assert.ok(totalChips >= 4);
    assert.equal(piles[0].colorHex, 0xd97706);
    assert.equal(piles[1].colorHex, 0x6d28d9);
  });

  it('renders proportional center pot stacks from blinds up to deep pots', () => {
    const blindPot = buildCenterPotChipSpecs(1.5);
    assert.ok(blindPot.length >= 1);
    const blindChips = blindPot.reduce((sum, s) => sum + s.chips, 0);

    const bigPot = buildCenterPotChipSpecs(86.5);
    assert.ok(bigPot.length >= 3);
    const bigChips = bigPot.reduce((sum, s) => sum + s.chips, 0);
    assert.ok(bigChips > blindChips);
    for (const s of bigPot) {
      assert.ok(s.chips >= 1 && s.chips <= 10);
    }
  });

  it('maps street bet sizes to escalating Paulson clay chip colors', () => {
    assert.equal(getBetChipColorHex(0.5), 0x991b1b); // crimson SB
    assert.equal(getBetChipColorHex(1), 0x0d7a55); // emerald BB
    assert.equal(getBetChipColorHex(4), 0x1d2432); // charcoal
    assert.equal(getBetChipColorHex(12), 0x6d28d9); // plum
    assert.equal(getBetChipColorHex(35), 0xd97706); // gold
  });
});
