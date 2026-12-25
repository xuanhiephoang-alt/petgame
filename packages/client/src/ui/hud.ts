import { MAX_PLAYERS, RESOURCES, RESOURCE_INFO, type Resource } from "@petgame/shared";
import { HUD_TEXT } from "./strings.ts";
import { onPress } from "./press.ts";
import { refocus } from "./keyboard.ts";
import { TOAST, ToastQueue, toastRoom, type ToastFit, type ToastLevel } from "./toastQueue.ts";

/** How long (ms) a toast fades out before its element is removed; matches the CSS transition on `.toast`. */
const TOAST_FADE_MS = 200;

/**
 * Phones held sideways: the same condition as the short-screen block in index.html. There the invite button sits
 * with Ăn and 🔊 in the health row, so the status panel keeps to one line (T61, docs/design/hud.md).
 */
const SIDEWAYS_QUERY = "(max-height: 520px) and (min-width: 601px)";

/** DOM overlay: status panel, toasts (see toastQueue.ts), touch action buttons; the invite button (touch) moves to the health row when sideways. */
export class Hud {
  readonly root: HTMLDivElement;
  /** The joystick's half of the screen (touch only): the HUD's bottom layer (CSS), so it gets only the touches nothing else takes. */
  readonly joystickZone: HTMLDivElement;
  /** Left column under the health bar (status, quest tracker); on a sideways phone it also holds the invite button (in the health row). */
  readonly left: HTMLDivElement;
  private status: HTMLDivElement;
  /** Touch screens: the counts in the status panel (players, pals, resources, gear). */
  private statusCounts?: HTMLSpanElement;
  /** Touch screens: 🔗 Mời bạn. Last in the status panel, or after 🔊 in the health row on a sideways phone. */
  private inviteButton?: HTMLButtonElement;
  private toasts: HTMLDivElement;
  /** How many toasts fit, as last measured (`measureSlots`). */
  private toastSlots: number = TOAST.maxVisible;
  private slotsCheckedAt = -Infinity;
  private nameTop: () => number | undefined = () => undefined;
  private toastQueue = new ToastQueue(() => this.toastSlots);
  private toastElements = new Map<number, HTMLDivElement>();
  private lastStatus = "";
  private ballButton: HTMLButtonElement;
  private health: HTMLDivElement;
  private lastHealth = "";
  private lastTime = "";
  private soundButton!: HTMLButtonElement;
  private bossBar: HTMLDivElement;
  private bossName: HTMLSpanElement;
  private bossNum: HTMLSpanElement;
  private bossFill: HTMLDivElement;
  /** What the boss bar shows now (name|hp|maxHp), so the DOM is written only when it changes. */
  private lastBoss = "";
  private eatButton: HTMLButtonElement;
  private eatCover: HTMLSpanElement;
  private eatSecs: HTMLSpanElement;
  /** When the Ăn button is ready again (performance.now ms; 0 = ready), the wait's length, and what is shown now. */
  private eatUntil = 0;
  /** The element of the HUD that had the focus when it went inert, to give it back when online again. */
  private focusBeforeInert: HTMLElement | null = null;
  /** The left column changed size since the last frame: `tickToasts` counts the places again (T100c). */
  private columnResized = false;
  private eatTotal = 1;
  private eatPercent = 0;
  private eatSecsShown = 0;

  /** The key help also tells the camera's keys (where the camera can be turned). */
  cameraKeys = false;

  constructor(
    parent: HTMLElement,
    private isTouch: boolean,
    actions: { attack: () => void; dash: () => void; capture: () => void; placeBase: () => void; toggleBall: () => void; eat: () => void; toggleSound: () => boolean },
  ) {
    // Touch screens: the joystick's zone is the HUD's bottom layer, and the column's panels let touches through to it (index.html).
    this.root = div(isTouch ? "hud touch" : "hud");
    this.status = div("hud-status");
    this.toasts = div("hud-toasts");
    this.toasts.setAttribute("role", "status");
    this.toasts.setAttribute("aria-live", "polite");
    this.joystickZone = div("joystick-zone");
    this.health = div("hud-health");
    this.health.innerHTML = `<span class="hud-time"></span><span class="hud-region"></span><span class="hud-heart">❤️</span><div class="hud-hp"><div></div></div><span class="hud-hp-text"></span>`;
    this.eatButton = document.createElement("button");
    this.eatButton.className = "eat-btn";
    this.eatButton.innerHTML = HUD_TEXT.eatButton;
    this.eatCover = this.eatButton.querySelector<HTMLSpanElement>(".eat-cd")!;
    this.eatSecs = this.eatButton.querySelector<HTMLSpanElement>(".eat-secs")!;
    this.eatButton.title = HUD_TEXT.eatTitle;
    onPress(this.eatButton, actions.eat);
    this.soundButton = document.createElement("button");
    this.soundButton.className = "sound-btn";
    this.soundButton.title = HUD_TEXT.soundTitle;
    this.soundButton.addEventListener("click", () => this.setMuted(actions.toggleSound()));
    // The two buttons wrap to the second line together, so the health row keeps its height (T18).
    const actionsRow = div("hud-actions");
    actionsRow.append(this.eatButton, this.soundButton);
    this.health.append(actionsRow);
    if (isTouch) {
      this.statusCounts = document.createElement("span");
      this.statusCounts.className = "hud-counts";
      this.status.append(this.statusCounts, " ");
      const invite = document.createElement("button");
      invite.className = "invite-btn";
      invite.setAttribute("aria-label", HUD_TEXT.inviteLabel);
      invite.innerHTML = HUD_TEXT.inviteButton;
      // Invite button (phones): share sheet if available, else copy the link. It stays on click: both need a user gesture,
      // which a touch only gives as the finger lifts.
      invite.addEventListener("click", () => {
        const link = invite.dataset.link ?? "";
        if (navigator.share) navigator.share({ title: "PetGame", text: HUD_TEXT.shareText, url: link }).catch(() => {});
        else navigator.clipboard?.writeText(link).then(() => this.showToast(HUD_TEXT.linkCopied, "low"), () => this.showToast(link, "low"));
      });
      this.inviteButton = invite;
      // One element, moved (not rebuilt) when the phone turns, so it keeps its listener and link.
      const sideways = window.matchMedia(SIDEWAYS_QUERY);
      const placeInvite = () => (sideways.matches ? actionsRow : this.status).append(invite);
      placeInvite();
      sideways.addEventListener("change", placeInvite);
    }
    this.bossBar = div("boss-bar");
    this.bossBar.innerHTML = `<strong><span class="boss-name"></span><span class="boss-num"></span></strong><div class="boss-hp"><div></div></div>`;
    this.bossName = this.bossBar.querySelector<HTMLSpanElement>(".boss-name")!;
    this.bossNum = this.bossBar.querySelector<HTMLSpanElement>(".boss-num")!;
    this.bossFill = this.bossBar.querySelector<HTMLDivElement>(".boss-hp div")!;
    this.bossBar.hidden = true;
    this.left = div("hud-left");
    // The boss bar lives in the column: CSS puts it top middle, or in the column in place of the quest tracker (T30, docs/design/hud.md).
    // The toasts sit last in the column (CSS order), under the quest tracker that is added to it later.
    this.left.append(this.health, this.status, this.bossBar, this.toasts);
    this.root.append(this.left);
    const base = document.createElement("button");
    base.className = "base-btn";
    base.textContent = HUD_TEXT.placeCamp;
    base.title = HUD_TEXT.placeCampTitle;
    base.addEventListener("click", actions.placeBase);
    this.root.append(base);
    this.ballButton = document.createElement("button");
    this.ballButton.className = isTouch ? "ball-btn touch" : "ball-btn";
    this.ballButton.title = HUD_TEXT.ballTitle;
    onPress(this.ballButton, actions.toggleBall);
    this.root.append(this.ballButton);

    if (isTouch) {
      this.root.append(this.joystickZone);
      this.root.append(button("btn-attack", HUD_TEXT.attack, actions.attack), button("btn-capture", HUD_TEXT.capture, actions.capture), button("btn-dash", "💨", actions.dash));
    }
    parent.append(this.root);
    // One listener for the page's life, like the HUD itself: a resize counts the toast places again (T31), with the new
    // size at once: the name's place reads the game's box, not the stage (T95).
    window.addEventListener("resize", () => this.layoutChanged(performance.now()));
    // The column grows (a longer quest, a wrapped status): two toasts may no longer fit above my name (T100b). Only a flag
    // here: changing the toasts inside the observer's callback resizes the column again in the same pass, and the browser
    // reports a "ResizeObserver loop" error on `window` (T100c).
    new ResizeObserver(() => {
      this.columnResized = true;
    }).observe(this.left);
  }

  /**
   * While the connection is not online the whole HUD is inert (T26): Tab and touch reach no button behind the connection
   * screen, which is a sibling of the HUD and keeps working. The button or panel that had the focus when the HUD went
   * inert gets it back when it is online again (T94), with the origin it had (key or pointer); not when the player put
   * the focus somewhere else meanwhile.
   */
  setInert(on: boolean) {
    // Remembered only at the change, so a second `setInert(true)` (reconnecting, then lost) does not forget it.
    if (on && !this.root.inert) {
      const a = document.activeElement;
      this.focusBeforeInert = a instanceof HTMLElement && this.root.contains(a) ? a : null;
    }
    this.root.inert = on;
    if (!on) {
      const el = this.focusBeforeInert;
      this.focusBeforeInert = null;
      const a = document.activeElement;
      if (el && (a === null || a === document.body)) refocus(el);
    }
  }

  /** The server let the player eat a berry: the Ăn button recharges for `ms`, counted from now. */
  eatStarted(ms: number) {
    this.eatUntil = performance.now() + ms;
    this.eatTotal = ms;
  }

  /** Whether the Ăn button has recharged (compared with the clock, not the class, so a slow frame cannot lie). */
  eatReady(now: number): boolean {
    return now >= this.eatUntil;
  }

  /** Shakes the Ăn button: pressed while it recharges. */
  refuseEat() {
    this.eatButton.classList.remove("nope");
    void this.eatButton.offsetWidth; // restart the shake
    this.eatButton.classList.add("nope");
  }

  /** Per frame: shrinks the dark sweep and counts the seconds left; the DOM is written only when a shown value changes. */
  tickEat(now: number) {
    const left = Math.max(0, this.eatUntil - now);
    const percent = left > 0 ? Math.ceil((left / this.eatTotal) * 100) : 0;
    const secs = Math.ceil(left / 1000);
    if (percent !== this.eatPercent) {
      this.eatPercent = percent;
      this.eatCover.style.height = `${percent}%`;
    }
    if (secs !== this.eatSecsShown) {
      this.eatSecsShown = secs;
      this.eatSecs.textContent = secs > 0 ? String(secs) : "";
      this.eatButton.classList.toggle("cooling", secs > 0);
      if (secs > 0) this.eatButton.setAttribute("aria-disabled", "true");
      else this.eatButton.removeAttribute("aria-disabled");
    }
  }

  setMuted(muted: boolean) {
    this.soundButton.textContent = muted ? "🔇" : "🔊";
  }

  /** Big HP bar for the boss; undefined hides it. */
  setBoss(boss: { name: string; hp: number; maxHp: number } | undefined) {
    if (this.bossBar.hidden !== !boss) {
      this.bossBar.hidden = !boss;
      // CSS hides the quest tracker while the bar sits in the column.
      this.left.classList.toggle("boss-near", !!boss);
    }
    if (!boss) {
      this.lastBoss = "";
      return;
    }
    const hp = Math.ceil(boss.hp);
    const key = `${boss.name}|${hp}|${boss.maxHp}`;
    if (key === this.lastBoss) return;
    this.lastBoss = key;
    this.bossName.textContent = `👑 ${boss.name}`;
    this.bossNum.textContent = `${hp}/${boss.maxHp}`;
    this.bossFill.style.width = `${(Math.max(0, boss.hp) / boss.maxHp) * 100}%`;
  }

  setHealth(hp: number, maxHp: number) {
    const key = `${Math.ceil(hp)}/${maxHp}`;
    if (key === this.lastHealth) return;
    this.lastHealth = key;
    const ratio = maxHp > 0 ? Math.max(0, hp) / maxHp : 1;
    const fill = this.health.querySelector<HTMLDivElement>(".hud-hp div")!;
    fill.style.width = `${Math.round(ratio * 100)}%`;
    fill.classList.toggle("low", ratio < 0.3);
    this.health.querySelector(".hud-hp-text")!.textContent = key;
  }

  setTime(phase: "day" | "dusk" | "night" | "dawn") {
    if (phase === this.lastTime) return;
    this.lastTime = phase;
    // The word hides on a sideways phone (CSS), leaving the icon; it stays in the DOM and the title.
    const labels = { day: ["☀️", HUD_TEXT.day], dusk: ["🌇", HUD_TEXT.dusk], night: ["🌙", HUD_TEXT.night], dawn: ["🌅", HUD_TEXT.dawn] } as const;
    const [icon, word] = labels[phase];
    const el = this.health.querySelector<HTMLElement>(".hud-time")!;
    el.innerHTML = `${icon}<span class="hud-time-word"> ${word}</span>`;
    el.title = word;
  }

  /** Shows which ball the next throw uses. */
  setBall(great: boolean, greatCount: number) {
    const name = great ? HUD_TEXT.greatBall(greatCount) : HUD_TEXT.plainBall;
    // Touch screens: a short label, so the button fits left of Bắt in the right half (T18); the full name is read out.
    const text = !this.isTouch ? name : great ? HUD_TEXT.greatBallShort(greatCount) : HUD_TEXT.plainBallShort;
    if (this.ballButton.textContent === text) return;
    this.ballButton.textContent = text;
    this.ballButton.setAttribute("aria-label", name);
    this.ballButton.classList.toggle("great", great);
  }

  /** Region name and climate next to the clock. */
  setRegion(text: string) {
    const el = this.health.querySelector(".hud-region")!;
    if (el.textContent !== text) el.textContent = text;
  }

  setStatus(players: number, captured: number, resources: Record<Resource, number>, invite: string, gear = "") {
    // Phones get a compact panel: the counts, each whole on its line. The invite button is a separate element (see the constructor).
    if (this.isTouch && this.statusCounts && this.inviteButton) {
      const counts = [
        `👥 ${players}/${MAX_PLAYERS}`,
        `🐾 ${captured}`,
        ...RESOURCES.map((r) => `${RESOURCE_INFO[r].icon} ${resources[r]}`),
        ...(gear ? [gear] : []),
      ];
      const html = counts.map((c) => `<span class="hud-count">${c}</span>`).join(" ");
      if (this.inviteButton.dataset.link !== invite) this.inviteButton.dataset.link = invite;
      if (html === this.lastStatus) return;
      this.lastStatus = html;
      this.statusCounts.innerHTML = html;
      return;
    }
    const help = HUD_TEXT.keyHelp + (this.cameraKeys ? HUD_TEXT.cameraKeyHelp : "");
    const items = RESOURCES.map((r) => `${RESOURCE_INFO[r].icon} ${resources[r]}`).join(" &nbsp; ") + (gear ? ` &nbsp; ${gear}` : "");
    const html =
      HUD_TEXT.statusLines(players, captured, items, help) + HUD_TEXT.inviteLine(invite, escapeHtml(invite));
    if (html === this.lastStatus) return;
    this.lastStatus = html;
    this.status.innerHTML = html;
  }

  /** Queues a toast; its level decides how long it stays and what may replace it. */
  showToast(text: string, level: ToastLevel) {
    const now = performance.now();
    this.measureSlots(now);
    if (this.toastQueue.push(text, level, now)) this.renderToasts();
  }

  /** Where the top of my name tag is at rest (CSS px), for the upright-phone toast rule; undefined when I am not in the world. */
  setNameTop(top: () => number | undefined) {
    this.nameTop = top;
  }

  /**
   * Measures how many toasts fit now (reads layout only on upright screens 790 px or taller, see `toastRoom`). Done when a
   * toast is shown, every `roomCheckMs` while toasts wait, when the screen is resized (T31) and, on the next frame, when
   * the left column changes size (T100b, T100c).
   */
  private measureSlots(now: number) {
    this.slotsCheckedAt = now;
    this.toastSlots = toastRoom(window.innerWidth, window.innerHeight, () => this.toastFit());
  }

  /** Where the toasts start and my name is. The only place that reads layout, and only when `toastRoom` asks. */
  private toastFit(): ToastFit | undefined {
    const nameTop = this.nameTop();
    if (nameTop === undefined) return undefined;
    // Shown toasts: the box itself (a fading one keeps its box). None: where the box would start, under the column.
    const toastsTop = this.toasts.childElementCount > 0
      ? this.toasts.getBoundingClientRect().top
      : this.left.getBoundingClientRect().bottom + (parseFloat(getComputedStyle(this.left).rowGap) || 0);
    return { toastsTop, nameTop };
  }

  /** The screen or the left column changed size: count the places again; extra toasts go back to wait. */
  private layoutChanged(now: number) {
    this.measureSlots(now);
    const changed = this.toastQueue.shrink(now);
    if (this.toastQueue.update(now) || changed) this.renderToasts();
  }

  /** Call every frame: counts the places again after the left column changed size, expires toasts and shows waiting ones (does nothing when idle). */
  tickToasts(now: number) {
    if (this.columnResized) {
      this.columnResized = false;
      this.layoutChanged(now);
      return;
    }
    if (this.toastQueue.waiting.length > 0 && now - this.slotsCheckedAt >= TOAST.roomCheckMs) this.measureSlots(now);
    if (this.toastQueue.update(now)) this.renderToasts();
  }

  /** Brings the toast elements in line with the queue: fade out the gone ones, add the new ones last (DOM order = show order). */
  private renderToasts() {
    const shown = this.toastQueue.visible;
    // A fading toast leaves the flow (CSS `.toast.out`) but keeps its place and width: all are read first, then written, so
    // the layout is computed once.
    const leaving: { id: number; el: HTMLDivElement; top: number; width: number }[] = [];
    for (const [id, el] of this.toastElements) {
      if (!shown.some((t) => t.id === id)) leaving.push({ id, el, top: el.offsetTop, width: el.getBoundingClientRect().width });
    }
    for (const { id, el, top, width } of leaving) {
      el.style.top = `${top}px`;
      el.style.width = `${width}px`;
      el.classList.add("out");
      this.toastElements.delete(id);
      window.setTimeout(() => el.remove(), TOAST_FADE_MS);
    }
    for (const toast of shown) {
      if (this.toastElements.has(toast.id)) continue;
      const el = div(`toast ${toast.level}`);
      el.textContent = toast.text;
      this.toasts.append(el);
      this.toastElements.set(toast.id, el);
    }
  }

  /** Dims a touch button while its action recharges (e.g. the dash). */
  cooldown(action: "dash", ms: number) {
    const button = this.root.querySelector<HTMLButtonElement>(`.btn-${action}`);
    if (!button) return;
    button.style.setProperty("--cooldown", `${ms}ms`);
    button.classList.remove("cooling");
    void button.offsetWidth; // restart the animation
    button.classList.add("cooling");
  }
}

function div(className: string): HTMLDivElement {
  const d = document.createElement("div");
  d.className = className;
  return d;
}

function button(className: string, label: string, action: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = `action-btn ${className}`;
  b.textContent = label;
  onPress(b, action);
  return b;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
