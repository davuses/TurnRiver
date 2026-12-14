import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
  tolerancePx = 2
): boolean {
  return !(
    a.x + a.width <= b.x + tolerancePx ||
    b.x + b.width <= a.x + tolerancePx ||
    a.y + a.height <= b.y + tolerancePx ||
    b.y + b.height <= a.y + tolerancePx
  );
}

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe('TurnRiver Product & UX Eval Gates', () => {
  test('Gate 1: 1-click from cold Home to live 2D dealt hand, zero solver jargon, optional 3D toggle works', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // 5-Second Clarity: friendly hero, 3 clear mode cards, zero solver jargon
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Free poker. Your way.');
    const bodyText = await page.locator('body').innerText();
    expect(bodyText.toLowerCase()).not.toContain('reference frequencies');
    expect(bodyText.toLowerCase()).not.toContain('decision trees');
    expect(bodyText.toLowerCase()).not.toContain('transparent math');
    await assertNoHorizontalOverflow(page);

    // 1-Click to First Hand
    await page.getByTestId('home-play-solo').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.getByTestId('table-pot-pill')).toBeVisible();
    await expect(page.getByTestId('hero-seat-zone')).toBeVisible();
    await expect(page.getByTestId('table-action-dock')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Optional 3D toggle switches cleanly and back to 2D
    await page.getByTestId('toggle-view-3d').click();
    await expect(page.getByTestId('toggle-view-3d')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('toggle-view-2d').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();

    // Theater Mode expands full-viewport cleanly in 2D and 3D, with T / Esc shortcuts
    await page.getByTestId('toggle-theater-mode').click();
    await expect(page.getByTestId('play-theater-container')).toBeVisible();
    await expect(page.getByTestId('toggle-theater-mode')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.getByTestId('table-action-dock')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Switching to 3D inside Theater Mode keeps Theater active cleanly
    await page.getByTestId('toggle-view-3d').click();
    await expect(page.getByTestId('play-theater-container')).toBeVisible();
    await expect(page.getByTestId('toggle-view-3d')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('toggle-theater-mode')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('toggle-view-2d').click();

    // Pressing Escape exits Theater Mode cleanly, and T re-enters + exits
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('play-standard-container')).toBeVisible();
    await page.keyboard.press('t');
    await expect(page.getByTestId('play-theater-container')).toBeVisible();
    await page.keyboard.press('t');
    await expect(page.getByTestId('play-standard-container')).toBeVisible();

    // Table & Bot Settings dialog opens, applies custom 4-Max + 200 BB + Ante cleanly
    await page.getByTestId('open-table-settings').click();
    await expect(page.getByTestId('table-settings-dialog')).toBeVisible();
    await page.getByTestId('setting-seats-4').click();
    await page.getByTestId('setting-stack-200').click();
    await page.getByTestId('setting-ante-0.25').click();
    await page.getByTestId('table-settings-apply').click();
    await expect(page.getByTestId('table-settings-dialog')).not.toBeVisible();
    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(3);
    await expect(page.getByTestId('preset-select')).toHaveValue('__custom__');
    await expect(page.getByTestId('preset-select').locator('option[value="__custom__"]')).toContainText(
      'Custom 4-Seat Table'
    );

    // Reloading persists custom 4-Max table settings & synced Mode label
    await page.reload();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(3);
    await expect(page.getByTestId('preset-select')).toHaveValue('__custom__');

    // Selecting Classic 6-Seat Table from Mode select resets cleanly back to 6-Max
    await page.getByTestId('preset-select').selectOption('welcome_6max');
    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(5);
    await expect(page.getByTestId('preset-select')).toHaveValue('welcome_6max');

    expect(consoleErrors).toEqual([]);
  });

  test('Gate 2: Zero bounding-box overlap & >= 44px thumb-zone ergonomics on Desktop (1280x800), Tablet (768x1024), and Mobile (390x844)', async ({
    page,
  }) => {
    for (const vp of [
      { width: 1280, height: 800, label: 'desktop' },
      { width: 768, height: 1024, label: 'tablet' },
      { width: 390, height: 844, label: 'mobile' },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/?view=play');
      await expect(page.getByTestId('table-2d-stage')).toBeVisible();
      await assertNoHorizontalOverflow(page);

      // Wait until Hero's turn (or showdown) so opponents have bet / Folded pills rendered
      const foldBtn = page.getByTestId('action-fold');
      const callBtn = page.getByTestId('action-check-call');
      const raiseBtn = page.getByTestId('action-raise');
      const nextBtn = page.getByTestId('dock-next-hand');
      await expect(foldBtn.or(nextBtn)).toBeVisible({ timeout: 10_000 });

      // Verify Pot Pill and Board Cards do NOT overlap any Opponent Seat (including bet/Folded badges) or Hero Zone
      const potBox = await page.getByTestId('table-pot-pill').boundingBox();
      const boardBox = await page.getByTestId('table-board-cards').boundingBox();
      const heroBox = await page.getByTestId('hero-seat-zone').boundingBox();
      expect(potBox).not.toBeNull();
      expect(boardBox).not.toBeNull();
      expect(heroBox).not.toBeNull();

      if (potBox && heroBox) {
        expect(boxesOverlap(potBox, heroBox), `${vp.label}: pot overlaps hero`).toBe(false);
      }

      const oppCount = await page.locator('[data-testid^="opponent-seat-"]').count();
      expect(oppCount).toBeGreaterThanOrEqual(1);
      for (let i = 0; i < oppCount; i++) {
        const seatBox = await page
          .locator('[data-testid^="opponent-seat-"]')
          .nth(i)
          .boundingBox();
        if (seatBox && potBox) {
          expect(
            boxesOverlap(potBox, seatBox, 2),
            `${vp.label}: pot overlaps opponent seat ${i}`
          ).toBe(false);
        }
        if (seatBox && boardBox) {
          expect(
            boxesOverlap(boardBox, seatBox, 2),
            `${vp.label}: board cards overlap opponent seat ${i}`
          ).toBe(false);
        }
      }

      if (await foldBtn.isVisible()) {
        const fb = await foldBtn.boundingBox();
        const cb = await callBtn.boundingBox();
        expect(fb && fb.height >= 44, `${vp.label}: Fold button height < 44px`).toBe(true);
        expect(cb && cb.height >= 44, `${vp.label}: Check/Call button height < 44px`).toBe(true);
        if (fb && cb) {
          const gap = cb.x - (fb.x + fb.width);
          expect(gap, `${vp.label}: Button gap < 8px`).toBeGreaterThanOrEqual(8);
        }

        // On mobile, verify Raise drawer confirm button stays strictly above the fixed bottom nav
        if (vp.label === 'mobile' && (await raiseBtn.isVisible())) {
          await raiseBtn.click();
          const confirmBtn = page.getByTestId('confirm-raise-btn');
          await expect(confirmBtn).toBeVisible();
          const confirmBox = await confirmBtn.boundingBox();
          const mobileNavBox = await page
            .getByRole('navigation', { name: /Mobile navigation/i })
            .boundingBox();
          expect(confirmBox).not.toBeNull();
          expect(mobileNavBox).not.toBeNull();
          if (confirmBox && mobileNavBox) {
            expect(
              confirmBox.y + confirmBox.height,
              'mobile: confirm raise button overlaps or hides behind bottom nav'
            ).toBeLessThanOrEqual(mobileNavBox.y + 1);
          }
        }
      }
    }
  });

  test('Gate 3: 5 Guided Hands live strip + Explain modal + 30s Puzzles solve loop', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Launch 5 Guided Hands in 1 click
    await page.getByTestId('home-guided-hands').click();
    await expect(page.getByTestId('guided-hands-strip')).toBeVisible();
    await expect(page.getByTestId('guided-hands-strip')).toContainText('1/5');

    // Open Explain modal safely
    await page.getByTestId('guided-explain-btn').click();
    await expect(page.getByRole('button', { name: /Back to this hand/i })).toBeVisible();
    await page.getByRole('button', { name: /Back to this hand/i }).click();

    // Navigate to Puzzles & solve a puzzle
    await page.goto('/?view=puzzles');
    await expect(page.getByTestId('puzzle-stage-card')).toBeVisible();
    await page.locator('[data-testid^="puzzle-opt-"]').first().click();
    await expect(page.getByTestId('puzzle-feedback')).toBeVisible();
    await page.getByTestId('puzzle-next-btn').click();
  });

  test('Gate 4: Play with Friends room host flow, invite-first landing & reload resilience', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=friends');
    await page.getByTestId('friends-create-btn').click();
    await expect(page.getByTestId('active-room-code')).toContainText(/^TR-[A-Z0-9]{4}$/);
    await expect(page.getByTestId('copy-invite-btn')).toBeVisible();

    await page.getByTestId('friends-start-deal-btn').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.getByTestId('table-pot-pill')).toBeVisible();

    // Invite link (?room=TR-4K9M) on mobile puts Join Table ABOVE Create Private Table
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?room=TR-4K9M');
    const joinBox = await page.getByTestId('friends-join-btn').boundingBox();
    const createBox = await page.getByTestId('friends-create-btn').boundingBox();
    expect(joinBox && createBox && joinBox.y < createBox.y).toBe(true);

    // Reload resilience on deep link (?view=play&guided=1)
    await page.goto('/?view=play&guided=1');
    await expect(page.getByTestId('guided-hands-strip')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.getByTestId('guided-hands-strip')).toBeVisible();
  });

  test('Gate 5: zh-CN bilingual parity + WCAG 2.2 AA accessibility across all views', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    for (const path of ['/', '/?view=play', '/?view=friends', '/?view=puzzles', '/?view=learn']) {
      await page.goto(path);
      await assertNoHorizontalOverflow(page);
      const axe = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(axe.violations, `Axe violations on ${path}`).toEqual([]);
    }

    // Switch to zh-CN on mobile 390x844 and check zero overflow across views
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?lang=zh-CN');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('自由德州');
    await assertNoHorizontalOverflow(page);

    for (const path of [
      '/?lang=zh-CN&view=play',
      '/?lang=zh-CN&view=friends',
      '/?lang=zh-CN&view=puzzles',
      '/?lang=zh-CN&view=learn',
    ]) {
      await page.goto(path);
      await assertNoHorizontalOverflow(page);
    }
  });
});
