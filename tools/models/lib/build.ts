import { lay, sweep, type Extra } from "./details.ts";
import { compose, extract } from "./mesh.ts";
import { cutAlong, occlusion, toLinear } from "./paint.ts";
import type { Vec3 } from "./sdf.ts";
import { simplify } from "./simplify.ts";
import { skinWeights } from "./skin.ts";
import type { Bone, BuiltMesh, Layer, ModelSpec, Part } from "./types.ts";

interface Fine { layer: Layer; mesh: Required<Pick<BuiltMesh, "positions" | "normals" | "colors" | "indices">> & Omit<BuiltMesh, "layer" | "lod"> }

/** The full detail mesh of a layer: extracted, cut along its colour borders, painted, shaded and skinned. */
function sculpt(layer: Layer, spec: ModelSpec, solid: Part[]): Fine {
  const surface = compose(layer.parts);
  const raw = cutAlong(extract(layer.parts, spec.step), layer.edges ?? [], surface, spec.step);
  const count = raw.positions.length / 3;
  const colors = new Float32Array(count * 3), uvs = layer.surface ? new Float32Array(count * 2) : undefined;
  const strength = layer.name === "clay" ? (spec.ao ?? 1) : 0;
  const around = compose(solid);
  for (let i = 0; i < count; i++) {
    const p: Vec3 = [raw.positions[i * 3]!, raw.positions[i * 3 + 1]!, raw.positions[i * 3 + 2]!];
    const n: Vec3 = [raw.normals[i * 3]!, raw.normals[i * 3 + 1]!, raw.normals[i * 3 + 2]!];
    const q: Vec3 = [p[0] + raw.nudge[i * 3]!, p[1] + raw.nudge[i * 3 + 1]!, p[2] + raw.nudge[i * 3 + 2]!];
    const c = layer.color(q, n);
    // At most 45 % darker. Red falls slowest, so shadows stay warm instead of turning grey.
    const open = strength ? 1 - 0.45 * strength * occlusion(around, p, n) : 1;
    colors[i * 3] = toLinear(c[0]) * open ** 0.85;
    colors[i * 3 + 1] = toLinear(c[1]) * open ** 1.1;
    colors[i * 3 + 2] = toLinear(c[2]) * open;
    if (uvs) uvs.set(layer.surface!(q, n), i * 2);
  }
  if (layer.normal) {
    for (let i = 0; i < count * 3; i += 3) raw.normals.set(layer.normal([raw.positions[i]!, raw.positions[i + 1]!, raw.positions[i + 2]!]), i);
  }
  const skin = spec.skeleton && skinWeights(raw, layer.parts, spec.skeleton);
  return { layer, mesh: { positions: raw.positions, normals: raw.normals, colors, uvs, ...skin, indices: raw.indices } };
}

/** Keeps the vertices the indices use and merges copies that ended up the same. */
function weld(m: Fine["mesh"], indices: Uint32Array): Fine["mesh"] {
  const seen = new Map<string, number>(), order: number[] = [];
  const out = new Uint32Array(indices.length);
  const map = new Int32Array(m.positions.length / 3).fill(-1);
  indices.forEach((i, t) => {
    if (map[i]! < 0) {
      const key = `${m.positions[i * 3]},${m.positions[i * 3 + 1]},${m.positions[i * 3 + 2]}|${Math.round(m.colors[i * 3]! * 400)},${Math.round(m.colors[i * 3 + 1]! * 400)},${Math.round(m.colors[i * 3 + 2]! * 400)}|${m.uvs ? `${Math.round(m.uvs[i * 2]! * 50)},${Math.round(m.uvs[i * 2 + 1]! * 50)}` : ""}`;
      const found = seen.get(key);
      if (found === undefined) {
        seen.set(key, order.length);
        map[i] = order.length;
        order.push(i);
      } else map[i] = found;
    }
    out[t] = map[i]!;
  });
  const pick = <T extends Float32Array | Uint8Array>(a: T, size: number): T => {
    const to = new (a.constructor as new (n: number) => T)(order.length * size);
    order.forEach((i, n) => {
      for (let c = 0; c < size; c++) to[n * size + c] = a[i * size + c]!;
    });
    return to;
  };
  return {
    positions: pick(m.positions, 3), normals: pick(m.normals, 3), colors: pick(m.colors, 3), indices: out,
    ...(m.uvs && { uvs: pick(m.uvs, 2) }), ...(m.joints && { joints: pick(m.joints, 4) }), ...(m.weights && { weights: pick(m.weights, 4) }),
  };
}

/** Joins directly built pieces to a mesh. */
function attach(base: Fine["mesh"] | undefined, extras: Extra[], parts: Part[], bones: Bone[] | undefined, uvs: boolean): Fine["mesh"] {
  const meshes = [
    ...(base ? [base] : []),
    ...extras.map((e): Fine["mesh"] => {
      const mesh = {
        positions: new Float32Array(e.positions), normals: new Float32Array(e.normals), colors: new Float32Array(e.colors),
        uvs: new Float32Array(e.uvs), indices: new Uint32Array(e.indices),
      };
      if (!bones) return mesh;
      if (e.bone === undefined) return { ...mesh, ...skinWeights(mesh, parts, bones) };
      const at = bones.findIndex((b) => b.name === e.bone), count = e.positions.length / 3;
      if (at < 0) throw new Error(`Unknown bone ${e.bone}`);
      const joints = new Uint8Array(count * 4), weights = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        joints[i * 4] = at;
        weights[i * 4] = 1;
      }
      return { ...mesh, joints, weights };
    }),
  ];
  const total = meshes.reduce((n, m) => n + m.positions.length / 3, 0);
  const join = (size: number, get: (m: Fine["mesh"]) => Float32Array | undefined): Float32Array => {
    const out = new Float32Array(total * size);
    let at = 0;
    for (const m of meshes) {
      const a = get(m);
      if (a) out.set(a, at);
      at += (m.positions.length / 3) * size;
    }
    return out;
  };
  const indices: number[] = [], joints = new Uint8Array(total * 4);
  let start = 0;
  for (const m of meshes) {
    for (const i of m.indices) indices.push(i + start);
    if (m.joints) joints.set(m.joints, start * 4);
    start += m.positions.length / 3;
  }
  return {
    positions: join(3, (m) => m.positions), normals: join(3, (m) => m.normals), colors: join(3, (m) => m.colors),
    ...(uvs && { uvs: join(2, (m) => m.uvs) }),
    ...(bones && { joints, weights: join(4, (m) => m.weights) }),
    indices: new Uint32Array(indices),
  };
}

/** Builds every layer of a model at both levels of detail. The same spec always gives the same numbers. */
export async function buildModel(spec: ModelSpec): Promise<BuiltMesh[]> {
  const clay = spec.layers.find((l) => l.name === "clay");
  const solid = clay?.parts ?? [];
  const skin = compose(solid);
  const fine = spec.layers.map((layer) => sculpt(layer, spec, layer.name === "clay" ? layer.parts : solid));
  const out: BuiltMesh[] = [];
  for (const lod of [0, 1] as const) {
    const budget = lod ? spec.tris.lod1 : spec.tris.lod0;
    // The coarse body cuts corners: its eyes stand a little prouder, or the skin would show through them.
    const eyes = (spec.eyes ?? []).map((e) => lay(skin, lod ? { ...e, lift: (e.lift ?? 0) + 0.008 } : e, lod, true));
    const extras = fine.map(({ layer }) => {
      const surface = compose(layer.parts);
      const shown = <T extends { near?: boolean }>(list: T[] | undefined): T[] => (list ?? []).filter((d) => !lod || !d.near);
      return [...shown(layer.strokes).map((s) => sweep(surface, s, lod)), ...shown(layer.patches).map((p) => lay(surface, p, lod, false))];
    });
    const spent = [eyes, ...extras].flat().reduce((n, e) => n + e.indices.length / 3, 0);
    // The square root keeps small layers from starving next to a big body.
    const shares = fine.map((f) => Math.sqrt(f.mesh.indices.length) * (f.layer.detail ?? 1));
    const all = shares.reduce((a, b) => a + b, 0);
    for (const [i, { layer, mesh }] of fine.entries()) {
      const target = fine.length === 1 ? budget - spent : ((budget - spent) * shares[i]!) / all;
      const small = weld(mesh, await simplify(mesh, Math.max(20, target), spec.step * (lod ? 5 : 2.2)));
      out.push({ layer: layer.name, lod, ...attach(small, extras[i]!, layer.parts, spec.skeleton, !!mesh.uvs) });
    }
    if (eyes.length) out.push({ layer: "eyes", lod, ...attach(undefined, eyes, solid, spec.skeleton, true) });
  }
  return out;
}

/** Lowest and highest point of the detailed meshes. */
export function heightOf(meshes: BuiltMesh[]): { min: number; max: number } {
  let min = Infinity, max = -Infinity;
  for (const m of meshes) {
    if (m.lod) continue;
    for (let i = 1; i < m.positions.length; i += 3) {
      min = Math.min(min, m.positions[i]!);
      max = Math.max(max, m.positions[i]!);
    }
  }
  return { min, max };
}
