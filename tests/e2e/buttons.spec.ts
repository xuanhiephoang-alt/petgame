import { expect, test, type Browser, type BrowserContext, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";

// T40: the buttons used on the move press only with the main pointer button, and work by keyboard (Enter) too.
// Helpers below are copied from multiplayer.spec.ts because T63 holds that file; to be gathered into one module in T16.

const contexts: BrowserContext[] = [];
test.afterEach(async () => {
  await Promise.all(contexts.splice(0).map((c) => c.close()));
});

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

/** Notes the type of every message the page sends (as `window.__sent`). */
async function recordSends(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const w = window as any;
    w.__sent = [] as string[];
    const room = w.__petgame.room;
    const sendOriginal = room.send.bind(room);
    room.send = (type: string, message?: unknown) => (w.__sent.push(type), sendOriginal(type, message));
  });
  return () => page.evaluate(() => (window as any).__sent as string[]);
}

/**
 * Counts what the buttons do: the HUD's actions call `game.controls.<name>()` and `game.skillBar.press()` when pressed,
 * so wrapping those counts presses on the client, whatever the server would say (health, berries, a pal near).
 */
async function countPresses(page: Page): Promise<(name: string) => Promise<number>> {
  await page.evaluate(() => {
    const w = window as any;
    w.__counts = {} as Record<string, number>;
    const wrap = (owner: any, method: string, name: string) => {
      const original = owner[method].bind(owner);
      owner[method] = (...args: unknown[]) => ((w.__counts[name] = (w.__counts[name] ?? 0) + 1), original(...args));
    };
    const { controls, skillBar } = w.__petgame.game;
    for (const name of ["eat", "toggleBall", "attack", "throwBall", "dash"]) wrap(controls, name, name);
    wrap(skillBar, "press", "skill");
  });
  return (name) => page.evaluate((n) => ((window as any).__counts[n] ?? 0) as number, name);
}

/** A new device in a world of its own, with an Emberpup following (so the skill bar shows), and the game drawn. */
async function openWorld(browser: Browser, name: string, options: BrowserContextOptions) {
  const context = await browser.newContext(options);
  contexts.push(context);
  const page = await context.newPage();
  await page.goto("/?quality=low");
  await enterLobby(page, name);
  await waitForWorld(page);
  await page.waitForFunction(() => (window as any).__petgame?.game?.frames > 0);
  await sendFrom(page, "debug:givePal", { species: "emberpup", level: 8 });
  await sendFrom(page, "debug:give");
  await expect(page.locator(".skill-btn").first()).toBeVisible();
  const sent = await recordSends(page);
  const count = await countPresses(page);
  return { page, sent, count };
}

const palAutos = async (sent: () => Promise<string[]>) => (await sent()).filter((t) => t === "palAuto").length;

test("buttons (desktop mouse): only the left button presses Ăn, Bóng, a skill button and Tự động", async ({ browser }) => {
  test.slow();
  const { page, sent, count } = await openWorld(browser, "Mouse", { viewport: { width: 1280, height: 720 } });
  const buttons: { name: string; locator: Locator; read: () => Promise<number> }[] = [
    { name: "Ăn", locator: page.locator(".eat-btn"), read: () => count("eat") },
    { name: "Bóng", locator: page.locator(".ball-btn"), read: () => count("toggleBall") },
    { name: "ô chiêu", locator: page.locator(".skill-btn").first(), read: () => count("skill") },
    { name: "Tự động", locator: page.locator(".skill-auto"), read: () => palAutos(sent) },
  ];
  for (const b of buttons) {
    await b.locator.click({ button: "right" });
    await b.locator.click({ button: "middle" });
    await b.locator.click({ modifiers: ["Control"] });
    expect(await b.read(), `${b.name}: right, middle and Ctrl+click do nothing`).toBe(0);
    await b.locator.click();
    expect(await b.read(), `${b.name}: the left button presses once`).toBe(1);
  }
});

test("buttons (touch laptop): the mouse's right and middle buttons do nothing on Đánh, Bắt and 💨; the left button and a tap press once", async ({ browser }) => {
  test.slow();
  const { page, count } = await openWorld(browser, "Laptop", { viewport: { width: 1280, height: 720 }, hasTouch: true });
  const buttons = [
    { name: "Đánh", locator: page.locator(".btn-attack"), key: "attack" },
    { name: "Bắt", locator: page.locator(".btn-capture"), key: "throwBall" },
    { name: "💨", locator: page.locator(".btn-dash"), key: "dash" },
  ];
  for (const b of buttons) {
    await b.locator.click({ button: "right" });
    await b.locator.click({ button: "middle" });
    expect(await count(b.key), `${b.name}: right and middle do nothing`).toBe(0);
    await b.locator.click();
    expect(await count(b.key), `${b.name}: the left button presses once`).toBe(1);
    await b.locator.tap();
    expect(await count(b.key), `${b.name}: a tap presses once more`).toBe(2);
  }
});

test("buttons (keyboard): Enter on a focused button presses it once; Space on it is still Đánh", async ({ browser }) => {
  test.slow();
  const { page, sent, count } = await openWorld(browser, "Keys", { viewport: { width: 1280, height: 720 } });
  const enterOn = async (locator: Locator) => {
    await locator.focus();
    await page.keyboard.press("Enter");
  };
  await enterOn(page.locator(".eat-btn"));
  expect(await count("eat")).toBe(1);
  await enterOn(page.locator(".ball-btn"));
  expect(await count("toggleBall")).toBe(1);
  await enterOn(page.locator(".skill-btn").first());
  expect(await count("skill")).toBe(1);
  await enterOn(page.locator(".skill-auto"));
  expect(await palAutos(sent)).toBe(1);

  // Space on a focused button is the game's attack key, not a press of the button.
  const attacks = async () => (await sent()).filter((t) => t === "attack").length;
  const attacksBefore = await attacks();
  await page.locator(".eat-btn").focus();
  await page.keyboard.press(" ");
  expect(await count("eat")).toBe(1);
  await expect.poll(attacks).toBe(attacksBefore + 1);

  // On a touch screen: Enter on Đánh attacks once, and so does Space (not twice).
  const touch = await openWorld(browser, "Keys touch", { viewport: { width: 1280, height: 720 }, hasTouch: true });
  await touch.page.locator(".btn-attack").focus();
  await touch.page.keyboard.press("Enter");
  expect(await touch.count("attack")).toBe(1);
  await touch.page.keyboard.press(" ");
  expect(await touch.count("attack")).toBe(2);
});
