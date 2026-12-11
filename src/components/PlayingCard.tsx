import type { Card } from '../poker/types';
import { useLocale } from '../i18n/LocaleContext';

export type CardHighlightState = 'none' | 'used' | 'dimmed' | 'decider';

interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  fourColor: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  highlighted?: boolean;
  highlightState?: CardHighlightState;
  onClick?: () => void;
}

const SIZE_STYLES: Record<
  NonNullable<PlayingCardProps['size']>,
  {
    box: string;
    corner: string;
    cornerRank: string;
    cornerSuit: string;
    centerSuit: string;
  }
> = {
  xs: {
    box: 'w-10 h-14 sm:w-12 sm:h-[68px] rounded-[5px]',
    corner: 'top-[2px] left-[3px]',
    cornerRank: 'text-[13px] sm:text-[15px]',
    cornerSuit: 'text-[10px] sm:text-[11px]',
    centerSuit: 'text-[22px] sm:text-[26px] translate-y-[7px] sm:translate-y-[8px]',
  },
  sm: {
    box: 'w-12 h-[68px] sm:w-[60px] sm:h-[84px] rounded-[6px]',
    corner: 'top-[3px] left-[4px]',
    cornerRank: 'text-[15px] sm:text-[18px]',
    cornerSuit: 'text-[11px] sm:text-[13px]',
    centerSuit: 'text-[26px] sm:text-[32px] translate-y-[8px] sm:translate-y-[10px]',
  },
  md: {
    box: 'w-14 h-20 sm:w-[72px] sm:h-[100px] rounded-[7px]',
    corner: 'top-[3px] left-[5px] sm:top-[4px] sm:left-[6px]',
    cornerRank: 'text-[18px] sm:text-[22px]',
    cornerSuit: 'text-[13px] sm:text-[15px]',
    centerSuit: 'text-[30px] sm:text-[38px] translate-y-[9px] sm:translate-y-[12px]',
  },
  lg: {
    box: 'w-[64px] h-[90px] sm:w-[84px] sm:h-[118px] rounded-[8px]',
    corner: 'top-[4px] left-[5px] sm:top-[5px] sm:left-[7px]',
    cornerRank: 'text-[20px] sm:text-[26px]',
    cornerSuit: 'text-[14px] sm:text-[17px]',
    centerSuit: 'text-[34px] sm:text-[44px] translate-y-[11px] sm:translate-y-[14px]',
  },
};

const SUIT_SYMBOL: Record<Card['suit'], string> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
};

function getSuitColor(suit: Card['suit'], fourColor: boolean): string {
  if (suit === 'h') return 'text-[#C81E2B]';
  if (suit === 'd') return fourColor ? 'text-[#1557B0]' : 'text-[#C81E2B]';
  if (suit === 'c') return fourColor ? 'text-[#117A37]' : 'text-[#111827]';
  return 'text-[#111827]';
}

export function PlayingCard({
  card,
  faceDown = false,
  fourColor,
  size = 'md',
  highlighted = false,
  highlightState = 'none',
  onClick,
}: PlayingCardProps) {
  const { locale, t } = useLocale();
  const s = SIZE_STYLES[size];

  if (faceDown || !card) {
    return (
      <div
        role="img"
        aria-label={t('common.faceDownCard')}
        className={`${s.box} playing-card-shadow relative overflow-hidden border border-slate-400/40 bg-[#172434] flex items-center justify-center select-none shrink-0`}
      >
        <div
          className="inset-1 absolute rounded-[3px] border border-emerald-400/25"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(16,185,129,0.12) 0px, rgba(16,185,129,0.12) 2px, transparent 2px, transparent 6px)',
          }}
        />
      </div>
    );
  }

  const rankDisplay = card.rank === 'T' ? '10' : card.rank;
  const suitSymbol = SUIT_SYMBOL[card.suit];
  const suitColorClass = getSuitColor(card.suit, fourColor);
  const suitLabel =
    card.suit === 's'
      ? t('common.suit.s')
      : card.suit === 'h'
        ? t('common.suit.h')
        : card.suit === 'd'
          ? t('common.suit.d')
          : t('common.suit.c');
  const cardAriaLabel =
    locale === 'zh-CN' ? `${suitLabel} ${rankDisplay}` : `${rankDisplay} of ${suitLabel}`;

  const stateClass =
    highlightState === 'decider'
      ? 'border-amber-400 ring-2 ring-amber-400/85 shadow-[0_0_12px_rgba(251,191,36,0.45)] -translate-y-0.5'
      : highlightState === 'dimmed'
        ? 'border-stone-300/60 opacity-40 saturate-50'
        : highlightState === 'used' || highlighted
          ? 'border-emerald-400 ring-2 ring-emerald-400/50'
          : 'border-stone-300/95';

  const baseClass = `${s.box} playing-card-shadow relative bg-[#FCFBF8] border ${stateClass} select-none shrink-0 overflow-hidden flex items-center justify-center transition-all duration-150 ${
    onClick ? 'cursor-pointer hover:-translate-y-1 hover:ring-2 hover:ring-amber-300/80' : ''
  }`;

  const jumboFace = (
    <>
      <span
        aria-hidden="true"
        className={`absolute ${s.corner} flex flex-col items-center leading-none font-extrabold tracking-tighter pointer-events-none select-none ${suitColorClass}`}
      >
        <span className={s.cornerRank}>{rankDisplay}</span>
        <span className={`${s.cornerSuit} -mt-[1px]`}>{suitSymbol}</span>
      </span>
      <span
        aria-hidden="true"
        className={`leading-none pointer-events-none select-none ${s.centerSuit} ${suitColorClass}`}
      >
        {suitSymbol}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button type="button" aria-label={cardAriaLabel} onClick={onClick} className={baseClass}>
        {jumboFace}
      </button>
    );
  }

  return (
    <div role="img" aria-label={cardAriaLabel} className={baseClass}>
      {jumboFace}
    </div>
  );
}
