import type { NetStatus } from "../net/reconnect.ts";
import { CONNECTION_TEXT } from "./strings.ts";

type Text = { title: string; detail: string };

/**
 * What the screen says, or undefined for no screen: the connection first, then the picture, so that one coming back never
 * hides that the other is still gone. `lost`: nothing more is tried, the button is the way out.
 */
export function overlayFace(status: NetStatus, pictureLost: boolean): { text: Text; lost: boolean } | undefined {
  // A "refused" world is on its way back (the page reloads into it): shown like reconnecting, with no focus grab.
  if (status.state === "lost") return { text: CONNECTION_TEXT[status.reason], lost: status.reason !== "refused" };
  if (status.state === "reconnecting") return { text: CONNECTION_TEXT.reconnecting, lost: false };
  return pictureLost ? { text: CONNECTION_TEXT.picture, lost: true } : undefined;
}

/**
 * The screen over the whole game while the connection is down (or the picture is gone): a dimmed layer that takes every touch (the joystick and
 * buttons under it cannot be reached), with what is happening and a "Về sảnh" button. While the game is trying to
 * reconnect (or take the lost place back, T24) the button is grey and keeps out of the way; once the world is lost it is
 * the main action and has the focus. Online again, the hidden button may keep the focus for a moment (Chromium, about
 * 300 ms): it does nothing then (T94b).
 */
export class ConnectionOverlay {
  private root: HTMLDivElement;
  private title: HTMLElement;
  private detail: HTMLParagraphElement;
  private lobby: HTMLButtonElement;
  private status: NetStatus = { state: "online" };
  private pictureLost = false;

  constructor(parent: HTMLElement, goToLobby: () => void) {
    this.root = document.createElement("div");
    this.root.className = "net-overlay";
    this.root.hidden = true;
    this.root.setAttribute("role", "alertdialog");
    this.root.setAttribute("aria-modal", "true");
    this.root.setAttribute("aria-labelledby", "net-title");
    this.root.setAttribute("aria-describedby", "net-detail");
    const box = document.createElement("div");
    box.className = "net-box";
    const spinner = document.createElement("div");
    spinner.className = "net-spinner";
    spinner.setAttribute("aria-hidden", "true");
    this.title = document.createElement("strong");
    this.title.className = "net-title";
    this.title.id = "net-title";
    this.detail = document.createElement("p");
    this.detail.className = "net-detail";
    this.detail.id = "net-detail";
    this.lobby = document.createElement("button");
    this.lobby.type = "button";
    this.lobby.className = "net-lobby";
    this.lobby.textContent = CONNECTION_TEXT.lobby;
    // Online again, the hidden button may keep the focus for a moment (Chromium, about 300 ms): it does nothing then, so a
    // Space meant as an attack never leaves the world.
    this.lobby.addEventListener("click", () => {
      if (!this.root.hidden) goToLobby();
    });
    // Space is the game's attack key, so the game cancels a button's own Space press (keyboard.ts): this button takes it itself.
    this.lobby.addEventListener("keydown", (e) => {
      if (this.root.hidden || e.key !== " ") return;
      e.preventDefault();
      goToLobby();
    });
    box.append(spinner, this.title, this.detail, this.lobby);
    this.root.append(box);
    parent.append(this.root);
  }

  /** The connection changed. */
  show(status: NetStatus) {
    this.status = status;
    this.refresh();
  }

  /** The game goes on but cannot be drawn (true), or can again. */
  setPictureLost(lost: boolean) {
    this.pictureLost = lost;
    this.refresh();
  }

  private refresh() {
    const face = overlayFace(this.status, this.pictureLost);
    this.root.hidden = !face;
    if (!face) return;
    this.title.textContent = face.text.title;
    this.detail.textContent = face.text.detail;
    this.root.classList.toggle("reconnecting", !face.lost);
    this.root.classList.toggle("lost", face.lost);
    // The focus goes to the button once the world is lost, so Enter takes the player back at once.
    if (face.lost) this.lobby.focus();
  }
}
