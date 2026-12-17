import { useEffect, useId, useRef, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { GUIDED_STEPS } from '../../data/guidedHands';
import { useLocale } from '../../i18n/LocaleContext';
import { PokerCard } from '../ui/PokerCard';

interface GuidedHandsStripProps {
  handNumber: number; // 1..5
  fourColorDeck: boolean;
  onSkip: () => void;
}

export function GuidedHandsStrip({
  handNumber,
  fourColorDeck,
  onSkip,
}: GuidedHandsStripProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const [explainOpen, setExplainOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  const stepIdx = Math.min(4, Math.max(0, handNumber - 1));
  const step = GUIDED_STEPS[stepIdx];

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (explainOpen && !el.open) {
      el.showModal();
    } else if (!explainOpen && el.open) {
      el.close();
    }
  }, [explainOpen]);

  return (
    <>
      <div
        data-testid="guided-hands-strip"
        className="club-panel rounded-xl border border-[#D9B36C]/32 border-l-4 border-l-[#D9B36C] px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
      >
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-extrabold text-[#D9B36C] font-mono tabular-nums">
            {step.step}/5 · {isZh ? step.titleZh : step.titleEn}
          </p>
          <p className="text-sm text-[#F5EFE6] leading-snug">
            {isZh ? step.tipZh : step.tipEn}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="guided-explain-btn"
            onClick={() => setExplainOpen(true)}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/30 text-xs sm:text-sm font-semibold text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
            <span>{isZh ? '看图解' : 'Explain'}</span>
          </button>
          <button
            type="button"
            data-testid="guided-skip-btn"
            onClick={onSkip}
            className="min-h-[40px] px-3 rounded-xl bg-transparent hover:bg-white/8 text-xs sm:text-sm font-medium text-[#B8ABA0] hover:text-[#F5EFE6] cursor-pointer transition-colors"
          >
            {isZh ? '跳过提示' : 'Skip tips'}
          </button>
        </div>
      </div>

      {/* Safe Separate Teaching Example Modal (live hand stays completely untouched) */}
      <dialog
        ref={dialogRef}
        {...({ closedby: 'any' } as Record<string, string>)}
        aria-labelledby={titleId}
        onCancel={() => setExplainOpen(false)}
        onClose={() => setExplainOpen(false)}
        onClick={(e) => {
          const el = dialogRef.current;
          if (!el) return;
          const r = el.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
            setExplainOpen(false);
          }
        }}
        className="w-[min(460px,calc(100vw-1.5rem))] rounded-2xl p-0 bg-[#161210] text-[#F5EFE6] border border-[#D9B36C]/30 shadow-[0_24px_64px_rgba(4,2,2,0.82)] overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#D9B36C]/18 bg-[#110D0B]">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#D9B36C] font-mono tabular-nums">
              {isZh ? `引导 ${step.step}/5 · 教学示例` : `Guided ${step.step}/5 · Teaching example`}
            </p>
            <h1 id={titleId} className="text-lg font-bold text-[#F5EFE6] leading-tight">
              {isZh ? step.explainHeadlineZh : step.explainHeadlineEn}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setExplainOpen(false)}
            aria-label={isZh ? '关闭' : 'Close'}
            className="min-h-[38px] min-w-[38px] rounded-xl inline-flex items-center justify-center bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-[#F5EFE6] cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-[#0D0B0A] border border-[#D9B36C]/18 p-4 flex flex-col items-center gap-3">
            {step.sampleBoard && (
              <div className="flex items-center gap-1.5">
                {step.sampleBoard.map((c, idx) => (
                  <PokerCard key={`sb-${idx}`} card={c} fourColor={fourColorDeck} size="xs" />
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              {step.sampleCards.map((c, idx) => (
                <PokerCard key={`sc-${idx}`} card={c} fourColor={fourColorDeck} size="sm" winner />
              ))}
            </div>
          </div>

          <p className="text-sm text-[#F5EFE6] leading-relaxed">
            {isZh ? step.explainBodyZh : step.explainBodyEn}
          </p>

          <p className="text-xs text-[#B8ABA0]">
            {isZh
              ? '你当前牌桌上的手牌和筹码不会受到任何影响。'
              : 'Your live cards, chips, and turn are completely untouched.'}
          </p>

          <button
            type="button"
            onClick={() => setExplainOpen(false)}
            className="min-h-[48px] w-full rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] font-bold text-sm cursor-pointer transition-colors shadow-[0_8px_20px_rgba(217,179,108,0.24)]"
          >
            {isZh ? '回到当前这手牌' : 'Back to this hand'}
          </button>
        </div>
      </dialog>
    </>
  );
}
