import { expect, test, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { cleanUpAfterEach, enterLobby, expectTouchable, openPage, panelFits, sendFrom, waitForWorld, type Target } from "./helpers.ts";

cleanUpAfterEach();

// T45: touch targets at 1280x720, with touch (a touch laptop: the touch layout, no exceptions) and without (a desktop:
// one written exception, the invite link in the status). The phone sizes are measured in multiplayer.spec.ts.

/** How the test presses: a tap on a touch laptop, a click on a desktop. */
type Press = (target: Locator) => Promise<void>;

/**
 * Walks the lobby, the HUD, the party panel (also in release mode, with the dialog), crafting and the wardrobe's four
 * tabs, checking every touch target on the way. Returns the names the HUD has.
 */
async function walkScopes(browser: Browser, options: BrowserContextOptions, press: Press, allowed?: (t: Target) => boolean): Promise<{ page: Page; hudNames: string[] }> {
  const page = await openPage(browser, "/", "Ngón to", options);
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
  // The one exception written in docs/design/hud.md: a link in the status line, for a mouse, and only while nothing lies on it
  // (a covered link still fails).
  const inviteLink = (t: Target) => t.tag === "a" && t.inStatus && t.onTop;
  const { page, hudNames } = await walkScopes(browser, { viewport: { width: 1280, height: 720 } }, (l) => l.click(), inviteLink);
  expect(hudNames).not.toContain(".action-btn"); // no touch buttons: this is the mouse layout
  // The exception must not hide a link that went missing.
  await expect(page.locator(".hud-status a[href]:visible")).toHaveCount(1);
});
