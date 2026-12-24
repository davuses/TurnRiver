import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const DEVICE_VIEWPORTS = [
  { label: 'desktop', width: 1280, height: 800 },
  { label: 'wide-desktop', width: 1440, height: 900 },
  { label: 'tablet', width: 768, height: 1024 },
  { label: 'mobile', width: 390, height: 844 },
] as const;

function boxesOverlap(a: Rect, b: Rect, tolerancePx = 2): boolean {
  return !(
    a.x + a.width <= b.x + tolerancePx ||
    b.x + b.width <= a.x + tolerancePx ||
    a.y + a.height <= b.y + tolerancePx ||
    b.y + b.height <= a.y + tolerancePx
  );
}

async function assertNoHorizontalOverflow(page: Page, context: string) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    scrollWidth,
    `${context}: horizontal overflow (${scrollWidth} > ${clientWidth})`
  ).toBeLessThanOrEqual(clientWidth + 1);
}

async function assertNoVerticalScroll(page: Page, context: string) {
  const { scrollHeight, clientHeight } = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
  }));
  expect(
    scrollHeight,
    `${context}: vertical scroll detected (${scrollHeight} > ${clientHeight})`
  ).toBeLessThanOrEqual(clientHeight + 2);
}

function getCheckOrCallLocator(page: Page): Locator {
  return page
    .getByTestId('action-check-call')
    .or(page.getByTestId('action-check'))
    .or(page.getByTestId('action-call'));
}

async function waitForHeroTurn(page: Page, maxDeals = 8): Promise<void> {
  const foldBtn = page.getByTestId('action-fold');
  const checkCallBtn = getCheckOrCallLocator(page);
  const nextHandBtn = page.getByTestId('dock-next-hand');

  for (let attempt = 0; attempt < maxDeals; attempt++) {
    await expect(foldBtn.or(checkCallBtn).or(nextHandBtn).first()).toBeVisible({ timeout: 12_000 });
    if (await foldBtn.or(checkCallBtn).first().isVisible()) {
      return;
    }
    if (await nextHandBtn.isVisible()) {
      await nextHandBtn.click();
    }
  }
  await expect(foldBtn.or(checkCallBtn).first()).toBeVisible({ timeout: 12_000 });
}

async function assertZeroCriticalOrSeriousAxe(page: Page, context: string) {
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const severe = axe.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious'
  );
  expect(severe, `${context}: critical/serious WCAG 2.2 AA violations`).toEqual([]);
}

test.describe('TurnRiver Savile Salon Overhaul — Multi-Device & 2D/3D Eval Suite', () => {
  test('Gate A: Full-viewport table by default across Desktop, Wide Desktop, Tablet & Mobile', async ({
    page,
  }) => {
    for (const vp of DEVICE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.getByTestId('home-play-solo').click();
      await expect(page.getByTestId('table-2d-stage')).toBeVisible();

      // Main app header is hidden on the active full-viewport table
      await expect(page.locator('header')).toBeHidden();

      // Zero vertical page scroll and zero horizontal overflow
      await assertNoVerticalScroll(page, `${vp.label} 2D table`);
      await assertNoHorizontalOverflow(page, `${vp.label} 2D table`);

      // Felt stage occupies the primary viewport area
      const stageBox = await page.getByTestId('table-2d-stage').boundingBox();
      expect(stageBox, `${vp.label}: missing table-2d-stage box`).not.toBeNull();
      if (stageBox) {
        expect(stageBox.width, `${vp.label}: stage width too narrow`).toBeGreaterThanOrEqual(
          vp.width * 0.75
        );
        expect(stageBox.height, `${vp.label}: stage height too short`).toBeGreaterThanOrEqual(
          vp.height * 0.45
        );
      }

      // Floating corner pills are visible, >= 40px tap targets, and non-overlapping
      const floatingHeader = page.getByTestId('table-floating-header');
      const switcherBtn = page.getByTestId('table-switcher-trigger');
      const view2dBtn = page.getByTestId('toggle-view-2d');
      const view3dBtn = page.getByTestId('toggle-view-3d');
      const settingsBtn = page.getByTestId('open-table-settings');

      await expect(floatingHeader).toBeVisible();
      const interactiveControls: Array<{ name: string; locator: Locator }> = [
        { name: 'table-switcher-trigger', locator: switcherBtn },
        { name: 'toggle-view-2d', locator: view2dBtn },
        { name: 'toggle-view-3d', locator: view3dBtn },
        { name: 'open-table-settings', locator: settingsBtn },
      ];

      // Wait for web fonts to settle before measuring simultaneous control geometry
      await page.evaluate(() => document.fonts.ready);

      const controlBoxes: Array<{ name: string; box: Rect }> = [];
      for (const ctrl of interactiveControls) {
        await expect(ctrl.locator, `${vp.label}: ${ctrl.name} not visible`).toBeVisible();
        const box = await ctrl.locator.boundingBox();
        expect(box, `${vp.label}: ${ctrl.name} missing boundingBox`).not.toBeNull();
        if (box) {
          expect(
            box.height,
            `${vp.label}: ${ctrl.name} height ${box.height}px < 40px`
          ).toBeGreaterThanOrEqual(40);
          expect(
            box.width,
            `${vp.label}: ${ctrl.name} width ${box.width}px < 40px`
          ).toBeGreaterThanOrEqual(40);
          controlBoxes.push({ name: ctrl.name, box });
        }
      }

      for (let i = 0; i < controlBoxes.length; i++) {
        for (let j = i + 1; j < controlBoxes.length; j++) {
          expect(
            boxesOverlap(controlBoxes[i].box, controlBoxes[j].box, 1),
            `${vp.label}: ${controlBoxes[i].name} overlaps ${controlBoxes[j].name}`
          ).toBe(false);
        }
      }
    }
  });

  test('Gate B: Table Switcher Sheet replaces native <select> bars for venue & game mode switching', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=play');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();

    // Zero native <select> bars on the live table HUD
    await expect(page.locator('select')).toHaveCount(0);

    // Open Table Switcher Sheet
    await page.getByTestId('table-switcher-trigger').click();
    const sheet = page.getByTestId('table-switcher-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('select')).toHaveCount(0);

    // Switch venue to Tokyo Penthouse / Tokyo Lounge
    const tokyoOption = sheet
      .getByTestId('switcher-venue-tokyo')
      .or(sheet.getByRole('button', { name: /Tokyo|东京/i }))
      .first();
    await expect(tokyoOption).toBeVisible();
    await tokyoOption.click();
    await expect(page.getByTestId('table-switcher-trigger')).toContainText(/Tokyo|东京/i);

    // Re-open if clicking closed the sheet, then switch venue to Monte Carlo Salon
    if (!(await sheet.isVisible())) {
      await page.getByTestId('table-switcher-trigger').click();
      await expect(sheet).toBeVisible();
    }
    const monteCarloOption = sheet
      .getByTestId('switcher-venue-montecarlo')
      .or(sheet.getByRole('button', { name: /Monte Carlo|蒙特卡洛/i }))
      .first();
    await expect(monteCarloOption).toBeVisible();
    await monteCarloOption.click();
    await expect(page.getByTestId('table-switcher-trigger')).toContainText(/Monte Carlo|蒙特卡洛/i);

    // Switch game mode to Heads-Up cleanly -> 1 opponent seat rendered
    if (!(await sheet.isVisible())) {
      await page.getByTestId('table-switcher-trigger').click();
      await expect(sheet).toBeVisible();
    }
    const headsUpOption = sheet
      .getByTestId('switcher-preset-heads_up')
      .or(sheet.getByRole('button', { name: /Heads-Up|单挑/i }))
      .first();
    await expect(headsUpOption).toBeVisible();
    await headsUpOption.click();

    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(1);
    await expect(page.locator('select')).toHaveCount(0);
  });

  test('Gate C: 3D Hybrid HUD Parity (Solo) — projected plates, zero overlap, Bot Bio, Camera popover & Showdown', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const viewportsToCheck = [
      { label: 'desktop', width: 1280, height: 800 },
      { label: 'tablet', width: 768, height: 1024 },
      { label: 'mobile', width: 390, height: 844 },
    ] as const;

    for (const vp of viewportsToCheck) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/?view=play&preset=welcome_6max');
      await expect(page.getByTestId('table-2d-stage')).toBeVisible();

      // Switch to 3D Hybrid view
      await page.getByTestId('toggle-view-3d').click();
      await expect(page.getByTestId('toggle-view-3d')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('threejs-poker-canvas')).toBeVisible({ timeout: 15_000 });

      // Zero legacy bottom 3D <select> bar
      await expect(page.locator('select')).toHaveCount(0);
      await assertNoHorizontalOverflow(page, `${vp.label} 3D Solo`);
      await assertNoVerticalScroll(page, `${vp.label} 3D Solo`);

      // Projected HTML opponent seat plates render crisply — ALL 5 opponents MUST be visible on 6-max across Desktop, Tablet & Mobile
      const projectedSeats = page.locator('[data-testid^="projected-seat-"]');
      await expect(projectedSeats).toHaveCount(5, { timeout: 10_000 });
      const seatCount = await projectedSeats.count();
      expect(seatCount, `${vp.label}: expected 5 projected opponent seats on welcome_6max`).toBe(5);

      const potBox = await page.getByTestId('table-pot-pill').boundingBox();
      const headerBox = await page.getByTestId('table-floating-header').boundingBox();
      const dockBox = await page.getByTestId('table-action-dock').boundingBox();
      expect(potBox, `${vp.label}: missing 3D table-pot-pill`).not.toBeNull();
      expect(headerBox, `${vp.label}: missing 3D table-floating-header`).not.toBeNull();
      expect(dockBox, `${vp.label}: missing 3D table-action-dock`).not.toBeNull();

      if (potBox && headerBox) {
        expect(
          boxesOverlap(potBox, headerBox, 2),
          `${vp.label}: 3D pot pill overlaps floating header`
        ).toBe(false);
      }
      if (potBox && dockBox) {
        expect(
          boxesOverlap(potBox, dockBox, 2),
          `${vp.label}: 3D pot pill overlaps action dock`
        ).toBe(false);
      }

      const seatBoxes: Rect[] = [];
      let visibleSeatCount = 0;
      for (let i = 0; i < seatCount; i++) {
        const seat = projectedSeats.nth(i);
        await expect(seat, `${vp.label}: projected seat ${i} should be visible`).toBeVisible();
        const opacity = await seat.evaluate((el) => parseFloat(getComputedStyle(el).opacity));
        expect(
          opacity,
          `${vp.label}: projected seat ${i} hidden via opacity=${opacity}`
        ).toBeGreaterThan(0.5);
        const box = await seat.boundingBox();
        expect(box, `${vp.label}: projected seat ${i} missing boundingBox`).not.toBeNull();
        if (!box) continue;
        visibleSeatCount++;
        seatBoxes.push(box);

        if (potBox) {
          expect(
            boxesOverlap(box, potBox, 2),
            `${vp.label}: projected seat ${i} overlaps pot pill`
          ).toBe(false);
        }
        if (headerBox) {
          expect(
            boxesOverlap(box, headerBox, 2),
            `${vp.label}: projected seat ${i} overlaps floating header`
          ).toBe(false);
        }
        if (dockBox) {
          expect(
            boxesOverlap(box, dockBox, 2),
            `${vp.label}: projected seat ${i} overlaps action dock`
          ).toBe(false);
        }
      }
      expect(
        visibleSeatCount,
        `${vp.label}: all 5 projected opponent seats must be visible on welcome_6max`
      ).toBe(5);

      for (let i = 0; i < seatBoxes.length; i++) {
        for (let j = i + 1; j < seatBoxes.length; j++) {
          expect(
            boxesOverlap(seatBoxes[i], seatBoxes[j], 2),
            `${vp.label}: projected seat ${i} overlaps projected seat ${j}`
          ).toBe(false);
        }
      }

      // Reset back to 2D so the next viewport iteration starts cleanly in 2D
      await page.getByTestId('toggle-view-2d').click();
      await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    }

    // Desktop 3D interactive parity: Bot Bio dialog, Camera popover, Live Hero strength & Showdown banner
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=play&preset=heads_up');
    await page.getByTestId('toggle-view-3d').click();
    await expect(page.getByTestId('threejs-poker-canvas')).toBeVisible({ timeout: 15_000 });

    // Click projected 3D opponent seat -> opens Bot Bio dialog
    const firstOpponentSeat = page.locator('[data-testid^="projected-seat-"]').first();
    await expect(firstOpponentSeat).toBeVisible({ timeout: 10_000 });
    await firstOpponentSeat.click();
    const botDialog = page.locator('dialog[open]').or(page.getByRole('dialog')).first();
    await expect(botDialog).toBeVisible();
    await botDialog.getByRole('button', { name: /Close|关闭/i }).click();
    await expect(botDialog).toBeHidden();

    // Open Camera popover & switch camera preset (verify zero button label truncation)
    const cameraTrigger = page.getByTestId('studio3d-camera-trigger');
    await expect(cameraTrigger).toBeVisible();
    await cameraTrigger.click();
    const cameraPopover = page.getByTestId('studio3d-camera-popover');
    await expect(cameraPopover).toBeVisible();
    const presetButtons = cameraPopover.getByRole('button');
    const popoverBtnCount = await presetButtons.count();
    expect(popoverBtnCount).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < popoverBtnCount; i++) {
      const btn = presetButtons.nth(i);
      const clipped = await btn.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      expect(clipped, `Desktop 3D camera popover button #${i} text clipped`).toBe(false);
    }
    await presetButtons.nth(1).click();
    await expect(page.getByTestId('threejs-poker-canvas')).toBeVisible();

    // Verify Hero hand strength pill/label renders in 3D
    const heroStrength = page
      .getByTestId('hero-hand-strength')
      .or(page.getByTestId('hero-seat-zone'));
    await expect(heroStrength.first()).toBeVisible();

    // Fold (or reach showdown) in Heads-Up 3D -> Showdown winner banner works cleanly without overlapping HUD or pot
    await waitForHeroTurn(page);
    const foldBtn = page.getByTestId('action-fold');
    if (await foldBtn.isVisible()) {
      await foldBtn.click();
    }
    const winnerBanner = page.getByTestId('table-winner-banner');
    await expect(winnerBanner).toBeVisible({ timeout: 12_000 });
    await expect(page.getByTestId('dock-next-hand')).toBeVisible({ timeout: 12_000 });

    const bannerBox = await winnerBanner.boundingBox();
    const showdownPotBox = await page.getByTestId('table-pot-pill').boundingBox();
    const showdownHeroBox = await page.getByTestId('hero-seat-zone').boundingBox();
    const showdownDockBox = await page.getByTestId('table-action-dock').boundingBox();
    const showdownHeaderBox = await page.getByTestId('table-floating-header').boundingBox();
    expect(bannerBox).not.toBeNull();
    if (bannerBox) {
      if (showdownPotBox) {
        expect(boxesOverlap(bannerBox, showdownPotBox, 2), '3D winner banner overlaps pot pill').toBe(false);
      }
      if (showdownHeroBox) {
        expect(boxesOverlap(bannerBox, showdownHeroBox, 2), '3D winner banner overlaps hero strip').toBe(false);
      }
      if (showdownDockBox) {
        expect(boxesOverlap(bannerBox, showdownDockBox, 2), '3D winner banner overlaps action dock').toBe(false);
      }
      if (showdownHeaderBox) {
        expect(boxesOverlap(bannerBox, showdownHeaderBox, 2), '3D winner banner overlaps floating header').toBe(false);
      }
    }
  });

  test('Gate D: Friends 3D Parity — full-viewport table, 2D/3D toggles & zero overlap', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=friends');
    await page.getByTestId('friends-create-btn').click();
    await expect(page.getByTestId('active-room-code')).toContainText(/^TR-[A-Z0-9]{4}$/);
    await page.getByTestId('friends-start-deal-btn').click();

    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.locator('header')).toBeHidden();
    await assertNoHorizontalOverflow(page, 'Friends 2D');
    await assertNoVerticalScroll(page, 'Friends 2D');

    // Toggle to 3D in Friends table
    await page.getByTestId('toggle-view-3d').click();
    await expect(page.getByTestId('toggle-view-3d')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('threejs-poker-canvas')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('select')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Friends 3D');

    const potBox = await page.getByTestId('table-pot-pill').boundingBox();
    const dockBox = await page.getByTestId('table-action-dock').boundingBox();
    expect(potBox && dockBox).toBeTruthy();
    if (potBox && dockBox) {
      expect(boxesOverlap(potBox, dockBox, 2), 'Friends 3D: pot overlaps dock').toBe(false);
    }

    const projectedSeats = page.locator('[data-testid^="projected-seat-"]');
    const count = await projectedSeats.count();
    for (let i = 0; i < count; i++) {
      const box = await projectedSeats.nth(i).boundingBox();
      if (box && potBox) {
        expect(boxesOverlap(box, potBox, 2), `Friends 3D: seat ${i} overlaps pot`).toBe(false);
      }
      if (box && dockBox) {
        expect(boxesOverlap(box, dockBox, 2), `Friends 3D: seat ${i} overlaps dock`).toBe(false);
      }
    }

    // Toggle back to 2D cleanly
    await page.getByTestId('toggle-view-2d').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
  });

  test('Gate E: WCAG 2.2 AA zero critical/serious violations across all 7 surfaces in EN and zh-CN', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 800 });

    for (const lang of ['en', 'zh-CN'] as const) {
      const q = (view?: string) => (view ? `/?lang=${lang}&view=${view}` : `/?lang=${lang}`);

      // 1. Lobby
      await page.goto(q());
      await assertZeroCriticalOrSeriousAxe(page, `Lobby (${lang})`);

      // 2. 2D Table
      await page.goto(q('play'));
      await expect(page.getByTestId('table-2d-stage')).toBeVisible();
      await assertZeroCriticalOrSeriousAxe(page, `2D Table (${lang})`);

      // 3. 3D Table
      await page.getByTestId('toggle-view-3d').click();
      await expect(page.getByTestId('threejs-poker-canvas')).toBeVisible({ timeout: 15_000 });
      await assertZeroCriticalOrSeriousAxe(page, `3D Table (${lang})`);

      // Reset back to 2D before navigating to Friends Table so Friends starts in 2D cleanly
      await page.getByTestId('toggle-view-2d').click();
      await expect(page.getByTestId('table-2d-stage')).toBeVisible();

      // 4. Friends Table (active dealt table — 2D and 3D)
      await page.goto(q('friends'));
      await page.getByTestId('friends-create-btn').click();
      await page.getByTestId('friends-start-deal-btn').click();
      await expect(page.getByTestId('table-2d-stage')).toBeVisible();
      await assertZeroCriticalOrSeriousAxe(page, `Friends Table 2D (${lang})`);

      await page.getByTestId('toggle-view-3d').click();
      await expect(page.getByTestId('threejs-poker-canvas')).toBeVisible({ timeout: 15_000 });
      await assertZeroCriticalOrSeriousAxe(page, `Friends Table 3D (${lang})`);

      await page.getByTestId('toggle-view-2d').click();
      await expect(page.getByTestId('table-2d-stage')).toBeVisible();

      // 5. Puzzles
      await page.goto(q('puzzles'));
      await expect(page.getByTestId('puzzle-stage-card')).toBeVisible();
      await assertZeroCriticalOrSeriousAxe(page, `Puzzles (${lang})`);

      // 6. Learn
      await page.goto(q('learn'));
      await assertZeroCriticalOrSeriousAxe(page, `Learn (${lang})`);

      // 7. My Game
      await page.goto(q('mygame'));
      await assertZeroCriticalOrSeriousAxe(page, `My Game (${lang})`);
    }
  });

  test('Gate F: Thumb-Zone & Usability Ergonomics — >= 44px dock targets & zero horizontal overflow', async ({
    page,
  }) => {
    for (const vp of DEVICE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/?view=play&preset=heads_up');
      await expect(page.getByTestId('table-2d-stage')).toBeVisible();
      await assertNoHorizontalOverflow(page, `${vp.label} ergonomics`);

      await waitForHeroTurn(page);

      const foldBtn = page.getByTestId('action-fold');
      const checkCallBtn = getCheckOrCallLocator(page);
      const raiseBtn = page.getByTestId('action-raise');

      const primaryButtons: Array<{ name: string; locator: Locator }> = [
        { name: 'action-fold', locator: foldBtn },
        { name: 'action-check/call', locator: checkCallBtn },
        { name: 'action-raise', locator: raiseBtn },
      ];

      for (const btn of primaryButtons) {
        if (!(await btn.locator.isVisible())) continue;
        const box = await btn.locator.boundingBox();
        expect(box, `${vp.label}: ${btn.name} missing box`).not.toBeNull();
        if (box) {
          expect(
            box.height,
            `${vp.label}: ${btn.name} height ${box.height}px < 44px`
          ).toBeGreaterThanOrEqual(44);
          expect(
            box.y + box.height,
            `${vp.label}: ${btn.name} clipped below viewport`
          ).toBeLessThanOrEqual(vp.height + 1);
        }
      }

      // Open Raise sizing drawer and check confirm-raise-btn >= 44px & zero horizontal overflow
      if (await raiseBtn.isVisible()) {
        await raiseBtn.click();
        const confirmBtn = page.getByTestId('confirm-raise-btn');
        await expect(confirmBtn).toBeVisible();
        await assertNoHorizontalOverflow(page, `${vp.label} raise drawer`);

        const confirmBox = await confirmBtn.boundingBox();
        expect(confirmBox, `${vp.label}: confirm-raise-btn missing box`).not.toBeNull();
        if (confirmBox) {
          expect(
            confirmBox.height,
            `${vp.label}: confirm-raise-btn height ${confirmBox.height}px < 44px`
          ).toBeGreaterThanOrEqual(44);
          expect(
            confirmBox.y + confirmBox.height,
            `${vp.label}: confirm-raise-btn clipped below viewport`
          ).toBeLessThanOrEqual(vp.height + 1);
        }
      }
    }
  });
});
