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
  dealDelayMs?: number;
  className?: string;
}

const SIZE_CLASSES: Record<
  PokerCardSize,
  { box: string; rank: string; smallPip: string; bigPip: string; pad: string }
> = {
  xs: {
    box: 'w-9 h-[52px] rounded-[6px]',
    rank: 'text-[13px] leading-none font-extrabold',
    smallPip: 'text-[11px] leading-none',
    bigPip: 'text-[18px] leading-none',
    pad: 'px-1 py-0.5',
  },
  sm: {
    box: 'w-[46px] h-[66px] sm:w-[54px] sm:h-[76px] rounded-[7px]',
    rank: 'text-[15px] sm:text-[17px] leading-none font-extrabold',
    smallPip: 'text-[12px] sm:text-[13px] leading-none',
    bigPip: 'text-[22px] sm:text-[26px] leading-none',
    pad: 'px-1.5 py-1',
  },
  md: {
    box: 'w-[54px] h-[78px] sm:w-[66px] sm:h-[94px] rounded-[9px]',
    rank: 'text-[18px] sm:text-[21px] leading-none font-extrabold',
    smallPip: 'text-[13px] sm:text-[15px] leading-none',
    bigPip: 'text-[28px] sm:text-[34px] leading-none',
    pad: 'px-1.5 py-1',
  },
  lg: {
    box: 'w-[64px] h-[92px] sm:w-[78px] sm:h-[112px] rounded-[10px]',
    rank: 'text-[21px] sm:text-[25px] leading-none font-extrabold',
    smallPip: 'text-[15px] sm:text-[17px] leading-none',
    bigPip: 'text-[34px] sm:text-[42px] leading-none',
    pad: 'px-2 py-1.5',
  },
  xl: {
    box: 'w-[74px] h-[106px] sm:w-[88px] sm:h-[126px] rounded-[12px]',
    rank: 'text-[24px] sm:text-[28px] leading-none font-extrabold',
    smallPip: 'text-[17px] sm:text-[19px] leading-none',
    bigPip: 'text-[40px] sm:text-[48px] leading-none',
    pad: 'px-2 py-1.5',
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
  if (suit === 'h') return '#D92638';
  if (suit === 'd') return fourColor ? '#1D63DC' : '#D92638';
  if (suit === 'c') return fourColor ? '#118A53' : '#141C2B';
  return '#141C2B';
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
  dealDelayMs = 0,
  className = '',
}: PokerCardProps) {
  const { locale } = useLocale();
  const s = SIZE_CLASSES[size];

  if (emptySlot) {
    return (
      <div
        aria-hidden="true"
        className={`${s.box} border border-dashed border-white/18 bg-black/15 shrink-0 ${className}`}
      />
    );
  }

  const animClass = animateDeal ? 'animate-card-deal' : '';
  const animStyle = animateDeal && dealDelayMs > 0 ? { animationDelay: `${dealDelayMs}ms` } : undefined;

  if (faceDown || !card) {
    return (
      <div
        role="img"
        aria-label={locale === 'zh-CN' ? '背面扑克牌' : 'Face-down card'}
        style={animStyle}
        className={`${s.box} ${animClass} shrink-0 relative overflow-hidden select-none poker-card-shadow border border-white/25 bg-[#1B3358] p-[3px] transition-opacity duration-200 ${
          dimmed ? 'opacity-40 grayscale-[35%]' : ''
        } ${className}`}
      >
        <div
          className="w-full h-full rounded-[4px] border border-amber-300/35 relative overflow-hidden"
          style={{
            background:
              'repeating-linear-gradient(45deg, rgba(242,196,90,0.16) 0 3px, transparent 3px 7px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.08) 0 3px, transparent 3px 7px), radial-gradient(circle at 50% 40%, #264B80 0%, #132543 100%)',
          }}
        >
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-amber-300/75 text-xs font-bold drop-shadow">♠</span>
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
          ? 'poker-card-winner border-amber-300 -translate-y-1.5 z-10'
          : 'poker-card-shadow border-[#D5DCE6]'
      } ${dimmed ? 'opacity-45 grayscale-[30%]' : ''} ${className}`}
    >
      {/* Crisp ivory-white cardstock with gentle top specular sheen */}
      <div
        className="w-full h-full flex flex-col justify-between relative"
        style={{
          background: 'linear-gradient(165deg, #FFFFFF 0%, #F7F9FC 62%, #EBF0F7 100%)',
        }}
      >
        <div className={`${s.pad} flex flex-col items-start`} style={{ color }}>
          <span className={`${s.rank} tracking-[-0.06em] tabular-nums`}>{rankText}</span>
          <span className={`${s.smallPip} mt-[1px]`}>{pip}</span>
        </div>

        <div
          className="absolute bottom-1 right-1.5 flex items-end justify-end pointer-events-none"
          style={{ color }}
          aria-hidden="true"
        >
          <span className={s.bigPip}>{pip}</span>
        </div>
      </div>
    </div>
  );
}
