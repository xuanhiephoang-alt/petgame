import type { Scene } from "three";
import type { Vec2 } from "@petgame/shared";
import { UNIT } from "../coords.ts";
import type { GroundUniforms } from "../groundTextures.ts";
import { Glyphs } from "./glyphs.ts";
import { GroundMarks } from "./marks.ts";
import { Spray, type BitLook } from "./spray.ts";
import { Timeline, type Step } from "./timeline.ts";

/** Height of the ground or the water's surface (units) at a place (px). */
export type GroundAt = (x: number, y: number) => number;

/** The brushes every effect draws with: marks on the ground, glyphs and lines in the air, thrown bits, and a clock. */
export class Fx {
  readonly marks: GroundMarks;
  readonly glyphs = new Glyphs();
  readonly spray = new Spray();
  readonly timeline = new Timeline();
  private readonly put = this.glyphs.draw.bind(this.glyphs);

  constructor(readonly scene: Scene, uniforms: GroundUniforms, private readonly groundAt: GroundAt, private readonly random: () => number = Math.random) {
    this.marks = new GroundMarks(uniforms);
    scene.add(this.marks.root, this.glyphs.mesh);
  }

  /** Height of the ground (px): what the `h` of glyphs and bits starts from. */
  ground(x: number, y: number): number {
    return this.groundAt(x, y) * UNIT;
  }

  add(seconds: number, step: Step, end?: () => void): void {
    this.timeline.add(seconds, step, end);
  }

  /** -1..1 at random. */
  wobble(): number {
    return this.random() * 2 - 1;
  }

  chance(): number {
    return this.random();
  }

  /** Bits bursting out all around from `lift` px above the ground: `out` px/s sideways, `up` px/s upwards (half to all of each). */
  burst(look: BitLook, count: number, at: Vec2, lift: number, out: number, up: number, spread = 0): void {
    const floor = this.ground(at.x, at.y);
    for (let i = 0; i < count; i++) {
      const a = ((i + this.random()) / count) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), v = out * (0.5 + this.random() * 0.5);
      this.spray.add(look, at.x + c * spread * this.random(), at.y + s * spread * this.random(), floor + lift, c * v, s * v, up * (0.5 + this.random() * 0.5), floor + 1);
    }
  }

  /** A pop of light. */
  flash(at: Vec2, lift: number, color: number, size: number, light = 1): void {
    const h = this.ground(at.x, at.y) + lift, { x, y } = at;
    this.add(0.22, (k) => this.glyphs.draw("glow", x, y, h, size * (0.6 + k * 0.8), color, 0.9 * (1 - k), light));
  }

  /** A ring on the ground growing to `radius`. */
  ring(at: Vec2, color: number, radius: number, seconds: number, width: number, fill = 0): void {
    const { x, y } = at;
    this.add(seconds, (k) => this.marks.ring(x, y, radius * (0.15 + 0.85 * Math.sqrt(k)), color, 0.9 * (1 - k), width, fill * (1 - k)));
  }

  /** Before anything draws in a frame. */
  begin(): void {
    this.marks.begin();
    this.glyphs.begin();
  }

  /** Moves and draws the effects, after the actors have drawn their marks. */
  end(dt: number): void {
    this.timeline.update(dt);
    this.spray.update(dt);
    this.spray.draw(this.put);
    this.marks.end();
    this.glyphs.end();
  }

  dispose(): void {
    this.timeline.clear();
    this.spray.clear();
    this.marks.dispose();
    this.glyphs.dispose();
  }
}
