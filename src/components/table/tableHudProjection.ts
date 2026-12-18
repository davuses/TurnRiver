/**
 * Hybrid 3D WebGL + Projected HTML HUD Projection Utilities
 *
 * Projects 3D seat anchor NDC coordinates into viewport pixel coordinates,
 * culls behind-camera / off-screen anchors, clamps plates into device-tuned
 * safe zones (clearing floating corner pills & bottom Action Dock), and gently
 * deconflicts crowded seat plates without leaving safe bounds.
 */

export interface SeatProjectionInput {
  seatIndex: number;
  ndcX: number;
  ndcY: number;
  ndcZ: number;
  isHero: boolean;
}

export interface ViewportBounds {
  width: number;
  height: number;
  safeTop: number;
  safeBottom: number;
  safeX: number;
}

export interface ProjectedSeatHudPos {
  seatIndex: number;
  x: number;
  y: number;
  visible: boolean;
  clamped: boolean;
}

const OFF_SCREEN_NDC_LIMIT = 4.0;
const CLAMP_EPSILON = 1e-6;

function clampValue(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getEffectiveClampingLimits(bounds: ViewportBounds): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  const safeWidth = Math.max(0, bounds.width);
  const safeHeight = Math.max(0, bounds.height);

  let minX = Math.max(0, bounds.safeX);
  let maxX = safeWidth - minX;
  if (minX > maxX) {
    const midX = safeWidth / 2;
    minX = midX;
    maxX = midX;
  }

  let minY = Math.max(0, bounds.safeTop);
  let maxY = safeHeight - Math.max(0, bounds.safeBottom);
  if (minY > maxY) {
    const midY = safeHeight / 2;
    minY = midY;
    maxY = midY;
  }

  return { minX, maxX, minY, maxY };
}

/**
 * Resolves device-tuned safe margins so projected HTML seat plates never clip
 * viewport edges or collide with floating top corner pills or the bottom Action Dock.
 */
export function resolveSeatHudSafeBounds(width: number, height: number): ViewportBounds {
  const safeWidth = Math.max(0, width);
  const safeHeight = Math.max(0, height);

  let safeX: number;
  let safeTop: number;
  let safeBottom: number;

  if (safeWidth < 640) {
    // Mobile (< 640px), e.g. 390x844
    safeX = Math.min(72, Math.round(safeWidth * 0.19));
    safeTop = Math.min(96, Math.round(safeHeight * 0.12));
    safeBottom = Math.min(230, Math.round(safeHeight * 0.28));
  } else if (safeWidth < 1024) {
    // Tablet (640-1023px), e.g. 768x1024
    safeX = Math.min(96, Math.round(safeWidth * 0.13));
    safeTop = Math.min(104, Math.round(safeHeight * 0.11));
    safeBottom = Math.min(236, Math.round(safeHeight * 0.24));
  } else {
    // Desktop (>= 1024px), e.g. 1280x800, 1440x900
    safeX = Math.min(112, Math.round(safeWidth * 0.09));
    safeTop = Math.min(100, Math.round(safeHeight * 0.13));
    safeBottom = Math.min(210, Math.round(safeHeight * 0.27));
  }

  // Guarantee a usable interior band even on very cramped/short viewports
  const maxAllowedSafeX = Math.floor(safeWidth * 0.42);
  safeX = Math.min(safeX, maxAllowedSafeX);

  const totalVertical = safeTop + safeBottom;
  const maxAllowedVertical = Math.floor(safeHeight * 0.8);
  if (totalVertical > maxAllowedVertical && totalVertical > 0) {
    const scale = maxAllowedVertical / totalVertical;
    safeTop = Math.floor(safeTop * scale);
    safeBottom = Math.floor(safeBottom * scale);
  }

  return {
    width: safeWidth,
    height: safeHeight,
    safeTop,
    safeBottom,
    safeX,
  };
}

/**
 * Converts a WebGL NDC coordinate ([-1, 1]) into clamped viewport pixel
 * coordinates for a projected HTML seat plate.
 */
export function projectSeatNdcToViewport(
  input: SeatProjectionInput,
  bounds: ViewportBounds
): ProjectedSeatHudPos {
  const { seatIndex, ndcX, ndcY, ndcZ } = input;

  const isFiniteCoords =
    Number.isFinite(ndcX) &&
    Number.isFinite(ndcY) &&
    Number.isFinite(ndcZ) &&
    Number.isFinite(bounds.width) &&
    Number.isFinite(bounds.height);

  if (!isFiniteCoords || bounds.width <= 0 || bounds.height <= 0) {
    return { seatIndex, x: 0, y: 0, visible: false, clamped: false };
  }

  const rawX = (ndcX * 0.5 + 0.5) * bounds.width;
  const rawY = (-ndcY * 0.5 + 0.5) * bounds.height;

  const behindCamera = ndcZ > 1 || ndcZ < -1;
  const wayOffScreen =
    Math.abs(ndcX) > OFF_SCREEN_NDC_LIMIT || Math.abs(ndcY) > OFF_SCREEN_NDC_LIMIT;

  if (behindCamera || wayOffScreen) {
    return {
      seatIndex,
      x: rawX,
      y: rawY,
      visible: false,
      clamped: false,
    };
  }

  const { minX, maxX, minY, maxY } = getEffectiveClampingLimits(bounds);
  const clampedX = clampValue(rawX, minX, maxX);
  const clampedY = clampValue(rawY, minY, maxY);
  const clamped =
    Math.abs(clampedX - rawX) > CLAMP_EPSILON || Math.abs(clampedY - rawY) > CLAMP_EPSILON;

  return {
    seatIndex,
    x: clampedX,
    y: clampedY,
    visible: true,
    clamped,
  };
}

/**
 * Gently separates any two visible seat plates whose centers are closer than
 * both `minGapX` horizontally and `minGapY` vertically, while staying strictly
 * inside safe viewport bounds. Does not mutate the input array or elements.
 */
export function deconflictSeatHudPositions(
  positions: ProjectedSeatHudPos[],
  minGapX: number,
  minGapY: number,
  bounds: ViewportBounds
): ProjectedSeatHudPos[] {
  const result: ProjectedSeatHudPos[] = positions.map((p) => ({ ...p }));
  const gapX = Math.max(0, minGapX);
  const gapY = Math.max(0, minGapY);

  if (result.length < 2 || (gapX === 0 && gapY === 0)) {
    return result;
  }

  const { minX, maxX, minY, maxY } = getEffectiveClampingLimits(bounds);

  // First ensure every visible plate starts inside the safe bounds
  for (const pos of result) {
    if (!pos.visible) continue;
    const cx = clampValue(pos.x, minX, maxX);
    const cy = clampValue(pos.y, minY, maxY);
    if (Math.abs(cx - pos.x) > CLAMP_EPSILON || Math.abs(cy - pos.y) > CLAMP_EPSILON) {
      pos.x = cx;
      pos.y = cy;
      pos.clamped = true;
    }
  }

  const visibleIndices = result
    .map((p, idx) => (p.visible ? idx : -1))
    .filter((idx) => idx >= 0);

  if (visibleIndices.length < 2) {
    return result;
  }

  const maxIterations = 24;
  const midX = (minX + maxX) / 2;

  for (let iter = 0; iter < maxIterations; iter++) {
    let movedAny = false;

    for (let aIdx = 0; aIdx < visibleIndices.length; aIdx++) {
      for (let bIdx = aIdx + 1; bIdx < visibleIndices.length; bIdx++) {
        const a = result[visibleIndices[aIdx]];
        const b = result[visibleIndices[bIdx]];

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const absDx = Math.abs(dx);
        const absDy = Math.abs(dy);

        const overlapX = gapX - absDx;
        const overlapY = gapY - absDy;

        if (overlapX <= CLAMP_EPSILON || overlapY <= CLAMP_EPSILON) {
          continue;
        }

        // Deterministic direction tie-breaking when two seats share an axis.
        // On vertical ties (e.g. multiple upper seats pushed to the same pot-exclusion edge),
        // arch the center-most seat upward to form a natural symmetric poker ring.
        const dirX = dx === 0 ? (a.seatIndex <= b.seatIndex ? 1 : -1) : Math.sign(dx);
        let dirY: number;
        if (Math.abs(dy) <= CLAMP_EPSILON) {
          const distA = Math.abs(a.x - midX);
          const distB = Math.abs(b.x - midX);
          if (Math.abs(distA - distB) > 1) {
            dirY = distB < distA ? -1 : 1;
          } else {
            dirY = a.seatIndex <= b.seatIndex ? 1 : -1;
          }
        } else {
          dirY = Math.sign(dy);
        }

        const normOverlapX = gapX > 0 ? overlapX / gapX : Infinity;
        const normOverlapY = gapY > 0 ? overlapY / gapY : Infinity;

        const applyAxisPush = (axis: 'x' | 'y', overlap: number, dir: number): boolean => {
          const half = overlap / 2 + 0.25;
          if (axis === 'x') {
            const targetA = a.x - dir * half;
            const targetB = b.x + dir * half;
            const nextA = clampValue(targetA, minX, maxX);
            const nextB = clampValue(targetB, minX, maxX);

            // If one hit a wall, transfer remaining separation to the other
            const actualSep = Math.abs(nextB - nextA);
            let finalA = nextA;
            let finalB = nextB;
            if (actualSep < gapX) {
              const deficit = gapX - actualSep + 0.25;
              if (Math.abs(nextA - targetA) > CLAMP_EPSILON) {
                finalB = clampValue(nextB + dir * deficit, minX, maxX);
              } else if (Math.abs(nextB - targetB) > CLAMP_EPSILON) {
                finalA = clampValue(nextA - dir * deficit, minX, maxX);
              }
            }

            const moved =
              Math.abs(finalA - a.x) > CLAMP_EPSILON || Math.abs(finalB - b.x) > CLAMP_EPSILON;
            if (Math.abs(finalA - targetA) > CLAMP_EPSILON) a.clamped = true;
            if (Math.abs(finalB - targetB) > CLAMP_EPSILON) b.clamped = true;
            a.x = finalA;
            b.x = finalB;
            return moved;
          }

          const targetA = a.y - dir * half;
          const targetB = b.y + dir * half;
          const nextA = clampValue(targetA, minY, maxY);
          const nextB = clampValue(targetB, minY, maxY);

          const actualSep = Math.abs(nextB - nextA);
          let finalA = nextA;
          let finalB = nextB;
          if (actualSep < gapY) {
            const deficit = gapY - actualSep + 0.25;
            if (Math.abs(nextA - targetA) > CLAMP_EPSILON) {
              finalB = clampValue(nextB + dir * deficit, minY, maxY);
            } else if (Math.abs(nextB - targetB) > CLAMP_EPSILON) {
              finalA = clampValue(nextA - dir * deficit, minY, maxY);
            }
          }

          const moved =
            Math.abs(finalA - a.y) > CLAMP_EPSILON || Math.abs(finalB - b.y) > CLAMP_EPSILON;
          if (Math.abs(finalA - targetA) > CLAMP_EPSILON) a.clamped = true;
          if (Math.abs(finalB - targetB) > CLAMP_EPSILON) b.clamped = true;
          a.y = finalA;
          b.y = finalB;
          return moved;
        };

        // After 6 horizontal passes, break 3-seat horizontal ping-pong cycles by separating vertically
        const primaryAxis: 'x' | 'y' =
          iter >= 6 ? 'y' : normOverlapX <= normOverlapY ? 'x' : 'y';
        const secondaryAxis: 'x' | 'y' = primaryAxis === 'x' ? 'y' : 'x';

        const movedPrimary = applyAxisPush(
          primaryAxis,
          primaryAxis === 'x' ? overlapX : overlapY,
          primaryAxis === 'x' ? dirX : dirY
        );

        // If primary axis was blocked by viewport bounds and boxes still overlap, push along secondary axis
        const stillOverlaps =
          Math.abs(b.x - a.x) < gapX - CLAMP_EPSILON &&
          Math.abs(b.y - a.y) < gapY - CLAMP_EPSILON;

        let movedSecondary = false;
        if (stillOverlaps) {
          movedSecondary = applyAxisPush(
            secondaryAxis,
            secondaryAxis === 'x' ? gapX - Math.abs(b.x - a.x) : gapY - Math.abs(b.y - a.y),
            secondaryAxis === 'x' ? dirX : dirY
          );
        }

        if (movedPrimary || movedSecondary) {
          movedAny = true;
        }
      }
    }

    if (!movedAny) {
      break;
    }
  }

  return result;
}
