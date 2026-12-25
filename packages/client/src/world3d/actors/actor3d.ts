import { Group } from "three";
import type { Vec2 } from "@petgame/shared";
import type { Action, ActorView } from "../../view/types.ts";
import { toUnits } from "../coords.ts";
import type { Fx } from "../effects/fx.ts";
import type { Quality } from "../quality.ts";
import { ActorMotion, type Cadence } from "./motion.ts";

/** What the actors share: the brushes for their marks and the level of detail. */
export interface ActorWorld {
  readonly fx: Fx;
  readonly quality: Quality;
}

/** How long an afterimage takes to fade (seconds). */
const TRAIL_FADE_SEC = 0.28;
const SHADOW = 0x10182a;

/**
 * Something that moves around the 3D world. The rules may still call it after `destroy` (a dash's trail outlives a
 * player who left): then nothing happens.
 */
export abstract class Actor3d implements ActorView {
  pos: Vec2;
  server: Vec2;
  /** What the rules and tests read; `apply` hands it to the drawn body. */
  readonly root = { visible: true, alpha: 1 };
  abstract readonly height: number;
  protected readonly node = new Group();
  protected readonly motion: ActorMotion;
  /** How solid the marks under it are. */
  protected groundAlpha = 1;
  protected gone = false;

  constructor(protected readonly world: ActorWorld, at: Vec2, cadence: Cadence, private readonly ghostColor: number, private readonly onDestroy?: () => void) {
    this.pos = { x: at.x, y: at.y };
    this.server = { x: at.x, y: at.y };
    this.motion = new ActorMotion(cadence);
    // Out of step with the others.
    this.motion.time = world.fx.chance() * 10;
    world.fx.scene.add(this.node);
    this.stand();
  }

  get heading(): Vec2 {
    return this.motion.heading;
  }

  show(visible: boolean): void {
    this.root.visible = visible && !this.gone;
    this.node.visible = this.root.visible;
  }

  fade(alpha: number): void {
    this.root.alpha = this.groundAlpha = alpha;
  }

  place(prev: Vec2, dt: number, turns = true): void {
    this.motion.move(this.pos.x - prev.x, this.pos.y - prev.y, dt, turns);
    this.stand();
  }

  private stand(): void {
    this.node.position.set(toUnits(this.pos.x), toUnits(this.world.fx.ground(this.pos.x, this.pos.y)), toUnits(this.pos.y));
  }

  face(dx: number, dy: number): void {
    this.motion.face(dx, dy);
  }

  faceToward(target: Vec2): void {
    this.motion.face(target.x - this.pos.x, target.y - this.pos.y);
  }

  play(action: Action): void {
    this.motion.play(action);
  }

  hit(color?: number): void {
    this.motion.hit(color);
  }

  freeze(seconds: number): void {
    this.motion.freeze(seconds);
  }

  takeStep(): boolean {
    return !this.gone && this.motion.takeStep();
  }

  update(dt: number): void {
    if (this.gone) return;
    const { motion } = this;
    // Knocked out: it fades over the last part of the fall, and stays away.
    if (motion.action === "ko" && motion.actionT > 0.6) this.root.alpha = Math.max(0, 1 - (motion.actionT - 0.6) / 0.4);
    const falling = motion.action === "ko", vanishing = motion.action === "vanish";
    if (!motion.step(dt)) return;
    if (falling && !motion.action) this.root.alpha = 0;
    if (vanishing && (!motion.action || motion.actionT > 0.95)) this.show(false);
    this.node.rotation.y = motion.yaw;
    this.pose(dt);
  }

  protected abstract pose(dt: number): void;

  /** Draws what lies under it; the world calls it once a frame, after all have moved. */
  mark(): void {
    if (!this.root.visible) return;
    this.apply(this.root.alpha);
    // With real shadows only the dark right under the feet is left to paint.
    const { fx, quality } = this.world;
    if (this.groundAlpha > 0) fx.marks.blob(this.pos.x, this.pos.y, this.shadowRadius, SHADOW, (quality.shadowMap ? 0.34 : 0.6) * this.groundAlpha);
    this.marks();
  }

  protected abstract readonly shadowRadius: number;
  protected marks(): void {}
  /** Hands its solidity to the drawn body. */
  protected abstract apply(alpha: number): void;

  leaveTrail(): void {
    if (this.gone || !this.root.visible) return;
    const { fx } = this.world, { x, y } = this.pos, tall = this.height, h = fx.ground(x, y), color = this.ghostColor;
    fx.add(TRAIL_FADE_SEC, (k) => {
      for (let i = 0; i < 3; i++) fx.glyphs.draw("glow", x, y, h + tall * (0.25 + i * 0.25), tall * (0.95 - i * 0.12), color, 0.32 * (1 - k), 0.5);
    });
  }

  destroy(): void {
    if (this.gone) return;
    this.show(false);
    this.gone = true;
    this.node.removeFromParent();
    this.dispose();
    this.onDestroy?.();
  }

  protected abstract dispose(): void;
}
