import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function openModule(page: Page, moduleId: string, isMobile: boolean) {
  if (isMobile) {
    await page
      .locator('button')
      .filter({ hasText: new RegExp(`^${moduleId}\\s*·`) })
      .first()
      .click();
  } else {
    await page.getByTestId(`module-rail-${moduleId}`).click();
  }
  await expect(page.getByText(`Loading ${moduleId} lesson content`)).toHaveCount(0);
  await expect(page.getByText('Loading interactive lab')).toHaveCount(0);
}

test.describe('TST-15: Automated WCAG 2.2 AA Accessibility Audit', () => {
  test('axe-core WCAG 2.2 AA scan across core & elective modules has 0 critical/serious violations', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=learn');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    await page.getByRole('button', { name: 'Start from Zero' }).click();

    const auditedModules = ['R01-intro', 'F03', 'F04', 'M05', 'S02', 'A02', 'A03'];
    for (const modId of auditedModules) {
      await openModule(page, modId, false);
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      const severe = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(
        severe,
        `axe-core critical/serious violations on ${modId}:\n${JSON.stringify(
          severe.map((v) => ({
            id: v.id,
            impact: v.impact,
            help: v.help,
            nodes: v.nodes.slice(0, 3).map((n) => ({
              target: n.target,
              failureSummary: n.failureSummary,
            })),
          })),
          null,
          2
        )}`
      ).toEqual([]);
    }
  });

  test('pointer target sizing (>=24x24px all interactive controls, >=44x44px primary actions)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=learn');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // Check primary onboarding buttons are >= 44px tall
    const startZeroBox = await page.getByRole('button', { name: 'Start from Zero' }).boundingBox();
    expect(startZeroBox).not.toBeNull();
    expect(startZeroBox!.height).toBeGreaterThanOrEqual(44);
    expect(startZeroBox!.width).toBeGreaterThanOrEqual(44);

    await page.getByRole('button', { name: 'Start from Zero' }).click();
    await expect(page.getByText('Loading R01-intro lesson content')).toHaveCount(0);

    // Check all visible interactive controls inside <main> meet WCAG 2.5.8 AA (>=24x24 CSS px)
    const undersized = await page.evaluate(() => {
      const main = document.querySelector('main') ?? document.body;
      const controls = Array.from(
        main.querySelectorAll<HTMLElement>('button, a[href], input:not([type="hidden"]), select')
      );
      const bad: Array<{ tag: string; text: string; width: number; height: number }> = [];
      for (const el of controls) {
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.width < 23.5 || rect.height < 23.5) {
          bad.push({
            tag: el.tagName,
            text: (el.textContent ?? el.getAttribute('aria-label') ?? '').trim().slice(0, 40),
            width: Math.round(rect.width * 10) / 10,
            height: Math.round(rect.height * 10) / 10,
          });
        }
      }
      return bad;
    });

    expect(undersized, `Controls smaller than 24x24px:\n${JSON.stringify(undersized, null, 2)}`).toEqual([]);
  });

  test('roving tabindex keyboard traversal on S02 13x13 RangePainterWidget grid', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=learn');
    await openModule(page, 'S02', false);

    const grid = page.getByRole('grid');
    await expect(grid).toBeVisible();

    // Initially exactly one gridcell has tabindex="0"
    const activeCells = grid.locator('[role="gridcell"][tabindex="0"]');
    await expect(activeCells).toHaveCount(1);

    const firstCell = activeCells.first();
    const initialLabel = await firstCell.getAttribute('aria-label');
    await firstCell.focus();
    await expect(firstCell).toBeFocused();

    // ArrowRight moves focus to the next cell in row 0
    await page.keyboard.press('ArrowRight');
    const afterRight = grid.locator('[role="gridcell"][tabindex="0"]').first();
    await expect(afterRight).toBeFocused();
    const rightLabel = await afterRight.getAttribute('aria-label');
    expect(rightLabel).not.toEqual(initialLabel);

    // ArrowDown moves focus down to row 1
    await page.keyboard.press('ArrowDown');
    const afterDown = grid.locator('[role="gridcell"][tabindex="0"]').first();
    await expect(afterDown).toBeFocused();
    const downLabel = await afterDown.getAttribute('aria-label');
    expect(downLabel).not.toEqual(rightLabel);

    // Space toggles/paints the focused cell cleanly
    await page.keyboard.press('Space');
    await expect(grid.locator('[role="gridcell"][tabindex="0"]')).toHaveCount(1);
  });

  test('prefers-reduced-motion disables smooth scrolling and renders cleanly', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=learn');
    await expect(page.locator('h1')).toBeVisible();

    const scrollBehavior = await page.evaluate(
      () => window.getComputedStyle(document.documentElement).scrollBehavior
    );
    expect(scrollBehavior).toBe('auto');
  });

  test('zh-CN 320px mobile has zero horizontal overflow and zero critical axe violations', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/?view=learn');

    // Switch locale to zh-CN via the header language toggle button
    await page.getByTestId('locale-toggle').click();
    await expect(page.locator('h1')).toContainText('德州扑克完整课程体系');

    await openModule(page, 'S02', true);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    const severe = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(
      severe,
      `axe-core violations on zh-CN 320px S02:\n${JSON.stringify(
        severe.map((v) => ({ id: v.id, impact: v.impact, help: v.help })),
        null,
        2
      )}`
    ).toEqual([]);
  });

  test('all 7 remaining app views pass WCAG 2.2 AA axe-core scan and have zero 320px overflow', async ({
    page,
  }) => {
    const views = [
      { name: 'overview', url: '/' },
      { name: 'preflop', url: '/?view=preflop' },
      { name: 'postflop', url: '/?view=postflop' },
      { name: 'math', url: '/?view=math' },
      { name: 'reading', url: '/?view=reading' },
      { name: 'table', url: '/?view=table' },
      { name: 'leaks', url: '/?view=leaks' },
    ];

    // 1. Desktop 1280x800 WCAG 2.2 AA audit across all views
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());

    for (const v of views) {
      await page.goto(v.url);
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      await expect(page.locator('main')).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      const severe = results.violations.filter(
        (item) => item.impact === 'critical' || item.impact === 'serious'
      );
      expect(
        severe,
        `axe-core critical/serious violations on ${v.name} (${v.url}):\n${JSON.stringify(
          severe.map((item) => ({
            id: item.id,
            impact: item.impact,
            help: item.help,
            nodes: item.nodes.slice(0, 3).map((n) => ({
              target: n.target,
              failureSummary: n.failureSummary,
            })),
          })),
          null,
          2
        )}`
      ).toEqual([]);
    }

    // 2. Mobile 320x640 zero horizontal overflow across all views
    await page.setViewportSize({ width: 320, height: 640 });
    for (const v of views) {
      await page.goto(v.url);
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(
        overflow.scrollWidth,
        `Horizontal overflow on 320px viewport for ${v.name} (${v.url}): scrollWidth=${overflow.scrollWidth} > clientWidth=${overflow.clientWidth}`
      ).toBeLessThanOrEqual(overflow.clientWidth + 1);
    }
  });
});
