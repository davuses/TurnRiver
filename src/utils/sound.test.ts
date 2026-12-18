import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { sharedCasinoSoundEngine } from '../three/soundEngine';
import { playPokerSound, playTableEventSound, playUiDetent } from './sound';

describe('sound routing & 2D/3D deduplication', () => {
  it('routes semantic poker events to dedicated casino foley methods', () => {
    const checkSpy = mock.method(sharedCasinoSoundEngine, 'playCheckDoubleTap', () => {});
    const muckSpy = mock.method(sharedCasinoSoundEngine, 'playCardMuck', () => {});
    const allInSpy = mock.method(sharedCasinoSoundEngine, 'playAllInSting', () => {});
    const turnSpy = mock.method(sharedCasinoSoundEngine, 'playHeroTurnPing', () => {});
    const showdownSpy = mock.method(sharedCasinoSoundEngine, 'playShowdownCue', () => {});
    const tickSpy = mock.method(sharedCasinoSoundEngine, 'playUiTick', () => {});

    try {
      playPokerSound('check', true);
      playPokerSound('fold', true);
      playPokerSound('allin', true);
      playPokerSound('turn', true);
      playPokerSound('split', true);
      playUiDetent(true);

      assert.equal(checkSpy.mock.callCount(), 1);
      assert.equal(muckSpy.mock.callCount(), 1);
      assert.equal(allInSpy.mock.callCount(), 1);
      assert.equal(turnSpy.mock.callCount(), 1);
      assert.deepEqual(showdownSpy.mock.calls[0]?.arguments, ['split', 0]);
      assert.equal(tickSpy.mock.callCount(), 1);
    } finally {
      mock.restoreAll();
    }
  });

  it('suppresses duplicate table-event foley when 3D scene manages audio', () => {
    const chipSpy = mock.method(sharedCasinoSoundEngine, 'playChipClink', () => {});
    const checkSpy = mock.method(sharedCasinoSoundEngine, 'playCheckDoubleTap', () => {});

    try {
      playTableEventSound('chip', { enabled: true, is3DManaged: true });
      playTableEventSound('check', { enabled: true, is3DManaged: true });
      assert.equal(chipSpy.mock.callCount(), 0);
      assert.equal(checkSpy.mock.callCount(), 0);

      playTableEventSound('chip', { enabled: true, is3DManaged: false, chipCount: 3 });
      playTableEventSound('check', { enabled: true, is3DManaged: false });
      assert.deepEqual(chipSpy.mock.calls[0]?.arguments, [3, 0, 0]);
      assert.equal(checkSpy.mock.callCount(), 1);
    } finally {
      mock.restoreAll();
    }
  });
});
