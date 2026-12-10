import {
  ELEMENT_INFO,
  MAX_LEVEL,
  MAX_PARTY,
  RESOURCE_INFO,
  getSpecies,
  learnset,
  palName,
  skillPower,
  strongAgainst,
  workOutput,
  xpToNext,
  type SkillDef,
} from "@petgame/shared";
import { COMMON_TEXT, PARTY_TEXT } from "./strings.ts";
import { refocus } from "./keyboard.ts";

/** The release button in the confirm dialog stays locked this long, so a double tap on a card's button cannot confirm. */
const CONFIRM_ARM_MS = 500;

export interface PartyEntry {
  id: string;
  speciesId: string;
  level: number;
  xp: number;
  /** "", "follow" or "work". */
  assignment: string;
  /** Caught as a pack leader: a ★ on its card and a line in the release dialog. */
  alpha: boolean;
}

export interface PartyActions {
  summon(palId: string): void;
  work(palId: string): void;
  rest(palId: string): void;
  feed(palId: string): void;
  release(palId: string): void;
}

/** What a skill does at a pal's level: damage, healing or a shield's time. */
export function skillValue(skill: SkillDef, level: number): string {
  if (skill.shape === "shield") return `${Math.round((skill.shieldMs ?? 0) / 1000)}s`;
  if (skill.shape === "heal") return `+${skillPower(skill, level)}`;
  return `⚔${skillPower(skill, level)}`;
}

/** What a card's button does; written on the button as data-action. */
export type PartyAction = "summon" | "work" | "rest" | "feed" | "release";
/** Where the focus was in the panel before it was drawn again. `index` is the card's place in the list. */
export type PartyFocus = { kind: "card"; palId: string; action: PartyAction; index: number } | { kind: "toggle" } | { kind: "close" };
/** A card as drawn: its pal and the actions of its buttons that can take the focus (not disabled), in order. */
export interface DrawnCard {
  palId: string;
  actions: readonly PartyAction[];
}
export type FocusTarget = { kind: "card"; palId: string; action: PartyAction } | { kind: "toggle" } | { kind: "close" };

/**
 * Where the focus goes after the party panel is drawn again (docs/design/hud.md, "Bảng Thú vẽ lại"): the same button
 * of the same pal; else that pal's first usable button; else the first usable button of the card now at its place
 * (then the ones after it, then before); else "Thả bớt" if shown; else the close button.
 */
export function focusAfterDraw(was: PartyFocus, cards: readonly DrawnCard[], toggleShown: boolean): FocusTarget {
  if (was.kind === "close") return { kind: "close" };
  const fallback: FocusTarget = toggleShown ? { kind: "toggle" } : { kind: "close" };
  if (was.kind === "toggle") return fallback;
  const same = cards.find((c) => c.palId === was.palId);
  if (same && same.actions.includes(was.action)) return { kind: "card", palId: same.palId, action: was.action };
  if (same && same.actions.length > 0) return { kind: "card", palId: same.palId, action: same.actions[0] };
  // That pal is gone (or has nothing to press): the card at its place, then the ones after it, then the ones before.
  const start = Math.min(was.index, cards.length - 1);
  for (let i = start; i < cards.length; i++) {
    if (cards[i] !== same && cards[i].actions.length > 0) return { kind: "card", palId: cards[i].palId, action: cards[i].actions[0] };
  }
  for (let i = start - 1; i >= 0; i--) {
    if (cards[i] !== same && cards[i].actions.length > 0) return { kind: "card", palId: cards[i].palId, action: cards[i].actions[0] };
  }
  return fallback;
}

/**
 * The "Thú" (party) button and panel: lists captured pals with level and XP,
 * and lets the player choose who follows, who works at the base and who rests.
 * "Thả bớt" turns every card's buttons into a single "Thả"; a dialog asks
 * before a pal is let go for good. Works with touch, mouse and the Q key.
 */
export class PartyPanel {
  private button: HTMLButtonElement;
  private panel: HTMLDivElement;
  private title: HTMLElement;
  private releaseToggle: HTMLButtonElement;
  private closeButton: HTMLButtonElement;
  private list: HTMLDivElement;
  private lastKey = "";
  /** What the last update() was given, to draw again (release mode, the dialog) without waiting for the next one. */
  private party: readonly PartyEntry[] = [];
  private hasBase = false;
  private snacks = 0;
  /** The "Thả bớt" mode: each card offers only "Thả". Always off when the panel closes. */
  private releasing = false;
  /** The confirm dialog (a dimmed layer over the whole screen) and the pal it asks about ("" = closed). */
  private confirm: HTMLDivElement;
  private confirmHead: HTMLDivElement;
  private confirmTitle: HTMLElement;
  private confirmAlpha: HTMLParagraphElement;
  private confirmStatus: HTMLParagraphElement;
  private confirmWarn: HTMLParagraphElement;
  private keepButton: HTMLButtonElement;
  private releaseButton: HTMLButtonElement;
  private confirmId = "";
  private armTimer = 0;

  /** `portrait` gives a picture of a species (data URL) for its card; without it, a color dot. */
  constructor(parent: HTMLElement, private actions: PartyActions, private portrait?: (speciesId: string) => string | undefined) {
    this.button = document.createElement("button");
    this.button.className = "party-btn";
    this.button.addEventListener("click", () => this.toggle());

    this.panel = document.createElement("div");
    this.panel.className = "party-panel pals-panel";
    this.panel.hidden = true;
    const header = document.createElement("div");
    header.className = "party-header";
    this.title = document.createElement("strong");
    this.title.className = "party-title";
    this.releaseToggle = document.createElement("button");
    this.releaseToggle.type = "button";
    this.releaseToggle.className = "party-release-toggle";
    this.releaseToggle.title = PARTY_TEXT.releaseTitle;
    this.releaseToggle.addEventListener("click", () => this.setReleasing(!this.releasing));
    this.closeButton = document.createElement("button");
    this.closeButton.className = "party-close";
    this.closeButton.textContent = "✕";
    this.closeButton.setAttribute("aria-label", COMMON_TEXT.close);
    this.closeButton.addEventListener("click", () => this.toggle(false));
    header.append(this.title, this.releaseToggle, this.closeButton);
    this.list = document.createElement("div");
    this.list.className = "party-list";
    this.panel.append(header, this.list);

    // The dialog is built once; openConfirm() fills it for the pal asked about.
    this.confirm = document.createElement("div");
    this.confirm.className = "party-confirm";
    this.confirm.hidden = true;
    const box = document.createElement("div");
    box.className = "party-confirm-box";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "party-confirm-title");
    this.confirmHead = document.createElement("div");
    this.confirmHead.className = "party-confirm-head";
    this.confirmTitle = document.createElement("strong");
    this.confirmTitle.id = "party-confirm-title";
    this.confirmAlpha = document.createElement("p");
    this.confirmAlpha.className = "party-confirm-alpha";
    this.confirmAlpha.textContent = PARTY_TEXT.alphaBadge;
    const text = document.createElement("p");
    text.className = "party-confirm-text";
    text.textContent = PARTY_TEXT.confirmText;
    this.confirmStatus = document.createElement("p");
    this.confirmStatus.className = "party-confirm-status";
    this.confirmWarn = document.createElement("p");
    this.confirmWarn.className = "party-confirm-warn";
    this.confirmWarn.textContent = PARTY_TEXT.lastPal;
    const choices = document.createElement("div");
    choices.className = "party-confirm-buttons";
    this.keepButton = document.createElement("button");
    this.keepButton.type = "button";
    this.keepButton.className = "confirm-keep";
    this.keepButton.textContent = PARTY_TEXT.keep;
    this.releaseButton = document.createElement("button");
    this.releaseButton.type = "button";
    this.releaseButton.className = "confirm-release";
    this.releaseButton.textContent = PARTY_TEXT.release;
    choices.append(this.keepButton, this.releaseButton);
    box.append(this.confirmHead, this.confirmAlpha, text, this.confirmStatus, this.confirmWarn, choices);
    this.confirm.append(box);
    this.keepButton.addEventListener("click", () => this.closeConfirm());
    this.releaseButton.addEventListener("click", () => this.confirmRelease());
    // A tap on the dimmed area around the box cancels.
    this.confirm.addEventListener("click", (e) => {
      if (e.target === this.confirm) this.closeConfirm();
    });

    parent.append(this.button, this.panel, this.confirm);
    window.addEventListener("keydown", (e) => {
      if (e.key.toLowerCase() === "q" && !e.repeat) this.toggle();
      if (e.key === "Escape") {
        if (this.confirmId) this.closeConfirm(); // the dialog first, the panel on the next press
        else this.toggle(false);
      }
      if (e.key === "Tab" && this.confirmId) {
        e.preventDefault(); // focus stays on the dialog's two buttons (a locked one cannot take it, so it stays put)
        (document.activeElement === this.keepButton ? this.releaseButton : this.keepButton).focus();
      }
    });
    this.update([], false);
  }

  onOpen?: () => void;

  get open(): boolean {
    return !this.panel.hidden;
  }

  /** The panel element, so the keyboard can tell whether the focus is inside it. */
  get element(): HTMLElement {
    return this.panel;
  }

  /** The release confirmation is open (it holds the focus and the world's keys). */
  get dialogOpen(): boolean {
    return this.confirmId !== "";
  }

  toggle(force?: boolean) {
    const open = force ?? this.panel.hidden;
    this.panel.hidden = !open;
    if (open) {
      this.onOpen?.();
      return;
    }
    // Closed (any way): the next time it opens it is the plain panel again.
    this.closeConfirm(false);
    if (this.releasing) this.setReleasing(false);
  }

  update(party: readonly PartyEntry[], hasBase: boolean, snacks = 0) {
    this.party = party;
    this.hasBase = hasBase;
    this.snacks = snacks;
    if (party.length === 0) this.releasing = false;
    if (this.confirmId && !party.some((p) => p.id === this.confirmId)) this.closeConfirm();
    const key = `${hasBase}|${snacks > 0}|${this.releasing}|${party.map((p) => `${p.id}:${p.level}:${p.xp}:${p.assignment}:${p.alpha ? 1 : 0}`).join(",")}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.render();
  }

  /** Draws the panel again; the keyboard focus, if it was in the panel, goes to the matching button (focusAfterDraw). */
  private render() {
    const was = this.focusSpot(); // before the list and the toggle change
    this.draw();
    this.putFocus(was);
  }

  /** Where the focus is in the panel right now; null when it is outside, or on something this does not track. */
  private focusSpot(): PartyFocus | null {
    const active = document.activeElement;
    if (!active || !this.panel.contains(active)) return null;
    if (active === this.releaseToggle) return { kind: "toggle" };
    if (active === this.closeButton) return { kind: "close" };
    const card = active.closest<HTMLElement>(".party-card");
    const action = (active as HTMLElement).dataset.action as PartyAction | undefined;
    if (!card || !action || card.dataset.palId === undefined) return null;
    const index = Array.prototype.indexOf.call(this.list.querySelectorAll(".party-card"), card);
    return { kind: "card", palId: card.dataset.palId, action, index };
  }

  /** Puts the focus back after a draw, only when it was in the panel before: it is never pulled in from outside. */
  private putFocus(was: PartyFocus | null) {
    if (!was || !this.open) return;
    const drawn = Array.from(this.list.querySelectorAll<HTMLElement>(".party-card"), (card) => ({
      card,
      palId: card.dataset.palId ?? "",
      buttons: Array.from(card.querySelectorAll<HTMLButtonElement>(".party-action:not(:disabled)")),
    }));
    const cards: DrawnCard[] = drawn.map((d) => ({ palId: d.palId, actions: d.buttons.map((b) => b.dataset.action as PartyAction) }));
    const target = focusAfterDraw(was, cards, !this.releaseToggle.hidden);
    let el: HTMLElement | undefined;
    if (target.kind === "toggle") el = this.releaseToggle;
    else if (target.kind === "close") el = this.closeButton;
    else el = drawn.find((d) => d.palId === target.palId)?.buttons.find((b) => b.dataset.action === target.action);
    if (el && document.activeElement !== el) refocus(el);
  }

  private draw() {
    const party = this.party;
    this.title.textContent = PARTY_TEXT.bag(party.length, MAX_PARTY);
    // Full: the button says so (and turns yellow), so the player frees a place before stunning another pal.
    this.button.textContent = party.length < MAX_PARTY ? PARTY_TEXT.openButton(party.length) : PARTY_TEXT.openButtonFull(party.length, MAX_PARTY);
    this.button.classList.toggle("full", party.length >= MAX_PARTY);
    this.releaseToggle.hidden = party.length === 0;
    this.releaseToggle.textContent = this.releasing ? PARTY_TEXT.releaseDone : PARTY_TEXT.releaseMode;
    this.releaseToggle.classList.toggle("on", this.releasing);
    this.releaseToggle.setAttribute("aria-pressed", String(this.releasing));

    this.list.replaceChildren();
    if (party.length === 0) {
      const empty = document.createElement("p");
      empty.className = "party-empty";
      empty.textContent = PARTY_TEXT.empty;
      this.list.append(empty);
      return;
    }
    if (this.releasing) {
      const hint = document.createElement("p");
      hint.className = "party-hint release";
      hint.textContent = PARTY_TEXT.releaseHint;
      this.list.append(hint);
    } else if (!this.hasBase) {
      const hint = document.createElement("p");
      hint.className = "party-hint";
      hint.textContent = PARTY_TEXT.needCampHint;
      this.list.append(hint);
    }
    for (const entry of party) this.list.append(this.card(entry, this.hasBase, this.snacks > 0));
    // A dialog left open follows the party (its pal levelled up, or the party is no longer down to one).
    if (this.confirmId) this.fillConfirm();
  }

  private setReleasing(on: boolean) {
    this.releasing = on;
    this.update(this.party, this.hasBase, this.snacks); // draws it now, not with the next frame's update
  }

  /** The pal's picture: its portrait with the level on it, or a color dot. */
  private swatch(entry: PartyEntry): HTMLSpanElement {
    const species = getSpecies(entry.speciesId);
    const swatch = document.createElement("span");
    swatch.className = "party-swatch";
    swatch.style.background = species.color;
    swatch.textContent = String(entry.level);
    swatch.title = PARTY_TEXT.level(entry.level);
    const picture = this.portrait?.(entry.speciesId);
    if (picture) {
      swatch.classList.add("portrait");
      swatch.style.backgroundImage = `url(${picture})`;
      swatch.style.backgroundColor = `${species.color}33`;
    }
    return swatch;
  }

  private card(entry: PartyEntry, hasBase: boolean, canFeed: boolean): HTMLDivElement {
    const species = getSpecies(entry.speciesId);
    const output = RESOURCE_INFO[workOutput(species)];
    const card = document.createElement("div");
    card.className = `party-card ${entry.assignment || "idle"}${entry.alpha ? " alpha" : ""}`;
    card.dataset.palId = entry.id;

    const swatch = this.swatch(entry);

    const info = document.createElement("div");
    info.className = "party-info";
    const name = document.createElement("strong");
    if (entry.alpha) {
      const star = document.createElement("span");
      star.className = "party-star";
      star.textContent = "★";
      star.title = PARTY_TEXT.alphaTitle;
      name.append(star, " ");
    }
    // No-break space: a long name wraps before "Lv", never between it and the number (T18).
    name.append(`${species.name} · Lv\u00A0${entry.level}`);
    const detail = document.createElement("small");
    const status = entry.assignment === "follow" ? PARTY_TEXT.following : entry.assignment === "work" ? PARTY_TEXT.working(output.icon) : PARTY_TEXT.makes(output.icon);
    const strong = ELEMENT_INFO[strongAgainst(species.element)];
    detail.textContent = PARTY_TEXT.detail(PARTY_TEXT.elements[species.element], strong.icon, status);
    const xp = document.createElement("div");
    xp.className = "party-xp";
    const fill = document.createElement("div");
    fill.style.width = `${Math.min(100, (entry.xp / xpToNext(entry.level)) * 100)}%`;
    xp.append(fill);
    // Its three skills: what each does at its level now, or the level it learns it at.
    const skills = document.createElement("div");
    skills.className = "party-skills";
    for (const { skill, level } of learnset(species)) {
      const chip = document.createElement("span");
      const known = entry.level >= level;
      chip.className = `skill-chip ${skill.element}${known ? "" : " locked"}`;
      chip.textContent = known ? `${skill.icon} ${skill.name} ${skillValue(skill, entry.level)}` : `🔒 ${skill.name} · Lv ${level}`;
      chip.title = `${skill.name}: ${skill.description}${known ? "" : PARTY_TEXT.learnsAt(level)}`;
      skills.append(chip);
    }
    info.append(name, detail, skills, xp);

    const buttons = document.createElement("div");
    buttons.className = "party-buttons";
    const add = (action: PartyAction, label: string, onClick: () => void, disabled = false) => {
      const b = document.createElement("button");
      b.className = `party-action ${action === "summon" ? "" : action}`;
      b.dataset.action = action;
      b.textContent = label;
      b.disabled = disabled;
      b.addEventListener("click", onClick);
      buttons.append(b);
      return b;
    };
    if (this.releasing) {
      add("release", PARTY_TEXT.release, () => this.openConfirm(entry)).setAttribute("aria-label", PARTY_TEXT.releaseLabel(palName(entry.speciesId, entry.alpha), entry.level));
    } else {
      if (entry.assignment !== "follow") add("summon", PARTY_TEXT.follow, () => this.actions.summon(entry.id));
      if (entry.assignment !== "work") add("work", PARTY_TEXT.work, () => this.actions.work(entry.id), !hasBase);
      if (entry.assignment) add("rest", entry.assignment === "follow" ? PARTY_TEXT.sendBack : PARTY_TEXT.rest, () => this.actions.rest(entry.id));
      // A pal at MAX_LEVEL takes no XP: the snack would be spent for nothing (the server refuses it too).
      if (canFeed && entry.level < MAX_LEVEL) add("feed", PARTY_TEXT.feed, () => this.actions.feed(entry.id));
    }

    card.append(swatch, info, buttons);
    return card;
  }

  /** Asks whether to let this pal go. PARTY_TEXT.keep has the focus, so a stray Enter cancels; "Thả" wakes up after CONFIRM_ARM_MS. */
  private openConfirm(entry: PartyEntry) {
    this.confirmId = entry.id;
    this.fillConfirm();
    this.releaseButton.disabled = true;
    window.clearTimeout(this.armTimer);
    this.armTimer = window.setTimeout(() => (this.releaseButton.disabled = false), CONFIRM_ARM_MS);
    this.confirm.hidden = false;
    this.keepButton.focus();
  }

  /** Writes the pal being asked about into the dialog (its picture, name and level, what it is doing, the last-pal warning). */
  private fillConfirm() {
    const entry = this.party.find((p) => p.id === this.confirmId);
    if (!entry) return;
    this.confirmTitle.textContent = PARTY_TEXT.confirmTitle(getSpecies(entry.speciesId).name, entry.level);
    this.confirmHead.replaceChildren(this.swatch(entry), this.confirmTitle);
    this.confirmAlpha.hidden = !entry.alpha;
    this.confirmStatus.hidden = entry.assignment === "";
    this.confirmStatus.textContent = entry.assignment === "follow" ? PARTY_TEXT.confirmFollowing : PARTY_TEXT.confirmWorking;
    this.confirmWarn.hidden = this.party.length !== 1;
  }

  /**
   * Closes the dialog; the focus goes back to "Thả bớt" (the cards behind it may have been drawn again) unless the panel is
   * closing. When the next patch hides "Thả bớt" (no pal left), render moves the focus on to ✕.
   */
  private closeConfirm(restoreFocus = true) {
    if (!this.confirmId) return;
    window.clearTimeout(this.armTimer);
    this.confirm.hidden = true;
    this.confirmId = "";
    if (restoreFocus && this.open && !this.releaseToggle.hidden) this.releaseToggle.focus();
  }

  private confirmRelease() {
    const id = this.confirmId;
    if (!id) return;
    this.closeConfirm();
    this.actions.release(id);
  }
}
