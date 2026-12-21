import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CARD_BASE_HEIGHT,
  CARD_BEVEL_SIZE,
  FELT_Y,
  computeTiltedCardCenterY,
} from './models';

/**
 * World-space Y coordinate of a local point (0, localY, localZ) after rotating
 * around the +X axis by tiltX and translating by centerY.
 * For Three.js right-handed rotation around +X: y' = y * cos(t) - z * sin(t).
 */
function rotatedWorldY(centerY: number, localY: number, localZ: number, tiltX: number): number {
  return centerY + localY * Math.cos(tiltX) - localZ * Math.sin(tiltX);
}

describe('3D card felt clearance (computeTiltedCardCenterY)', () => {
  const scenarios = [
    { name: 'normal community card', scale: 1.08, tiltX: 0.05, clearanceY: 0.004 },
    { name: 'winning community card', scale: 1.08, tiltX: 0.14, clearanceY: 0.022 },
    { name: 'showdown opponent revealed card (flat)', scale: 1.08, tiltX: 0, clearanceY: 0.005 },
    { name: 'showdown opponent winning card (tilted)', scale: 1.08, tiltX: 0.1, clearanceY: 0.014 },
    { name: 'hero hole card (normal)', scale: 1.18, tiltX: 0.24, clearanceY: 0.024 },
    { name: 'hero hole card (winning)', scale: 1.18, tiltX: 0.34, clearanceY: 0.024 },
  ];

  for (const s of scenarios) {
    it(`keeps ${s.name} body, topFace, and shadow strictly above FELT_Y`, () => {
      const centerY = computeTiltedCardCenterY(s.scale, s.tiltX, s.clearanceY);
      const halfBodyH = (CARD_BASE_HEIGHT * s.scale) / 2 + CARD_BEVEL_SIZE;
      const halfFaceH = (CARD_BASE_HEIGHT * s.scale * 0.992) / 2;
      const halfShadowH = (CARD_BASE_HEIGHT * s.scale * 1.24) / 2;

      const bodyBottomY = rotatedWorldY(centerY, 0, halfBodyH, s.tiltX);
      const topFaceBottomY = rotatedWorldY(centerY, 0.0085 + 0.0031, halfFaceH, s.tiltX);
      const shadowBottomY = rotatedWorldY(centerY, 0.002, halfShadowH, s.tiltX);

      assert.ok(
        bodyBottomY > FELT_Y,
        `${s.name}: card body bottom ${bodyBottomY.toFixed(5)} <= FELT_Y ${FELT_Y}`
      );
      assert.ok(
        topFaceBottomY > FELT_Y,
        `${s.name}: topFace bottom ${topFaceBottomY.toFixed(5)} <= FELT_Y ${FELT_Y}`
      );
      assert.ok(
        shadowBottomY > FELT_Y,
        `${s.name}: shadow plane bottom ${shadowBottomY.toFixed(5)} <= FELT_Y ${FELT_Y}`
      );
    });
  }
});
