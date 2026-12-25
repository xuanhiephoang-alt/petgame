import type { Sdf, Vec3 } from "./sdf.ts";
import { gradient, type RawMesh } from "./mesh.ts";

/** Mesh whose colour borders run along its edges. `nudge` moves a point to its own side of the borders it lies on. */
export interface CutMesh extends RawMesh { nudge: Float32Array }

/** How far the colour of a border vertex is read from the border. */
const NUDGE = 0.0016;

/**
 * Cuts the triangles along the zero line of every border and doubles the
 * vertices there, one copy per side. Vertex colours then change abruptly
 * instead of bleeding over a triangle.
 */
export function cutAlong(mesh: RawMesh, borders: Sdf[], surface: Sdf, step: number): CutMesh {
  let pos = Array.from(mesh.positions), nor = Array.from(mesh.normals), nudge: number[] = new Array(pos.length).fill(0);
  let tris = Array.from(mesh.indices);
  const g: Vec3 = [0, 0, 0], s: Vec3 = [0, 0, 0];
  const drop = (x: number, y: number, z: number): Vec3 => {
    // Back onto the surface after a move along it.
    gradient(surface, x, y, z, step * 0.5, s);
    const d = Math.max(-step, Math.min(step, surface(x, y, z)));
    return [x - s[0] * d, y - s[1] * d, z - s[2] * d];
  };
  for (const border of borders) {
    const count = pos.length / 3;
    const value = new Float64Array(count);
    /** Direction along the surface in which the border value grows (into `out`); returns how steeply. */
    const slope = (x: number, y: number, z: number, n: Vec3, out: Vec3): number => {
      const e = step * 0.3;
      const gx = (border(x + e, y, z) - border(x - e, y, z)) / (2 * e);
      const gy = (border(x, y + e, z) - border(x, y - e, z)) / (2 * e);
      const gz = (border(x, y, z + e) - border(x, y, z - e)) / (2 * e);
      const along = gx * n[0] + gy * n[1] + gz * n[2];
      out[0] = gx - n[0] * along;
      out[1] = gy - n[1] * along;
      out[2] = gz - n[2] * along;
      return Math.sqrt(out[0] ** 2 + out[1] ** 2 + out[2] ** 2);
    };
    const normal = (i: number): Vec3 => [nor[i * 3]!, nor[i * 3 + 1]!, nor[i * 3 + 2]!];
    // Vertices close to the border move onto it, which avoids needle triangles.
    for (let i = 0; i < count; i++) {
      let x = pos[i * 3]!, y = pos[i * 3 + 1]!, z = pos[i * 3 + 2]!;
      const v = border(x, y, z);
      value[i] = v;
      if (Math.abs(v) > step * 2) continue;
      const l = slope(x, y, z, normal(i), g);
      // A copy on an earlier border must stay with its twin.
      const pinned = nudge[i * 3] !== 0 || nudge[i * 3 + 1] !== 0 || nudge[i * 3 + 2] !== 0;
      if (pinned || l < 0.05 || Math.abs(v) / l > step * 0.33) {
        if (v === 0) value[i] = 1e-9;
        continue;
      }
      const m = v / (l * l);
      [x, y, z] = drop(x - g[0] * m, y - g[1] * m, z - g[2] * m);
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      gradient(surface, x, y, z, step * 0.5, s);
      nor[i * 3] = s[0];
      nor[i * 3 + 1] = s[1];
      nor[i * 3 + 2] = s[2];
      value[i] = 0;
    }
    const cuts = new Map<number, number>();
    const zero: boolean[] = [];
    for (let i = 0; i < count; i++) zero.push(value[i] === 0);
    const cut = (a: number, b: number): number => {
      // Always from the inner end: both copies of an edge on an earlier border then get exactly the same point.
      const lo = value[a]! < 0 ? a : b, hi = lo === a ? b : a, key = lo * 4194304 + hi;
      const found = cuts.get(key);
      if (found !== undefined) return found;
      const va = value[lo]!, vb = value[hi]!;
      let t = va / (va - vb);
      const mid = (u: number): Vec3 => [0, 1, 2].map((c) => pos[lo * 3 + c]! + (pos[hi * 3 + c]! - pos[lo * 3 + c]!) * u) as Vec3;
      // One secant step: the border is rarely linear over a triangle.
      const vm = border(...mid(t));
      t = Math.max(0.02, Math.min(0.98, (vm < 0) === (va < 0) ? t + (1 - t) * (vm / (vm - vb || 1)) : t * (va / (va - vm || 1))));
      const p = drop(...mid(t));
      const id = pos.length / 3;
      pos.push(...p);
      gradient(surface, ...p, step * 0.5, s);
      nor.push(...s);
      // On both borders when the whole edge lies on an earlier one.
      for (let c = 0; c < 3; c++) nudge.push((nudge[lo * 3 + c]! + nudge[hi * 3 + c]!) / 2);
      zero.push(true);
      cuts.set(key, id);
      return id;
    };
    const next: number[] = [];
    const side: number[] = [];
    const sign = (i: number): number => (zero[i] ? 0 : value[i]! < 0 ? -1 : 1);
    const add = (a: number, b: number, c: number, on: number): void => {
      if (a === b || b === c || a === c) return;
      next.push(a, b, c);
      side.push(on);
    };
    for (let t = 0; t < tris.length; t += 3) {
      const v = [tris[t]!, tris[t + 1]!, tris[t + 2]!];
      const k = v.map(sign);
      if (!k.includes(-1) || !k.includes(1)) {
        const on = k.find((q) => q !== 0);
        // All three on the border: the middle decides.
        add(v[0]!, v[1]!, v[2]!, on ?? (border(
          (pos[v[0]! * 3]! + pos[v[1]! * 3]! + pos[v[2]! * 3]!) / 3,
          (pos[v[0]! * 3 + 1]! + pos[v[1]! * 3 + 1]! + pos[v[2]! * 3 + 1]!) / 3,
          (pos[v[0]! * 3 + 2]! + pos[v[1]! * 3 + 2]! + pos[v[2]! * 3 + 2]!) / 3) < 0 ? -1 : 1));
        continue;
      }
      const flat = k.indexOf(0);
      if (flat >= 0) {
        const a = v[flat]!, b = v[(flat + 1) % 3]!, c = v[(flat + 2) % 3]!, m = cut(b, c);
        add(a, b, m, sign(b));
        add(a, m, c, sign(c));
        continue;
      }
      // One vertex alone on its side.
      const alone = k.findIndex((q, i) => q !== k[(i + 1) % 3] && q !== k[(i + 2) % 3]);
      const a = v[alone]!, b = v[(alone + 1) % 3]!, c = v[(alone + 2) % 3]!;
      const ab = cut(a, b), ac = cut(a, c);
      add(a, ab, ac, sign(a));
      add(ab, b, c, sign(b));
      add(ab, c, ac, sign(b));
    }
    // One copy of each border vertex per side.
    const copies = new Map<number, number>();
    const pos2: number[] = pos.slice(), nor2: number[] = nor.slice(), nudge2: number[] = nudge.slice();
    for (let t = 0; t < next.length; t++) {
      const i = next[t]!;
      if (!zero[i]) continue;
      const on = side[Math.floor(t / 3)]!;
      const key = i * 2 + (on > 0 ? 1 : 0);
      let copy = copies.get(key);
      if (copy === undefined) {
        copy = pos2.length / 3;
        const x = pos[i * 3]!, y = pos[i * 3 + 1]!, z = pos[i * 3 + 2]!;
        pos2.push(x, y, z);
        nor2.push(nor[i * 3]!, nor[i * 3 + 1]!, nor[i * 3 + 2]!);
        const l = slope(x, y, z, normal(i), g) || 1;
        for (let c = 0; c < 3; c++) nudge2.push(nudge[i * 3 + c]! + (g[c]! / l) * on * NUDGE);
        copies.set(key, copy);
      }
      next[t] = copy;
    }
    pos = pos2;
    nor = nor2;
    nudge = nudge2;
    tris = next;
  }
  return compact({ positions: new Float32Array(pos), normals: new Float32Array(nor), nudge: new Float32Array(nudge), indices: new Uint32Array(tris) });
}

function compact(m: CutMesh): CutMesh {
  const map = new Int32Array(m.positions.length / 3).fill(-1);
  const order: number[] = [];
  const indices = m.indices.map((i) => {
    if (map[i]! < 0) {
      map[i] = order.length;
      order.push(i);
    }
    return map[i]!;
  });
  const pick = (a: Float32Array): Float32Array => {
    const out = new Float32Array(order.length * 3);
    order.forEach((i, n) => out.set(a.subarray(i * 3, i * 3 + 3), n * 3));
    return out;
  };
  return { positions: pick(m.positions), normals: pick(m.normals), nudge: pick(m.nudge), indices };
}

export const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** Contact shadow at a surface point, 0 (open) to 1: how much of the space just above it is filled. */
export function occlusion(f: Sdf, p: Vec3, n: Vec3): number {
  let sum = 0, weight = 1;
  for (const s of [0.02, 0.05, 0.1, 0.16]) {
    sum += (weight * Math.max(0, s - f(p[0] + n[0] * s, p[1] + n[1] * s, p[2] + n[2] * s))) / s;
    weight *= 0.7;
  }
  return Math.min(1, sum / 1.7);
}

const toSrgb = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** Light that reaches the visible half of a creature at noon, on average, by channel: the sun is warm. */
const NOON: Vec3 = [0.82, 0.9, 0.84];

/**
 * The vertex colour that looks like `color` in the noon light of the game.
 * Undoes the average light and the tone mapping, which takes up to 0.04 off
 * every channel and would push deep colours towards garish ones.
 */
export function seen(color: string): Vec3 {
  const want = hex(color).map(toLinear), low = Math.min(...want);
  const off = low < 0.04 ? Math.sqrt(low / 6.25) - low : 0.04;
  const c = want.map((v, i) => (v + off) / NOON[i]!), top = Math.max(1, ...c);
  // Nothing reflects more than all light: a colour brighter than that keeps its hue by getting a little darker.
  return c.map((v) => toSrgb(Math.min(1, v / Math.sqrt(top)))) as Vec3;
}

/** The same as `#rrggbb`, for colours the client mixes itself. */
export function seenHex(color: string): string {
  return `#${seen(color).map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")}`;
}

/** `#rrggbb` as sRGB 0..1. */
export function hex(color: string): Vec3 {
  return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255) as Vec3;
}

export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function smoothstep(a: number, b: number, v: number): number {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Skin further than this from a shape is never its own, whoever else is near. */
const REACH = 0.035;

/** Border around `shape` where it meets the `others`: negative on it, where it is the nearest one. */
export function region(shape: Sdf, ...others: Sdf[]): Sdf {
  return (x, y, z) => {
    let d = Infinity;
    for (const f of others) d = Math.min(d, f(x, y, z));
    const own = shape(x, y, z);
    return Math.max(own - d, own - REACH);
  };
}

export type Paint = Vec3 | ((p: Vec3, n: Vec3) => Vec3);

/** One coat of paint: inside `where` (negative) the colour replaces what is below. */
export interface Coat {
  where: Sdf;
  paint: Paint;
  /** Width over which it fades out; 0 (default) is a sharp border. */
  soft?: number;
  /** How much it covers, 0..1 (default 1). */
  cover?: number;
}

/** A base colour with coats on top, as the `color` and `edges` of a layer. */
export function coats(base: Paint, list: Coat[]): { color: (p: Vec3, n: Vec3) => Vec3; edges: Sdf[] } {
  const read = (paint: Paint, p: Vec3, n: Vec3): Vec3 => (typeof paint === "function" ? paint(p, n) : paint);
  return {
    color: (p, n) => {
      let c = read(base, p, n);
      for (const coat of list) {
        const d = coat.where(p[0], p[1], p[2]);
        const soft = coat.soft ?? 0;
        const a = (soft > 0 ? 1 - smoothstep(-soft, soft, d) : d < 0 ? 1 : 0) * (coat.cover ?? 1);
        if (a > 0) c = mix(c, read(coat.paint, p, n), a);
      }
      return c;
    },
    edges: list.filter((c) => !c.soft).map((c) => c.where),
  };
}
