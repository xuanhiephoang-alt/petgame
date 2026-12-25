import { expect, test, type Page } from "@playwright/test";
import { PHONE, cleanUpAfterEach, enterLobby, join, newContext, playerCount, sendFrom, waitForWorld, watch } from "./helpers.ts";

cleanUpAfterEach();

/** The 3D client at the level software rendering gets by itself (helpers' openPage adds quality=low, but the first one counts). */
const IN_3D = "/?3d=1&quality=software";
/** Open meadow: nothing to bump into for a while in any direction. */
const OPEN = { x: 3120, y: 2700 };

/** What the page's console and scripts complain about. */
function complaints(page: Page): string[] {
  const found: string[] = [];
  page.on("pageerror", (err) => found.push(`pageerror: ${err.message}`));
  page.on("console", (m) => m.type() === "error" && found.push(`console: ${m.text()}`));
  return found;
}

const info = (page: Page) => page.evaluate(() => (window as any).__petgame.game.debugInfo());
/** Where the server has my player. */
const serverAt = (page: Page) =>
  page.evaluate(() => {
    const { room } = (window as any).__petgame;
    const { x, y } = room.state.players.get(room.sessionId);
    return { x, y } as { x: number; y: number };
  });

async function framesPass(page: Page, count: number) {
  const { frames } = await info(page);
  await page.waitForFunction((n) => (window as any).__petgame.game.frames >= n, frames + count);
}

/** Puts the player at `at` with no wild pal around, and waits until the picture has caught up. */
async function standAt(page: Page, at: { x: number; y: number }) {
  await sendFrom(page, "debug:teleport", at);
  await expect.poll(async () => Math.hypot((await serverAt(page)).x - at.x, (await serverAt(page)).y - at.y)).toBeLessThan(40);
  await sendFrom(page, "debug:clearPals", { radius: 1500 });
  await expect.poll(async () => {
    const { me, server, camera } = await info(page);
    return Math.hypot(me.x - server.x, me.y - server.y) + Math.hypot(camera.x - me.x, camera.y + 16 - me.y);
  }).toBeLessThan(2);
}

test("?3d=1 draws the world with Three.js, and the usual address never loads it", async ({ browser }) => {
  const context = await newContext(browser);
  const page = await context.newPage();
  watch(page, "3d");
  const errors = complaints(page);
  await page.goto("/?3d=1");
  await enterLobby(page, "Ba chiều");
  await waitForWorld(page);
  await framesPass(page, 5);
  await expect(page.locator("canvas[data-engine]")).toBeVisible();
  // No GPU here: it finds out by itself.
  expect((await info(page)).view).toMatchObject({ kind: "3d", quality: "software", yaw: 0 });
  await expect(page.locator(".hud-status")).toContainText("Z/X xoay góc nhìn");

  await standAt(page, OPEN);
  const from = (await info(page)).me;
  await page.keyboard.down("d");
  await expect.poll(async () => (await info(page)).me.x).toBeGreaterThan(from.x + 60);
  await page.keyboard.up("d");
  expect(Math.abs((await info(page)).me.y - from.y)).toBeLessThan(6);

  const { view } = await info(page);
  expect(view.calls).toBeGreaterThan(5);
  expect(view.calls).toBeLessThanOrEqual(90);
  expect(view.triangles).toBeLessThanOrEqual(120_000);
  expect(errors).toEqual([]);
  await context.close();

  const flat = await newContext(browser);
  const usual = await flat.newPage();
  const loaded: string[] = [];
  usual.on("request", (r) => loaded.push(r.url()));
  await usual.goto("/?quality=low");
  await enterLobby(usual, "Hai chiều");
  await waitForWorld(usual);
  await framesPass(usual, 3);
  expect((await info(usual)).view.kind).toBe("2d");
  expect(loaded.filter((url) => /world3d|assets\/models/.test(url))).toEqual([]);
});

test("3D: walking follows the camera, by keys and by mouse, and V looks north again", async ({ browser }) => {
  const page = await join(browser, "Xoay", IN_3D);
  await waitForWorld(page);
  await standAt(page, OPEN);
  const yaw = async () => (await info(page)).view.yaw as number;

  await page.keyboard.down("x");
  await expect.poll(yaw, { intervals: [50] }).toBeGreaterThan(Math.PI / 3);
  await page.keyboard.up("x");
  await expect.poll(async () => {
    const before = await yaw();
    await framesPass(page, 3);
    return Math.abs((await yaw()) - before);
  }).toBe(0);

  const looking = await yaw(), from = await serverAt(page);
  await page.keyboard.down("w");
  await expect.poll(async () => Math.hypot((await serverAt(page)).x - from.x, (await serverAt(page)).y - from.y)).toBeGreaterThan(120);
  await page.keyboard.up("w");
  const to = await serverAt(page);
  // Yaw 0 is north and grows clockwise; the server's y grows to the south.
  const off = Math.atan2(to.x - from.x, from.y - to.y) - looking;
  expect((Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * 180) / Math.PI).toBeLessThan(10);

  // The right button turns it, and opens no menu on the canvas.
  await page.evaluate(() => {
    const w = window as any;
    w.__menus = [];
    window.addEventListener("contextmenu", (e) => w.__menus.push(e.defaultPrevented));
  });
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height * 0.7);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(width / 2 - 200, height * 0.7, { steps: 8 });
  await page.mouse.up({ button: "right" });
  expect(await yaw()).toBeLessThan(looking - 0.6);
  expect(await page.evaluate(() => (window as any).__menus.filter((prevented: boolean) => !prevented))).toEqual([]);
  const zoom = () => page.evaluate(() => (window as any).__petgame.game.stage.camera.zoom as number);
  const near = await zoom();
  await page.mouse.wheel(0, 100);
  await expect.poll(zoom).toBeLessThan(near * 0.95);

  await page.keyboard.press("v");
  await expect.poll(yaw).toBe(0);
  await expect.poll(zoom).toBeCloseTo(near, 5);
});

for (const [kind, address] of [["2D", "/?quality=low"], ["3D", IN_3D]] as const) {
  test(`${kind}: after a short walk the player keeps looking where they went, and a dash from there goes that way`, async ({ browser }) => {
    const page = await join(browser, `Dừng ${kind}`, address);
    await waitForWorld(page);
    await standAt(page, OPEN);
    for (const [key, x, y] of [["d", 1, 0], ["a", -1, 0], ["s", 0, 1], ["d", 1, 0]] as const) {
      await page.keyboard.down(key);
      await framesPass(page, 4);
      await page.keyboard.up(key);
      // Every frame from here on: the picture is still being pulled back to where the server has the player.
      const turned = await page.evaluate(async ([hx, hy]) => {
        const { game } = (window as any).__petgame, until = performance.now() + 1200;
        let worst = 1;
        await new Promise<void>((done) => {
          const look = () => {
            const { heading } = game.me();
            worst = Math.min(worst, heading.x * hx + heading.y * hy);
            if (performance.now() < until) requestAnimationFrame(look);
            else done();
          };
          requestAnimationFrame(look);
        });
        return worst;
      }, [x, y] as const);
      expect(turned, `after ${key}`).toBeGreaterThan(0.95);
    }
    const from = (await info(page)).me;
    await page.keyboard.press("Shift");
    await expect.poll(async () => (await info(page)).me.x - from.x).toBeGreaterThan(40);
  });
}

test("a 2D and a 3D player share a world and see each other in the same places", async ({ browser }) => {
  const flat = await join(browser, "Phẳng");
  await waitForWorld(flat);
  const roomId = await flat.evaluate(() => (window as any).__petgame.room.roomId as string);
  const deep = await join(browser, "Khối", `${IN_3D}&room=${roomId}`);
  await waitForWorld(deep);
  await expect.poll(() => playerCount(flat)).toBe(2);
  await standAt(flat, OPEN);
  await standAt(deep, { x: OPEN.x + 90, y: OPEN.y + 30 });

  /** Everyone's place as a page draws them, by name. */
  const drawn = (page: Page) =>
    page.evaluate(() => {
      const { game, room } = (window as any).__petgame;
      const out: Record<string, { x: number; y: number; shown: boolean }> = {};
      game.players.forEach((p: any, id: string) => {
        out[room.state.players.get(id).name] = { x: p.actor.pos.x, y: p.actor.pos.y, shown: p.actor.root.visible };
      });
      return out;
    });
  await expect.poll(async () => {
    const a = await drawn(flat), b = await drawn(deep);
    return Math.max(...["Phẳng", "Khối"].map((name) => Math.hypot(a[name].x - b[name].x, a[name].y - b[name].y)));
  }).toBeLessThan(4);
  expect(Object.values(await drawn(deep)).every((p) => p.shown)).toBe(true);
  await expect(deep.locator(".labels")).toContainText("Phẳng");
  await expect(flat.locator(".labels")).toContainText("Khối");
});

test("3D on a phone: the right half turns the camera, the left half walks, two fingers zoom", async ({ browser }) => {
  const page = await join(browser, "Cảm ứng", IN_3D, PHONE);
  await waitForWorld(page);
  await expect(page.locator(".hud-toasts")).toContainText("Kéo nửa phải để xoay");
  await standAt(page, OPEN);
  const cdp = await page.context().newCDPSession(page);
  const finger = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number; id: number }[] = []) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const stick = page.locator(".joystick-base");

  // Right of the middle, between the panels and the buttons.
  const right = { x: 230, y: 480 }, left = { x: 90, y: 620 };
  await finger("touchStart", [{ ...right, id: 0 }]);
  for (let i = 1; i <= 8; i++) await finger("touchMove", [{ x: right.x + i * 12, y: right.y, id: 0 }]);
  await expect(stick).toBeHidden();
  await finger("touchEnd");
  const turned = (await info(page)).view.yaw;
  expect(turned).toBeGreaterThan(0.3);
  await framesPass(page, 3);
  const at = await serverAt(page);
  expect(Math.hypot(at.x - OPEN.x, at.y - OPEN.y)).toBeLessThan(40);

  await finger("touchStart", [{ ...left, id: 0 }]);
  for (let i = 1; i <= 8; i++) await finger("touchMove", [{ x: left.x, y: left.y - i * 8, id: 0 }]);
  await expect(stick).toBeVisible();
  await expect.poll(async () => Math.hypot((await serverAt(page)).x - at.x, (await serverAt(page)).y - at.y)).toBeGreaterThan(60);
  await finger("touchEnd");
  expect((await info(page)).view.yaw).toBe(turned);

  // A pinch, its first finger on the joystick's half.
  const zoom = () => page.evaluate(() => (window as any).__petgame.game.stage.rig.zoom as number);
  const far = await zoom();
  const pinch = (gap: number) => [{ x: 195 - gap / 2, y: 520, id: 0 }, { x: 195 + gap / 2, y: 520, id: 1 }];
  await finger("touchStart", [pinch(80)[0]]);
  await finger("touchStart", pinch(80));
  for (let gap = 90; gap <= 160; gap += 10) await finger("touchMove", pinch(gap));
  await finger("touchEnd");
  await expect(stick).toBeHidden();
  expect(await zoom()).toBeLessThan(far * 0.8);
});

test("3D: a round of the game, from the first tree to a camp at night", async ({ browser }) => {
  const page = await join(browser, "Một vòng", IN_3D);
  await waitForWorld(page);
  const errors = complaints(page);
  await sendFrom(page, "debug:give");
  await standAt(page, OPEN);

  // Chop the nearest tree down.
  const tree = await page.evaluate((from) => {
    const { game } = (window as any).__petgame;
    let best: any;
    game.defaultLayout.props.forEach((p: any, index: number) => {
      const d = Math.hypot(p.x - from.x, p.y - from.y);
      if (p.kind === "tree" && (!best || d < best.d)) best = { index, x: p.x, y: p.y, d };
    });
    return best as { index: number; x: number; y: number };
  }, OPEN);
  await standAt(page, { x: tree.x, y: tree.y + 26 });
  const wood = () => page.evaluate(() => {
    const { room } = (window as any).__petgame;
    return room.state.players.get(room.sessionId).wood as number;
  });
  const had = await wood();
  await expect.poll(async () => {
    await page.keyboard.press("Space");
    return page.evaluate((i) => (window as any).__petgame.game.debugInfo(i).prop.felled as boolean, tree.index);
  }, { intervals: [500], timeout: 60_000 }).toBe(true);
  expect(await wood()).toBeGreaterThan(had);

  // Catch a stunned pal (one that comes at us when a ball does not hold: a timid one runs out of range); dash away; ask
  // it for a skill.
  await standAt(page, OPEN);
  await sendFrom(page, "debug:spawnPal", { species: "emberpup" });
  const party = () => page.evaluate(() => {
    const { room } = (window as any).__petgame;
    return room.state.players.get(room.sessionId).pals.length as number;
  });
  await expect.poll(async () => {
    await page.keyboard.press("e");
    return party();
  }, { intervals: [1500], timeout: 60_000 }).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => (window as any).__petgame.game.companions.size as number)).toBeGreaterThan(0);
  await page.keyboard.press("Shift");
  await page.keyboard.press("1");

  // Every panel opens over it.
  for (const key of ["q", "c", "t"]) {
    await page.keyboard.press(key);
    await framesPass(page, 2);
    await page.keyboard.press(key);
  }

  await page.keyboard.press("b");
  await expect.poll(() => page.evaluate(() => (window as any).__petgame.game.camps.size as number)).toBe(1);
  await sendFrom(page, "debug:setTime", { t: 0.85 });
  await expect(page.locator(".hud-time")).toContainText("Đêm");
  await framesPass(page, 10);
  expect(errors).toEqual([]);
});
