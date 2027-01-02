import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

interface WireRecord {
  topic: string;
  event: string;
  payload: unknown;
}

interface RelayMember {
  topic: string;
  peerId: string;
  meta: { pk?: string; joinedAt?: number };
  deliver: (msg: unknown) => Promise<void>;
}

/**
 * Shared Playwright-side pub/sub + Presence hub for isolated BrowserContexts.
 * Uses the real WebCrypto ECDH (P-256) + AES-GCM (256-bit) encryption inside each
 * browser context via `src/multiplayer/friendsMockChannel.ts`, while recording
 * raw wire envelopes for strict E2E encryption & privacy assertions.
 */
function createFriendsRoomRelay() {
  const topics = new Map<string, Map<string, RelayMember>>();
  const wireLog: WireRecord[] = [];
  let memberCounter = 0;

  const deliverSafe = (member: RelayMember, msg: unknown) => {
    void member.deliver(msg).catch(() => {
      // Page may have navigated or closed while message was in flight
    });
  };

  const getPeersSnapshot = (topic: string) => {
    const map = topics.get(topic);
    const out: Record<string, { pk?: string; joinedAt?: number }> = {};
    if (!map) return out;
    for (const [pid, m] of map.entries()) {
      out[pid] = m.meta;
    }
    return out;
  };

  const leaveMember = (topic: string, peerId: string) => {
    const map = topics.get(topic);
    if (!map || !map.delete(peerId)) return;
    if (map.size === 0) {
      topics.delete(topic);
      return;
    }
    for (const peer of map.values()) {
      deliverSafe(peer, { kind: 'presence_leave', peerId });
    }
  };

  const attachPage = async (page: Page) => {
    const myMembers = new Set<{ topic: string; peerId: string }>();
    const bindingName = `__trRelayDeliver_${++memberCounter}`;

    await page.exposeFunction(
      '__trRelayHostJoin',
      (topic: string, peerId: string, meta: { pk?: string; joinedAt?: number }) => {
        let map = topics.get(topic);
        if (!map) {
          map = new Map();
          topics.set(topic, map);
        }
        const member: RelayMember = {
          topic,
          peerId,
          meta,
          deliver: (msg: unknown) =>
            page.evaluate(
              ({ fn, pId, m }) => {
                const win = window as unknown as Record<
                  string,
                  ((peerId: string, msg: unknown) => void) | undefined
                >;
                win[fn]?.(pId, m);
              },
              { fn: bindingName, pId: peerId, m: msg }
            ),
        };
        map.set(peerId, member);
        myMembers.add({ topic, peerId });

        // Send full presence sync to the joining peer
        deliverSafe(member, {
          kind: 'presence_sync',
          peers: getPeersSnapshot(topic),
        });
        // Notify existing peers
        for (const [otherId, other] of map.entries()) {
          if (otherId === peerId) continue;
          deliverSafe(other, {
            kind: 'presence_join',
            peerId,
            meta,
          });
        }
      }
    );

    await page.exposeFunction(
      '__trRelayHostBroadcast',
      (topic: string, event: string, payload: unknown) => {
        wireLog.push({ topic, event, payload });
        const map = topics.get(topic);
        if (!map) return;
        for (const member of map.values()) {
          deliverSafe(member, { kind: 'broadcast', event, payload });
        }
      }
    );

    await page.exposeFunction('__trRelayHostLeave', (topic: string, peerId: string) => {
      leaveMember(topic, peerId);
    });

    page.on('close', () => {
      for (const m of myMembers) {
        leaveMember(m.topic, m.peerId);
      }
      myMembers.clear();
    });

    await page.addInitScript(
      ({ fnName }) => {
        const handlers = new Map<string, (msg: unknown) => void>();
        const win = window as unknown as Record<string, unknown>;
        win[fnName] = (peerId: string, msg: unknown) => {
          handlers.get(peerId)?.(msg);
        };
        win.__TURNRIVER_FRIENDS_RELAY__ = {
          join(
            topic: string,
            peerId: string,
            meta: { pk: string; joinedAt: number },
            onMessage: (msg: unknown) => void
          ) {
            handlers.set(peerId, onMessage);
            const joinFn = win.__trRelayHostJoin as (
              t: string,
              p: string,
              m: { pk: string; joinedAt: number }
            ) => Promise<void>;
            void joinFn(topic, peerId, meta);
            return () => {
              handlers.delete(peerId);
            };
          },
          broadcast(topic: string, event: string, payload: unknown) {
            const bFn = win.__trRelayHostBroadcast as (
              t: string,
              e: string,
              p: unknown
            ) => Promise<void>;
            void bFn(topic, event, payload);
          },
          leave(topic: string, peerId: string) {
            handlers.delete(peerId);
            const lFn = win.__trRelayHostLeave as (t: string, p: string) => Promise<void>;
            void lFn(topic, peerId);
          },
        };
      },
      { fnName: bindingName }
    );
  };

  const simulatePresenceBlip = (roomCode: string, targetPeerId?: string) => {
    const topic = `turnriver:room:${roomCode.trim().toUpperCase()}`;
    const map = topics.get(topic);
    if (!map) return;
    const blipId =
      targetPeerId ?? Array.from(map.keys()).find((id) => id !== Array.from(map.keys())[0]);
    if (!blipId) return;
    for (const [peerId, member] of map.entries()) {
      if (peerId === blipId) continue;
      deliverSafe(member, { kind: 'presence_leave', peerId: blipId });
    }
  };

  const getPeerIds = (roomCode: string) => {
    const topic = `turnriver:room:${roomCode.trim().toUpperCase()}`;
    const map = topics.get(topic);
    return map ? Array.from(map.keys()) : [];
  };

  return {
    attachPage,
    wireLog,
    simulatePresenceBlip,
    getPeerIds,
  };
}

async function openPlayerPage(
  browser: Browser,
  relay: ReturnType<typeof createFriendsRoomRelay>,
  viewport = { width: 1280, height: 800 }
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await relay.attachPage(page);
  return { context, page };
}

async function readHeroCardLabels(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const zone = document.querySelector('[data-testid="hero-seat-zone"]');
    if (!zone) return [];
    const cards = Array.from(zone.querySelectorAll('[role="img"][aria-label]'));
    return cards
      .map((el) => el.getAttribute('aria-label') ?? '')
      .filter((label) => !label.includes('Face-down') && !label.includes('背面') && label.includes(' of '));
  });
}

async function actUntilShowdown(pages: Page[], maxSteps = 20): Promise<void> {
  for (let step = 0; step < maxSteps; step++) {
    let anyNext = false;
    for (const p of pages) {
      if (await p.getByTestId('dock-next-hand').isVisible().catch(() => false)) {
        anyNext = true;
        break;
      }
    }
    if (anyNext) return;

    let acted = false;
    for (const p of pages) {
      const foldBtn = p.getByTestId('action-fold');
      const checkCallBtn = p.getByTestId('action-check-call');
      if (await checkCallBtn.isVisible().catch(() => false)) {
        if ((await foldBtn.isVisible().catch(() => false)) && (await foldBtn.isEnabled().catch(() => false))) {
          await foldBtn.click();
        } else {
          await checkCallBtn.click();
        }
        acted = true;
        await p.waitForTimeout(180);
        break;
      }
    }
    if (!acted) {
      await pages[0].waitForTimeout(200);
    }
  }
}

test.describe('Play with Friends Multi-Context E2E (Encrypted Realtime Relay)', () => {
  test('2-context encrypted multi-hand play, wire privacy, Presence blip & Guest showdown dock', async ({
    browser,
  }) => {
    const relay = createFriendsRoomRelay();
    const host = await openPlayerPage(browser, relay);
    const guest = await openPlayerPage(browser, relay);

    try {
      // Host creates 2-player human-only room (fillWithBots off)
      await host.page.goto('/?view=friends', { waitUntil: 'load' });
      await host.page.locator('#friends-nickname').fill('AliceHost');
      await host.page.locator('#host-seats').selectOption('2');
      await host.page.getByTestId('friends-fill-bots-toggle').uncheck();
      await host.page.getByTestId('friends-create-btn').click();
      const roomCode = (await host.page.getByTestId('active-room-code').innerText()).trim();
      expect(roomCode).toMatch(/^TR-[A-Z0-9]{4}$/);

      // Guest joins via invite URL
      await guest.page.goto(`/?room=${roomCode}`, { waitUntil: 'load' });
      await guest.page.locator('#friends-nickname').fill('BobGuest');
      await guest.page.getByTestId('friends-join-btn').click();

      await expect(host.page.getByTestId('friends-waiting-room')).toContainText('BobGuest');
      await expect(guest.page.getByTestId('friends-waiting-room')).toContainText('AliceHost');

      // Start Hand #1
      await host.page.getByTestId('friends-start-deal-btn').click();
      await expect(host.page.getByTestId('table-2d-stage')).toBeVisible();
      await expect(guest.page.getByTestId('table-2d-stage')).toBeVisible();

      await expect.poll(() => readHeroCardLabels(host.page).then((c) => c.length)).toBe(2);
      await expect.poll(() => readHeroCardLabels(guest.page).then((c) => c.length)).toBe(2);

      const hostCardsH1 = await readHeroCardLabels(host.page);
      const guestCardsH1 = await readHeroCardLabels(guest.page);
      expect(hostCardsH1).not.toEqual(guestCardsH1);

      // Verify raw wire privacy: cards events MUST be encrypted envelopes (v:1) with zero plaintext cards
      const cardPackets = relay.wireLog.filter((w) => w.event === 'cards');
      expect(cardPackets.length).toBeGreaterThanOrEqual(1);
      for (const pkt of cardPackets) {
        const env = pkt.payload as Record<string, unknown>;
        expect(env.v).toBe(1);
        expect(typeof env.iv).toBe('string');
        expect(typeof env.ct).toBe('string');
        const raw = JSON.stringify(pkt.payload);
        expect(raw).not.toContain('"rank"');
        expect(raw).not.toContain('"suit"');
      }

      // Verify public state snapshots never leak revealedCards pre-showdown
      const statePackets = relay.wireLog.filter((w) => w.event === 'state');
      for (const pkt of statePackets) {
        const env = pkt.payload as { data?: { phase?: string; seats?: Array<{ revealedCards: unknown }> } };
        if (env.data?.phase === 'PREFLOP') {
          for (const s of env.data.seats ?? []) {
            expect(s.revealedCards).toBeNull();
          }
        }
      }

      // Finish Hand #1 -> Host sees Deal Next Hand, Guest sees waiting bar (NOT dead Deal Next Hand button)
      await actUntilShowdown([host.page, guest.page]);
      await expect(host.page.getByTestId('dock-next-hand')).toBeVisible({ timeout: 10_000 });
      await expect(guest.page.getByTestId('dock-waiting-bar')).toBeVisible({ timeout: 10_000 });
      await expect(guest.page.getByTestId('dock-next-hand')).toHaveCount(0);

      // Simulate transient Presence blip before dealing Hand #2 & Hand #3
      relay.simulatePresenceBlip(roomCode);
      await host.page.waitForTimeout(250);

      const seenGuestHands = new Set<string>([guestCardsH1.join('|')]);

      // Deal Hand #2
      await host.page.getByTestId('dock-next-hand').click();
      await expect(host.page.getByTestId('table-floating-header')).toContainText('Hand 2');
      await expect(guest.page.getByTestId('table-floating-header')).toContainText('Hand 2');
      await expect.poll(() => readHeroCardLabels(guest.page).then((c) => c.length)).toBe(2);
      const guestCardsH2 = await readHeroCardLabels(guest.page);
      seenGuestHands.add(guestCardsH2.join('|'));

      await actUntilShowdown([host.page, guest.page]);
      await expect(host.page.getByTestId('dock-next-hand')).toBeVisible({ timeout: 10_000 });

      // Simulate another Presence blip before Hand #3
      relay.simulatePresenceBlip(roomCode);
      await host.page.waitForTimeout(250);

      // Deal Hand #3
      await host.page.getByTestId('dock-next-hand').click();
      await expect(host.page.getByTestId('table-floating-header')).toContainText('Hand 3');
      await expect(guest.page.getByTestId('table-floating-header')).toContainText('Hand 3');
      await expect.poll(() => readHeroCardLabels(guest.page).then((c) => c.length)).toBe(2);
      const guestCardsH3 = await readHeroCardLabels(guest.page);
      seenGuestHands.add(guestCardsH3.join('|'));

      // Across 3 fresh random hands, Guest must receive real non-frozen cards (at least 2 distinct hands)
      expect(seenGuestHands.size).toBeGreaterThanOrEqual(2);
      // Verify Guest is still able to see waiting/action dock cleanly and never flagged permanently stuck
      const guestActOrWait = guest.page
        .getByTestId('action-check-call')
        .or(guest.page.getByTestId('dock-waiting-bar'))
        .or(guest.page.getByText(/Waiting for/i));
      await expect(guestActOrWait.first()).toBeVisible();
    } finally {
      await guest.context.close();
      await host.context.close();
    }
  });

  test('mid-hand Guest tab reload and Host tab reload recover exact seat, cards, and playability', async ({
    browser,
  }) => {
    const relay = createFriendsRoomRelay();
    const host = await openPlayerPage(browser, relay);
    const guest = await openPlayerPage(browser, relay);

    try {
      await host.page.goto('/?view=friends', { waitUntil: 'load' });
      await host.page.locator('#friends-nickname').fill('HostReload');
      await host.page.locator('#host-seats').selectOption('2');
      await host.page.getByTestId('friends-fill-bots-toggle').uncheck();
      await host.page.getByTestId('friends-create-btn').click();
      const roomCode = (await host.page.getByTestId('active-room-code').innerText()).trim();

      await guest.page.goto(`/?room=${roomCode}`, { waitUntil: 'load' });
      await guest.page.locator('#friends-nickname').fill('GuestReload');
      await guest.page.getByTestId('friends-join-btn').click();
      await expect(host.page.getByTestId('friends-waiting-room')).toContainText('GuestReload');

      await host.page.getByTestId('friends-start-deal-btn').click();
      await expect.poll(() => readHeroCardLabels(guest.page).then((c) => c.length)).toBe(2);
      const guestCardsBefore = await readHeroCardLabels(guest.page);

      // 1. Mid-hand Guest tab reload
      await guest.page.reload({ waitUntil: 'load' });
      await expect(guest.page.getByTestId('table-2d-stage')).toBeVisible({ timeout: 10_000 });
      await expect.poll(() => readHeroCardLabels(guest.page).then((c) => c.length)).toBe(2);
      const guestCardsAfter = await readHeroCardLabels(guest.page);
      expect(guestCardsAfter).toEqual(guestCardsBefore);

      // 2. Mid-hand Host tab reload (Guest stays open & self-heals to online)
      await host.page.reload({ waitUntil: 'load' });
      await expect(host.page.getByTestId('table-2d-stage')).toBeVisible({ timeout: 10_000 });
      await expect(host.page.getByTestId('active-room-code')).toHaveText(roomCode);
      await expect.poll(() => readHeroCardLabels(guest.page).then((c) => c.length)).toBe(2);

      // Both players finish Hand #1 cleanly after reloads
      await actUntilShowdown([host.page, guest.page]);
      await expect(host.page.getByTestId('dock-next-hand')).toBeVisible({ timeout: 10_000 });
      await expect(guest.page.getByTestId('dock-waiting-bar')).toBeVisible({ timeout: 10_000 });
    } finally {
      await guest.context.close();
      await host.context.close();
    }
  });

  test('3-context human table, mid-hand late join, Replace w/ Bot & late-join closed rejection', async ({
    browser,
  }) => {
    const relay = createFriendsRoomRelay();
    const host = await openPlayerPage(browser, relay);
    const guestA = await openPlayerPage(browser, relay);
    const guestB = await openPlayerPage(browser, relay);
    const guestC = await openPlayerPage(browser, relay);

    try {
      // Host creates a 4-seat table with bots filling empty seats
      await host.page.goto('/?view=friends', { waitUntil: 'load' });
      await host.page.locator('#friends-nickname').fill('HostMain');
      await host.page.locator('#host-seats').selectOption('4');
      await host.page.getByTestId('friends-create-btn').click();
      const roomCode = (await host.page.getByTestId('active-room-code').innerText()).trim();

      // GuestA joins in lobby
      await guestA.page.goto(`/?room=${roomCode}`, { waitUntil: 'load' });
      await guestA.page.locator('#friends-nickname').fill('PlayerA');
      await guestA.page.getByTestId('friends-join-btn').click();
      await expect(host.page.getByTestId('friends-waiting-room')).toContainText('PlayerA');

      // Start Hand #1 with Host + GuestA + 2 bots
      await host.page.getByTestId('friends-start-deal-btn').click();
      await expect(host.page.getByTestId('table-2d-stage')).toBeVisible();
      await expect(guestA.page.getByTestId('table-2d-stage')).toBeVisible();
      await expect.poll(() => readHeroCardLabels(guestA.page).then((c) => c.length)).toBe(2);

      // GuestB late-joins mid-hand -> takes over an open bot seat cleanly
      await guestB.page.goto(`/?room=${roomCode}`, { waitUntil: 'load' });
      await guestB.page.locator('#friends-nickname').fill('PlayerB');
      await guestB.page.getByTestId('friends-join-btn').click();

      await expect(guestB.page.getByTestId('table-2d-stage')).toBeVisible({ timeout: 10_000 });
      await expect.poll(() => readHeroCardLabels(guestB.page).then((c) => c.length)).toBe(2);
      await expect(host.page.getByTestId('table-2d-stage')).toContainText('PlayerB');

      // Confirm separate encrypted `cards` envelopes were sent to distinct guest `to` peerIds
      const distinctRecipients = new Set(
        relay.wireLog
          .filter((w) => w.event === 'cards')
          .map((w) => (w.payload as { to?: string }).to)
          .filter(Boolean)
      );
      expect(distinctRecipients.size).toBeGreaterThanOrEqual(2);

      // Host opens Room Controls -> verifies all 3 humans are seated, replaces PlayerB with a Bot
      await host.page.getByTestId('friends-room-controls-btn').click();
      await expect(host.page.getByTestId('friends-room-controls-dialog')).toBeVisible();
      const playerBRow = host.page.locator('[data-testid^="room-seat-row-"]').filter({ hasText: 'PlayerB' });
      await expect(playerBRow).toBeVisible();
      await playerBRow.locator('[data-testid^="seat-replace-bot-"]').click();

      // GuestB returns immediately to lobby with clear non-ban notice
      await expect(guestB.page.getByTestId('friends-kicked-banner')).toBeVisible({ timeout: 8_000 });
      await expect(guestB.page.getByTestId('friends-kicked-banner')).toContainText(/handed over to a bot/i);

      // Host switches to Rules tab, disables Allow Late Join, and saves
      await host.page.getByTestId('room-controls-tab-rules').click();
      const lateJoinToggle = host.page.getByTestId('rc-late-join-toggle');
      await expect(lateJoinToggle).toBeChecked();
      await lateJoinToggle.uncheck();
      await host.page.getByTestId('room-rules-apply-btn').click();
      await expect(host.page.getByTestId('room-rules-saved-feedback')).toBeVisible();
      await host.page.getByTestId('room-controls-close').click();

      // GuestC attempts to join while late join is closed -> immediate rejection banner (no 10s timeout)
      await guestC.page.goto(`/?room=${roomCode}`, { waitUntil: 'load' });
      await guestC.page.locator('#friends-nickname').fill('PlayerC');
      await guestC.page.getByTestId('friends-join-btn').click();
      await expect(guestC.page.getByTestId('friends-kicked-banner')).toBeVisible({ timeout: 5_000 });
      await expect(guestC.page.getByTestId('friends-kicked-banner')).toContainText(/late joining is closed/i);
    } finally {
      await guestC.context.close();
      await guestB.context.close();
      await guestA.context.close();
      await host.context.close();
    }
  });

  test('Host offline-peer recovery banner resolves a stalled disconnected guest turn', async ({
    browser,
  }) => {
    const relay = createFriendsRoomRelay();
    const host = await openPlayerPage(browser, relay);
    const guest = await openPlayerPage(browser, relay);

    try {
      await host.page.goto('/?view=friends', { waitUntil: 'load' });
      await host.page.locator('#friends-nickname').fill('HostRecover');
      await host.page.locator('#host-seats').selectOption('2');
      await host.page.getByTestId('friends-fill-bots-toggle').uncheck();
      await host.page.getByTestId('friends-create-btn').click();
      const roomCode = (await host.page.getByTestId('active-room-code').innerText()).trim();

      await guest.page.goto(`/?room=${roomCode}`, { waitUntil: 'load' });
      await guest.page.locator('#friends-nickname').fill('GhostGuest');
      await guest.page.getByTestId('friends-join-btn').click();
      await expect(host.page.getByTestId('friends-waiting-room')).toContainText('GhostGuest');

      await host.page.getByTestId('friends-start-deal-btn').click();
      await expect(host.page.getByTestId('table-2d-stage')).toBeVisible();
      await expect(guest.page.getByTestId('table-2d-stage')).toBeVisible();

      // Advance if it's currently Host's turn so it becomes Guest's turn
      const hostCheckCall = host.page.getByTestId('action-check-call');
      const guestCheckCall = guest.page.getByTestId('action-check-call');
      await expect
        .poll(async () => (await hostCheckCall.isVisible()) || (await guestCheckCall.isVisible()), {
          timeout: 10_000,
        })
        .toBe(true);
      if (await hostCheckCall.isVisible()) {
        await hostCheckCall.click();
      }
      await expect(guestCheckCall).toBeVisible({ timeout: 10_000 });

      // Close Guest's page -> triggers immediate Presence leave on Host
      await guest.page.close();

      await expect(host.page.getByTestId('friends-offline-recovery')).toBeVisible({ timeout: 8_000 });
      await host.page.getByTestId('friends-recover-offline-btn').click();
      await expect(host.page.getByTestId('friends-status-note')).toContainText(/Auto-(checked|folded) for offline player GhostGuest/i);

      // In Heads-Up, if Host limped preflop, auto-checking BB deals the Flop where BB acts first again.
      // Recover once more if still waiting on GhostGuest so it becomes Host's turn or Showdown.
      if (await host.page.getByTestId('friends-offline-recovery').isVisible().catch(() => false)) {
        await host.page.getByTestId('friends-recover-offline-btn').click();
      }

      // Hand advances cleanly past GhostGuest's stalled turn
      await expect(host.page.getByTestId('friends-offline-recovery')).not.toBeVisible();
      await expect(
        host.page.getByTestId('action-check-call').or(host.page.getByTestId('dock-next-hand'))
      ).toBeVisible({ timeout: 8_000 });
    } finally {
      await guest.context.close().catch(() => {});
      await host.context.close();
    }
  });

  test('No-Rebuy room hides quick rebuy & shows disabled notice, then mid-game toggle restores rebuy live', async ({
    browser,
  }) => {
    const relay = createFriendsRoomRelay();
    const host = await openPlayerPage(browser, relay);
    const guest = await openPlayerPage(browser, relay);

    try {
      await host.page.goto('/?view=friends', { waitUntil: 'load' });
      await host.page.locator('#friends-nickname').fill('NoRebuyHost');
      await host.page.locator('#host-seats').selectOption('2');
      await host.page.getByTestId('friends-fill-bots-toggle').uncheck();
      await host.page.getByTestId('friends-rebuy-toggle').uncheck();
      await host.page.getByTestId('friends-create-btn').click();

      const roomCode = (await host.page.getByTestId('active-room-code').innerText()).trim();
      await expect(host.page.getByTestId('friends-waiting-room')).toContainText(/No Rebuy/i);

      await guest.page.goto(`/?room=${roomCode}`, { waitUntil: 'load' });
      await guest.page.locator('#friends-nickname').fill('NoRebuyGuest');
      await guest.page.getByTestId('friends-join-btn').click();
      await expect(host.page.getByTestId('friends-waiting-room')).toContainText('NoRebuyGuest');

      await host.page.getByTestId('friends-start-deal-btn').click();
      await expect(host.page.getByTestId('table-2d-stage')).toBeVisible();
      await expect(guest.page.getByTestId('table-2d-stage')).toBeVisible();

      // Neither Host nor Guest sees the quick rebuy button while Rebuy is Off
      await expect(host.page.getByTestId('friends-quick-rebuy-btn')).toHaveCount(0);
      await expect(guest.page.getByTestId('friends-quick-rebuy-btn')).toHaveCount(0);

      // Room Controls Seats tab shows disabled notice and zero rebuy buttons
      await host.page.getByTestId('friends-room-controls-btn').click();
      await expect(host.page.getByTestId('friends-rebuy-disabled-notice')).toBeVisible();
      await expect(host.page.getByTestId('friends-self-rebuy-card')).toHaveCount(0);
      await expect(host.page.locator('[data-testid^="seat-rebuy-"]')).toHaveCount(0);

      // Host enables Rebuys & auto top-up live from Table Rules -> quick rebuy button appears for both
      await host.page.getByTestId('room-controls-tab-rules').click();
      const rebuyToggle = host.page.getByTestId('rc-rebuy-toggle');
      await expect(rebuyToggle).not.toBeChecked();
      await rebuyToggle.check();
      await host.page.getByTestId('room-rules-apply-btn').click();
      await expect(host.page.getByTestId('room-rules-saved-feedback')).toBeVisible();
      await host.page.getByTestId('room-controls-close').click();

      await expect(host.page.getByTestId('friends-quick-rebuy-btn')).toBeVisible({ timeout: 5_000 });
      await expect(guest.page.getByTestId('friends-quick-rebuy-btn')).toBeVisible({ timeout: 5_000 });
    } finally {
      await guest.context.close();
      await host.context.close();
    }
  });

  test('Session Ledger tab shows balanced P/L, unit toggle, settle-up transfers, and copyable summary', async ({
    browser,
  }) => {
    const relay = createFriendsRoomRelay();
    const host = await openPlayerPage(browser, relay);
    const guest = await openPlayerPage(browser, relay);

    try {
      await host.page.goto('/?view=friends', { waitUntil: 'load' });
      await host.page.locator('#friends-nickname').fill('LedgerHost');
      await host.page.locator('#host-seats').selectOption('2');
      await host.page.getByTestId('friends-fill-bots-toggle').uncheck();
      await host.page.getByTestId('friends-create-btn').click();

      const roomCode = (await host.page.getByTestId('active-room-code').innerText()).trim();

      await guest.page.goto(`/?room=${roomCode}`, { waitUntil: 'load' });
      await guest.page.locator('#friends-nickname').fill('LedgerGuest');
      await guest.page.getByTestId('friends-join-btn').click();
      await expect(host.page.getByTestId('friends-waiting-room')).toContainText('LedgerGuest');

      await host.page.getByTestId('friends-start-deal-btn').click();
      await expect(host.page.getByTestId('table-2d-stage')).toBeVisible();
      await expect(guest.page.getByTestId('table-2d-stage')).toBeVisible();

      // Play one hand to showdown so stacks diverge from starting buy-in
      await actUntilShowdown([host.page, guest.page]);
      await expect(host.page.getByTestId('dock-next-hand')).toBeVisible({ timeout: 8_000 });

      // Open Ledger directly via the table header shortcut
      await host.page.getByTestId('friends-ledger-btn').click();
      await expect(host.page.getByTestId('friends-room-controls-dialog')).toBeVisible();
      await expect(host.page.getByTestId('room-controls-panel-ledger')).toBeVisible();
      await expect(host.page.getByTestId('friends-ledger-table')).toContainText('LedgerHost');
      await expect(host.page.getByTestId('friends-ledger-table')).toContainText('LedgerGuest');
      await expect(host.page.getByTestId('friends-ledger-transfers')).toContainText(/Balanced|总账已平/i);
      await expect(host.page.getByTestId('friends-ledger-transfers')).toContainText('10');

      // Switch display unit to BB
      await host.page.getByTestId('friends-ledger-unit-bb').click();
      await expect(host.page.getByTestId('friends-ledger-unit-bb')).toHaveAttribute('aria-pressed', 'true');
      await expect(host.page.getByTestId('friends-ledger-table')).toContainText('BB');

      // Preview plain-text summary and copy it
      await host.page.getByTestId('friends-ledger-text-preview').locator('summary').click();
      await expect(host.page.getByTestId('friends-ledger-text-preview')).toContainText(roomCode);
      await host.page.getByTestId('friends-ledger-copy-btn').click();
      await expect(host.page.getByTestId('friends-ledger-copy-status')).toContainText(/Copied|Copy failed/i);
    } finally {
      await guest.context.close();
      await host.context.close();
    }
  });

  test('Private Table Sit-&-Go escalates blinds after 3 hands, updates Standings & payouts, and copies summary', async ({
    browser,
  }) => {
    const relay = createFriendsRoomRelay();
    const host = await openPlayerPage(browser, relay);
    const guest = await openPlayerPage(browser, relay);

    try {
      await host.page.goto('/?view=friends', { waitUntil: 'load' });
      await host.page.locator('#friends-nickname').fill('SngHost');
      await host.page.locator('#host-seats').selectOption('2');
      await host.page.getByTestId('friends-fill-bots-toggle').uncheck();
      // Selecting Turbo (3h) automatically disables rebuys and shows SNG note
      await host.page.getByTestId('friends-sng-pace-3').click();
      await expect(host.page.getByTestId('friends-rebuy-toggle')).not.toBeChecked();
      await expect(host.page.getByTestId('friends-sng-note')).toBeVisible();
      await host.page.getByTestId('friends-create-btn').click();

      const roomCode = (await host.page.getByTestId('active-room-code').innerText()).trim();
      await expect(host.page.getByTestId('friends-waiting-room')).toContainText(/Turbo/i);

      await guest.page.goto(`/?room=${roomCode}`, { waitUntil: 'load' });
      await guest.page.locator('#friends-nickname').fill('SngGuest');
      await guest.page.getByTestId('friends-join-btn').click();
      await expect(host.page.getByTestId('friends-waiting-room')).toContainText('SngGuest');

      await host.page.getByTestId('friends-start-deal-btn').click();
      await expect(host.page.getByTestId('friends-sng-pill')).toContainText('Lv.1');
      await expect(host.page.getByTestId('friends-sng-pill')).toContainText('10/20');
      await expect(guest.page.getByTestId('friends-sng-pill')).toContainText('Lv.1');

      // Play Hands 1, 2, 3 and deal Hand 4 -> blinds escalate to Lv.2 (15/30)
      for (let h = 1; h <= 3; h++) {
        await actUntilShowdown([host.page, guest.page]);
        await expect(host.page.getByTestId('dock-next-hand')).toBeVisible({ timeout: 10_000 });
        await host.page.getByTestId('dock-next-hand').click();
        await expect(host.page.getByTestId('table-floating-header')).toContainText(`Hand ${h + 1}`);
      }

      await expect(host.page.getByTestId('friends-sng-pill')).toContainText('Lv.2');
      await expect(host.page.getByTestId('friends-sng-pill')).toContainText('15/30');
      await expect(guest.page.getByTestId('friends-sng-pill')).toContainText('Lv.2');
      await expect(host.page.getByTestId('friends-status-note')).toContainText(/Level 2: 15\/30/i);

      // Open Standings tab, switch payout override, preview & copy summary
      await host.page.getByTestId('friends-ledger-btn').click();
      await expect(host.page.getByTestId('friends-standings-table')).toBeVisible();
      await expect(host.page.getByTestId('friends-standings-table')).toContainText('SngHost');
      await expect(host.page.getByTestId('friends-standings-table')).toContainText('SngGuest');
      await expect(host.page.getByTestId('friends-standings-transfers')).toContainText(/Balanced|奖池已平/i);
      await host.page.getByTestId('friends-payout-top_2').click();
      await expect(host.page.getByTestId('friends-payout-top_2')).toHaveAttribute('aria-pressed', 'true');
      await host.page.getByTestId('friends-ledger-copy-btn').click();
      await expect(host.page.getByTestId('friends-ledger-copy-status')).toContainText(/Copied|Copy failed/i);
    } finally {
      await guest.context.close();
      await host.context.close();
    }
  });

  test('Host Pause & Resume freezes turn timer and blocks actions across Host and Guest', async ({
    browser,
  }) => {
    const relay = createFriendsRoomRelay();
    const host = await openPlayerPage(browser, relay);
    const guest = await openPlayerPage(browser, relay);

    try {
      await host.page.goto('/?view=friends', { waitUntil: 'load' });
      await host.page.locator('#friends-nickname').fill('PauseHost');
      await host.page.locator('#host-seats').selectOption('2');
      await host.page.getByTestId('friends-timer-15').click();
      await host.page.getByTestId('friends-fill-bots-toggle').uncheck();
      await host.page.getByTestId('friends-create-btn').click();

      const roomCode = (await host.page.getByTestId('active-room-code').innerText()).trim();

      await guest.page.goto(`/?room=${roomCode}`, { waitUntil: 'load' });
      await guest.page.locator('#friends-nickname').fill('PauseGuest');
      await guest.page.getByTestId('friends-join-btn').click();
      await expect(host.page.getByTestId('friends-waiting-room')).toContainText('PauseGuest');

      await host.page.getByTestId('friends-start-deal-btn').click();
      await expect(host.page.getByTestId('friends-turn-timer')).toBeVisible({ timeout: 8_000 });
      await expect(guest.page.getByTestId('friends-turn-timer')).toBeVisible({ timeout: 8_000 });

      // Host pauses the table
      await host.page.getByTestId('friends-pause-btn').click();
      await expect(host.page.getByTestId('friends-paused-banner')).toBeVisible({ timeout: 5_000 });
      await expect(guest.page.getByTestId('friends-paused-banner')).toBeVisible({ timeout: 5_000 });

      // Turn timer stays frozen while paused and action buttons are hidden
      const frozenBefore = (await host.page.getByTestId('friends-turn-timer-seconds').innerText()).trim();
      await expect(host.page.getByTestId('action-check-call')).toHaveCount(0);
      await expect(guest.page.getByTestId('action-check-call')).toHaveCount(0);
      await host.page.waitForTimeout(1600);
      const frozenAfter = (await host.page.getByTestId('friends-turn-timer-seconds').innerText()).trim();
      expect(frozenAfter).toBe(frozenBefore);

      // Host resumes -> banners clear and play proceeds to showdown
      await host.page.getByTestId('friends-resume-btn').click();
      await expect(host.page.getByTestId('friends-paused-banner')).toHaveCount(0);
      await expect(guest.page.getByTestId('friends-paused-banner')).toHaveCount(0);

      await actUntilShowdown([host.page, guest.page]);
      await expect(host.page.getByTestId('dock-next-hand')).toBeVisible({ timeout: 8_000 });
    } finally {
      await guest.context.close();
      await host.context.close();
    }
  });

  test('Player Sit-Out queues mid-hand, skips next deal, and guards dealing when <2 active players remain', async ({
    browser,
  }) => {
    const relay = createFriendsRoomRelay();
    const host = await openPlayerPage(browser, relay);
    const guest = await openPlayerPage(browser, relay);

    try {
      await host.page.goto('/?view=friends', { waitUntil: 'load' });
      await host.page.locator('#friends-nickname').fill('SitHost');
      await host.page.locator('#host-seats').selectOption('2');
      await host.page.getByTestId('friends-fill-bots-toggle').uncheck();
      await host.page.getByTestId('friends-create-btn').click();

      const roomCode = (await host.page.getByTestId('active-room-code').innerText()).trim();

      await guest.page.goto(`/?room=${roomCode}`, { waitUntil: 'load' });
      await guest.page.locator('#friends-nickname').fill('SitGuest');
      await guest.page.getByTestId('friends-join-btn').click();
      await expect(host.page.getByTestId('friends-waiting-room')).toContainText('SitGuest');

      await host.page.getByTestId('friends-start-deal-btn').click();
      await expect(host.page.getByTestId('table-2d-stage')).toBeVisible();
      await expect(guest.page.getByTestId('table-2d-stage')).toBeVisible();

      // Guest queues Sit Out mid-hand -> button switches to Cancel
      await guest.page.getByTestId('friends-sitout-btn').click();
      await expect(guest.page.getByTestId('friends-sitout-btn')).toContainText(/Cancel/i, { timeout: 5_000 });

      // Finish hand 1 -> Showdown with only 1 active player remaining (Host)
      await actUntilShowdown([host.page, guest.page]);
      await expect(guest.page.getByTestId('dock-sit-back-in-btn')).toBeVisible({ timeout: 8_000 });
      await expect(host.page.getByTestId('dock-next-hand')).toHaveCount(0);
      await expect(host.page.getByTestId('dock-waiting-bar')).toContainText(/2 active players/i);

      // Guest sits back in -> Host can immediately deal Hand 2
      await guest.page.getByTestId('dock-sit-back-in-btn').click();
      await expect(host.page.getByTestId('dock-next-hand')).toBeVisible({ timeout: 8_000 });
      await host.page.getByTestId('dock-next-hand').click();
      await expect(host.page.getByTestId('table-floating-header')).toContainText('Hand 2');
    } finally {
      await guest.context.close();
      await host.context.close();
    }
  });
});
