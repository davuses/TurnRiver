import { lazy, Suspense, useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Cloud,
  CloudOff,
  Coins,
  Globe,
  HelpCircle,
  Home,
  Loader2,
  Play,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { LocaleProvider, useLocale } from './i18n/LocaleContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PwaStatusBar } from './components/PwaStatusBar';
import type { AccountAuthTabMode } from './components/cloud/AccountSyncDialog';
import { formatAuthCallbackError } from './cloud/authCallback';
import { useCloudSync } from './cloud/useCloudSync';
import { usePwaStatus } from './pwa/usePwaStatus';
import { useClubStore } from './store/useClubStore';
import { HomeView } from './views/HomeView';
import {
  buildRouteUrl,
  parseRouteFromSearch,
  shouldHandleClientNavigation,
  type AppRouteState,
  type AppView,
} from './utils/appRouting';

export type { AppView };

const PlayClubView = lazy(() =>
  import('./views/PlayClubView').then((m) => ({ default: m.PlayClubView }))
);
const FriendsView = lazy(() =>
  import('./views/FriendsView').then((m) => ({ default: m.FriendsView }))
);
const PuzzlesView = lazy(() =>
  import('./views/PuzzlesView').then((m) => ({ default: m.PuzzlesView }))
);
const LearnView = lazy(() =>
  import('./views/LearnView').then((m) => ({ default: m.LearnView }))
);
const MyGameView = lazy(() =>
  import('./views/MyGameView').then((m) => ({ default: m.MyGameView }))
);
const AccountSyncDialog = lazy(() =>
  import('./components/cloud/AccountSyncDialog').then((m) => ({
    default: m.AccountSyncDialog,
  }))
);
const PokerTermsDialog = lazy(() =>
  import('./components/ui/PokerTerm').then((m) => ({
    default: m.PokerTermsDialog,
  }))
);

function ViewLoadingFallback({ isZh }: { isZh: boolean }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="max-w-[1100px] mx-auto px-4 pt-12 text-center text-sm text-[#B8ABA0]"
    >
      {isZh ? '正在准备牌桌…' : 'Setting up the table…'}
    </div>
  );
}

function getInitialRoute(): AppRouteState {
  if (typeof window === 'undefined') {
    return { view: 'home' };
  }
  return parseRouteFromSearch(window.location.search);
}

function TurnRiverClubShell() {
  const [route, setRoute] = useState<AppRouteState>(getInitialRoute);
  const [scrolled, setScrolled] = useState(false);
  const [friendsTableActive, setFriendsTableActive] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountInitialTab, setAccountInitialTab] = useState<AccountAuthTabMode>('signin');
  const [iosInstallGuideOpen, setIosInstallGuideOpen] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);
  const hasNavigatedRef = useRef(false);

  const club = useClubStore();
  const pwa = usePwaStatus();
  const cloud = useCloudSync({
    profile: club.profile,
    onApplySyncedProfile: club.applySyncedProfile,
    isOnline: pwa.isOnline,
  });
  const { locale, toggleLocale } = useLocale();
  const isZh = locale === 'zh-CN';
  const activeView = route.view;

  const navigateTo = useCallback(
    (next: Partial<AppRouteState> & { view: AppView }, options?: { replace?: boolean }) => {
      const nextRoute: AppRouteState = {
        view: next.view,
        preset: next.view === 'play' ? next.preset : undefined,
        venue: next.view === 'play' ? next.venue : undefined,
        guided: next.view === 'play' ? Boolean(next.guided) : false,
        roomCode: next.view === 'friends' ? next.roomCode : undefined,
        puzzleId: next.view === 'puzzles' ? next.puzzleId : undefined,
      };
      if (next.view !== 'friends') {
        setFriendsTableActive(false);
      }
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
          // Ignore sandboxed history restrictions
        }
      }
    },
    []
  );

  const openAccountDialog = useCallback((initialTab: AccountAuthTabMode = 'signin') => {
    setAccountInitialTab(initialTab);
    setAccountOpen(true);
  }, []);

  useEffect(() => {
    if (cloud.passwordRecoveryRequired) {
      setAccountOpen(true);
    }
  }, [cloud.passwordRecoveryRequired]);

  useEffect(() => {
    const onPopState = () => {
      const next = parseRouteFromSearch(window.location.search);
      if (next.view !== 'friends') {
        setFriendsTableActive(false);
      }
      setRoute(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const titles: Record<AppView, string> = {
      home: isZh ? 'TurnRiver · 免费德州扑克' : "TurnRiver · Free Texas Hold'em",
      play: isZh ? '牌桌对局 · TurnRiver' : 'Play Table · TurnRiver',
      friends: isZh ? '好友私局 · TurnRiver' : 'Play with Friends · TurnRiver',
      puzzles: isZh ? '扑克小谜题 · TurnRiver' : 'Poker Puzzles · TurnRiver',
      learn: isZh ? '5 手学会德州 · TurnRiver' : 'Learn Poker · TurnRiver',
      mygame: isZh ? '我的牌局复盘 · TurnRiver' : 'My Game · TurnRiver',
    };
    document.title = titles[activeView];
  }, [activeView, isZh]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (!hasNavigatedRef.current) {
      hasNavigatedRef.current = true;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
  }, [activeView]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const hrefForView = (view: AppView): string => {
    if (typeof window === 'undefined') {
      return view === 'home' ? './' : `?view=${view}`;
    }
    return buildRouteUrl(window.location.href, { view });
  };

  const handleLinkClick = (view: AppView) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (!shouldHandleClientNavigation(e)) return;
    e.preventDefault();
    navigateTo({ view });
  };

  const navItems: {
    id: Exclude<AppView, 'home'>;
    labelEn: string;
    labelZh: string;
    mobileLabelEn?: string;
    mobileLabelZh?: string;
    icon: typeof Play;
  }[] = [
    { id: 'play', labelEn: 'Play', labelZh: '打牌', icon: Play },
    { id: 'friends', labelEn: 'Friends', labelZh: '约好友', icon: Users },
    { id: 'puzzles', labelEn: 'Puzzles', labelZh: '小谜题', icon: Sparkles },
    { id: 'learn', labelEn: 'Learn', labelZh: '轻松学', icon: BookOpen },
    {
      id: 'mygame',
      labelEn: 'My Game',
      labelZh: '我的战绩',
      mobileLabelEn: 'My Game',
      mobileLabelZh: '战绩',
      icon: BarChart3,
    },
  ];

  const isHeroView = activeView === 'home';
  const isFullViewportTable =
    activeView === 'play' || (activeView === 'friends' && friendsTableActive);

  const headerSurface =
    isHeroView && !scrolled
      ? 'bg-transparent border-transparent'
      : 'bg-[#0D0B0A]/92 border-[#D9B36C]/20 backdrop-blur-md shadow-[0_10px_30px_rgba(4,3,2,0.5)]';

  return (
    <div className="min-h-[100dvh] bg-[#0D0B0A] text-[#F5EFE6] flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#D9B36C] focus:text-[#0D0B0A] focus:text-sm focus:font-bold"
      >
        {isZh ? '跳到主要内容' : 'Skip to main content'}
      </a>

      {/* Editorial Private Members' Club Header (auto-hidden on full-viewport live tables) */}
      {!isFullViewportTable && (
        <header
          className={`sticky top-0 z-40 border-b pt-[env(safe-area-inset-top,0px)] transition-[background-color,border-color,box-shadow] duration-200 ${headerSurface}`}
        >
          <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            {/* Brand Wordmark */}
            <a
              href={hrefForView('home')}
              onClick={handleLinkClick('home')}
              className="min-h-[44px] inline-flex items-center gap-2.5 font-display text-[21px] sm:text-[24px] font-bold tracking-[-0.02em] text-[#F5EFE6] hover:text-[#E7C787] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg bg-[#161210] border border-[#D9B36C]/35 inline-flex items-center justify-center shadow-[inset_0_1px_0_rgba(245,239,230,0.1)]">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="w-4 h-4 text-[#D9B36C] shrink-0"
                  fill="currentColor"
                >
                  <path d="M12 2.5C7.6 8 3 11.4 3 15.6c0 2.9 2.2 5 5 5 1.6 0 2.9-.7 3.6-1.8-.2 1.8-.8 3.2-2.2 4.2h5.2c-1.4-1-2-2.4-2.2-4.2.7 1.1 2 1.8 3.6 1.8 2.8 0 5-2.1 5-5 0-4.2-4.6-7.6-9-13.1z" />
                </svg>
              </span>
              <span>TurnRiver</span>
            </a>

            {/* Primary Club Desktop Navigation */}
            <nav
              aria-label={isZh ? '主导航' : 'Primary navigation'}
              className="hidden lg:flex items-center gap-7 text-[15px] font-semibold"
            >
              {navItems.map((item) => {
                const isActive = activeView === item.id;
                return (
                  <a
                    key={item.id}
                    href={hrefForView(item.id)}
                    onClick={handleLinkClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`py-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'text-[#F5EFE6] border-[#D9B36C]'
                        : 'text-[#B8ABA0] border-transparent hover:text-[#F5EFE6]'
                    }`}
                  >
                    {isZh ? item.labelZh : item.labelEn}
                  </a>
                );
              })}
            </nav>

            {/* Right Controls: Bankroll Pill, Optional Sync, Quick Words, Locale */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                data-testid="header-bankroll"
                onClick={club.claimTopUp}
                title={isZh ? '你的免费筹码余额' : 'Your free play-chip bankroll'}
                className="min-h-[44px] px-2.5 sm:px-3.5 rounded-full bg-[#161210]/92 border border-[#D9B36C]/35 text-xs sm:text-sm font-mono font-semibold text-[#E7C787] inline-flex items-center gap-1.5 tabular-nums cursor-pointer hover:border-[#D9B36C]/65 hover:bg-[#1F1915] transition-colors"
              >
                <Coins className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
                <span>{club.profile.bankrollChips.toLocaleString()}</span>
              </button>

              <button
                type="button"
                data-testid="header-cloud-sync"
                onClick={() => openAccountDialog('signin')}
                title={
                  cloud.session
                    ? isZh
                      ? `云同步已登录：${cloud.session.email}`
                      : `Cloud sync signed in: ${cloud.session.email}`
                    : isZh
                      ? '可选跨设备云同步与备份'
                      : 'Optional cross-device cloud sync & backup'
                }
                className={`min-h-[44px] min-w-[44px] px-2 sm:px-3 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  cloud.session
                    ? cloud.status === 'offline'
                      ? 'bg-[#D9B36C]/12 border-[#D9B36C]/40 text-[#E7C787]'
                      : cloud.status === 'error'
                        ? 'bg-[#D94254]/14 border-[#D94254]/45 text-rose-200'
                        : 'bg-[#0E4D3A]/35 border-emerald-400/40 text-emerald-200 hover:border-emerald-300/65'
                    : 'bg-[#161210]/90 border-[#D9B36C]/22 hover:border-[#D9B36C]/50 hover:bg-[#1F1915] text-[#F5EFE6]'
                }`}
              >
                {cloud.status === 'syncing' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D9B36C] shrink-0" aria-hidden="true" />
                ) : cloud.status === 'offline' ? (
                  <CloudOff className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
                ) : (
                  <span className="relative inline-flex items-center shrink-0">
                    <Cloud
                      className={`w-3.5 h-3.5 ${
                        cloud.session ? 'text-emerald-300' : 'text-[#B8ABA0]'
                      }`}
                      aria-hidden="true"
                    />
                    {cloud.session && cloud.status === 'synced' && (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute -top-0.5 -right-0.5"
                      />
                    )}
                  </span>
                )}
                <span className="sr-only sm:not-sr-only whitespace-nowrap">
                  {cloud.status === 'syncing'
                    ? isZh
                      ? '同步中'
                      : 'Syncing'
                    : cloud.session
                      ? cloud.status === 'offline'
                        ? isZh
                          ? '离线'
                          : 'Offline'
                        : isZh
                          ? '已同步'
                          : 'Synced'
                      : isZh
                        ? '云同步'
                        : 'Sync'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTermsOpen(true)}
                aria-label={isZh ? '打开牌桌常用词速查' : 'Open quick poker words guide'}
                className="hidden sm:inline-flex min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-[#161210]/90 border border-[#D9B36C]/20 text-[#B8ABA0] hover:text-[#E7C787] hover:border-[#D9B36C]/45 hover:bg-[#1F1915] items-center justify-center gap-1 text-xs font-semibold cursor-pointer transition-colors"
              >
                <HelpCircle className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={toggleLocale}
                data-testid="locale-toggle"
                aria-label={
                  locale === 'en'
                    ? '中文 — Switch language to Simplified Chinese'
                    : 'EN — 切换语言为英文'
                }
                className="min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-[#161210]/90 border border-[#D9B36C]/22 hover:border-[#D9B36C]/50 hover:bg-[#1F1915] text-xs sm:text-sm font-semibold text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Globe className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
                <span>{locale === 'en' ? '中文' : 'EN'}</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* URL Auth Callback Error Banner (e.g. expired or already-used email link) */}
      {cloud.authCallbackError &&
        (() => {
          const formatted = formatAuthCallbackError(cloud.authCallbackError, isZh);
          return (
            <aside
              aria-label={isZh ? '云同步验证提示' : 'Cloud sign-in notice'}
              className="relative z-30 w-full max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 pt-3"
            >
              <div
                role="alert"
                data-testid="auth-callback-error-banner"
                className="rounded-2xl bg-[#1B1112]/96 backdrop-blur-md border border-[#D94254]/45 px-4 py-3.5 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <AlertTriangle
                    className="w-5 h-5 text-[#F08C98] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-bold text-[#F5EFE6]">{formatted.title}</p>
                    <p className="text-xs text-[#E8C5C9] leading-relaxed">{formatted.detail}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 sm:pl-2">
                  <button
                    type="button"
                    data-testid="auth-error-open-dialog"
                    onClick={() => {
                      cloud.dismissAuthCallbackError();
                      openAccountDialog('signin');
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#0D0B0A] text-xs font-extrabold cursor-pointer transition-colors"
                  >
                    {isZh ? '前往登录' : 'Open Sign In'}
                  </button>
                  {formatted.suggestRecovery && cloud.isConfigured && (
                    <button
                      type="button"
                      data-testid="auth-error-reset-btn"
                      onClick={() => {
                        cloud.dismissAuthCallbackError();
                        openAccountDialog('reset');
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/25 text-xs font-semibold text-[#F5EFE6] cursor-pointer transition-colors"
                    >
                      {isZh ? '重置密码' : 'Reset Password'}
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="auth-error-dismiss"
                    onClick={cloud.dismissAuthCallbackError}
                    aria-label={isZh ? '关闭此提示' : 'Dismiss sign-in notice'}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-rose-200 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </aside>
          );
        })()}

      {/* Main Content */}
      <main
        ref={mainRef}
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full focus:outline-none"
      >
        {activeView === 'home' ? (
          <HomeView
            profile={club.profile}
            onPlaySolo={(opts) =>
              navigateTo({
                view: 'play',
                preset: opts?.preset,
                venue: opts?.venue,
                guided: opts?.guided,
              })
            }
            onOpenFriends={() => navigateTo({ view: 'friends' })}
            onOpenPuzzles={() => navigateTo({ view: 'puzzles' })}
            onOpenLearn={() => navigateTo({ view: 'learn' })}
            onOpenMyGame={() => navigateTo({ view: 'mygame' })}
          />
        ) : (
          <Suspense fallback={<ViewLoadingFallback isZh={isZh} />}>
            {activeView === 'play' && (
              <PlayClubView
                profile={club.profile}
                initialPreset={route.preset}
                initialVenue={route.venue}
                initialGuided={route.guided}
                onToggleFourColor={club.toggleFourColor}
                onToggleSound={club.toggleSound}
                onUpdateNickname={club.setNickname}
                onSetTableViewMode={club.setTableViewMode}
                onSetActiveVenue={club.setActiveVenue}
                onSaveArenaSettings={club.setSavedArenaSettings}
                onRecordHandFinished={club.recordHandFinished}
                onRecordCupWon={club.recordCupWon}
                onRecordMatchCompleted={club.recordMatchCompleted}
                onAdvanceGuidedHand={club.advanceGuidedHand}
                onOpenMyGame={() => navigateTo({ view: 'mygame' })}
                onSyncPlayRoute={(next) =>
                  navigateTo(
                    { view: 'play', preset: next.preset, venue: next.venue, guided: next.guided },
                    { replace: true }
                  )
                }
                onOpenTerms={() => setTermsOpen(true)}
                onBackToLobby={() => navigateTo({ view: 'home' })}
              />
            )}

            {activeView === 'friends' && (
              <FriendsView
                profile={club.profile}
                initialRoomCode={route.roomCode}
                onUpdateNickname={club.setNickname}
                onSyncRoomUrl={(roomCode) =>
                  navigateTo({ view: 'friends', roomCode }, { replace: true })
                }
                onOpenTerms={() => setTermsOpen(true)}
                onTableActiveChange={setFriendsTableActive}
                onBackToLobby={() => navigateTo({ view: 'home' })}
              />
            )}

            {activeView === 'puzzles' && (
              <PuzzlesView
                profile={club.profile}
                initialPuzzleId={route.puzzleId}
                onSolvePuzzle={club.recordPuzzleSolved}
                onPlaySolo={() => navigateTo({ view: 'play' })}
              />
            )}

            {activeView === 'learn' && (
              <LearnView
                profile={club.profile}
                onStartGuidedHands={() =>
                  navigateTo({ view: 'play', preset: 'welcome_6max', venue: 'brooklyn', guided: true })
                }
                onOpenPuzzles={() => navigateTo({ view: 'puzzles' })}
              />
            )}

            {activeView === 'mygame' && (
              <MyGameView
                profile={club.profile}
                cloud={cloud}
                onOpenAccountDialog={() => openAccountDialog('signin')}
                onPlaySolo={(opts) =>
                  navigateTo({ view: 'play', preset: opts?.preset, guided: opts?.guided })
                }
                onOpenPuzzle={(puzzleId) => navigateTo({ view: 'puzzles', puzzleId })}
                onOpenLearn={() => navigateTo({ view: 'learn' })}
                onReloadProfile={club.reloadProfileFromStorage}
              />
            )}
          </Suspense>
        )}
      </main>

      {/* Mobile Thumb-Zone Bottom Navigation Bar (auto-hidden on full-viewport live tables) */}
      {!isFullViewportTable && (
        <nav
          aria-label={isZh ? '移动端底部导航' : 'Mobile navigation'}
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#110D0B]/96 border-t border-[#D9B36C]/22 backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)]"
        >
          <div className="grid grid-cols-6 h-16 max-w-lg mx-auto">
            {(
              [
                {
                  id: 'home' as const,
                  labelEn: 'Home',
                  labelZh: '首页',
                  mobileLabelEn: 'Home',
                  mobileLabelZh: '首页',
                  icon: Home,
                },
                ...navItems,
              ]
            ).map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <a
                  key={item.id}
                  href={hrefForView(item.id)}
                  onClick={handleLinkClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold whitespace-nowrap active:scale-95 transition-[color,transform] cursor-pointer ${
                    isActive ? 'text-[#D9B36C]' : 'text-[#B8ABA0] hover:text-[#F5EFE6]'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 inset-x-3 h-[2px] rounded-full bg-[#D9B36C]"
                    />
                  )}
                  <span
                    className={`inline-flex items-center justify-center rounded-xl px-2.5 py-0.5 transition-colors ${
                      isActive ? 'bg-[#D9B36C]/12' : ''
                    }`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span>
                    {isZh
                      ? (item.mobileLabelZh ?? item.labelZh)
                      : (item.mobileLabelEn ?? item.labelEn)}
                  </span>
                </a>
              );
            })}
          </div>
        </nav>
      )}

      {termsOpen && (
        <Suspense fallback={null}>
          <PokerTermsDialog open={termsOpen} onClose={() => setTermsOpen(false)} />
        </Suspense>
      )}

      {accountOpen && (
        <Suspense fallback={null}>
          <AccountSyncDialog
            open={accountOpen}
            cloud={cloud}
            initialTab={accountInitialTab}
            onClose={() => setAccountOpen(false)}
            onOpenMyGame={() => navigateTo({ view: 'mygame' })}
          />
        </Suspense>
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
        <TurnRiverClubShell />
      </LocaleProvider>
    </ErrorBoundary>
  );
}
