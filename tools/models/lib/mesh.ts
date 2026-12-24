import { smax, smin, type Sdf, type Vec3 } from "./sdf.ts";
import type { Part } from "./types.ts";

export interface RawMesh { positions: Float32Array; normals: Float32Array; indices: Uint32Array }

/** Cells per side of the blocks that are skipped when the surface is far away. */
const BLOCK = 6;

const reach = (p: Part): number => (p.blend ?? 0) + 0.02;

const near = (p: Part, x: number, y: number, z: number, r: number): boolean => {
  const { min, max } = p.bounds;
  return x + r > min[0] && x - r < max[0] && y + r > min[1] && y - r < max[1] && z + r > min[2] && z - r < max[2];
};

/** The parts joined in order. */
export function compose(parts: Part[]): Sdf {
  const list = parts.map((p) => ({ f: p.sdf, k: p.blend ?? 0, carve: !!p.carve }));
  return (x, y, z) => {
    let d = 9;
    for (const { f, k, carve } of list) d = carve ? smax(d, -f(x, y, z), k) : smin(d, f(x, y, z), k);
    return d;
  };
}

export function gradient(f: Sdf, x: number, y: number, z: number, e: number, out: Vec3): Vec3 {
  const gx = f(x + e, y, z) - f(x - e, y, z);
  const gy = f(x, y + e, z) - f(x, y - e, z);
  const gz = f(x, y, z + e) - f(x, y, z - e);
  const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
  out[0] = gx / l;
  out[1] = gy / l;
  out[2] = gz / l;
  return out;
}

/**
 * Surface nets: one vertex per grid cell the surface passes through, then
 * moved onto the real surface. Smooth and evenly spaced, unlike marching cubes.
 */
export function extract(parts: Part[], step: number): RawMesh {
  const full = compose(parts);
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) {
    if (p.carve) continue;
    for (let a = 0; a < 3; a++) {
      if (!Number.isFinite(p.bounds.min[a]!) || !Number.isFinite(p.bounds.max[a]!)) throw new Error(`Part ${p.name} has no finite bounds`);
      const pad = (p.blend ?? 0) / 6 + step * 3;
      // The grid starts on a multiple of the step, so that x = 0 is always a grid plane and both halves match.
      min[a] = Math.min(min[a]!, Math.floor((p.bounds.min[a]! - pad) / step) * step);
      max[a] = Math.max(max[a]!, p.bounds.max[a]! + pad);
    }
  }
  const nx = Math.ceil((max[0] - min[0]) / step) + 1, ny = Math.ceil((max[1] - min[1]) / step) + 1, nz = Math.ceil((max[2] - min[2]) / step) + 1;
  const values = new Float32Array(nx * ny * nz).fill(9);
  const active: number[] = [];
  const half = (BLOCK / 2) * step;
  for (let k = 0; k < nz; k += BLOCK) {
    for (let j = 0; j < ny; j += BLOCK) {
      for (let i = 0; i < nx; i += BLOCK) {
        const cx = min[0] + i * step + half, cy = min[1] + j * step + half, cz = min[2] + k * step + half;
        const local = parts.filter((p) => near(p, cx, cy, cz, half + reach(p)));
        if (!local.some((p) => !p.carve)) continue;
        const f = compose(local);
        const middle = f(cx, cy, cz);
        const skip = Math.abs(middle) > BLOCK * step * 1.7;
        if (!skip) active.push(i, j, k);
        for (let c = k; c < Math.min(nz, k + BLOCK); c++) {
          for (let b = j; b < Math.min(ny, j + BLOCK); b++) {
            for (let a = i; a < Math.min(nx, i + BLOCK); a++) {
              values[(c * ny + b) * nx + a] = skip ? middle : f(min[0] + a * step, min[1] + b * step, min[2] + c * step);
            }
          }
        }
      }
    }
  }

  const ids = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [], index: number[] = [];
  const at = (i: number, j: number, k: number): number => values[(k * ny + j) * nx + i]!;
  const corner = new Float64Array(8);
  const edges = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let inside = 0;
        for (let q = 0; q < 8; q++) {
          corner[q] = at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2));
          if (corner[q]! < 0) inside++;
        }
        if (inside === 0 || inside === 8) continue;
        let n = 0, sx = 0, sy = 0, sz = 0;
        for (let e = 0; e < 24; e += 2) {
          const a = edges[e]!, b = edges[e + 1]!;
          const va = corner[a]!, vb = corner[b]!;
          if ((va < 0) === (vb < 0)) continue;
          const t = va / (va - vb);
          sx += (a & 1) + ((b & 1) - (a & 1)) * t;
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          n++;
        }
        ids[(k * ny + j) * nx + i] = pos.length / 3;
        pos.push(min[0] + (i + sx / n) * step, min[1] + (j + sy / n) * step, min[2] + (k + sz / n) * step);
      }
    }
  }
  const id = (i: number, j: number, k: number): number => ids[(k * ny + j) * nx + i]!;
  const dist = (a: number, b: number): number => (pos[a * 3]! - pos[b * 3]!) ** 2 + (pos[a * 3 + 1]! - pos[b * 3 + 1]!) ** 2 + (pos[a * 3 + 2]! - pos[b * 3 + 2]!) ** 2;
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (!flip) [b, d] = [d, b];
    // The shorter diagonal folds less.
    if (dist(a, c) <= dist(b, d)) index.push(a, b, c, a, c, d);
    else index.push(a, b, d, b, c, d);
  };
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const s = at(i, j, k) < 0;
        if (s !== at(i + 1, j, k) < 0) quad(id(i, j - 1, k - 1), id(i, j, k - 1), id(i, j, k), id(i, j - 1, k), s);
        if (s !== at(i, j + 1, k) < 0) quad(id(i - 1, j, k - 1), id(i - 1, j, k), id(i, j, k), id(i, j, k - 1), s);
        if (s !== at(i, j, k + 1) < 0) quad(id(i - 1, j - 1, k), id(i, j - 1, k), id(i, j, k), id(i - 1, j, k), s);
      }
    }
  }
  const positions = new Float32Array(pos);
  const normals = new Float32Array(pos.length);
  settle(full, positions, normals, step);
  return { positions, normals, indices: new Uint32Array(index) };
}

/** Moves every vertex onto the zero surface (Newton steps) and reads its normal there. */
export function settle(f: Sdf, positions: Float32Array, normals: Float32Array, step: number): void {
  const g: Vec3 = [0, 0, 0], e = step * 0.5;
  for (let q = 0; q < positions.length; q += 3) {
    let x = positions[q]!, y = positions[q + 1]!, z = positions[q + 2]!;
    for (let r = 0; r < 3; r++) {
      gradient(f, x, y, z, e, g);
      const d = Math.max(-step, Math.min(step, f(x, y, z) * 0.95));
      x -= g[0] * d;
      y -= g[1] * d;
      z -= g[2] * d;
    }
    gradient(f, x, y, z, e, g);
    positions.set([x, y, z], q);
    normals.set(g, q);
  }
}
