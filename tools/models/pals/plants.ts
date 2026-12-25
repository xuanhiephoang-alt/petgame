import { mix, op, prim, smoothstep, type Sdf, type Stroke, type Vec3 } from "../lib/index.ts";
import { rotation } from "../lib/sdf.ts";

/** One ring of petals. */
export interface PetalRing {
  count: number;
  length: number;
  /** Half width at the widest place. */
  width: number;
  /** How far the petals lean out: 0 straight up, 1.57 flat. */
  open: number;
  /** Distance of their roots from the middle, and above it. */
  out?: number; up?: number;
  /** Turns the ring, in petals: 0.5 puts them between those of the next ring. */
  turn?: number;
  half?: number;
}

/** Outline of a petal or leaf: round in the lower half, coming to a point. `at` is its widest place. */
export const petalWidth = (wide: number, at = 0.5) => (t: number): number =>
  wide * (t < at ? 0.45 + 0.55 * Math.sin((t / at) * Math.PI * 0.5) : Math.max(0, 1 - ((t - at) / (1 - at)) ** 1.9) ** 0.8);

/** A flower facing up at `at`, leaning by `tilt` (radians, X and Z). Petals stay apart, with a crease between them. */
export function flower(at: Vec3, rings: PetalRing[], tilt: [number, number] = [0, 0]): { petals: Sdf; rings: Sdf[] } {
  const made = rings.map((r) => op.union(...Array.from({ length: r.count }, (_, i): Sdf => {
    const leaf = prim.sheet({
      at: [at[0], at[1] + (r.up ?? 0), at[2] + (r.out ?? 0)], rot: [r.open, 0, 0], length: r.length, width: petalWidth(r.width, 0.52), half: r.half ?? 0.0135,
      // Hollow like a spoon, the tip turned up a little.
      bend: -r.length * 0.14, cup: -r.width * 0.4,
    });
    return op.rotate(leaf, [0, ((i + (r.turn ?? 0)) / r.count) * Math.PI * 2, 0], at);
  })));
  const lean = (f: Sdf): Sdf => (tilt[0] || tilt[1] ? op.rotate(f, [tilt[0], 0, tilt[1]], at) : f);
  const list = made.map(lean);
  return { petals: op.union(...list), rings: list };
}

/** Petals are darkest in the heart of the flower and pale at the tips. */
export const petalPaint = (at: Vec3, reach: number, heart: Vec3, tip: Vec3) => (p: Vec3): Vec3 =>
  mix(heart, tip, smoothstep(0.3, 0.95, Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) / reach));

/** A leaf and the way to draw on it. */
export interface Leaf {
  shape: Sdf;
  /** A point on it: across -1..1, along 0..1, `out` in front of (or, negative, behind) its middle. */
  at(across: number, along: number, out?: number): Vec3;
  /** The other way round: [across, along, out]. */
  on(p: Vec3): Vec3;
  /** Midrib and side veins, in front (1) or behind (-1). */
  veins(color: Vec3, bone: string, side?: 1 | -1, radius?: number, pairs?: number): Stroke[];
}

/** `rot` turns a leaf that grows up and faces +z. */
export function leaf(o: { at: Vec3; rot: Vec3; length: number; wide: number; half?: number; bend?: number; cup?: number; widest?: number }): Leaf {
  const half = o.half ?? 0.0135, bend = o.bend ?? 0, cup = o.cup ?? 0, width = petalWidth(o.wide, o.widest ?? 0.42), m = rotation(o.rot);
  const at = (across: number, along: number, out = 0): Vec3 => {
    const p: Vec3 = [across * o.wide, along * o.length, bend * along * along + cup * across * across + out];
    return [0, 1, 2].map((r) => m[r * 3]! * p[0] + m[r * 3 + 1]! * p[1] + m[r * 3 + 2]! * p[2] + o.at[r]!) as Vec3;
  };
  const on = (p: Vec3): Vec3 => {
    const q = p.map((v, i) => v - o.at[i]!), [x, y, z] = [0, 1, 2].map((c) => m[c]! * q[0]! + m[c + 3]! * q[1]! + m[c + 6]! * q[2]!) as Vec3;
    return [x / o.wide, y / o.length, z - bend * (y / o.length) ** 2 - cup * (x / o.wide) ** 2];
  };
  return {
    shape: prim.sheet({ at: o.at, rot: o.rot, length: o.length, width, half, bend, cup }), at, on,
    veins: (color, bone, side = 1, radius = 0.0052, pairs = 3) => {
      const p = (a: number, l: number): Vec3 => at(a, l, side * (half + 0.004));
      const out: Stroke[] = [{ points: [p(0, 0.06), p(0.03, 0.35), p(-0.02, 0.62), p(0, 0.9)], radius, color, bone, taper: 0.3, lift: 0.2 }];
      for (let i = 0; i < pairs; i++) {
        const from = 0.16 + (0.5 * i) / pairs, reach = width(from + 0.22) / o.wide * 0.8;
        for (const s of [1, -1]) out.push({ points: [p(0, from), p(s * reach * 0.55, from + 0.08), p(s * reach, from + 0.21)], radius: radius * 0.75, color, bone, taper: 0.3, lift: 0.2 });
      }
      return out;
    },
  };
}
