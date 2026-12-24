import { fileURLToPath } from "node:url";
import { expect, test, type Browser, type BrowserContext, type BrowserContextOptions, type Page, type WebSocketRoute } from "@playwright/test";
import { Client, type Room } from "@colyseus/sdk";
import { FRAME, HoldQueue, checkHold } from "./holdQueue.ts";

export { FRAME } from "./holdQueue.ts";

/** The e2e server (playwright.config.ts): it builds the client first and serves dist/, like `npm run play`. Same as baseURL. */
export const SERVER = "http://localhost:2567";

/** The lobby script of the build: the entry chunk /build/index-<hash>.js (index.html's module tag; Vite assetsDir "build"). */
export const LOBBY_SCRIPT = /\/build\/index-[\w-]+\.js(\?.*)?$/;

/** How long index.html's load watchdog waits before it says the lobby is still loading (docs/design/multiplayer.md). */
export const LOBBY_SLOW_MS = 15_000;

/** dist/build of the client the e2e server serves (filled by `npm run build` before the server starts). */
export const BUILD_DIR = fileURLToPath(new URL("../../packages/client/dist/build/", import.meta.url));

/**
 * The scripts a built index.html loads: `modules` = src of every <script type="module">, `preloads` = href of every
 * <link rel="modulepreload">, as written. Comments are dropped first (index.html's comments mention <script>).
 */
export function lobbyTags(html: string): { modules: string[]; preloads: string[] } {
  const modules: string[] = [];
  const preloads: string[] = [];
  // Attributes are read by name, so their order in the tag does not matter.
  const attr = (tag: string, name: string): string | undefined => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
  for (const tag of html.replace(/<!--[\s\S]*?-->/g, "").match(/<(?:script|link)\b[^>]*>/g) ?? []) {
    if (tag.startsWith("<script") && attr(tag, "type") === "module") {
      const src = attr(tag, "src");
      if (src !== undefined) modules.push(src);
    } else if (tag.startsWith("<link") && attr(tag, "rel") === "modulepreload") {
      const href = attr(tag, "href");
      if (href !== undefined) preloads.push(href);
    }
  }
  return { modules, preloads };
}

/**
 * Contexts opened by the tests; each spec's cleanUpAfterEach closes them. Pages render WebGL in software here: they are
 * closed after each test so they do not keep eating CPU and starve the next test.
 */
export const contexts: BrowserContext[] = [];
/** Players that joined through the SDK without a page (see `observer`): they leave when the test ends, passed or not. */
export const observers: Room[] = [];
/** What the pages did (navigations, errors): printed only when a test fails. Only `watch` writes it. */
const pageLog: string[] = [];

/**
 * Registers the afterEach every spec needs: prints the page log when the test failed, lets the SDK players leave (not
 * awaited), closes the contexts. Call it once at the top level of each spec file, never from this module: a module is
 * loaded once per worker, so a hook registered here would attach to the first spec file only.
 */
export function cleanUpAfterEach(): void {
  test.afterEach(async ({}, testInfo) => {
    if (testInfo.status !== testInfo.expectedStatus && pageLog.length > 0) console.log(`Page log:\n${pageLog.join("\n")}`);
    pageLog.length = 0;
    for (const other of observers.splice(0)) {
      try {
        void other.leave(); // not awaited: a room that has already left never answers again
      } catch {
        // Its socket was already closed.
      }
    }
    await Promise.all(contexts.splice(0).map((c) => c.close()));
  });
}

/**
 * Records what a page does into `pageLog`: navigations of the main frame, script errors, console errors,
 * and documents or scripts that failed to load.
 */
export function watch(page: Page, tag: string): void {
  const note = (text: string) => pageLog.push(`${new Date().toISOString().slice(11, 23)} [${tag}] ${text}`);
  page.on("framenavigated", (frame) => frame === page.mainFrame() && note(`navigated ${frame.url()}`));
  page.on("pageerror", (err) => note(`pageerror ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") note(`console.${msg.type()} ${msg.text()}`);
  });
  page.on("requestfailed", (request) => {
    const type = request.resourceType();
    if (type === "document" || type === "script") note(`requestfailed ${type} ${request.url()} ${request.failure()?.errorText}`);
  });
}

/** A phone held upright, with touch. */
export const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

/** A new browser context (a new device: an empty localStorage) that cleanUpAfterEach closes at the end of the test. */
export async function newContext(browser: Browser, options: BrowserContextOptions = {}): Promise<BrowserContext> {
  const context = await browser.newContext(options);
  contexts.push(context);
  return context;
}

/**
 * Opens the game in a fresh browser context (an empty localStorage: a new device); `tag` names the page in the log.
 * `options` shape the device (a phone's screen and touch, say); by default it is the desktop browser.
 */
export async function openPage(browser: Browser, path = "/", tag = "page", options: BrowserContextOptions = {}, before?: (page: Page) => Promise<void>): Promise<Page> {
  const context = await newContext(browser, options);
  const page = await context.newPage();
  watch(page, tag);
  await before?.(page); // e.g. a notch (`safeArea`): set before the page loads
  // Software-rendered WebGL here: skip post-processing so tests stay fast.
  await page.goto(path + (path.includes("?") ? "&" : "?") + "quality=low");
  return page;
}

/**
 * Types the name and presses "Vào chơi". The lobby is ready when the button is enabled: index.html keeps it locked
 * until main.ts has attached the submit handler, and a press before that would make the browser submit the form
 * itself (the page reloads with an empty name box and the world is never entered).
 * `press` is how to go in: the button, or Enter in the name box (the keyboard way: the form submits itself and the
 * `submit` handler takes it).
 */
export async function enterLobby(page: Page, name: string, press: "click" | "enter" = "click"): Promise<void> {
  await page.locator("#join-btn:enabled").waitFor();
  await page.fill("#name", name);
  await expect(page.locator("#name")).toHaveValue(name);
  if (press === "enter") await page.locator("#name").press("Enter");
  else await page.click("#join-btn");
}

/** Opens the game as a new device (`openPage`, the tag is the name) and enters the lobby with that name. */
export async function join(browser: Browser, name: string, path = "/", options: BrowserContextOptions = {}, before?: (page: Page) => Promise<void>): Promise<Page> {
  const page = await openPage(browser, path, name, options, before);
  await enterLobby(page, name);
  return page;
}

/**
 * Waits until the world is drawn and the lobby has gone (main.ts removes it once Game.create is done); fails at once
 * if the lobby shows a card (#join-status) instead.
 */
export async function waitForWorld(page: Page): Promise<void> {
  const state = await page.waitForFunction(() => {
    const card = document.getElementById("join-status");
    if (card && !card.hidden) return card.textContent;
    return !document.getElementById("lobby") && (window as any).__petgame?.room?.state?.players?.size > 0 ? "ok" : false;
  });
  const value = await state.jsonValue();
  if (value !== "ok") throw new Error(`Still in the lobby: ${value}`);
}

/** How many players the page's room state has. */
export const playerCount = (page: Page) =>
  page.evaluate(() => (window as any).__petgame.room.state.players.size as number);

/** Sends a message to the server as the page's player would (the room is exposed on `window.__petgame` for tests). */
export const sendFrom = (page: Page, type: string, message: object = {}) =>
  page.evaluate(([t, m]) => (window as any).__petgame.room.send(t, m), [type, message] as [string, object]);

/** Starts a record of the messages this page sends to the server; returns a function that reads their types so far. */
export async function recordSends(page: Page): Promise<() => Promise<string[]>> {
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
 * Joins a world as one more player through the SDK, without a page (so without WebGL). What it sees is what the server
 * shares with everyone, so it can tell what the other players' pages do to the world. It leaves when the test ends.
 */
export async function observer(roomId: string, name: string): Promise<Room> {
  const room = await new Client(SERVER).joinById(roomId, { name });
  observers.push(room);
  return room;
}

/**
 * Waits until a world is closed: joining it by id is refused as "not found" (522, not "is locked"). Send
 * `debug:emptyHold { ms: 0 }` and leave first, or the world stays open for the full hold. A probe that gets in leaves
 * (it stands 1.5 s in the world, T93); the polls are further apart than the world takes to close after that, so a probe never holds it open.
 * Waits up to 30 s: if the leave message sent as a page unloads (`pagehide`) is lost, the server takes it for a dropped
 * connection and waits 20 s to reconnect before the world is empty, then closes it within about 1 s.
 */
export async function closedWorld(roomId: string): Promise<void> {
  await expect
    .poll(
      async () => {
        try {
          const probe = await new Client(SERVER).joinById(roomId, { name: "Probe" });
          await probe.leave();
          return "open";
        } catch (err: any) {
          return err?.code === 522 && !/is locked/.test(String(err?.message)) ? "closed" : `other: ${err?.code} ${err?.message}`;
        }
      },
      { intervals: [3000], timeout: 30_000 },
    )
    .toBe("closed");
}

/** What the switches of openWithSwitch really did (a test can prove it): one-shot uses and frames held. */
export interface SwitchUse {
  hung: number;
  flapped: number;
  /** State frames (full state or patch) that holdState kept back. */
  held: number;
}

/**
 * Opens the game in a fresh browser context (a new device) with a switch on its connection to the server, to cut the
 * network the way a phone losing its signal would. Playwright's `routeWebSocket` sits between the page and the real
 * server (it has to be set up before the page loads: the SDK takes the WebSocket class when its module is loaded).
 * - `cut()` closes the page's sockets with code 4010 (what the browser's own "offline" event makes the SDK do), so the
 *   server learns of it at once, and from then on turns away every try to connect, until...
 * - `restore()` lets the next try through.
 * - `freeze()` is the other way a connection fails: the sockets open now stay open but nothing crosses them any more
 *   (no close, no word either way), as on a dead mobile link. Tries made after it go through.
 * Two more switches, each for the next connection only (once `restore()` has let it through):
 * - `hangNext()`: the socket opens for the page but is never connected to the server and nothing is sent: the page
 *   sees an open socket that never gets JOIN_ROOM (a Wi-Fi login page, a 4G link that died half way).
 * - `flapNext()`: connects to the server and passes what the page sends, but drops the server's first message
 *   (JOIN_ROOM) and closes both ends: the line dies while the server already took the player back.
 * - `holdState(ms, after)` keeps state frames back for `ms` after the first server frame that matches `after`, as a slow
 *   link would. `after` is a frame code other than a state frame (`FRAME.JOIN_ROOM`, `FRAME.ROOM_DATA`; a state code
 *   throws), or non-empty text inside a message. The request is used once, on the first match. Only a new request
 *   (holdState again) can lengthen a hold: if its match comes while a hold runs on that socket, the hold lasts until the
 *   later end. Messages still pass at once, and when the hold ends every kept frame goes out in order (HoldQueue,
 *   tests/e2e/holdQueue.ts).
 * `used` counts what the one-shot switches really did: `hung` and `flapped` (times `hangNext`/`flapNext` acted) and
 * `held` (state frames `holdState` kept back), so a test can prove a switch was reached.
 * Not `context.setOffline`: it leaves an open socket open and the server blind to the loss until its ping runs out 6-9 s
 * later. A message the page sends while it unloads (`pagehide`) does not pass through a route, so a test that closes
 * pages must not use this.
 */
export async function openWithSwitch(browser: Browser, name: string, path = "/", options: BrowserContextOptions = {}) {
  const context = await newContext(browser, options);
  let down = false;
  let hang = false;
  let flap = false;
  let hold: { ms: number; after: string | number } | undefined;
  const used: SwitchUse = { hung: 0, flapped: 0, held: 0 };
  const sockets: { page: WebSocketRoute; server: WebSocketRoute }[] = [];
  const frozen = new Set<WebSocketRoute>();
  await context.routeWebSocket(/:2567\//, (ws) => {
    if (down) return void ws.close({ code: 4010, reason: "test: network down" });
    if (hang) {
      hang = false;
      used.hung++;
      return; // opened for the page, connected to nothing
    }
    const server = ws.connectToServer();
    sockets.push({ page: ws, server });
    const flapping = flap;
    flap = false;
    let dropped = false;
    // State frames kept back by holdState on this socket. A frozen socket carries nothing, so what is let out then is dropped.
    const kept = new HoldQueue<string | Buffer>((frame) => {
      if (!frozen.has(ws)) ws.send(frame);
    });
    // Everything crosses both ways (and a close on one side closes the other), unless the socket was frozen.
    ws.onMessage((message) => void (frozen.has(ws) || server.send(message)));
    server.onMessage((message) => {
      if (frozen.has(ws)) return;
      if (flapping && !dropped) {
        dropped = true;
        used.flapped++;
        void server.close().catch(() => {});
        void ws.close({ code: 4010, reason: "test: the line died" }).catch(() => {});
        return;
      }
      const code = typeof message === "string" ? -1 : message[0] & 31;
      const isState = code === FRAME.ROOM_STATE || code === FRAME.ROOM_STATE_PATCH;
      if (isState) {
        if (kept.pass(message)) used.held++;
        return;
      }
      if (hold && (typeof hold.after === "number" ? code === hold.after : typeof message !== "string" && message.includes(hold.after))) {
        kept.hold(hold.ms);
        hold = undefined;
      }
      ws.send(message);
    });
    ws.onClose((code, reason) => {
      kept.drop();
      void server.close({ code, reason }).catch(() => {});
    });
    server.onClose((code, reason) => {
      kept.drop();
      void ws.close({ code, reason }).catch(() => {});
    });
  });
  // The SDK opens its socket with `new WebSocket(url, { headers, protocols })` and, because the browser's own class throws
  // on that, falls back to `new WebSocket(url)`. Playwright's stand-in for the class does not throw, and then silently never
  // connects to the server: this makes it throw like the real one. It must come after the route, to wrap the stand-in.
  await context.addInitScript(() => {
    const Standin = window.WebSocket;
    window.WebSocket = class extends Standin {
      constructor(url: string | URL, protocols?: string | string[]) {
        if (protocols !== undefined && typeof protocols === "object" && !Array.isArray(protocols)) throw new SyntaxError("The subprotocol is invalid.");
        super(url, protocols);
      }
    };
  });
  const page = await context.newPage();
  watch(page, name);
  await page.goto(path + (path.includes("?") ? "&" : "?") + "quality=low");
  return {
    page,
    cut: async () => {
      down = true;
      await Promise.all(sockets.splice(0).map(({ server }) => server.close({ code: 4010, reason: "test: network down" }).catch(() => {})));
    },
    restore: () => {
      down = false;
    },
    freeze: () => sockets.forEach(({ page: socket }) => frozen.add(socket)),
    hangNext: () => {
      hang = true;
    },
    flapNext: () => {
      flap = true;
    },
    holdState: (ms: number, after: string | number) => {
      checkHold(ms, after);
      hold = { ms, after };
    },
    used,
  };
}

/** One touch target found by `touchTargets`. */
export interface Target {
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
export const touchTargets = (page: Page, scope: string) =>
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
export async function expectTouchable(page: Page, scope: string, where: string, allowed?: (t: Target) => boolean): Promise<string[]> {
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
export const panelFits = (page: Page, selector: string) =>
  page.evaluate((selector) => {
    const el = document.querySelector<HTMLElement>(selector)!;
    const r = el.getBoundingClientRect();
    return { inside: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, sideways: el.scrollWidth > el.clientWidth, box: [r.left, r.top, r.right, r.bottom].map(Math.round) };
  }, selector);

/** The texts of the toasts being shown (not fading out), in the order shown. */
export const shownToasts = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".hud-toasts > .toast:not(.out)")].map((el) => el.textContent ?? ""));

/** The two longest high toasts there are (the boss reward as the server words it, and a level-up with two new skills). */
export const LONGEST_TOASTS = [
  "Hạ được trùm! 🏆 🪵\xa015  🪨\xa025  🫐\xa010  🔵\xa02  🛡️\xa0Giáp hiệp sĩ · Emberpup +250 XP",
  "Frostfang lên cấp 15! ⭐ Học được chiêu mới: ❄️ Hơi thở băng giá, 🌨️ Bão tuyết",
];

/** Rounded [x, y, width, height] of each selector's first element (zeros when hidden), keyed by selector. */
export const boxesOf = (page: Page, selectors: readonly string[]) =>
  page.evaluate(
    (sel) =>
      Object.fromEntries(
        sel.map((s) => {
          const r = document.querySelector(s)!.getBoundingClientRect();
          return [s, [r.x, r.y, r.width, r.height].map(Math.round)];
        }),
      ),
    selectors,
  );
