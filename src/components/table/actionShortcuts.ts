export type TableActionShortcutIntent =
  | 'fold'
  | 'check_or_call'
  | 'open_raise'
  | 'confirm_raise'
  | 'cancel_raise'
  | 'decrease_raise'
  | 'increase_raise'
  | 'all_in_or_fold_shove'
  | 'deal_next_hand';

export interface TableShortcutKeyInput {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  repeat?: boolean;
  defaultPrevented?: boolean;
  isComposing?: boolean;
}

export interface TableShortcutTargetInfo {
  tagName: string;
  inputType?: string;
  isContentEditable?: boolean;
  insideRaiseDrawer?: boolean;
}

export interface TableShortcutContext {
  isHeroTurn: boolean;
  isShowdown: boolean;
  isWaitingOpponent: boolean;
  hasMatchFinished: boolean;
  hasCupFinished?: boolean;
  canDealNextHand?: boolean;
  shortcutsDisabled: boolean;
  hasOpenDialog: boolean;
  allInOrFoldOnly: boolean;
  raiseOpen: boolean;
  canFold: boolean;
  canCheck: boolean;
  canCall: boolean;
  canRaise: boolean;
}

/**
 * Extract lightweight target metadata from an EventTarget so shortcut resolution
 * remains pure and unit-testable without a DOM.
 */
export function inspectShortcutTarget(target: EventTarget | null): TableShortcutTargetInfo | null {
  if (!target || typeof target !== 'object') return null;
  const el = target as {
    tagName?: unknown;
    type?: unknown;
    isContentEditable?: unknown;
    closest?: (selector: string) => unknown;
  };
  if (typeof el.tagName !== 'string') return null;
  const tagName = el.tagName.toUpperCase();
  const inputType =
    tagName === 'INPUT' && typeof el.type === 'string' ? el.type.toLowerCase() : undefined;
  const isContentEditable = Boolean(el.isContentEditable);
  const insideRaiseDrawer =
    typeof el.closest === 'function'
      ? Boolean(el.closest('[data-testid="raise-sizing-drawer"]'))
      : false;
  return { tagName, inputType, isContentEditable, insideRaiseDrawer };
}

function isBlockingEditableTarget(
  target: TableShortcutTargetInfo | null,
  raiseOpen: boolean,
  normalizedKey: string
): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  if (target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return true;
  if (target.tagName === 'INPUT') {
    // Allow Escape / Enter / R / +/- while focused on the raise drawer's range slider
    const isRaiseSlider = raiseOpen && target.inputType === 'range' && Boolean(target.insideRaiseDrawer);
    if (
      isRaiseSlider &&
      (normalizedKey === 'escape' ||
        normalizedKey === 'enter' ||
        normalizedKey === 'r' ||
        normalizedKey === '-' ||
        normalizedKey === '_' ||
        normalizedKey === '+' ||
        normalizedKey === '=')
    ) {
      return false;
    }
    return true;
  }
  return false;
}

function normalizeShortcutKey(event: TableShortcutKeyInput): string {
  const key = event.key.toLowerCase();
  if (
    key === 'f' ||
    key === 'c' ||
    key === 'x' ||
    key === 'r' ||
    key === 'escape' ||
    key === 'enter' ||
    key === ' ' ||
    key === '-' ||
    key === '_' ||
    key === '+' ||
    key === '='
  ) {
    return key;
  }

  // Fallback to physical key code when an IME (e.g., Chinese/Japanese/Korean) or non-Latin
  // layout is active on a non-editable game surface (text inputs are already blocked before this).
  switch (event.code) {
    case 'KeyF':
      return 'f';
    case 'KeyC':
      return 'c';
    case 'KeyX':
      return 'x';
    case 'KeyR':
      return 'r';
    case 'Escape':
      return 'escape';
    case 'Enter':
    case 'NumpadEnter':
      return 'enter';
    case 'Space':
      return ' ';
    case 'Minus':
    case 'NumpadSubtract':
      return '-';
    case 'Equal':
    case 'NumpadAdd':
      return '+';
    default:
      return key;
  }
}

/**
 * Resolves a keyboard event into a deterministic poker table action intent.
 * Returns null whenever the key should be ignored (modifiers, dialogs, inputs,
 * illegal action, or out-of-turn state).
 */
export function resolveTableActionShortcut(
  event: TableShortcutKeyInput,
  ctx: TableShortcutContext,
  target: TableShortcutTargetInfo | null
): TableActionShortcutIntent | null {
  if (event.defaultPrevented) return null;
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (ctx.shortcutsDisabled || ctx.hasOpenDialog) return null;

  const key = normalizeShortcutKey(event);
  if (isBlockingEditableTarget(target, ctx.raiseOpen, key)) {
    return null;
  }
  // If composing with an IME outside a text field, still allow physical-code fallback
  // only when event.code explicitly mapped to a known table shortcut; otherwise ignore.
  if (event.isComposing && !event.code) {
    return null;
  }

  // Showdown: Deal Next Hand via Enter or Space (never hijacks focused buttons/links)
  if (ctx.isShowdown && !ctx.hasMatchFinished && !ctx.hasCupFinished && ctx.canDealNextHand !== false) {
    if (event.repeat) return null;
    if (key === 'enter' || key === ' ') {
      if (target && (target.tagName === 'BUTTON' || target.tagName === 'A')) {
        return null;
      }
      return 'deal_next_hand';
    }
    return null;
  }

  if (!ctx.isHeroTurn || ctx.isShowdown || ctx.isWaitingOpponent || ctx.hasMatchFinished) {
    return null;
  }

  // Raise sizing drawer mode
  if (ctx.raiseOpen && ctx.canRaise) {
    if (key === 'escape') {
      return event.repeat ? null : 'cancel_raise';
    }
    if (key === '-' || key === '_') {
      return 'decrease_raise';
    }
    if (key === '+' || key === '=') {
      return 'increase_raise';
    }
    if (event.repeat) return null;
    if (key === 'r') {
      return 'confirm_raise';
    }
    if (key === 'enter') {
      // Do not hijack native Enter activation on focused buttons or links inside the drawer
      if (target && (target.tagName === 'BUTTON' || target.tagName === 'A')) {
        return null;
      }
      return 'confirm_raise';
    }
    return null;
  }

  // Ignore auto-repeat for single-shot table actions so held keys never double-act across hands
  if (event.repeat) return null;

  // All-In or Fold mode
  if (ctx.allInOrFoldOnly) {
    if (key === 'f' && ctx.canFold) return 'fold';
    if (key === 'r') return 'all_in_or_fold_shove';
    if (key === 'c' && !ctx.canRaise && ctx.canCall) return 'all_in_or_fold_shove';
    return null;
  }

  // Standard 3-button action bar
  if (key === 'f') {
    return ctx.canFold ? 'fold' : null;
  }
  if (key === 'c') {
    return ctx.canCheck || ctx.canCall ? 'check_or_call' : null;
  }
  if (key === 'x') {
    // Poker shorthand: X is Check-only (never accidentally calls a bet)
    return ctx.canCheck ? 'check_or_call' : null;
  }
  if (key === 'r') {
    return ctx.canRaise ? 'open_raise' : null;
  }

  return null;
}
