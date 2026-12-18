import type { ChipStackSpec } from './models';

export interface ChipDenomination {
  /** Nominal value in big blinds */
  bbValue: number;
  /** Paulson compression-clay base hex */
  colorHex: number;
  /** Human label for tests/debugging */
  label: string;
}

/**
 * High-stakes Savile Salon Paulson clay chip palette ordered highest to lowest:
 * - 50 BB: Champagne Gold
 * - 10 BB: Royal Plum
 * -  5 BB: Espresso Charcoal
 * -  1 BB: Club Emerald
 * - 0.5 BB: Oxblood Crimson
 */
export const SALON_CHIP_DENOMINATIONS: readonly ChipDenomination[] = [
  { bbValue: 50, colorHex: 0xd97706, label: 'gold-50' },
  { bbValue: 10, colorHex: 0x6d28d9, label: 'plum-10' },
  { bbValue: 5, colorHex: 0x1d2432, label: 'charcoal-5' },
  { bbValue: 1, colorHex: 0x0d7a55, label: 'emerald-1' },
  { bbValue: 0.5, colorHex: 0x991b1b, label: 'crimson-half' },
] as const;

export interface DenomPile {
  colorHex: number;
  chips: number;
  bbValue: number;
}

/**
 * Breaks a BB amount into visually authentic denomination piles for 3D felt stacks.
 * Returns [] when amountBb <= 0 so empty pots or busted stacks never render ghost chips.
 */
export function breakdownChipsByDenomination(
  amountBb: number,
  options?: { maxStacks?: number; maxChipsPerStack?: number; minTotalChips?: number }
): DenomPile[] {
  if (!Number.isFinite(amountBb) || amountBb <= 0.01) return [];

  const maxStacks = options?.maxStacks ?? 4;
  const maxChipsPerStack = options?.maxChipsPerStack ?? 9;
  const minTotalChips = options?.minTotalChips ?? 1;

  // Work in half-BB integer units to avoid floating-point drift (0.5bb = 1 unit)
  let remainingHalfBb = Math.max(1, Math.round(amountBb * 2));
  const rawPiles: DenomPile[] = [];

  for (const denom of SALON_CHIP_DENOMINATIONS) {
    const unitHalfBb = Math.round(denom.bbValue * 2);
    if (remainingHalfBb < unitHalfBb) continue;
    const count = Math.floor(remainingHalfBb / unitHalfBb);
    if (count > 0) {
      rawPiles.push({
        colorHex: denom.colorHex,
        chips: Math.min(maxChipsPerStack, count),
        bbValue: denom.bbValue,
      });
      remainingHalfBb -= count * unitHalfBb;
    }
  }

  // Fallback for very small fractional amounts (e.g. 0.25bb ante)
  if (rawPiles.length === 0) {
    rawPiles.push({
      colorHex: SALON_CHIP_DENOMINATIONS[SALON_CHIP_DENOMINATIONS.length - 1].colorHex,
      chips: 1,
      bbValue: 0.5,
    });
  }

  // Keep the most prominent stacks within maxStacks budget
  const trimmed = rawPiles.slice(0, maxStacks);

  // If a healthy player stack (e.g. 100bb -> 2 gold chips) looks too sparse, split one high chip down
  let totalChips = trimmed.reduce((sum, p) => sum + p.chips, 0);
  if (totalChips < minTotalChips && trimmed.length === 1 && amountBb >= 5) {
    const top = trimmed[0];
    const nextDenom = SALON_CHIP_DENOMINATIONS.find((d) => d.bbValue < top.bbValue);
    if (nextDenom && maxStacks >= 2) {
      if (top.chips > 1) {
        top.chips -= 1;
        const splitCount = Math.min(maxChipsPerStack, Math.max(2, Math.round(top.bbValue / nextDenom.bbValue)));
        trimmed.push({
          colorHex: nextDenom.colorHex,
          chips: splitCount,
          bbValue: nextDenom.bbValue,
        });
      } else {
        // Replace single chip with multiple chips of lower denom so stack feels tangible
        const splitCount = Math.min(maxChipsPerStack, Math.max(minTotalChips, Math.round(amountBb / nextDenom.bbValue)));
        trimmed[0] = {
          colorHex: nextDenom.colorHex,
          chips: splitCount,
          bbValue: nextDenom.bbValue,
        };
      }
      totalChips = trimmed.reduce((sum, p) => sum + p.chips, 0);
    }
  }

  // Ensure exact floor on minTotalChips if requested
  if (totalChips < minTotalChips && trimmed.length > 0) {
    trimmed[0].chips = Math.min(maxChipsPerStack, trimmed[0].chips + (minTotalChips - totalChips));
  }

  return trimmed;
}

/**
 * Generates arranged 3D center-pot chip stacks with organic clustering around (centerX, centerZ).
 * Returns [] when potBb <= 0 (zero ghost chips on idle or cleared tables).
 */
export function buildCenterPotChipSpecs(
  potBb: number,
  centerX = 0,
  centerZ = -0.64
): ChipStackSpec[] {
  if (!Number.isFinite(potBb) || potBb <= 0.05) return [];

  const piles = breakdownChipsByDenomination(potBb, {
    maxStacks: 5,
    maxChipsPerStack: 10,
    minTotalChips: potBb >= 2 ? 3 : 1,
  });

  if (piles.length === 1) {
    return [{ x: centerX, z: centerZ, chips: piles[0].chips, colorHex: piles[0].colorHex }];
  }

  const radiusX = piles.length <= 2 ? 0.14 : 0.25;
  const radiusZ = piles.length <= 2 ? 0.06 : 0.13;

  return piles.map((pile, idx) => {
    const angle = (idx / piles.length) * Math.PI * 2 + 0.35;
    return {
      x: centerX + Math.cos(angle) * radiusX,
      z: centerZ + Math.sin(angle) * radiusZ,
      chips: pile.chips,
      colorHex: pile.colorHex,
    };
  });
}

/**
 * Generates realistic multi-denomination player chip stacks near a seat.
 */
export function buildSeatChipSpecs(
  stackBb: number,
  baseX: number,
  baseZ: number,
  stepX: number,
  stepZ: number
): ChipStackSpec[] {
  if (!Number.isFinite(stackBb) || stackBb <= 0.05) return [];

  const piles = breakdownChipsByDenomination(stackBb, {
    maxStacks: 3,
    maxChipsPerStack: 10,
    minTotalChips: stackBb >= 10 ? 4 : 2,
  });

  return piles.map((pile, idx) => {
    // Arrange up to 3 stacks in a neat casino cluster (front-left, front-right, slightly tucked back)
    const offsetMult = idx === 0 ? 0 : idx === 1 ? 1 : 0.5;
    const backOffset = idx === 2 ? -0.15 : 0;
    return {
      x: baseX + stepX * offsetMult,
      z: baseZ + stepZ * offsetMult + backOffset,
      chips: pile.chips,
      colorHex: pile.colorHex,
    };
  });
}

/**
 * Chooses primary chip clay color for a street bet amount.
 */
export function getBetChipColorHex(betBb: number): number {
  if (betBb >= 25) return 0xd97706; // Champagne Gold
  if (betBb >= 8) return 0x6d28d9; // Royal Plum
  if (betBb >= 3) return 0x1d2432; // Espresso Charcoal
  if (betBb >= 1) return 0x0d7a55; // Club Emerald
  return 0x991b1b; // Oxblood Crimson (small blind / fractional)
}
