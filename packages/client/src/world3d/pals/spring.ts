import { Vector3 } from "three";
import type { Skel } from "./skel.ts";

/** Longest step of the simulation; slower frames are cut up so that the springs behave the same. */
const STEP = 1 / 120;

/** One value pulled to a target, overshooting a little: `frequency` in Hz, `damping` 1 = no overshoot. */
export class Spring {
  value = 0;
  velocity = 0;
  constructor(readonly frequency: number, readonly damping: number) {}

  step(target: number, dt: number): number {
    const w = this.frequency * Math.PI * 2;
    let left = Math.min(dt, 0.1);
    while (left > 1e-9) {
      const h = Math.min(STEP, left);
      this.velocity += ((target - this.value) * w * w - this.velocity * 2 * this.damping * w) * h;
      this.value += this.velocity * h;
      left -= h;
    }
    return this.value;
  }
}

export interface TrailSpec {
  bone: string;
  /** Which way the free end points in the standing pose. */
  dir: [number, number, number];
  /** Radians of lag for a speed of one body height per second. */
  gain: number;
  frequency?: number;
  damping?: number;
}

const LIMIT = 0.5, MAX_SPEED = 5;
const now = new Vector3();
/** Goes along with small values and bends off before LIMIT. */
const soft = (v: number): number => LIMIT * Math.tanh(v / LIMIT);

/**
 * A loose end: ear, tail, feeler, flame. It lags behind the movement of the
 * place it is attached to, then swings back. This is what makes a pal look alive.
 */
export class Trail {
  private readonly at: number;
  private readonly x: Spring;
  private readonly y: Spring;
  private readonly z: Spring;
  private readonly last = new Vector3();
  private fresh = true;

  constructor(private readonly skel: Skel, private readonly spec: TrailSpec) {
    this.at = skel.find(spec.bone);
    const f = spec.frequency ?? 4, d = spec.damping ?? 0.42;
    this.x = new Spring(f, d);
    this.y = new Spring(f, d);
    this.z = new Spring(f, d);
  }

  /** `forward` and `turn` are the pal's own movement, in body heights and radians per second. */
  step(dt: number, forward: number, turn: number): void {
    if (this.at < 0 || dt <= 0) return;
    this.skel.place(this.at, now);
    const f = 1 / dt;
    let vx = (now.x - this.last.x) * f, vy = (now.y - this.last.y) * f, vz = (now.z - this.last.z) * f;
    this.last.copy(now);
    if (this.fresh) {
      this.fresh = false;
      vx = vy = vz = 0;
    }
    vx += turn * now.z;
    // Steady running only leans the loose ends back a little; it is the changes that swing them.
    vz += forward * 0.3 - turn * now.x;
    const speed = Math.hypot(vx, vy, vz), k = (speed > MAX_SPEED ? MAX_SPEED / speed : 1) * -this.spec.gain;
    vx *= k;
    vy *= k;
    vz *= k;
    const [a, b, c] = this.spec.dir;
    // The turn that moves the free end by (vx, vy, vz): direction × displacement.
    this.skel.rot(this.spec.bone,
      this.x.step(soft(b * vz - c * vy), dt), this.y.step(soft(c * vx - a * vz), dt), this.z.step(soft(a * vy - b * vx), dt));
  }
}
