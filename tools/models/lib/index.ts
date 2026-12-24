/**
 * Toolkit that builds the 3D models of the game out of distance functions
 * (docs/design/3d.md §7). Runs in Node only: `npm run models`, `npm run models:nature`.
 *
 *   const trunk = part("trunk", prim.roundCone([0, 0, 0], [0, 1, 0], 0.1, 0.07));
 *   const crown = part("crown", op.noise(prim.sphere([0, 1.3, 0], 0.5), 0.03, 9), { blend: 0.05 });
 *   const spec = { name: "Tree", step: 0.02, tris: { lod0: 1200, lod1: 320 }, layers: [{ name: "clay", parts: [trunk, crown],
 *     ...coats(hex("#4a9a42"), [{ where: trunk.sdf, paint: hex("#8a5a3a") }]) }] };
 *   await writeGlb("trees.glb", [{ name: "Tree", meshes: await buildModel(spec) }]);
 */
import { boundsOf, type Sdf } from "./sdf.ts";
import type { Part } from "./types.ts";

export { boundsOf, curve, noise3, op, prim, smax, smin, withBounds } from "./sdf.ts";
export type { Bounds, Sdf, SheetShape, TubeRadius, Vec3 } from "./sdf.ts";
export { compose } from "./mesh.ts";
export { coats, hex, mix, region, seen, seenHex, smoothstep } from "./paint.ts";
export type { Coat, Paint } from "./paint.ts";
export type { Bone, BuiltMesh, Layer, ModelSpec, Part, Patch, Stroke } from "./types.ts";
export { buildModel, heightOf } from "./build.ts";
export { glbIO, writeGlb } from "./glb.ts";
export type { GlbModel } from "./glb.ts";

/** A part with its bounds worked out from the shape. */
export function part(name: string, sdf: Sdf, more: Partial<Omit<Part, "name" | "sdf">> = {}): Part {
  return { name, sdf, bounds: more.bounds ?? boundsOf(sdf), ...more };
}

/** The same part on both sides: `sdf` describes the left one (+x); name and bone get "L" and "R" (at the `*` of the bone name when it has one: "leg*1" gives "legL1"). */
export function pair(name: string, sdf: Sdf, more: Partial<Omit<Part, "name" | "sdf">> = {}): [Part, Part] {
  const b = more.bounds ?? boundsOf(sdf);
  const side = (bone: string | undefined, s: "L" | "R"): string | undefined => bone && (bone.includes("*") ? bone.replace("*", s) : `${bone}${s}`);
  return [
    { ...more, name: `${name}L`, bone: side(more.bone, "L"), sdf, bounds: b },
    { ...more, name: `${name}R`, bone: side(more.bone, "R"), sdf: (x, y, z) => sdf(-x, y, z), bounds: { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } },
  ];
}
