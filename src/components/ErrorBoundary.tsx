import React from 'react';
import { resolveInitialLocale } from '../i18n/LocaleContext';
import { LOCALE_STORAGE_KEY, translateKey, type Locale } from '../i18n/translations';
import { isChunkLoadError, tryAutoReloadForChunkError } from '../utils/chunkRecovery';

interface State {
  hasError: boolean;
  message: string;
  isChunkError: boolean;
}

function getBoundaryLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
  return resolveInitialLocale(window.location.search, stored);
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isChunkError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
      isChunkError: isChunkLoadError(error),
    };
  }

  componentDidCatch(error: Error) {
    console.error('TurnRiver ErrorBoundary caught:', error);
    if (isChunkLoadError(error)) {
      tryAutoReloadForChunkError();
    }
  }

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      const locale = getBoundaryLocale();
      const description = this.state.isChunkError
        ? translateKey(locale, 'error.chunkDesc')
        : translateKey(locale, 'error.desc');

      return (
        <div className="min-h-screen bg-[#080E18] text-[#E6EDF5] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#101A2B] border border-white/15 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h1 className="text-xl font-semibold text-white">
              {translateKey(locale, 'error.title')}
            </h1>
            <p className="text-sm text-[#C7D5E8] leading-relaxed">{description}</p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {this.state.isChunkError ? (
                <button
                  type="button"
                  onClick={this.handleReload}
                  className="px-4 py-2.5 text-sm font-semibold rounded-xl bg-[#F2C45A] text-[#111622] hover:bg-[#F7D177] transition-colors cursor-pointer"
                >
                  {translateKey(locale, 'error.reload')}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      this.setState({ hasError: false, message: '', isChunkError: false })
                    }
                    className="px-4 py-2.5 text-sm font-semibold rounded-xl bg-[#F2C45A] text-[#111622] hover:bg-[#F7D177] transition-colors cursor-pointer"
                  >
                    {translateKey(locale, 'error.retry')}
                  </button>
                  <button
                    type="button"
                    onClick={this.handleReload}
                    className="px-4 py-2.5 text-sm font-semibold rounded-xl bg-white/10 text-white hover:bg-white/15 border border-white/15 transition-colors cursor-pointer"
                  >
                    {translateKey(locale, 'error.reload')}
                  </button>
                </>
              )}
            </div>
            {this.state.message && (
              <details className="pt-1 text-xs text-[#8DA2BF]">
                <summary className="cursor-pointer hover:text-[#C7D5E8] select-none">
                  {translateKey(locale, 'error.details')}
                </summary>
                <p className="mt-2 font-mono break-words rounded-lg bg-[#080E18] border border-white/10 p-2.5 text-[11px] text-[#9BAEC8]">
                  {this.state.message}
                </p>
              </details>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
