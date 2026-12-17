import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveTableActionShortcut,
  type TableShortcutContext,
  type TableShortcutKeyInput,
} from './actionShortcuts';

function makeKey(key: string, overrides: Partial<TableShortcutKeyInput> = {}): TableShortcutKeyInput {
  return {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    repeat: false,
    defaultPrevented: false,
    isComposing: false,
    ...overrides,
  };
}

function makeCtx(overrides: Partial<TableShortcutContext> = {}): TableShortcutContext {
  return {
    isHeroTurn: true,
    isShowdown: false,
    isWaitingOpponent: false,
    hasMatchFinished: false,
    shortcutsDisabled: false,
    hasOpenDialog: false,
    allInOrFoldOnly: false,
    raiseOpen: false,
    canFold: true,
    canCheck: false,
    canCall: true,
    canRaise: true,
    ...overrides,
  };
}

describe('Table Action Keyboard Shortcuts', () => {
  it('maps F, C, X, and R in standard 3-button mode respecting legality', () => {
    // Facing a bet: Fold (F), Call (C), Open Raise (R); X must NOT call
    const facingBet = makeCtx({ canFold: true, canCheck: false, canCall: true, canRaise: true });
    assert.equal(resolveTableActionShortcut(makeKey('f'), facingBet, null), 'fold');
    assert.equal(resolveTableActionShortcut(makeKey('F'), facingBet, null), 'fold');
    assert.equal(resolveTableActionShortcut(makeKey('c'), facingBet, null), 'check_or_call');
    assert.equal(resolveTableActionShortcut(makeKey('x'), facingBet, null), null);
    assert.equal(resolveTableActionShortcut(makeKey('r'), facingBet, null), 'open_raise');

    // Facing no bet (free check): Fold is disabled, C and X both check, R opens bet drawer
    const freeCheck = makeCtx({ canFold: false, canCheck: true, canCall: false, canRaise: true });
    assert.equal(resolveTableActionShortcut(makeKey('f'), freeCheck, null), null);
    assert.equal(resolveTableActionShortcut(makeKey('c'), freeCheck, null), 'check_or_call');
    assert.equal(resolveTableActionShortcut(makeKey('x'), freeCheck, null), 'check_or_call');
    assert.equal(resolveTableActionShortcut(makeKey('X'), freeCheck, null), 'check_or_call');
    assert.equal(resolveTableActionShortcut(makeKey('r'), freeCheck, null), 'open_raise');

    // Call-only facing all-in (canRaise = false): R is ignored
    const callOnly = makeCtx({ canFold: true, canCheck: false, canCall: true, canRaise: false });
    assert.equal(resolveTableActionShortcut(makeKey('r'), callOnly, null), null);
    assert.equal(resolveTableActionShortcut(makeKey('c'), callOnly, null), 'check_or_call');
  });

  it('handles Raise Sizing Drawer open state (R/Enter confirm, Esc cancel, -/+ adjust, F/C blocked)', () => {
    const drawerOpen = makeCtx({ raiseOpen: true, canRaise: true });

    assert.equal(resolveTableActionShortcut(makeKey('r'), drawerOpen, null), 'confirm_raise');
    assert.equal(resolveTableActionShortcut(makeKey('Enter'), drawerOpen, null), 'confirm_raise');
    assert.equal(resolveTableActionShortcut(makeKey('Escape'), drawerOpen, null), 'cancel_raise');
    assert.equal(resolveTableActionShortcut(makeKey('-'), drawerOpen, null), 'decrease_raise');
    assert.equal(resolveTableActionShortcut(makeKey('+'), drawerOpen, null), 'increase_raise');
    assert.equal(resolveTableActionShortcut(makeKey('='), drawerOpen, null), 'increase_raise');

    // Fold/Check shortcuts stay blocked while raise drawer is open
    assert.equal(resolveTableActionShortcut(makeKey('f'), drawerOpen, null), null);
    assert.equal(resolveTableActionShortcut(makeKey('c'), drawerOpen, null), null);

    // Focused button inside drawer must keep native Enter behavior
    assert.equal(
      resolveTableActionShortcut(makeKey('Enter'), drawerOpen, { tagName: 'BUTTON', insideRaiseDrawer: true }),
      null
    );
    // But pressing R while a preset button is focused still confirms the raise
    assert.equal(
      resolveTableActionShortcut(makeKey('r'), drawerOpen, { tagName: 'BUTTON', insideRaiseDrawer: true }),
      'confirm_raise'
    );

    // Focused raise range slider allows R, Enter, and Escape
    const sliderTarget = { tagName: 'INPUT', inputType: 'range', insideRaiseDrawer: true };
    assert.equal(resolveTableActionShortcut(makeKey('r'), drawerOpen, sliderTarget), 'confirm_raise');
    assert.equal(resolveTableActionShortcut(makeKey('Enter'), drawerOpen, sliderTarget), 'confirm_raise');
    assert.equal(resolveTableActionShortcut(makeKey('Escape'), drawerOpen, sliderTarget), 'cancel_raise');
  });

  it('handles All-In or Fold mode cleanly', () => {
    const aof = makeCtx({ allInOrFoldOnly: true, canFold: true, canRaise: true });
    assert.equal(resolveTableActionShortcut(makeKey('f'), aof, null), 'fold');
    assert.equal(resolveTableActionShortcut(makeKey('r'), aof, null), 'all_in_or_fold_shove');
    assert.equal(resolveTableActionShortcut(makeKey('c'), aof, null), null);

    // Calling an all-in in All-In or Fold mode accepts both R and C
    const aofCall = makeCtx({ allInOrFoldOnly: true, canFold: true, canRaise: false, canCall: true });
    assert.equal(resolveTableActionShortcut(makeKey('r'), aofCall, null), 'all_in_or_fold_shove');
    assert.equal(resolveTableActionShortcut(makeKey('c'), aofCall, null), 'all_in_or_fold_shove');
  });

  it('ignores shortcuts during modifiers, IME composition, repeat, open dialogs, inputs, or non-hero turns', () => {
    const ctx = makeCtx();

    // Browser/OS modifiers
    assert.equal(resolveTableActionShortcut(makeKey('r', { ctrlKey: true }), ctx, null), null);
    assert.equal(resolveTableActionShortcut(makeKey('f', { metaKey: true }), ctx, null), null);
    assert.equal(resolveTableActionShortcut(makeKey('c', { altKey: true }), ctx, null), null);

    // IME composing without physical code, defaultPrevented, auto-repeat
    assert.equal(resolveTableActionShortcut(makeKey('f', { isComposing: true }), ctx, null), null);
    // Physical key code fallback works when IME is active on non-editable surface, but stays blocked inside text inputs
    assert.equal(
      resolveTableActionShortcut(makeKey('Process', { code: 'KeyF', isComposing: true }), ctx, null),
      'fold'
    );
    assert.equal(
      resolveTableActionShortcut(
        makeKey('Process', { code: 'KeyR', isComposing: true }),
        ctx,
        { tagName: 'INPUT', inputType: 'text' }
      ),
      null
    );
    assert.equal(resolveTableActionShortcut(makeKey('f', { defaultPrevented: true }), ctx, null), null);
    assert.equal(resolveTableActionShortcut(makeKey('f', { repeat: true }), ctx, null), null);
    assert.equal(resolveTableActionShortcut(makeKey('r', { repeat: true }), makeCtx({ raiseOpen: true }), null), null);
    // Step adjust +/- allows held-key repeat inside raise drawer
    assert.equal(
      resolveTableActionShortcut(makeKey('+', { repeat: true }), makeCtx({ raiseOpen: true }), null),
      'increase_raise'
    );

    // Editable inputs (chat box, auth fields, textarea, select, contenteditable)
    assert.equal(resolveTableActionShortcut(makeKey('f'), ctx, { tagName: 'INPUT', inputType: 'text' }), null);
    assert.equal(resolveTableActionShortcut(makeKey('c'), ctx, { tagName: 'TEXTAREA' }), null);
    assert.equal(resolveTableActionShortcut(makeKey('r'), ctx, { tagName: 'SELECT' }), null);
    assert.equal(
      resolveTableActionShortcut(makeKey('f'), ctx, { tagName: 'DIV', isContentEditable: true }),
      null
    );

    // Open dialogs / disabled / out of turn / showdown / waiting
    assert.equal(resolveTableActionShortcut(makeKey('f'), makeCtx({ hasOpenDialog: true }), null), null);
    assert.equal(resolveTableActionShortcut(makeKey('f'), makeCtx({ shortcutsDisabled: true }), null), null);
    assert.equal(resolveTableActionShortcut(makeKey('f'), makeCtx({ isHeroTurn: false }), null), null);
    assert.equal(resolveTableActionShortcut(makeKey('f'), makeCtx({ isShowdown: true }), null), null);
    assert.equal(resolveTableActionShortcut(makeKey('f'), makeCtx({ isWaitingOpponent: true }), null), null);
    assert.equal(resolveTableActionShortcut(makeKey('f'), makeCtx({ hasMatchFinished: true }), null), null);
  });

  it('handles Deal Next Hand via Enter or Space at Showdown without hijacking focused controls', () => {
    const showdown = makeCtx({ isHeroTurn: false, isShowdown: true });
    assert.equal(resolveTableActionShortcut(makeKey('Enter'), showdown, null), 'deal_next_hand');
    assert.equal(resolveTableActionShortcut(makeKey(' '), showdown, null), 'deal_next_hand');
    assert.equal(resolveTableActionShortcut(makeKey('Process', { code: 'Space', isComposing: true }), showdown, null), 'deal_next_hand');
    assert.equal(resolveTableActionShortcut(makeKey('Enter', { repeat: true }), showdown, null), null);

    // Must not hijack Enter/Space when focused on a button, link, or input
    assert.equal(resolveTableActionShortcut(makeKey('Enter'), showdown, { tagName: 'BUTTON' }), null);
    assert.equal(resolveTableActionShortcut(makeKey(' '), showdown, { tagName: 'BUTTON' }), null);
    assert.equal(resolveTableActionShortcut(makeKey('Enter'), showdown, { tagName: 'A' }), null);
    assert.equal(resolveTableActionShortcut(makeKey('Enter'), showdown, { tagName: 'INPUT', inputType: 'text' }), null);

    // Blocked when cup/match finished, guest cannot deal, or dialog is open
    assert.equal(resolveTableActionShortcut(makeKey('Enter'), makeCtx({ isHeroTurn: false, isShowdown: true, hasCupFinished: true }), null), null);
    assert.equal(resolveTableActionShortcut(makeKey('Enter'), makeCtx({ isHeroTurn: false, isShowdown: true, hasMatchFinished: true }), null), null);
    assert.equal(resolveTableActionShortcut(makeKey('Enter'), makeCtx({ isHeroTurn: false, isShowdown: true, canDealNextHand: false }), null), null);
    assert.equal(resolveTableActionShortcut(makeKey('Enter'), makeCtx({ isHeroTurn: false, isShowdown: true, hasOpenDialog: true }), null), null);
  });
});
