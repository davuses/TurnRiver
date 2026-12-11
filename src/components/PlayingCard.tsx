import { useEffect, useRef, useState } from 'react';
import type { Card } from '../poker/types';
import { useLocale } from '../i18n/LocaleContext';
import {
  getCachedCardSrc,
  getCardAssetUrl,
  getResolvedCardSrc,
} from '../utils/cardImageCache';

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
  { box: string; pad: string; fallbackRank: string; fallbackSuit: string }
> = {
  xs: {
    box: 'w-10 h-14 sm:w-12 sm:h-[68px] rounded-[5px]',
    pad: 'p-[2px]',
    fallbackRank: 'text-xs sm:text-sm',
    fallbackSuit: 'text-sm sm:text-base',
  },
  sm: {
    box: 'w-12 h-[68px] sm:w-[60px] sm:h-[84px] rounded-[6px]',
    pad: 'p-[2px]',
    fallbackRank: 'text-sm sm:text-base',
    fallbackSuit: 'text-base sm:text-lg',
  },
  md: {
    box: 'w-14 h-20 sm:w-[72px] sm:h-[100px] rounded-[7px]',
    pad: 'p-[2.5px]',
    fallbackRank: 'text-base sm:text-lg',
    fallbackSuit: 'text-lg sm:text-xl',
  },
  lg: {
    box: 'w-[64px] h-[90px] sm:w-[84px] sm:h-[118px] rounded-[8px]',
    pad: 'p-[3px]',
    fallbackRank: 'text-lg sm:text-xl',
    fallbackSuit: 'text-xl sm:text-2xl',
  },
};

const SUIT_SYMBOL: Record<Card['suit'], string> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
};

function getFallbackSuitColor(suit: Card['suit'], fourColor: boolean): string {
  if (suit === 'h') return 'text-red-600';
  if (suit === 'd') return fourColor ? 'text-blue-600' : 'text-red-600';
  if (suit === 'c') return fourColor ? 'text-emerald-700' : 'text-slate-900';
  return 'text-slate-900';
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
  const needsRecolor = Boolean(
    card && !faceDown && fourColor && (card.suit === 'd' || card.suit === 'c')
  );
  const rawUrl = card ? getCardAssetUrl(card) : '';
  const syncCachedSrc = card && !faceDown ? getCachedCardSrc(card, fourColor) : null;

  const [resolvedSrc, setResolvedSrc] = useState<string>(
    () => syncCachedSrc ?? (needsRecolor ? '' : rawUrl)
  );
  const [imgLoaded, setImgLoaded] = useState<boolean>(() => Boolean(syncCachedSrc));
  const [imgFailed, setImgFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!card || faceDown) return;
    const hit = getCachedCardSrc(card, fourColor);
    if (hit) {
      setResolvedSrc(hit);
      setImgFailed(false);
      setImgLoaded(true);
      return;
    }
    if (!needsRecolor) {
      setResolvedSrc(rawUrl);
      return;
    }
    // Wait for the 4-color recolored PNG instead of flashing the raw 2-color PNG first
    let cancelled = false;
    setResolvedSrc('');
    setImgLoaded(false);
    getResolvedCardSrc(card, true)
      .then((dataUrl) => {
        if (!cancelled) {
          setResolvedSrc(dataUrl);
          setImgFailed(false);
          setImgLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setResolvedSrc(rawUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [card, faceDown, fourColor, needsRecolor, rawUrl]);

  const activeSrc = syncCachedSrc ?? resolvedSrc;
  const isReady = Boolean(syncCachedSrc) || (imgLoaded && !imgFailed);

  useEffect(() => {
    if (!activeSrc) return;
    setImgFailed(false);
    if (syncCachedSrc) {
      setImgLoaded(true);
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [activeSrc, syncCachedSrc]);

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
  const suitColorClass = getFallbackSuitColor(card.suit, fourColor);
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

  const fallbackFace = !isReady ? (
    <span
      aria-hidden="true"
      data-testid="card-typographic-fallback"
      className={`absolute inset-0 flex flex-col items-center justify-center leading-none font-bold font-mono pointer-events-none select-none ${suitColorClass}`}
    >
      <span className={s.fallbackRank}>{rankDisplay}</span>
      <span className={s.fallbackSuit}>{suitSymbol}</span>
    </span>
  ) : null;

  if (onClick) {
    return (
      <button type="button" aria-label={cardAriaLabel} onClick={onClick} className={baseClass}>
        {fallbackFace}
        {activeSrc && !imgFailed && (
          <img
            ref={imgRef}
            src={activeSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
            onLoad={() => setImgLoaded(true)}
            onError={() => {
              setImgFailed(true);
              setImgLoaded(false);
            }}
            className={`relative z-10 w-full h-full object-contain block pointer-events-none select-none ${
              isReady ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}
      </button>
    );
  }

  return (
    <div
      className={baseClass}
      role={imgFailed || !activeSrc ? 'img' : undefined}
      aria-label={imgFailed || !activeSrc ? cardAriaLabel : undefined}
    >
      {fallbackFace}
      {activeSrc && !imgFailed && (
        <img
          ref={imgRef}
          src={activeSrc}
          alt={cardAriaLabel}
          draggable={false}
          onLoad={() => setImgLoaded(true)}
          onError={() => {
            setImgFailed(true);
            setImgLoaded(false);
          }}
          className={`relative z-10 w-full h-full object-contain block pointer-events-none select-none ${
            isReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
