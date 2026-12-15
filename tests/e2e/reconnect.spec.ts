import { expect, test } from "@playwright/test";
import { Client } from "@colyseus/sdk";
import { SERVER, cleanUpAfterEach, contexts, enterLobby, join, observer, observers, openPage, openWithSwitch, recordSends, sendFrom, waitForWorld } from "./helpers.ts";

cleanUpAfterEach();

// T24: a connection that dies while coming back, and a reconnection try that never answers.

test("connection: a place lost while coming back is taken back by the device token (asking again once after a no), where the player stood; a second loss within a minute says so instead", async ({ browser }) => {
  test.slow();
  const { page, cut, restore, flapNext, used } = await openWithSwitch(browser, "Drifter");
  // Counts loads after the first one (openWithSwitch has already loaded the page).
  let loads = 0;
  page.on("load", () => loads++);
  await enterLobby(page, "Drifter");
  await waitForWorld(page);
  await page.waitForFunction(() => (window as any).__petgame?.game?.frames > 0);
  const { roomId, sessionId } = await page.evaluate(() => {
    const { room } = (window as any).__petgame;
    return { roomId: room.roomId as string, sessionId: room.sessionId as string };
  });
  const friend = await observer(roomId, "Friend");
  await sendFrom(page, "debug:givePal", { species: "leafkit", level: 3 });
  await expect.poll(() => friend.state.companions.size).toBe(1);

  // Far from where players appear, and the friend sees them there.
  const start = { x: friend.state.players.get(sessionId)!.x as number, y: friend.state.players.get(sessionId)!.y as number };
  await sendFrom(page, "debug:teleport", { x: start.x + 300, y: start.y + 300 });
  // No wild pal near: a bite would push the player 16 px from where the test reads it standing.
  await sendFrom(page, "debug:clearPals");
  await expect.poll(() => Math.hypot(friend.state.players.get(sessionId)!.x - start.x, friend.state.players.get(sessionId)!.y - start.y)).toBeGreaterThan(200);
  const stood = { x: friend.state.players.get(sessionId)!.x as number, y: friend.state.players.get(sessionId)!.y as number };
  expect(loads).toBe(0);
  // The first question to the server is answered "no", as when the close of the old socket has not reached it yet.
  const asks: number[] = [];
  await page.route("**/resume", (route) => {
    asks.push(Date.now());
    return asks.length === 1
      ? route.fulfill({ status: 200, contentType: "application/json", body: '{"resume":false}' })
      : route.continue();
  });

  await cut();
  await expect(page.locator(".net-title")).toContainText("Đang kết nối lại");
  flapNext();
  restore();

  // The page reloads by itself, enters the same world without a press, and stands where it stood.
  await expect.poll(() => loads, { timeout: 60_000 }).toBe(1);
  // It asked twice, a second apart: the "no" was not taken for the end.
  expect(asks).toHaveLength(2);
  expect(asks[1] - asks[0]).toBeGreaterThanOrEqual(900);
  await waitForWorld(page);
  expect(used.flapped, "the flap switch acted on the try after restore").toBe(1);
  expect(page.url()).toContain(`room=${roomId}`);
  const back = await page.evaluate(() => (window as any).__petgame.room.sessionId as string);
  expect(back).not.toBe(sessionId);
  await expect.poll(() => friend.state.players.size).toBe(2);
  const mine = () => friend.state.players.get(back);
  await expect.poll(() => mine()?.offline).toBe(false);
  expect(Math.abs(mine()!.x - stood.x)).toBeLessThan(2);
  expect(Math.abs(mine()!.y - stood.y)).toBeLessThan(2);
  expect(friend.state.companions.size).toBe(1); // the pal came back with them

  // A second loss within a minute: no second reload, the screen says so.
  await cut();
  flapNext();
  restore();
  await expect(page.locator(".net-title")).toHaveText("Không kết nối lại được", { timeout: 45_000 });
  await expect(page.locator(".net-lobby")).toBeFocused();
  // Nothing is to happen here: the page must not reload. A short wait is the only way to see "nothing".
  await page.waitForTimeout(5000);
  expect(loads).toBe(1);
  expect(asks).toHaveLength(2); // and the server was not asked again

  // The world is lost for good: the HUD behind the screen is inert, drawing has stopped, and "Về sảnh" still works.
  await expect(page.locator(".hud")).toHaveAttribute("inert", "");
  const framesAt = () => page.evaluate(() => (window as any).__petgame.game.frames as number);
  const first = await framesAt();
  await page.waitForTimeout(1000); // measuring "no more frames": waiting is the way
  expect((await framesAt()) - first).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => (window as any).__petgame.game.stage.app.ticker.started)).toBe(false);
  await page.keyboard.press("Enter");
  await expect.poll(() => loads, { timeout: 30_000 }).toBe(2);
});

// T90: "Về sảnh" pressed while the server is still asked whether the place can be taken back: a late "yes" must not
// reload into the world over the lobby the player chose. The lobby's own load is held back for a while, so the page that
// asked is still alive when the answer comes (otherwise the question dies with the page and nothing could go wrong).
test("connection: pressing Về sảnh while the server is asked whether the place can be taken back ends in the lobby, not in the world", async ({ browser }) => {
  test.slow();
  const { page, cut, restore, flapNext } = await openWithSwitch(browser, "Leaver");
  await enterLobby(page, "Leaver");
  await waitForWorld(page);
  await page.waitForFunction(() => (window as any).__petgame?.game?.frames > 0);
  let asked = false;
  let loads = 0;
  // The first load of the lobby after the question (the one "Về sảnh" starts) takes 5 s; a "yes" comes after 2.5 s.
  await page.route((url) => url.pathname === "/", async (route) => {
    if (route.request().isNavigationRequest() && asked && ++loads === 1) await new Promise((resolve) => setTimeout(resolve, 5000));
    await route.continue();
  });
  await page.route("**/resume", async (route) => {
    asked = true;
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.fulfill({ status: 200, contentType: "application/json", body: '{"resume":true}' });
  });
  await cut();
  await expect(page.locator(".net-title")).toContainText("Đang kết nối lại");
  flapNext();
  restore();
  await expect.poll(() => asked, { timeout: 60_000 }).toBe(true);
  await page.locator(".net-lobby").click({ noWaitAfter: true });
  // The lobby comes up, and the late "yes" did not take the player into the world.
  await expect(page.locator("#lobby")).toBeVisible({ timeout: 30_000 });
  expect(await page.evaluate(() => !!(window as any).__petgame?.room)).toBe(false);
  expect(loads, "the lobby was loaded once: the late yes did not reload").toBe(1);
});

test("connection: a try that opens and never answers is dropped and tried again, so the player is back long before 30 s", async ({ browser }) => {
  test.slow();
  // A phone held upright.
  const { page, cut, restore, hangNext, used } = await openWithSwitch(browser, "Phone", "/", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  // Counts loads after the first one (openWithSwitch has already loaded the page).
  let loads = 0;
  page.on("load", () => loads++);
  await enterLobby(page, "Phone");
  await waitForWorld(page);
  await page.waitForFunction(() => (window as any).__petgame?.game?.frames > 0);
  const { roomId, sessionId } = await page.evaluate(() => {
    const { room } = (window as any).__petgame;
    return { roomId: room.roomId as string, sessionId: room.sessionId as string };
  });
  const friend = await observer(roomId, "Friend");
  // Notes whether the screen ever said the world was lost.
  await page.evaluate(() => {
    (window as any).__sawLost = false;
    new MutationObserver(() => {
      if (document.querySelector(".net-title")?.textContent === "Không kết nối lại được") (window as any).__sawLost = true;
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });

  await cut();
  await expect(page.locator(".net-title")).toContainText("Đang kết nối lại");
  await expect.poll(() => friend.state.players.get(sessionId)?.offline).toBe(true);
  // While it is trying again the HUD is inert: Tab never reaches it, and the world is still drawn.
  await expect(page.locator(".hud")).toHaveAttribute("inert", "");
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest(".hud"))).toBe(false);
  }
  const framesBefore = await page.evaluate(() => (window as any).__petgame.game.frames as number);
  await expect.poll(() => page.evaluate(() => (window as any).__petgame.game.frames as number)).toBeGreaterThan(framesBefore);
  hangNext();
  restore();
  const restoredAt = Date.now();

  // The hung try is dropped after about 8 s and the next one gets in: back well inside 20 s, as the same session.
  await expect(page.locator(".net-overlay")).toBeHidden({ timeout: 20_000 });
  expect(used.hung, "the hang switch acted on the try after restore").toBe(1);
  expect(Date.now() - restoredAt).toBeLessThan(20_000);
  expect(await page.evaluate(() => (window as any).__sawLost)).toBe(false);
  expect(loads).toBe(0);
  expect(await page.evaluate(() => (window as any).__petgame.room.sessionId as string)).toBe(sessionId);
  // Back online: the HUD works again.
  await expect(page.locator(".hud")).not.toHaveAttribute("inert", /.*/);
  await page.locator(".party-btn").tap();
  await expect(page.locator(".party-panel:has(.party-release-toggle)")).toBeVisible();
  await expect.poll(() => friend.state.players.get(sessionId)?.offline).toBe(false);
});

test("connection: closing the page while the pictures still load frees the place at once", async ({ browser }) => {
  // A world made through the SDK, and a friend in it to watch the count.
  const host = await new Client(SERVER).create("world", { name: "Host" });
  observers.push(host);
  const friend = await observer(host.roomId, "Friend");
  const context = await browser.newContext();
  contexts.push(context);
  // Every picture hangs: the lobby script runs and the room is joined, but the game never starts (startGame waits for them).
  await context.route("**/assets/**", () => {});
  const page = await context.newPage();
  await page.goto(`/?room=${host.roomId}&quality=low`);
  await enterLobby(page, "Closer");
  await expect.poll(() => friend.state.players.size, { timeout: 30_000 }).toBe(3);
  const closer = [...friend.state.players.keys()].find((id) => id !== host.sessionId && id !== friend.sessionId)!;
  await page.close();
  // The page said goodbye on its way out: the place is free in seconds, not held for 20 s.
  await expect.poll(() => friend.state.players.has(closer), { timeout: 3000 }).toBe(false);
});

test("connection: the page notes when it last saw the world before it says goodbye on its way out", async ({ browser }) => {
  const host = await new Client(SERVER).create("world", { name: "Host" });
  observers.push(host);
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  await page.goto(`/?room=${host.roomId}&quality=low`);
  await enterLobby(page, "Leaver");
  await waitForWorld(page);
  await page.waitForFunction(() => (window as any).__petgame?.game?.frames > 0);
  // Let the time since the join be well over the margin below (the timer writes only once a minute).
  await page.waitForTimeout(2000);
  // The page's own pagehide handlers run in order: the last-seen note, then leaving (after which the watch is no longer online and notes nothing).
  const age = await page.evaluate((roomId) => {
    window.dispatchEvent(new Event("pagehide"));
    const worlds = JSON.parse(localStorage.getItem("petgame:worlds") ?? "[]") as { room: string; seen: number }[];
    const mine = worlds.find((w) => w.room === roomId);
    return mine ? Date.now() - mine.seen : Infinity;
  }, host.roomId);
  expect(age, "the last-seen time was not written on the way out").toBeLessThan(1000);
});

// T24b: a page sent to the background tells the server, which shelters the player after the drop delay.
test("connection: a page sent to the background is sheltered after the drop delay and back at once when shown again", async ({ browser }) => {
  test.slow();
  const page = await join(browser, "Hider");
  await waitForWorld(page);
  await page.waitForFunction(() => (window as any).__petgame?.game?.frames > 0);
  const { roomId, sessionId } = await page.evaluate(() => {
    const { room } = (window as any).__petgame;
    return { roomId: room.roomId as string, sessionId: room.sessionId as string };
  });
  const friend = await observer(roomId, "Friend");
  const seen = () => friend.state.players?.get(sessionId) as { offline: boolean; away: boolean };
  await expect.poll(() => !!seen()).toBe(true);
  const sent = await recordSends(page);
  // The page only pretends to be hidden (Chromium keeps drawing), which is all the client and the server look at.
  const setHidden = (hidden: boolean) => page.evaluate((h) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  const label = page.locator(".label.me");

  await setHidden(true);
  await expect.poll(sent).toContain("away");
  await expect.poll(() => !!seen()?.away && !!seen()?.offline).toBe(true);
  await expect(label).toContainText("(đang vắng)");

  await setHidden(false);
  await expect.poll(sent).toContain("back");
  await expect.poll(() => !!seen()?.offline || !!seen()?.away).toBe(false);
  await expect(label).not.toContainText("(đang vắng)");
  await expect(page.locator(".net-title")).toBeHidden();
});

test("connection: a page that was already hidden when the game came up still tells the server it is away", async ({ browser }) => {
  test.slow();
  // Hidden from the very first script: the connection is online before the game is built, so no change is ever seen.
  const page = await join(browser, "Sleeper", "/", {}, (p) => p.addInitScript(() => {
    (window as any).__hidden = true;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => (window as any).__hidden });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => ((window as any).__hidden ? "hidden" : "visible") });
  }));
  await waitForWorld(page);
  await page.waitForFunction(() => (window as any).__petgame?.game?.frames > 0);
  const { roomId, sessionId } = await page.evaluate(() => {
    const { room } = (window as any).__petgame;
    return { roomId: room.roomId as string, sessionId: room.sessionId as string };
  });
  const friend = await observer(roomId, "Friend");
  const seen = () => friend.state.players?.get(sessionId) as { offline: boolean; away: boolean } | undefined;
  await expect.poll(() => !!seen()?.away && !!seen()?.offline).toBe(true);

  await page.evaluate(() => {
    (window as any).__hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => !!seen()?.offline || !!seen()?.away).toBe(false);
});

// T24c: a line that really dies (context.setOffline): the socket stays open on the server's side, and only its ping
// finds out (6-9 s, plus the 1.5 s before the shelter), when the line stays dead (test 1). The route switch of
// openWithSwitch cannot show this: it relays the close, which tells the server at once. When the line is back first
// (test 2) the old socket's close reaches the server as soon as there is a network again, so that test does not go
// through the wait for the ping.

/** Opens a player and an observer in the same world; `seen()` is the player's state as the observer has it. */
async function playerAndObserver(browser: import("@playwright/test").Browser, name: string) {
  const page = await join(browser, name);
  await waitForWorld(page);
  await page.waitForFunction(() => (window as any).__petgame?.game?.frames > 0);
  const { roomId, sessionId } = await page.evaluate(() => {
    const { room } = (window as any).__petgame;
    return { roomId: room.roomId as string, sessionId: room.sessionId as string };
  });
  const friend = await observer(roomId, "Friend");
  const seen = () => friend.state.players?.get(sessionId) as { offline: boolean } | undefined;
  await expect.poll(() => !!seen()).toBe(true);
  return { page, friend, sessionId, seen };
}

test("connection: a line that dies without a word: the server finds out by its ping, and the player comes back as themselves", async ({ browser }) => {
  test.slow();
  const { page, friend, sessionId, seen } = await playerAndObserver(browser, "Dead");
  const diedAt = Date.now();
  await page.context().setOffline(true);
  // The page notices at once (the browser reports the loss); not sheltered yet, which would be so even if the server
  // knew (it waits 1.5 s before it shelters). The real check is the time below.
  await expect(page.locator(".net-title")).toContainText("Đang kết nối lại");
  expect(seen()!.offline).toBe(false);
  await expect.poll(() => seen()?.offline, { timeout: 30_000 }).toBe(true);
  // Not before the ping could have found out (6 s, taken a second lower so a quick ping does not flake the test).
  expect(Date.now() - diedAt).toBeGreaterThan(5000);

  await page.context().setOffline(false);
  await expect(page.locator(".hud-toasts")).toContainText("Đã kết nối lại", { timeout: 60_000 });
  expect(await page.evaluate(() => (window as any).__petgame.room.sessionId)).toBe(sessionId);
  await expect.poll(() => seen()?.offline).toBe(false);
  expect(friend.state.players.size).toBe(2);
});

test("connection: when the line is back before the server noticed, the old connection's close goes through and the same player comes back at once", async ({ browser }) => {
  test.slow();
  const { page, friend, sessionId, seen } = await playerAndObserver(browser, "Quick");
  await page.context().setOffline(true);
  await expect(page.locator(".net-title")).toContainText("Đang kết nối lại");
  await page.context().setOffline(false);
  let most = 0;
  await expect.poll(async () => {
    most = Math.max(most, friend.state.players.size);
    return (await page.evaluate(() => (window as any).__petgame.room.sessionId)) === sessionId
      && (await page.locator(".net-title").isHidden());
  }, { timeout: 30_000, intervals: [250] }).toBe(true);
  await expect.poll(() => seen()?.offline).toBe(false);
  expect(friend.state.players.size).toBe(2);
  expect(most).toBeLessThanOrEqual(2);
});

// T94: the focus the HUD had when the connection dropped comes back with it, with the origin it had.
test("connection: a focus in a panel comes back to the same button when the line is back, as the keyboard's or the mouse's it was", async ({ browser }) => {
  test.slow();
  const { page, cut, restore } = await openWithSwitch(browser, "Refocus");
  await enterLobby(page, "Refocus");
  await waitForWorld(page);
  await page.waitForFunction(() => (window as any).__petgame?.game?.frames > 0);
  await sendFrom(page, "debug:givePal", { species: "leafkit", level: 3 });
  await expect(page.locator(".party-btn")).toContainText("(1)");
  const paused = () => page.evaluate(() => (window as any).__petgame.game.keyboard.paused() as boolean);
  const away = async () => {
    await cut();
    await expect(page.locator(".net-overlay")).toBeVisible(); // the title keeps its text while hidden
    await expect(page.locator(".net-title")).toContainText("Đang kết nối lại");
    // Without this the test would prove nothing: the HUD must have let go of the focus.
    expect(await page.evaluate(() => !!document.activeElement?.closest(".hud")), "inconclusive: the focus stayed in the inert HUD").toBe(false);
  };
  const back = async () => {
    restore();
    await expect(page.locator(".net-overlay")).toBeHidden({ timeout: 60_000 });
  };

  // (F1) The keyboard's focus in the pals panel: back on the same button, and the world's keys stay paused there.
  await page.keyboard.press("q");
  await expect(page.locator(".pals-panel")).toBeVisible();
  await page.locator(".party-btn").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator(".party-release-toggle")).toBeFocused();
  await page.evaluate(() => document.activeElement!.setAttribute("data-test-mark", "1"));
  await expect.poll(paused).toBe(true);
  await away();
  await back();
  await expect(page.locator("[data-test-mark]")).toBeFocused();
  expect(await paused()).toBe(true);
  await page.evaluate(() => document.querySelector("[data-test-mark]")!.removeAttribute("data-test-mark"));
  await page.keyboard.press("q"); // closes the panel
  await expect(page.locator(".pals-panel")).toBeHidden();

  // (F2) A focus the mouse gave, and a key pressed while away: back as the mouse's, so the world's keys run.
  await page.keyboard.press("t");
  const tab = page.locator(".wardrobe-tabs button").first();
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(tab).toBeFocused();
  expect(await paused()).toBe(false);
  await away();
  await page.keyboard.press("x"); // a new key press, with nothing to do
  await back();
  await expect(tab).toBeFocused();
  expect(await paused()).toBe(false);

  // (F3) The player moved the focus to "Về sảnh" while away: back online, the HUD does not take it back (T94's rule), and the
  // hidden button, still focused for a moment, does nothing (T94b).
  await page.keyboard.press("q");
  await expect(page.locator(".pals-panel")).toBeVisible();
  await page.locator(".party-btn").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator(".party-release-toggle")).toBeFocused();
  await page.evaluate(() => document.activeElement!.setAttribute("data-test-mark", "1"));
  await away();
  for (let i = 0; i < 6 && !(await page.locator(".net-lobby").evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(page.locator(".net-lobby")).toBeFocused();
  restore();
  await expect(page.locator(".net-overlay")).toBeHidden({ timeout: 60_000 });
  await expect(page.locator(".hud")).not.toHaveAttribute("inert", /.*/); // setInert(false) has run, and with it any refocus
  const after = await page.evaluate(() => {
    // `goToLobby` clears this key before it leaves the page: a key that is gone means the button took the player out.
    sessionStorage.setItem("petgame:autoEnter", "t94b");
    const lobby = document.querySelector<HTMLButtonElement>(".net-lobby")!;
    lobby.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
    lobby.click();
    const keyKept = sessionStorage.getItem("petgame:autoEnter") === "t94b";
    sessionStorage.removeItem("petgame:autoEnter");
    return { keyKept, markFocused: !!document.activeElement?.hasAttribute("data-test-mark") };
  });
  expect(after.keyKept, "the hidden Về sảnh button took the player to the lobby").toBe(true);
  expect(after.markFocused, "the HUD took the focus back from Về sảnh").toBe(false);
  await page.evaluate(() => document.querySelector("[data-test-mark]")?.removeAttribute("data-test-mark"));
  await page.keyboard.press("q"); // closes the panel
  await expect(page.locator(".pals-panel")).toBeHidden();
});

// T94: a page restored from the back/forward cache left its world in pagehide: it loads afresh into the lobby.
test("connection: a page brought back from the back/forward cache loads afresh into the lobby of its world", async ({ browser }) => {
  test.slow();
  const page = await join(browser, "Cached");
  await waitForWorld(page);
  await page.waitForFunction(() => (window as any).__petgame?.game?.frames > 0);
  const roomId = await page.evaluate(() => (window as any).__petgame.room.roomId as string);
  const friend = await observer(roomId, "Friend");
  await expect.poll(() => friend.state.players?.size).toBe(2);
  let loads = 0;
  page.on("load", () => loads++);

  // Into the cache: the page leaves the room. (Chromium under test never uses the cache itself: see the plan.)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await expect.poll(() => friend.state.players.size).toBe(1);
  await expect(page.locator(".net-title")).toHaveText("Bạn đã rời thế giới");
  // Out of the cache: it loads afresh, into the lobby of the same world.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect.poll(() => loads).toBe(1);
  expect(page.url()).toContain(`room=${roomId}`);
  await expect(page.locator("#join-btn")).toBeVisible();
});

// T94b: a lobby that has not joined a world has no stopped game to replace: a restored page there stays as it is.
test("connection: a lobby that has not joined a world does not reload when the browser restores it from the cache", async ({ browser }) => {
  const page = await openPage(browser, "/", "Lobby");
  await page.locator("#join-btn:enabled").waitFor();
  // A reload shows first as a navigation of the main frame (about 25 ms before "load"). The lobby at "/" changes no address
  // by itself (no replaceState), so every navigation counted here is a reload.
  let navigations = 0;
  page.on("framenavigated", (frame) => frame === page.mainFrame() && navigations++);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  // Nothing is to happen: a reload would start within a frame or two of the event, so a short wait is the way to see "nothing".
  // Waited in Node, not in the page: a reload would destroy the page's context under an `evaluate` and fail it with a
  // message that hides what went wrong; here the count below says it.
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect(navigations, "a lobby that joined no world reloaded").toBe(0);
  await expect(page.locator("#join-btn")).toBeEnabled();
});
