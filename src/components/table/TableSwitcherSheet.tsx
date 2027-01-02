import { useEffect, useId, useRef } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import {
  PLAY_PRESETS,
  VENUES,
  type PlayPresetId,
  type VenueId,
} from '../../data/botsAndVenues';
import { useLocale } from '../../i18n/LocaleContext';

export interface TableSwitcherSheetProps {
  open: boolean;
  venueId: VenueId;
  presetId: PlayPresetId;
  isCustomTableSize?: boolean;
  customModeLabel?: string;
  onSelectVenue: (venueId: VenueId) => void;
  onSelectPreset: (presetId: PlayPresetId) => void;
  onClose: () => void;
}

export function TableSwitcherSheet({
  open,
  venueId,
  presetId,
  isCustomTableSize = false,
  customModeLabel,
  onSelectVenue,
  onSelectPreset,
  onClose,
}: TableSwitcherSheetProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>): boolean => {
    const el = dialogRef.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      data-testid="table-switcher-sheet"
      onCancel={onClose}
      onClose={onClose}
      onPointerDown={(e) => {
        if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
          return;
        }
        pressedOutsideRef.current = isOutsideDialog(e);
      }}
      onPointerUp={(e) => {
        if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
          return;
        }
        if (pressedOutsideRef.current && isOutsideDialog(e)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
      className="w-[min(680px,calc(100vw-1.5rem))] rounded-2xl p-0 bg-[#161210] text-[#F5EFE6] border border-[#D9B36C]/30 shadow-[0_24px_64px_rgba(4,2,2,0.82)] overflow-hidden"
    >
      {open && (
        <div className="flex flex-col max-h-[calc(100dvh-2rem)]">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#D9B36C]/18 bg-[#110D0B] shrink-0">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#D9B36C]">
                {isZh ? '私人俱乐部牌厅' : 'Club Rooms & Formats'}
              </p>
              <h1 id={titleId} className="text-lg sm:text-xl font-bold text-[#F5EFE6] leading-tight">
                {isZh ? '切换场馆与牌局模式' : 'Switch Salon & Game Format'}
              </h1>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isZh ? '关闭' : 'Close'}
              className="min-h-[40px] min-w-[40px] rounded-xl inline-flex items-center justify-center bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-[#F5EFE6] cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 space-y-6 overflow-y-auto">
            {/* Venues Section */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-sans text-xs font-bold uppercase tracking-[0.12em] text-[#D9B36C]">
                  {isZh ? '选择俱乐部场馆' : 'Select Salon Venue'}
                </h2>
                <span className="text-xs text-[#B8ABA0]">
                  {isZh ? '切换盲注与桌面质感' : 'Changes blinds & velvet table'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {VENUES.map((v) => {
                  const active = venueId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      data-testid={`switcher-venue-${v.id}`}
                      aria-pressed={active}
                      onClick={() => {
                        onSelectVenue(v.id);
                        onClose();
                      }}
                      className={`group text-left rounded-xl p-3 border transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer flex flex-col gap-2.5 ${
                        active
                          ? 'bg-[#1F1915] border-[#D9B36C] ring-1 ring-[#D9B36C]/40 shadow-[0_8px_24px_rgba(4,2,2,0.5)]'
                          : 'bg-[#110D0B] border-[#D9B36C]/18 hover:border-[#D9B36C]/48 hover:bg-[#1A1411]'
                      }`}
                    >
                      {/* Felt Swatch Preview */}
                      <div
                        className={`relative h-12 w-full rounded-lg overflow-hidden border border-[#D9B36C]/25 ${v.feltClass}`}
                      >
                        <span className="absolute left-2 bottom-1.5 px-2 py-0.5 rounded-md bg-[#0D0B0A]/80 border border-[#D9B36C]/30 font-mono text-xs font-bold text-[#F5EFE6] tabular-nums">
                          {v.blindsLabel}
                        </span>
                        {active && (
                          <span className="absolute right-2 top-1.5 w-5 h-5 rounded-full bg-[#D9B36C] text-[#14100C] inline-flex items-center justify-center shadow">
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                          </span>
                        )}
                      </div>

                      <div className="space-y-0.5 min-w-0">
                        <p className="text-sm font-bold text-[#F5EFE6] leading-snug truncate">
                          {isZh ? v.nameZh : v.nameEn}
                        </p>
                        <p className="text-xs text-[#B8ABA0] leading-snug line-clamp-2">
                          {isZh ? v.subtitleZh : v.subtitleEn}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Game Mode Presets Section */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-sans text-xs font-bold uppercase tracking-[0.12em] text-[#D9B36C]">
                  {isZh ? '选择牌局模式' : 'Select Game Format'}
                </h2>
                {isCustomTableSize && customModeLabel && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D9B36C]/15 border border-[#D9B36C]/40 text-xs font-semibold text-[#E7C787]">
                    <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{customModeLabel}</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {PLAY_PRESETS.map((p) => {
                  const active = !isCustomTableSize && presetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`switcher-preset-${p.id}`}
                      aria-pressed={active}
                      onClick={() => {
                        onSelectPreset(p.id);
                        onClose();
                      }}
                      className={`text-left rounded-xl p-3.5 border transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer flex flex-col justify-between gap-2 ${
                        active
                          ? 'bg-[#1F1915] border-[#D9B36C] ring-1 ring-[#D9B36C]/40 shadow-[0_8px_22px_rgba(4,2,2,0.45)]'
                          : 'bg-[#110D0B] border-[#D9B36C]/18 hover:border-[#D9B36C]/48 hover:bg-[#1A1411]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-bold text-[#F5EFE6] leading-snug">
                          {isZh ? p.titleZh : p.titleEn}
                        </span>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-md font-mono text-xs font-bold tabular-nums border ${
                            active
                              ? 'bg-[#D9B36C] text-[#14100C] border-[#D9B36C]'
                              : 'bg-[#1F1915] text-[#E7C787] border-[#D9B36C]/24'
                          }`}
                        >
                          {isZh
                            ? `${p.tableSize}人 · ${p.startingStackBb}BB`
                            : `${p.tableSize}-Max · ${p.startingStackBb}BB`}
                        </span>
                      </div>
                      <p className="text-xs text-[#B8ABA0] leading-relaxed">
                        {isZh ? p.descZh : p.descEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}
    </dialog>
  );
}
