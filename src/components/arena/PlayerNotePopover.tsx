import { useEffect, useRef } from 'react';
import { CheckCircle2, EyeOff, Lock, X, XCircle } from 'lucide-react';
import {
  ALL_BOT_ARCHETYPES,
  computeHudDisplay,
  type BotArchetype,
  type TableSeat,
} from '../../poker/tableEngine';
import {
  COLOR_TAG_DOT,
  type OpponentScoutingNote,
  type PlayerColorTag,
} from '../../store/useArenaSessionStore';
import { useLocale } from '../../i18n/LocaleContext';
import { translateArchetype } from '../../i18n/translations';

export interface PlayerNotePopoverProps {
  seat: TableSeat;
  note: OpponentScoutingNote;
  blindReadMode: boolean;
  onSaveNote: (patch: Partial<OpponentScoutingNote>) => void;
  onClose: () => void;
}

const COLOR_TAGS: { id: PlayerColorTag; labelEn: string; labelZh: string; swatchClass: string }[] = [
  { id: 'none', labelEn: 'None', labelZh: '无', swatchClass: 'bg-[#141E1B] border-slate-500/70' },
  { id: 'red', labelEn: 'Red', labelZh: '红色', swatchClass: 'bg-rose-500 border-rose-300' },
  { id: 'green', labelEn: 'Green', labelZh: '绿色', swatchClass: 'bg-emerald-500 border-emerald-300' },
  { id: 'blue', labelEn: 'Blue', labelZh: '蓝色', swatchClass: 'bg-sky-500 border-sky-300' },
  { id: 'gold', labelEn: 'Gold', labelZh: '金色', swatchClass: 'bg-amber-400 border-amber-200' },
  { id: 'purple', labelEn: 'Purple', labelZh: '紫色', swatchClass: 'bg-violet-500 border-violet-300' },
];

const BLIND_READ_MIN_HANDS = 5;

const BOT_TENDENCY_PROFILE: Record<
  BotArchetype,
  { open: number; threeBet: number; cbet: number; bluff: number; callDown: number; trap: number }
> = {
  'Balanced Reg': { open: 62, threeBet: 60, cbet: 66, bluff: 55, callDown: 58, trap: 48 },
  'Tight-Aggressive': { open: 48, threeBet: 55, cbet: 72, bluff: 42, callDown: 46, trap: 36 },
  'Loose-Aggressive': { open: 84, threeBet: 82, cbet: 78, bluff: 80, callDown: 56, trap: 52 },
  'Calling Station': { open: 76, threeBet: 16, cbet: 34, bluff: 18, callDown: 92, trap: 24 },
  'Tight Nit': { open: 26, threeBet: 24, cbet: 52, bluff: 15, callDown: 30, trap: 44 },
  Maniac: { open: 95, threeBet: 94, cbet: 88, bluff: 92, callDown: 64, trap: 30 },
};

export function PlayerNotePopover({
  seat,
  note,
  blindReadMode,
  onSaveNote,
  onClose,
}: PlayerNotePopoverProps) {
  const { locale, t } = useLocale();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Open as native modal <dialog> with Safari light-dismiss fallback for closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) {
      try {
        dialog.showModal();
      } catch {
        // Fallback if jsdom/unsupported
        dialog.setAttribute('open', '');
      }
    }

    const handleClose = () => onCloseRef.current();
    dialog.addEventListener('close', handleClose);

    let cleanupFallback: (() => void) | undefined;
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e) && dialog.open) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback?.();
      if (dialog.open) {
        dialog.close();
      }
    };
  }, []);

  const hud = computeHudDisplay(seat.stats);
  const hasGuessed = Boolean(note.blindReadGuess);
  const revealArchetype = !blindReadMode || hasGuessed;
  const canGuessBlindRead = seat.stats.handsDealt >= BLIND_READ_MIN_HANDS;

  const archetypeLabel =
    seat.archetype === 'Hero'
      ? seat.archetype
      : revealArchetype
        ? translateArchetype(locale, seat.archetype)
        : t('arena.hiddenTag');

  const handleSelectGuess = (guess: BotArchetype) => {
    const isCorrect = guess === seat.archetype;
    onSaveNote({
      blindReadGuess: guess,
      blindReadCorrect: isCorrect,
    });
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="player-note-popover-title"
      data-testid="player-note-popover"
      className="m-0 mt-auto sm:m-auto w-full max-w-none sm:max-w-md max-h-[88dvh] sm:max-h-[85dvh] p-0 bg-[#0E1513] text-[#F2F4F1] border-t border-x sm:border border-[#243630] rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden hidden open:flex flex-col backdrop:bg-black/70 backdrop:backdrop-blur-[2px] focus:outline-none"
    >
      {/* Mobile Bottom-Sheet Drag Handle Affordance */}
      <div className="sm:hidden flex justify-center pt-2 pb-0.5 bg-[#0A100E] shrink-0" aria-hidden="true">
        <span className="w-10 h-1 rounded-full bg-[#2A3F38]" />
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-[#1B2823] bg-[#0A100E] shrink-0">
        <div className="min-w-0">
          <p className="text-[11px] font-mono text-emerald-400">{t('arena.playerProfile')}</p>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${COLOR_TAG_DOT[note.colorTag]}`}
              aria-hidden="true"
            />
            <h2
              id="player-note-popover-title"
              className="text-sm font-semibold text-white truncate"
            >
              {seat.name}
            </h2>
            <span className="px-1.5 py-0.5 text-[11px] font-mono rounded bg-[#15221E] border border-[#243630] text-slate-300">
              {seat.position}
            </span>
            <span
              data-testid="popover-archetype-badge"
              className={`px-2 py-0.5 text-[11px] font-medium rounded border inline-flex items-center gap-1 ${
                revealArchetype
                  ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                  : 'bg-amber-500/12 border-amber-400/35 text-amber-200'
              }`}
            >
              {!revealArchetype && <EyeOff className="w-2.5 h-2.5" aria-hidden="true" />}
              <span>{archetypeLabel}</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          autoFocus
          data-testid="close-player-note-popover"
          onClick={onClose}
          aria-label={t('arena.cancel')}
          className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg text-slate-400 hover:text-white hover:bg-[#17231F] inline-flex items-center justify-center cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-5 overflow-y-auto flex-1">
        {/* Extended HUD Grid */}
        <div className="grid grid-cols-4 gap-2">
          {[
            { label: t('arena.hudColHands'), val: String(seat.stats.handsDealt) },
            { label: t('arena.hudColVpip'), val: `${hud.vpipPct}%` },
            { label: t('arena.hudColPfr'), val: `${hud.pfrPct}%` },
            { label: t('arena.hudCol3b'), val: `${hud.threeBetPct}%` },
            { label: t('arena.cbetCol'), val: `${hud.cbetPct ?? 0}%` },
            { label: t('arena.foldToCbetCol'), val: `${hud.foldToCbetPct ?? 0}%` },
            { label: t('arena.wtsdCol'), val: `${hud.wtsdPct ?? 0}%` },
            { label: t('arena.hudColAf'), val: hud.af },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-[#0A100E] border border-[#1B2823] rounded-lg px-2 py-1.5 text-center"
            >
              <p className="text-[11px] text-slate-400 truncate">{item.label}</p>
              <p className="text-xs font-mono font-semibold text-slate-100 tabular-nums mt-0.5">
                {item.val}
              </p>
            </div>
          ))}
        </div>

        {/* 6-Axis Bot Tendency Profile (revealed when Blind Read is off or after guessing) */}
        {!seat.isHero && revealArchetype && seat.archetype !== 'Hero' && (
          <div
            data-testid="bot-6axis-profile"
            className="bg-[#0A100E] border border-[#1B2823] rounded-lg p-3 space-y-2"
          >
            <p className="text-[11px] font-semibold text-emerald-300">
              {t('arena.scoutingProfileTitle')}
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              {(
                [
                  { label: t('arena.axisOpen'), val: BOT_TENDENCY_PROFILE[seat.archetype].open },
                  { label: t('arena.axis3Bet'), val: BOT_TENDENCY_PROFILE[seat.archetype].threeBet },
                  { label: t('arena.axisCbet'), val: BOT_TENDENCY_PROFILE[seat.archetype].cbet },
                  { label: t('arena.axisBluff'), val: BOT_TENDENCY_PROFILE[seat.archetype].bluff },
                  { label: t('arena.axisCallDown'), val: BOT_TENDENCY_PROFILE[seat.archetype].callDown },
                  { label: t('arena.axisTrap'), val: BOT_TENDENCY_PROFILE[seat.archetype].trap },
                ]
              ).map((axis) => (
                <div key={axis.label} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">{axis.label}</span>
                    <span className="font-mono text-slate-300 tabular-nums">{axis.val}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#15221E] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-400/80"
                      style={{ width: `${axis.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Color Tag Picker (>=44px touch targets + generous bottom clearance so focus ring never touches Scouting Note) */}
        <fieldset className="border-0 p-0 m-0 pb-2">
          <legend className="text-xs font-semibold text-slate-200 mb-2">
            {t('arena.colorTag')}
          </legend>
          <div className="flex flex-wrap items-center gap-1.5">
            {COLOR_TAGS.map((tag) => {
              const active = note.colorTag === tag.id;
              const ariaLabel = locale === 'zh-CN' ? tag.labelZh : tag.labelEn;
              return (
                <button
                  key={tag.id}
                  type="button"
                  data-testid={`color-tag-${tag.id}`}
                  aria-label={ariaLabel}
                  aria-pressed={active}
                  onClick={() => onSaveNote({ colorTag: tag.id })}
                  className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center cursor-pointer transition-transform hover:scale-105"
                >
                  <span
                    className={`w-7 h-7 rounded-full border-2 flex items-center justify-center ${
                      tag.swatchClass
                    } ${active ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0E1513] scale-105' : 'opacity-80'}`}
                  >
                    {tag.id === 'none' && (
                      <X className="w-3 h-3 text-slate-300" aria-hidden="true" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Custom Note Textarea */}
        <div className="space-y-1.5 pt-1">
          <label
            htmlFor="opponent-scouting-note"
            className="block text-xs font-semibold text-slate-200"
          >
            {t('arena.playerNote')}
          </label>
          <textarea
            id="opponent-scouting-note"
            data-testid="opponent-note-textarea"
            rows={3}
            value={note.note}
            onChange={(e) => onSaveNote({ note: e.target.value })}
            placeholder={t('arena.notePlaceholder')}
            className="w-full rounded-lg bg-[#0A100E] border border-[#22332D] focus:border-emerald-400 focus:outline-none px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 resize-none leading-relaxed"
          />
        </div>

        {/* Blind-Read Archetype Guess Quiz */}
        {blindReadMode && !seat.isHero && (
          <div
            data-testid="blind-read-quiz"
            className="bg-[#0A100E] border border-amber-400/30 rounded-lg p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-amber-200">
                {t('arena.blindReadGuess')}
              </span>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {seat.stats.handsDealt}H
              </span>
            </div>

            {!canGuessBlindRead ? (
              <div className="flex items-center gap-2 text-xs text-slate-400 py-1">
                <Lock className="w-3.5 h-3.5 text-amber-300/80 shrink-0" aria-hidden="true" />
                <span>
                  {t('arena.guessNeedMoreHands')} ({seat.stats.handsDealt}/{BLIND_READ_MIN_HANDS})
                </span>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  {ALL_BOT_ARCHETYPES.map((arch) => {
                    const selected = note.blindReadGuess === arch;
                    const isActual = arch === seat.archetype;
                    const showMatch = hasGuessed && selected;
                    return (
                      <button
                        key={arch}
                        type="button"
                        data-testid={`blind-guess-${arch.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                        aria-pressed={selected}
                        onClick={() => handleSelectGuess(arch)}
                        className={`min-h-[44px] sm:min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer truncate ${
                          showMatch && isActual
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                            : showMatch && !isActual
                              ? 'bg-rose-500/20 border-rose-400 text-rose-200 font-semibold'
                              : 'bg-[#111917] border-[#22332D] text-slate-300 hover:border-amber-400/50 hover:text-white'
                        }`}
                      >
                        {translateArchetype(locale, arch)}
                      </button>
                    );
                  })}
                </div>

                {hasGuessed && (
                  <div
                    data-testid="blind-read-feedback"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium ${
                      note.blindReadCorrect
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                        : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                    }`}
                  >
                    {note.blindReadCorrect ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {note.blindReadCorrect
                        ? t('arena.guessCorrect')
                        : `${t('arena.guessWrong')} (${translateArchetype(locale, seat.archetype)})`}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
