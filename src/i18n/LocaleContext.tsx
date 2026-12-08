import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  LOCALE_STORAGE_KEY,
  translateKey,
  type Locale,
  type TranslationKey,
} from './translations';

interface LocaleContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: (key: TranslationKey) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function resolveInitialLocale(search: string, stored: string | null): Locale {
  try {
    const params = new URLSearchParams(search);
    const qp = params.get('lang')?.trim().toLowerCase();
    if (qp === 'zh-cn' || qp === 'zh' || qp === 'zh-hans') return 'zh-CN';
    if (qp === 'en' || qp === 'en-us') return 'en';
  } catch {
    // Ignore malformed query string
  }
  if (stored === 'en' || stored === 'zh-CN') return stored;
  return 'en';
}

export function buildLocaleSyncUrl(href: string, nextLocale: Locale): string | null {
  try {
    const url = new URL(href);
    if (!url.searchParams.has('lang')) return null;
    if (url.searchParams.get('lang') === nextLocale) return null;
    url.searchParams.set('lang', nextLocale);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

function syncLocaleQueryParam(nextLocale: Locale): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const nextUrl = buildLocaleSyncUrl(window.location.href, nextLocale);
    if (nextUrl) {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  } catch {
    // Ignore restricted history environments (e.g. sandboxed iframes)
  }
}

function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {
    // Ignore storage access failures
  }
  return resolveInitialLocale(window.location.search, stored);
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  useEffect(() => {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage quota errors
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      const isZh = locale === 'zh-CN';
      const desc = isZh
        ? '6 人桌 100bb 无限注德州扑克训练与复盘：翻前范围、翻后决策、底池赔率与跟注 EV、多街读牌及 AI 牌桌对练。'
        : "6-max 100bb Texas Hold'em training studio with preflop ranges, postflop decision drills, pot odds & call EV math, hand reading, and live table play.";
      const ogTitle = translateKey(locale, 'meta.pageTitle');
      const setMeta = (selector: string, content: string) => {
        document.querySelector<HTMLMetaElement>(selector)?.setAttribute('content', content);
      };
      setMeta('meta[name="description"]', desc);
      setMeta('meta[property="og:title"]', ogTitle);
      setMeta('meta[property="og:description"]', desc);
      setMeta('meta[property="og:locale"]', isZh ? 'zh_CN' : 'en_US');
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    syncLocaleQueryParam(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === 'en' ? 'zh-CN' : 'en');
  }, [locale, setLocale]);

  const t = useCallback(
    (key: TranslationKey) => translateKey(locale, key),
    [locale]
  );

  const value = useMemo(
    () => ({ locale, setLocale, toggleLocale, t }),
    [locale, setLocale, toggleLocale, t]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error('useLocale must be used inside a LocaleProvider');
  }
  return ctx;
}
