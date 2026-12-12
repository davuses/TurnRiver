import type { DrillModule } from '../poker/types';
import type { ArenaFormat } from '../poker/tableEngine';

export type AppView = 'overview' | 'learn' | DrillModule | 'leaks';

export interface AppRouteState {
  view: AppView;
  puzzle?: string;
  spot?: string;
  rookie: boolean;
  arenaFormat?: ArenaFormat;
}

const VALID_VIEWS = new Set<string>([
  'learn',
  'preflop',
  'postflop',
  'math',
  'reading',
  'table',
  'leaks',
]);

export function parseRouteFromSearch(search: string): AppRouteState {
  const params = new URLSearchParams(search);
  let view: AppView = 'overview';

  if (params.get('autostart') === '1') {
    view = 'preflop';
  } else {
    const viewParam = params.get('view');
    if (viewParam === 'studio3d') {
      view = 'table';
    } else if (viewParam && VALID_VIEWS.has(viewParam)) {
      view = viewParam as AppView;
    }
  }

  const fmt = params.get('format');
  const arenaFormat: ArenaFormat | undefined =
    fmt === 'sng_turbo_3' || fmt === 'sng_6max' || fmt === 'cash' ? fmt : undefined;

  return {
    view,
    puzzle: params.get('puzzle') ?? undefined,
    spot: params.get('spot') ?? undefined,
    rookie: params.get('start') === 'rookie',
    arenaFormat,
  };
}

/**
 * Builds a clean relative pathname + search URL for a target view while preserving
 * the app's base pathname (e.g. /TurnRiver/ on GitHub Pages) and any active ?lang= param.
 */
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
    if (next.view !== 'overview') {
      nextParams.set('view', next.view);
    }
    if (next.view === 'learn' && next.puzzle) {
      nextParams.set('puzzle', next.puzzle);
    }
    if ((next.view === 'preflop' || next.view === 'postflop' || next.view === 'reading') && next.spot) {
      nextParams.set('spot', next.spot);
    }
    if (next.view === 'table' && next.rookie) {
      nextParams.set('start', 'rookie');
    }
    if (next.view === 'table' && next.arenaFormat) {
      nextParams.set('format', next.arenaFormat);
    }

    const qs = nextParams.toString();
    return qs ? `${url.pathname}?${qs}` : url.pathname;
  } catch {
    return next.view === 'overview' ? './' : `?view=${next.view}`;
  }
}

/**
 * Returns true only for unmodified primary left-clicks so Cmd/Ctrl-click, Shift-click,
 * and middle-click continue to open links in a new tab/window natively.
 */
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
