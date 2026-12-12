import { lazy, Suspense, useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { ChevronRight, Download, Globe } from 'lucide-react';
import type { DrillModule } from './poker/types';
import { useMasteryStore } from './store/useMasteryStore';
import { useDailyChallengeStore, type DailySlotKind } from './poker/dailyChallenge';
import { LocaleProvider, useLocale } from './i18n/LocaleContext';
import type { TranslationKey } from './i18n/translations';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PwaStatusBar } from './components/PwaStatusBar';
import { usePwaStatus } from './pwa/usePwaStatus';
import { preloadCardDeck } from './utils/cardImageCache';
import { OverviewView } from './views/OverviewView';
import {
  buildRouteUrl,
  parseRouteFromSearch,
  shouldHandleClientNavigation,
  type AppRouteState,
  type AppView,
} from './utils/appRouting';

export type { AppView };

const FundamentalsView = lazy(() =>
  import('./views/FundamentalsView').then((m) => ({ default: m.FundamentalsView }))
);
const PreflopLabView = lazy(() =>
  import('./views/PreflopLabView').then((m) => ({ default: m.PreflopLabView }))
);
const PostflopTrainerView = lazy(() =>
  import('./views/PostflopTrainerView').then((m) => ({ default: m.PostflopTrainerView }))
);
const MathLabView = lazy(() =>
  import('./views/MathLabView').then((m) => ({ default: m.MathLabView }))
);
const HandReadingView = lazy(() =>
  import('./views/HandReadingView').then((m) => ({ default: m.HandReadingView }))
);
const PlayTableView = lazy(() =>
  import('./views/PlayTableView').then((m) => ({ default: m.PlayTableView }))
);
const LeakTrackerView = lazy(() =>
  import('./views/LeakTrackerView').then((m) => ({ default: m.LeakTrackerView }))
);

function ViewLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="space-y-6 pb-12 animate-pulse"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-lg bg-[#141E1B]" />
          <div className="h-4 w-80 max-w-full rounded bg-[#0E1513]" />
        </div>
        <div className="h-9 w-28 rounded-lg bg-[#141E1B]" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 h-[420px] rounded-xl bg-[#0E1513] border border-[#1F2D28]" />
        <div className="lg:col-span-4 h-[420px] rounded-xl bg-[#0E1513] border border-[#1F2D28]" />
      </div>
    </div>
  );
}

const NAV_LINKS: { id: 'learn' | DrillModule; labelKey: TranslationKey }[] = [
  { id: 'learn', labelKey: 'nav.learn' },
  { id: 'preflop', labelKey: 'nav.preflop' },
  { id: 'postflop', labelKey: 'nav.postflop' },
  { id: 'math', labelKey: 'nav.math' },
  { id: 'reading', labelKey: 'nav.reading' },
  { id: 'table', labelKey: 'nav.table' },
];

function getInitialRoute(): AppRouteState {
  if (typeof window === 'undefined') {
    return { view: 'overview', rookie: false };
  }
  return parseRouteFromSearch(window.location.search);
}

function TurnRiverShell() {
  const [route, setRoute] = useState<AppRouteState>(getInitialRoute);
  const [scrolled, setScrolled] = useState(false);
  const [routeAnnouncement, setRouteAnnouncement] = useState('');
  const [iosInstallGuideOpen, setIosInstallGuideOpen] = useState(false);
  const mobileNavRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const hasNavigatedRef = useRef(false);
  const store = useMasteryStore();
  const daily = useDailyChallengeStore();
  const pwa = usePwaStatus();
  const { locale, toggleLocale, t } = useLocale();

  const activeView = route.view;

  useEffect(() => {
    preloadCardDeck(store.prefs.fourColorDeck);
  }, [store.prefs.fourColorDeck]);

  const navigateTo = useCallback(
    (next: Partial<AppRouteState> & { view: AppView }, options?: { replace?: boolean }) => {
      const nextRoute: AppRouteState = {
        view: next.view,
        puzzle: next.view === 'learn' ? next.puzzle : undefined,
        spot:
          next.view === 'preflop' || next.view === 'postflop' || next.view === 'reading'
            ? next.spot
            : undefined,
        rookie: next.view === 'table' ? Boolean(next.rookie) : false,
        arenaFormat: next.view === 'table' ? next.arenaFormat : undefined,
      };
      setRoute(nextRoute);

      if (typeof window !== 'undefined' && window.history?.pushState) {
        try {
          const nextUrl = buildRouteUrl(window.location.href, nextRoute);
          const currentUrl = `${window.location.pathname}${window.location.search}`;
          if (options?.replace) {
            window.history.replaceState(nextRoute, '', nextUrl);
          } else if (nextUrl !== currentUrl) {
            window.history.pushState(nextRoute, '', nextUrl);
          }
        } catch {
          // Ignore restricted history environments (e.g. sandboxed iframes)
        }
      }
    },
    []
  );

  // Sync browser Back / Forward buttons cleanly with React view state
  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRouteFromSearch(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const hrefForView = (view: AppView): string => {
    if (typeof window === 'undefined') {
      return view === 'overview' ? './' : `?view=${view}`;
    }
    return buildRouteUrl(window.location.href, { view });
  };

  const handleLinkClick = (view: AppView) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (!shouldHandleClientNavigation(e)) return;
    e.preventDefault();
    navigateTo({ view });
  };

  const handleLaunchRookieTable = () => {
    navigateTo({ view: 'table', rookie: true });
  };

  const handleLaunchSngTable = () => {
    navigateTo({ view: 'table', arenaFormat: 'sng_turbo_3' });
  };

  const handleLaunchDailySlot = (slot: DailySlotKind) => {
    if (slot === 'preflop') {
      navigateTo({ view: 'preflop', spot: daily.plan.preflopTemplateId });
    } else if (slot === 'postflop') {
      navigateTo({ view: 'postflop', spot: daily.plan.postflopSpotId });
    } else {
      navigateTo({ view: 'learn', puzzle: daily.plan.showdownSlug });
    }
  };

  const viewTitleMap: Record<AppView, string> = {
    overview: locale === 'zh-CN' ? '德州扑克训练与复盘' : "Hold'em Training Studio",
    learn: t('nav.learn'),
    preflop: t('nav.preflop'),
    postflop: t('nav.postflop'),
    math: t('nav.math'),
    reading: t('nav.reading'),
    table: t('nav.table'),
    leaks: t('nav.leaks'),
  };

  useEffect(() => {
    const viewLabel = viewTitleMap[activeView];
    document.title =
      activeView === 'overview' ? t('meta.pageTitle') : `${viewLabel} · TurnRiver`;
  }, [activeView, locale]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (!hasNavigatedRef.current) {
      hasNavigatedRef.current = true;
      return;
    }
    const viewLabel = viewTitleMap[activeView];
    setRouteAnnouncement(
      locale === 'zh-CN' ? `已切换至 ${viewLabel}` : `Navigated to ${viewLabel}`
    );
    mainRef.current?.focus({ preventScroll: true });
  }, [activeView]);

  useEffect(() => {
    const activeLink = mobileNavRef.current?.querySelector<HTMLAnchorElement>('[aria-current="page"]');
    activeLink?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [activeView, locale]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isHeroView = activeView === 'overview';
  const headerSurface =
    isHeroView && !scrolled
      ? 'bg-transparent border-transparent'
      : 'bg-[#070B0A]/98 border-[#1F2D28] backdrop-blur-md';

  return (
    <div className="min-h-[100dvh] bg-[#070B0A] text-[#F2F4F1] flex flex-col pb-[env(safe-area-inset-bottom,0px)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-emerald-500 focus:text-[#04110C] focus:text-sm focus:font-semibold focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white"
      >
        {t('nav.skipToMain')}
      </a>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {routeAnnouncement}
      </div>

      {/* Single-Row Studio Header — borderless over Overview hero at y=0, crisp separation on scroll */}
      <header
        className={`sticky top-0 z-40 border-b pt-[env(safe-area-inset-top,0px)] transition-[background-color,border-color] duration-200 ease-out ${headerSurface}`}
      >
        <div className="max-w-[1400px] mx-auto px-2.5 min-[380px]:px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 min-[380px]:gap-3 sm:gap-4 lg:gap-8">
          {/* Brand Wordmark */}
          <a
            href={hrefForView('overview')}
            onClick={handleLinkClick('overview')}
            className="inline-flex items-center gap-1.5 min-[380px]:gap-2 font-display text-[18px] min-[380px]:text-[22px] font-bold tracking-[-0.03em] text-[#F2F4F1] hover:text-emerald-300 transition-colors duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-4 h-4 min-[380px]:w-5 min-[380px]:h-5 text-emerald-400 shrink-0"
              fill="currentColor"
            >
              <path d="M12 2.5C7.6 8 3 11.4 3 15.6c0 2.9 2.2 5 5 5 1.6 0 2.9-.7 3.6-1.8-.2 1.8-.8 3.2-2.2 4.2h5.2c-1.4-1-2-2.4-2.2-4.2.7 1.1 2 1.8 3.6 1.8 2.8 0 5-2.1 5-5 0-4.2-4.6-7.6-9-13.1z" />
            </svg>
            <span>TurnRiver</span>
          </a>

          {/* Primary Navigation */}
          <nav
            aria-label={t('nav.ariaPrimary')}
            className="hidden lg:flex items-center gap-7 text-[14px] font-medium"
          >
            {NAV_LINKS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <a
                  key={item.id}
                  href={hrefForView(item.id)}
                  onClick={handleLinkClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`py-1.5 border-b-2 transition-colors duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-[#F2F4F1] border-emerald-400'
                      : 'text-[#99A8A1] border-transparent hover:text-[#F2F4F1]'
                  }`}
                >
                  {t(item.labelKey)}
                </a>
              );
            })}
          </nav>

          {/* Right Controls: Install (when eligible), Locale & Leak Tracker */}
          <div className="flex items-center gap-1.5 min-[380px]:gap-2 shrink-0">
            {(pwa.canPromptInstall || pwa.isIosInstallable) && !pwa.installDismissed && (
              <button
                type="button"
                data-testid="pwa-install-btn"
                onClick={() => {
                  if (pwa.canPromptInstall) {
                    void pwa.promptInstall();
                  } else {
                    setIosInstallGuideOpen(true);
                  }
                }}
                aria-label={t('pwa.installAria')}
                className="min-h-[40px] min-w-[40px] px-2 min-[380px]:px-2.5 py-1.5 text-[12px] min-[380px]:text-[13px] font-medium rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25 hover:text-emerald-200 inline-flex items-center justify-center gap-1.5 transition-colors duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{t('pwa.install')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleLocale}
              data-testid="locale-toggle"
              aria-label={
                locale === 'en'
                  ? '中文 — Switch language to Simplified Chinese'
                  : 'EN — 切换语言为英文'
              }
              className="min-h-[40px] px-2 min-[380px]:px-3 py-1.5 text-[12px] min-[380px]:text-[13px] font-medium rounded-lg bg-[#0E1513]/85 text-[#D8E2DD] border border-[#24352F] hover:border-emerald-400/50 hover:text-white inline-flex items-center gap-1 min-[380px]:gap-1.5 transition-colors duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>{locale === 'en' ? '中文' : 'EN'}</span>
            </button>

            <a
              href={hrefForView('leaks')}
              onClick={handleLinkClick('leaks')}
              aria-label={t('nav.leaks')}
              aria-current={activeView === 'leaks' ? 'page' : undefined}
              className={`min-h-[40px] px-2.5 min-[380px]:px-3.5 py-1.5 text-[12px] min-[380px]:text-[13px] font-semibold rounded-lg transition-colors duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center ${
                activeView === 'leaks'
                  ? 'bg-emerald-500 text-[#04110C]'
                  : 'bg-[#141E1B]/90 text-[#F2F4F1] border border-[#283B34] hover:border-emerald-400/50 hover:bg-[#1A2824]'
              }`}
            >
              {locale === 'en' ? (
                <>
                  <span className="min-[360px]:hidden">Leaks</span>
                  <span className="hidden min-[360px]:inline">{t('nav.leaks')}</span>
                </>
              ) : (
                t('nav.leaks')
              )}
            </a>
          </div>
        </div>

        {/* Mobile / Tablet Drill Strip */}
        <div
          className={`relative lg:hidden border-t ${
            isHeroView && !scrolled
              ? 'border-white/10 bg-[#070B0A]/65 backdrop-blur-md'
              : 'border-[#16211D]'
          }`}
        >
          <nav
            ref={mobileNavRef}
            aria-label={t('nav.ariaMobile')}
            className="no-scrollbar flex items-center gap-0.5 overflow-x-auto pl-2.5 pr-11 pt-1 pb-1.5"
          >
            {NAV_LINKS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <a
                  key={item.id}
                  href={hrefForView(item.id)}
                  onClick={handleLinkClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[40px] px-2 min-[390px]:px-2.5 py-1.5 text-[12.5px] min-[390px]:text-[13px] font-medium rounded-md whitespace-nowrap shrink-0 inline-flex items-center transition-colors duration-150 ease-out cursor-pointer ${
                    isActive
                      ? 'bg-[#182621] text-emerald-300'
                      : 'text-[#99A8A1] hover:text-[#F2F4F1]'
                  }`}
                >
                  {t(item.labelKey)}
                </a>
              );
            })}
          </nav>
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 right-0 w-11 flex items-center justify-end pr-1.5 bg-gradient-to-l ${
              isHeroView && !scrolled
                ? 'from-[#070B0A]/95 via-[#070B0A]/65 to-transparent'
                : 'from-[#070B0A] via-[#070B0A]/85 to-transparent'
            }`}
          >
            <ChevronRight className="w-3.5 h-3.5 text-emerald-400/80" />
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      {isHeroView ? (
        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full focus:outline-none"
        >
          <OverviewView
            summary={store.summary}
            attempts={store.attempts}
            dailyPlan={daily.plan}
            dailyCompleted={daily.completed}
            onNavigate={(view) => navigateTo({ view })}
            onLaunchRookieTable={handleLaunchRookieTable}
            onLaunchSngTable={handleLaunchSngTable}
            onLaunchDailySlot={handleLaunchDailySlot}
          />
        </main>
      ) : (
        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className={`flex-1 w-full mx-auto px-3 sm:px-6 lg:px-8 pt-6 focus:outline-none ${
            activeView === 'table' ? 'max-w-[1760px]' : 'max-w-[1400px]'
          }`}
        >
          <Suspense fallback={<ViewLoadingSkeleton />}>
            {activeView === 'learn' && (
              <FundamentalsView
                prefs={store.prefs}
                initialPuzzleSlug={route.puzzle}
                onSolvedPuzzle={(slug) => {
                  if (slug === daily.plan.showdownSlug) {
                    daily.markDailyDone('showdown');
                  }
                }}
                onLaunchRookieTable={handleLaunchRookieTable}
                onNavigateDrill={(mod) => navigateTo({ view: mod })}
              />
            )}

            {activeView === 'preflop' && (
              <PreflopLabView
                prefs={store.prefs}
                initialTemplateId={route.spot}
                onUpdatePrefs={store.updatePrefs}
                onRecordAttempt={store.recordAttempt}
                onPreflopAnswered={(templateId) => {
                  if (templateId === daily.plan.preflopTemplateId) {
                    daily.markDailyDone('preflop');
                  }
                }}
              />
            )}

            {activeView === 'postflop' && (
              <PostflopTrainerView
                prefs={store.prefs}
                initialSpotId={route.spot}
                onUpdatePrefs={store.updatePrefs}
                onRecordAttempt={store.recordAttempt}
                onSpotEvaluated={(spotId) => {
                  if (spotId === daily.plan.postflopSpotId) {
                    daily.markDailyDone('postflop');
                  }
                }}
              />
            )}

            {activeView === 'math' && (
              <MathLabView
                prefs={store.prefs}
                onRecordAttempt={store.recordAttempt}
              />
            )}

            {activeView === 'reading' && (
              <HandReadingView
                prefs={store.prefs}
                initialSpotId={route.spot}
                onRecordAttempt={store.recordAttempt}
              />
            )}

            {activeView === 'table' && (
              <PlayTableView
                prefs={store.prefs}
                startRookieGuide={route.rookie}
                startArenaFormat={route.arenaFormat}
                onDismissRookieGuide={() =>
                  setRoute((prev) => ({ ...prev, rookie: false }))
                }
                onConsumeStartFormat={() =>
                  setRoute((prev) => ({ ...prev, arenaFormat: undefined }))
                }
                onUpdatePrefs={store.updatePrefs}
                onRecordAttempt={store.recordAttempt}
                onOpenMathLab={() => navigateTo({ view: 'math' })}
                onNavigateDrill={(mod) => navigateTo({ view: mod })}
              />
            )}

            {activeView === 'leaks' && (
              <LeakTrackerView
                summary={store.summary}
                attempts={store.attempts}
                onResetProgress={store.resetProgress}
                onNavigateDrill={(mod) => navigateTo({ view: mod })}
              />
            )}
          </Suspense>
        </main>
      )}

      <PwaStatusBar
        isOnline={pwa.isOnline}
        updateAvailable={pwa.updateAvailable}
        onApplyUpdate={pwa.applyUpdate}
        onDismissUpdate={pwa.dismissUpdate}
        iosGuideOpen={iosInstallGuideOpen}
        onCloseIosGuide={() => setIosInstallGuideOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LocaleProvider>
        <TurnRiverShell />
      </LocaleProvider>
    </ErrorBoundary>
  );
}
