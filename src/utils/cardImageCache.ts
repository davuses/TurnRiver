import type { Card } from '../poker/types';

export function getCardAssetUrl(card: Card): string {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
      ? import.meta.env.BASE_URL
      : './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}cards/${card.rank}${card.suit}.png`;
}

const imagePromiseCache = new Map<string, Promise<HTMLImageElement>>();
const loadedImageMap = new Map<string, HTMLImageElement>();
const recoloredDataUrlCache = new Map<string, Promise<string>>();
const resolvedSrcMap = new Map<string, string>();

const ALL_RANKS: readonly Card['rank'][] = [
  'A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2',
];
const ALL_SUITS: readonly Card['suit'][] = ['s', 'h', 'd', 'c'];
let preloadedBase = false;
let preloadedFourColor = false;

/**
 * Synchronously returns the decoded HTMLImageElement if already preloaded, else null.
 */
export function getLoadedCardImage(card: Card): HTMLImageElement | null {
  return loadedImageMap.get(`${card.rank}${card.suit}`) ?? null;
}

/**
 * Synchronously returns a ready-to-render <img> src if the card is already decoded (and
 * 4-color recolored when needed), preventing any placeholder or 2-color->4-color flash.
 */
export function getCachedCardSrc(card: Card, fourColor: boolean): string | null {
  const baseKey = `${card.rank}${card.suit}`;
  if (!fourColor || (card.suit !== 'd' && card.suit !== 'c')) {
    return loadedImageMap.has(baseKey) ? getCardAssetUrl(card) : null;
  }
  return resolvedSrcMap.get(`${baseKey}-4c`) ?? null;
}

/**
 * Loads, decodes, and caches the raw authentic playing-card PNG image.
 */
export function loadCardImage(card: Card): Promise<HTMLImageElement> {
  const key = `${card.rank}${card.suit}`;
  const loaded = loadedImageMap.get(key);
  if (loaded) return Promise.resolve(loaded);
  const existing = imagePromiseCache.get(key);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const finalize = () => {
        loadedImageMap.set(key, img);
        resolve(img);
      };
      if (typeof img.decode === 'function') {
        img.decode().then(finalize).catch(finalize);
      } else {
        finalize();
      }
    };
    img.onerror = (err) => {
      imagePromiseCache.delete(key);
      reject(err);
    };
    img.src = getCardAssetUrl(card);
  });
  imagePromiseCache.set(key, promise);
  return promise;
}

/**
 * Recolors a loaded real card image onto a canvas for 4-color deck mode:
 * - Diamonds ('d'): remaps crimson red suit ink to royal blue (#1557B0)
 * - Clubs ('c'): remaps pure black suit ink to forest green (#117A37)
 * For court cards (J/Q/K), recoloring is restricted to the corner index zones
 * and opposite-corner suit emblems so the authentic multi-color royal portrait stays intact.
 */
export function drawRecoloredCardToCanvas(
  img: HTMLImageElement,
  card: Card,
  fourColor: boolean
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || 500;
  canvas.height = img.naturalHeight || 726;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  if (!fourColor || (card.suit !== 'd' && card.suit !== 'c')) {
    return canvas;
  }

  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const isCourt = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';

  // Target RGB for 4-color mode
  const [tr, tg, tb] = card.suit === 'd' ? [21, 87, 176] : [17, 122, 55];

  const inCornerZone = (x: number, y: number): boolean => {
    const nx = x / w;
    const ny = y / h;
    // Top-left index or bottom-right mirrored index
    if (nx < 0.145 && ny < 0.25) return true;
    if (nx > 0.855 && ny > 0.75) return true;
    // Inner court corner suit emblems (upper-left & lower-right inside frame)
    if (nx >= 0.145 && nx < 0.36 && ny >= 0.1 && ny < 0.31) return true;
    if (nx > 0.64 && nx <= 0.855 && ny > 0.69 && ny <= 0.9) return true;
    return false;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (isCourt && !inCornerZone(x, y)) continue;
      const i = (y * w + x) * 4;
      const a = data[i + 3];
      if (a < 32) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      if (card.suit === 'd') {
        // Detect crimson red pixels (suit pips & indices)
        if (r > 120 && r > g * 1.65 && r > b * 1.65) {
          const intensity = Math.min(1, r / 212);
          data[i] = Math.round(tr * intensity + (1 - intensity) * 255 * 0.15);
          data[i + 1] = Math.round(tg * intensity + (1 - intensity) * 255 * 0.15);
          data[i + 2] = Math.round(tb * intensity + (1 - intensity) * 255 * 0.15);
        }
      } else {
        // Clubs: detect dark neutral black pixels (suit pips & indices)
        if (r < 90 && g < 90 && b < 90 && Math.abs(r - g) < 25 && Math.abs(r - b) < 25) {
          const darkness = 1 - (r + g + b) / (3 * 255);
          data[i] = Math.round(255 - (255 - tr) * darkness);
          data[i + 1] = Math.round(255 - (255 - tg) * darkness);
          data[i + 2] = Math.round(255 - (255 - tb) * darkness);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

/**
 * Returns a cached URL (raw PNG or 4-color recolored data URL) for 2D <img> rendering.
 */
export function getResolvedCardSrc(card: Card, fourColor: boolean): Promise<string> {
  if (!fourColor || (card.suit !== 'd' && card.suit !== 'c')) {
    return loadCardImage(card).then(() => getCardAssetUrl(card));
  }
  const key = `${card.rank}${card.suit}-4c`;
  const syncHit = resolvedSrcMap.get(key);
  if (syncHit) return Promise.resolve(syncHit);
  const existing = recoloredDataUrlCache.get(key);
  if (existing) return existing;

  const promise = loadCardImage(card).then((img) => {
    const canvas = drawRecoloredCardToCanvas(img, card, true);
    const dataUrl = canvas.toDataURL('image/png');
    resolvedSrcMap.set(key, dataUrl);
    return dataUrl;
  });
  recoloredDataUrlCache.set(key, promise);
  return promise;
}

/**
 * Eagerly preloads and decodes all 52 classic card PNGs (and 4-color recolors when active)
 * in the background so dealt cards render instantaneously with zero placeholder flash.
 */
export function preloadCardDeck(fourColor: boolean): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  if (!preloadedBase) {
    preloadedBase = true;
    for (const rank of ALL_RANKS) {
      for (const suit of ALL_SUITS) {
        loadCardImage({ rank, suit }).catch(() => {});
      }
    }
  }
  if (fourColor && !preloadedFourColor) {
    preloadedFourColor = true;
    for (const rank of ALL_RANKS) {
      getResolvedCardSrc({ rank, suit: 'd' }, true).catch(() => {});
      getResolvedCardSrc({ rank, suit: 'c' }, true).catch(() => {});
    }
  }
}
