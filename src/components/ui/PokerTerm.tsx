import { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import {
  ESSENTIAL_TERM_IDS,
  getTermText,
  type PokerTermId,
} from '../../data/pokerTerms';
import { useLocale } from '../../i18n/LocaleContext';

interface PokerTermProps {
  term: PokerTermId;
  children?: string;
  className?: string;
}

/**
 * Inline explained poker term. Every necessary poker word can be wrapped in
 * <PokerTerm term="flop" /> so players tap once for a friendly 1-sentence
 * plain-language explanation without leaving their hand.
 */
export function PokerTerm({ term, children, className = '' }: PokerTermProps) {
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  const popId = useId();
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const text = getTermText(term, locale);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <span ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={popId}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="inline-flex items-center gap-0.5 underline decoration-dotted decoration-[#D9B36C]/75 underline-offset-4 text-[#E7C787] hover:text-[#F5EFE6] cursor-pointer font-medium transition-colors"
      >
        <span>{children ?? text.label}</span>
        <HelpCircle className="w-3 h-3 opacity-80 shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={popId}
          role="region"
          aria-label={text.label}
          className="absolute z-50 left-1/2 -translate-x-1/2 bottom-full mb-2 w-64 max-w-[85vw] rounded-xl p-3.5 text-left club-panel border border-[#D9B36C]/35 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <span className="text-sm font-bold text-[#D9B36C]">{text.label}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={locale === 'zh-CN' ? '关闭解释' : 'Close explanation'}
              className="text-[#B8ABA0] hover:text-[#F5EFE6] p-0.5 cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="text-[13px] text-[#F5EFE6] leading-snug">{text.short}</p>
          <p className="text-[12px] text-[#B8ABA0] mt-2 leading-snug">{text.example}</p>
        </div>
      )}
    </span>
  );
}

interface PokerTermsDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Native <dialog> quick reference showing ONLY essential poker terms in plain language.
 */
export function PokerTermsDialog({ open, onClose }: PokerTermsDialogProps) {
  const { locale } = useLocale();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const isZh = locale === 'zh-CN';

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      onCancel={onClose}
      onClose={onClose}
      onClick={(e) => {
        const el = dialogRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const outside =
          e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        if (outside) onClose();
      }}
      className="w-[min(540px,calc(100vw-1.5rem))] rounded-2xl p-0 bg-[#161210] text-[#F5EFE6] border border-[#D9B36C]/28 shadow-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#D9B36C]/20 bg-[#110D0B]">
        <div>
          <h1 id={titleId} className="font-display text-lg font-bold text-[#F5EFE6]">
            {isZh ? '牌桌常用词速查' : 'Quick Table Words'}
          </h1>
          <p className="text-sm text-[#B8ABA0]">
            {isZh
              ? '只保留打德州真正需要的几个词，一句大白话讲明白。'
              : 'Just the handful of words you actually hear at a poker table.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={isZh ? '关闭' : 'Close'}
          className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/20 text-[#F5EFE6] cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="p-5 overflow-y-auto max-h-[65dvh] space-y-3">
        {ESSENTIAL_TERM_IDS.map((id) => {
          const item = getTermText(id, locale);
          return (
            <div
              key={id}
              className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 hover:border-[#D9B36C]/35 px-4 py-3 space-y-1 transition-colors"
            >
              <p className="text-sm font-bold text-[#D9B36C]">{item.label}</p>
              <p className="text-sm text-[#F5EFE6] leading-relaxed">{item.short}</p>
              <p className="text-[13px] text-[#B8ABA0] leading-snug">{item.example}</p>
            </div>
          );
        })}
      </div>
    </dialog>
  );
}
