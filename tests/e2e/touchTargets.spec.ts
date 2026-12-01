import { expect, test, type Browser, type BrowserContext, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";

// T45: touch targets at 1280x720, with touch (a touch laptop: the touch layout, no exceptions) and without (a desktop:
// one written exception, the invite link in the status). The phone sizes are measured in multiplayer.spec.ts.
// Helpers below are copied from multiplayer.spec.ts because T63 holds that file; to be gathered into one module in T16.

const contexts: BrowserContext[] = [];
test.afterEach(async () => {
  await Promise.all(contexts.splice(0).map((c) => c.close()));
});

/** A new device with its own context; the page loads at "/" with the cheap picture quality. */
async function openPage(browser: Browser, options: BrowserContextOptions): Promise<Page> {
  const context = await browser.newContext(options);
  contexts.push(context);
  const page = await context.newPage();
  await page.goto("/?quality=low");
  return page;
}

async function enterLobby(page: Page, name: string) {
  await page.locator("#join-btn:enabled").waitFor();
  await page.fill("#name", name);
  await expect(page.locator("#name")).toHaveValue(name);
  await page.click("#join-btn");
}

async function waitForWorld(page: Page) {
  const state = await page.waitForFunction(() => {
    const card = document.getElementById("join-status");
    if (card && !card.hidden) return card.textContent;
    return !document.getElementById("lobby") && (window as any).__petgame?.room?.state?.players?.size > 0 ? "ok" : false;
  });
  const value = await state.jsonValue();
  if (value !== "ok") throw new Error(`Still in the lobby: ${value}`);
}

const sendFrom = (page: Page, type: string, message: object = {}) =>
  page.evaluate(([t, m]) => (window as any).__petgame.room.send(t, m), [type, message] as [string, object]);

interface Target {
  name: string;
  text: string;
  box: number[];
  onTop: boolean;
  under: string;
  hit: { width: number; height: number };
  /** Whether a link of the status line (the one written exception on a desktop). */
  inStatus: boolean;
  tag: string;
}

/**
 * Every touch target a finger can reach under `scope` (buttons, links, inputs, the minimap, the explorer preview) and
 * its hit area: how far from its centre, left-right and up-down, a tap still lands on it (`elementFromPoint`), so an
 * invisible hit area (::before) counts and whatever lies on top does not. A target in a scrolling panel or the lobby
 * is scrolled into view inside it first ("nearest": a panel that fits the screen never scrolls the page).
 */
const touchTargets = (page: Page, scope: string) =>
  page.evaluate((scope) => {
    const targets: Target[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(`${scope} :is(button, a[href], input, .minimap, canvas.doll-preview)`)) {
      if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
      if (el.closest(".party-panel, #lobby")) el.scrollIntoView({ block: "nearest", inline: "nearest" });
      const r = el.getBoundingClientRect();
      const cx = Math.round(r.left + r.width / 2);
      const cy = Math.round(r.top + r.height / 2);
      const isMe = (x: number, y: number) => {
        const top = document.elementFromPoint(x, y);
        return !!top && (top === el || el.contains(top));
      };
      const top = document.elementFromPoint(cx, cy);
      const onTop = isMe(cx, cy);
      // Counts the pixels from the centre along one axis while a tap would still land on the element (at most 60 a side).
      const reach = (dx: number, dy: number) => {
        let n = 0;
        while (n < 60 && isMe(cx + dx * (n + 1), cy + dy * (n + 1))) n++;
        return n;
      };
      const name = el.id ? `#${el.id}` : el.classList[0] ? `.${el.classList[0]}` : el.tagName.toLowerCase();
      targets.push({
        name,
        text: (el.textContent ?? "").trim().slice(0, 24),
        box: [r.left, r.top, r.width, r.height].map(Math.round),
        onTop,
        under: onTop ? "" : `${top?.tagName.toLowerCase()}.${top?.className}`,
        hit: onTop ? { width: reach(-1, 0) + reach(1, 0) + 1, height: reach(0, -1) + reach(0, 1) + 1 } : { width: 0, height: 0 },
        inStatus: el.tagName === "A" && !!el.closest(".hud-status"),
        tag: el.tagName.toLowerCase(),
      });
    }
    return { targets, scrolled: document.scrollingElement!.scrollTop, width: innerWidth, height: innerHeight };
  }, scope);

/**
 * Checks every touch target under `scope` takes a 44×44 px tap and the page itself did not scroll; returns the target
 * names. `allowed` names a target that may be smaller: only for an exception written in docs/design/hud.md, and as
 * narrow as that exception. By default there is none.
 */
async function expectTouchable(page: Page, scope: string, where: string, allowed?: (t: Target) => boolean): Promise<string[]> {
  const found = await touchTargets(page, scope);
  expect(found.targets.length, `${where}: touch targets found`).toBeGreaterThan(0);
  const small = found.targets
    .filter((t) => (t.hit.width < 44 || t.hit.height < 44) && !(allowed?.(t) ?? false))
    .map((t) => `${t.name} "${t.text}" ${t.hit.width}x${t.hit.height}${t.onTop ? "" : ` under ${t.under}`}`);
  expect(small, `${where} (${found.width}x${found.height}): touch targets under 44 px`).toEqual([]);
  expect(found.scrolled, `${where}: the page scrolled`).toBe(0);
  return found.targets.map((t) => t.name);
}

/** Whether a panel lies wholly on screen and has no sideways overflow. */
const panelFits = (page: Page, selector: string) =>
  page.evaluate((selector) => {
    const el = document.querySelector<HTMLElement>(selector)!;
    const r = el.getBoundingClientRect();
    return { inside: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, sideways: el.scrollWidth > el.clientWidth, box: [r.left, r.top, r.right, r.bottom].map(Math.round) };
  }, selector);

/** How the test presses: a tap on a touch laptop, a click on a desktop. */
type Press = (target: Locator) => Promise<void>;

/**
 * Walks the lobby, the HUD, the party panel (also in release mode, with the dialog), crafting and the wardrobe's four
 * tabs, checking every touch target on the way. Returns the names the HUD has.
 */
async function walkScopes(browser: Browser, options: BrowserContextOptions, press: Press, allowed?: (t: Target) => boolean): Promise<{ page: Page; hudNames: string[] }> {
  const page = await openPage(browser, options);
  await page.locator("#join-btn:enabled").waitFor();
  await page.locator(".lobby-look:not([hidden]) .doll-preview").waitFor();
  expect(await expectTouchable(page, "#lobby", "lobby", allowed)).toEqual(expect.arrayContaining([".style-btn", ".swatch", "#name", "#join-btn"]));
  await enterLobby(page, "Ngón to");
  await waitForWorld(page);
  await page.waitForFunction(() => (window as any).__petgame?.game?.frames > 0);

  // The scene: a camp, a snack and a great ball, and eight pals (two pack leaders, the last one follows).
  const me = () =>
    page.evaluate(() => {
      const { room } = (window as any).__petgame;
      const p = room.state.players.get(room.sessionId);
      return { hasBase: p.hasBase as boolean, snacks: p.snacks as number, greatBalls: p.greatBalls as number, pals: p.pals.length as number, ids: p.pals.map((x: any) => x.id) as string[] };
    });
  await sendFrom(page, "debug:give");
  await sendFrom(page, "debug:give");
  await sendFrom(page, "placeBase");
  await expect.poll(async () => (await me()).hasBase).toBe(true);
  await sendFrom(page, "craft", { recipeId: "berry_snack" });
  await sendFrom(page, "craft", { recipeId: "great_ball" });
  await expect.poll(async () => (await me()).snacks).toBeGreaterThanOrEqual(1);
  await expect.poll(async () => (await me()).greatBalls).toBeGreaterThanOrEqual(1);
  const pals: [string, number, boolean][] = [
    ["leafkit", 3, false], ["emberpup", 8, false], ["bubbloon", 7, false], ["pebblet", 11, false],
    ["ripplefin", 5, false], ["frostfang", 19, true], ["scorchtail", 22, false], ["voltmouse", 15, true],
  ];
  for (const [species, level, alpha] of pals) await sendFrom(page, "debug:givePal", { species, level, ...(alpha ? { alpha } : {}) });
  await expect.poll(async () => (await me()).pals).toBe(8);
  await sendFrom(page, "assign", { palId: (await me()).ids[1], assignment: "work" });
  await expect(page.locator(".skill-bar")).toBeVisible();
  await expect(page.locator(".hud-quest")).toContainText(/\S/);

  const hudNames = await expectTouchable(page, ".hud", "HUD", allowed);

  // The party panel, letting go (the mode and the dialog that asks first).
  await press(page.locator(".party-btn"));
  await expectTouchable(page, ".pals-panel", "party panel", allowed);
  const party = await panelFits(page, ".pals-panel");
  expect(party).toMatchObject({ inside: true, sideways: false });
  await press(page.locator(".party-release-toggle"));
  await expectTouchable(page, ".pals-panel", "release mode", allowed);
  await press(page.locator(".party-card.alpha .party-action.release").first());
  await expectTouchable(page, ".party-confirm", "release dialog", allowed);
  await press(page.locator(".confirm-keep"));
  await press(page.locator(".party-release-toggle"));
  await press(page.locator(".pals-panel .party-close"));
  await expect(page.locator(".pals-panel")).toBeHidden();

  // Crafting.
  await press(page.locator(".craft-btn"));
  await expectTouchable(page, ".craft-panel", "crafting", allowed);
  expect((await panelFits(page, ".craft-panel")).inside).toBe(true);
  await press(page.locator(".craft-panel .party-close"));
  await expect(page.locator(".craft-panel")).toBeHidden();

  // The wardrobe, every tab.
  await sendFrom(page, "debug:wardrobe");
  await press(page.locator(".wardrobe-btn"));
  for (const tab of ["look", "outfit", "hat", "weapon"]) {
    await press(page.locator(`.wardrobe-tab[data-tab="${tab}"]`));
    await expectTouchable(page, ".wardrobe-panel", `wardrobe ${tab}`, allowed);
    expect((await panelFits(page, ".wardrobe-panel")).inside).toBe(true);
  }
  await press(page.locator(".wardrobe-panel .party-close"));
  await expect(page.locator(".wardrobe-panel")).toBeHidden();
  return { page, hudNames };
}

test("touch targets (touch laptop 1280×720): every button in the lobby, the HUD, the panels and the dialog takes a 44×44 px tap, with no exception", async ({ browser }) => {
  test.slow();
  // Not isMobile: a laptop uses the desktop layout, with the touch buttons added.
  const { hudNames } = await walkScopes(browser, { viewport: { width: 1280, height: 720 }, hasTouch: true }, (l) => l.tap());
  // The touch layout is really on: it has the touch buttons.
  expect(hudNames).toEqual(expect.arrayContaining([".eat-btn", ".sound-btn", ".invite-btn", ".ball-btn", ".party-btn", ".base-btn", ".craft-btn", ".wardrobe-btn", ".action-btn", ".skill-btn", ".skill-auto", ".minimap"]));
});

test("touch targets (desktop 1280×720, no touch): the same, but the invite link in the status may be small", async ({ browser }) => {
  test.slow();
  // The one exception written in docs/design/hud.md: a link in the status line, for a mouse.
  const inviteLink = (t: Target) => t.tag === "a" && t.inStatus;
  const { page, hudNames } = await walkScopes(browser, { viewport: { width: 1280, height: 720 } }, (l) => l.click(), inviteLink);
  expect(hudNames).not.toContain(".action-btn"); // no touch buttons: this is the mouse layout
  // The exception must not hide a link that went missing.
  await expect(page.locator(".hud-status a[href]:visible")).toHaveCount(1);
});
