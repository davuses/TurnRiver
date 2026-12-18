export type HapticKind = 'tick' | 'check' | 'chip' | 'fold' | 'allin' | 'win' | 'turn';

const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  tick: 8,
  check: [12, 55, 12],
  chip: [14, 24, 10],
  fold: 10,
  allin: [22, 35, 28, 35, 36],
  win: [16, 40, 22, 40, 28],
  turn: 12,
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Subtle, opt-in tactile vibration for touch/mobile devices.
 * Safely no-ops on desktop browsers without Vibration API, when muted, or when reduced-motion is active.
 */
export function triggerHaptic(kind: HapticKind, enabled = true): boolean {
  if (!enabled) return false;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  // Avoid Chromium intervention console errors if triggered before the first user gesture
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } })
    .userActivation;
  if (activation && activation.hasBeenActive === false) return false;
  if (prefersReducedMotion()) return false;
  try {
    return Boolean(navigator.vibrate(HAPTIC_PATTERNS[kind]));
  } catch {
    return false;
  }
}
