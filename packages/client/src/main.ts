import { DEFAULT_WORN, HAIR_COLORS, HAIR_STYLES, SKIN_TONES, getWearable, sanitizeLook, type Look, type Worn } from "@petgame/shared";
import { Game } from "./game/Game.ts";
import type { WorldView } from "./view/types.ts";
import { loadDollArt } from "./game/art/doll.ts";
import { DollPreview, LookPicker } from "./ui/wardrobe.ts";
import { ConnectionOverlay } from "./ui/connection.ts";
import { canResume, connect, joinFailure, lobbyUrl, type GameRoom } from "./net/connection.ts";
import { arrival, arrivalHint, joinCard, recentWorlds, returnOffer, startCard, startFailure, withRecentWorld, withWorldClosed, type JoinCard } from "./ui/joinStatus.ts";
import { ConnectionWatch, reloadWhenRestored, retakePlace, type NetStatus } from "./net/reconnect.ts";
import { SeenNotes } from "./net/seen.ts";
import { LOBBY_TEXT } from "./ui/strings.ts";
import { registerServiceWorker } from "./pwa/register.ts";

const lobby = document.getElementById("lobby")!;
const form = document.getElementById("join-form") as HTMLFormElement;
const nameInput = document.getElementById("name") as HTMLInputElement;
const joinBtn = document.getElementById("join-btn") as HTMLButtonElement;
const rejoinBtn = document.getElementById("rejoin-btn") as HTMLButtonElement;
const joinStatus = document.getElementById("join-status")!;
const joinTitle = document.getElementById("join-title")!;
const joinDetail = document.getElementById("join-detail")!;
const retryBtn = document.getElementById("retry-btn") as HTMLButtonElement;
const newWorldBtn = document.getElementById("new-world-btn") as HTMLButtonElement;
const reloadGameBtn = document.getElementById("join-reload-btn") as HTMLButtonElement;
const container = document.getElementById("game")!;
const roomHint = document.getElementById("room-hint")!;
const lookBox = document.getElementById("look")!;

/** Dispatched on document once this script has loaded and set the lobby up; index.html's load watchdog (T15) listens for this exact name. */
const LOBBY_READY_EVENT = "petgame:lobby-ready";

/** sessionStorage key of the world this tab joined last: picks the lobby's words and how a closed world is reported (coming back or invited). */
const ROOM_KEY = "petgame:room";
/**
 * sessionStorage key set just before the page reloads to take back a place lost to a bad moment (T24): holds the world
 * id. The lobby reads and removes it at once, and when it equals ?room= it enters by itself once it is ready.
 */
const AUTO_ENTER_KEY = "petgame:autoEnter";
/** sessionStorage key of when (ms since 1970) the page last reloaded this way: at most one automatic return a minute. */
const AUTO_REJOIN_AT_KEY = "petgame:autoRejoinAt";
/** sessionStorage key of whether that world had other players when last seen ("1") or only this tab ("0"). */
const FRIENDS_KEY = "petgame:friends";
/**
 * localStorage key of the worlds this device entered lately, newest first, each with whether friends were there when last
 * seen. Tells a bookmark or an address pasted into a new tab (the player's own world) from an invite link.
 */
const RECENT_WORLDS_KEY = "petgame:worlds";

const savedName = safeStorage(() => localStorage.getItem("petgame:name"));
if (savedName) nameInput.value = savedName;

// The explorer: the look picked last time (a random one the first time),
// shown in what they wore last time; the look goes to the server on joining.
const random = (n: number) => Math.floor(Math.random() * n);
const randomLook: Look = { hair: HAIR_STYLES[random(HAIR_STYLES.length)], hairColor: random(HAIR_COLORS.length), skin: random(SKIN_TONES.length) };
const savedLook = readJson("petgame:look");
let look = savedLook ? sanitizeLook(savedLook, randomLook) : randomLook;
const worn = savedWorn();
const preview = new DollPreview(140, 180, look, worn);
const picker = new LookPicker(look, (picked) => {
  look = picked;
  preview.set(look, worn);
});
lookBox.append(preview.canvas, picker.root);

// Load and draw the pals, explorers and pictures while the player picks a name and a look.
const dollArt = loadDollArt().then((ok) => {
  // Without the AI-drawn parts players are drawn from code in their slot's color: nothing to pick.
  lookBox.hidden = !ok;
  preview.draw();
});
const world = loadWorldView();
// A download that failed is told when the player enters (`enter` waits for it), not as an unhandled error in the lobby.
world.catch(() => {});

/**
 * Loads what draws the world, with its pictures: the 3D client when the address says `?3d=1`, else the 2D one. The 3D
 * client is found by its file, so until there is one `?3d=1` plays in 2D too.
 */
async function loadWorldView(): Promise<WorldView> {
  const world3d = import.meta.glob<{ createWorld3d: () => WorldView }>("./world3d/index.ts")["./world3d/index.ts"];
  if (world3d && new URLSearchParams(location.search).get("3d") === "1") return (await world3d()).createWorld3d();
  const { createWorld2d, loadAssets2d } = await import("./game/view2d.ts");
  const [assets] = await Promise.all([loadAssets2d(), dollArt]);
  return createWorld2d(assets);
}

// Opened at ?room=X: coming back (this tab or this device joined X, alone or with friends) or invited (anything else). Runs before the lobby unlocks and must not throw.
const invited = new URLSearchParams(location.search).get("room");
// Read once and removed at once: a reload after this one never enters by itself again.
const autoEnter = safeStorage(() => {
  const world = sessionStorage.getItem(AUTO_ENTER_KEY);
  sessionStorage.removeItem(AUTO_ENTER_KEY);
  return world;
});
const recent = recentWorlds(readJson(RECENT_WORLDS_KEY));
const arrived = arrival(
  invited,
  safeStorage(() => sessionStorage.getItem(ROOM_KEY)),
  safeStorage(() => sessionStorage.getItem(FRIENDS_KEY)),
  recent,
);
let returning = arrived === "back" || arrived === "backAlone";
// A world in use moves to the front of the device's list; the time last seen stays (the player has not entered yet).
if (returning && invited) noteRecentWorld(invited, arrived === "back", recent.find((w) => w.room === invited)?.seen ?? 0);
// At "/" shortly after playing with friends: the world the second button goes back to (T79).
const offered = returnOffer(invited, recent, Date.now());
roomHint.textContent = arrivalHint(arrived);
/** Coming back alone to a world that has closed is no news: one quiet retry opens a new world, with no card. */
let quietRetry = arrived === "backAlone";

/** Changes the address bar without loading the page. */
function setAddress(url: string) {
  if (url !== location.href) safeStorage(() => history.replaceState(history.state, "", url));
}

/** Puts a world at the front of the device's list. Reads the list again each time: another tab may have just written it. */
function noteRecentWorld(roomId: string, friends: boolean, seen: number) {
  safeStorage(() => localStorage.setItem(RECENT_WORLDS_KEY, JSON.stringify(withRecentWorld(recentWorlds(readJson(RECENT_WORLDS_KEY)), roomId, friends, seen))));
}

/** The world is known closed: the device forgets when it was last there, so the lobby does not offer it again. */
function forgetWorldTime(roomId: string) {
  safeStorage(() => localStorage.setItem(RECENT_WORLDS_KEY, JSON.stringify(withWorldClosed(recentWorlds(readJson(RECENT_WORLDS_KEY)), roomId))));
}

/** Notes the world this tab is in, and whether friends are there, and puts it in the address so a reload comes back to it. */
function rememberWorld(roomId: string, friends: boolean) {
  safeStorage(() => sessionStorage.setItem(ROOM_KEY, roomId));
  safeStorage(() => sessionStorage.setItem(FRIENDS_KEY, friends ? "1" : "0"));
  noteRecentWorld(roomId, friends, Date.now());
  setAddress(lobbyUrl(roomId, true));
}

/** The world in the address is gone: the next join creates a new one. */
function dropWorldFromAddress() {
  const room = new URLSearchParams(location.search).get("room");
  if (room) setAddress(lobbyUrl(room, false));
  roomHint.textContent = "";
}

/** The world in the address is known to be closed: forget its time, then drop it from the address. */
function worldClosed() {
  const room = new URLSearchParams(location.search).get("room");
  if (room) forgetWorldTime(room);
  dropWorldFromAddress();
}

function showJoinCard(card: JoinCard) {
  joinTitle.textContent = card.title;
  joinDetail.textContent = card.detail;
  retryBtn.hidden = !card.retry;
  newWorldBtn.hidden = !card.newWorld;
  retryBtn.classList.toggle("quiet", card.primary !== "retry");
  newWorldBtn.classList.toggle("quiet", card.primary !== "newWorld");
  reloadGameBtn.hidden = !card.reload;
  reloadGameBtn.classList.toggle("quiet", card.primary !== "reload");
  joinStatus.hidden = false;
  joinBtn.hidden = true;
  rejoinBtn.hidden = true;
  // The lobby may scroll on short screens; the reason must show.
  joinStatus.scrollIntoView({ block: "nearest" });
  ({ retry: retryBtn, newWorld: newWorldBtn, reload: reloadGameBtn })[card.primary].focus({ preventScroll: true });
}

let joining = false;
/** The game could not start in this page (it joined, then failed): only a reload helps, so the lobby takes no more joins. */
let broken = false;

/**
 * The room was joined but the game could not be shown. Leaves on purpose so no idle player stays behind for the
 * others, and offers a reload.
 */
function failToStart(room: GameRoom, watch: ConnectionWatch, err: unknown) {
  broken = true;
  // No canvas, HUD or connection screen of a half-built game.
  container.replaceChildren();
  // The address as in a running game: the world is held for a reload to come back to.
  rememberWorld(room.roomId, (room.state.players?.size ?? 0) > 1);
  watch.leave();
  nameInput.hidden = true;
  lookBox.hidden = true;
  showJoinCard(startCard(startFailure(err)));
}

/** Whether this page has joined a world; a page restored from the back/forward cache after that reloads (T94). */
let joinedAWorld = false;
// Restored from the back/forward cache, a page that joined stands at "left" with a stopped game: it loads afresh (T94).
// Registered once for the page's life, not per join.
reloadWhenRestored(window, () => {
  if (joinedAWorld) location.reload();
});

/** A room just joined with its connection watch, and what must run first as the page closes (startGame's last-seen note). */
type Joined = { room: GameRoom; watch: ConnectionWatch; beforeLeave: () => void };

/**
 * Watches a room just joined and frees its place if the page closes from now on (pictures may still be loading). What
 * must run first as the page closes (startGame's last-seen note) goes in `beforeLeave`: SeenNotes only writes while
 * the watch is online, so the note has to come before the leave.
 */
function watchJoined(room: GameRoom): Joined {
  const joined: Joined = { room, watch: new ConnectionWatch(room), beforeLeave: () => {} };
  window.addEventListener("pagehide", () => {
    joined.beforeLeave();
    joined.watch.leave();
  });
  joinedAWorld = true;
  return joined;
}

/**
 * Joins a world (the one in the address, or a new one) while the pictures load. Does nothing while a join is under
 * way or the game is broken. Failures show a card; a quiet retry (coming back alone to a closed world) opens a new world instead.
 */
async function enter() {
  if (joining || broken) return;
  joining = true;
  // The second button stays put (dimmed) so the lobby does not jump and keyboard focus stays; a failure card hides it.
  rejoinBtn.setAttribute("aria-disabled", "true");
  const name = nameInput.value.trim();
  safeStorage(() => localStorage.setItem("petgame:name", name));
  safeStorage(() => localStorage.setItem("petgame:look", JSON.stringify(look)));
  joinStatus.hidden = true;
  joinBtn.hidden = false;
  joinBtn.disabled = true;
  joinBtn.textContent = LOBBY_TEXT.joining;
  try {
    // The connection is watched from the moment the room is joined, so a drop while the pictures still load is not missed.
    // Both are awaited even when one fails first: a room that was joined must never be left behind unheld.
    const attempt = () => Promise.allSettled([connect({ name, look }).then(watchJoined), world]);
    let [joined, view] = await attempt();
    if (
      joined.status === "rejected" &&
      quietRetry &&
      joinFailure(joined.reason) === "closed" &&
      new URLSearchParams(location.search).get("room") === invited
    ) {
      // Alone, back to a world that closed: nobody to be told, so go straight into a new world (once per page).
      quietRetry = false;
      worldClosed();
      [joined, view] = await attempt();
    }
    if (joined.status === "rejected") {
      console.error(joined.reason);
      const failure = joinFailure(joined.reason);
      // The address tells the truth: the world is gone, so a reload opens a new one instead of meeting this card again.
      if (failure === "closed") worldClosed();
      joinBtn.disabled = false;
      joinBtn.textContent = LOBBY_TEXT.join;
      showJoinCard(joinCard(failure, returning));
      return;
    }
    const { room, watch } = joined.value;
    try {
      if (view.status === "rejected") throw view.reason;
      await startGame(joined.value, view.value);
    } catch (err) {
      console.error(err);
      failToStart(room, watch, err);
    }
  } finally {
    joining = false;
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void enter();
});
rejoinBtn.addEventListener("click", () => {
  if (joining || broken || !offered) return;
  setAddress(lobbyUrl(offered, true));
  returning = true;
  void enter();
});
retryBtn.addEventListener("click", () => void enter());
newWorldBtn.addEventListener("click", () => {
  dropWorldFromAddress();
  void enter();
});
reloadGameBtn.addEventListener("click", () => location.reload());
// Space is taken here too: the game's Keyboard (if it was built before the failure) swallows it on buttons.
reloadGameBtn.addEventListener("keydown", (event) => {
  if (event.key !== " ") return;
  event.preventDefault();
  location.reload();
});

// The lobby is ready from here on. index.html keeps the name box and the button locked until the handler above
// exists (a press before that would make the browser submit the form itself); the e2e tests wait for the button.
// Then the load watchdog of index.html is told, so it hides its notice and stops waiting (still only about loading the
// script, never about the server: T23 added no request before it).
nameInput.disabled = false;
joinBtn.disabled = false;
joinBtn.textContent = LOBBY_TEXT.join;
if (returning) joinBtn.focus({ preventScroll: true });
// Never focused: Enter in the name box stays "Vào chơi", Tab reaches this button after it.
if (offered) {
  rejoinBtn.textContent = LOBBY_TEXT.rejoinFriends;
  rejoinBtn.hidden = false;
}
document.dispatchEvent(new Event(LOBBY_READY_EVENT));
// Back from a reload that takes a lost place back (T24): in without a press, with the name and look saved.
if (autoEnter && autoEnter === invited) void enter();
// After the lobby is ready: the production build registers its service worker (never delays the lobby).
registerServiceWorker();

async function startGame(joined: Joined, view: WorldView) {
  const { room, watch } = joined;
  // Expose for debugging and end-to-end tests (the room first: tests poll it).
  (window as any).__petgame = { room };
  // The address is where the next page load takes the player: this world, alone or not (it stays open a while
  // after the last player leaves). Written again whenever whether friends are there changes.
  let friends: boolean | undefined;
  const syncAddress = () => {
    const now = (room.state.players?.size ?? 0) > 1;
    if (now === friends) return;
    friends = now;
    rememberWorld(room.roomId, now);
  };
  room.onStateChange(syncAddress);
  syncAddress();
  // The device notes when it was last connected here (T79), so "/" can offer the way back. Three ways, as iOS can drop a
  // backgrounded web app without a `pagehide`: a timer, the page turning hidden, and the page closing. Only while online:
  // a dropped or replaced tab may no longer be in the world.
  const seen = new SeenNotes(
    () => watch.online,
    (time) => {
      if (friends !== undefined) noteRecentWorld(room.roomId, friends, time);
    },
  );
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") seen.note();
  });
  // Closing the page is leaving on purpose (watchJoined does the leaving): the last-seen note goes first.
  joined.beforeLeave = () => seen.note();

  // Whether "Về sảnh" and the address name this world: it is kept for a while even when empty.
  let keepWorld = true;
  // Whether the player pressed "Về sảnh": from then on the game does not enter the world by itself (T90).
  let leaving = false;
  const overlay = new ConnectionOverlay(container, () => {
    // The player chose the lobby: a late yes from the server must not enter the world, nor a key written earlier.
    leaving = true;
    safeStorage(() => sessionStorage.removeItem(AUTO_ENTER_KEY));
    location.assign(lobbyUrl(room.roomId, keepWorld));
  });
  const react = (status: NetStatus) => {
    // A server that went down took every world with it: there is nothing to rejoin.
    if (status.state === "lost" && status.reason === "shutdown") {
      keepWorld = false;
      forgetWorldTime(room.roomId);
    }
    if (status.state === "lost") seen.stop();
    if (status.state === "lost") setAddress(lobbyUrl(room.roomId, keepWorld));
    if (status.state === "lost" && status.reason === "refused") {
      overlay.show({ state: "reconnecting" }); // nothing changes on screen while the server is asked
      comeBack();
      return;
    }
    overlay.show(status);
  };
  // The server refused the reconnection code: if it kept this device's place (the connection died while coming back),
  // reload into the same world and enter by itself; at most once a minute, only when the server says yes (asked once
  // more after a second if the first answer is no), and never after the player pressed "Về sảnh" (retakePlace).
  const comeBack = () => void retakePlace({
    ask: () => canResume(room.roomId),
    leaving: () => leaving,
    lastRejoinAt: () => {
      const lastAt = Number(safeStorage(() => sessionStorage.getItem(AUTO_REJOIN_AT_KEY)));
      return Number.isFinite(lastAt) && lastAt > 0 ? lastAt : null;
    },
    now: Date.now,
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    enter: (now) => {
      safeStorage(() => sessionStorage.setItem(AUTO_ENTER_KEY, room.roomId));
      safeStorage(() => sessionStorage.setItem(AUTO_REJOIN_AT_KEY, String(now)));
      overlay.show({ state: "lost", reason: "refused" });
      location.assign(lobbyUrl(room.roomId, true));
    },
    fail: () => overlay.show({ state: "lost", reason: "failed" }),
  });
  watch.onChange(react);
  // It may have dropped while the pictures were still loading.
  if (!watch.online) react(watch.status);

  const game = await Game.create(container, room, view, watch);
  // The lobby covers the world while it is built and goes only once it is drawn (T42).
  lobby.remove();
  (window as any).__petgame.game = game;
}

function readJson(key: string): unknown {
  return safeStorage(() => JSON.parse(localStorage.getItem(key) ?? "null"));
}

/** What the explorer wore when last seen in the game (only for the preview: the server knows what is owned). */
function savedWorn(): Worn {
  const raw = readJson("petgame:worn") as Partial<Worn> | null;
  const pick = (slot: keyof Worn) => {
    const id = raw?.[slot];
    return typeof id === "string" && (id === "" ? slot !== "outfit" : getWearable(id)?.slot === slot) ? id : DEFAULT_WORN[slot];
  };
  return { outfit: pick("outfit"), hat: pick("hat"), weapon: pick("weapon") };
}

function safeStorage<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}
