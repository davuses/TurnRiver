import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { triggerHaptic } from './haptics';

describe('triggerHaptic', () => {
  it('invokes navigator.vibrate with semantic patterns when enabled and reduced motion is off', () => {
    const calls: Array<number | number[]> = [];
    const origNav = globalThis.navigator;
    const origWin = globalThis.window;

    Object.defineProperty(globalThis, 'navigator', {
      value: {
        vibrate: (pattern: number | number[]) => {
          calls.push(pattern);
          return true;
        },
      },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: {
        matchMedia: () => ({ matches: false }),
      },
      configurable: true,
    });

    try {
      assert.equal(triggerHaptic('check', true), true);
      assert.deepEqual(calls[0], [12, 55, 12]);

      assert.equal(triggerHaptic('tick', true), true);
      assert.equal(calls[1], 8);

      assert.equal(triggerHaptic('chip', false), false);
      assert.equal(calls.length, 2);
    } finally {
      Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
      Object.defineProperty(globalThis, 'window', { value: origWin, configurable: true });
    }
  });

  it('no-ops when prefers-reduced-motion is active', () => {
    let called = false;
    const origNav = globalThis.navigator;
    const origWin = globalThis.window;

    Object.defineProperty(globalThis, 'navigator', {
      value: {
        vibrate: () => {
          called = true;
          return true;
        },
      },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: {
        matchMedia: () => ({ matches: true }),
      },
      configurable: true,
    });

    try {
      assert.equal(triggerHaptic('allin', true), false);
      assert.equal(called, false);
    } finally {
      Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
      Object.defineProperty(globalThis, 'window', { value: origWin, configurable: true });
    }
  });

  it('no-ops before first user gesture when userActivation.hasBeenActive is false', () => {
    let called = false;
    const origNav = globalThis.navigator;
    const origWin = globalThis.window;

    Object.defineProperty(globalThis, 'navigator', {
      value: {
        userActivation: { hasBeenActive: false },
        vibrate: () => {
          called = true;
          return true;
        },
      },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: {
        matchMedia: () => ({ matches: false }),
      },
      configurable: true,
    });

    try {
      assert.equal(triggerHaptic('turn', true), false);
      assert.equal(called, false);
    } finally {
      Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
      Object.defineProperty(globalThis, 'window', { value: origWin, configurable: true });
    }
  });
});
