import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import type { BotCharacter } from '../../data/botsAndVenues';
import { useLocale } from '../../i18n/LocaleContext';
import { BotAvatar } from '../ui/BotAvatar';

interface BotBioDialogProps {
  bot: BotCharacter | null;
  stackChips?: number;
  eliminated?: boolean;
  onClose: () => void;
}

export function BotBioDialog({ bot, stackChips, eliminated = false, onClose }: BotBioDialogProps) {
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
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      onCancel={onClose}
      onClose={onClose}
      onClick={(e) => {
        const el = dialogRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
          onClose();
        }
      }}
      className="w-[min(420px,calc(100vw-1.5rem))] rounded-2xl p-0 bg-[#161210] text-[#F5EFE6] border border-[#D9B36C]/30 shadow-[0_24px_64px_rgba(4,2,2,0.82)] overflow-hidden"
    >
      {bot && (
        <div>
          <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#D9B36C]/18 bg-[#110D0B]">
            <div className="flex items-center gap-3.5 min-w-0">
              <BotAvatar id={bot.id} name={isZh ? bot.nameZh : bot.nameEn} size="lg" eliminated={eliminated} />
              <div className="min-w-0">
                <h1 id={titleId} className="text-xl font-bold text-[#F5EFE6] leading-tight truncate">
                  {isZh ? bot.nameZh : bot.nameEn}
                </h1>
                <p className="text-sm font-semibold truncate" style={{ color: bot.accentColor }}>
                  {isZh ? bot.styleTagZh : bot.styleTagEn} · {isZh ? bot.cityZh : bot.cityEn}
                </p>
                {eliminated ? (
                  <p className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#2A1217] border border-[#D94254]/50 text-xs font-bold text-[#FDA4AF] mt-1">
                    {isZh ? '已在本届杯赛出局' : 'Eliminated from this Cup'}
                  </p>
                ) : (
                  typeof stackChips === 'number' && (
                    <p className="text-xs font-mono text-[#B8ABA0] tabular-nums mt-0.5">
                      {isZh ? `桌上筹码：${stackChips.toLocaleString()}` : `Stack: ${stackChips.toLocaleString()} chips`}
                    </p>
                  )
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isZh ? '关闭' : 'Close'}
              className="min-h-[38px] min-w-[38px] rounded-xl inline-flex items-center justify-center bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-[#F5EFE6] cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <p className="text-sm italic text-[#E7C787]">
              “{isZh ? bot.quoteZh : bot.quoteEn}”
            </p>
            <p className="text-sm text-[#F5EFE6] leading-relaxed">
              {isZh ? bot.bioZh : bot.bioEn}
            </p>
            <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/20 p-3.5 space-y-1">
              <p className="text-xs font-bold text-[#6EE7B7]">
                {isZh ? '对付他的小技巧' : 'How to play against them'}
              </p>
              <p className="text-sm text-[#B8ABA0] leading-relaxed">
                {isZh ? bot.styleHintZh : bot.styleHintEn}
              </p>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
