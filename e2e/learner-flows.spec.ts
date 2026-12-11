import { test, expect, type Page } from '@playwright/test';

async function selectModule(page: Page, moduleId: string, isMobile: boolean) {
  if (isMobile) {
    const mobileBtn = page
      .locator('button')
      .filter({ hasText: new RegExp(`^${moduleId}\\s*·`) })
      .first();
    await mobileBtn.click();
  } else {
    await page.getByTestId(`module-rail-${moduleId}`).click();
  }
  await expect(page.locator('h2')).toBeVisible();
  // Wait for lazy-loaded module content to finish rendering
  await expect(page.getByText(`Loading ${moduleId} lesson content`)).toHaveCount(0);
}

test.describe('TST-14: E2E Learner Flows (Desktop 1280x800 & Mobile 320x640)', () => {
  test('desktop learner flow: onboarding, guided hand, unseen odds drill, reload persistence, and replay', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=learn');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // 1. Complete onboarding choice (Start from Zero) on R01-intro
    const startBtn = page.getByRole('button', { name: 'Start from Zero' });
    await expect(startBtn).toBeVisible();
    await startBtn.click();
    await expect(startBtn).toHaveCount(0);

    // Wait for R01-intro lazy chunk to render
    await expect(page.getByText('Predict Before Reveal')).toBeVisible();

    // Complete Predict Before Reveal
    const predictSection = page.getByTestId('predict-before-reveal');
    await predictSection.locator('button').first().click();
    await expect(predictSection.getByRole('status')).toBeVisible();

    // Answer first exact assessment item on R01-intro
    const firstItem = page.locator('[data-testid^="m1-item-"]').first();
    await expect(firstItem).toBeVisible();
    await firstItem.locator('button:not(:has-text("Hint"))').first().click();
    await expect(firstItem.getByRole('status')).toBeVisible();

    // 2. Finish a guided hand interaction on F04 (GuidedTableActorWidget)
    await selectModule(page, 'F04', false);
    await expect(page.getByRole('heading', { level: 2, name: /Table, Seats & Positions/i })).toBeVisible();
    // Wait for lazy GuidedTableActorWidget to mount
    await expect(page.getByText('Loading interactive lab')).toHaveCount(0);

    // 3. Solve an unseen odds drill on M05 (Pot Odds & Terminal Call Price)
    await selectModule(page, 'M05', false);
    await expect(page.getByRole('heading', { level: 2, name: /Pot Odds & Terminal Call Price/i })).toBeVisible();
    await expect(page.getByText('Loading interactive lab')).toHaveCount(0);

    const m05Item = page.locator('[data-testid^="m1-item-"]').first();
    await expect(m05Item).toBeVisible();
    await m05Item.locator('button:not(:has-text("Hint"))').first().click();
    await expect(m05Item.getByRole('status')).toBeVisible();

    // 4. Reload and resume progress from localStorage v2
    await page.reload();
    await expect(page.getByRole('heading', { level: 2, name: /Pot Odds & Terminal Call Price/i })).toBeVisible();
    // Onboarding banner must remain dismissed after reload
    await expect(page.getByRole('button', { name: 'Start from Zero' })).toHaveCount(0);
    // R01-intro should still show "In Progress" in the rail
    const r01RailBtn = page.getByTestId('module-rail-R01-intro');
    await expect(r01RailBtn).toContainText('In Progress');

    // 5. Review a hand in replay (A03 Deep Hand Review + OHH v1.4.9 inspector)
    await selectModule(page, 'A03', false);
    await expect(page.getByRole('heading', { level: 2, name: /Deep Hand Review/i })).toBeVisible();
    await expect(page.getByText('Loading interactive lab')).toHaveCount(0);
    await expect(page.getByText(/OHH/i).first()).toBeVisible();

    // 6. Verify S03 Preflop Decisions includes the 6-max 100bb Preflop Chart
    await selectModule(page, 'S03', false);
    await expect(page.getByRole('heading', { level: 2, name: /Preflop Decisions/i })).toBeVisible();
    await expect(page.getByText('Loading interactive lab')).toHaveCount(0);
    await expect(page.getByText(/UTG/).first()).toBeVisible();

    // 7. Verify Preflop Lab Chart Browser mode opens directly without requiring a drill answer
    await page.goto('/?view=preflop');
    await page.getByTestId('preflop-mode-charts').click();
    await expect(page.getByTestId('preflop-chart-browser')).toBeVisible();
    await expect(page.getByTestId('preflop-chart-browser')).toContainText('AA');
    await expect(page.getByTestId('preflop-chart-browser')).toContainText('AKs');

    // 8. Verify Escape toggles (enters and exits) Theater Mode in AI Play Table
    await page.goto('/?view=table');
    await expect(page.getByTestId('arena-analytics-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('theater-hud-drawer')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('arena-analytics-panel')).toBeVisible();

    expect(errors, `Unexpected browser errors:\n${errors.join('\n')}`).toEqual([]);
  });

  test('mobile 320px learner flow: onboarding, module switching, zero horizontal overflow', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/?view=learn');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    await page.getByRole('button', { name: 'Start from Zero' }).click();
    await expect(page.getByText('Predict Before Reveal')).toBeVisible();

    for (const modId of ['R01-intro', 'F04', 'M05', 'S02', 'A02', 'A03'] as const) {
      await selectModule(page, modId, true);
      await expect(page.getByText('Loading interactive lab')).toHaveCount(0);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(
        overflow.scrollWidth,
        `Horizontal overflow on 320px viewport for module ${modId}: scrollWidth=${overflow.scrollWidth} > clientWidth=${overflow.clientWidth}`
      ).toBeLessThanOrEqual(overflow.clientWidth + 1);
    }

    expect(errors, `Unexpected browser errors:\n${errors.join('\n')}`).toEqual([]);
  });

  test('mobile arena standard mode: status strip and table height stay locked when hand-strength pill toggles', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?view=table');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // Wait for Hero's hand-strength pill to be visible on an active hand
    const statusStrip = page.getByTestId('arena-status-strip');
    const strengthPill = page.getByTestId('hero-hand-strength');
    const heroDock = page.getByTestId('mobile-hero-dock');
    await expect(statusStrip).toBeVisible();
    await expect(strengthPill).toBeVisible();
    await expect(heroDock).toBeVisible();

    // Dismiss rookie guide banner if present so both measurements share identical above-table chrome
    const skipTipsBtn = page.getByRole('button', { name: 'Skip tips' });
    if (await skipTipsBtn.isVisible()) {
      await skipTipsBtn.click();
    }

    const withPill = await Promise.all([
      statusStrip.boundingBox(),
      heroDock.boundingBox(),
    ]);
    expect(withPill[0]).not.toBeNull();
    expect(withPill[1]).not.toBeNull();

    // Wait for Hero's turn and fold so hero-hand-strength unmounts
    const foldBtn = page.getByTestId('hero-fold-btn');
    await expect(foldBtn).toBeVisible({ timeout: 15000 });
    await foldBtn.click();
    const confirmFreeFold = page.getByTestId('confirm-free-fold-btn');
    if (await confirmFreeFold.isVisible({ timeout: 300 }).catch(() => false)) {
      await confirmFreeFold.click();
    }
    await expect(strengthPill).toHaveCount(0);

    const withoutPill = await Promise.all([
      statusStrip.boundingBox(),
      heroDock.boundingBox(),
    ]);
    expect(withoutPill[0]).not.toBeNull();
    expect(withoutPill[1]).not.toBeNull();

    // Status strip height and relative vertical offset from status strip to Hero dock must not drift
    const deltaWithPill = withPill[1]!.y - withPill[0]!.y;
    const deltaWithoutPill = withoutPill[1]!.y - withoutPill[0]!.y;
    expect(Math.abs(withPill[0]!.height - withoutPill[0]!.height)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(deltaWithPill - deltaWithoutPill)).toBeLessThanOrEqual(0.5);

    expect(errors, `Unexpected browser errors:\n${errors.join('\n')}`).toEqual([]);
  });

  test('mobile arena: Row 2 2D/3D toggle never clips, decoupled sheets & Theater mode work cleanly', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?view=table');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByTestId('arena-standard-container')).toBeVisible();

    // 1. Open Match Setup sheet, switch to Opponents & AI tab, select Pro Adaptive, and apply
    await page.getByTestId('open-arena-setup').click();
    const matchDialog = page.locator('dialog[open]').first();
    await expect(matchDialog).toBeVisible();
    await matchDialog.getByRole('tab', { name: /Opponents/i }).click();
    await matchDialog.getByRole('button', { name: /Pro Adaptive/i }).click();
    await matchDialog.getByRole('button', { name: /Apply/i }).click();
    await expect(matchDialog).toHaveCount(0);

    // 2. Verify 2D / 3D toggle stays completely inside the 390px viewport even with Pro Adaptive active
    const btn3d = page.getByTestId('play-view-3d');
    await expect(btn3d).toBeVisible();
    const box3d = await btn3d.boundingBox();
    expect(box3d).not.toBeNull();
    expect(box3d!.x + box3d!.width).toBeLessThanOrEqual(390);

    // Also verify 320px narrow phone keeps 3D toggle inside viewport
    await page.setViewportSize({ width: 320, height: 640 });
    const box3dNarrow = await btn3d.boundingBox();
    expect(box3dNarrow).not.toBeNull();
    expect(box3dNarrow!.x + box3dNarrow!.width).toBeLessThanOrEqual(320);

    // 3. Open Preferences sheet (live toggles) and close cleanly
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('open-arena-prefs').click();
    const prefsDialog = page.locator('dialog[open]').first();
    await expect(prefsDialog).toBeVisible();
    await prefsDialog.getByRole('button', { name: /Close|Done/i }).first().click();
    await expect(prefsDialog).toHaveCount(0);

    // 4. Enter and exit Theater mode on mobile; Exit button must stay pinned inside viewport
    await page.getByTestId('enter-theater-btn').click();
    await expect(page.getByTestId('arena-theater-container')).toBeVisible();
    const exitTheaterBtn = page.getByTestId('exit-theater-btn');
    await expect(exitTheaterBtn).toBeVisible();
    const exitBox = await exitTheaterBtn.boundingBox();
    expect(exitBox).not.toBeNull();
    expect(exitBox!.x + exitBox!.width).toBeLessThanOrEqual(390);
    await exitTheaterBtn.click();
    await expect(page.getByTestId('arena-standard-container')).toBeVisible();

    expect(errors, `Unexpected browser errors:\n${errors.join('\n')}`).toEqual([]);
  });
});
