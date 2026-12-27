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
      if (msg.type() !== 'error') return;
      const text = msg.text();
      // Ignore transient external public Nostr/WebRTC signaling relay handshake errors from trystero
      if (text.includes("WebSocket connection to 'wss://")) return;
      consoleErrors.push(text);
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // 5-Second Clarity: friendly hero, 3 clear mode cards, zero solver jargon
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Take your seat. Cards are in the air.'
    );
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

    // Full-viewport by default in both 2D and 3D (main header hidden, zero page scroll)
    await expect(page.getByTestId('play-table-viewport')).toBeVisible();
    await expect(page.getByTestId('table-floating-header')).toBeVisible();
    await expect(page.locator('header')).toBeHidden();
    const verticalOverflow = await page.evaluate(
      () => document.documentElement.scrollHeight - document.documentElement.clientHeight
    );
    expect(verticalOverflow).toBeLessThanOrEqual(2);
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.getByTestId('table-action-dock')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Switching to 3D keeps full-viewport table active cleanly and returns cleanly to 2D
    await page.getByTestId('toggle-view-3d').click();
    await expect(page.getByTestId('play-table-viewport')).toBeVisible();
    await expect(page.getByTestId('toggle-view-3d')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('toggle-view-2d').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();

    // Table & Bot Settings dialog opens, applies custom 4-Max + 200 BB + Ante cleanly
    await page.getByTestId('open-table-settings').click();
    await expect(page.getByTestId('table-settings-dialog')).toBeVisible();
    await page.getByTestId('setting-seats-4').click();
    await page.getByTestId('setting-stack-200').click();
    await page.getByTestId('setting-ante-0.25').click();
    await page.getByTestId('table-settings-apply').click();
    await expect(page.getByTestId('table-settings-dialog')).not.toBeVisible();
    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(3);
    await expect(page.getByTestId('table-switcher-trigger')).toContainText('Custom 4-Seat Table');

    // Reloading persists custom 4-Max table settings & synced Mode label
    await page.reload();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(3);
    await expect(page.getByTestId('table-switcher-trigger')).toContainText('Custom 4-Seat Table');

    // Selecting Classic 6-Seat Table from Table Switcher Sheet resets cleanly back to 6-Max
    await page.getByTestId('table-switcher-trigger').click();
    await expect(page.getByTestId('table-switcher-sheet')).toBeVisible();
    await page.getByTestId('switcher-preset-welcome_6max').click();
    await expect(page.getByTestId('table-switcher-sheet')).not.toBeVisible();
    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(5);
    await expect(page.getByTestId('table-switcher-trigger')).toContainText('Classic 6-Seat Table');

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

        // On mobile full-viewport table, bottom nav is hidden and Raise drawer confirm button stays strictly inside viewport
        if (vp.label === 'mobile' && (await raiseBtn.isVisible())) {
          await expect(
            page.getByRole('navigation', { name: /Mobile navigation/i })
          ).toBeHidden();
          await raiseBtn.click();
          const confirmBtn = page.getByTestId('confirm-raise-btn');
          await expect(confirmBtn).toBeVisible();
          const confirmBox = await confirmBtn.boundingBox();
          expect(confirmBox).not.toBeNull();
          if (confirmBox) {
            expect(
              confirmBox.y + confirmBox.height,
              'mobile: confirm raise button clipped below viewport'
            ).toBeLessThanOrEqual(vp.height + 1);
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

    // Invite link (?room=TR-4K9M) on mobile opens directly on the Join by Code tab
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?room=TR-4K9M');
    await expect(page.getByTestId('friends-tab-join')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('friends-join-btn')).toBeVisible();
    await expect(page.getByTestId('friends-create-btn')).toBeHidden();

    // Switching to Host a Table tab reveals the Host form and hides Join
    await page.getByTestId('friends-tab-host').click();
    await expect(page.getByTestId('friends-tab-host')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('friends-create-btn')).toBeVisible();
    await expect(page.getByTestId('friends-join-btn')).toBeHidden();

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

    for (const path of ['/', '/?view=play', '/?view=friends', '/?view=puzzles', '/?view=learn', '/?view=mygame']) {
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
    await expect(page.getByRole('heading', { level: 1 })).toContainText('请入座。好牌已发在桌面。');
    await assertNoHorizontalOverflow(page);

    for (const path of [
      '/?lang=zh-CN&view=play',
      '/?lang=zh-CN&view=friends',
      '/?lang=zh-CN&view=puzzles',
      '/?lang=zh-CN&view=learn',
      '/?lang=zh-CN&view=mygame',
    ]) {
      await page.goto(path);
      await assertNoHorizontalOverflow(page);
    }
  });

  test('Gate 6: Reload preserves active table progress and shows Everyone folded on uncontested wins', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=play');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();

    // Switch venue to Tokyo and preset to Heads-Up via Table Switcher Sheet so folding resolves immediately to Showdown
    await page.getByTestId('table-switcher-trigger').click();
    await expect(page.getByTestId('table-switcher-sheet')).toBeVisible();
    await page.getByTestId('switcher-venue-tokyo').click();
    await expect(page.getByTestId('table-switcher-trigger')).toContainText(/Tokyo/i);

    await page.getByTestId('table-switcher-trigger').click();
    await expect(page.getByTestId('table-switcher-sheet')).toBeVisible();
    await page.getByTestId('switcher-preset-heads_up').click();
    await expect(page.getByTestId('table-switcher-trigger')).toContainText(/Heads-Up/i);

    // Fold (or wait for showdown) to reach Deal Next Hand
    const foldBtn = page.getByTestId('action-fold');
    const nextHandBtn = page.getByTestId('dock-next-hand');
    await expect(foldBtn.or(nextHandBtn)).toBeVisible({ timeout: 10000 });
    if (await foldBtn.isVisible()) {
      await foldBtn.click();
    }
    await expect(nextHandBtn).toBeVisible({ timeout: 10000 });
    await nextHandBtn.click();
    await expect(page.getByText(/Hand 2\b/)).toBeVisible({ timeout: 8000 });

    // Reload and verify Hand 2, Tokyo venue, Heads-Up preset, and handsPlayed progress survive intact
    await page.reload();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.getByTestId('table-switcher-trigger')).toContainText(/Tokyo/i);
    await expect(page.getByTestId('table-switcher-trigger')).toContainText(/Heads-Up/i);
    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(1);
    await expect(page.getByText(/Hand 2\b/)).toBeVisible();
    const savedHandsPlayed = await page.evaluate(() => {
      const raw = window.localStorage.getItem('turnriver_club_v1');
      return raw ? (JSON.parse(raw).handsPlayed ?? 0) : 0;
    });
    expect(savedHandsPlayed).toBeGreaterThanOrEqual(1);

    // Mutate saved active table snapshot into a postflop uncontested win (everyone else folded)
    await page.evaluate(() => {
      const raw = window.localStorage.getItem('turnriver_active_table_v1');
      if (!raw) throw new Error('Expected turnriver_active_table_v1 in localStorage');
      const snap = JSON.parse(raw);
      snap.table.phase = 'SHOWDOWN';
      snap.table.actingSeatIndex = null;
      snap.table.board = [
        { rank: 'A', suit: 's' },
        { rank: '7', suit: 'd' },
        { rank: '2', suit: 'c' },
      ];
      snap.table.seats[0].cards = [
        { rank: 'A', suit: 'h' },
        { rank: 'K', suit: 'h' },
      ];
      snap.table.seats[0].folded = false;
      for (let i = 1; i < snap.table.seats.length; i++) {
        snap.table.seats[i].folded = true;
      }
      snap.table.winnerSeatIndices = [0];
      snap.table.winnerSpec = {
        type: 'uncontested',
        winners: [{ name: 'You', isHero: true, position: snap.table.seats[0].position }],
        potBb: snap.table.potBb,
        isSplit: false,
      };
      snap.settledHandNumber = snap.table.handNumber;
      window.localStorage.setItem('turnriver_active_table_v1', JSON.stringify(snap));
    });

    // Reload in EN: banner MUST say "Everyone folded", NOT "One Pair"
    await page.reload();
    const bannerEn = page.getByTestId('table-winner-banner');
    await expect(bannerEn).toBeVisible();
    await expect(bannerEn).toContainText('Everyone folded');
    await expect(bannerEn).not.toContainText('One Pair');

    // Reload in zh-CN: banner MUST say "所有人弃牌", NOT "一对"
    await page.goto('/?lang=zh-CN&view=play&preset=heads_up&venue=tokyo');
    const bannerZh = page.getByTestId('table-winner-banner');
    await expect(bannerZh).toBeVisible();
    await expect(bannerZh).toContainText('所有人弃牌');
    await expect(bannerZh).not.toContainText('一对');
  });

  test('Gate 7: Solo Rewind (button + Z shortcut) and all-seat position badges (EN, zh-CN & Friends)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=play');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();

    // 1. Classic 6-Max EN: all 6 seats render unique position badges (BTN, SB, BB, UTG, HJ, CO)
    const positionBadges = page.locator('[data-testid^="seat-position-"]');
    await expect(positionBadges).toHaveCount(6);
    await expect(page.getByTestId('hero-seat-zone').getByTestId('seat-position-0')).toBeVisible();
    const en6MaxLabels = (await positionBadges.allInnerTexts()).map((t) => t.trim()).sort();
    expect(en6MaxLabels).toEqual(['BB', 'BTN', 'CO', 'HJ', 'SB', 'UTG']);

    // 2. Switch to Heads-Up (2-Max): 2 position badges (BTN, BB) and deterministic Solo Rewind flow
    await page.getByTestId('table-switcher-trigger').click();
    await expect(page.getByTestId('table-switcher-sheet')).toBeVisible();
    await page.getByTestId('switcher-preset-heads_up').click();
    await expect(positionBadges).toHaveCount(2);
    const enHeadsUpLabels = (await positionBadges.allInnerTexts()).map((t) => t.trim()).sort();
    expect(enHeadsUpLabels).toEqual(['BB', 'BTN']);

    const foldBtn = page.getByTestId('action-fold');
    const nextHandBtn = page.getByTestId('dock-next-hand');
    const rewindBtn = page.getByTestId('action-rewind');

    // Wait for a hand where Hero actually gets a turn (in Heads-Up, bot on BTN might fold preflop)
    for (let attempt = 0; attempt < 8; attempt++) {
      await expect(foldBtn.or(nextHandBtn)).toBeVisible({ timeout: 10_000 });
      if (await foldBtn.isVisible()) break;
      await nextHandBtn.click();
    }
    await expect(foldBtn).toBeVisible({ timeout: 10_000 });

    // Before Hero acts: Rewind is visible and disabled
    await expect(rewindBtn).toBeVisible();
    await expect(rewindBtn).toBeDisabled();

    const potBeforeFold = (await page.getByTestId('table-pot-pill').textContent()) ?? '';

    // Hero folds -> immediate Heads-Up showdown; Rewind becomes enabled
    await foldBtn.click();
    await expect(nextHandBtn).toBeVisible({ timeout: 10_000 });
    await expect(rewindBtn).toBeEnabled();

    // Click Rewind button -> restores Hero's exact decision point and empties rewind stack
    await rewindBtn.click();
    await expect(foldBtn).toBeVisible({ timeout: 5_000 });
    await expect(nextHandBtn).not.toBeVisible();
    await expect(rewindBtn).toBeDisabled();
    await expect(page.getByTestId('table-pot-pill')).toHaveText(potBeforeFold);

    // Fold again and test Z keyboard shortcut -> restores Hero's decision point cleanly
    await foldBtn.click();
    await expect(nextHandBtn).toBeVisible({ timeout: 10_000 });
    await expect(rewindBtn).toBeEnabled();
    await page.keyboard.press('z');
    await expect(foldBtn).toBeVisible({ timeout: 5_000 });
    await expect(nextHandBtn).not.toBeVisible();
    await expect(rewindBtn).toBeDisabled();

    // Dealing next hand clears the rewind stack (Rewind disabled before Hero acts)
    await foldBtn.click();
    await expect(nextHandBtn).toBeVisible({ timeout: 10_000 });
    await nextHandBtn.click();
    await expect(foldBtn.or(nextHandBtn)).toBeVisible({ timeout: 10_000 });
    await expect(rewindBtn).toBeDisabled();

    // 3. zh-CN 6-Max: all 6 localized position badges render cleanly
    await page.goto('/?lang=zh-CN&view=play&preset=welcome_6max');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(positionBadges).toHaveCount(6);
    const zh6MaxLabels = (await positionBadges.allInnerTexts()).map((t) => t.trim()).sort();
    expect(zh6MaxLabels).toEqual(['关煞', '劫持', '大盲', '小盲', '庄', '枪口'].sort());

    // 4. Friends mode: position badges render, but Rewind is Solo-only (omitted in Friends)
    await page.goto('/?view=friends');
    await page.getByTestId('friends-create-btn').click();
    await page.getByTestId('friends-start-deal-btn').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.getByTestId('hero-seat-zone').getByTestId('seat-position-0')).toBeVisible();
    expect(await positionBadges.count()).toBeGreaterThanOrEqual(2);
    await expect(page.getByTestId('action-rewind')).toHaveCount(0);
  });

  test('Gate 8: Mobile Full-Viewport Table (390x844) keeps table & all bot/player avatars pixel-locked across every dock state', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?view=play');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();

    // Full-Viewport by Default on Mobile (zero page scroll, pixel-locked viewport)
    await expect(page.getByTestId('play-table-viewport')).toBeVisible();
    await expect(page.locator('header')).toBeHidden();
    const mobileVerticalOverflow = await page.evaluate(
      () => document.documentElement.scrollHeight - document.documentElement.clientHeight
    );
    expect(mobileVerticalOverflow).toBeLessThanOrEqual(2);
    await assertNoHorizontalOverflow(page);

    const foldBtn = page.getByTestId('action-fold');
    const raiseBtn = page.getByTestId('action-raise');
    const hintBtn = page.getByTestId('action-coach-hint');
    const nextHandBtn = page.getByTestId('dock-next-hand');
    const rewindBtn = page.getByTestId('action-rewind');

    // Wait for Hero's turn in 6-Max
    for (let attempt = 0; attempt < 6; attempt++) {
      await expect(foldBtn.or(nextHandBtn)).toBeVisible({ timeout: 10_000 });
      if (await foldBtn.isVisible()) break;
      await nextHandBtn.click();
    }
    await expect(foldBtn).toBeVisible({ timeout: 10_000 });

    type Rect = { x: number; y: number; width: number; height: number };
    const snapshotGeometry = async (): Promise<Record<string, Rect>> => {
      const stage = await page.getByTestId('table-2d-stage').boundingBox();
      const pot = await page.getByTestId('table-pot-pill').boundingBox();
      const board = await page.getByTestId('table-board-cards').boundingBox();
      const heroZone = await page.getByTestId('hero-seat-zone').boundingBox();
      const heroAvatar = await page
        .getByTestId('hero-seat-zone')
        .getByRole('img')
        .first()
        .boundingBox();
      expect(stage && pot && board && heroZone && heroAvatar).toBeTruthy();

      const rects: Record<string, Rect> = {
        stage: stage!,
        pot: pot!,
        board: board!,
        heroZone: heroZone!,
        heroAvatar: heroAvatar!,
      };
      const oppSeats = page.locator('[data-testid^="opponent-seat-"]');
      const count = await oppSeats.count();
      expect(count).toBe(5);
      for (let i = 0; i < count; i++) {
        const av = await oppSeats.nth(i).getByRole('img').first().boundingBox();
        expect(av, `opponent ${i} avatar boundingBox`).not.toBeNull();
        rects[`oppAvatar-${i}`] = av!;
      }
      return rects;
    };

    const assertZeroShift = (baseline: Record<string, Rect>, current: Record<string, Rect>, label: string) => {
      for (const key of Object.keys(baseline)) {
        const a = baseline[key];
        const b = current[key];
        if (key === 'pot') {
          const aCenter = a.x + a.width / 2;
          const bCenter = b.x + b.width / 2;
          expect(
            Math.abs(aCenter - bCenter),
            `${label}: pot centerX shifted (${aCenter} -> ${bCenter})`
          ).toBeLessThanOrEqual(1);
        } else {
          expect(Math.abs(a.x - b.x), `${label}: ${key}.x shifted (${a.x} -> ${b.x})`).toBeLessThanOrEqual(1);
          expect(
            Math.abs(a.width - b.width),
            `${label}: ${key}.width changed (${a.width} -> ${b.width})`
          ).toBeLessThanOrEqual(1);
        }
        expect(Math.abs(a.y - b.y), `${label}: ${key}.y shifted (${a.y} -> ${b.y})`).toBeLessThanOrEqual(1);
        expect(
          Math.abs(a.height - b.height),
          `${label}: ${key}.height changed (${a.height} -> ${b.height})`
        ).toBeLessThanOrEqual(1);
      }
    };

    const baseline = await snapshotGeometry();

    // 1. Open Raise sizing drawer -> table & all 6 avatars must stay locked
    if (await raiseBtn.isVisible()) {
      await raiseBtn.click();
      await expect(page.getByTestId('raise-sizing-drawer')).toBeVisible();
      await assertNoHorizontalOverflow(page);
      assertZeroShift(baseline, await snapshotGeometry(), 'raise-drawer-open');

      // Close Raise drawer
      await page.getByTestId('raise-sizing-drawer').getByRole('button', { name: /Cancel/i }).click();
      await expect(foldBtn).toBeVisible();
      assertZeroShift(baseline, await snapshotGeometry(), 'raise-drawer-closed');
    }

    // 2. Open Coach Hint banner -> table & all 6 avatars must stay locked
    if (await hintBtn.isVisible()) {
      await hintBtn.click();
      await expect(page.getByTestId('coach-hint-banner')).toBeVisible();
      assertZeroShift(baseline, await snapshotGeometry(), 'coach-hint-open');
    }

    // 3. Fold -> wait for bots / Showdown (Deal Next Hand) -> table & all 6 avatars stay locked
    await foldBtn.click();
    // Check intermediate waiting state if visible before showdown
    if (!(await nextHandBtn.isVisible())) {
      assertZeroShift(baseline, await snapshotGeometry(), 'waiting-for-opponents');
    }
    await expect(nextHandBtn).toBeVisible({ timeout: 12_000 });
    assertZeroShift(baseline, await snapshotGeometry(), 'showdown');

    // 4. Rewind back to Hero's turn -> table & all 6 avatars stay locked
    await rewindBtn.click();
    await expect(foldBtn).toBeVisible({ timeout: 5_000 });
    assertZeroShift(baseline, await snapshotGeometry(), 'after-rewind');

    // 5. Fold -> Deal Next Hand -> table & all 6 avatars stay locked on the next hand
    await foldBtn.click();
    await expect(nextHandBtn).toBeVisible({ timeout: 12_000 });
    await nextHandBtn.click();
    await expect(foldBtn.or(nextHandBtn)).toBeVisible({ timeout: 12_000 });
    assertZeroShift(baseline, await snapshotGeometry(), 'next-hand');
  });

  test('Gate 9: 4-tier Bot AI (Sharp & Expert Web Worker), lazy solver assets, and Rewind safety', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const failedAssetUrls: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('response', (res) => {
      if (res.url().includes('/solver/') && res.status() >= 400) {
        failedAssetUrls.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=play&preset=heads_up');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();

    // Open Table Settings -> verify all 4 difficulty tiers exist in EN
    await page.getByTestId('open-table-settings').click();
    await expect(page.getByTestId('table-settings-dialog')).toBeVisible();
    for (const tier of ['relaxed', 'balanced', 'sharp', 'expert']) {
      await expect(page.getByTestId(`setting-difficulty-${tier}`)).toBeVisible();
    }

    // Select Sharp + Fast pace -> apply immediately and play an action
    await page.getByTestId('setting-difficulty-sharp').click();
    await page.getByTestId('setting-speed-fast').click();
    await page.getByTestId('table-settings-apply').click();
    await expect(page.getByTestId('table-settings-dialog')).toBeHidden();

    const foldBtn = page.getByTestId('action-fold');
    const checkBtn = page.getByTestId('action-check');
    const callBtn = page.getByTestId('action-call');
    const nextHandBtn = page.getByTestId('dock-next-hand');
    const rewindBtn = page.getByTestId('action-rewind');

    await expect(foldBtn.or(checkBtn).or(callBtn).or(nextHandBtn)).toBeVisible({
      timeout: 10_000,
    });
    if (await callBtn.isVisible()) {
      await callBtn.click();
    } else if (await checkBtn.isVisible()) {
      await checkBtn.click();
    } else if (await foldBtn.isVisible()) {
      await foldBtn.click();
    }
    // Wait for Sharp Web Worker bot to respond cleanly
    await expect(foldBtn.or(checkBtn).or(callBtn).or(nextHandBtn)).toBeVisible({
      timeout: 12_000,
    });

    // Switch to Expert -> verifies lazy solver asset fetch + Worker execution + Rewind safety
    await page.getByTestId('open-table-settings').click();
    await page.getByTestId('setting-difficulty-expert').click();
    await page.getByTestId('table-settings-apply').click();
    await expect(page.getByTestId('table-settings-dialog')).toBeHidden();

    for (let attempt = 0; attempt < 6; attempt++) {
      await expect(foldBtn.or(checkBtn).or(callBtn).or(nextHandBtn)).toBeVisible({ timeout: 10_000 });
      if (await foldBtn.or(checkBtn).or(callBtn).isVisible()) break;
      await nextHandBtn.click();
    }
    await expect(foldBtn.or(checkBtn).or(callBtn)).toBeVisible({ timeout: 10_000 });

    // Take an action under Expert, wait for bot turn/showdown, then Rewind safely
    if (await foldBtn.isVisible()) {
      await foldBtn.click();
    } else if (await checkBtn.isVisible()) {
      await checkBtn.click();
    }
    await expect(nextHandBtn.or(foldBtn).or(checkBtn).or(callBtn)).toBeVisible({
      timeout: 12_000,
    });

    if (await rewindBtn.isVisible() && (await rewindBtn.isEnabled())) {
      await rewindBtn.click();
      await expect(foldBtn.or(checkBtn).or(callBtn)).toBeVisible({ timeout: 6_000 });
    }

    // Verify zh-CN labels in settings dialog contain all 4 tiers cleanly
    await page.goto('/?view=play&preset=heads_up&lang=zh-CN');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await page.getByTestId('open-table-settings').click();
    await expect(page.getByTestId('setting-difficulty-expert')).toContainText('大师');
    await expect(page.getByTestId('setting-difficulty-sharp')).toContainText('进阶');

    expect(failedAssetUrls).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Gate 10: Local-First Player Intelligence (IndexedDB hand archive, coaching insights, stats toggle, drill link, backup)', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      // Ignore transient external public Nostr/WebRTC signaling relay handshake errors from trystero
      if (text.includes("WebSocket connection to 'wss://")) return;
      consoleErrors.push(text);
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. Cold My Game view shows welcoming empty state with zero jargon
    await page.goto('/?view=mygame', { waitUntil: 'load' });
    await expect(page.getByTestId('mygame-empty-state')).toBeVisible();
    const emptyBody = (await page.locator('body').innerText()).toLowerCase();
    expect(emptyBody).not.toContain('vpip');
    expect(emptyBody).not.toContain('ev loss');
    await assertNoHorizontalOverflow(page);

    // 2. Finish a solo Heads-Up hand -> persists into IndexedDB across full reload
    await page.goto('/?view=play&preset=heads_up', { waitUntil: 'load' });
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    const foldBtn = page.getByTestId('action-fold');
    const nextHandBtn = page.getByTestId('dock-next-hand');
    await expect(foldBtn.or(nextHandBtn)).toBeVisible({ timeout: 10_000 });
    if (await foldBtn.isVisible()) {
      await foldBtn.click();
    }
    await expect(nextHandBtn).toBeVisible({ timeout: 10_000 });

    // Return to Lobby from full-viewport table, then navigate to My Game via top nav link and reload to confirm IndexedDB persistence
    await page.getByTestId('table-back-lobby').click();
    await page
      .getByRole('navigation', { name: /Primary navigation/i })
      .getByRole('link', { name: 'My Game' })
      .click();
    await expect(page.getByTestId('mygame-total-hands')).toHaveText('1');
    await expect(page.getByTestId('mygame-coaching-warmup')).toBeVisible();
    await page.reload({ waitUntil: 'load' });
    await expect(page.getByTestId('mygame-total-hands')).toHaveText('1');

    // 3. Restore a 16-hand v2 JSON backup -> unlocks Playing Style + Plain Coaching + Puzzle deep-link
    const sampleBackup = JSON.stringify({
      version: 2,
      exportedAt: '2026-12-17T12:00:00.000Z',
      entries: {},
      handArchive: Array.from({ length: 16 }, (_, i) => ({
        id: `e2e-hand-${i + 1}`,
        schemaVersion: 1,
        playedAt: 1765000000000 + i * 60000,
        dateKey: '2026-12-17',
        source: 'solo',
        presetId: 'welcome_6max',
        venueId: 'brooklyn',
        arenaFormat: 'cash',
        tableSize: 6,
        botDifficulty: i % 2 === 0 ? 'balanced' : 'sharp',
        handNumber: i + 1,
        bigBlindChips: 20,
        opponentsCount: 5,
        heroPosition: ['BTN', 'CO', 'HJ', 'UTG', 'SB', 'BB'][i % 6],
        heroCards: [
          { rank: 'A', suit: 's' },
          { rank: 'J', suit: 'd' },
        ],
        board: [
          { rank: 'A', suit: 'h' },
          { rank: '9', suit: 'c' },
          { rank: '4', suit: 's' },
        ],
        finalStreet: 'flop',
        potBb: 14,
        deltaBb: i % 3 === 0 ? 5.5 : -2.5,
        deltaChips: i % 3 === 0 ? 110 : -50,
        heroWon: i % 3 === 0,
        uncontested: false,
        sawFlop: true,
        wentToShowdown: i < 10,
        wonAtShowdown: i < 3,
        didEnterPot: i < 14,
        didRaisePreflop: i < 3,
        didThreeBet: false,
        hadThreeBetOpp: false,
        hadCbetOpp: false,
        didCbet: false,
        hadFoldToCbetOpp: false,
        didFoldToCbet: false,
        postflopAggressiveActions: 0,
        postflopCalls: 2,
        postflopChecks: 1,
        winnerSummary: 'Test hand',
        audits: [],
        actionLog: [
          { street: 'preflop', seatName: 'You', isHero: true, position: 'BTN', text: 'Calls 1 BB' },
        ],
      })),
    });

    await page.getByTestId('mygame-backup-panel').locator('summary').click();
    await page.getByTestId('mygame-restore-input').fill(sampleBackup);
    await page.getByTestId('mygame-restore-btn').click();
    await expect(page.getByTestId('mygame-backup-notice')).toContainText('Restored 16 hands');
    await expect(page.getByTestId('mygame-total-hands')).toHaveText('17');
    await expect(page.getByTestId('mygame-style-badge')).toBeVisible();
    await expect(page.getByTestId('insight-card-loose_preflop')).toBeVisible();

    // Detailed stats are hidden by default (plain coaching first), then toggled on cleanly
    await expect(page.getByTestId('mygame-detailed-stats')).toHaveCount(0);
    await page.getByTestId('mygame-stats-toggle').click();
    await expect(page.getByTestId('mygame-detailed-stats')).toBeVisible();
    await expect(page.getByTestId('metric-card-entry_rate')).toBeVisible();

    // Verify WCAG 2.2 AA & zero jargon even with detailed stats expanded
    const detailedText = (await page.locator('body').innerText()).toLowerCase();
    expect(detailedText).not.toContain('vpip');
    expect(detailedText).not.toContain('rfi');
    expect(detailedText).not.toContain('mdf');
    const axeDetailed = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeDetailed.violations).toEqual([]);

    // Click insight deep-link -> jumps directly to matching Puzzle, and browser Back returns to My Game
    await page.getByTestId('insight-action-loose_preflop').click();
    await expect(page.getByTestId('puzzle-stage-card')).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId('mygame-view')).toBeVisible();

    // Mobile 390x844 with detailed stats expanded has zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('mygame-stats-toggle').click();
    await expect(page.getByTestId('mygame-detailed-stats')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    expect(consoleErrors).toEqual([]);
  });

  test('Gate 11: Expert Stakes & Match Wrappers (1v1 Freezeout Duel + 50-Hand Rated Cash Challenge + My Game Ledger)', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      // Ignore transient external public Nostr/WebRTC signaling relay handshake errors from trystero
      if (text.includes("WebSocket connection to 'wss://")) return;
      consoleErrors.push(text);
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. Home surfaces Expert Stakes & Rated Matches -> launch 1v1 Freezeout Duel
    await page.goto('/', { waitUntil: 'load' });
    await expect(page.getByTestId('home-expert-stakes')).toBeVisible();
    await page.getByTestId('home-start-freezeout').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.getByTestId('match-progress-banner')).toBeVisible();
    await expect(page.getByTestId('match-progress-banner')).toContainText('1v1 Freezeout');
    await expect(page.getByTestId('match-progress-banner')).toContainText('Expert');
    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(1);
    await expect(page.getByTestId('action-rewind')).toHaveCount(0);
    await assertNoHorizontalOverflow(page);

    // Accessibility check on Freezeout table with Match Progress HUD
    const axeFreezeout = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeFreezeout.violations, 'Axe violations on Freezeout Duel').toEqual([]);

    // 2. Simulate decisive Freezeout knockout win on reload -> settles cleanly into Match Summary & My Game Ledger
    await page.evaluate(() => {
      const raw = window.localStorage.getItem('turnriver_active_table_v1');
      if (!raw) throw new Error('Expected active table snapshot');
      const snap = JSON.parse(raw);
      snap.handStartHeroBb = 100;
      snap.settledHandNumber = 0;
      snap.table.phase = 'SHOWDOWN';
      snap.table.actingSeatIndex = null;
      snap.table.handNumber = 12;
      snap.table.seats[0].stackBb = 200;
      snap.table.seats[1].stackBb = 0;
      snap.table.winnerSeatIndices = [0];
      snap.table.winnerSpec = {
        type: 'showdown',
        winners: [{ name: 'You', isHero: true, position: snap.table.seats[0].position }],
        potBb: 200,
        isSplit: false,
      };
      snap.activeMatch.handsPlayed = 11;
      snap.activeMatch.handsWon = 7;
      snap.activeMatch.netBb = 0;
      snap.activeMatch.finished = false;
      window.localStorage.setItem('turnriver_active_table_v1', JSON.stringify(snap));
    });

    await page.reload({ waitUntil: 'load' });
    await expect(page.getByTestId('match-summary-dialog')).toBeVisible({ timeout: 8_000 });
    await expect(page.getByTestId('match-summary-dialog')).toContainText('Freezeout Duel Champion!');
    await expect(page.getByTestId('match-summary-netbb')).toContainText('+100.0 BB');

    // Navigate directly from Match Summary to My Game and verify Freezeout Ledger & archived hand
    await page.getByTestId('match-summary-open-mygame').click();
    await expect(page.getByTestId('mygame-match-ledger')).toBeVisible();
    await expect(page.getByTestId('mygame-freezeout-record')).toHaveText('1W – 0L');

    // 3. Launch 50-Hand Rated Cash Challenge from Home, test 50H/100H toggle, complete hand 50 -> Summary + Ledger
    await page.goto('/', { waitUntil: 'load' });
    await page.getByTestId('home-start-rated-50').click();
    await expect(page.getByTestId('match-progress-banner')).toBeVisible();
    await expect(page.getByTestId('match-hands-counter')).toHaveText('0 / 50');
    await expect(page.getByTestId('match-progress-bar')).toBeVisible();

    // Switch to 100H and back to 50H before hand 1 finishes
    await page.getByTestId('switch-rated-100').click();
    await expect(page.getByTestId('match-hands-counter')).toHaveText('0 / 100');
    await page.getByTestId('switch-rated-50').click();
    await expect(page.getByTestId('match-hands-counter')).toHaveText('0 / 50');

    // Simulate hand 50 settlement with +15.0 BB total net (+30.0 BB/100)
    await page.evaluate(() => {
      const raw = window.localStorage.getItem('turnriver_active_table_v1');
      if (!raw) throw new Error('Expected rated cash snapshot');
      const snap = JSON.parse(raw);
      snap.handStartHeroBb = 100;
      snap.settledHandNumber = 0;
      snap.table.phase = 'SHOWDOWN';
      snap.table.actingSeatIndex = null;
      snap.table.handNumber = 50;
      snap.table.seats[0].stackBb = 105;
      snap.table.seats[1].stackBb = 95;
      snap.table.winnerSeatIndices = [0];
      snap.table.winnerSpec = {
        type: 'showdown',
        winners: [{ name: 'You', isHero: true, position: snap.table.seats[0].position }],
        potBb: 10,
        isSplit: false,
      };
      snap.activeMatch.handsPlayed = 49;
      snap.activeMatch.handsWon = 26;
      snap.activeMatch.netBb = 10;
      snap.activeMatch.netChips = 200;
      snap.activeMatch.finished = false;
      window.localStorage.setItem('turnriver_active_table_v1', JSON.stringify(snap));
    });

    await page.reload({ waitUntil: 'load' });
    await expect(page.getByTestId('match-summary-dialog')).toBeVisible({ timeout: 8_000 });
    await expect(page.getByTestId('match-summary-dialog')).toContainText('50-Hand Challenge Complete');
    await expect(page.getByTestId('match-summary-netbb')).toContainText('+15.0 BB');
    await expect(page.getByTestId('match-summary-bb100')).toContainText('+30.0');

    // Open My Game -> confirm both Freezeout and Rated Cash records survive reload + pass WCAG 2.2 AA
    await page.getByTestId('match-summary-open-mygame').click();
    await expect(page.getByTestId('mygame-match-ledger')).toBeVisible();
    await expect(page.getByTestId('mygame-freezeout-record')).toHaveText('1W – 0L');
    await expect(page.getByTestId('mygame-rated-overall')).toContainText('+15.0 BB');

    await page.reload({ waitUntil: 'load' });
    await expect(page.getByTestId('mygame-match-ledger')).toBeVisible();
    await expect(page.getByTestId('mygame-rated-overall')).toContainText('+15.0 BB');

    const axeMyGame = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeMyGame.violations, 'Axe violations on My Game with Match Ledger').toEqual([]);

    // Mobile 390x844 zh-CN zero-overflow check on Rated Cash table + My Game Ledger
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?lang=zh-CN&view=play&preset=rated_cash_50', { waitUntil: 'load' });
    await expect(page.getByTestId('match-progress-banner')).toContainText('50 手现金定级赛');
    await assertNoHorizontalOverflow(page);

    await page.goto('/?lang=zh-CN&view=mygame', { waitUntil: 'load' });
    await expect(page.getByTestId('mygame-match-ledger')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    expect(consoleErrors).toEqual([]);
  });

  test('Gate 12: Expanded Play with Friends (4-tier bots, custom stack/ante/straddle, turn timer, mid-hand reload recovery, optional archiving & WCAG 2.2 AA)', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      // Ignore transient external public Nostr/WebRTC signaling relay handshake errors from trystero
      if (text.includes("WebSocket connection to 'wss://")) return;
      consoleErrors.push(text);
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=friends', { waitUntil: 'load' });
    await assertNoHorizontalOverflow(page);

    // WCAG 2.2 AA on expanded Friends Lobby (EN Desktop)
    const axeLobby = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeLobby.violations, 'Axe violations on Friends Lobby').toEqual([]);

    // Configure custom 4-player table: 200 BB stack, 0.25 BB ante, UTG Straddle, 15s turn timer, Expert bots; Save Hands is ON by default
    await page.locator('#host-seats').selectOption('4');
    await page.getByTestId('friends-stack-200').click();
    await page.getByTestId('friends-ante-0.25').click();
    await page.getByTestId('friends-timer-15').click();
    await page.getByTestId('friends-straddle-toggle').check();
    await page.getByTestId('friends-bot-tier-expert').click();
    await expect(page.getByTestId('friends-archive-toggle')).toBeChecked();

    await page.getByTestId('friends-create-btn').click();
    const roomCode = (await page.getByTestId('active-room-code').innerText()).trim();
    expect(roomCode).toMatch(/^TR-[A-Z0-9]{4}$/);

    // Verify Waiting Lobby reflects every selected rule
    const rulesStrip = page.getByTestId('friends-room-rules');
    await expect(rulesStrip).toContainText('200 BB');
    await expect(rulesStrip).toContainText('Ante 0.25 BB');
    await expect(rulesStrip).toContainText('Straddle 2×');
    await expect(rulesStrip).toContainText('15s Timer');
    await expect(rulesStrip).toContainText('Expert Bots');

    // Start dealing -> verify 4-player table (3 bot seats), turn timer bar appears on Host's turn
    await page.getByTestId('friends-start-deal-btn').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(3);

    const foldBtn = page.getByTestId('action-fold');
    const checkCallBtn = page.getByTestId('action-check-call');
    const nextHandBtn = page.getByTestId('dock-next-hand');
    await expect(checkCallBtn.or(nextHandBtn)).toBeVisible({ timeout: 12_000 });

    if (await checkCallBtn.isVisible()) {
      await expect(page.getByTestId('friends-turn-timer')).toBeVisible();
    }

    // Mid-hand reload recovery: reload on ?room=TR-XXXX and verify exact room & live table restore automatically
    await page.reload({ waitUntil: 'load' });
    await expect(page.getByTestId('active-room-code')).toHaveText(roomCode, { timeout: 8_000 });
    await expect(page.getByTestId('table-2d-stage')).toBeVisible({ timeout: 8_000 });
    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(3);
    await expect(page.getByTestId('friends-status-note')).toContainText(roomCode);

    // Finish the hand so optional Friends hand archiving records it to IndexedDB
    for (let step = 0; step < 8; step++) {
      await expect(checkCallBtn.or(nextHandBtn)).toBeVisible({ timeout: 12_000 });
      if (await nextHandBtn.isVisible()) break;
      if ((await foldBtn.isVisible()) && (await foldBtn.isEnabled())) {
        await foldBtn.click();
      } else {
        await checkCallBtn.click();
      }
    }
    await expect(nextHandBtn).toBeVisible({ timeout: 12_000 });
    await expect(page.getByTestId('friends-live-archive-toggle')).toContainText('(1)');

    // Verify mobile-accessible archive toggle inside Room Controls reflects ON state and passes a11y
    await page.getByTestId('friends-room-controls-btn').click();
    await expect(page.getByTestId('friends-controls-archive-toggle')).toBeChecked();
    await page.getByTestId('room-controls-close').click();

    // Leave cleanly and confirm archived Friends hand appears in My Game under Friends filter
    await page.getByTestId('friends-leave-btn').click();
    await page.goto('/?view=mygame', { waitUntil: 'load' });
    await expect(page.getByTestId('mygame-filter-friends')).toBeVisible({ timeout: 8_000 });
    await page.getByTestId('mygame-filter-friends').click();
    await expect(page.locator('[data-testid^="archived-hand-"]').first()).toContainText('Friends');
    await expect(page.locator('[data-testid^="archived-hand-"]').first()).toContainText('Private Table');

    // Mobile 390x844 zh-CN Friends Lobby WCAG 2.2 AA & zero-overflow check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?lang=zh-CN&view=friends', { waitUntil: 'load' });
    await expect(page.getByRole('heading', { level: 1 })).toContainText('和朋友开一桌私局');
    await assertNoHorizontalOverflow(page);
    const axeZhMobile = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeZhMobile.violations, 'Axe violations on zh-CN mobile Friends Lobby').toEqual([]);

    expect(consoleErrors).toEqual([]);
  });

  test('Gate 13: Optional Cross-Device Accounts (local-first default, opt-in sign-in, cross-device profile & hand batch merge, reload persistence, sign-out safety & WCAG 2.2 AA)', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (text.includes("WebSocket connection to 'wss://")) return;
      consoleErrors.push(text);
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    // 1. Default landing flow (unconfigured local-only info OR live Supabase sign-in form)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });
    await expect(page.getByTestId('header-cloud-sync')).toBeVisible();
    await page.getByTestId('header-cloud-sync').click();
    await expect(page.getByTestId('account-sync-dialog')).toBeVisible();
    await expect(
      page.getByTestId('account-local-only-info').or(page.getByTestId('auth-email-input'))
    ).toBeVisible();

    const axeDefaultDialog = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeDefaultDialog.violations, 'Axe violations on default Account Dialog').toEqual([]);

    if (await page.getByTestId('account-go-backup-btn').isVisible()) {
      await page.getByTestId('account-go-backup-btn').click();
    } else {
      await page.getByTestId('account-dialog-close').click();
      await page.goto('/?view=mygame', { waitUntil: 'load' });
    }
    await expect(page.getByTestId('mygame-view')).toBeVisible();
    await expect(page.getByTestId('mygame-cloud-sync-panel')).toBeVisible();

    // 2. Opt-in Cloud Sync flow using localhost mock provider with pre-seeded remote cloud data
    await page.evaluate(() => {
      const userId = 'mock-cloudplayer@turnriver.app';
      const remoteHand = {
        id: 'cloud-seed-hand-1',
        schemaVersion: 1,
        playedAt: Date.UTC(2026, 11, 15, 14, 0),
        dateKey: '2026-12-15',
        source: 'solo',
        presetId: 'welcome_6max',
        venueId: 'tokyo',
        arenaFormat: 'cash',
        tableSize: 6,
        botDifficulty: 'sharp',
        handNumber: 7,
        bigBlindChips: 20,
        opponentsCount: 5,
        heroPosition: 'BTN',
        heroCards: [
          { rank: 'A', suit: 's' },
          { rank: 'Q', suit: 's' },
        ],
        board: [
          { rank: 'A', suit: 'h' },
          { rank: '9', suit: 'c' },
          { rank: '4', suit: 's' },
        ],
        finalStreet: 'flop',
        potBb: 18,
        deltaBb: 9,
        deltaChips: 180,
        heroWon: true,
        uncontested: false,
        sawFlop: true,
        wentToShowdown: false,
        wonAtShowdown: false,
        didEnterPot: true,
        didRaisePreflop: true,
        didThreeBet: false,
        hadThreeBetOpp: false,
        hadCbetOpp: true,
        didCbet: true,
        hadFoldToCbetOpp: false,
        didFoldToCbet: false,
        postflopAggressiveActions: 1,
        postflopCalls: 0,
        postflopChecks: 0,
        winnerSummary: 'You won on flop',
        audits: [],
        actionLog: [],
      };
      const seedState = {
        session: null,
        passwordsByEmail: { 'cloudplayer@turnriver.app': 'poker123' },
        profiles: {
          [userId]: {
            schemaVersion: 1,
            updatedAt: Date.now() + 1000,
            profile: {
              nickname: 'CloudAce',
              bankrollChips: 24680,
              fourColorDeck: true,
              soundEnabled: true,
              tableViewMode: '2d',
              activeVenueId: 'tokyo',
              guidedHandsDone: 5,
              guidedCompleted: true,
              handsPlayed: 15,
              handsWon: 9,
              cupsWon: 2,
              xp: 520,
              solvedPuzzleIds: ['p-cloud-1'],
              dailyDateKey: new Date().toISOString().slice(0, 10),
              dailySolvedSlots: [],
              savedTable: {
                presetId: 'welcome_6max',
                venueId: 'tokyo',
                handNumber: 15,
                stackChips: 9250,
                updatedAt: Date.now() + 1000,
              },
              savedArenaSettings: null,
              matchHistory: [],
            },
          },
        },
        batches: {
          [userId]: {
            '2026-12#00': {
              batchKey: '2026-12#00',
              schemaVersion: 1,
              handCount: 1,
              minPlayedAt: remoteHand.playedAt,
              maxPlayedAt: remoteHand.playedAt,
              checksum: 'seed-checksum',
              hands: [remoteHand],
            },
          },
        },
      };
      window.localStorage.setItem('turnriver_cloud_mock_v1', JSON.stringify(seedState));
    });

    await page.goto('/?cloudMock=1&view=mygame', { waitUntil: 'load' });
    await expect(page.getByTestId('mygame-cloud-signin-btn')).toBeVisible();
    await page.getByTestId('mygame-cloud-signin-btn').click();
    await expect(page.getByTestId('account-sync-dialog')).toBeVisible();

    // WCAG 2.2 AA on Sign-In form dialog
    const axeAuthForm = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeAuthForm.violations, 'Axe violations on Sign-In Form Dialog').toEqual([]);

    // Sign in -> automatically pulls remote bankroll (24,680) and remote hand into My Game
    await page.getByTestId('auth-email-input').fill('cloudplayer@turnriver.app');
    await page.getByTestId('auth-password-input').fill('poker123');
    await page.getByTestId('auth-submit-btn').click();

    await expect(page.getByTestId('account-signed-in-email')).toHaveText(
      'cloudplayer@turnriver.app',
      { timeout: 8_000 }
    );
    await expect(page.getByTestId('header-bankroll')).toContainText('24,680');
    await expect(page.getByTestId('header-cloud-sync')).toContainText('Synced');

    await page.getByTestId('account-dialog-close').click();
    await expect(page.getByTestId('account-sync-dialog')).not.toBeVisible();

    // Verify pulled remote hand appeared live in My Game without reload
    await expect(page.locator('[data-testid^="archived-hand-"]')).toHaveCount(1, {
      timeout: 8_000,
    });
    await expect(page.getByTestId('mygame-cloud-status-badge')).toContainText('Synced');

    // Reload persistence while signed in
    await page.reload({ waitUntil: 'load' });
    await expect(page.getByTestId('header-cloud-sync')).toContainText('Synced', {
      timeout: 8_000,
    });
    await expect(page.getByTestId('header-bankroll')).toContainText('24,680');

    // Manual Sync Now works cleanly
    await page.getByTestId('mygame-cloud-sync-now').click();
    await expect(page.getByTestId('mygame-cloud-notice')).toContainText('Cloud synced');

    // Cross-device Cash-Table Stack Carryover: entering Play on this synced device opens Tokyo Hand 16 with ~9,250 felt chips
    await page.goto('/?cloudMock=1&view=play', { waitUntil: 'load' });
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.getByTestId('table-switcher-trigger')).toContainText(/Tokyo/i);
    await expect(page.getByText(/Hand 16\b/)).toBeVisible({ timeout: 8_000 });
    await expect(page.getByTestId('hero-seat-zone')).toContainText(/9,2[025]0/);

    // Return to My Game and sign out -> preserves all local data safely
    await page.goto('/?cloudMock=1&view=mygame', { waitUntil: 'load' });
    await page.getByTestId('mygame-cloud-signout').click();
    await expect(page.getByTestId('mygame-cloud-signin-btn')).toBeVisible();
    await expect(page.getByTestId('header-bankroll')).toContainText('24,680');
    await expect(page.locator('[data-testid^="archived-hand-"]')).toHaveCount(1);

    // 3. URL Auth-Error Banner + Forgot Password Reset + PASSWORD_RECOVERY completion flow
    await page.goto(
      '/?cloudMock=1&error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired#error=access_denied&error_code=otp_expired&sb=',
      { waitUntil: 'load' }
    );
    await expect(page.getByTestId('auth-callback-error-banner')).toBeVisible();
    await expect(page.getByTestId('auth-callback-error-banner')).toContainText(
      'Email link expired or already used'
    );
    // Error params should be scrubbed from address bar while keeping cloudMock=1
    await expect.poll(() => page.url()).not.toContain('otp_expired');
    await expect.poll(() => page.url()).toContain('cloudMock=1');

    const axeErrorBanner = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeErrorBanner.violations, 'Axe violations on URL Auth-Error Banner').toEqual([]);

    // Clicking Reset Password in banner dismisses banner and opens dialog directly in Reset mode
    await page.getByTestId('auth-error-reset-btn').click();
    await expect(page.getByTestId('auth-callback-error-banner')).not.toBeVisible();
    await expect(page.getByTestId('account-sync-dialog')).toBeVisible();
    await expect(page.getByTestId('auth-back-signin-btn')).toBeVisible();

    await page.getByTestId('auth-email-input').fill('cloudplayer@turnriver.app');
    await page.getByTestId('auth-submit-btn').click();
    await expect(page.getByTestId('account-sync-feedback')).toContainText(
      'Password reset link sent to cloudplayer@turnriver.app'
    );

    // Back to Sign In -> Forgot password link also enters reset mode
    await page.getByTestId('auth-back-signin-btn').click();
    await expect(page.getByTestId('auth-forgot-password-btn')).toBeVisible();
    await page.getByTestId('auth-forgot-password-btn').click();
    await expect(page.getByTestId('auth-back-signin-btn')).toBeVisible();
    await page.getByTestId('account-dialog-close').click();

    // PASSWORD_RECOVERY callback auto-opens Set New Password form
    await page.goto('/?cloudMock=1&authRecovery=1', { waitUntil: 'load' });
    await expect(page.getByTestId('auth-recovery-form')).toBeVisible({ timeout: 8_000 });

    const axeRecoveryDialog = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeRecoveryDialog.violations, 'Axe violations on Password Recovery Dialog').toEqual([]);

    // Mismatch check before updating
    await page.getByTestId('auth-new-password-input').fill('newpoker999');
    await page.getByTestId('auth-confirm-password-input').fill('different123');
    await page.getByTestId('auth-update-password-btn').click();
    await expect(page.getByTestId('account-sync-feedback')).toContainText('Passwords do not match');

    // Valid new password updates and transitions to signed-in view
    await page.getByTestId('auth-confirm-password-input').fill('newpoker999');
    await page.getByTestId('auth-update-password-btn').click();
    await expect(page.getByTestId('auth-recovery-form')).not.toBeVisible();
    await expect(page.getByTestId('account-signed-in-email')).toHaveText(
      'cloudplayer@turnriver.app'
    );
    await expect(page.getByTestId('account-sync-feedback')).toContainText('Password updated');

    // Sign out and verify new password works
    await page.getByTestId('account-signout-btn').click();
    await page.getByTestId('auth-email-input').fill('cloudplayer@turnriver.app');
    await page.getByTestId('auth-password-input').fill('newpoker999');
    await page.getByTestId('auth-submit-btn').click();
    await expect(page.getByTestId('account-signed-in-email')).toHaveText(
      'cloudplayer@turnriver.app',
      { timeout: 8_000 }
    );
    await page.getByTestId('account-signout-btn').click();
    await page.getByTestId('account-dialog-close').click();

    // 4. Mobile 390x844 zh-CN header, auth error banner, My Game Cloud Sync panel & dialog WCAG 2.2 AA + zero overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(
      '/?cloudMock=1&lang=zh-CN&view=mygame&error=access_denied&error_code=otp_expired',
      { waitUntil: 'load' }
    );
    await expect(page.getByTestId('auth-callback-error-banner')).toContainText('验证链接已失效或已使用');
    await expect(page.getByTestId('mygame-cloud-sync-panel')).toContainText('跨设备云同步');
    await assertNoHorizontalOverflow(page);

    const axeZhMobile = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeZhMobile.violations, 'Axe violations on zh-CN mobile My Game Cloud Sync + Banner').toEqual([]);

    await page.getByTestId('auth-error-dismiss').click();
    await expect(page.getByTestId('auth-callback-error-banner')).not.toBeVisible();

    await page.getByTestId('header-cloud-sync').click();
    await expect(page.getByTestId('account-sync-dialog')).toBeVisible();
    const axeZhDialog = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeZhDialog.violations, 'Axe violations on zh-CN mobile Account Dialog').toEqual([]);

    expect(consoleErrors).toEqual([]);
  });

  test('Gate 14: Friends Room Controls (mid-room settings, queued/live rebuys, host kick & seat management, WCAG 2.2 AA)', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (text.includes("WebSocket connection to 'wss://")) return;
      consoleErrors.push(text);
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=friends', { waitUntil: 'load' });

    // Create a 4-player private room with defaults (Brooklyn, 10/20, 100 BB, Balanced Bots)
    await page.locator('#host-seats').selectOption('4');
    await page.getByTestId('friends-create-btn').click();
    const roomCode = (await page.getByTestId('active-room-code').innerText()).trim();
    expect(roomCode).toMatch(/^TR-[A-Z0-9]{4}$/);

    // 1. Lobby mid-room controls: edit Venue, Blinds, Bot Tier -> applies immediately in lobby
    await page.getByTestId('friends-lobby-controls-btn').click();
    await expect(page.getByTestId('friends-room-controls-dialog')).toBeVisible();

    const axeLobbyRules = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeLobbyRules.violations, 'Axe violations on Lobby Room Controls (Rules)').toEqual([]);

    await page.getByTestId('rc-venue-select').selectOption('tokyo');
    await page.getByTestId('rc-blinds-50').click();
    await page.getByTestId('rc-bot-tier-sharp').click();
    await page.getByTestId('room-rules-apply-btn').click();
    await expect(page.getByTestId('room-rules-saved-feedback')).toBeVisible();

    // Switch to Seats & Rebuys tab -> add a lobby bot & swap its persona
    await page.getByTestId('room-controls-tab-seats').click();
    await page.getByTestId('friends-add-lobby-bot').click();
    await expect(page.getByTestId('room-seat-row-1')).toBeVisible();
    const initialBotRowText = await page.getByTestId('room-seat-row-1').innerText();
    await page.getByTestId('seat-swap-bot-1').click();
    const swappedBotRowText = await page.getByTestId('room-seat-row-1').innerText();
    expect(swappedBotRowText).not.toEqual(initialBotRowText);

    const axeLobbySeats = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeLobbySeats.violations, 'Axe violations on Lobby Room Controls (Seats)').toEqual([]);

    await page.getByTestId('room-controls-close').click();
    await expect(page.getByTestId('friends-room-controls-dialog')).not.toBeVisible();

    // Confirm lobby rules strip updated immediately
    const rulesStrip = page.getByTestId('friends-room-rules');
    await expect(rulesStrip).toContainText('Tokyo');
    await expect(rulesStrip).toContainText('25/50');
    await expect(rulesStrip).toContainText('Sharp Bots');

    // 2. Start dealing -> queue a mid-hand +50 BB rebuy & queue next-hand 50/100 blinds + 0.25 BB ante
    await page.getByTestId('friends-start-deal-btn').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();

    const foldBtn = page.getByTestId('action-fold');
    const checkCallBtn = page.getByTestId('action-check-call');
    const nextHandBtn = page.getByTestId('dock-next-hand');
    await expect(checkCallBtn.or(nextHandBtn)).toBeVisible({ timeout: 12_000 });

    await page.getByTestId('friends-quick-rebuy-btn').click();
    await expect(page.getByTestId('friends-room-controls-dialog')).toBeVisible();
    await expect(page.getByTestId('friends-self-rebuy-card')).toBeVisible();

    // Queue +50 BB rebuy
    await page.getByTestId('friends-rebuy-add50').click();
    if (await checkCallBtn.isVisible()) {
      await expect(page.getByTestId('friends-my-pending-rebuy')).toContainText('+50 BB');
    }

    // Queue next-hand structural rules (50/100 blinds + 0.25 BB ante)
    await page.getByTestId('room-controls-tab-rules').click();
    await page.getByTestId('rc-blinds-100').click();
    await page.getByTestId('rc-ante-0.25').click();
    await page.getByTestId('room-rules-apply-btn').click();
    await expect(page.getByTestId('room-pending-rules-banner')).toContainText('Blinds 50/100');
    await expect(page.getByTestId('room-pending-rules-banner')).toContainText('Ante 0.25 BB');

    await page.getByTestId('room-controls-close').click();

    // Finish Hand #1 to Showdown and deal Hand #2 -> queued rebuy & queued rules apply cleanly
    for (let step = 0; step < 8; step++) {
      await expect(checkCallBtn.or(nextHandBtn)).toBeVisible({ timeout: 12_000 });
      if (await nextHandBtn.isVisible()) break;
      if ((await foldBtn.isVisible()) && (await foldBtn.isEnabled())) {
        await foldBtn.click();
      } else {
        await checkCallBtn.click();
      }
    }
    await expect(nextHandBtn).toBeVisible({ timeout: 12_000 });
    await nextHandBtn.click();
    await expect(checkCallBtn.or(nextHandBtn)).toBeVisible({ timeout: 12_000 });

    await page.getByTestId('friends-room-controls-btn').click();
    await expect(page.getByTestId('room-seat-row-0')).toContainText('Rebought +50 BB');
    await page.getByTestId('room-controls-tab-rules').click();
    await expect(page.getByTestId('room-pending-rules-banner')).toHaveCount(0);
    await expect(page.getByTestId('rc-blinds-100')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('room-controls-close').click();

    // 3. Host Kick & Replace with Bot + Allow Rejoin (inject seated peer in Host session snapshot and reload)
    await page.evaluate(() => {
      const raw = window.sessionStorage.getItem('turnriver_friends_session_v1');
      if (!raw) throw new Error('Expected persisted Host session');
      const sess = JSON.parse(raw);
      sess.seatMeta[1] = {
        seatIndex: 1,
        kind: 'peer',
        peerId: 'peer-kick-test',
        clientToken: 'tok-kick-test',
        name: 'GuestBob',
        connected: true,
      };
      if (sess.table?.seats?.[1]) {
        sess.table.seats[1].name = 'GuestBob';
      }
      window.sessionStorage.setItem('turnriver_friends_session_v1', JSON.stringify(sess));
    });

    await page.reload({ waitUntil: 'load' });
    await expect(page.getByTestId('table-2d-stage')).toBeVisible({ timeout: 8_000 });

    await page.getByTestId('friends-room-controls-btn').click();
    await expect(page.getByTestId('room-seat-row-1')).toContainText('GuestBob');
    // Inline two-step Kick confirmation -> replaces peer with a Bot and adds to Kicked list
    await page.getByTestId('seat-kick-1').click();
    await expect(page.getByTestId('seat-confirm-kick-1')).toBeVisible();
    await page.getByTestId('seat-confirm-kick-1').click();

    await expect(page.getByTestId('room-seat-row-1')).toContainText('Bot');
    await expect(page.getByTestId('friends-kicked-list')).toContainText('GuestBob');

    // Allow Rejoin clears GuestBob from blocked list
    await page.getByTestId('allow-rejoin-tok-kick-test').click();
    await expect(page.getByTestId('friends-kicked-list')).toHaveCount(0);
    await page.getByTestId('room-controls-close').click();

    // 4. Mobile 390x844 zh-CN live room + Room Controls WCAG 2.2 AA & zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/?lang=zh-CN&room=${roomCode}`, { waitUntil: 'load' });
    await expect(page.getByTestId('table-2d-stage')).toBeVisible({ timeout: 8_000 });
    await assertNoHorizontalOverflow(page);

    await page.getByTestId('friends-room-controls-btn').click();
    await expect(page.getByTestId('friends-room-controls-dialog')).toBeVisible();
    await expect(page.getByTestId('friends-room-controls-dialog')).toContainText('房间管理与补码');
    const axeZhMobileModal = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeZhMobileModal.violations, 'Axe violations on zh-CN mobile Room Controls').toEqual([]);

    expect(consoleErrors).toEqual([]);
  });

  test('Gate 15: Keyboard shortcuts for Fold (F), Check/Call (C/X), and Raise (R / - / + / Esc / Enter) across Solo, Theater, and Friends', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (text.includes("WebSocket connection to 'wss://")) return;
      consoleErrors.push(text);
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=play&preset=heads_up');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();

    const foldBtn = page.getByTestId('action-fold');
    const checkCallBtn = page.getByTestId('action-check-call');
    const raiseBtn = page.getByTestId('action-raise');
    const nextHandBtn = page.getByTestId('dock-next-hand');
    const raiseDrawer = page.getByTestId('raise-sizing-drawer');
    const confirmRaiseBtn = page.getByTestId('confirm-raise-btn');

    // Wait for a decision point where Hero can Fold, Call, and Raise
    for (let attempt = 0; attempt < 10; attempt++) {
      await expect(foldBtn.or(nextHandBtn)).toBeVisible({ timeout: 10_000 });
      if ((await foldBtn.isVisible()) && (await foldBtn.isEnabled()) && (await raiseBtn.isVisible())) {
        break;
      }
      if (await nextHandBtn.isVisible()) {
        await nextHandBtn.click();
      } else if (await checkCallBtn.isVisible()) {
        await checkCallBtn.click();
      }
    }
    await expect(foldBtn).toBeEnabled({ timeout: 10_000 });
    await expect(checkCallBtn).toBeEnabled();
    await expect(raiseBtn).toBeVisible();

    // Verify ARIA keyshortcuts metadata & WCAG 2.2 AA contrast on keycap badges
    await expect(foldBtn).toHaveAttribute('aria-keyshortcuts', 'f');
    await expect(checkCallBtn).toHaveAttribute('aria-keyshortcuts', /c/);
    await expect(raiseBtn).toHaveAttribute('aria-keyshortcuts', 'r');

    const axePrimaryDock = await new AxeBuilder({ page })
      .include('[data-testid="table-action-dock"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axePrimaryDock.violations, 'Axe violations on TableActionDock with kbd badges').toEqual([]);

    // 1. Raise flow: R opens drawer, + / - adjusts size, Esc cancels drawer cleanly
    await page.keyboard.press('r');
    await expect(raiseDrawer).toBeVisible();
    await expect(confirmRaiseBtn).toHaveAttribute('aria-keyshortcuts', 'r Enter');

    const axeRaiseDrawer = await new AxeBuilder({ page })
      .include('[data-testid="table-action-dock"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeRaiseDrawer.violations, 'Axe violations on Raise Sizing Drawer').toEqual([]);

    const initialRaiseText = (await confirmRaiseBtn.textContent()) ?? '';
    await page.keyboard.press('+');
    await expect(confirmRaiseBtn).not.toHaveText(initialRaiseText);
    await page.keyboard.press('-');
    await expect(confirmRaiseBtn).toHaveText(initialRaiseText);

    // Pressing F while raise drawer is open must NOT accidentally fold
    await page.keyboard.press('f');
    await expect(raiseDrawer).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(raiseDrawer).not.toBeVisible();
    await expect(foldBtn).toBeVisible();

    // 2. Full-Viewport Table & Switcher Sheet guard: Esc closes raise drawer cleanly without leaving full-viewport table,
    // and pressing F while Table Switcher Sheet is open must NOT accidentally fold
    await expect(page.getByTestId('play-table-viewport')).toBeVisible();
    await page.keyboard.press('r');
    await expect(raiseDrawer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(raiseDrawer).not.toBeVisible();
    await expect(page.getByTestId('play-table-viewport')).toBeVisible();

    await page.getByTestId('table-switcher-trigger').click();
    await expect(page.getByTestId('table-switcher-sheet')).toBeVisible();
    await page.keyboard.press('f');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('table-switcher-sheet')).not.toBeVisible();
    await expect(foldBtn).toBeEnabled();

    // 3. Dialog guard: pressing F while Table Settings modal is open must NOT fold
    await page.getByTestId('open-table-settings').click();
    await expect(page.getByTestId('table-settings-dialog')).toBeVisible();
    await page.keyboard.press('f');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('table-settings-dialog')).not.toBeVisible();
    await expect(foldBtn).toBeEnabled();

    // 4. R -> R confirms Raise; then Z rewinds back to Hero's turn
    const potBeforeRaise = (await page.getByTestId('table-pot-pill').textContent()) ?? '';
    await page.keyboard.press('r');
    await expect(raiseDrawer).toBeVisible();
    await page.keyboard.press('r');
    await expect(raiseDrawer).not.toBeVisible();
    await expect(page.getByTestId('action-rewind')).toBeEnabled({ timeout: 10_000 });
    await expect(page.getByTestId('table-pot-pill')).not.toHaveText(potBeforeRaise);

    // Rewind to exact decision point -> press F to Fold -> immediate Heads-Up showdown
    await page.keyboard.press('z');
    await expect(foldBtn).toBeEnabled({ timeout: 5_000 });
    await page.keyboard.press('f');
    await expect(nextHandBtn).toBeVisible({ timeout: 10_000 });
    await expect(nextHandBtn).toHaveAttribute('aria-keyshortcuts', 'Enter Space');

    const axeShowdownDock = await new AxeBuilder({ page })
      .include('[data-testid="table-action-dock"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeShowdownDock.violations, 'Axe violations on Showdown dock with Enter badge').toEqual([]);

    // Rewind again -> press C to Call/Check cleanly
    await page.keyboard.press('z');
    await expect(checkCallBtn).toBeEnabled({ timeout: 5_000 });
    await page.keyboard.press('c');
    await expect(page.getByTestId('action-rewind')).toBeEnabled({ timeout: 10_000 });

    // Rewind -> press F to reach Showdown -> press Enter to Deal Next Hand cleanly
    await page.keyboard.press('z');
    await expect(foldBtn).toBeEnabled({ timeout: 5_000 });
    const handMatch = (await page.locator('body').innerText()).match(/Hand (\d+)/);
    const currentHandNum = handMatch ? Number(handMatch[1]) : 1;
    await page.keyboard.press('f');
    await expect(nextHandBtn).toBeVisible({ timeout: 10_000 });
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
    await page.keyboard.press('Enter');
    await expect(page.getByText(new RegExp(`Hand ${currentHandNum + 1}\\b`))).toBeVisible({
      timeout: 10_000,
    });

    // 5. Friends table: typing "fcr" in table chat never triggers table actions; blurring lets R/Esc/C act
    await page.goto('/?view=friends');
    await page.getByTestId('friends-create-btn').click();
    await page.getByTestId('friends-start-deal-btn').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();

    for (let attempt = 0; attempt < 8; attempt++) {
      await expect(checkCallBtn.or(nextHandBtn)).toBeVisible({ timeout: 12_000 });
      if (await checkCallBtn.isVisible()) break;
      await nextHandBtn.click();
    }
    await expect(checkCallBtn).toBeVisible({ timeout: 12_000 });

    // Open table chat and type f, c, r inside the chat input
    await page.getByRole('button', { name: /Chat/i }).click();
    const chatInput = page.locator('input[name="chatMessage"]');
    await expect(chatInput).toBeVisible();
    await chatInput.focus();
    await page.keyboard.type('fcr');
    await expect(chatInput).toHaveValue('fcr');
    await expect(raiseDrawer).not.toBeVisible();
    await expect(checkCallBtn).toBeVisible();

    // Blur chat input -> shortcuts work normally on Friends table
    await chatInput.blur();
    if (await raiseBtn.isVisible()) {
      await page.keyboard.press('r');
      await expect(raiseDrawer).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(raiseDrawer).not.toBeVisible();
    }
    await page.keyboard.press('c');

    expect(consoleErrors).toEqual([]);
  });

  test('Gate 16: Club Championship Cup eliminated players, unique positions, bust-out showdown & live Cup pill (2D, 3D, EN, zh-CN & mobile)', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=play&preset=cup_champ_6&venue=brooklyn');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();

    // 1. Initial hand: Cup pill shows 6/6 Left, Lv.1, 10/20, and 6 unique position badges
    const cupPill = page.getByTestId('table-cup-pill');
    await expect(cupPill).toBeVisible();
    await expect(cupPill).toContainText('6/6');
    await expect(cupPill).toContainText('Left');
    await expect(cupPill).toContainText('Lv.1');
    await expect(cupPill).toContainText('10/20');
    const positionBadges = page.locator('[data-testid^="seat-position-"]');
    await expect(positionBadges).toHaveCount(6);
    const initialPositions = (await positionBadges.allInnerTexts()).map((t) => t.trim()).sort();
    expect(initialPositions).toEqual(['BB', 'BTN', 'CO', 'HJ', 'SB', 'UTG']);

    // Wait for Hand 1 snapshot to persist, then mutate into Hand 6 (Lv.2, 15/30) with seats 2 & 4 eliminated
    // (holding stale positions), seat 1 alive-but-folded, and seats 0/1/3/5 holding unique BTN/SB/BB/CO.
    await page.waitForFunction(() => Boolean(window.localStorage.getItem('turnriver_active_table_v1')));
    await page.evaluate(() => {
      const raw = window.localStorage.getItem('turnriver_active_table_v1');
      if (!raw) throw new Error('Expected turnriver_active_table_v1 in localStorage');
      const snap = JSON.parse(raw);
      snap.table.handNumber = 6;
      snap.table.phase = 'FLOP';
      snap.table.buttonSeatIndex = 0;
      snap.table.actingSeatIndex = 0;
      snap.table.potBb = 6;
      snap.table.currentBetBb = 0;
      snap.table.board = [
        { rank: 'A', suit: 's' },
        { rank: '9', suit: 'h' },
        { rank: '4', suit: 'd' },
      ];
      const activeHands: Array<[{ rank: string; suit: string }, { rank: string; suit: string }]> = [
        [
          { rank: 'A', suit: 'c' },
          { rank: 'K', suit: 'd' },
        ],
        [
          { rank: 'Q', suit: 'h' },
          { rank: 'J', suit: 'h' },
        ],
        [
          { rank: 'T', suit: 's' },
          { rank: '9', suit: 's' },
        ],
        [
          { rank: '7', suit: 'c' },
          { rank: '7', suit: 'd' },
        ],
      ];
      snap.table.seats[0] = {
        ...snap.table.seats[0],
        position: 'BTN',
        stackBb: 85,
        streetBetBb: 0,
        folded: false,
        allIn: false,
        cards: activeHands[0],
      };
      snap.table.seats[1] = {
        ...snap.table.seats[1],
        position: 'SB',
        stackBb: 65,
        streetBetBb: 0,
        folded: true,
        allIn: false,
        cards: activeHands[1],
      };
      snap.table.seats[2] = {
        ...snap.table.seats[2],
        position: 'BB', // stale position that must be hidden
        stackBb: 0,
        streetBetBb: 0,
        folded: true,
        allIn: false,
        cards: null,
        lastActionText: 'Eliminated',
      };
      snap.table.seats[3] = {
        ...snap.table.seats[3],
        position: 'BB',
        stackBb: 72,
        streetBetBb: 0,
        folded: false,
        allIn: false,
        cards: activeHands[2],
      };
      snap.table.seats[4] = {
        ...snap.table.seats[4],
        position: 'BTN', // stale position that must be hidden
        stackBb: 0,
        streetBetBb: 0,
        folded: true,
        allIn: false,
        cards: null,
        lastActionText: 'Eliminated',
      };
      snap.table.seats[5] = {
        ...snap.table.seats[5],
        position: 'CO',
        stackBb: 78,
        streetBetBb: 0,
        folded: false,
        allIn: false,
        cards: activeHands[3],
      };
      snap.table.winnerSeatIndices = [];
      snap.settledHandNumber = 5;
      window.localStorage.setItem('turnriver_active_table_v1', JSON.stringify(snap));
    });

    // 2. Reload in 2D EN: verify Cup pill, eliminated styling/badges, zero duplicate positions, alive fold intact
    await page.reload();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(cupPill).toContainText('4/6 Left');
    await expect(cupPill).toContainText('2 Out');
    await expect(cupPill).toContainText('Lv.2');
    await expect(cupPill).toContainText('15/30');

    await expect(page.getByTestId('opponent-seat-2')).toHaveAttribute('data-eliminated', 'true');
    await expect(page.getByTestId('opponent-seat-4')).toHaveAttribute('data-eliminated', 'true');
    await expect(page.getByTestId('eliminated-badge-2')).toContainText('Eliminated');
    await expect(page.getByTestId('eliminated-badge-4')).toContainText('Eliminated');
    await expect(page.getByTestId('eliminated-badge-2')).not.toContainText('Folded');
    await expect(page.getByTestId('eliminated-badge-4')).not.toContainText('Folded');

    await expect(page.getByTestId('seat-position-2')).toHaveCount(0);
    await expect(page.getByTestId('seat-position-4')).toHaveCount(0);
    await expect(positionBadges).toHaveCount(4);
    const activePositions = (await positionBadges.allInnerTexts()).map((t) => t.trim()).sort();
    expect(activePositions).toEqual(['BB', 'BTN', 'CO', 'SB']);

    // Alive folded seat 1 keeps its position badge and Folded tag
    await expect(page.getByTestId('seat-position-1')).toBeVisible();
    await expect(page.getByTestId('opponent-seat-1')).toContainText('Folded');
    await expect(page.getByTestId('opponent-seat-1')).not.toHaveAttribute('data-eliminated', 'true');

    // Clicking eliminated opponent seat 2 opens BotBioDialog showing eliminated notice
    await page.getByTestId('opponent-seat-2').locator('button').click();
    const bioDialog = page.locator('dialog[open]');
    await expect(bioDialog).toBeVisible();
    await expect(bioDialog).toContainText('Eliminated from this Cup');
    await bioDialog.getByRole('button', { name: 'Close' }).click();
    await expect(bioDialog).toBeHidden();

    // 3. Switch to 3D view: projected eliminated seats show Eliminated and hide stale position badges
    await page.getByTestId('toggle-view-3d').click();
    await expect(page.getByTestId('projected-seat-2')).toHaveAttribute('data-eliminated', 'true', {
      timeout: 15_000,
    });
    await expect(page.getByTestId('projected-seat-4')).toHaveAttribute('data-eliminated', 'true');
    await expect(page.getByTestId('eliminated-badge-2')).toContainText('Eliminated');
    await expect(page.getByTestId('eliminated-badge-4')).toContainText('Eliminated');
    await expect(page.getByTestId('seat-position-2')).toHaveCount(0);
    await expect(page.getByTestId('seat-position-4')).toHaveCount(0);

    // 4. Switch back to 2D and inject bust-out SHOWDOWN hand where seat 3 busts (stackBb: 0, cards !== null)
    await page.getByTestId('toggle-view-2d').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await page.evaluate(() => {
      const raw = window.localStorage.getItem('turnriver_active_table_v1');
      if (!raw) throw new Error('Expected turnriver_active_table_v1 in localStorage');
      const snap = JSON.parse(raw);
      snap.table.phase = 'SHOWDOWN';
      snap.table.actingSeatIndex = null;
      snap.table.board = [
        { rank: 'A', suit: 's' },
        { rank: '9', suit: 'h' },
        { rank: '4', suit: 'd' },
        { rank: '2', suit: 'c' },
        { rank: '8', suit: 's' },
      ];
      snap.table.seats[0].stackBb = 157;
      snap.table.seats[0].folded = false;
      snap.table.seats[3].stackBb = 0;
      snap.table.seats[3].folded = false;
      snap.table.seats[3].allIn = true;
      snap.table.seats[3].cards = [
        { rank: 'T', suit: 's' },
        { rank: '9', suit: 's' },
      ];
      snap.table.winnerSeatIndices = [0];
      snap.settledHandNumber = snap.table.handNumber;
      window.localStorage.setItem('turnriver_active_table_v1', JSON.stringify(snap));
    });
    await page.reload();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();

    await expect(page.getByTestId('eliminated-badge-3')).toContainText('Eliminated');
    const winnerBanner = page.getByTestId('table-winner-banner');
    await expect(winnerBanner).toBeVisible();
    await expect(winnerBanner).toContainText('Chloe Park eliminated');
    // Previously-eliminated seats (cards === null) must not repeat in winner banner
    await expect(winnerBanner).not.toContainText('Tex');
    await expect(winnerBanner).not.toContainText('Viktor');
    await expect(cupPill).toContainText('3/6 Left');
    await expect(cupPill).toContainText('3 Out');

    // 5. Reload in zh-CN: verify localized eliminated badge & Cup pill
    await page.goto('/?lang=zh-CN&view=play&preset=cup_champ_6&venue=brooklyn');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.getByTestId('table-cup-pill')).toContainText('剩余 3/6 人');
    await expect(page.getByTestId('table-cup-pill')).toContainText('3 淘汰');
    await expect(page.getByTestId('table-cup-pill')).toContainText('Lv.2');
    await expect(page.getByTestId('eliminated-badge-2')).toContainText('已淘汰');
    await expect(page.getByTestId('eliminated-badge-3')).toContainText('已淘汰');
    await expect(page.getByTestId('table-winner-banner')).toContainText('已淘汰');

    // 6. Mobile 390x844: zero overflow, Cup pill shows 3/6, eliminated badge visible inside viewport
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page);
    const mobileVerticalOverflow = await page.evaluate(
      () => document.documentElement.scrollHeight - document.documentElement.clientHeight
    );
    expect(mobileVerticalOverflow).toBeLessThanOrEqual(2);
    await expect(page.getByTestId('table-cup-pill')).toBeVisible();
    await expect(page.getByTestId('table-cup-pill')).toContainText('3/6');
    const elimBox = await page.getByTestId('eliminated-badge-2').boundingBox();
    expect(elimBox).not.toBeNull();
    expect(elimBox!.x).toBeGreaterThanOrEqual(0);
    expect(elimBox!.x + elimBox!.width).toBeLessThanOrEqual(390);
    expect(elimBox!.y).toBeGreaterThanOrEqual(0);
    expect(elimBox!.y + elimBox!.height).toBeLessThanOrEqual(844);

    // 7. Cup final-street Rewind: calling to bust shows BOTH Play New Cup and Rewind; rewinding restores River & folding continues
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=play&preset=cup_champ_6&venue=brooklyn');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await page.waitForFunction(() => Boolean(window.localStorage.getItem('turnriver_active_table_v1')));
    await page.evaluate(() => {
      const raw = window.localStorage.getItem('turnriver_active_table_v1');
      if (!raw) throw new Error('Expected turnriver_active_table_v1 in localStorage');
      const snap = JSON.parse(raw);
      snap.table.handNumber = 12;
      snap.table.phase = 'RIVER';
      snap.table.buttonSeatIndex = 0;
      snap.table.actingSeatIndex = 0;
      snap.table.potBb = 100;
      snap.table.currentBetBb = 20;
      snap.table.minRaiseBb = 40;
      snap.table.lastFullRaiseIncrementBb = 20;
      snap.table.board = [
        { rank: 'A', suit: 'd' },
        { rank: 'K', suit: 'd' },
        { rank: '9', suit: 'c' },
        { rank: '4', suit: 's' },
        { rank: '2', suit: 'c' },
      ];
      snap.table.seats[0] = {
        ...snap.table.seats[0],
        position: 'BTN',
        stackBb: 20,
        streetBetBb: 0,
        totalInvestedBb: 30,
        folded: false,
        allIn: false,
        actedThisStreet: false,
        cards: [
          { rank: '7', suit: 'c' },
          { rank: '2', suit: 'd' },
        ],
      };
      for (const idx of [1, 2, 4, 5]) {
        snap.table.seats[idx] = {
          ...snap.table.seats[idx],
          stackBb: 0,
          streetBetBb: 0,
          totalInvestedBb: 0,
          folded: true,
          allIn: false,
          actedThisStreet: true,
          cards: null,
          lastActionText: 'Eliminated',
        };
      }
      snap.table.seats[3] = {
        ...snap.table.seats[3],
        position: 'BB',
        stackBb: 230,
        streetBetBb: 20,
        totalInvestedBb: 50,
        folded: false,
        allIn: false,
        actedThisStreet: true,
        cards: [
          { rank: 'A', suit: 's' },
          { rank: 'K', suit: 's' },
        ],
      };
      snap.table.winnerSeatIndices = [];
      snap.settledHandNumber = 11;
      window.localStorage.setItem('turnriver_active_table_v1', JSON.stringify(snap));
    });
    await page.reload();
    await expect(page.getByTestId('action-check-call')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('action-check-call').click();

    await expect(page.getByTestId('dock-restart-cup')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('eliminated-badge-0')).toBeVisible();
    const cupRewindBtn = page.getByTestId('action-rewind');
    await expect(cupRewindBtn).toBeVisible();
    await expect(cupRewindBtn).toBeEnabled();

    await cupRewindBtn.click();
    await expect(page.getByTestId('dock-restart-cup')).not.toBeVisible();
    await expect(page.getByTestId('action-fold')).toBeVisible({ timeout: 5_000 });
    await expect(page.getByTestId('action-check-call')).toBeVisible();

    await page.getByTestId('action-fold').click();
    await expect(page.getByTestId('dock-next-hand')).toBeVisible({ timeout: 10_000 });

    expect(consoleErrors).toEqual([]);
  });

  test('Gate 17: Home Club Cup direct entry (above the fold EN/zh-CN) & opponent seat inspect cue (2D, 3D & Friends)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (text.includes("WebSocket connection to 'wss://")) return;
      consoleErrors.push(text);
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    // 1. Home Club Cup direct entry above the fold on Desktop (1280x800) & Mobile (390x844)
    for (const vp of [
      { width: 1280, height: 800, label: 'desktop' },
      { width: 390, height: 844, label: 'mobile' },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      const entry = page.getByTestId('home-club-cup-entry');
      const sprintBtn = page.getByTestId('home-start-cup-sprint');
      const champBtn = page.getByTestId('home-start-cup-champ');
      await expect(entry).toBeVisible();
      await expect(sprintBtn).toBeVisible();
      await expect(champBtn).toBeVisible();
      await assertNoHorizontalOverflow(page);

      const entryBox = await entry.boundingBox();
      const sprintBox = await sprintBtn.boundingBox();
      const champBox = await champBtn.boundingBox();
      expect(entryBox, `${vp.label}: missing home-club-cup-entry box`).not.toBeNull();
      expect(sprintBox && sprintBox.height >= 44, `${vp.label}: sprint button height < 44px`).toBe(true);
      expect(champBox && champBox.height >= 44, `${vp.label}: champ button height < 44px`).toBe(true);
      if (entryBox) {
        expect(
          entryBox.y + entryBox.height,
          `${vp.label}: home-club-cup-entry pushed below fold (${entryBox.y + entryBox.height} > ${vp.height})`
        ).toBeLessThanOrEqual(vp.height);
      }
    }

    // Launch 3-Seat Sprint Cup directly from Home
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.getByTestId('home-start-cup-sprint').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(2);
    await expect(page.getByTestId('table-cup-pill')).toBeVisible();
    await expect(page.getByTestId('table-cup-pill')).toContainText('3/3');

    // Launch 6-Seat Club Cup directly from Home
    await page.goto('/');
    await page.getByTestId('home-start-cup-champ').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.locator('[data-testid^="opponent-seat-"]')).toHaveCount(5);
    await expect(page.getByTestId('table-cup-pill')).toBeVisible();
    await expect(page.getByTestId('table-cup-pill')).toContainText('6/6');

    // zh-CN mobile check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?lang=zh-CN');
    await expect(page.getByTestId('home-club-cup-entry')).toContainText('俱乐部杯赛');
    await expect(page.getByTestId('home-start-cup-sprint')).toContainText('3人极速杯');
    await expect(page.getByTestId('home-start-cup-champ')).toContainText('6人锦标杯');
    await assertNoHorizontalOverflow(page);

    // 2. Opponent seat tap-to-inspect cue (2D Solo, 3D Solo, Friends negative check)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?view=play&preset=welcome_6max');
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    const cues2D = page.locator('[data-testid^="seat-inspect-cue-"]');
    await expect(cues2D).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await expect(cues2D.nth(i)).toBeVisible();
    }
    await page.getByTestId('opponent-seat-1').locator('button').click();
    const dialog2D = page.locator('dialog[open]');
    await expect(dialog2D).toBeVisible();
    await dialog2D.getByRole('button', { name: /Close|关闭/i }).click();
    await expect(dialog2D).toBeHidden();

    // 3D Solo
    await page.getByTestId('toggle-view-3d').click();
    await expect(page.getByTestId('threejs-poker-canvas')).toBeVisible({ timeout: 15_000 });
    const cues3D = page.locator('[data-testid^="seat-inspect-cue-"]');
    await expect(cues3D).toHaveCount(5, { timeout: 10_000 });
    await page.getByTestId('projected-seat-1').click();
    const dialog3D = page.locator('dialog[open]');
    await expect(dialog3D).toBeVisible();
    await dialog3D.getByRole('button', { name: /Close|关闭/i }).click();
    await expect(dialog3D).toBeHidden();

    // Friends negative check (non-clickable seats must NOT render inspect cues in 3D or 2D)
    await page.goto('/?view=friends');
    await page.getByTestId('friends-create-btn').click();
    await expect(page.getByTestId('active-room-code')).toContainText(/^TR-[A-Z0-9]{4}$/);
    await page.getByTestId('friends-start-deal-btn').click();
    await expect(page.getByTestId('threejs-poker-canvas')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-testid^="seat-inspect-cue-"]')).toHaveCount(0);
    await page.getByTestId('toggle-view-2d').click();
    await expect(page.getByTestId('table-2d-stage')).toBeVisible();
    await expect(page.locator('[data-testid^="seat-inspect-cue-"]')).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });
});
