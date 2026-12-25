import { type Sdf, type Stroke, type Vec3, withBounds } from "../lib/index.ts";
import { fine } from "./marks.ts";

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const norm = (v: Vec3): Vec3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export interface Fan {
  shape: Sdf;
  /** Point on the fan: across -1..1, along 0..1 of its reach there, `out` along its face. */
  at(across: number, along: number, out: number): Vec3;
  /** 0 at the root, 1 at the rim. */
  along(p: Vec3): number;
  /** Fine lines from root to rim on both faces. They move with the skin below them. */
  ribs(color: Vec3, spread: number[], radius?: number): Stroke[];
}

/** Fin or fan of a tail: it grows along `grow` with its flat side to `face`; its rim may be wavy (`reach` 0..1 of the length, across -1..1). `cup` lifts both edges towards `face`. */
export function fan(o: { at: Vec3; grow: Vec3; face: Vec3; length: number; root: number; wide: number; half?: number; cup?: number; reach?: (across: number) => number }): Fan {
  const n = norm(o.grow), side = norm(cross(n, o.face)), face = cross(side, n), half = o.half ?? 0.015, cup = o.cup ?? 0, reach = o.reach ?? (() => 1);
  const width = (t: number): number => o.root + (o.wide - o.root) * Math.sin(clamp01(t) * Math.PI / 2);
  const local = (x: number, y: number, z: number): Vec3 => {
    const d: Vec3 = [x - o.at[0], y - o.at[1], z - o.at[2]];
    const a = d[0] * side[0] + d[1] * side[1] + d[2] * side[2];
    return [a, d[0] * n[0] + d[1] * n[1] + d[2] * n[2], d[0] * face[0] + d[1] * face[1] + d[2] * face[2] - cup * (a / o.wide) ** 2];
  };
  const at = (across: number, along: number, out: number): Vec3 => {
    const b = along * reach(across) * o.length, a = across * width(b / o.length), c = out + cup * (a / o.wide) ** 2;
    return [0, 1, 2].map((i) => o.at[i]! + side[i]! * a + n[i]! * b + face[i]! * c) as Vec3;
  };
  const far = o.length + o.wide + Math.abs(cup) + half;
  return {
    shape: withBounds((x, y, z) => {
      const [a, b, c] = local(x, y, z), t = clamp01(b / o.length), w = width(t);
      // Thick at the root, thin at the rim.
      const h = half * (1 - 0.35 * t), dx = Math.max(0, Math.abs(a) - w + h), top = o.length * reach(Math.max(-1, Math.min(1, a / w))) - h, dy = Math.max(0, b - top, -b);
      return (Math.hypot(dx, dy, c) - h) * 0.75;
    }, { min: o.at.map((v) => v - far) as Vec3, max: o.at.map((v) => v + far) as Vec3 }),
    at, along: (p) => clamp01(local(...p)[1] / o.length),
    ribs: (color, spread, radius = 0.0048) => spread.flatMap((s) => [1, -1].map((f) =>
      fine({ points: [0.18, 0.5, 0.86].map((t) => at(s * (0.75 + 0.25 * t), t, f * (half + 0.003))), radius, color, taper: 0.4, lift: 0.15 }))),
  };
}

/** A flat fin with a free outline in the middle plane (x = 0): points are [z, y]. Thick inside, thin at the edge. */
export function plate(outline: [number, number][], half: number): Sdf {
  const n = outline.length, zs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  return withBounds((x, y, z) => {
    let best = Infinity, inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [az, ay] = outline[j]!, [bz, by] = outline[i]!, ez = bz - az, ey = by - ay, t = clamp01(((z - az) * ez + (y - ay) * ey) / (ez * ez + ey * ey));
      best = Math.min(best, Math.hypot(z - az - ez * t, y - ay - ey * t));
      if ((ay > y) !== (by > y) && z < ((bz - az) * (y - ay)) / (by - ay) + az) inside = !inside;
    }
    const d = inside ? -best : best, h = half * (0.5 + 0.5 * clamp01(-d / 0.09));
    return (Math.hypot(Math.max(0, d + 0.006), x) - h) * 0.75;
  }, { min: [-half, Math.min(...ys) - half, Math.min(...zs) - half], max: [half, Math.max(...ys) + half, Math.max(...zs) + half] });
}
