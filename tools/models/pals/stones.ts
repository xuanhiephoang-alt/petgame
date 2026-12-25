import { mix, noise3, smax, withBounds, type Sdf, type Vec3 } from "../lib/index.ts";

/** A pointed stone standing on a base: an eight-sided spindle, cut off below by whatever it sits in. `rise` is the height of its widest place above `at`. */
export function shard(at: Vec3, tip: Vec3, radius: number, sharp = 0.004): { shape: Sdf; light(p: Vec3): number } {
  const up: Vec3 = [tip[0] - at[0], tip[1] - at[1], tip[2] - at[2]], h = Math.hypot(...up), n = up.map((v) => v / h) as Vec3;
  // Two directions across it.
  const side: Vec3 = Math.abs(n[2]) < 0.9 ? [n[1], -n[0], 0] : [1, 0, 0], l = Math.hypot(...side), u = side.map((v) => v / l) as Vec3;
  const v: Vec3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const local = (x: number, y: number, z: number): Vec3 => {
    const d: Vec3 = [x - at[0], y - at[1], z - at[2]];
    return [d[0] * u[0] + d[1] * u[1] + d[2] * u[2], d[0] * n[0] + d[1] * n[1] + d[2] * n[2], d[0] * v[0] + d[1] * v[1] + d[2] * v[2]];
  };
  const waist = h * 0.36;
  return {
    shape: withBounds((x, y, z) => {
      const [a, b, c] = local(x, y, z), p = Math.abs(a), q = Math.abs(c);
      // An octagon across, narrowing to both ends.
      const r = Math.max(p, q, (p + q) * 0.75), k = b > waist ? (h - b) / (h - waist) : 0.62 + (0.38 * b) / waist;
      return Math.max((r - radius * k) * 0.86, -b - h * 0.4) - sharp;
    }, { min: at.map((c, i) => Math.min(c, tip[i]!) - radius - h * 0.42) as Vec3, max: at.map((c, i) => Math.max(c, tip[i]!) + radius + 0.02) as Vec3 }),
    /** 0..1, one value per facet: a cut stone is all flat sides. */
    light: (p) => {
      const [a, b, c] = local(...p), turn = Math.floor(((Math.atan2(c, a) / Math.PI + 1) * 4 + 0.5) % 8);
      return [0.55, 0.95, 0.75, 0.35, 0.1, 0.3, 0.15, 0.7][turn]! * (b < waist ? 0.72 : 1);
    },
  };
}

/** Borders between the facets of a shard, for the paint. */
export const facet = (light: (p: Vec3) => number, dark: Vec3, bright: Vec3) => (p: Vec3): Vec3 => mix(dark, bright, light(p));

/** The edge of a patch of moss or rust: an ellipsoid with an uneven coast. */
export function blot(at: Vec3, r: Vec3, seed: number, uneven = 0.35): Sdf {
  const small = Math.min(...r);
  return (x, y, z) => (Math.hypot((x - at[0]) / r[0], (y - at[1]) / r[1], (z - at[2]) / r[2]) - 1 + uneven * noise3(x * 13, y * 13, z * 13, seed) + 0.7 * uneven * noise3(x * 27, y * 27, z * 27, seed + 7)) * small * 0.7;
}


/** Moss is a cushion growing on the surface `under`, inside `mark`: rounded at its edge, knobbly on top. */
export const moss = (under: Sdf, mark: Sdf, box: { min: Vec3; max: Vec3 }, thick = 0.017): Sdf => withBounds((x, y, z) => {
  const d = under(x, y, z);
  if (d > thick * 3) return d - thick * 1.5;
  return smax(d - thick - 0.32 * thick * noise3(x * 30, y * 30, z * 30, 21), mark(x, y, z), 0.016);
}, box);

/** Paint of moss: deep green in the hollows and below, bright on top, with light flecks. */
export const mossPaint = (light: Vec3, dark: Vec3, from: number, to: number) => (p: Vec3): Vec3 =>
  mix(dark, light, Math.min(1, Math.max(0, (p[1] - from) / (to - from) * 0.75 + 0.2 + 0.42 * noise3(p[0] * 24, p[1] * 24, p[2] * 24, 4))));
