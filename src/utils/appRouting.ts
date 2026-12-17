import type { PlayPresetId, VenueId } from '../data/botsAndVenues';

export type AppView = 'home' | 'play' | 'friends' | 'puzzles' | 'learn' | 'mygame';

export interface AppRouteState {
  view: AppView;
  preset?: PlayPresetId;
  venue?: VenueId;
  guided?: boolean;
  roomCode?: string;
  puzzleId?: string;
}

const VALID_PRESETS = new Set<PlayPresetId>([
  'welcome_6max',
  'heads_up',
  'cup_sprint_3',
  'cup_champ_6',
  'allin_fold',
  'hu_freezeout',
  'rated_cash_50',
  'rated_cash_100',
]);

const VALID_VENUES = new Set<VenueId>(['brooklyn', 'tokyo', 'montecarlo']);

export function parseRouteFromSearch(search: string): AppRouteState {
  const params = new URLSearchParams(search);

  // Direct Play-with-Friends invite link: ?room=TR-4K9M
  const roomParam = params.get('room')?.trim().toUpperCase();
  if (roomParam) {
    return {
      view: 'friends',
      roomCode: roomParam,
    };
  }

  const rawView = params.get('view');
  let view: AppView = 'home';

  if (rawView === 'play' || rawView === 'table' || rawView === 'studio3d') {
    view = 'play';
  } else if (rawView === 'friends') {
    view = 'friends';
  } else if (
    rawView === 'puzzles' ||
    rawView === 'preflop' ||
    rawView === 'postflop' ||
    rawView === 'math' ||
    rawView === 'reading'
  ) {
    view = 'puzzles';
  } else if (rawView === 'learn') {
    view = 'learn';
  } else if (rawView === 'mygame' || rawView === 'stats' || rawView === 'profile') {
    view = 'mygame';
  }

  const rawPreset = params.get('preset') as PlayPresetId | null;
  const preset = rawPreset && VALID_PRESETS.has(rawPreset) ? rawPreset : undefined;

  const rawVenue = params.get('venue') as VenueId | null;
  const venue = rawVenue && VALID_VENUES.has(rawVenue) ? rawVenue : undefined;

  const guided = params.get('guided') === '1' || params.get('start') === 'rookie';

  // Legacy ?format=sng_turbo_3 support
  const legacyFormat = params.get('format');
  const resolvedPreset: PlayPresetId | undefined =
    preset ??
    (legacyFormat === 'sng_turbo_3'
      ? 'cup_sprint_3'
      : legacyFormat === 'sng_6max'
      ? 'cup_champ_6'
      : undefined);

  return {
    view,
    preset: resolvedPreset,
    venue,
    guided: view === 'play' ? guided : false,
    puzzleId: params.get('puzzle') ?? undefined,
  };
}

export function buildRouteUrl(
  currentHref: string,
  next: Partial<AppRouteState> & { view: AppView }
): string {
  try {
    const url = new URL(currentHref);
    const preservedLang = url.searchParams.get('lang');
    const nextParams = new URLSearchParams();

    if (preservedLang) {
      nextParams.set('lang', preservedLang);
    }
    if (next.view === 'friends' && next.roomCode) {
      nextParams.set('room', next.roomCode);
    } else if (next.view !== 'home') {
      nextParams.set('view', next.view);
    }
    if (next.view === 'play' && next.preset && next.preset !== 'welcome_6max') {
      nextParams.set('preset', next.preset);
    }
    if (next.view === 'play' && next.venue && next.venue !== 'brooklyn') {
      nextParams.set('venue', next.venue);
    }
    if (next.view === 'play' && next.guided) {
      nextParams.set('guided', '1');
    }
    if (next.view === 'puzzles' && next.puzzleId) {
      nextParams.set('puzzle', next.puzzleId);
    }

    const qs = nextParams.toString();
    return qs ? `${url.pathname}?${qs}` : url.pathname;
  } catch {
    return next.view === 'home' ? './' : `?view=${next.view}`;
  }
}

export function shouldHandleClientNavigation(e: {
  defaultPrevented: boolean;
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): boolean {
  return (
    !e.defaultPrevented &&
    e.button === 0 &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.shiftKey &&
    !e.altKey
  );
}
