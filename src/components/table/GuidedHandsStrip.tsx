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
        className="rounded-xl bg-[#111D30] border border-amber-300/35 border-l-4 border-l-[#F2C45A] px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
      >
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-extrabold text-[#F2C45A]">
            {step.step}/5 · {isZh ? step.titleZh : step.titleEn}
          </p>
          <p className="text-sm text-[#E4EDF9] leading-snug">
            {isZh ? step.tipZh : step.tipEn}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="guided-explain-btn"
            onClick={() => setExplainOpen(true)}
            className="min-h-[40px] px-3.5 rounded-lg bg-[#1A2C47] hover:bg-[#243B5E] border border-white/15 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            <span>{isZh ? '看图解' : 'Explain'}</span>
          </button>
          <button
            type="button"
            data-testid="guided-skip-btn"
            onClick={onSkip}
            className="min-h-[40px] px-3 rounded-lg bg-transparent hover:bg-white/10 text-xs sm:text-sm font-medium text-[#9BAEC8] hover:text-white cursor-pointer"
          >
            {isZh ? '跳过提示' : 'Skip tips'}
          </button>
        </div>
      </div>

      {/* Safe Separate Teaching Example Modal (live hand stays completely untouched) */}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => setExplainOpen(false)}
        onClick={(e) => {
          const el = dialogRef.current;
          if (!el) return;
          const r = el.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
            setExplainOpen(false);
          }
        }}
        className="w-[460px] rounded-2xl p-0 bg-[#121B2B] text-[#F4F7FB] border border-[#2C3F5E] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#23334D] bg-[#0F1725]">
          <div>
            <p className="text-xs font-bold text-amber-300">
              {isZh ? `引导 ${step.step}/5 · 教学示例` : `Guided ${step.step}/5 · Teaching example`}
            </p>
            <h1 id={titleId} className="text-lg font-bold text-white">
              {isZh ? step.explainHeadlineZh : step.explainHeadlineEn}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setExplainOpen(false)}
            aria-label={isZh ? '关闭' : 'Close'}
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-[#18253A] hover:bg-[#223452] text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-[#0D1624] border border-white/10 p-4 flex flex-col items-center gap-3">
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

          <p className="text-sm text-[#DCE6F5] leading-relaxed">
            {isZh ? step.explainBodyZh : step.explainBodyEn}
          </p>

          <p className="text-xs text-[#8FA4C2]">
            {isZh
              ? '你当前牌桌上的手牌和筹码不会受到任何影响。'
              : 'Your live cards, chips, and turn are completely untouched.'}
          </p>

          <button
            type="button"
            onClick={() => setExplainOpen(false)}
            className="min-h-[48px] w-full rounded-xl bg-[#E63E56] hover:bg-[#F14E65] text-white font-bold text-sm cursor-pointer"
          >
            {isZh ? '回到当前这手牌' : 'Back to this hand'}
          </button>
        </div>
      </dialog>
    </>
  );
}
