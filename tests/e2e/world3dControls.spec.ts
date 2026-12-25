import { expect, test, type Page } from "@playwright/test";
import { PHONE, cleanUpAfterEach, join, openWithSwitch, enterLobby, sendFrom, waitForWorld } from "./helpers.ts";

// The 3D client's camera against everything that acts by a direction, and what it does when something is taken away.
cleanUpAfterEach();

const IN_3D = "/?3d=1&quality=software";
/** The barest spot of the meadow: nothing solid within 200 px, so nothing turns a walk aside. */
const OPEN = { x: 3420, y: 2450 };

const info = (page: Page) => page.evaluate(() => (window as any).__petgame.game.debugInfo());
const yawOf = async (page: Page) => (await info(page)).view.yaw as number;
const serverAt = (page: Page) =>
  page.evaluate(() => {
    const { room } = (window as any).__petgame;
    const { x, y } = room.state.players.get(room.sessionId);
    return { x, y } as { x: number; y: number };
  });
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

async function framesPass(page: Page, count: number) {
  const { frames } = await info(page);
  await page.waitForFunction((n) => (window as any).__petgame.game.frames >= n, frames + count);
}

/** Puts the player at `at` with no wild pal around, and waits until the picture has caught up. */
async function standAt(page: Page, at: { x: number; y: number }) {
  await sendFrom(page, "debug:teleport", at);
  await expect.poll(async () => apart(await serverAt(page), at)).toBeLessThan(40);
  await sendFrom(page, "debug:clearPals", { radius: 1500 });
  await expect.poll(async () => {
    const { me, server, camera } = await info(page);
    return apart(me, server) + Math.hypot(camera.x - me.x, camera.y + 16 - me.y);
  }).toBeLessThan(2);
}

const lookToward = (page: Page, yaw: number) => page.evaluate((v) => void ((window as any).__petgame.game.stage.rig.yaw = v), yaw);

/** Records every message the page sends, with its content and when (ms). */
const recordAll = (page: Page) =>
  page.evaluate(() => {
    const w = window as any, { room } = w.__petgame, send = room.send.bind(room);
    w.__all = [];
    room.send = (type: string, message?: unknown) => (w.__all.push({ type, message, at: performance.now() }), send(type, message));
  });
type Sent = { type: string; message: any; at: number };
const sentOf = async (page: Page, type: string) => (await page.evaluate(() => (window as any).__all as Sent[])).filter((m) => m.type === type);

/** Which way (rad, 0 right, clockwise as the screen's y grows down) a step from `from` along `dir` points on the screen. */
const onScreen = (page: Page, from: { x: number; y: number }, dir: { x: number; y: number }) =>
  page.evaluate(([from, dir]) => {
    const { stage } = (window as any).__petgame.game, a = { x: 0, y: 0 }, b = { x: 0, y: 0 };
    stage.toScreen(from.x, from.y, 0, a);
    stage.toScreen(from.x + dir.x * 10, from.y + dir.y * 10, 0, b);
    return Math.atan2(b.y - a.y, b.x - a.x);
  }, [from, dir]);
const degreesOff = (a: number, b: number) => (Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 180) / Math.PI;

test("3D: however the camera is turned, walking, a dash and what the player faces (so a punch) go the way the screen shows", async ({ browser }) => {
  const page = await join(browser, "Mọi hướng", IN_3D);
  await waitForWorld(page);
  await recordAll(page);
  const keys = { d: 0, s: Math.PI / 2, a: Math.PI, w: -Math.PI / 2 };
  for (const yaw of [0, 0.7, 2.2, -1.9, Math.PI]) {
    for (const [key, wanted] of Object.entries(keys)) {
      const where = `yaw ${yaw.toFixed(1)}, key ${key}`;
      await standAt(page, OPEN);
      await lookToward(page, yaw);
      await framesPass(page, 2);
      const from = await serverAt(page);
      await page.keyboard.down(key);
      await expect.poll(async () => apart(await serverAt(page), from), { message: where, intervals: [50] }).toBeGreaterThan(50);
      const to = await serverAt(page), dir = { x: to.x - from.x, y: to.y - from.y };
      // Judged in the middle of the picture, where the player is: farther out perspective bends directions.
      expect(degreesOff(await onScreen(page, (await info(page)).me, dir), wanted), `${where}: walk`).toBeLessThan(8);
      if (key === "d" || key === "w") {
        // The dash follows the held key.
        const before = (await sentOf(page, "dash")).length;
        await expect.poll(async () => {
          await page.keyboard.press("Shift");
          return (await sentOf(page, "dash")).length;
        }, { message: `${where}: dashes` }).toBeGreaterThan(before);
        const { message } = (await sentOf(page, "dash")).at(-1)!;
        expect(degreesOff(await onScreen(page, (await info(page)).me, message), wanted), `${where}: dash`).toBeLessThan(8);
      }
      // Read while walking: after a short walk the correction toward the server may turn the player back, in 2D too.
      const heading = await page.evaluate(() => ({ ...(window as any).__petgame.game.me().heading }));
      await page.keyboard.up(key);
      expect(degreesOff(await onScreen(page, (await info(page)).me, heading), wanted), `${where}: facing`).toBeLessThan(12);
    }
  }
});

test("3D: turning the camera while walking tells the server at most 20 times a second, and letting go stops at once", async ({ browser }) => {
  const page = await join(browser, "Vừa đi vừa xoay", IN_3D);
  await waitForWorld(page);
  await standAt(page, OPEN);
  await recordAll(page);
  await page.keyboard.down("w");
  await page.keyboard.down("x");
  await page.waitForTimeout(4000); // a rate can only be measured over time
  await page.keyboard.up("w");
  await expect.poll(async () => (await sentOf(page, "input")).at(-1)?.message).toEqual({ x: 0, y: 0 });
  const walked = await sentOf(page, "input");
  await framesPass(page, 10);
  await page.keyboard.up("x");
  // Standing, a turning camera says nothing.
  expect((await sentOf(page, "input")).length).toBe(walked.length);
  const times = walked.map((m) => m.at);
  const most = Math.max(...times.map((t) => times.filter((u) => u >= t && u < t + 1000).length));
  expect(times.length, "the heading followed the camera").toBeGreaterThan(10);
  expect(most, "inputs within one second").toBeLessThanOrEqual(21); // 20 turns and the press itself
});

for (const [where, options, left, right] of [
  ["upright", PHONE, { x: 90, y: 620 }, { x: 230, y: 480 }],
  ["sideways", { ...PHONE, viewport: { width: 844, height: 390 } }, { x: 150, y: 290 }, { x: 480, y: 250 }],
] as const) {
  test(`3D on a phone held ${where}: one thumb walks while the other turns the camera`, async ({ browser }) => {
    const page = await join(browser, "Hai ngón", IN_3D, options);
    await waitForWorld(page);
    await standAt(page, OPEN);
    const cdp = await page.context().newCDPSession(page);
    const fingers = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number; id: number }[]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    const stick = page.locator(".joystick-base");
    const zoom = () => page.evaluate(() => (window as any).__petgame.game.stage.rig.zoom as number);
    const thumb = { ...left, y: left.y - 50, id: 0 };

    await fingers("touchStart", [{ ...left, id: 0 }]);
    await fingers("touchMove", [thumb]);
    const from = await serverAt(page);
    await expect.poll(async () => apart(await serverAt(page), from)).toBeGreaterThan(30);
    // The second thumb lands late, on the right: it turns, it does not pinch, and the first goes on walking.
    await fingers("touchStart", [thumb, { ...right, id: 1 }]);
    for (let i = 1; i <= 10; i++) await fingers("touchMove", [thumb, { x: right.x + i * 12, y: right.y, id: 1 }]);
    await framesPass(page, 3); // the browser hands over the last move with the next frame
    const yaw = await yawOf(page);
    expect(yaw).toBeGreaterThan(0.4);
    expect(await zoom()).toBe(1);
    await expect(stick).toBeVisible();
    await framesPass(page, 6);
    const turned = await serverAt(page);
    await expect.poll(async () => apart(await serverAt(page), turned)).toBeGreaterThan(40);
    const to = await serverAt(page);
    // Up on the stick is away from the camera as it looks now.
    expect(degreesOff(Math.atan2(to.x - turned.x, turned.y - to.y), yaw)).toBeLessThan(12);

    // The turning thumb leaves first (a finger missing from the list is lifted): still walking, the camera stays.
    await fingers("touchMove", [thumb]);
    await framesPass(page, 3);
    await expect(stick).toBeVisible();
    await fingers("touchEnd", []);
    await expect(stick).toBeHidden();
    expect(await yawOf(page)).toBe(yaw);
    await expect.poll(async () => {
      const a = await serverAt(page);
      await framesPass(page, 4);
      return apart(a, await serverAt(page));
    }).toBeLessThan(0.5);
  });
}

test("3D: a panel the keyboard is in keeps the camera's keys too", async ({ browser }) => {
  const page = await join(browser, "Bảng", IN_3D);
  await waitForWorld(page);
  await sendFrom(page, "debug:givePal", { species: "leafkit", level: 3 });
  await expect(page.locator(".party-card.follow")).toHaveCount(1);
  // The question before a pal is let go, then the panel behind it with the focus a key gave back.
  await page.locator(".party-btn").click();
  await page.locator(".party-release-toggle").click();
  await page.locator(".party-card.follow .party-action.release").click();
  await expect(page.locator(".confirm-keep")).toBeFocused();
  const zoom = () => page.evaluate(() => (window as any).__petgame.game.stage.rig.zoom as number);
  const nothingMoves = async () => {
    await page.keyboard.down("x");
    await framesPass(page, 6);
    await page.keyboard.up("x");
    await page.keyboard.press("-");
    await framesPass(page, 2);
    expect(await yawOf(page)).toBe(0);
    expect(await zoom()).toBe(1);
  };
  await nothingMoves();
  await page.keyboard.press("Escape");
  await expect(page.locator(".party-confirm")).toBeHidden();
  await expect(page.locator(".party-release-toggle")).toBeFocused();
  await nothingMoves();

  // Out of the panel they work again.
  await page.keyboard.press("Escape");
  await expect(page.locator(".pals-panel")).toBeHidden();
  await page.keyboard.press("-");
  await expect.poll(zoom).toBeCloseTo(1.1, 5);
  await page.keyboard.press("+");
  await expect.poll(zoom).toBeCloseTo(1, 5);
  await page.keyboard.down("z");
  await expect.poll(() => yawOf(page)).toBeLessThan(-0.2);
  await page.keyboard.up("z");
});

test("3D: the connection drops and comes back: the camera still turns, the player stands, then walks on", async ({ browser }) => {
  const { page, cut, restore } = await openWithSwitch(browser, "Rớt mạng", IN_3D);
  await enterLobby(page, "Rớt mạng");
  await waitForWorld(page);
  await standAt(page, OPEN);
  const overlay = page.locator(".net-overlay");
  await cut();
  await expect(overlay).toBeVisible();
  const at = (await info(page)).me;
  await page.keyboard.down("w");
  await page.keyboard.down("x");
  await expect.poll(() => yawOf(page), { intervals: [50] }).toBeGreaterThan(1);
  await page.keyboard.up("x");
  expect(apart((await info(page)).me, at)).toBeLessThan(2);
  restore();
  await expect(overlay).toBeHidden({ timeout: 30_000 });
  // W is still held: it counts again.
  const from = await serverAt(page);
  await expect.poll(async () => apart(await serverAt(page), from)).toBeGreaterThan(60);
  await page.keyboard.up("w");
  const to = await serverAt(page);
  expect(degreesOff(Math.atan2(to.x - from.x, from.y - to.y), await yawOf(page))).toBeLessThan(12);
});

test("3D: beaten by the boss, the player is back at the campfire, whole and in the middle of the picture", async ({ browser }) => {
  const page = await join(browser, "Ngã", IN_3D);
  await waitForWorld(page);
  const boss = await page.evaluate(() => {
    let at: { x: number; y: number } | undefined;
    (window as any).__petgame.room.state.pals.forEach((p: any) => p.boss && (at = { x: p.x, y: p.y }));
    return at!;
  });
  await sendFrom(page, "debug:teleport", { x: boss.x + 60, y: boss.y });
  await expect.poll(async () => apart(await serverAt(page), boss)).toBeLessThan(400);
  await expect.poll(async () => apart(await serverAt(page), boss), { timeout: 90_000 }).toBeGreaterThan(900);
  await expect.poll(async () => {
    const { me, server, camera } = await info(page);
    return apart(me, server) + Math.hypot(camera.x - me.x, camera.y + 16 - me.y);
  }).toBeLessThan(3);
  const mine = await page.evaluate(() => {
    const { game } = (window as any).__petgame, { actor } = game.me() ? { actor: game.me() } : { actor: undefined }, at = { x: 0, y: 0 };
    const seen = game.stage.toScreen(actor.pos.x, actor.pos.y, 20, at);
    return { ...actor.root, seen, x: at.x / innerWidth, y: at.y / innerHeight };
  });
  expect(mine).toMatchObject({ visible: true, alpha: 1, seen: true });
  expect(Math.abs(mine.x - 0.5)).toBeLessThan(0.05);
  expect(Math.abs(mine.y - 0.5)).toBeLessThan(0.15);
});

test("3D: the browser takes the picture away: given back it is drawn again, otherwise a card leads to the lobby", async ({ browser }) => {
  const page = await join(browser, "Mất hình", IN_3D);
  await waitForWorld(page);
  await standAt(page, OPEN);
  await page.evaluate(() => {
    const w = window as any, canvas = document.querySelector("canvas[data-engine]") as HTMLCanvasElement;
    // Three.js asks for the context back by itself; the browser's test extension only gives it back when told.
    w.__lose = (canvas.getContext("webgl2") as WebGL2RenderingContext).getExtension("WEBGL_lose_context");
  });
  /** How many different colours a frame has: 1 for a blank picture. */
  const colours = async () => {
    const shot = await page.screenshot({ clip: { x: 400, y: 350, width: 400, height: 200 } });
    return page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const c = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
      c.drawImage(image, 0, 0);
      const p = c.getImageData(0, 0, image.width, image.height).data, seen = new Set<number>();
      for (let i = 0; i < p.length; i += 4) seen.add((p[i] >> 3 << 10) | (p[i + 1] >> 3 << 5) | (p[i + 2] >> 3));
      return seen.size;
    }, shot.toString("base64"));
  };
  const card = page.locator(".net-overlay");
  const whole = await colours();
  expect(whole).toBeGreaterThan(20);

  await page.evaluate(() => (window as any).__lose.loseContext());
  await framesPass(page, 5); // the game itself goes on
  await page.evaluate(() => (window as any).__lose.restoreContext());
  await framesPass(page, 5);
  await expect.poll(colours).toBeGreaterThan(whole / 2);
  await page.waitForTimeout(5500); // past the time a lost picture is waited for
  await expect(card).toBeHidden();

  await page.evaluate(() => (window as any).__lose.loseContext());
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card).toContainText("Mất hình");
  // Given back late, after the card: the game can be seen and played again, so the card goes.
  await page.evaluate(() => (window as any).__lose.restoreContext());
  await expect(card).toBeHidden();
  await page.evaluate(() => (window as any).__lose.loseContext());
  await expect(card).toBeVisible({ timeout: 15_000 });
  await card.getByRole("button").click();
  await expect(page.locator("#join-btn")).toBeEnabled();
});

for (const [kind, address] of [["2D", "/?quality=low"], ["3D", IN_3D]] as const) {
  test(`${kind}: a punch at nothing, or a dash, right after letting go of the keys goes where the player went`, async ({ browser }) => {
    const page = await join(browser, `Đấm ${kind}`, address);
    await waitForWorld(page);
    await recordAll(page);
    await page.evaluate(() => {
      const w = window as any, { effects } = w.__petgame.game, slash = effects.slash.bind(effects);
      w.__swings = [];
      effects.slash = (at: unknown, dir: { x: number; y: number }, reach: number) => (w.__swings.push({ x: dir.x, y: dir.y }), slash(at, dir, reach));
    });
    let dashes = 0;
    for (const [key, x, y] of [["d", 1, 0], ["a", -1, 0], ["s", 0, 1], ["w", 0, -1]] as const) {
      await standAt(page, OPEN);
      await page.evaluate(() => void ((window as any).__swings.length = 0));
      await page.keyboard.down(key);
      await framesPass(page, 4);
      await page.keyboard.up(key);
      // While the picture is still being pulled back to where the server has the player.
      await framesPass(page, 5);
      await page.keyboard.press("Space");
      const swings = () => page.evaluate(() => (window as any).__swings as { x: number; y: number }[]);
      await expect.poll(async () => (await swings()).length, { message: `punch after ${key}` }).toBe(1);
      const [swing] = await swings();
      expect(swing.x * x + swing.y * y, `punch after ${key}`).toBeGreaterThan(0.95);
      await page.keyboard.press("Shift");
      await expect.poll(async () => (await sentOf(page, "dash")).length, { message: `dash after ${key}` }).toBe(++dashes);
      const { message } = (await sentOf(page, "dash")).at(-1)!;
      expect(message.x * x + message.y * y, `dash after ${key}`).toBeGreaterThan(0.95);
      await page.waitForFunction(() => performance.now() >= (window as any).__petgame.game.nextDashAt);
    }
  });
}
