import type { Sdf } from "./sdf.ts";
import type { RawMesh } from "./mesh.ts";
import type { Bone, Part } from "./types.ts";

export interface Skin { joints: Uint8Array; weights: Float32Array }

/** Bones further apart than this in the skeleton never share a vertex: an ear never pulls the chest it hangs beside. */
const MAX_HOPS = 2;
/** Rounds of spreading the weights over the mesh; each round reaches about one grid step further. */
const SPREAD = 14;

/** Steps between every two bones along the skeleton. */
export function boneHops(bones: Bone[]): number[][] {
  const n = bones.length;
  const hops = bones.map((_, i) => bones.map((__, j) => (i === j ? 0 : Infinity)));
  bones.forEach((b, i) => {
    if (b.parent === undefined) return;
    const p = bones.findIndex((o) => o.name === b.parent);
    if (p < 0) throw new Error(`Bone ${b.name} has an unknown parent ${b.parent}`);
    hops[i]![p] = hops[p]![i] = 1;
  });
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    hops[i]![j] = Math.min(hops[i]![j]!, hops[i]![k]! + hops[k]![j]!);
  }
  return hops;
}

/**
 * Bone weights: `exp(-distance / tau)` to the parts of each bone, then spread
 * over the mesh itself. Spreading along the surface, not through the air, gives
 * soft joints without gluing neighbours that only happen to be close.
 */
export function skinWeights(mesh: RawMesh, parts: Part[], bones: Bone[]): Skin {
  const count = mesh.positions.length / 3, n = bones.length;
  const index = new Map(bones.map((b, i) => [b.name, i]));
  const hops = boneHops(bones);
  const solid = parts.filter((p) => !p.carve && !p.lying).map((p) => {
    const bone = index.get(p.bone ?? bones[0]!.name);
    if (bone === undefined) throw new Error(`Part ${p.name} hangs on an unknown bone ${p.bone}`);
    return { f: p.sdf as Sdf, bone, tau: p.tau ?? 0.035, rigid: !!p.rigid, grip: p.grip ?? 0, order: p.blend ?? 0 };
  });
  let w: Float32Array = new Float32Array(count * n);
  const locked = new Uint8Array(count);
  const dist = new Float64Array(n), tau = new Float64Array(n);
  for (let v = 0; v < count; v++) {
    const x = mesh.positions[v * 3]!, y = mesh.positions[v * 3 + 1]!, z = mesh.positions[v * 3 + 2]!;
    dist.fill(Infinity);
    let best = Infinity, main = 0, rigid = false;
    for (const p of solid) {
      const d = p.f(x, y, z);
      if (d < dist[p.bone]!) {
        dist[p.bone] = d;
        tau[p.bone] = p.tau;
      }
      if (d < best) {
        best = d;
        main = p.bone;
        rigid = p.rigid;
      }
    }
    for (const p of solid) {
      if (y >= p.grip || p.f(x, y, z) > 0.01) continue;
      main = p.bone;
      rigid = true;
    }
    if (rigid) {
      w[v * n + main] = 1;
      locked[v] = 1;
      continue;
    }
    let sum = 0;
    for (let b = 0; b < n; b++) {
      if (dist[b] === Infinity || hops[main]![b]! > MAX_HOPS) continue;
      const far = hops[main]![b]! === MAX_HOPS ? 0.35 : 1;
      const k = far * Math.exp(-Math.max(0, dist[b]! - best) / tau[b]!);
      w[v * n + b] = k;
      sum += k;
    }
    for (let b = 0; b < n; b++) w[v * n + b]! /= sum;
  }
  w = spread(mesh, w, n, locked);
  const joints = new Uint8Array(count * 4), weights = new Float32Array(count * 4);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let v = 0; v < count; v++) {
    const row = w.subarray(v * n, v * n + n);
    const top = order.slice().sort((a, b) => row[b]! - row[a]! || a - b).slice(0, 4);
    let sum = 0;
    for (const b of top) sum += row[b]!;
    top.forEach((b, i) => {
      const share = row[b]! / sum;
      joints[v * 4 + i] = share > 0 ? b : 0;
      weights[v * 4 + i] = share;
    });
  }
  return { joints, weights };
}

function spread(mesh: RawMesh, start: Float32Array, n: number, locked: Uint8Array): Float32Array {
  const count = start.length / n;
  // Copies along colour borders share a position: they must move together.
  const twin = new Int32Array(count), seen = new Map<string, number>();
  for (let v = 0; v < count; v++) {
    const key = `${mesh.positions[v * 3]},${mesh.positions[v * 3 + 1]},${mesh.positions[v * 3 + 2]}`;
    const first = seen.get(key);
    if (first === undefined) seen.set(key, v);
    twin[v] = first ?? v;
  }
  let now = start;
  for (let r = 0; r < SPREAD; r++) {
    const next = new Float32Array(now.length), total = new Float32Array(count);
    for (let t = 0; t < mesh.indices.length; t += 3) {
      for (let c = 0; c < 3; c++) {
        const a = twin[mesh.indices[t + c]!]!, b = twin[mesh.indices[t + ((c + 1) % 3)]!]!;
        for (let k = 0; k < n; k++) {
          next[a * n + k]! += now[b * n + k]!;
          next[b * n + k]! += now[a * n + k]!;
        }
        total[a]!++;
        total[b]!++;
      }
    }
    for (let v = 0; v < count; v++) {
      const a = twin[v]!;
      for (let k = 0; k < n; k++) {
        next[v * n + k] = locked[a] || !total[a] ? now[a * n + k]! : a === v ? now[v * n + k]! * 0.4 + (next[v * n + k]! / total[a]!) * 0.6 : next[a * n + k]!;
      }
    }
    now = next;
  }
  return now;
}
