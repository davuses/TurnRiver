import { useEffect, useState } from 'react';
import type { Card, Position } from '../poker/types';
import type { TableActionSpec } from '../poker/tableEngine';
import { formatChips, formatSignedChips, type ChipDisplayConfig } from '../poker/currency';
import { PlayingCard } from './PlayingCard';
import { useLocale } from '../i18n/LocaleContext';
import { formatArenaAction } from '../i18n/drillContentZh';

export interface TableSeatDisplay {
  seatIndex: number;
  position: Position;
  label: string;
  sublabel?: string;
  stackBb: number;
  isHero?: boolean;
  isVillain?: boolean;
  isDealer?: boolean;
  isActiveTurn?: boolean;
  isWinner?: boolean;
  folded?: boolean;
  streetBetBb?: number;
  actionText?: string;
  actionSpec?: TableActionSpec;
  cards?: [Card, Card] | null;
  revealCards?: boolean;
}

interface PokerTableOvalProps {
  seats: TableSeatDisplay[];
  board: Card[];
  potBb: number;
  streetLabel?: string;
  sprLabel?: string;
  fourColor: boolean;
  compact?: boolean;
  mobileTight?: boolean;
  chipDisplay?: ChipDisplayConfig;
  sessionNetBb?: number;
  onInspectSeat?: (seatIndex: number) => void;
}

// 6-max clockwise positions anchored around oval:
// 0 = Hero (bottom center), 1 = bottom-left, 2 = top-left, 3 = top-center, 4 = top-right, 5 = bottom-right
const SEAT_COORDS: string[] = [
  'bottom-2 left-1/2 -translate-x-1/2',
  'bottom-[8%] left-2 sm:left-4',
  'top-[6%] left-2 sm:left-4',
  '-top-5 left-1/2 -translate-x-1/2',
  'top-[6%] right-2 sm:right-4',
  'bottom-[8%] right-2 sm:right-4',
];

export function PokerTableOval({
  seats,
  board,
  potBb,
  streetLabel,
  sprLabel,
  fourColor,
  compact = false,
  mobileTight = false,
  chipDisplay,
  sessionNetBb,
  onInspectSeat,
}: PokerTableOvalProps) {
  const { locale, t } = useLocale();
  const [viewportTier, setViewportTier] = useState<'narrow' | 'mobile' | 'desktop'>(() => {
    if (typeof window === 'undefined') return 'desktop';
    if (window.innerWidth < 380) return 'narrow';
    if (window.innerWidth < 640) return 'mobile';
    return 'desktop';
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mqNarrow = window.matchMedia('(max-width: 379px)');
    const mqMobile = window.matchMedia('(max-width: 639px)');
    const sync = () => {
      if (mqNarrow.matches) setViewportTier('narrow');
      else if (mqMobile.matches) setViewportTier('mobile');
      else setViewportTier('desktop');
    };
    sync();
    mqNarrow.addEventListener('change', sync);
    mqMobile.addEventListener('change', sync);
    return () => {
      mqNarrow.removeEventListener('change', sync);
      mqMobile.removeEventListener('change', sync);
    };
  }, []);

  const boardCardSize: 'xs' | 'sm' | 'md' =
    viewportTier === 'narrow' ? 'xs' : viewportTier === 'mobile' ? 'sm' : 'md';
  const heroCardSize: 'sm' | 'md' | 'lg' =
    viewportTier === 'desktop'
      ? 'lg'
      : viewportTier === 'narrow' && compact
        ? 'sm'
        : 'md';

  const heroSeat = seats.find((s) => s.isHero) ?? seats[0];
  const otherSeats = seats.filter((s) => s.seatIndex !== heroSeat?.seatIndex);
  const winBadgeLabel = locale === 'zh-CN' ? '赢' : 'WIN';
  const winnerPlateCls =
    'bg-[#241E0B] border-yellow-300 ring-2 ring-yellow-400/80 shadow-[0_0_20px_rgba(250,204,21,0.45)]';
  const fmtStack = (bb: number, compactUnit = false) =>
    chipDisplay
      ? formatChips(bb, chipDisplay, { compact: compactUnit })
      : compactUnit
        ? `${bb.toFixed(1)}bb`
        : `${bb.toFixed(1)} bb`;

  return (
    <div className={`w-full select-none ${mobileTight || compact ? 'space-y-1.5 sm:space-y-3' : 'space-y-2 sm:space-y-3'}`}>
      {/* Compact Mobile Opponent Bar (prevents seat/pot overlap on <640px screens) */}
      {mobileTight ? (
        <div className="flex flex-wrap items-center gap-1.5 sm:hidden">
          {otherSeats
            .filter((s) => !s.folded || s.isVillain || s.actionText || s.isDealer)
            .slice(0, 4)
            .map((seat) => {
              const cardCls = `flex-1 min-w-[136px] min-h-[44px] px-2.5 py-1.5 rounded-lg border text-xs flex items-center justify-between gap-2 text-left transition-all ${
                seat.folded
                  ? 'bg-[#070A09] border-[#1A2220]'
                  : seat.isWinner
                    ? winnerPlateCls
                    : seat.isVillain
                      ? 'bg-[#121B18] border-sky-400/60'
                      : 'bg-[#0E1513] border-[#23342E]'
              }`;
              const inner = (
                <>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`font-semibold truncate ${seat.folded ? 'text-slate-400' : 'text-slate-200'}`}>{seat.label}</span>
                    <span className={`font-mono font-bold ${seat.folded ? 'text-slate-400' : 'text-emerald-400'}`}>{seat.position}</span>
                    {seat.isDealer && (
                      <span
                        data-testid={`mobile-dealer-btn-${seat.seatIndex}`}
                        aria-label={t('common.dealerButton')}
                        className="w-[18px] h-[18px] rounded-full bg-amber-300 text-slate-950 font-bold text-[11px] inline-flex items-center justify-center shrink-0"
                      >
                        D
                      </span>
                    )}
                    <span className={`font-mono tabular-nums text-[11px] ${seat.folded ? 'text-slate-400' : 'text-slate-300'}`}>
                      {fmtStack(seat.stackBb, true)}
                    </span>
                  </div>
                  {(seat.actionSpec || seat.actionText) && (
                    <span className={`font-mono tabular-nums text-[11px] shrink-0 ${seat.folded ? 'text-slate-400' : 'text-amber-300'}`}>
                      {formatArenaAction(locale, seat.actionSpec, seat.actionText, chipDisplay)}
                    </span>
                  )}
                </>
              );
              return onInspectSeat ? (
                <button
                  key={`mob-${seat.seatIndex}`}
                  type="button"
                  onClick={() => onInspectSeat(seat.seatIndex)}
                  className={`${cardCls} cursor-pointer hover:border-emerald-400/50 transition-colors`}
                >
                  {inner}
                </button>
              ) : (
                <div key={`mob-${seat.seatIndex}`} className={cardCls}>
                  {inner}
                </div>
              );
            })}
        </div>
      ) : (
        <div className={`grid grid-cols-2 min-[380px]:grid-cols-3 ${compact ? 'gap-1' : 'gap-1.5'} sm:hidden`}>
          {otherSeats
            .filter((s) => !s.folded || s.isVillain || s.actionText || s.isDealer)
            .slice(0, 6)
            .map((seat) => {
              const cardCls = `w-full min-h-[44px] ${compact ? 'px-1.5 py-1' : 'px-2 py-1.5'} rounded-lg border text-[11px] text-left leading-tight transition-all ${
                seat.folded
                  ? 'border-[#1A2220] bg-[#070A09]'
                  : seat.isWinner
                    ? winnerPlateCls
                    : seat.isActiveTurn
                      ? 'bg-[#17231F] border-amber-400'
                      : seat.isVillain
                        ? 'bg-[#121B18] border-sky-400/60'
                        : 'bg-[#0E1513] border-[#23342E]'
              }`;
              const inner = (
                <>
                  <div className="flex items-center justify-between gap-1">
                    <span className={`font-semibold truncate ${seat.folded ? 'text-slate-400' : seat.isWinner ? 'text-yellow-100' : 'text-slate-200'}`}>{seat.label}</span>
                    {seat.isWinner ? (
                      <span className="px-1 py-0.5 rounded bg-yellow-300 text-slate-950 font-mono font-extrabold text-[10px] leading-none shrink-0">
                        {winBadgeLabel}
                      </span>
                    ) : (
                      <span className={`font-mono font-bold shrink-0 ${seat.folded ? 'text-slate-400' : 'text-emerald-400'}`}>{seat.position}</span>
                    )}
                  </div>
                  <div className={`flex items-center justify-between gap-1 font-mono tabular-nums text-[11px] mt-0.5 min-h-[18px] ${seat.folded ? 'text-slate-400' : 'text-slate-300'}`}>
                    <span>{fmtStack(seat.stackBb, true)}</span>
                    {seat.isDealer && (
                      <span
                        data-testid={`mobile-dealer-btn-${seat.seatIndex}`}
                        aria-label={t('common.dealerButton')}
                        className="w-[18px] h-[18px] rounded-full bg-amber-300 text-slate-950 font-bold text-[11px] inline-flex items-center justify-center shrink-0"
                      >
                        D
                      </span>
                    )}
                  </div>
                  <div
                    className={`font-mono tabular-nums text-[11px] h-[16px] leading-[16px] truncate mt-0.5 ${
                      seat.actionSpec || seat.actionText
                        ? seat.folded
                          ? 'text-slate-400'
                          : 'text-amber-300'
                        : 'text-transparent select-none'
                    }`}
                    aria-hidden={!(seat.actionSpec || seat.actionText)}
                  >
                    {seat.actionSpec || seat.actionText
                      ? formatArenaAction(locale, seat.actionSpec, seat.actionText, chipDisplay)
                      : '\u00A0'}
                  </div>
                  {seat.revealCards && seat.cards && (
                    <div
                      data-testid={`mobile-seat-cards-${seat.seatIndex}`}
                      className="flex items-center gap-1 mt-1"
                    >
                      <PlayingCard
                        card={seat.cards[0]}
                        fourColor={fourColor}
                        size="xs"
                        highlightState={seat.isWinner ? 'decider' : 'none'}
                      />
                      <PlayingCard
                        card={seat.cards[1]}
                        fourColor={fourColor}
                        size="xs"
                        highlightState={seat.isWinner ? 'decider' : 'none'}
                      />
                    </div>
                  )}
                </>
              );
              return onInspectSeat ? (
                <button
                  key={`mob-${seat.seatIndex}`}
                  type="button"
                  onClick={() => onInspectSeat(seat.seatIndex)}
                  className={`${cardCls} cursor-pointer hover:border-emerald-400/50 transition-colors`}
                >
                  {inner}
                </button>
              ) : (
                <div key={`mob-${seat.seatIndex}`} className={cardCls}>
                  {inner}
                </div>
              );
            })}
        </div>
      )}

      <div
        className={`relative w-full ${
          mobileTight
            ? 'sm:min-h-[420px] px-0 pt-0.5 pb-0 sm:px-5 sm:py-6'
            : compact
              ? 'sm:min-h-[480px] px-0 py-0 sm:px-6 sm:py-7'
              : 'px-0 py-0 sm:px-2 sm:py-6'
        } flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-0`}
      >
        {/* Outer matte graphite rail */}
        <div
          className={`felt-rail relative w-full max-w-[860px] sm:h-[clamp(326px,calc(100dvh-415px),520px)] ${
            mobileTight || compact
              ? 'min-h-[118px] sm:min-h-[340px] rounded-[30px]'
              : 'min-h-[154px] sm:min-h-[326px] rounded-[42px]'
          } sm:rounded-[170px] p-1.5 sm:p-4 flex items-center justify-center border border-[#273932]`}
        >
          {/* Inner high-stakes dark emerald felt */}
          <div
            className={`felt-surface relative w-full h-full ${
              mobileTight || compact
                ? 'min-h-[104px] sm:min-h-0 rounded-[24px] py-2 sm:py-0'
                : 'min-h-[140px] sm:min-h-0 rounded-[36px] py-3 sm:py-0'
            } sm:rounded-[145px] border border-emerald-400/15 flex flex-col items-center justify-center px-1.5 min-[380px]:px-2.5 sm:px-6`}
          >
            {/* Subtle inner betting ring line */}
            <div className="pointer-events-none absolute inset-2 sm:inset-9 rounded-[22px] sm:rounded-[115px] border border-white/[0.06]" />

            {/* Center Pot & Board Stage */}
            <div
              className={`relative z-10 flex flex-col items-center ${
                mobileTight ? 'gap-1.5 sm:gap-2.5 mt-0 sm:mt-2' : 'gap-2 sm:gap-3 mt-0 sm:mt-2'
              }`}
            >
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-3 text-xs font-mono tabular-nums text-emerald-200/85">
                {streetLabel && <span>{streetLabel}</span>}
                {streetLabel && <span aria-hidden="true" className="text-white/25">·</span>}
                <span className="text-amber-300 font-semibold text-sm">
                  {t('common.pot')} {fmtStack(potBb)}
                </span>
                {sprLabel && (
                  <>
                    <span aria-hidden="true" className="text-white/25">·</span>
                    <span className="text-slate-300">{sprLabel}</span>
                  </>
                )}
              </div>

              {/* Community Cards (responsive xs/sm/md so 5-card river never overflows 320px/390px felt) */}
              <div className="flex items-center justify-center gap-1 min-[380px]:gap-1.5 sm:gap-2 min-h-[58px] min-[380px]:min-h-[70px] sm:min-h-[104px]">
                {board.length > 0 ? (
                  board.map((c, idx) => (
                    <PlayingCard
                      key={`${c.rank}${c.suit}-${idx}`}
                      card={c}
                      fourColor={fourColor}
                      size={boardCardSize}
                    />
                  ))
                ) : (
                  <div className="flex items-center gap-1.5 sm:gap-2 opacity-30">
                    {[0, 1, 2].map((slot) => (
                      <div
                        key={slot}
                        className="w-10 h-14 min-[380px]:w-12 min-[380px]:h-[68px] sm:w-[70px] sm:h-[98px] rounded-md border border-dashed border-emerald-200/40"
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Desktop/Tablet Opponent Seats (symmetric for 2, 3, 4, or 6-max) */}
          {otherSeats.map((seat, idx) => {
            const slotMap: Record<number, number[]> = {
              1: [3],
              2: [2, 4],
              3: [1, 3, 5],
              4: [1, 2, 4, 5],
            };
            const slotIdx = slotMap[otherSeats.length]?.[idx] ?? ((idx + 1) % 6);
            const coord = SEAT_COORDS[slotIdx];
            const isTurn = seat.isActiveTurn;
            const isWin = seat.isWinner;

            const plateCls = `min-w-[138px] sm:min-w-[156px] px-3 py-2 rounded-xl border shadow-md transition-all text-left ${
              seat.folded
                ? 'border-[#1A2220] bg-[#070A09]/95'
                : isWin
                  ? winnerPlateCls
                  : isTurn
                    ? 'bg-[#17231F] border-amber-400'
                    : seat.isVillain
                      ? 'bg-[#121B18] border-sky-400/60'
                      : 'bg-[#0E1513]/95 border-[#23342E]'
            }`;

            const plateInner = (
              <>
                <div className="flex items-center justify-between gap-2 text-xs sm:text-[13px]">
                  <span className={`font-semibold truncate max-w-[92px] ${seat.folded ? 'text-slate-400' : isWin ? 'text-yellow-100' : 'text-slate-100'}`}>
                    {seat.label}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {isWin && (
                      <span className="px-1.5 py-0.5 rounded bg-yellow-300 text-slate-950 font-mono font-extrabold text-[10px] leading-none">
                        {winBadgeLabel}
                      </span>
                    )}
                    <span className={`font-mono font-bold px-1.5 py-0.5 rounded text-xs shrink-0 ${seat.folded ? 'text-slate-400 bg-slate-800/60' : isWin ? 'text-yellow-200 bg-yellow-400/15' : 'text-emerald-300 bg-emerald-500/15'}`}>
                      {seat.position}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs sm:text-[13px] font-mono tabular-nums mt-1">
                  <span className={seat.folded ? 'text-slate-400 font-semibold' : 'text-white font-bold'}>{fmtStack(seat.stackBb)}</span>
                  {seat.isDealer && (
                    <span
                      aria-label={t('common.dealerButton')}
                      className="w-5 h-5 rounded-full bg-amber-300 text-slate-950 font-bold text-[11px] inline-flex items-center justify-center"
                    >
                      D
                    </span>
                  )}
                </div>
                {seat.sublabel && (
                  <div className={`text-[11px] truncate mt-0.5 ${seat.folded ? 'text-slate-400' : 'text-slate-300/80'}`}>
                    {seat.sublabel}
                  </div>
                )}
              </>
            );

            return (
              <div
                key={seat.seatIndex}
                className={`hidden sm:flex absolute ${coord} z-20 flex-col items-center gap-1`}
              >
                {/* Opponent Cards */}
                {seat.cards && !seat.folded && (
                  <div className="flex items-center -space-x-2 mb-0.5">
                    <PlayingCard
                      card={seat.cards[0]}
                      faceDown={!seat.revealCards}
                      fourColor={fourColor}
                      size="sm"
                      highlightState={isWin ? 'decider' : 'none'}
                    />
                    <PlayingCard
                      card={seat.cards[1]}
                      faceDown={!seat.revealCards}
                      fourColor={fourColor}
                      size="sm"
                      highlightState={isWin ? 'decider' : 'none'}
                    />
                  </div>
                )}

                {/* Seat Plate */}
                {onInspectSeat ? (
                  <button
                    type="button"
                    onClick={() => onInspectSeat(seat.seatIndex)}
                    className={`${plateCls} cursor-pointer hover:border-emerald-400/60`}
                  >
                    {plateInner}
                  </button>
                ) : (
                  <div className={plateCls}>{plateInner}</div>
                )}

                {(seat.actionSpec || seat.actionText) && (
                  <div className={`text-xs font-mono font-semibold tabular-nums px-2.5 py-0.5 rounded-md shadow whitespace-nowrap border ${
                    seat.folded
                      ? 'text-slate-400 bg-[#070A09]/95 border-[#1E2725]'
                      : 'text-amber-200 bg-[#0A100E]/95 border-[#2D3B52]'
                  }`}>
                    {formatArenaAction(locale, seat.actionSpec, seat.actionText, chipDisplay)}
                  </div>
                )}
              </div>
            );
          })}

          {/* Hero Seat (Desktop/Tablet Bottom Center anchored on oval rail) */}
          {heroSeat && (
            <div className="hidden sm:flex absolute -bottom-5 left-1/2 -translate-x-1/2 z-30 items-end gap-3">
              {heroSeat.cards && (
                <div className={`flex items-center gap-1.5 transition-all ${heroSeat.folded ? 'opacity-45 grayscale-[75%]' : ''}`}>
                  <PlayingCard
                    card={heroSeat.cards[0]}
                    fourColor={fourColor}
                    size={heroCardSize}
                    highlighted={!heroSeat.isWinner && heroSeat.isActiveTurn}
                    highlightState={heroSeat.isWinner ? 'decider' : 'none'}
                  />
                  <PlayingCard
                    card={heroSeat.cards[1]}
                    fourColor={fourColor}
                    size={heroCardSize}
                    highlighted={!heroSeat.isWinner && heroSeat.isActiveTurn}
                    highlightState={heroSeat.isWinner ? 'decider' : 'none'}
                  />
                </div>
              )}
              <div
                className={`min-w-[136px] px-3 py-2 rounded-lg border transition-all ${
                  heroSeat.folded
                    ? 'bg-[#070A09] border-[#1A2220]'
                    : heroSeat.isWinner
                      ? winnerPlateCls
                      : heroSeat.isActiveTurn
                        ? 'bg-[#182436] border-emerald-400'
                        : 'bg-[#0E1513] border-[#2C3B50]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={`font-semibold ${heroSeat.folded ? 'text-slate-400' : heroSeat.isWinner ? 'text-yellow-100' : 'text-white'}`}>{t('common.hero')}</span>
                  <div className="flex items-center gap-1.5">
                    {heroSeat.isWinner && (
                      <span className="px-1.5 py-0.5 rounded bg-yellow-300 text-slate-950 font-mono font-extrabold text-[10px] leading-none">
                        {winBadgeLabel}
                      </span>
                    )}
                    <span className={`font-mono font-bold ${heroSeat.folded ? 'text-slate-400' : heroSeat.isWinner ? 'text-yellow-200' : 'text-emerald-400'}`}>
                      {heroSeat.position}
                    </span>
                    {heroSeat.isDealer && (
                      <span
                        aria-label={t('common.dealerButton')}
                        className="w-[18px] h-[18px] rounded-full bg-amber-300 text-slate-950 font-bold text-[11px] inline-flex items-center justify-center"
                      >
                        D
                      </span>
                    )}
                  </div>
                </div>
                <div className={`font-mono tabular-nums text-sm font-semibold mt-0.5 ${heroSeat.folded ? 'text-slate-400' : 'text-slate-200'}`}>
                  {fmtStack(heroSeat.stackBb)}
                </div>
                {(heroSeat.actionSpec || heroSeat.actionText) && (
                  <div className={`text-[11px] font-mono tabular-nums mt-0.5 whitespace-nowrap ${heroSeat.folded ? 'text-slate-400' : 'text-amber-300'}`}>
                    {formatArenaAction(locale, heroSeat.actionSpec, heroSeat.actionText, chipDisplay)}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Mobile Hero Dock (normal flex flow below the felt — zero board/console overlap) */}
        {heroSeat && (
          <div
            data-testid="mobile-hero-dock"
            className="sm:hidden w-full flex items-center justify-center gap-2.5 pt-0.5"
          >
            {heroSeat.cards && (
              <div className={`flex items-center gap-1.5 shrink-0 transition-all ${heroSeat.folded ? 'opacity-45 grayscale-[75%]' : ''}`}>
                <PlayingCard
                  card={heroSeat.cards[0]}
                  fourColor={fourColor}
                  size={heroCardSize}
                  highlighted={!heroSeat.isWinner && heroSeat.isActiveTurn}
                  highlightState={heroSeat.isWinner ? 'decider' : 'none'}
                />
                <PlayingCard
                  card={heroSeat.cards[1]}
                  fourColor={fourColor}
                  size={heroCardSize}
                  highlighted={!heroSeat.isWinner && heroSeat.isActiveTurn}
                  highlightState={heroSeat.isWinner ? 'decider' : 'none'}
                />
              </div>
            )}
            <div
              className={`min-w-[118px] flex-1 max-w-[180px] px-2.5 py-2 rounded-lg border transition-all ${
                heroSeat.folded
                  ? 'bg-[#070A09] border-[#1A2220]'
                  : heroSeat.isWinner
                    ? winnerPlateCls
                    : heroSeat.isActiveTurn
                      ? 'bg-[#182436] border-emerald-400'
                      : 'bg-[#0E1513] border-[#2C3B50]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs min-h-[18px]">
                <span className={`font-semibold truncate ${heroSeat.folded ? 'text-slate-400' : heroSeat.isWinner ? 'text-yellow-100' : 'text-white'}`}>{t('common.hero')}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {heroSeat.isWinner && (
                    <span className="px-1 py-0.5 rounded bg-yellow-300 text-slate-950 font-mono font-extrabold text-[10px] leading-none">
                      {winBadgeLabel}
                    </span>
                  )}
                  <span className={`font-mono font-bold ${heroSeat.folded ? 'text-slate-400' : heroSeat.isWinner ? 'text-yellow-200' : 'text-emerald-400'}`}>
                    {heroSeat.position}
                  </span>
                  {heroSeat.isDealer && (
                    <span
                      aria-label={t('common.dealerButton')}
                      className="w-[18px] h-[18px] rounded-full bg-amber-300 text-slate-950 font-bold text-[11px] inline-flex items-center justify-center"
                    >
                      D
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-2 mt-0.5">
                <span className={`font-mono tabular-nums text-sm font-semibold ${heroSeat.folded ? 'text-slate-400' : 'text-slate-100'}`}>
                  {fmtStack(heroSeat.stackBb)}
                </span>
                {typeof sessionNetBb === 'number' && (
                  <span
                    data-testid="hero-session-pnl"
                    title={t('arena.sessionPnl')}
                    aria-label={`${t('arena.sessionPnl')} ${formatSignedChips(sessionNetBb, chipDisplay, { compact: true })}`}
                    className={`px-1.5 py-0.5 rounded border font-mono tabular-nums text-[11px] leading-none whitespace-nowrap shrink-0 ${
                      sessionNetBb > 0
                        ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-300'
                        : sessionNetBb < 0
                          ? 'bg-rose-500/12 border-rose-500/35 text-rose-300'
                          : 'bg-[#121D19] border-[#253832] text-slate-400'
                    }`}
                  >
                    {formatSignedChips(sessionNetBb, chipDisplay, { compact: true })}
                  </span>
                )}
              </div>
              <div
                className={`text-[11px] font-mono tabular-nums h-[16px] leading-[16px] mt-0.5 truncate ${
                  heroSeat.actionSpec || heroSeat.actionText
                    ? heroSeat.folded
                      ? 'text-slate-400'
                      : 'text-amber-300'
                    : 'text-transparent select-none'
                }`}
                aria-hidden={!(heroSeat.actionSpec || heroSeat.actionText)}
              >
                {heroSeat.actionSpec || heroSeat.actionText
                  ? formatArenaAction(locale, heroSeat.actionSpec, heroSeat.actionText, chipDisplay)
                  : '\u00A0'}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
