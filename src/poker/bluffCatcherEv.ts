import type { Card } from './types';
import type { LocalizedText } from './fundamentalsLessons';

export interface BluffCatcherSpot {
  potBb: number;
  heroCards: [Card, Card];
  board: [Card, Card, Card, Card, Card];
  betOptionsBb: readonly number[];
}

export const RIVER_BLUFF_CATCHER_SPOT: BluffCatcherSpot = {
  potBb: 20,
  heroCards: [
    { rank: 'K', suit: 's' },
    { rank: 'Q', suit: 's' },
  ],
  board: [
    { rank: 'K', suit: 'h' },
    { rank: '9', suit: 'd' },
    { rank: '6', suit: 'c' },
    { rank: '4', suit: 's' },
    { rank: '2', suit: 'h' },
  ],
  betOptionsBb: [10, 20],
};

export interface BluffSharePreset {
  id: string;
  bluffSharePct: number;
  label: LocalizedText;
}

export const BLUFF_SHARE_PRESETS: BluffSharePreset[] = [
  {
    id: 'nit',
    bluffSharePct: 15,
    label: { en: 'Tight Nit (15%)', 'zh-CN': '紧弱 Nit (15%)' },
  },
  {
    id: 'tight',
    bluffSharePct: 25,
    label: { en: 'Cautious (25%)', 'zh-CN': '偏紧 (25%)' },
  },
  {
    id: 'balanced',
    bluffSharePct: 33.3,
    label: { en: 'Balanced (33.3%)', 'zh-CN': '均衡 (33.3%)' },
  },
  {
    id: 'lag',
    bluffSharePct: 45,
    label: { en: 'Aggro LAG (45%)', 'zh-CN': '松凶 LAG (45%)' },
  },
  {
    id: 'maniac',
    bluffSharePct: 60,
    label: { en: 'Maniac (60%)', 'zh-CN': '激进 Maniac (60%)' },
  },
];

export interface BluffCatcherEvResult {
  potBb: number;
  betBb: number;
  betPotPct: number;
  bluffSharePct: number;
  valueSharePct: number;
  potBeforeCallBb: number;
  finalPotBb: number;
  breakEvenPct: number;
  winAmountBb: number;
  loseAmountBb: number;
  evCallBb: number;
  evFoldBb: number;
  verdict: 'call' | 'fold' | 'indifferent';
}

/**
 * Pure expected value calculation for calling a polarized river bet with a pure bluff-catcher
 * (beats 100% of Villain's bluffs, loses to 100% of Villain's value hands).
 *
 * EV(Call) = p_bluff * (Pot + Bet) - (1 - p_bluff) * Bet
 * EV(Fold) = 0
 * Break-Even p* = Bet / (Pot + 2 * Bet)
 */
export function computeRiverBluffCatcherEv(
  potBb: number,
  betBb: number,
  bluffSharePct: number
): BluffCatcherEvResult {
  const clampedBluffPct = Math.max(0, Math.min(100, bluffSharePct));
  const pBluff = clampedBluffPct / 100;
  const pValue = 1 - pBluff;
  const potBeforeCallBb = potBb + betBb;
  const finalPotBb = potBb + 2 * betBb;
  const breakEvenPct = finalPotBb > 0 ? (betBb / finalPotBb) * 100 : 0;
  const winAmountBb = potBeforeCallBb;
  const loseAmountBb = betBb;
  const rawEv = pBluff * winAmountBb - pValue * loseAmountBb;
  const evCallBb = Math.abs(rawEv) < 0.05 ? 0 : Math.round(rawEv * 10) / 10;

  let verdict: 'call' | 'fold' | 'indifferent' = 'indifferent';
  if (evCallBb > 0) verdict = 'call';
  else if (evCallBb < 0) verdict = 'fold';

  return {
    potBb,
    betBb,
    betPotPct: potBb > 0 ? Math.round((betBb / potBb) * 100) : 0,
    bluffSharePct: Math.round(clampedBluffPct * 10) / 10,
    valueSharePct: Math.round(pValue * 1000) / 10,
    potBeforeCallBb,
    finalPotBb,
    breakEvenPct: Math.round(breakEvenPct * 10) / 10,
    winAmountBb,
    loseAmountBb,
    evCallBb,
    evFoldBb: 0,
    verdict,
  };
}
