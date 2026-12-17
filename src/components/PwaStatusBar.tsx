import { useEffect, useRef } from 'react';
import { RefreshCw, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';

interface PwaStatusBarProps {
  isOnline: boolean;
  updateAvailable: boolean;
  onApplyUpdate: () => void;
  onDismissUpdate: () => void;
  iosGuideOpen: boolean;
  onCloseIosGuide: () => void;
}

export function PwaStatusBar({
  isOnline,
  updateAvailable,
  onApplyUpdate,
  onDismissUpdate,
  iosGuideOpen,
  onCloseIosGuide,
}: PwaStatusBarProps) {
  const { t } = useLocale();
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (iosGuideOpen) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [iosGuideOpen]);

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          data-testid="pwa-offline-badge"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] left-3 z-50 inline-flex items-center gap-1.5 rounded-full border border-[#D9B36C]/45 bg-[#161210]/95 px-3 py-1.5 text-xs font-semibold text-[#E7C787] shadow-[0_10px_28px_rgba(4,3,2,0.55)] backdrop-blur-md"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#D9B36C]" aria-hidden="true" />
          <span>{t('pwa.offlineBadge')}</span>
        </div>
      )}

      {updateAvailable && (
        <div
          role="status"
          aria-live="polite"
          data-testid="pwa-update-toast"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] right-3 z-50 flex items-center gap-2 rounded-xl border border-[#D9B36C]/35 bg-[#161210]/96 px-3 py-2 text-xs text-[#F5EFE6] shadow-[0_14px_34px_rgba(4,3,2,0.65)] backdrop-blur-md"
        >
          <RefreshCw className="h-3.5 w-3.5 shrink-0 text-[#D9B36C]" aria-hidden="true" />
          <span className="font-semibold">{t('pwa.updateReady')}</span>
          <button
            type="button"
            onClick={onApplyUpdate}
            className="min-h-[36px] rounded-lg bg-[#D9B36C] px-2.5 py-1 text-xs font-bold text-[#14100C] hover:bg-[#E7C787] transition-colors cursor-pointer"
          >
            {t('pwa.reload')}
          </button>
          <button
            type="button"
            onClick={onDismissUpdate}
            aria-label={t('common.close')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#B8ABA0] hover:bg-[#1F1915] hover:text-[#F5EFE6] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {iosGuideOpen && (
        <dialog
          ref={dialogRef}
          aria-labelledby="ios-pwa-guide-title"
          onCancel={(e) => {
            e.preventDefault();
            onCloseIosGuide();
          }}
          onClick={(e) => {
            const dialog = dialogRef.current;
            if (!dialog || e.target !== dialog) return;
            const rect = dialog.getBoundingClientRect();
            const inside =
              e.clientX >= rect.left &&
              e.clientX <= rect.right &&
              e.clientY >= rect.top &&
              e.clientY <= rect.bottom;
            if (!inside) onCloseIosGuide();
          }}
          {...({ closedby: 'any' } as Record<string, string>)}
          className="hidden open:flex fixed inset-x-0 bottom-0 sm:inset-auto sm:m-auto m-0 w-full max-w-none sm:max-w-sm flex-col rounded-t-2xl sm:rounded-2xl border border-[#D9B36C]/30 bg-[#161210] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#F5EFE6] shadow-[0_24px_56px_rgba(4,3,2,0.75)] backdrop:bg-[#080605]/80 backdrop:backdrop-blur-xs"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D9B36C]/35 bg-[#D9B36C]/14 text-[#D9B36C]">
                <Smartphone className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="ios-pwa-guide-title" className="font-display text-base font-bold text-[#F5EFE6]">
                  {t('pwa.iosTitle')}
                </h2>
                <p className="text-xs text-[#B8ABA0]">{t('pwa.iosSubtitle')}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseIosGuide}
              aria-label={t('common.close')}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#B8ABA0] hover:bg-[#1F1915] hover:text-[#F5EFE6] transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <ol className="mt-4 space-y-2.5 text-sm text-[#DDD3C6]">
            <li className="flex items-start gap-2.5 rounded-xl border border-[#D9B36C]/20 bg-[#110D0B] p-3">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D9B36C]/18 font-mono text-xs font-bold text-[#E7C787]">
                1
              </span>
              <span className="flex items-center gap-1.5 leading-snug">
                <Share className="h-4 w-4 shrink-0 text-[#D9B36C]" aria-hidden="true" />
                {t('pwa.iosStep1')}
              </span>
            </li>
            <li className="flex items-start gap-2.5 rounded-xl border border-[#D9B36C]/20 bg-[#110D0B] p-3">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D9B36C]/18 font-mono text-xs font-bold text-[#E7C787]">
                2
              </span>
              <span className="leading-snug">{t('pwa.iosStep2')}</span>
            </li>
          </ol>

          <button
            type="button"
            onClick={onCloseIosGuide}
            className="mt-4 min-h-[44px] w-full rounded-xl bg-[#D9B36C] px-4 py-2.5 text-sm font-extrabold text-[#14100C] hover:bg-[#E7C787] transition-colors cursor-pointer"
          >
            {t('pwa.gotIt')}
          </button>
        </dialog>
      )}
    </>
  );
}
