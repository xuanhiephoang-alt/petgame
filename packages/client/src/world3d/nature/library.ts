import { BufferAttribute, BufferGeometry, CylinderGeometry, type InterleavedBufferAttribute, Matrix4, type Mesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { ball, clay } from "../actors/clayShapes.ts";

/** One line of assets/models/nature/index.json, written by `npm run models:nature`. */
export interface NatureEntry {
  kind: "round" | "pine" | "palm" | "cactus" | "bush" | "rock" | "berries";
  /** Units, at scale 1. */
  height: number;
}

export interface NatureModel extends NatureEntry {
  /** The detailed and the light geometry. */
  lods: [BufferGeometry, BufferGeometry];
  /** Half width (units), at scale 1. */
  radius: number;
}

/** What a chopped tree leaves behind. */
export const STUMP = "Stump";

/** Loads the trees, bushes and rocks, and rejects when they cannot be had: the world is not played with unseen obstacles. */
export async function loadNature(base = `${import.meta.env.BASE_URL}assets/models/nature/`): Promise<Map<string, NatureModel>> {
  const get = async (file: string): Promise<Response> => {
    const res = await fetch(base + file);
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
    return res;
  };
  const [index, data] = await Promise.all([
    get("index.json").then((r) => r.json() as Promise<Record<string, NatureEntry>>),
    get("nature.glb").then((r) => r.arrayBuffer()),
  ]);
  return parseNature(data, index);
}

export async function parseNature(data: ArrayBuffer, index: Record<string, NatureEntry>): Promise<Map<string, NatureModel>> {
  await MeshoptDecoder.ready;
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, "");
  scene.updateMatrixWorld(true);
  const models = new Map<string, NatureModel>();
  for (const [name, entry] of Object.entries(index)) {
    const [near, far] = [0, 1].map((lod) => {
      const mesh = scene.getObjectByName(`${name}_lod${lod}`) as Mesh | undefined;
      if (!mesh) throw new Error(`nature.glb has no ${name}_lod${lod}`);
      const g = plain(mesh.geometry, mesh.matrixWorld);
      mesh.geometry.dispose();
      // uv.x says how much a leaf it is; moss on a stone neither sways nor stays green in the frost.
      if (entry.kind === "rock") for (let i = 0; i < g.attributes.uv.count; i++) (g.attributes.uv as BufferAttribute).setX(i, 0);
      return g;
    });
    models.set(name, model(entry, near, far));
  }
  const stump = stumpShape();
  models.set(STUMP, model({ kind: "bush", height: 0.42 }, stump, stump));
  return models;
}

function model(entry: NatureEntry, near: BufferGeometry, far: BufferGeometry): NatureModel {
  near.computeBoundingBox();
  const { min, max } = near.boundingBox!;
  return { kind: entry.kind, height: entry.height, lods: [near, far], radius: (max.x - min.x + max.z - min.z) / 4 };
}

/** The file is packed, every model its own way; here all become the same plain floats, as they share one buffer. */
function plain(from: BufferGeometry, matrix: Matrix4): BufferGeometry {
  const to = new BufferGeometry(), count = from.attributes.position.count;
  for (const [name, size] of [["position", 3], ["normal", 3], ["color", 3], ["uv", 2]] as const) {
    const source = from.attributes[name] as BufferAttribute | InterleavedBufferAttribute | undefined, values = new Float32Array(count * size);
    if (source) for (let i = 0; i < count; i++) for (let c = 0; c < size; c++) values[i * size + c] = source.getComponent(i, c);
    to.setAttribute(name, new BufferAttribute(values, size));
  }
  const index = from.index ? Array.from({ length: from.index.count }, (_, i) => from.index!.getX(i)) : Array.from({ length: count }, (_, i) => i);
  to.setIndex(index);
  return to.applyMatrix4(matrix);
}

function stumpShape(): BufferGeometry {
  const lumps = clay([
    { shape: new CylinderGeometry(0.27, 0.36, 0.36, 14), color: "#7a5231", at: [0, 0.18, 0] },
    { shape: new CylinderGeometry(0.255, 0.26, 0.05, 14), color: "#e2b981", low: "#c99a63", at: [0, 0.375, 0] },
    { shape: new CylinderGeometry(0.13, 0.13, 0.02, 12), color: "#c4905a", at: [0, 0.405, 0] },
    ...[0.4, 2.3, 4.5].map((a) => ({ shape: ball(8), color: "#6b472b", at: [Math.sin(a) * 0.33, 0.06, Math.cos(a) * 0.33] as const, size: [0.3, 0.2, 0.3] as const })),
  ]);
  const g = plain(lumps, new Matrix4());
  lumps.dispose();
  return g;
}
