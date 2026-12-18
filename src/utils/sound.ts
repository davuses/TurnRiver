import { sharedCasinoSoundEngine } from '../three/soundEngine';
import { triggerHaptic } from './haptics';

export type PokerSoundKind =
  | 'card'
  | 'chip'
  | 'check'
  | 'fold'
  | 'allin'
  | 'turn'
  | 'split'
  | 'optimal'
  | 'mistake';

let lastSliderTickMs = 0;

export function closePokerSound(): void {
  sharedCasinoSoundEngine.dispose();
}

export function playUiDetent(enabled = true): void {
  if (!enabled) return;
  sharedCasinoSoundEngine.enabled = true;
  sharedCasinoSoundEngine.playUiTick();
  triggerHaptic('tick', true);
}

export function playSliderDetent(enabled = true): void {
  if (!enabled) return;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastSliderTickMs < 48) return;
  lastSliderTickMs = now;
  sharedCasinoSoundEngine.enabled = true;
  sharedCasinoSoundEngine.playUiTick();
}

export function playPokerSound(
  kind: PokerSoundKind,
  enabled: boolean,
  options?: { chipCount?: number; pan?: number }
): void {
  if (!enabled) return;
  sharedCasinoSoundEngine.enabled = true;
  const pan = options?.pan ?? 0;

  switch (kind) {
    case 'card':
      sharedCasinoSoundEngine.playCardSlide(0, pan, 0.95);
      break;
    case 'fold':
      sharedCasinoSoundEngine.playCardMuck(pan);
      triggerHaptic('fold', true);
      break;
    case 'check':
      sharedCasinoSoundEngine.playCheckDoubleTap(pan);
      triggerHaptic('check', true);
      break;
    case 'chip':
      sharedCasinoSoundEngine.playChipClink(options?.chipCount ?? 2, 0, pan);
      triggerHaptic('chip', true);
      break;
    case 'allin':
      sharedCasinoSoundEngine.playAllInSting(pan);
      triggerHaptic('allin', true);
      break;
    case 'turn':
      sharedCasinoSoundEngine.playHeroTurnPing();
      triggerHaptic('turn', true);
      break;
    case 'split':
      sharedCasinoSoundEngine.playShowdownCue('split', pan);
      break;
    case 'optimal':
      sharedCasinoSoundEngine.playShowdownCue('win', pan);
      triggerHaptic('win', true);
      break;
    case 'mistake':
      sharedCasinoSoundEngine.playShowdownCue('loss', pan);
      break;
  }
}

/**
 * Plays semantic poker table foley in 2D mode while preventing duplicate audio when
 * `PokerScene3D` is mounted and already driving spatialized 3D foley for the same event.
 */
export function playTableEventSound(
  kind: PokerSoundKind,
  options: { enabled: boolean; is3DManaged: boolean; chipCount?: number; pan?: number }
): void {
  if (!options.enabled || options.is3DManaged) return;
  playPokerSound(kind, true, { chipCount: options.chipCount, pan: options.pan });
}
