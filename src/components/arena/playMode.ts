export const MODE_KEY = 'turnriver_arena_play_mode_v1';
export const modeLabels = {
  guided: ['Guided', '引导'],
  practice: ['Practice', '练习'],
  independent: ['Independent', '独立对局'],
  assessment: ['Self-test', '自测'],
} as const;
export type PlayMode = keyof typeof modeLabels;

export function loadPlayMode(rookie: boolean): PlayMode {
  try {
    const mode = window.localStorage.getItem(MODE_KEY);
    if (mode && Object.hasOwn(modeLabels, mode)) return mode as PlayMode;
  } catch { /* Blocked storage */ }
  return rookie ? 'guided' : 'practice';
}
