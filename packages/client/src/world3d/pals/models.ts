import { Vector3, type BufferGeometry, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { EyeLook } from "../look/index.ts";
import { hullOf, type Hull } from "./hull.ts";
import type { Joint } from "./skel.ts";

/** One line of assets/models/pals/index.json, written by `npm run models`. */
export interface PalEntry {
  file: string;
  plan: string;
  bones: string[];
  tris: [number, number];
  bytes: number;
  /** Half width on the ground when one unit tall. */
  radius: number;
  eye: EyeLook;
}

export const LAYERS = ["clay", "glow", "eyes", "glass"] as const;
export type LayerName = (typeof LAYERS)[number];

/** A loaded pal, shared by every one of its kind. */
export interface PalModel {
  entry: PalEntry;
  joints: Joint[];
  /** Geometry of each layer at both levels of detail. */
  layers: Partial<Record<LayerName, [BufferGeometry, BufferGeometry]>>;
  /** What the body rests on when it falls over. */
  hull: Hull;
}

/** Reads a pal out of its GLB; throws when a piece is missing. */
export async function parsePal(data: ArrayBuffer, entry: PalEntry): Promise<PalModel> {
  await MeshoptDecoder.ready;
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, "");
  const layers: PalModel["layers"] = {};
  let joints: Joint[] | undefined;
  gltf.scene.updateMatrixWorld(true);
  for (const name of LAYERS) {
    const levels = [0, 1].map((lod) => gltf.scene.getObjectByName(`${name}_lod${lod}`) as SkinnedMesh | undefined);
    if (!levels[0]) continue;
    layers[name] = [levels[0].geometry, (levels[1] ?? levels[0]).geometry];
    if (joints) continue;
    const bones = levels[0].skeleton.bones;
    joints = bones.map((b): Joint => ({ name: b.name, parent: bones.indexOf(b.parent as (typeof bones)[number]), at: b.getWorldPosition(new Vector3()) }));
  }
  if (!layers.clay || !joints) throw new Error(`${entry.file} has no clay_lod0 with a skeleton`);
  const missing = entry.bones.filter((b) => !joints.some((j) => j.name === b));
  if (missing.length) throw new Error(`${entry.file} lacks the bones ${missing.join(", ")}`);
  return { entry, joints, layers, hull: hullOf(layers.clay[1], joints.map((j) => j.name)) };
}
