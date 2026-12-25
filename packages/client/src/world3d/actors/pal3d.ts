import { PAL_SPECIES, type Vec2 } from "@petgame/shared";
import type { PalView, Windup } from "../../view/types.ts";
import { UNIT, toUnits } from "../coords.ts";
import { createPalRig, restingMotion, type PalRig } from "../pals/index.ts";
import { Actor3d, type ActorWorld } from "./actor3d.ts";

/** Height of a species (px), as in the 2D client. */
export const palHeight = (speciesId: string): number => Math.round((PAL_SPECIES.find((s) => s.id === speciesId)?.size ?? 15) * 3.1);

/** Beyond this from the player (px), bones move every few frames only (Quality.farPalFrames) and it casts no shadow. */
const FAR = 14 * UNIT;
/** More see-through than this, it casts no shadow. */
const SHADOW_ALPHA = 0.5;
const WARN = 0xff5040, GLOW = 0xfff59d, GHOST = 0xffe0b2;

/** A pal: the rig of pals/ moved by the rules. */
export class Pal3d extends Actor3d implements PalView {
  readonly height: number;
  windingUp: Windup = "";
  /** Distance to the player (px), and whether it gets the detailed model: see crowd.ts. */
  away = 0;
  private readonly rig: PalRig;
  private readonly now = restingMotion();
  private windupAt = 0;
  private rings: { color: number; width: number; alpha: number }[] = [];
  private glow: number | undefined;
  private detailed: boolean | undefined;
  private castsShadow: boolean | undefined;
  private solid = 1;
  /** Frames until its bones move again, and the time they missed. */
  private wait = 0;
  private owed = 0;

  constructor(world: ActorWorld, at: Vec2, speciesId: string, scale: number, boss: boolean, onDestroy?: () => void) {
    super(world, at, { base: 6, gain: 0.05 }, GHOST, onDestroy);
    this.height = palHeight(speciesId) * scale;
    this.rig = createPalRig(boss ? "boss" : speciesId, toUnits(this.height));
    this.node.add(this.rig.root);
    this.detail(false);
    this.rig.animate(0, this.now);
  }

  get bodyHeight(): number {
    return this.height;
  }

  protected get shadowRadius(): number {
    return this.rig.radius * UNIT * 1.3;
  }

  /** Only the body fades: the shadow stays until the pal is gone. */
  override fade(alpha: number): void {
    this.root.alpha = alpha;
  }

  setWindup(kind: Windup, color = GLOW): void {
    this.now.windupColor = kind === "skill" ? color : WARN;
    if (kind === this.windingUp) return;
    this.windingUp = kind;
    this.windupAt = this.motion.time;
  }

  setDizzy(on: boolean): void {
    this.now.dizzy = on;
  }

  ring(color: number, width: number, alpha = 0.9): void {
    this.rings.push({ color, width, alpha });
  }

  aura(color: number): void {
    this.glow = color;
  }

  /** Switches between the detailed and the light model, and its shadow on or off; asked every frame it shows. */
  detail(on: boolean): void {
    if (this.gone) return;
    // One far away or nearly gone casts none.
    const shadow = this.world.quality.shadowMap > 0 && this.away <= FAR && this.root.alpha > SHADOW_ALPHA;
    if (on !== this.detailed) this.rig.setLod((this.detailed = on) ? 0 : 1);
    if (shadow !== this.castsShadow) this.rig.setCastShadow((this.castsShadow = shadow));
  }

  protected pose(dt: number): void {
    this.owed += dt;
    // An action is short: it is never skipped.
    if (!this.motion.action && this.away > FAR && this.wait-- > 0) return;
    this.wait = this.world.quality.farPalFrames - 1;
    const { motion, now } = this;
    now.speed = toUnits(motion.speed);
    now.turn = motion.turning;
    now.windup = motion.action ? "" : this.windingUp;
    now.windupAge = motion.time - this.windupAt;
    now.action = motion.action;
    now.actionT = motion.actionT;
    now.flash = motion.flash;
    now.flashColor = motion.flashColor;
    this.rig.animate(this.owed, now);
    this.owed = 0;
  }

  protected apply(alpha: number): void {
    if (alpha === this.solid) return;
    this.solid = alpha;
    this.rig.setOpacity(alpha);
  }

  protected override marks(): void {
    const { marks } = this.world.fx, { x, y } = this.pos;
    if (this.glow !== undefined) {
      const beat = Math.sin(this.motion.time * 2.6), r = this.height * 0.55 * (1 + beat * 0.07), a = 0.75 + beat * 0.25;
      marks.blob(x, y, r * 1.5, this.glow, 0.55 * a);
      marks.ring(x, y, r, this.glow, 0.85 * a, 2);
    }
    for (const r of this.rings) marks.ring(x, y, this.height * 0.42, r.color, r.alpha, r.width);
  }

  protected dispose(): void {
    this.rig.dispose();
  }
}
