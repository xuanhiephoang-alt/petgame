import type { AimView } from "../../view/types.ts";
import type { GroundMarks } from "./marks.ts";

/** Sizes and tempo of the 2D ring (game/aimMarker.ts; docs/design/pals.md, "Thú đang nhắm và vòng ngắm"), lying flat. */
const RING = {
  arcHalf: (26 * Math.PI) / 180, color: 0xfff4d6, rim: 0x5a3d2b, rimAlpha: 0.6,
  spin: 0.8, breathe: 0.05, breatheSpeed: 5, minRadius: 22, bodyFactor: 0.6, snapMs: 160, snapGrow: 0.5, snapAlpha: 0.35,
} as const;

/** The ring under the wild pal a thrown ball would hit. */
export class Aim3d implements AimView {
  shown = false;
  id = "";
  x = 0;
  y = 0;
  private radius = 0;
  private alpha = 0;
  private turn = 0;
  private lockAt = 0;

  show(id: string, x: number, y: number, bodyHeight: number, now: number): void {
    if (id !== this.id || !this.shown) this.lockAt = now;
    this.shown = true;
    this.id = id;
    this.x = x;
    this.y = y;
    const k = Math.min(1, (now - this.lockAt) / RING.snapMs), t = now / 1000;
    this.radius = Math.max(RING.minRadius, RING.bodyFactor * bodyHeight) * (1 + RING.breathe * Math.sin(t * RING.breatheSpeed)) * (1 + RING.snapGrow * (1 - k) * (1 - k));
    this.alpha = RING.snapAlpha + (1 - RING.snapAlpha) * k;
    this.turn = (t * RING.spin) % (Math.PI * 2);
  }

  hide(): void {
    this.shown = false;
  }

  draw(marks: GroundMarks): void {
    if (this.shown) marks.aim(this.x, this.y, this.radius, this.turn, RING.arcHalf, RING.color, this.alpha, RING.rim, RING.rimAlpha);
  }
}
