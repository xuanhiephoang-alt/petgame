/**
 * Signed distance functions: how every 3D model of the game is described
 * (docs/design/3d.md §7.1). Distances are negative inside. Shapes are built in
 * model space: +y up, +z forward, +x the creature's left.
 */
export type Vec3 = [number, number, number];
export type Sdf = (x: number, y: number, z: number) => number;
export interface Bounds { min: Vec3; max: Vec3 }

/** Boxes of the shapes made here, so that parts do not have to spell theirs out. */
const boxes = new WeakMap<Sdf, Bounds>();

/** Gives a hand written shape its bounding box. */
export function withBounds(f: Sdf, bounds: Bounds): Sdf {
  boxes.set(f, bounds);
  return f;
}

/** Box around a shape; throws for a hand written function without one, instead of silently losing the shape. */
export function boundsOf(f: Sdf): Bounds {
  const box = boxes.get(f);
  if (!box) throw new Error("This shape has no bounds: wrap it in withBounds()");
  return box;
}

const grow = (points: Vec3[], r: number): Bounds => {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of points) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a]!, p[a]! - r);
      max[a] = Math.max(max[a]!, p[a]! + r);
    }
  }
  return { min, max };
};

const corners = (b: Bounds): Vec3[] => {
  const out: Vec3[] = [];
  for (let i = 0; i < 8; i++) {
    out.push([i & 1 ? b.max[0] : b.min[0], i & 2 ? b.max[1] : b.min[1], i & 4 ? b.max[2] : b.min[2]]);
  }
  return out;
};

const joinBounds = (list: Bounds[]): Bounds => grow(list.flatMap((b) => [b.min, b.max]), 0);

const known = (f: Sdf): Bounds | undefined => boxes.get(f);

/** Keeps the box only when every input has one. */
const derive = (f: Sdf, from: Sdf[], make: (b: Bounds[]) => Bounds): Sdf => {
  const list = from.map(known);
  if (list.every((b): b is Bounds => !!b)) boxes.set(f, make(list));
  return f;
};

/** Rotation matrix (row major) turning local into model space: X, then Y, then Z axes, as three.js Euler "XYZ". */
export function rotation([rx, ry, rz]: Vec3): number[] {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  return [
    c * e, -c * f, d,
    a * f + b * e * d, a * e - b * f * d, -b * c,
    b * f - a * e * d, b * e + a * f * d, a * c,
  ];
}

const apply = (m: number[], p: Vec3): Vec3 => [
  m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2],
  m[3]! * p[0] + m[4]! * p[1] + m[5]! * p[2],
  m[6]! * p[0] + m[7]! * p[1] + m[8]! * p[2],
];

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Cubic smooth minimum: both shapes melt together over about `k`. Never larger than min(a, b). */
export function smin(a: number, b: number, k: number): number {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * h * k) / 6;
}

export const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

/** Points along a smooth curve through `points` (centripetal enough for our short, even spacing). */
export function curve(points: Vec3[], samples: number): Vec3[] {
  const n = points.length - 1;
  if (n < 1) return points.slice();
  const at = (i: number): Vec3 => points[Math.min(n, Math.max(0, i))]!;
  const out: Vec3[] = [];
  for (let s = 0; s <= samples; s++) {
    const u = (s / samples) * n, i = Math.min(n - 1, Math.floor(u)), t = u - i;
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    out.push([0, 1, 2].map((a) => 0.5 * (
      2 * p1[a]! + (p2[a]! - p0[a]!) * t +
      (2 * p0[a]! - 5 * p1[a]! + 4 * p2[a]! - p3[a]!) * t * t +
      (3 * p1[a]! - p0[a]! - 3 * p2[a]! + p3[a]!) * t * t * t
    )) as Vec3);
  }
  return out;
}

function sphere(c: Vec3, r: number): Sdf {
  return withBounds((x, y, z) => Math.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) - r, grow([c], r));
}

/** Ellipsoid with half axes `r`, turned by `rot` (radians, X then Y then Z). */
function ellipsoid(c: Vec3, r: Vec3, rot?: Vec3): Sdf {
  const m = rot && rotation(rot);
  const small = Math.min(...r);
  const f: Sdf = (px, py, pz) => {
    let x = px - c[0], y = py - c[1], z = pz - c[2];
    if (m) {
      const a = m[0]! * x + m[3]! * y + m[6]! * z, b = m[1]! * x + m[4]! * y + m[7]! * z;
      z = m[2]! * x + m[5]! * y + m[8]! * z;
      x = a;
      y = b;
    }
    x /= r[0];
    y /= r[1];
    z /= r[2];
    const k0 = Math.sqrt(x * x + y * y + z * z);
    const k1 = Math.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2);
    return k1 < 1e-6 ? -small : (k0 * (k0 - 1)) / k1;
  };
  const box: Vec3[] = corners({ min: [-r[0], -r[1], -r[2]], max: r }).map((p) => {
    const q = m ? apply(m, p) : p;
    return [q[0] + c[0], q[1] + c[1], q[2] + c[2]];
  });
  return withBounds(f, grow(box, 0));
}

/** A limb: a capsule whose radius goes from `ra` at `a` to `rb` at `b`. */
function roundCone(a: Vec3, b: Vec3, ra: number, rb: number): Sdf {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const l2 = dx * dx + dy * dy + dz * dz || 1e-9;
  return withBounds((x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = clamp01((px * dx + py * dy + pz * dz) / l2);
    return Math.sqrt((px - dx * t) ** 2 + (py - dy * t) ** 2 + (pz - dz * t) ** 2) - (ra + (rb - ra) * t);
  }, grow([a, b], Math.max(ra, rb)));
}

/** Box with half sizes `half` (rounding included) and rounded edges. */
function roundBox(c: Vec3, half: Vec3, round: number, rot?: Vec3): Sdf {
  const m = rot && rotation(rot);
  const hx = half[0] - round, hy = half[1] - round, hz = half[2] - round;
  const f: Sdf = (px, py, pz) => {
    let x = px - c[0], y = py - c[1], z = pz - c[2];
    if (m) {
      const a = m[0]! * x + m[3]! * y + m[6]! * z, b = m[1]! * x + m[4]! * y + m[7]! * z;
      z = m[2]! * x + m[5]! * y + m[8]! * z;
      x = a;
      y = b;
    }
    const qx = Math.abs(x) - hx, qy = Math.abs(y) - hy, qz = Math.abs(z) - hz;
    const ax = Math.max(qx, 0), ay = Math.max(qy, 0), az = Math.max(qz, 0);
    return Math.sqrt(ax * ax + ay * ay + az * az) + Math.min(Math.max(qx, qy, qz), 0) - round;
  };
  const box: Vec3[] = corners({ min: [-half[0], -half[1], -half[2]], max: half }).map((p) => {
    const q = m ? apply(m, p) : p;
    return [q[0] + c[0], q[1] + c[1], q[2] + c[2]];
  });
  return withBounds(f, grow(box, 0));
}

/** Flat round plate around `normal`: `radius` wide, `half` its half thickness, edges fully rounded. */
function disc(c: Vec3, normal: Vec3, radius: number, half: number): Sdf {
  const l = Math.hypot(...normal);
  const nx = normal[0] / l, ny = normal[1] / l, nz = normal[2] / l;
  return withBounds((x, y, z) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    const h = px * nx + py * ny + pz * nz;
    const r = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - h * h));
    const out = Math.max(0, r - (radius - half));
    return Math.sqrt(out * out + h * h) - half;
  }, grow([c], radius));
}

/** Radius along a tube: one number, one per control point, or a function of 0..1. */
export type TubeRadius = number | number[] | ((t: number) => number);

/** Tube along a smooth curve through `points`. */
function tube(points: Vec3[], radius: TubeRadius, samples = Math.max(8, (points.length - 1) * 8)): Sdf {
  const line = curve(points, samples);
  const radii = line.map((_, i) => {
    const t = i / samples;
    if (typeof radius === "number") return radius;
    if (typeof radius === "function") return radius(t);
    const u = t * (radius.length - 1), k = Math.min(radius.length - 2, Math.floor(u));
    return radius[k]! + (radius[k + 1]! - radius[k]!) * (u - k);
  });
  return withBounds((x, y, z) => {
    let best = Infinity;
    for (let i = 0; i < samples; i++) {
      const a = line[i]!, b = line[i + 1]!;
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const t = clamp01((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1e-9));
      const d = Math.sqrt((px - dx * t) ** 2 + (py - dy * t) ** 2 + (pz - dz * t) ** 2) - (radii[i]! + (radii[i + 1]! - radii[i]!) * t);
      if (d < best) best = d;
    }
    return best;
  }, grow(line, Math.max(...radii)));
}

export interface SheetShape {
  /** Where the sheet is attached. */
  at: Vec3;
  /** Turns the sheet: it grows along its own +y, is wide along x and thin along z. */
  rot?: Vec3;
  length: number;
  /** Half width at 0 (attached end) to 1 (tip). */
  width: (t: number) => number;
  /** Half thickness. Two and a half grid steps in total is the thinnest that survives (docs/design/3d.md §7.1). */
  half: number;
  /** How far the tip bends towards +z, and how far the sides do (cup). */
  bend?: number; cup?: number;
}

/** Leaf, petal, fin or wing: a thin sheet with a free outline, bent and cupped. */
function sheet(s: SheetShape): Sdf {
  const m = rotation(s.rot ?? [0, 0, 0]);
  const bend = s.bend ?? 0, cup = s.cup ?? 0;
  let widest = 0;
  for (let i = 0; i <= 40; i++) widest = Math.max(widest, s.width(i / 40));
  const f: Sdf = (px, py, pz) => {
    const x0 = px - s.at[0], y0 = py - s.at[1], z0 = pz - s.at[2];
    const x = m[0]! * x0 + m[3]! * y0 + m[6]! * z0;
    const y = m[1]! * x0 + m[4]! * y0 + m[7]! * z0;
    let z = m[2]! * x0 + m[5]! * y0 + m[8]! * z0;
    const t = clamp01(y / s.length);
    z -= bend * t * t + cup * (x / widest) ** 2;
    // Thinner where it narrows to a point, or the point would end in a knob.
    const w = s.width(t), half = t > 0.5 ? Math.min(s.half, Math.max(s.half * 0.42, w * 0.8)) : s.half;
    const dx = Math.max(0, Math.abs(x) - Math.max(0, w - half));
    const dy = Math.max(0, y > s.length ? y - s.length : -y);
    return (Math.sqrt(dx * dx + dy * dy + z * z) - half) * 0.8;
  };
  const deep = s.half + Math.abs(bend) + Math.abs(cup);
  const box = corners({ min: [-widest - s.half, -s.half, -deep], max: [widest + s.half, s.length + s.half, deep] })
    .map((p): Vec3 => {
      const q = apply(m, p);
      return [q[0] + s.at[0], q[1] + s.at[1], q[2] + s.at[2]];
    });
  return withBounds(f, grow(box, 0));
}

/** Tongue of flame: fat near `base`, pointed at `tip`, its middle pushed sideways by `lean`; `taper` above 1 draws the point out long and thin. */
function flame(base: Vec3, tip: Vec3, radius: number, lean: Vec3 = [0, 0, 0], taper = 0.85): Sdf {
  const mid = (t: number, k: number): Vec3 => [0, 1, 2].map((a) => base[a]! + (tip[a]! - base[a]!) * t + lean[a]! * k) as Vec3;
  return tube([base, mid(0.33, 0.9), mid(0.68, 0.8), tip], (t) => {
    // Rises to full width at a quarter of the way, then thins out to a point.
    const up = 0.62 + 0.38 * Math.sin(Math.min(1, t / 0.28) * Math.PI / 2);
    const down = t < 0.28 ? 1 : Math.pow(1 - (t - 0.28) / 0.72, taper);
    return Math.max(0.004, radius * up * down);
  }, 24);
}

/** Straight cone or stub with flat ends and slightly rounded edges: thorns, crystals, horns. */
function cone(a: Vec3, b: Vec3, ra: number, rb: number, round = 0.006): Sdf {
  const r1 = Math.max(0, ra - round), r2 = Math.max(0, rb - round);
  const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2];
  const l = Math.hypot(ax, ay, az) || 1e-9;
  const nx = ax / l, ny = ay / l, nz = az / l;
  const half = Math.max(1e-6, l / 2 - round);
  const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, cz = (a[2] + b[2]) / 2;
  const k2x = r2 - r1, k2y = 2 * half, k22 = k2x * k2x + k2y * k2y;
  return withBounds((x, y, z) => {
    const px = x - cx, py = y - cy, pz = z - cz;
    const h = px * nx + py * ny + pz * nz;
    const r = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - h * h));
    const ca0 = r - Math.min(r, h < 0 ? r1 : r2), ca1 = Math.abs(h) - half;
    const t = clamp01(((r2 - r) * k2x + (half - h) * k2y) / k22);
    const cb0 = r - r2 + k2x * t, cb1 = h - half + k2y * t;
    const s = cb0 < 0 && ca1 < 0 ? -1 : 1;
    return s * Math.sqrt(Math.min(ca0 * ca0 + ca1 * ca1, cb0 * cb0 + cb1 * cb1)) - round;
  }, grow([a, b], Math.max(ra, rb)));
}

export const prim = { sphere, ellipsoid, roundCone, roundBox, disc, tube, sheet, flame, cone };

/** Plain union: a crease stays where the shapes meet. */
function union(...list: Sdf[]): Sdf {
  return derive((x, y, z) => {
    let d = Infinity;
    for (const f of list) d = Math.min(d, f(x, y, z));
    return d;
  }, list, joinBounds);
}

/** Union that melts the shapes into each other over `k`. */
function smoothUnion(k: number, ...list: Sdf[]): Sdf {
  return derive((x, y, z) => {
    let d = list[0]!(x, y, z);
    for (let i = 1; i < list.length; i++) d = smin(d, list[i]!(x, y, z), k);
    return d;
  }, list, (b) => {
    const box = joinBounds(b);
    return grow([box.min, box.max], k / 6);
  });
}

/** `a` with `b` carved out, the rim rounded over `k`. */
function smoothSubtract(a: Sdf, b: Sdf, k: number): Sdf {
  return derive((x, y, z) => smax(a(x, y, z), -b(x, y, z), k), [a], (box) => box[0]!);
}

/** The shape on the +x side, repeated on the other side. */
function mirrorX(f: Sdf): Sdf {
  return derive((x, y, z) => f(Math.abs(x), y, z), [f], ([b]) => {
    const w = Math.max(Math.abs(b!.min[0]), Math.abs(b!.max[0]));
    return { min: [-w, b!.min[1], b!.min[2]], max: [w, b!.max[1], b!.max[2]] };
  });
}

function translate(f: Sdf, by: Vec3): Sdf {
  return derive((x, y, z) => f(x - by[0], y - by[1], z - by[2]), [f], ([b]) => ({
    min: [b!.min[0] + by[0], b!.min[1] + by[1], b!.min[2] + by[2]],
    max: [b!.max[0] + by[0], b!.max[1] + by[1], b!.max[2] + by[2]],
  }));
}

/** Turns the shape by `rot` (radians) around `pivot`. */
function rotate(f: Sdf, rot: Vec3, pivot: Vec3 = [0, 0, 0]): Sdf {
  const m = rotation(rot);
  return derive((px, py, pz) => {
    const x = px - pivot[0], y = py - pivot[1], z = pz - pivot[2];
    return f(
      m[0]! * x + m[3]! * y + m[6]! * z + pivot[0],
      m[1]! * x + m[4]! * y + m[7]! * z + pivot[1],
      m[2]! * x + m[5]! * y + m[8]! * z + pivot[2],
    );
  }, [f], ([b]) => grow(corners(b!).map((p): Vec3 => {
    const q = apply(m, [p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]]);
    return [q[0] + pivot[0], q[1] + pivot[1], q[2] + pivot[2]];
  }), 0));
}

/** Scales the shape around `pivot`, one factor or one per axis (uneven factors give a safe under-estimate). */
function scale(f: Sdf, by: number | Vec3, pivot: Vec3 = [0, 0, 0]): Sdf {
  const s: Vec3 = typeof by === "number" ? [by, by, by] : by;
  const small = Math.min(...s);
  return derive((x, y, z) => f(
    (x - pivot[0]) / s[0] + pivot[0], (y - pivot[1]) / s[1] + pivot[1], (z - pivot[2]) / s[2] + pivot[2],
  ) * small, [f], ([b]) => grow(corners(b!).map((p): Vec3 => [
    (p[0] - pivot[0]) * s[0] + pivot[0], (p[1] - pivot[1]) * s[1] + pivot[1], (p[2] - pivot[2]) * s[2] + pivot[2],
  ]), 0));
}

const hash = (x: number, y: number, z: number, seed: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(seed + 1, 974634777);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
};

/** Smooth noise from -1 to 1, the same for the same seed. */
export function noise3(x: number, y: number, z: number, seed = 0): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  const plane = (k: number): number => mix(
    mix(hash(ix, iy, k, seed), hash(ix + 1, iy, k, seed), u),
    mix(hash(ix, iy + 1, k, seed), hash(ix + 1, iy + 1, k, seed), u), v);
  return mix(plane(iz), plane(iz + 1), w) * 2 - 1;
}

/** Uneven surface: stone, moss, fur. `frequency` is bumps per unit; keep `amplitude` ≤ 0.012 on creatures. */
function noise(f: Sdf, amplitude: number, frequency: number, seed = 0): Sdf {
  return derive((x, y, z) => {
    const d = f(x, y, z);
    // Far from the surface the bumps do not matter: skip the costly part.
    if (d > amplitude * 6) return d - amplitude;
    return d + amplitude * noise3(x * frequency, y * frequency, z * frequency, seed);
  }, [f], ([b]) => grow([b!.min, b!.max], amplitude));
}

export const op = { union, smoothUnion, smoothSubtract, mirrorX, translate, rotate, scale, noise };
