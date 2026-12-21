import * as THREE from 'three';
import type { Card, Position, Suit } from '../poker/types';
import {
  drawRecoloredCardToCanvas,
  getLoadedCardImage,
  loadCardImage,
} from '../utils/cardImageCache';

export type FeltThemeId = 'emerald' | 'navy' | 'crimson';

const FELT_PALETTES: Record<
  FeltThemeId,
  {
    center: string;
    mid: string;
    edge: string;
    weaveLight: string;
    weaveDark: string;
    accentGold: string;
  }
> = {
  emerald: {
    center: '#16664D',
    mid: '#0E4836',
    edge: '#07271D',
    weaveLight: 'rgba(217, 179, 108, 0.055)',
    weaveDark: 'rgba(4, 18, 13, 0.22)',
    accentGold: 'rgba(217, 179, 108, 0.48)',
  },
  navy: {
    center: '#1A4B78',
    mid: '#102F4F',
    edge: '#08182B',
    weaveLight: 'rgba(217, 198, 165, 0.05)',
    weaveDark: 'rgba(4, 11, 22, 0.24)',
    accentGold: 'rgba(221, 198, 154, 0.44)',
  },
  crimson: {
    center: '#781E36',
    mid: '#4E1222',
    edge: '#270710',
    weaveLight: 'rgba(231, 199, 135, 0.055)',
    weaveDark: 'rgba(20, 4, 8, 0.26)',
    accentGold: 'rgba(217, 179, 108, 0.54)',
  },
};

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Bespoke 1024x640 casino speed-cloth baize layout projected 1:1 onto the oval playing felt:
 * - Warm radial spotlight vignette
 * - Authentic woven speed-cloth diamond & suited micro-pattern
 * - Double brushed-gold oval betting line
 * - Embossed TurnRiver High Stakes center watermark & 5 subtle board card slots
 */
export function createFeltTextures(
  theme: FeltThemeId,
  maxAnisotropy: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const palette = FELT_PALETTES[theme];
  const w = 1024;
  const h = 640;
  const [canvas, ctx] = makeCanvas(w, h);
  const cx = w / 2;
  const cy = h / 2;

  // 1. Deep radial casino baize gradient (natural falloff under overhead pendant pool)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1.35, 0.88);
  const grad = ctx.createRadialGradient(0, -18, 28, 0, 0, 420);
  grad.addColorStop(0, palette.center);
  grad.addColorStop(0.58, palette.mid);
  grad.addColorStop(1, palette.edge);
  ctx.fillStyle = grad;
  ctx.fillRect(-w, -h, w * 2, h * 2);
  ctx.restore();

  // 2. Speed-cloth micro-woven cross-hatch + subtle suited diamond lattice
  const rand = mulberry32(theme === 'emerald' ? 101 : theme === 'navy' ? 202 : 303);
  ctx.fillStyle = palette.weaveDark;
  for (let y = 0; y < h; y += 3) {
    ctx.fillRect(0, y, w, 1);
  }
  ctx.fillStyle = palette.weaveLight;
  for (let x = 0; x < w; x += 4) {
    ctx.fillRect(x, 0, 1, h);
  }

  // Subtle suited casino speed-cloth pattern (faint diamonds & suit pips)
  ctx.strokeStyle = palette.weaveLight;
  ctx.lineWidth = 1;
  const step = 36;
  const glyphs = ['♠', '♥', '♦', '♣'];
  ctx.font = '11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let gIdx = 0;
  for (let y = 18; y < h; y += step) {
    for (let x = 18; x < w; x += step) {
      const ox = ((y / step) % 2) * (step / 2);
      const px = x + ox;
      ctx.beginPath();
      ctx.moveTo(px, y - 10);
      ctx.lineTo(px + 10, y);
      ctx.lineTo(px, y + 10);
      ctx.lineTo(px - 10, y);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = palette.weaveLight;
      ctx.fillText(glyphs[gIdx++ % 4], px, y + 0.5);
    }
  }

  // Fine woolen felt grain noise
  for (let i = 0; i < 11000; i++) {
    const px = Math.floor(rand() * w);
    const py = Math.floor(rand() * h);
    ctx.fillStyle = rand() > 0.5 ? palette.weaveLight : palette.weaveDark;
    ctx.fillRect(px, py, 2, 2);
  }

  // 3. Double gold casino betting-line oval
  ctx.strokeStyle = palette.accentGold;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.375, h * 0.355, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(217, 179, 108, 0.24)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.365, h * 0.342, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 4. Subtle embossed club emblem & 5 community card slot hairlines (aligned 1:1 to 3D board at z = -0.08)
  ctx.fillStyle = 'rgba(217, 179, 108, 0.2)';
  ctx.font = '700 22px "Fraunces", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TURNRIVER  ·  POKER CLUB', cx, cy - 150);

  ctx.fillStyle = 'rgba(217, 179, 108, 0.14)';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('NO-LIMIT TEXAS HOLD’EM', cx, cy + 148);

  // 5 faint brass-hairline community card outlines matching 3D board spacing (0.44u -> 77px)
  ctx.strokeStyle = 'rgba(217, 179, 108, 0.18)';
  ctx.lineWidth = 1.5;
  const slotW = 64;
  const slotH = 104;
  const slotGap = 13;
  const totalW = 5 * slotW + 4 * slotGap;
  const startX = cx - totalW / 2;
  const slotY = cy - 16 - slotH / 2;
  for (let i = 0; i < 5; i++) {
    const sx = startX + i * (slotW + slotGap);
    ctx.strokeRect(sx, slotY, slotW, slotH);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, maxAnisotropy);

  // Linear micro-baize bump map
  const [bCanvas, bCtx] = makeCanvas(256, 256);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  const randB = mulberry32(404);
  for (let i = 0; i < 8000; i++) {
    const v = Math.floor(102 + randB() * 52);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.floor(randB() * 256), Math.floor(randB() * 256), 2, 2);
  }
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(9, 6);
  bumpMap.anisotropy = Math.min(4, maxAnisotropy);

  return { map, bumpMap };
}

/**
 * Rich lacquered dark mahogany / walnut wood grain for the casino racetrack ring
 */
export function createMahoganyWoodTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);
  const [bCanvas, bCtx] = makeCanvas(w, h);

  ctx.fillStyle = '#3b190d';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  const rand = mulberry32(515);
  // Flowing rich burled mahogany / reddish-walnut grain bands
  for (let y = 0; y < h; y++) {
    const wave = Math.sin(y * 0.13) * 0.55 + Math.sin(y * 0.041 + 1.4) * 0.45;
    const r = Math.floor(66 + wave * 32 + rand() * 10);
    const g = Math.floor(26 + wave * 14 + rand() * 6);
    const b = Math.floor(13 + wave * 7 + rand() * 4);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, w, 1);

    const bv = Math.floor(120 + wave * 18 + (rand() - 0.5) * 14);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, w, 1);
  }

  // Dark walnut pores & warm amber highlights
  for (let i = 0; i < 480; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 18 + rand() * 96;
    ctx.fillStyle = rand() > 0.35 ? 'rgba(20, 7, 3, 0.42)' : 'rgba(148, 72, 32, 0.24)';
    ctx.fillRect(x, y, len, 1.4);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 2);
  map.anisotropy = Math.min(8, maxAnisotropy);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 2);

  return { map, bumpMap };
}

/**
 * Supple deep charcoal-espresso casino armrest leather with fine pebbled grain
 */
export function createLeatherRailTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#0d0b0e';
  ctx.fillRect(0, 0, size, size);

  const rand = mulberry32(707);
  for (let i = 0; i < 3600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.9 + rand() * 2.4;
    const shade = Math.floor(10 + rand() * 14);
    ctx.fillStyle = `rgba(${shade + 4}, ${shade + 1}, ${shade + 2}, 0.55)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(10, 3);
  map.anisotropy = Math.min(4, maxAnisotropy);

  const [bCanvas, bCtx] = makeCanvas(256, 256);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  const randB = mulberry32(808);
  for (let i = 0; i < 3400; i++) {
    const v = Math.floor(92 + randB() * 72);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.beginPath();
    bCtx.arc(randB() * 256, randB() * 256, 1.4 + randB() * 2.2, 0, Math.PI * 2);
    bCtx.fill();
  }
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(10, 3);

  return { map, bumpMap };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.38)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Deep obsidian-espresso club lounge floor carpet with subtle champagne-brass architectural weave
 */
export function createStudioFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.fillStyle = '#0D0B0A';
  ctx.fillRect(0, 0, size, size);

  // Subtle woven warm obsidian-espresso carpet fibers
  const rand = mulberry32(909);
  for (let i = 0; i < 9000; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const v = Math.floor(13 + rand() * 14);
    ctx.fillStyle = `rgb(${v + 4}, ${v + 1}, ${v})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Refined champagne-brass geometric Savile Salon diamond trellis
  const tile = 128;
  ctx.strokeStyle = 'rgba(217, 179, 108, 0.065)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const mx = x + tile / 2;
      const my = y + tile / 2;
      ctx.beginPath();
      ctx.moveTo(mx, y + 10);
      ctx.lineTo(x + tile - 10, my);
      ctx.lineTo(mx, y + tile - 10);
      ctx.lineTo(x + 10, my);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(245, 239, 230, 0.035)';
      ctx.beginPath();
      ctx.arc(mx, my, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(217, 179, 108, 0.065)';
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export type CardStyle = 'classic' | 'jumbo';

function suitHex(suit: Suit, fourColor: boolean): string {
  if (fourColor) {
    switch (suit) {
      case 's':
        return '#181514';
      case 'h':
        return '#C82337';
      case 'd':
        return '#1D5AC8';
      case 'c':
        return '#0F7648';
    }
  }
  return suit === 'h' || suit === 'd' ? '#C82337' : '#181514';
}

function drawVectorSuitPip(
  ctx: CanvasRenderingContext2D,
  suit: Suit,
  cx: number,
  cy: number,
  size: number,
  fillStyle: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fillStyle;
  ctx.beginPath();

  if (suit === 'h') {
    // Classic plump casino heart
    const s = size;
    ctx.moveTo(0, s * 0.92);
    ctx.bezierCurveTo(-s * 0.98, s * 0.25, -s * 1.06, -s * 0.62, -s * 0.48, -s * 0.86);
    ctx.bezierCurveTo(-s * 0.16, -s * 0.98, 0, -s * 0.68, 0, -s * 0.44);
    ctx.bezierCurveTo(0, -s * 0.68, s * 0.16, -s * 0.98, s * 0.48, -s * 0.86);
    ctx.bezierCurveTo(s * 1.06, -s * 0.62, s * 0.98, s * 0.25, 0, s * 0.92);
    ctx.closePath();
    ctx.fill();
  } else if (suit === 'd') {
    // Authentic casino diamond with subtle concave facets
    const w = size * 0.78;
    const h = size * 1.02;
    ctx.moveTo(0, -h);
    ctx.quadraticCurveTo(w * 0.34, -h * 0.32, w, 0);
    ctx.quadraticCurveTo(w * 0.34, h * 0.32, 0, h);
    ctx.quadraticCurveTo(-w * 0.34, h * 0.32, -w, 0);
    ctx.quadraticCurveTo(-w * 0.34, -h * 0.32, 0, -h);
    ctx.closePath();
    ctx.fill();
  } else if (suit === 's') {
    // Classic sharp-tipped spade leaf + crisp flared pedestal stem (distinct from 3-lobed club)
    const s = size;
    ctx.moveTo(0, -s * 1.08);
    ctx.bezierCurveTo(s * 0.86, -s * 0.28, s * 1.04, s * 0.44, s * 0.48, s * 0.62);
    ctx.bezierCurveTo(s * 0.22, s * 0.70, s * 0.10, s * 0.50, s * 0.08, s * 0.42);
    ctx.quadraticCurveTo(s * 0.13, s * 0.82, s * 0.36, s * 0.98);
    ctx.lineTo(-s * 0.36, s * 0.98);
    ctx.quadraticCurveTo(-s * 0.13, s * 0.82, -s * 0.08, s * 0.42);
    ctx.bezierCurveTo(-s * 0.10, s * 0.50, -s * 0.22, s * 0.70, -s * 0.48, s * 0.62);
    ctx.bezierCurveTo(-s * 1.04, s * 0.44, -s * 0.86, -s * 0.28, 0, -s * 1.08);
    ctx.closePath();
    ctx.fill();
  } else {
    // Crisp 3-lobed clover club with wide lobe separation so it never blobs into a spade at distance
    const s = size;
    const r = s * 0.35;
    ctx.arc(0, -s * 0.54, r, 0, Math.PI * 2);
    ctx.moveTo(-s * 0.54 + r, s * 0.08);
    ctx.arc(-s * 0.54, s * 0.08, r, 0, Math.PI * 2);
    ctx.moveTo(s * 0.54 + r, s * 0.08);
    ctx.arc(s * 0.54, s * 0.08, r, 0, Math.PI * 2);
    ctx.fill();

    // Small center join + slender flared pedestal stem
    ctx.beginPath();
    ctx.arc(0, -s * 0.08, s * 0.20, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-s * 0.11, -s * 0.04);
    ctx.lineTo(s * 0.11, -s * 0.04);
    ctx.quadraticCurveTo(s * 0.12, s * 0.68, s * 0.34, s * 0.98);
    ctx.lineTo(-s * 0.34, s * 0.98);
    ctx.quadraticCurveTo(-s * 0.12, s * 0.68, -s * 0.11, -s * 0.04);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

export function createCardFaceTexture(
  card: Card,
  fourColor: boolean,
  style: CardStyle = 'jumbo'
): THREE.CanvasTexture {
  const w = 512;
  const h = 720;
  const [canvas, ctx] = makeCanvas(w, h);
  const isJumbo = style === 'jumbo';

  const drawRoundedRect = (x: number, y: number, rw: number, rh: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + rw - r, y);
    ctx.quadraticCurveTo(x + rw, y, x + rw, y + r);
    ctx.lineTo(x + rw, y + rh - r);
    ctx.quadraticCurveTo(x + rw, y + rh, x + rw - r, y + rh);
    ctx.lineTo(x + r, y + rh);
    ctx.quadraticCurveTo(x, y + rh, x, y + rh - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  const color = suitHex(card.suit, fourColor);
  const rankDisplay = card.rank === 'T' ? '10' : card.rank;
  const isCourt = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
  const isAce = card.rank === 'A';

  // Helper: draw balanced bold, clear top-left (or mirrored bottom-right) 3D corner index
  const drawCornerIndex = (inverted: boolean) => {
    ctx.save();
    if (inverted) {
      ctx.translate(w, h);
      ctx.rotate(Math.PI);
    }
    const cx = isCourt ? 51 : 57;
    const rankY = 74;
    const pipY = isCourt ? 156 : 160;
    const pipSize = isCourt ? 24 : 27;

    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.save();
    ctx.translate(cx, rankY);
    if (card.rank === 'T') {
      ctx.scale(0.64, 1.06);
      ctx.font = '700 116px "Space Grotesk", "Inter", system-ui, sans-serif';
      ctx.lineWidth = 2.4;
      ctx.strokeText('10', 0, 0);
      ctx.fillText('10', 0, 0);
    } else if (isCourt) {
      ctx.scale(0.84, 1.06);
      ctx.font = '700 114px "Space Grotesk", "Inter", system-ui, sans-serif';
      ctx.lineWidth = 2.2;
      ctx.strokeText(rankDisplay, 0, 0);
      ctx.fillText(rankDisplay, 0, 0);
    } else {
      ctx.scale(0.90, 1.06);
      ctx.font = '700 120px "Space Grotesk", "Inter", system-ui, sans-serif';
      ctx.lineWidth = 2.2;
      ctx.strokeText(rankDisplay, 0, 0);
      ctx.fillText(rankDisplay, 0, 0);
    }
    ctx.restore();

    drawVectorSuitPip(ctx, card.suit, cx, pipY, pipSize, color);
    ctx.restore();
  };

  const paintAuthenticCardImage = (img: HTMLImageElement) => {
    // Warm Savile Salon linen-ivory card stock
    ctx.fillStyle = '#F9F5EC';
    ctx.fillRect(0, 0, w, h);

    const source: CanvasImageSource =
      fourColor && (card.suit === 'd' || card.suit === 'c')
        ? drawRecoloredCardToCanvas(img, card, true)
        : img;

    // Inset court cards slightly so crisp corner indices never touch the royal frame
    // Multiply blends white PNG paper cleanly into linen-ivory #F9F5EC while preserving dark pips & art
    const padX = isCourt ? 38 : 20;
    const padY = isCourt ? 18 : 16;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(source, padX, padY, w - padX * 2, h - padY * 2);
    ctx.restore();

    // Mask out the original thin PNG corner indices in both corners, preserving center pips & court frame
    const maskCorner = (inverted: boolean) => {
      ctx.save();
      if (inverted) {
        ctx.translate(w, h);
        ctx.rotate(Math.PI);
      }
      ctx.fillStyle = '#F9F5EC';
      if (isCourt) {
        ctx.fillRect(0, 0, 93, 194);
        ctx.fillRect(0, 0, 105, 76);
      } else {
        ctx.fillRect(0, 0, 108, 194);
      }
      ctx.restore();
    };
    maskCorner(false);
    maskCorner(true);

    // Paint balanced bold 3D rank + vector suit indices over the clean corner margins
    drawCornerIndex(false);
    drawCornerIndex(true);

    drawRoundedRect(6, 6, w - 12, h - 12, 20);
    ctx.strokeStyle = 'rgba(138, 121, 93, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  // Fast path (classic only): if the classic PNG is already preloaded, draw it synchronously on frame 0
  const preloaded = !isJumbo ? getLoadedCardImage(card) : null;
  if (preloaded) {
    paintAuthenticCardImage(preloaded);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  // Warm linen-ivory playing-card stock (Savile Salon matte finish)
  const paperGrad = ctx.createRadialGradient(w * 0.48, h * 0.42, 40, w / 2, h / 2, w * 0.95);
  paperGrad.addColorStop(0, '#FBF8F1');
  paperGrad.addColorStop(0.7, '#F9F5EC');
  paperGrad.addColorStop(1, '#EFE7D8');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, w, h);

  drawRoundedRect(8, 8, w - 16, h - 16, 22);
  ctx.strokeStyle = 'rgba(138, 121, 93, 0.30)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Helper: compact royal crest for Jumbo face cards
  const drawCompactCrest = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    if (card.rank === 'K') {
      ctx.beginPath();
      ctx.moveTo(-42, 18);
      ctx.lineTo(-48, -16);
      ctx.lineTo(-22, 0);
      ctx.lineTo(0, -26);
      ctx.lineTo(22, 0);
      ctx.lineTo(48, -16);
      ctx.lineTo(42, 18);
      ctx.closePath();
      ctx.fillStyle = '#d4a135';
      ctx.fill();
      ctx.strokeStyle = '#3b2809';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.fillStyle = color;
      for (const jx of [-22, 0, 22]) {
        ctx.beginPath();
        ctx.arc(jx, 10, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (card.rank === 'Q') {
      ctx.beginPath();
      ctx.moveTo(-38, 16);
      ctx.quadraticCurveTo(-34, -14, -18, 2);
      ctx.quadraticCurveTo(0, -30, 18, 2);
      ctx.quadraticCurveTo(34, -14, 38, 16);
      ctx.closePath();
      ctx.fillStyle = '#dbb04a';
      ctx.fill();
      ctx.strokeStyle = '#3b2809';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.fillStyle = '#faf3e0';
      for (const [px, py] of [[-34, -9], [0, -22], [34, -9]] as Array<[number, number]>) {
        ctx.beginPath();
        ctx.arc(px, py, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(-28, -18);
      ctx.lineTo(28, -18);
      ctx.lineTo(28, 2);
      ctx.quadraticCurveTo(24, 18, 0, 26);
      ctx.quadraticCurveTo(-24, 18, -28, 2);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#d4a135';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-20, 2);
      ctx.lineTo(0, -10);
      ctx.lineTo(20, 2);
      ctx.strokeStyle = '#f4d98b';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.restore();
  };

  // Helper: authentic symmetrical double-headed casino court illustration (J / Q / K)
  const drawCourtPortrait = () => {
    const fx = 104;
    const fy = 86;
    const fw = w - fx * 2;
    const fh = h - fy * 2;

    // Clean linen-ivory rectangular court panel with crisp obsidian ink frame
    ctx.fillStyle = '#F9F5EC';
    ctx.fillRect(fx, fy, fw, fh);
    ctx.strokeStyle = '#181514';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(fx, fy, fw, fh);

    // Traditional classic playing-card royal robe palette harmonized to WCAG-AA jewel tones
    const isRedSuit = card.suit === 'h' || card.suit === 'd';
    const robePrimary =
      fourColor && card.suit === 'd'
        ? '#1D5AC8'
        : fourColor && card.suit === 'c'
          ? '#0F7648'
          : isRedSuit
            ? '#C82337'
            : '#1c2e4a';
    const robeAccent = isRedSuit ? '#1c2e4a' : '#C82337';
    const goldFill = '#D9B36C';
    const goldDark = '#78500b';
    const inkStroke = '#181514';

    // Clip all interior court artwork cleanly inside the crisp rectangular frame
    ctx.save();
    ctx.beginPath();
    ctx.rect(fx + 2, fy + 2, fw - 4, fh - 4);
    ctx.clip();

    const drawCourtHalf = (inverted: boolean) => {
      ctx.save();
      if (inverted) {
        ctx.translate(w, h);
        ctx.rotate(Math.PI);
      }
      // Clip to top half with diagonal waist cut (classic Bicycle/Kem double-headed split)
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + fw, fy);
      ctx.lineTo(fx + fw, h / 2 - 22);
      ctx.lineTo(fx, h / 2 + 22);
      ctx.closePath();
      ctx.clip();

      const cx = w / 2;

      // 1. Royal torso & layered velvet cloak
      ctx.beginPath();
      ctx.moveTo(cx - 118, h / 2 + 30);
      ctx.quadraticCurveTo(cx - 104, 246, cx - 50, 224);
      ctx.lineTo(cx + 50, 224);
      ctx.quadraticCurveTo(cx + 104, 246, cx + 118, h / 2 + 30);
      ctx.closePath();
      ctx.fillStyle = robePrimary;
      ctx.fill();
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Secondary royal tunic panel & gold brocade trim
      ctx.beginPath();
      ctx.moveTo(cx - 48, h / 2 + 30);
      ctx.lineTo(cx - 34, 232);
      ctx.lineTo(cx + 34, 232);
      ctx.lineTo(cx + 48, h / 2 + 30);
      ctx.closePath();
      ctx.fillStyle = robeAccent;
      ctx.fill();
      ctx.strokeStyle = goldFill;
      ctx.lineWidth = 4;
      ctx.stroke();

      // Diagonal gold heraldic sash across chest
      ctx.beginPath();
      ctx.moveTo(cx - 72, 244);
      ctx.lineTo(cx - 46, 234);
      ctx.lineTo(cx + 66, h / 2 + 12);
      ctx.lineTo(cx + 38, h / 2 + 22);
      ctx.closePath();
      ctx.fillStyle = goldFill;
      ctx.fill();
      ctx.strokeStyle = goldDark;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Small decorative suit crest on chest
      drawVectorSuitPip(ctx, card.suit, cx, 294, 17, '#f4d98b');

      // White ermine royal collar with classic black spots
      ctx.beginPath();
      ctx.moveTo(cx - 56, 232);
      ctx.quadraticCurveTo(cx, 256, cx + 56, 232);
      ctx.quadraticCurveTo(cx + 48, 214, cx + 26, 212);
      ctx.lineTo(cx - 26, 212);
      ctx.quadraticCurveTo(cx - 48, 214, cx - 56, 232);
      ctx.closePath();
      ctx.fillStyle = '#faf5e8';
      ctx.fill();
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = inkStroke;
      for (const ex of [-34, -16, 0, 16, 34]) {
        ctx.beginPath();
        ctx.arc(cx + ex, 227 + (ex === 0 ? 3 : 0), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Regalia held at right side (King sword, Queen Tudor rose, Jack halberd)
      if (card.rank === 'K') {
        // Upright royal broadsword blade & gilded crossguard
        ctx.save();
        ctx.translate(cx + 84, 218);
        ctx.rotate(-0.14);
        ctx.beginPath();
        ctx.moveTo(0, -102);
        ctx.lineTo(9, -82);
        ctx.lineTo(7, 26);
        ctx.lineTo(-7, 26);
        ctx.lineTo(-9, -82);
        ctx.closePath();
        ctx.fillStyle = '#cbd5e1';
        ctx.fill();
        ctx.strokeStyle = inkStroke;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -90);
        ctx.lineTo(0, 22);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = goldFill;
        ctx.fillRect(-24, 22, 48, 10);
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 2;
        ctx.strokeRect(-24, 22, 48, 10);
        ctx.fillStyle = robePrimary;
        ctx.fillRect(-5, 32, 10, 24);
        ctx.beginPath();
        ctx.arc(0, 60, 8, 0, Math.PI * 2);
        ctx.fillStyle = goldFill;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (card.rank === 'Q') {
        // Queen's Tudor rose on gilded stem
        ctx.save();
        ctx.translate(cx + 82, 226);
        ctx.beginPath();
        ctx.moveTo(-4, 62);
        ctx.quadraticCurveTo(4, 24, 0, -6);
        ctx.strokeStyle = '#1f6a3a';
        ctx.lineWidth = 4.5;
        ctx.stroke();
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2 - Math.PI / 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 12, -16 + Math.sin(a) * 12, 10, 0, Math.PI * 2);
          ctx.fillStyle = isRedSuit ? '#c82333' : '#b8324a';
          ctx.fill();
          ctx.strokeStyle = inkStroke;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, -16, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = goldFill;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        // Jack's gilded & steel halberd polearm
        ctx.save();
        ctx.translate(cx + 84, 212);
        ctx.rotate(-0.1);
        ctx.fillStyle = '#7c4a1d';
        ctx.fillRect(-3.5, -62, 7, 152);
        ctx.strokeStyle = inkStroke;
        ctx.lineWidth = 2;
        ctx.strokeRect(-3.5, -62, 7, 152);
        ctx.beginPath();
        ctx.moveTo(0, -96);
        ctx.lineTo(10, -60);
        ctx.quadraticCurveTo(30, -44, 24, -18);
        ctx.quadraticCurveTo(8, -28, 3, -30);
        ctx.lineTo(-3, -30);
        ctx.lineTo(-18, -42);
        ctx.lineTo(-8, -60);
        ctx.closePath();
        ctx.fillStyle = '#cbd5e1';
        ctx.fill();
        ctx.strokeStyle = inkStroke;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }

      // 3. Sculpted hair & royal head
      ctx.fillStyle = card.rank === 'Q' ? '#faf2df' : '#d8b25a';
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = 2.5;
      if (card.rank === 'Q') {
        // Flowing royal veil behind Queen's head
        ctx.beginPath();
        ctx.moveTo(cx - 34, 152);
        ctx.quadraticCurveTo(cx - 56, 188, cx - 44, 224);
        ctx.lineTo(cx + 44, 224);
        ctx.quadraticCurveTo(cx + 56, 188, cx + 34, 152);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Stylized golden curled hair rolls
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(cx + side * 34, 178, 16, 0, Math.PI * 2);
          ctx.arc(cx + side * 36, 198, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Face oval
      ctx.beginPath();
      ctx.ellipse(cx, 184, 30, 36, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#f6dfc2';
      ctx.fill();
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Eyes & brows
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = 2.2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + side * 6, 172);
        ctx.quadraticCurveTo(cx + side * 13, 168, cx + side * 20, 172);
        ctx.stroke();
        ctx.fillStyle = inkStroke;
        ctx.beginPath();
        ctx.arc(cx + side * 12, 179, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      // Nose bridge
      ctx.beginPath();
      ctx.moveTo(cx, 178);
      ctx.lineTo(cx - 2, 191);
      ctx.lineTo(cx + 3, 192);
      ctx.stroke();

      // Beard (King) vs serene mouth (Queen/Jack)
      if (card.rank === 'K') {
        ctx.beginPath();
        ctx.moveTo(cx - 26, 195);
        ctx.quadraticCurveTo(cx - 24, 222, cx, 228);
        ctx.quadraticCurveTo(cx + 24, 222, cx + 26, 195);
        ctx.quadraticCurveTo(cx + 12, 206, cx, 203);
        ctx.quadraticCurveTo(cx - 12, 206, cx - 26, 195);
        ctx.closePath();
        ctx.fillStyle = '#c89b44';
        ctx.fill();
        ctx.strokeStyle = inkStroke;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx, 197);
        ctx.quadraticCurveTo(cx - 12, 193, cx - 18, 201);
        ctx.moveTo(cx, 197);
        ctx.quadraticCurveTo(cx + 12, 193, cx + 18, 201);
        ctx.strokeStyle = '#5c3f10';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(cx - 8, 202);
        ctx.quadraticCurveTo(cx, 206, cx + 8, 202);
        ctx.strokeStyle = card.rank === 'Q' ? '#a82235' : inkStroke;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }

      // 4. Distinct Royal Headgear (King crown, Queen pearl diadem, Jack plumed beret)
      if (card.rank === 'K') {
        ctx.beginPath();
        ctx.moveTo(cx - 38, 156);
        ctx.lineTo(cx - 44, 120);
        ctx.lineTo(cx - 20, 136);
        ctx.lineTo(cx, 110);
        ctx.lineTo(cx + 20, 136);
        ctx.lineTo(cx + 44, 120);
        ctx.lineTo(cx + 38, 156);
        ctx.closePath();
        ctx.fillStyle = goldFill;
        ctx.fill();
        ctx.strokeStyle = inkStroke;
        ctx.lineWidth = 2.8;
        ctx.stroke();
        ctx.fillStyle = '#b48220';
        ctx.fillRect(cx - 38, 148, 76, 10);
        ctx.strokeRect(cx - 38, 148, 76, 10);
        ctx.fillStyle = color;
        for (const jx of [-22, 0, 22]) {
          ctx.beginPath();
          ctx.arc(cx + jx, 153, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (card.rank === 'Q') {
        ctx.beginPath();
        ctx.moveTo(cx - 36, 155);
        ctx.quadraticCurveTo(cx - 32, 124, cx - 16, 139);
        ctx.quadraticCurveTo(cx, 108, cx + 16, 139);
        ctx.quadraticCurveTo(cx + 32, 124, cx + 36, 155);
        ctx.closePath();
        ctx.fillStyle = goldFill;
        ctx.fill();
        ctx.strokeStyle = inkStroke;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.fillStyle = '#faf3e0';
        for (const [px, py] of [[-32, 127], [0, 114], [32, 127]] as Array<[number, number]>) {
          ctx.beginPath();
          ctx.arc(cx + px, py, 4.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // Jack plumed cavalier beret
        ctx.beginPath();
        ctx.ellipse(cx - 2, 145, 42, 16, -0.12, 0, Math.PI * 2);
        ctx.fillStyle = robePrimary;
        ctx.fill();
        ctx.strokeStyle = inkStroke;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 34, 154);
        ctx.quadraticCurveTo(cx, 146, cx + 34, 154);
        ctx.strokeStyle = goldFill;
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 26, 140);
        ctx.quadraticCurveTo(cx - 56, 112, cx - 18, 108);
        ctx.quadraticCurveTo(cx - 28, 124, cx - 18, 138);
        ctx.closePath();
        ctx.fillStyle = '#f2c85b';
        ctx.fill();
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.restore();
    };

    // Render top upright half & bottom 180-degree mirrored half
    drawCourtHalf(false);
    drawCourtHalf(true);

    // Gilded diagonal waist divider ribbon between the two mirrored halves
    ctx.beginPath();
    ctx.moveTo(fx - 4, h / 2 + 22);
    ctx.lineTo(fx + fw + 4, h / 2 - 22);
    ctx.strokeStyle = goldFill;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(fx - 4, h / 2 + 22);
    ctx.lineTo(fx + fw + 4, h / 2 - 22);
    ctx.strokeStyle = goldDark;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Large, unmistakable opposite-corner suit emblems inside the court frame (Bicycle style)
    const drawCourtCornerPip = (px: number, py: number, inverted: boolean) => {
      ctx.save();
      ctx.translate(px, py);
      if (inverted) ctx.rotate(Math.PI);
      // Clean linen-ivory halo so the large suit emblem pops cleanly over royal art
      ctx.fillStyle = 'rgba(249, 245, 236, 0.94)';
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fill();
      drawVectorSuitPip(ctx, card.suit, 0, 0, 40, color);
      ctx.restore();
    };
    drawCourtCornerPip(fx + 50, fy + 56, false);
    drawCourtCornerPip(fx + fw - 50, fy + fh - 56, true);

    ctx.restore(); // end court frame clip

    // Crisp classic dark rectangular court border
    ctx.strokeStyle = '#181514';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(fx, fy, fw, fh);
  };

  // Draw center artwork based on style ('jumbo' broadcast 3D face vs 'classic' multi-pip)
  if (isJumbo) {
    // Savile Salon Broadcast Jumbo 3D Face: unmistakable top-band rank + suit & large center emblem
    // Tuned specifically for grazing-angle 3D perspective on both desktop and 390px mobile screens
    drawRoundedRect(22, 22, w - 44, h - 44, 16);
    ctx.strokeStyle = 'rgba(184, 152, 92, 0.34)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Giant top-left rank (29% of total card height — legible even foreshortened on 5-card 3D boards)
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const rankX = card.rank === 'T' ? 156 : 138;
    const rankY = 148;
    ctx.translate(rankX, rankY);
    if (card.rank === 'T') {
      ctx.scale(0.84, 1.04);
      ctx.font = '800 184px "Space Grotesk", "Inter", system-ui, sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeText('10', 0, 0);
      ctx.fillText('10', 0, 0);
    } else {
      ctx.scale(0.95, 1.04);
      ctx.font = '800 206px "Space Grotesk", "Inter", system-ui, sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeText(rankDisplay, 0, 0);
      ctx.fillText(rankDisplay, 0, 0);
    }
    ctx.restore();

    // Bold top-right suit pip paired across the top band
    drawVectorSuitPip(ctx, card.suit, 392, 148, 62, color);

    // Subtle hairline separating header band from lower center emblem
    ctx.strokeStyle = 'rgba(184, 152, 92, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(48, 266);
    ctx.lineTo(w - 48, 266);
    ctx.stroke();

    if (isCourt) {
      ctx.save();
      ctx.translate(w / 2, 350);
      ctx.scale(1.55, 1.55);
      drawCompactCrest(0, 0);
      ctx.restore();
      drawVectorSuitPip(ctx, card.suit, w / 2, 536, 114, color);
    } else if (isAce) {
      drawVectorSuitPip(ctx, card.suit, w / 2, 486, card.suit === 's' ? 168 : 156, color);
    } else {
      drawVectorSuitPip(ctx, card.suit, w / 2, 486, 148, color);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  } else if (isAce) {
    // Iconic bold, uncluttered Ace center pip (classic deck proportion)
    const acePipSize = card.suit === 's' ? 106 : 92;
    drawVectorSuitPip(ctx, card.suit, w / 2, h / 2, acePipSize, color);
  } else if (isCourt) {
    drawCourtPortrait();
  } else {
    // Bold, high-contrast classic pip grids for 2-10 with clean clearance from corner indices
    const PIP_LAYOUTS: Record<string, Array<[number, number, boolean?]>> = {
      '2': [[0.5, 0.21], [0.5, 0.79, true]],
      '3': [[0.5, 0.195], [0.5, 0.5], [0.5, 0.805, true]],
      '4': [[0.34, 0.21], [0.66, 0.21], [0.34, 0.79, true], [0.66, 0.79, true]],
      '5': [[0.34, 0.21], [0.66, 0.21], [0.5, 0.5], [0.34, 0.79, true], [0.66, 0.79, true]],
      '6': [[0.34, 0.195], [0.66, 0.195], [0.34, 0.5], [0.66, 0.5], [0.34, 0.805, true], [0.66, 0.805, true]],
      '7': [[0.34, 0.195], [0.66, 0.195], [0.5, 0.345], [0.34, 0.5], [0.66, 0.5], [0.34, 0.805, true], [0.66, 0.805, true]],
      '8': [[0.34, 0.195], [0.66, 0.195], [0.5, 0.345], [0.34, 0.5], [0.66, 0.5], [0.5, 0.655, true], [0.34, 0.805, true], [0.66, 0.805, true]],
      '9': [[0.34, 0.18], [0.66, 0.18], [0.34, 0.39], [0.66, 0.39], [0.5, 0.5], [0.34, 0.61, true], [0.66, 0.61, true], [0.34, 0.82, true], [0.66, 0.82, true]],
      'T': [[0.34, 0.175], [0.66, 0.175], [0.5, 0.295], [0.34, 0.395], [0.66, 0.395], [0.34, 0.605, true], [0.66, 0.605, true], [0.5, 0.705, true], [0.34, 0.825, true], [0.66, 0.825, true]],
    };
    const pips = PIP_LAYOUTS[card.rank] ?? [[0.5, 0.5]];
    const pipSize = pips.length >= 9 ? 48 : pips.length >= 6 ? 53 : 60;
    for (const [nx, ny, inverted] of pips) {
      const px = nx * w;
      const py = ny * h;
      if (inverted) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.PI);
        drawVectorSuitPip(ctx, card.suit, 0, 0, pipSize, color);
        ctx.restore();
      } else {
        drawVectorSuitPip(ctx, card.suit, px, py, pipSize, color);
      }
    }
  }

  // Draw top-left & mirrored bottom-right corner indices on top so they remain razor-sharp
  drawCornerIndex(false);
  drawCornerIndex(true);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  loadCardImage(card)
    .then((img) => {
      paintAuthenticCardImage(img);
      tex.needsUpdate = true;
    })
    .catch(() => {
      // Keep synchronous procedural classic fallback texture if image load fails
    });

  return tex;
}

export function createCardBackTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 720;
  const [canvas, ctx] = makeCanvas(w, h);

  // Warm matte linen-ivory outer casino border (calibrated to avoid spotlight glare)
  ctx.fillStyle = '#DDD2BF';
  ctx.fillRect(0, 0, w, h);

  // Rich Savile Salon oxblood/espresso inner field (#4A1922 -> #240B10)
  const bgGrad = ctx.createRadialGradient(w / 2, h / 2, 24, w / 2, h / 2, h * 0.56);
  bgGrad.addColorStop(0, '#4A1922');
  bgGrad.addColorStop(0.58, '#341018');
  bgGrad.addColorStop(1, '#240B10');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(24, 24, w - 48, h - 48);

  // Ornate champagne-brass (#D9B36C) geometric diamond lattice
  ctx.strokeStyle = 'rgba(217, 179, 108, 0.36)';
  ctx.lineWidth = 2;
  for (let y = 46; y < h - 46; y += 34) {
    for (let x = 46; x < w - 46; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, y - 13);
      ctx.lineTo(x + 13, y);
      ctx.lineTo(x, y + 13);
      ctx.lineTo(x - 13, y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Double champagne-brass border frames
  ctx.strokeStyle = '#D9B36C';
  ctx.lineWidth = 6;
  ctx.strokeRect(38, 38, w - 76, h - 76);

  ctx.strokeStyle = 'rgba(231, 199, 135, 0.52)';
  ctx.lineWidth = 2;
  ctx.strokeRect(50, 50, w - 100, h - 100);

  // Central heraldic medallion crest
  ctx.fillStyle = '#240B10';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#D9B36C';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(217, 179, 108, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#F5EFE6';
  ctx.font = 'bold 54px "Fraunces", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TR', w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Soft glowing radial bokeh texture for chandelier light-beam dust motes
 */
export function createBokehParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const [canvas, ctx] = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 232, 180, 1)');
  grad.addColorStop(0.35, 'rgba(255, 212, 130, 0.55)');
  grad.addColorStop(1, 'rgba(255, 196, 100, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Deep diamond-tufted acoustic velvet wall panel texture for the private casino salon backdrop
 */
export function createVelvetPanelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.fillStyle = '#0e1714';
  ctx.fillRect(0, 0, size, size);

  // Subtle dark emerald-obsidian diamond tufting with golden micro-buttons
  const step = 64;
  ctx.strokeStyle = 'rgba(4, 10, 8, 0.72)';
  ctx.lineWidth = 3;
  for (let y = 0; y <= size; y += step) {
    for (let x = 0; x <= size; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + step, y + step);
      ctx.moveTo(x + step, y);
      ctx.lineTo(x, y + step);
      ctx.stroke();

      ctx.fillStyle = 'rgba(196, 158, 78, 0.22)';
      ctx.beginPath();
      ctx.arc(x, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 5);
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

export function createDealerPuckTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);

  const grad = ctx.createRadialGradient(size * 0.42, size * 0.4, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, '#fffdf6');
  grad.addColorStop(0.75, '#ebe1c5');
  grad.addColorStop(1, '#c6ae70');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#7e6023';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#151820';
  ctx.font = 'bold 96px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('D', size / 2, size / 2 + 2);

  ctx.font = '700 18px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#5a4419';
  ctx.fillText('DEALER', size / 2, size * 0.78);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Heavy brushed-gold casino card-protector medallion face with spade crest
 */
export function createCardProtectorTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx - 22, cy - 22, 12, cx, cy, cx);
  grad.addColorStop(0, '#fae596');
  grad.addColorStop(0.55, '#d4a644');
  grad.addColorStop(1, '#7c5819');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Outer milled coin ring
  ctx.strokeStyle = '#5c3f0e';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.43, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 245, 200, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.37, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Deep obsidian inner medallion disc with golden spade crest
  ctx.fillStyle = '#18130e';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#efd079';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♠', cx, cy - 4);

  ctx.font = '700 16px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#d7b25a';
  ctx.fillText('HIGH ROLLER', cx, cy + 52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Paulson-style clay poker chip cylinder side wall with 6 crisp contrasting edge-spot stripes
 */
export function createChipSideTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 32;
  const [canvas, ctx] = makeCanvas(w, h);

  // Neutral white base so InstancedMesh setColorAt tints the clay body naturally
  ctx.fillStyle = '#dcdcdc';
  ctx.fillRect(0, 0, w, h);

  // 6 authentic vertical casino edge-spot stripes (bright ivory + subtle dark flank)
  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    const x = Math.round((i / stripes) * w);
    ctx.fillStyle = '#262626';
    ctx.fillRect(x, 0, 2, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 2, 0, 12, h);
    ctx.fillStyle = '#262626';
    ctx.fillRect(x + 14, 0, 2, h);
  }

  // Subtle horizontal clay mold groove along top/bottom rim
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 0, w, 3);
  ctx.fillRect(0, h - 3, w, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * High-contrast casino clay chip top face with 6 outer edge spots & brushed cream inlay
 */
export function createChipTopTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#e6e6e6';
  ctx.fillRect(0, 0, size, size);

  // 6 bold outer edge spots matching side wall stripes
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillRect(-15, -cx, 30, 34);
    ctx.restore();
  }

  // Molded clay ring groove
  ctx.strokeStyle = 'rgba(15, 20, 28, 0.45)';
  ctx.lineWidth = 7;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.37, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Warm cream casino center inlay
  ctx.fillStyle = '#f5efe1';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9e7c38';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Inner rosette dot
  ctx.strokeStyle = 'rgba(20, 24, 34, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.17, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSeatPlaqueTexture(
  position: Position,
  label: string,
  stackBb: number,
  isHero: boolean,
  isActive: boolean,
  folded: boolean,
  styleTag?: string,
  actionText?: string,
  isWinner?: boolean,
  winnerLabel?: string,
  isAggressiveAction?: boolean,
  actionKind?: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all_in' | 'post_blind',
  isAllIn?: boolean,
  stackText?: string,
  revealedCards?: [Card, Card],
  fourColor = true,
  accentColor?: string,
  roleLabel?: string,
  isDealer = false,
  eliminated = false
): THREE.CanvasTexture {
  const scale = 1.5;
  const w = 512;
  const h = 224;
  const [canvas, ctx] = makeCanvas(Math.round(w * scale), Math.round(h * scale));
  ctx.scale(scale, scale);

  // Savile Salon obsidian-espresso card surface
  ctx.fillStyle = folded
    ? '#110D0B'
    : isWinner
      ? '#241B10'
      : isActive
        ? '#1F1915'
        : isHero
          ? '#1B1612'
          : '#161210';
  ctx.fillRect(0, 0, w, h);

  // Subtle top sheen gradient for depth
  const sheen = ctx.createLinearGradient(0, 0, 0, h);
  sheen.addColorStop(0, folded ? 'rgba(245,239,230,0.02)' : 'rgba(245,239,230,0.06)');
  sheen.addColorStop(0.45, 'rgba(245,239,230,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Crisp Champagne-Brass active/winner rim or sleek club hairline border
  ctx.strokeStyle = isWinner
    ? '#D9B36C'
    : isActive
      ? '#D9B36C'
      : isHero
        ? 'rgba(217, 179, 108, 0.55)'
        : folded
          ? 'rgba(184, 171, 160, 0.25)'
          : 'rgba(217, 179, 108, 0.24)';
  ctx.lineWidth = isActive || isWinner ? 12 : 7;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  // Inner soft hairline when active or winner
  if (isActive || isWinner) {
    ctx.strokeStyle = 'rgba(242, 196, 90, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 16, w - 32, h - 32);
  }

  // Top-left circular club avatar monogram badge (matching 2D seat accent colors)
  const avatarHex = folded ? '#475569' : isHero ? '#f2c45a' : (accentColor ?? '#38bdf8');
  const cx = 60;
  const cy = 58;
  const r = 34;

  ctx.save();
  ctx.fillStyle = folded ? 'rgba(71, 85, 105, 0.28)' : 'rgba(15, 23, 42, 0.9)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = avatarHex;
  ctx.lineWidth = 4;
  ctx.stroke();

  const initial = (label.trim().charAt(0) || position.charAt(0)).toUpperCase();
  ctx.fillStyle = folded ? '#94a3b8' : isHero ? '#f2c45a' : '#f8fafc';
  ctx.font = '800 32px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initial, cx, cy + 1);

  // Compact gold Dealer 'D' pip tucked at bottom-right of avatar ring
  if (isDealer) {
    ctx.fillStyle = '#f2c45a';
    ctx.beginPath();
    ctx.arc(cx + 24, cy + 24, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0b1220';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#111622';
    ctx.font = '900 18px Inter, system-ui, sans-serif';
    ctx.fillText('D', cx + 24, cy + 25);
  }
  ctx.restore();

  // Crisp mini-card badges in the open top-center slot when an opponent reveals their showdown hand
  const hasRevealedCards = !isHero && !folded && Boolean(revealedCards);
  if (hasRevealedCards && revealedCards) {
    revealedCards.forEach((rc, idx) => {
      const bx = 112 + idx * 62;
      const by = 20;
      const bw = 56;
      const bh = 76;
      ctx.save();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 8);
      ctx.fill();
      ctx.strokeStyle = isWinner ? '#f2c45a' : '#cbd5e1';
      ctx.lineWidth = isWinner ? 3.5 : 2;
      ctx.stroke();

      const cHex = suitHex(rc.suit, fourColor);
      const rTxt = rc.rank === 'T' ? '10' : rc.rank;
      ctx.fillStyle = cHex;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.save();
      ctx.translate(bx + bw / 2, by + 23);
      if (rc.rank === 'T') ctx.scale(0.72, 1);
      ctx.font = '800 32px "JetBrains Mono", monospace';
      ctx.fillText(rTxt, 0, 0);
      ctx.restore();

      drawVectorSuitPip(ctx, rc.suit, bx + bw / 2, by + 55, 13, cHex);
      ctx.restore();
    });
  }

  const nameLeftX = hasRevealedCards ? 248 : 112;
  const maxNameW = w - 24 - nameLeftX;

  // Player label (clean left-aligned beside avatar, matching 2D seat cards)
  const displayName = label.slice(0, 14);
  ctx.fillStyle = folded ? '#94a3b8' : '#f8fafc';
  let nameFontSize = 42;
  ctx.font = `700 ${nameFontSize}px Inter, system-ui, sans-serif`;
  while (nameFontSize > 26 && ctx.measureText(displayName).width > maxNameW) {
    nameFontSize -= 2;
    ctx.font = `700 ${nameFontSize}px Inter, system-ui, sans-serif`;
  }
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(displayName, nameLeftX, roleLabel || styleTag ? 18 : 34, maxNameW);

  // Optional friendly blind/role subtitle (e.g. Small Blind / 大盲) — never solver acronyms
  const subLabel = roleLabel || styleTag;
  if (subLabel) {
    const displaySub = subLabel.slice(0, 18);
    ctx.textAlign = 'left';
    ctx.fillStyle = folded ? '#64748b' : '#f2c45a';
    let subFontSize = 26;
    ctx.font = `600 ${subFontSize}px Inter, system-ui, sans-serif`;
    while (subFontSize > 18 && ctx.measureText(displaySub).width > maxNameW) {
      subFontSize -= 2;
      ctx.font = `600 ${subFontSize}px Inter, system-ui, sans-serif`;
    }
    ctx.fillText(displaySub, nameLeftX, 68, maxNameW);
  }

  // Subtle horizontal divider separating identity from live stack/action
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(24, 114);
  ctx.lineTo(w - 24, 114);
  ctx.stroke();

  // Measure bottom-right live action tag or winner badge first so stack text never collides with it
  const badgeText = isWinner
    ? (winnerLabel ?? 'WINNER').slice(0, 20)
    : actionText
      ? actionText.slice(0, 20)
      : '';
  let badgeLayout: {
    pillX: number;
    pillY: number;
    pillW: number;
    pillH: number;
    padX: number;
    maxTextW: number;
    fontSize: number;
  } | null = null;
  if (badgeText) {
    const maxTextW = 236;
    let fontSize = badgeText.length > 12 ? 28 : 34;
    ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
    while (fontSize > 20 && ctx.measureText(badgeText).width > maxTextW) {
      fontSize -= 2;
      ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
    }
    const textW = Math.min(maxTextW, ctx.measureText(badgeText).width);
    const padX = 18;
    const pillW = textW + padX * 2;
    const pillH = 56;
    const pillX = w - 24 - pillW;
    const pillY = 138;
    badgeLayout = { pillX, pillY, pillW, pillH, padX, maxTextW, fontSize };
  }

  // Bottom-left stack display (crisp gold/white tabular chips)
  const stackLabel = stackText ?? `${stackBb.toFixed(1)} bb`;
  const maxStackW = badgeLayout ? Math.max(176, badgeLayout.pillX - 24 - 14) : w - 48;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = folded ? '#94a3b8' : isHero ? '#f2c45a' : '#e2e8f0';
  let stackFontSize = 50;
  ctx.font = `800 ${stackFontSize}px "JetBrains Mono", monospace`;
  while (stackFontSize > 26 && ctx.measureText(stackLabel).width > maxStackW) {
    stackFontSize -= 2;
    ctx.font = `800 ${stackFontSize}px "JetBrains Mono", monospace`;
  }
  ctx.fillText(stackLabel, 24, 166, maxStackW);

  // Bottom-right live action pill or winner badge (TurnRiver Club palette)
  if (badgeText && badgeLayout) {
    const isCheck =
      actionKind === 'check' ||
      (!actionKind && (/check/i.test(badgeText) || badgeText.includes('过牌')));
    const isAllInBadge =
      Boolean(isAllIn) ||
      actionKind === 'all_in' ||
      (!actionKind && (/all-?in/i.test(badgeText) || badgeText.includes('全下')));
    const isAgg =
      actionKind === 'bet' ||
      actionKind === 'raise' ||
      (isAggressiveAction ??
        (badgeText.includes('Raise') ||
          badgeText.includes('Bet') ||
          badgeText.includes('加注') ||
          badgeText.includes('下注')));
    const { pillX, pillY, pillW, pillH, padX, maxTextW, fontSize } = badgeLayout;
    ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;

    ctx.fillStyle = isWinner
      ? 'rgba(242, 196, 90, 0.24)'
      : eliminated
        ? 'rgba(42, 18, 23, 0.94)'
        : folded
          ? 'rgba(148, 163, 184, 0.16)'
          : isAllInBadge || isAgg
            ? 'rgba(244, 63, 94, 0.24)'
            : isCheck
              ? 'rgba(242, 196, 90, 0.2)'
              : 'rgba(16, 185, 129, 0.2)';
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 28);
    ctx.fill();

    ctx.strokeStyle = isWinner
      ? 'rgba(242, 196, 90, 0.65)'
      : eliminated
        ? 'rgba(217, 66, 84, 0.6)'
        : folded
          ? 'rgba(148, 163, 184, 0.3)'
          : isAllInBadge || isAgg
            ? 'rgba(251, 113, 133, 0.55)'
            : isCheck
              ? 'rgba(242, 196, 90, 0.5)'
              : 'rgba(52, 211, 153, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isWinner
      ? '#f2c45a'
      : eliminated
        ? '#FDA4AF'
        : folded
          ? '#cbd5e1'
          : isAllInBadge || isAgg
            ? '#fda4af'
            : isCheck
              ? '#fde68a'
              : '#a7f3d0';
    ctx.fillText(badgeText, w - 24 - padX, 167, maxTextW);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const MAX_FELT_BADGE_CACHE = 120;
const feltBadgeCache = new Map<string, THREE.CanvasTexture>();

/**
 * Crisp obsidian-emerald pill with brass/ivory numerals for on-felt pot & bet amounts.
 * Cached by `variant:text` with LRU eviction; cached textures are shared (flagged via userData.sharedFeltBadge) and must not be disposed per-mesh.
 */
export function createFeltBadgeTexture(text: string, variant: 'pot' | 'bet'): THREE.CanvasTexture {
  const key = `${variant}:${text}`;
  const cached = feltBadgeCache.get(key);
  if (cached) {
    feltBadgeCache.delete(key);
    feltBadgeCache.set(key, cached);
    return cached;
  }

  const w = 320;
  const h = 112;
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const r = h / 2 - 6;
  const x0 = 6;
  const y0 = 6;
  const pw = w - 12;
  const ph = h - 12;
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0);
  ctx.lineTo(x0 + pw - r, y0);
  ctx.arc(x0 + pw - r, y0 + r, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(x0 + r, y0 + ph);
  ctx.arc(x0 + r, y0 + r, r, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.closePath();
  ctx.fillStyle = variant === 'pot' ? '#110D0B' : '#161210';
  ctx.fill();
  ctx.lineWidth = variant === 'pot' ? 6 : 4.5;
  ctx.strokeStyle = variant === 'pot' ? '#D9B36C' : 'rgba(217, 179, 108, 0.34)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = variant === 'pot' ? '#D9B36C' : '#F5EFE6';
  let fontSize = variant === 'pot' ? 50 : 54;
  ctx.font = `bold ${fontSize}px "JetBrains Mono", monospace`;
  while (fontSize > 24 && ctx.measureText(text).width > w - 56) {
    fontSize -= 2;
    ctx.font = `bold ${fontSize}px "JetBrains Mono", monospace`;
  }
  ctx.fillText(text, w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.userData.sharedFeltBadge = true;
  feltBadgeCache.set(key, tex);
  while (feltBadgeCache.size > MAX_FELT_BADGE_CACHE) {
    const oldestKey = feltBadgeCache.keys().next().value;
    if (oldestKey === undefined) break;
    feltBadgeCache.get(oldestKey)?.dispose();
    feltBadgeCache.delete(oldestKey);
  }
  return tex;
}

export function disposeFeltBadgeTextures() {
  for (const tex of feltBadgeCache.values()) tex.dispose();
  feltBadgeCache.clear();
}
