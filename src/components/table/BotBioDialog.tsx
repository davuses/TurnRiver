import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import type { BotCharacter } from '../../data/botsAndVenues';
import { useLocale } from '../../i18n/LocaleContext';
import { BotAvatar } from '../ui/BotAvatar';

interface BotBioDialogProps {
  bot: BotCharacter | null;
  stackChips?: number;
  onClose: () => void;
}

export function BotBioDialog({ bot, stackChips, onClose }: BotBioDialogProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (bot && !el.open) {
      el.showModal();
    } else if (!bot && el.open) {
      el.close();
    }
  }, [bot]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        const el = dialogRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
          onClose();
        }
      }}
      className="w-[420px] rounded-2xl p-0 bg-[#121B2B] text-[#F4F7FB] border border-[#2C3F5E] shadow-2xl overflow-hidden"
    >
      {bot && (
        <div>
          <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#23334D] bg-[#0F1725]">
            <div className="flex items-center gap-3.5">
              <BotAvatar id={bot.id} name={isZh ? bot.nameZh : bot.nameEn} size="lg" />
              <div>
                <h1 id={titleId} className="text-lg font-bold text-white">
                  {isZh ? bot.nameZh : bot.nameEn}
                </h1>
                <p className="text-sm font-semibold" style={{ color: bot.accentColor }}>
                  {isZh ? bot.styleTagZh : bot.styleTagEn} · {isZh ? bot.cityZh : bot.cityEn}
                </p>
                {typeof stackChips === 'number' && (
                  <p className="text-xs text-[#9BAEC8] tabular-nums mt-0.5">
                    {isZh ? `桌上筹码：${stackChips.toLocaleString()}` : `Stack: ${stackChips.toLocaleString()} chips`}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isZh ? '关闭' : 'Close'}
              className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-[#18253A] hover:bg-[#223452] text-slate-200 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <p className="text-sm italic text-amber-200/95">
              “{isZh ? bot.quoteZh : bot.quoteEn}”
            </p>
            <p className="text-sm text-[#DCE6F5] leading-relaxed">
              {isZh ? bot.bioZh : bot.bioEn}
            </p>
            <div className="rounded-xl bg-[#0E1624] border border-[#22334D] p-3.5 space-y-1">
              <p className="text-xs font-bold text-emerald-300">
                {isZh ? '对付他的小技巧' : 'How to play against them'}
              </p>
              <p className="text-sm text-[#C7D5E8] leading-relaxed">
                {isZh ? bot.styleHintZh : bot.styleHintEn}
              </p>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
