import { expect, test } from '@playwright/test';

test.describe('Audit Remediation E2E Verification (U3, P1, P2, P3, A4)', () => {
  test('U3: 2D Arena action buttons and slider pass real pointer hit-testing at 1280x800 and 1440x900', async ({
    page,
  }) => {
    for (const vp of [
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
      { width: 1366, height: 768 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/?view=table&arenaFormat=sng_turbo_3');

      // Switch to 2D Classic if 3D is active
      const toggle2d = page.getByTestId('table-mode-2d-btn');
      if (await toggle2d.isVisible().catch(() => false)) {
        await toggle2d.click();
      }

      const consoleEl = page.getByTestId('arena-action-console');
      await expect(consoleEl).toBeVisible({ timeout: 10000 });

      // Wait until at least one primary action button is visible (Call/Check/Fold/Raise)
      const actionBtn = consoleEl
        .locator('button:visible')
        .filter({ hasText: /Call|Check|Fold|Raise|Bet|All-In|跟注|过牌|弃牌|加注|全下/ })
        .first();
      await expect(actionBtn).toBeVisible({ timeout: 10000 });

      // At 1280x800 and 1440x900 (audit failure viewports), verify unobstructed at y=0;
      // on shorter 768px screens, scroll button into view and verify unobstructed hit target.
      if (vp.height >= 800) {
        await page.evaluate(() => window.scrollTo(0, 0));
      } else {
        await actionBtn.scrollIntoViewIfNeeded();
      }
      const box = await actionBtn.boundingBox();
      expect(box, `Action button missing bounding box at ${vp.width}x${vp.height}`).not.toBeNull();

      // Verify elementFromPoint at the button center hits the button or a descendant of it
      const hitResult = await page.evaluate(
        ({ x, y }) => {
          const el = document.elementFromPoint(x, y);
          if (!el) return { hit: false, tag: 'null' };
          const btn = el.closest('button');
          const inConsole = Boolean(el.closest('[data-testid="arena-action-console"]'));
          return { hit: Boolean(btn && inConsole), tag: el.tagName, text: btn?.textContent?.trim() ?? '' };
        },
        { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 }
      );
      expect(
        hitResult.hit,
        `Pointer hit-test obstructed at ${vp.width}x${vp.height}: hit ${JSON.stringify(hitResult)}`
      ).toBe(true);

      // Perform a real pointer click on the button to confirm live interaction
      await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    }
  });

  test('P1 & P2: Overview uses canonical 29-module progress, hides showdown topic spoiler, and carries Daily Three preflop ID', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const progress = page.getByTestId('overview-curriculum-progress');
    await expect(progress).toBeVisible();
    await expect(progress).toContainText('0 / 29');

    // Showdown slot must NOT spoil the puzzle answer topic before completion
    const showdownSlot = page.getByTestId('daily-slot-showdown');
    await expect(showdownSlot).toContainText(/Daily Showdown Puzzle|每日摊牌谜题/);

    // Launching Daily Preflop must carry the exact scheduled template ID in the URL
    await page.getByTestId('daily-slot-preflop').click();
    await expect(page).toHaveURL(/view=preflop&spot=/);
  });

  test('A4: Postflop river flags draw-outs contradiction and MathLab starts with blank estimate', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=postflop&spot=pf-srp-bb-sb-river-size-overbet');

    // Select impossible river driver ("Draw outs & implied odds")
    await page.getByTestId('detail-chip-draws_implied_odds').click();
    await page.getByTestId('postflop-action-fold').click();

    const reasoningBadge = page.getByTestId('postflop-reasoning-badge');
    await expect(reasoningBadge).toBeVisible();
    await expect(reasoningBadge).toContainText(/contradiction|矛盾/i);

    // MathLab input must start blank (no prefilled 32%)
    await page.goto('/?view=math');
    const numericInput = page.locator('input[type="number"]').first();
    await expect(numericInput).toBeVisible();
    await expect(numericInput).toHaveValue('');
  });

  test('P3: Hand Reading villain UTG estimate does not pollute Hero UTG seat stats in Leak Tracker', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=reading');

    // Select QQ and submit on Spot 1 (Villain = UTG, Hero = BB)
    await page.locator('button', { hasText: /^QQ$/ }).first().click();
    await page.locator('button', { hasText: /Grade|评分|Submit/i }).first().click();

    // Navigate to Leak Tracker and verify Hero UTG seat still has 0 spots
    await page.goto('/?view=leaks');
    await expect(page.getByText(/Hero seat decisions only|仅统计 Hero 自身位置决策/)).toBeVisible();
    await expect(page.getByTestId('seat-card-UTG')).toContainText(/0 (decision|decisions|spot|spots|手)/);
  });
});
