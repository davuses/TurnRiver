import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  deconflictSeatHudPositions,
  projectSeatNdcToViewport,
  resolveSeatHudSafeBounds,
  type ProjectedSeatHudPos,
  type ViewportBounds,
} from './tableHudProjection';

const TARGET_VIEWPORTS = [
  { label: 'mobile', width: 390, height: 844 },
  { label: 'tablet', width: 768, height: 1024 },
  { label: 'desktop', width: 1280, height: 800 },
  { label: 'wide-desktop', width: 1440, height: 900 },
] as const;

function assertWithinSafeBounds(pos: ProjectedSeatHudPos, bounds: ViewportBounds, label: string) {
  assert.ok(
    pos.x >= bounds.safeX - 1e-6 && pos.x <= bounds.width - bounds.safeX + 1e-6,
    `${label}: seat ${pos.seatIndex} x=${pos.x} escaped [${bounds.safeX}, ${bounds.width - bounds.safeX}]`
  );
  assert.ok(
    pos.y >= bounds.safeTop - 1e-6 && pos.y <= bounds.height - bounds.safeBottom + 1e-6,
    `${label}: seat ${pos.seatIndex} y=${pos.y} escaped [${bounds.safeTop}, ${bounds.height - bounds.safeBottom}]`
  );
}

describe('Hybrid 3D HUD Projection — projectSeatNdcToViewport & Safe Bounds', () => {
  it('projects center NDC (0, 0, 0) to exact viewport center without clamping', () => {
    const bounds = resolveSeatHudSafeBounds(1280, 800);
    const projected = projectSeatNdcToViewport(
      { seatIndex: 1, ndcX: 0, ndcY: 0, ndcZ: 0, isHero: false },
      bounds
    );
    assert.equal(projected.seatIndex, 1);
    assert.equal(projected.visible, true);
    assert.equal(projected.clamped, false);
    assert.equal(projected.x, 640);
    assert.equal(projected.y, 400);
  });

  it('inverts Y from WebGL NDC (+1 top, -1 bottom) to screen pixels and clamps edges into safe bounds', () => {
    const bounds = resolveSeatHudSafeBounds(1280, 800);

    // Top-left edge NDC (-1, 1) -> raw (0, 0) -> clamped to (safeX, safeTop)
    const topLeft = projectSeatNdcToViewport(
      { seatIndex: 2, ndcX: -1, ndcY: 1, ndcZ: 0.25, isHero: false },
      bounds
    );
    assert.equal(topLeft.visible, true);
    assert.equal(topLeft.clamped, true);
    assert.equal(topLeft.x, bounds.safeX);
    assert.equal(topLeft.y, bounds.safeTop);

    // Bottom-right edge NDC (1, -1) -> raw (1280, 800) -> clamped to (width - safeX, height - safeBottom)
    const bottomRight = projectSeatNdcToViewport(
      { seatIndex: 3, ndcX: 1, ndcY: -1, ndcZ: 0.5, isHero: false },
      bounds
    );
    assert.equal(bottomRight.visible, true);
    assert.equal(bottomRight.clamped, true);
    assert.equal(bottomRight.x, bounds.width - bounds.safeX);
    assert.equal(bottomRight.y, bounds.height - bounds.safeBottom);

    // Slightly beyond screen edge stays visible and clamped
    const graceEdge = projectSeatNdcToViewport(
      { seatIndex: 4, ndcX: 1.35, ndcY: -1.2, ndcZ: 0.99, isHero: false },
      bounds
    );
    assert.equal(graceEdge.visible, true);
    assert.equal(graceEdge.clamped, true);
    assertWithinSafeBounds(graceEdge, bounds, 'grace-edge');
  });

  it('keeps portrait wide-NDC in-front opponent seats visible and clamped inside mobile safe bounds', () => {
    const mobileBounds = resolveSeatHudSafeBounds(390, 844);

    for (const [seatIndex, ndcX] of [
      [1, -1.65],
      [5, 1.65],
    ] as const) {
      const projected = projectSeatNdcToViewport(
        { seatIndex, ndcX, ndcY: -0.35, ndcZ: 0.42, isHero: false },
        mobileBounds
      );
      assert.equal(projected.visible, true, `seat ${seatIndex} (ndcX=${ndcX}) must remain visible`);
      assert.equal(projected.clamped, true, `seat ${seatIndex} (ndcX=${ndcX}) should clamp into safe bounds`);
      assertWithinSafeBounds(projected, mobileBounds, 'mobile-portrait-wide-ndc');
    }

    // All 5 opponent seats on 6-max portrait mobile stay visible and deconflict cleanly
    const rawSixMax = [
      { seatIndex: 1, ndcX: -1.65, ndcY: -0.35, ndcZ: 0.42, isHero: false },
      { seatIndex: 2, ndcX: -1.25, ndcY: 0.32, ndcZ: 0.55, isHero: false },
      { seatIndex: 3, ndcX: 0.0, ndcY: 0.52, ndcZ: 0.62, isHero: false },
      { seatIndex: 4, ndcX: 1.25, ndcY: 0.32, ndcZ: 0.55, isHero: false },
      { seatIndex: 5, ndcX: 1.65, ndcY: -0.35, ndcZ: 0.42, isHero: false },
    ].map((seat) => projectSeatNdcToViewport(seat, mobileBounds));

    assert.equal(rawSixMax.filter((p) => p.visible).length, 5);
    const resolved = deconflictSeatHudPositions(rawSixMax, 128, 66, {
      ...mobileBounds,
      safeX: 64,
    });
    assert.equal(resolved.filter((p) => p.visible).length, 5);
    for (const pos of resolved) {
      assertWithinSafeBounds(pos, { ...mobileBounds, safeX: 64 }, 'mobile-6max-resolved');
    }
    for (let i = 0; i < resolved.length; i++) {
      for (let j = i + 1; j < resolved.length; j++) {
        const dx = Math.abs(resolved[i].x - resolved[j].x);
        const dy = Math.abs(resolved[i].y - resolved[j].y);
        assert.ok(
          dx >= 127.5 || dy >= 65.5,
          `mobile 6-max seats ${resolved[i].seatIndex} & ${resolved[j].seatIndex} overlap (dx=${dx.toFixed(1)}, dy=${dy.toFixed(1)})`
        );
      }
    }
  });

  it('culls anchors behind camera, beyond clip depth, extreme off-screen, or non-finite', () => {
    const bounds = resolveSeatHudSafeBounds(1280, 800);

    const behindFar = projectSeatNdcToViewport(
      { seatIndex: 1, ndcX: 0, ndcY: 0, ndcZ: 1.01, isHero: false },
      bounds
    );
    assert.equal(behindFar.visible, false);

    const behindNear = projectSeatNdcToViewport(
      { seatIndex: 2, ndcX: 0, ndcY: 0, ndcZ: -1.05, isHero: false },
      bounds
    );
    assert.equal(behindNear.visible, false);

    const farLeft = projectSeatNdcToViewport(
      { seatIndex: 3, ndcX: -4.1, ndcY: 0, ndcZ: 0.2, isHero: false },
      bounds
    );
    assert.equal(farLeft.visible, false);

    const farTop = projectSeatNdcToViewport(
      { seatIndex: 4, ndcX: 0.1, ndcY: 4.2, ndcZ: 0.2, isHero: false },
      bounds
    );
    assert.equal(farTop.visible, false);

    const nanCoord = projectSeatNdcToViewport(
      { seatIndex: 5, ndcX: Number.NaN, ndcY: 0, ndcZ: 0, isHero: false },
      bounds
    );
    assert.equal(nanCoord.visible, false);
  });

  it('resolves valid safe bounds and clamps extreme seat projections on 390x844, 768x1024, 1280x800, and 1440x900', () => {
    const extremeInputs = [
      { seatIndex: 1, ndcX: -1.2, ndcY: 0.1, ndcZ: 0.3, isHero: false },
      { seatIndex: 2, ndcX: -0.9, ndcY: 1.1, ndcZ: 0.4, isHero: false },
      { seatIndex: 3, ndcX: 0, ndcY: 1.2, ndcZ: 0.5, isHero: false },
      { seatIndex: 4, ndcX: 0.9, ndcY: 1.1, ndcZ: 0.4, isHero: false },
      { seatIndex: 5, ndcX: 1.2, ndcY: -0.95, ndcZ: 0.3, isHero: false },
    ];

    for (const vp of TARGET_VIEWPORTS) {
      const bounds = resolveSeatHudSafeBounds(vp.width, vp.height);
      assert.equal(bounds.width, vp.width);
      assert.equal(bounds.height, vp.height);
      assert.ok(bounds.safeX > 0 && bounds.safeX * 2 < vp.width, `${vp.label}: invalid safeX`);
      assert.ok(
        bounds.safeTop > 0 && bounds.safeBottom > 0 && bounds.safeTop + bounds.safeBottom < vp.height,
        `${vp.label}: invalid vertical safe band`
      );

      for (const input of extremeInputs) {
        const pos = projectSeatNdcToViewport(input, bounds);
        assert.equal(pos.visible, true, `${vp.label}: seat ${input.seatIndex} should be visible`);
        assertWithinSafeBounds(pos, bounds, vp.label);
      }
    }
  });
});

describe('Hybrid 3D HUD Projection — deconflictSeatHudPositions', () => {
  it('leaves well-separated seats untouched and does not mutate input', () => {
    const bounds = resolveSeatHudSafeBounds(1280, 800);
    const input: ProjectedSeatHudPos[] = [
      { seatIndex: 1, x: 250, y: 220, visible: true, clamped: false },
      { seatIndex: 2, x: 640, y: 150, visible: true, clamped: false },
      { seatIndex: 3, x: 1030, y: 220, visible: true, clamped: false },
    ];
    const snapshot = input.map((p) => ({ ...p }));

    const output = deconflictSeatHudPositions(input, 150, 72, bounds);
    assert.deepEqual(input, snapshot);
    assert.deepEqual(output, snapshot);
  });

  it('separates overlapping and coincident seat plates while staying strictly inside safe bounds', () => {
    for (const vp of TARGET_VIEWPORTS) {
      const bounds = resolveSeatHudSafeBounds(vp.width, vp.height);
      const minGapX = vp.width < 640 ? 104 : 148;
      const minGapY = vp.width < 640 ? 58 : 70;

      // Coincident pair near center + edge-clamped overlapping pair
      const crowded: ProjectedSeatHudPos[] = [
        { seatIndex: 1, x: bounds.safeX, y: bounds.safeTop, visible: true, clamped: true },
        { seatIndex: 2, x: bounds.safeX + 4, y: bounds.safeTop + 2, visible: true, clamped: true },
        { seatIndex: 3, x: vp.width / 2, y: bounds.safeTop + 120, visible: true, clamped: false },
        { seatIndex: 4, x: vp.width / 2, y: bounds.safeTop + 120, visible: true, clamped: false },
        { seatIndex: 5, x: vp.width - bounds.safeX, y: bounds.safeTop + 40, visible: true, clamped: true },
      ];

      const resolved = deconflictSeatHudPositions(crowded, minGapX, minGapY, bounds);
      assert.equal(resolved.length, crowded.length);

      for (const pos of resolved) {
        assert.equal(pos.visible, true);
        assert.ok(Number.isFinite(pos.x) && Number.isFinite(pos.y));
        assertWithinSafeBounds(pos, bounds, vp.label);
      }

      // Every pair of visible seats must be separated by at least minGapX OR minGapY
      for (let i = 0; i < resolved.length; i++) {
        for (let j = i + 1; j < resolved.length; j++) {
          const dx = Math.abs(resolved[i].x - resolved[j].x);
          const dy = Math.abs(resolved[i].y - resolved[j].y);
          assert.ok(
            dx >= minGapX - 0.5 || dy >= minGapY - 0.5,
            `${vp.label}: seats ${resolved[i].seatIndex} & ${resolved[j].seatIndex} still overlap (dx=${dx.toFixed(1)}, dy=${dy.toFixed(1)}, minGap=${minGapX}x${minGapY})`
          );
        }
      }
    }
  });

  it('ignores invisible seats so culled seats never disturb visible plates', () => {
    const bounds = resolveSeatHudSafeBounds(1280, 800);
    const input: ProjectedSeatHudPos[] = [
      { seatIndex: 1, x: 500, y: 250, visible: true, clamped: false },
      { seatIndex: 2, x: 500, y: 250, visible: false, clamped: false },
    ];

    const output = deconflictSeatHudPositions(input, 150, 72, bounds);
    assert.deepEqual(output[0], input[0]);
    assert.deepEqual(output[1], input[1]);
  });
});
