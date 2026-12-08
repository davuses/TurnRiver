import { useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import { useLocale } from '../../i18n/LocaleContext';

export interface FreeFoldConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmFold: () => void;
  onCheckInstead: () => void;
}

export function FreeFoldConfirmModal({
  open,
  onClose,
  onConfirmFold,
  onCheckInstead,
}: FreeFoldConfirmModalProps) {
  const { t } = useLocale();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogFocusTrap({
    open,
    containerRef: dialogRef,
    initialFocusRef: cancelBtnRef,
    onClose,
  });

  if (!open) return null;

  return (
    <div
      data-testid="free-fold-confirm-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="free-fold-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-md rounded-xl bg-[#0D1512] border border-amber-400/35 shadow-2xl p-5 space-y-4 focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
            <h3 id="free-fold-confirm-title" className="text-base font-semibold text-white">
              {t('arena.freeFoldTitle')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <p className="text-sm text-slate-300 leading-relaxed">{t('arena.freeFoldBody')}</p>
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            ref={cancelBtnRef}
            type="button"
            data-testid="free-fold-cancel-btn"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-[#141E1B] hover:bg-[#1E2D28] border border-[#283B34] text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            data-testid="free-fold-confirm-btn"
            onClick={() => {
              onClose();
              onConfirmFold();
            }}
            className="px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-xs font-semibold text-rose-200 cursor-pointer"
          >
            {t('arena.freeFoldConfirm')}
          </button>
          <button
            type="button"
            data-testid="free-fold-check-btn"
            onClick={() => {
              onClose();
              onCheckInstead();
            }}
            className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-semibold text-slate-950 cursor-pointer"
          >
            {t('arena.freeFoldCheckInstead')}
          </button>
        </div>
      </div>
    </div>
  );
}
