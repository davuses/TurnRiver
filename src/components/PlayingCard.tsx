import { useEffect, useState } from 'react';
import type { Card } from '../poker/types';
import { useLocale } from '../i18n/LocaleContext';
import { getCardAssetUrl, getResolvedCardSrc } from '../utils/cardImageCache';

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
  { box: string; pad: string }
> = {
  xs: {
    box: 'w-8 h-11 rounded-[4px]',
    pad: 'p-[1.5px]',
  },
  sm: {
    box: 'w-11 h-16 rounded-[5px]',
    pad: 'p-[2px]',
  },
  md: {
    box: 'w-14 h-20 rounded-[6px]',
    pad: 'p-[2.5px]',
  },
  lg: {
    box: 'w-[68px] h-[96px] rounded-[7px]',
    pad: 'p-[3px]',
  },
};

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
  const needsRecolor = Boolean(card && !faceDown && fourColor && (card.suit === 'd' || card.suit === 'c'));
  const rawUrl = card ? getCardAssetUrl(card) : '';
  const [resolvedSrc, setResolvedSrc] = useState<string>(rawUrl);

  useEffect(() => {
    if (!card || faceDown) return;
    if (!needsRecolor) {
      setResolvedSrc(rawUrl);
      return;
    }
    let cancelled = false;
    setResolvedSrc(rawUrl);
    getResolvedCardSrc(card, true)
      .then((dataUrl) => {
        if (!cancelled) setResolvedSrc(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setResolvedSrc(rawUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [card, faceDown, needsRecolor, rawUrl]);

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

  const baseClass = `${s.box} ${s.pad} playing-card-shadow relative bg-white border ${stateClass} select-none shrink-0 overflow-hidden flex items-center justify-center transition-all duration-150 ${
    onClick ? 'cursor-pointer hover:-translate-y-1 hover:ring-2 hover:ring-amber-300/80' : ''
  }`;

  if (onClick) {
    return (
      <button type="button" aria-label={cardAriaLabel} onClick={onClick} className={baseClass}>
        <img
          src={resolvedSrc || rawUrl}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="w-full h-full object-contain block pointer-events-none select-none"
        />
      </button>
    );
  }

  return (
    <div className={baseClass}>
      <img
        src={resolvedSrc || rawUrl}
        alt={cardAriaLabel}
        draggable={false}
        className="w-full h-full object-contain block pointer-events-none select-none"
      />
    </div>
  );
}
