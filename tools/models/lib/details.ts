import { curve, type Sdf, type Vec3 } from "./sdf.ts";
import { gradient } from "./mesh.ts";
import { hex, toLinear } from "./paint.ts";
import type { Patch, Stroke } from "./types.ts";

/** Triangles built directly instead of from the grid, ready to be added to a layer. */
export interface Extra {
  positions: number[]; normals: number[]; colors: number[]; uvs: number[]; indices: number[];
  /** Bone of all its vertices, or undefined to skin it like the surface. */
  bone?: string;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const add = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const EPS = 0.004;

/** Nearest surface point, following the slope of the distance. */
export function drop(f: Sdf, p: Vec3): { p: Vec3; n: Vec3 } {
  const n: Vec3 = [0, 0, 0];
  let q = p;
  for (let i = 0; i < 12; i++) {
    gradient(f, ...q, EPS, n);
    q = add(q, n, -f(...q) * 0.9);
  }
  gradient(f, ...q, EPS, n);
  return { p: q, n: [n[0], n[1], n[2]] };
}

/** Sweeps a stroke over the surface. `lod` 1 makes a coarser one. */
export function sweep(f: Sdf, s: Stroke, lod: 0 | 1): Extra {
  const length = s.points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - s.points[i]![0], p[1] - s.points[i]![1], p[2] - s.points[i]![2]), 0);
  const steps = Math.max(3, Math.min(lod ? 5 : 14, Math.round(length / (lod ? 0.03 : 0.012))));
  const sides = lod ? 3 : 5;
  const taper = s.taper ?? 0.35, lift = s.lift ?? 0.35;
  const line = curve(s.points, steps).map((p) => drop(f, p));
  const out: Extra = { positions: [], normals: [], colors: [], uvs: [], indices: [], bone: s.bone };
  const color = s.color.map(toLinear);
  const push = (p: Vec3, n: Vec3): number => {
    out.positions.push(...p);
    out.normals.push(...n);
    out.colors.push(...color);
    out.uvs.push(...(s.surface ?? [0, 0]));
    return out.positions.length / 3 - 1;
  };
  const rings: number[][] = [];
  line.forEach(({ p, n }, i) => {
    const t = i / steps;
    const a = line[Math.max(0, i - 1)]!.p, b = line[Math.min(steps, i + 1)]!.p;
    const ahead = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const across = unit(cross(ahead, n)), up = unit(cross(across, ahead));
    const r = s.radius * (taper + (1 - taper) * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 4)));
    const middle = add(p, n, s.radius * lift);
    const ring: number[] = [];
    for (let k = 0; k < sides; k++) {
      const angle = (k / sides) * Math.PI * 2;
      const d = add([across[0] * Math.cos(angle), across[1] * Math.cos(angle), across[2] * Math.cos(angle)], up, Math.sin(angle));
      ring.push(push(add(middle, d, r), d));
    }
    rings.push(ring);
  });
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < sides; k++) {
      const a = rings[i]![k]!, b = rings[i]![(k + 1) % sides]!, c = rings[i + 1]![k]!, d = rings[i + 1]![(k + 1) % sides]!;
      out.indices.push(a, b, c, b, d, c);
    }
  }
  // Rounded ends: one point a little further out.
  for (const [ring, sign, at] of [[rings[0]!, -1, 0], [rings[steps]!, 1, steps]] as const) {
    const { p, n } = line[at]!;
    const other = line[at === 0 ? 1 : steps - 1]!.p;
    const out2 = unit([p[0] - other[0], p[1] - other[1], p[2] - other[2]]);
    const tip = push(add(add(p, n, s.radius * lift), out2, s.radius * taper * 0.8), out2);
    for (let k = 0; k < sides; k++) {
      const a = ring[k]!, b = ring[(k + 1) % sides]!;
      if (sign > 0) out.indices.push(a, b, tip);
      else out.indices.push(b, a, tip);
    }
  }
  return fixWinding(out);
}

/** Lays a patch on the surface. `uv` runs from -1 to 1 over it; red is 1 on the creature's left. */
export function lay(f: Sdf, s: Patch, lod: 0 | 1, eye: boolean): Extra {
  const spot = drop(f, s.at);
  const n = unit(s.facing ?? spot.n);
  let right = unit(cross([0, 1, 0], n)), up = cross(n, right);
  if (s.tilt) {
    const c = Math.cos(s.tilt), k = Math.sin(s.tilt);
    const r: Vec3 = [right[0] * c + up[0] * k, right[1] * c + up[1] * k, right[2] * c + up[2] * k];
    up = [up[0] * c - right[0] * k, up[1] * c - right[1] * k, up[2] * c - right[2] * k];
    right = r;
  }
  const bulge = s.bulge ?? 0.01, lift = s.lift ?? 0;
  const fine = { rings: s.rings ?? 5, segments: s.segments ?? 30 };
  // From far away a spot is a flat disc; only the eyes keep their dome.
  const rings = lod ? (eye ? 2 : 1) : fine.rings, segments = lod ? Math.min(eye ? 14 : 9, Math.ceil(fine.segments * 0.6)) : fine.segments;
  const out: Extra = { positions: [], normals: [], colors: [], uvs: [], indices: [], bone: s.bone };
  /** Surface height below the patch plane at (u, v), then raised to a dome whose rim dips just under the skin. */
  const point = (u: number, v: number, r: number): Vec3 => {
    const base = add(add(spot.p, right, u * s.size[0]), up, v * s.size[1]);
    let q = add(base, n, 0.08);
    for (let i = 0; i < 40; i++) {
      const d = f(...q);
      if (d < 1e-5) break;
      q = add(q, n, -d * 0.9);
      if (dot([q[0] - base[0], q[1] - base[1], q[2] - base[2]], n) < -0.2) break;
    }
    const height = bulge * Math.sqrt(Math.max(0, 1 - r * r)) + lift - 0.0015 * Math.max(0, r * 4 - 3);
    return add(q, n, height);
  };
  const place = (r: number, angle: number): { u: number; v: number } => {
    const k = r * (s.outline?.(angle) ?? 1);
    return { u: k * Math.cos(angle), v: k * Math.sin(angle) };
  };
  const push = (r: number, angle: number): number => {
    const { u, v } = place(r, angle);
    const p = point(u, v, r);
    const e = 0.03, ro = Math.min(0.985, r);
    const at = (du: number, dv: number): Vec3 => {
      const c = place(ro, angle);
      return point(c.u + du, c.v + dv, Math.min(1, Math.hypot(ro * Math.cos(angle) + du, ro * Math.sin(angle) + dv)));
    };
    const a = at(e, 0), b = at(-e, 0), c = at(0, e), d = at(0, -e);
    let normal = unit(cross([a[0] - b[0], a[1] - b[1], a[2] - b[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]]));
    if (dot(normal, n) < 0) normal = [-normal[0], -normal[1], -normal[2]];
    out.positions.push(...p);
    out.normals.push(...normal);
    const color = eye ? [s.at[0] > 0 ? 1 : 0, 0, 0] : (s.color?.(u, v) ?? hex("#000000")).map(toLinear);
    out.colors.push(...color);
    out.uvs.push(...(eye ? [u, v] : (s.surface ?? [0, 0])));
    return out.positions.length / 3 - 1;
  };
  const middle = push(0, 0);
  let last: number[] = [];
  for (let i = 1; i <= rings; i++) {
    // Rings crowd towards the rim, where the dome curves most.
    const r = Math.sin((i / rings) * Math.PI / 2);
    const ring = Array.from({ length: segments }, (_, k) => push(r, (k / segments) * Math.PI * 2));
    for (let k = 0; k < segments; k++) {
      const a = ring[k]!, b = ring[(k + 1) % segments]!;
      if (i === 1) out.indices.push(middle, a, b);
      else out.indices.push(last[k]!, a, b, last[k]!, b, last[(k + 1) % segments]!);
    }
    last = ring;
  }
  return fixWinding(out);
}

/** Turns every triangle so that it faces the way its normals do. */
function fixWinding(e: Extra): Extra {
  const at = (a: number[], i: number): Vec3 => [a[i * 3]!, a[i * 3 + 1]!, a[i * 3 + 2]!];
  for (let t = 0; t < e.indices.length; t += 3) {
    const [i, j, k] = [e.indices[t]!, e.indices[t + 1]!, e.indices[t + 2]!];
    const p = at(e.positions, i), q = at(e.positions, j), r = at(e.positions, k);
    const face = cross([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [r[0] - p[0], r[1] - p[1], r[2] - p[2]]);
    const n = at(e.normals, i), m = at(e.normals, j), o = at(e.normals, k);
    if (dot(face, [n[0] + m[0] + o[0], n[1] + m[1] + o[1], n[2] + m[2] + o[2]]) < 0) {
      e.indices[t + 1] = k;
      e.indices[t + 2] = j;
    }
  }
  return e;
}
