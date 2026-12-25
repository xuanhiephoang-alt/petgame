import type { Vec2 } from "@petgame/shared";
import type { Action } from "../../view/types.ts";
import { headingYaw } from "../coords.ts";

/** How long each action takes (seconds): those of the 2D client, as the rules time their effects by them. */
export const ACTION_SECONDS: Record<Action, number> = { attack: 0.32, throw: 0.42, hurt: 0.34, dash: 0.24, ko: 0.6, vanish: 0.22, pop: 0.32 };
/** Displayed speed (px/s) above which an actor walks. */
export const WALK_THRESHOLD = 8;
/** Faster than anything runs, dashes or charges (px/s): it was put somewhere else. */
const CARRIED = 1800;
const HURT = 0xff5a4a;
/** How fast a body turns to where it faces (per second). */
const TURN_RATE = 13;

/** Steps per second (as an angle, two steps a full turn): `base` plus `gain` for each px/s. */
export interface Cadence { base: number; gain: number }

/** What an actor is doing: speed, facing, steps, the running action, flash and hit-stop. Knows nothing of what draws it. */
export class ActorMotion {
  /** px/s, smoothed; below 0 while a blow pushes it backwards. */
  speed = 0;
  time = 0;
  /** Angle of the walk: a foot lands at every half turn. */
  walk = 0;
  action: Action | "" = "";
  /** Progress of the action, 0..1. */
  actionT = 0;
  flash = 0;
  flashColor = HURT;
  readonly heading: Vec2 = { x: 0, y: 1 };
  /** Where the body is turned now, on its way to `heading` (rad), and how fast it turns (rad/s). */
  yaw = 0;
  turning = 0;
  private frozen = 0;
  private carried = false;
  private stepsTaken = 0;

  constructor(private readonly cadence: Cadence) {}

  get moving(): boolean {
    return this.speed > WALK_THRESHOLD;
  }

  /** It moved by (dx, dy) px in this frame, and looks that way unless `turns` is false. */
  move(dx: number, dy: number, dt: number, turns = true): void {
    if (dt <= 0) return;
    const pace = Math.hypot(dx, dy) / dt;
    // Sliding to where it was put, it does not run there.
    this.carried = pace > CARRIED || (this.carried && pace > WALK_THRESHOLD);
    if (this.carried) {
      this.speed = 0;
      return;
    }
    // A blow does not turn it, and never makes it run forward.
    const pushed = this.action === "hurt", { heading } = this;
    const speed = pushed ? Math.min(0, (dx * heading.x + dy * heading.y) / dt) : pace;
    if (pushed) this.speed = Math.min(0, this.speed);
    this.speed += (speed - this.speed) * Math.min(1, dt * 12);
    if (turns && !pushed && pace > WALK_THRESHOLD) this.face(dx, dy);
  }

  face(dx: number, dy: number): void {
    const len = Math.hypot(dx, dy);
    if (len < 0.01) return;
    this.heading.x = dx / len;
    this.heading.y = dy / len;
  }

  play(action: Action): void {
    this.action = action;
    this.actionT = 0;
    if (action === "hurt") this.hit();
  }

  hit(color = HURT): void {
    this.flash = 1;
    this.flashColor = color;
  }

  freeze(seconds: number): void {
    this.frozen = Math.max(this.frozen, seconds);
  }

  takeStep(): boolean {
    const n = Math.floor(this.walk / Math.PI);
    if (n === this.stepsTaken) return false;
    this.stepsTaken = n;
    return this.moving;
  }

  /** Advances by a frame; false while the pose holds still. */
  step(dt: number): boolean {
    if (this.frozen > 0) {
      this.frozen -= dt;
      return false;
    }
    this.time += dt;
    if (this.action) {
      this.actionT += dt / ACTION_SECONDS[this.action];
      if (this.actionT >= 1) {
        this.action = "";
        this.actionT = 0;
      }
    }
    this.flash = Math.max(0, this.flash - dt * 7);
    if (this.moving) this.walk += dt * (this.cadence.base + this.speed * this.cadence.gain);
    // The short way round.
    const goal = headingYaw(this.heading.x, this.heading.y), off = Math.atan2(Math.sin(goal - this.yaw), Math.cos(goal - this.yaw)), turn = off * (1 - Math.exp(-TURN_RATE * dt));
    this.yaw += turn;
    this.turning = dt > 0 ? turn / dt : 0;
    return true;
  }
}
