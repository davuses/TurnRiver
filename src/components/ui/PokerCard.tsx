import type { Card, Suit } from '../../poker/types';
import { useLocale } from '../../i18n/LocaleContext';

export type PokerCardSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface PokerCardProps {
  card?: Card;
  faceDown?: boolean;
  emptySlot?: boolean;
  fourColor?: boolean;
  size?: PokerCardSize;
  dimmed?: boolean;
  winner?: boolean;
  animateDeal?: boolean;
  animateFlip?: boolean;
  dealDelayMs?: number;
  className?: string;
}

const SIZE_CLASSES: Record<
  PokerCardSize,
  {
    box: string;
    rank: string;
    smallPip: string;
    bigPip: string;
    bigPipPos: string;
    pad: string;
    crest: string;
  }
> = {
  xs: {
    box: 'w-9 h-[52px] rounded-[6px]',
    rank: 'text-[12px] leading-none font-extrabold',
    smallPip: 'text-[10px] leading-none',
    bigPip: 'text-[17px] leading-none',
    bigPipPos: 'bottom-0.5 right-1',
    pad: 'px-1 py-0.5',
    crest: 'text-[10px]',
  },
  sm: {
    box: 'w-[46px] h-[66px] sm:w-[54px] sm:h-[76px] rounded-[7px]',
    rank: 'text-[15px] sm:text-[17px] leading-none font-extrabold',
    smallPip: 'text-[12px] sm:text-[13px] leading-none',
    bigPip: 'text-[22px] sm:text-[26px] leading-none',
    bigPipPos: 'bottom-1 right-1.5',
    pad: 'px-1.5 py-1',
    crest: 'text-xs',
  },
  md: {
    box: 'w-[54px] h-[78px] sm:w-[66px] sm:h-[94px] rounded-[9px]',
    rank: 'text-[18px] sm:text-[21px] leading-none font-extrabold',
    smallPip: 'text-[13px] sm:text-[15px] leading-none',
    bigPip: 'text-[28px] sm:text-[34px] leading-none',
    bigPipPos: 'bottom-1 right-1.5',
    pad: 'px-1.5 py-1',
    crest: 'text-sm',
  },
  lg: {
    box: 'w-[64px] h-[92px] sm:w-[78px] sm:h-[112px] rounded-[10px]',
    rank: 'text-[21px] sm:text-[25px] leading-none font-extrabold',
    smallPip: 'text-[15px] sm:text-[17px] leading-none',
    bigPip: 'text-[34px] sm:text-[42px] leading-none',
    bigPipPos: 'bottom-1.5 right-2',
    pad: 'px-2 py-1.5',
    crest: 'text-base',
  },
  xl: {
    box: 'w-[74px] h-[106px] sm:w-[88px] sm:h-[126px] rounded-[12px]',
    rank: 'text-[24px] sm:text-[28px] leading-none font-extrabold',
    smallPip: 'text-[17px] sm:text-[19px] leading-none',
    bigPip: 'text-[40px] sm:text-[48px] leading-none',
    bigPipPos: 'bottom-1.5 right-2',
    pad: 'px-2 py-1.5',
    crest: 'text-lg',
  },
};

const SUIT_GLYPH: Record<Suit, string> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
};

const SUIT_NAME_EN: Record<Suit, string> = {
  s: 'Spades',
  h: 'Hearts',
  d: 'Diamonds',
  c: 'Clubs',
};

const SUIT_NAME_ZH: Record<Suit, string> = {
  s: '黑桃',
  h: '红桃',
  d: '方块',
  c: '梅花',
};

function getSuitColor(suit: Suit, fourColor: boolean): string {
  if (suit === 'h') return '#C82337';
  if (suit === 'd') return fourColor ? '#1D5AC8' : '#C82337';
  if (suit === 'c') return fourColor ? '#0F7648' : '#181514';
  return '#181514';
}

function displayRank(rank: Card['rank']): string {
  return rank === 'T' ? '10' : rank;
}

export function PokerCard({
  card,
  faceDown = false,
  emptySlot = false,
  fourColor = true,
  size = 'md',
  dimmed = false,
  winner = false,
  animateDeal = false,
  animateFlip = false,
  dealDelayMs = 0,
  className = '',
}: PokerCardProps) {
  const { locale } = useLocale();
  const s = SIZE_CLASSES[size];

  if (emptySlot) {
    return (
      <div
        aria-hidden="true"
        className={`${s.box} border border-dashed border-[#D9B36C]/25 bg-[#0D0B0A]/25 shrink-0 ${className}`}
      />
    );
  }

  const animClass = animateFlip ? 'animate-card-flip' : animateDeal ? 'animate-card-deal' : '';
  const animStyle =
    (animateDeal || animateFlip) && dealDelayMs > 0
      ? { animationDelay: `${dealDelayMs}ms` }
      : undefined;

  if (faceDown || !card) {
    return (
      <div
        role="img"
        aria-label={locale === 'zh-CN' ? '背面扑克牌' : 'Face-down card'}
        style={animStyle}
        className={`${s.box} ${animClass} shrink-0 relative overflow-hidden select-none poker-card-shadow border border-[#D9B36C]/65 bg-[#2A0E14] p-[3px] transition-opacity duration-200 ${
          dimmed ? 'opacity-40 grayscale-[35%]' : ''
        } ${className}`}
      >
        <div
          className="w-full h-full rounded-[4px] border border-[#D9B36C]/55 relative overflow-hidden"
          style={{
            background:
              'repeating-linear-gradient(45deg, rgba(217,179,108,0.2) 0 2px, transparent 2px 7px), repeating-linear-gradient(-45deg, rgba(217,179,108,0.16) 0 2px, transparent 2px 7px), radial-gradient(circle at 50% 42%, #4A1922 0%, #240B10 100%)',
          }}
        >
          <div className="absolute inset-0 flex items-center justify-center">
            <span
              className={`${s.crest} text-[#D9B36C] font-bold drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)] leading-none`}
              aria-hidden="true"
            >
              ♠
            </span>
          </div>
        </div>
      </div>
    );
  }

  const color = getSuitColor(card.suit, fourColor);
  const rankText = displayRank(card.rank);
  const pip = SUIT_GLYPH[card.suit];
  const ariaLabel =
    locale === 'zh-CN'
      ? `${SUIT_NAME_ZH[card.suit]}${rankText}`
      : `${rankText} of ${SUIT_NAME_EN[card.suit]}`;

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      style={animStyle}
      className={`${s.box} ${animClass} shrink-0 relative overflow-hidden select-none border transition-[transform,opacity,box-shadow] duration-200 ${
        winner
          ? 'poker-card-winner border-[#D9B36C] -translate-y-1.5 z-10'
          : 'poker-card-shadow border-[#DDD3C2]'
      } ${dimmed ? 'opacity-45 grayscale-[30%]' : ''} ${className}`}
    >
      {/* Savile Salon linen-ivory cardstock with gentle top specular sheen */}
      <div
        className="w-full h-full flex flex-col justify-between relative"
        style={{
          background: 'linear-gradient(165deg, #FCF9F2 0%, #F9F5EC 62%, #EFE8D9 100%)',
        }}
      >
        <div className={`${s.pad} flex flex-col items-start`} style={{ color }}>
          <span className={`${s.rank} tracking-[-0.06em] tabular-nums`}>{rankText}</span>
          <span className={`${s.smallPip} mt-[1px]`}>{pip}</span>
        </div>

        <div
          className={`absolute ${s.bigPipPos} flex items-end justify-end pointer-events-none`}
          style={{ color }}
          aria-hidden="true"
        >
          <span className={s.bigPip}>{pip}</span>
        </div>
      </div>
    </div>
  );
}
