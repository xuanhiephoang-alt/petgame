import { expect, test, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { cleanUpAfterEach, enterLobby, newContext, recordSends, sendFrom, waitForWorld } from "./helpers.ts";

cleanUpAfterEach();

// T40: the buttons used on the move press only with the main pointer button, and work by keyboard (Enter) too.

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
  const context = await newContext(browser, options);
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

/** `POINTER_CLICK_MS` of ui/press.ts: how long after a press ends a click with no pointer is taken as its echo. */
const POINTER_CLICK_MS = 800;

test("buttons (desktop mouse and keyboard): a press that ran is the only one that holds back Enter, a press dragged off ends there, and Enter held presses once (T97)", async ({ browser }) => {
  test.slow();
  const { page, count } = await openWorld(browser, "Keys mouse", { viewport: { width: 1280, height: 720 } });
  const ball = page.locator(".ball-btn");

  // (a) A middle click is no press: Enter right after it still presses Bóng.
  await ball.click({ button: "middle" });
  await ball.focus();
  await page.keyboard.press("Enter");
  expect(await count("toggleBall"), "a middle click held back Enter").toBe(1);

  // (b) Pressed, dragged off the button and let go elsewhere (a mouse is not held by the button): the press ends there.
  const box = (await ball.boundingBox())!;
  const away = (await page.locator(".hud-status").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(away.x + away.width / 2, away.y + away.height / 2);
  await page.mouse.up();
  expect(await count("toggleBall"), "the press runs on pointerdown, the drop does nothing").toBe(2);
  // The rule is a span of time, so there is no state to wait for: 1 s sits between the 0.8 s window of a press that
  // ended and the 5 s of one still held.
  await page.waitForTimeout(POINTER_CLICK_MS + 200);
  await ball.focus();
  await page.keyboard.press("Enter");
  expect(await count("toggleBall"), "Enter after a drag-off was held back").toBe(3);

  // (c) Enter held down: Playwright sends the repeats with `repeat: true`; one press is one action.
  await ball.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  expect(await count("toggleBall"), "Enter held pressed Bóng more than once").toBe(4);
});
