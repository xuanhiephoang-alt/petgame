import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Document, NodeIO, type Accessor } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import type { Bone, BuiltMesh } from "./types.ts";

export interface GlbModel { name: string; meshes: BuiltMesh[]; skeleton?: Bone[] }

/**
 * Bits kept, tried by eye and by size: more only cost bytes. Colours are
 * linear, where 8 bits would band in dark tones.
 */
const POSITION_BITS = 13, NORMAL_BITS = 9, COLOR_BITS = 10, UV_BITS = 11;

/** Node IO that reads and writes our files. */
export async function glbIO(): Promise<NodeIO> {
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  return new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
}

/** Reorders vertices for the vertex cache and for compression; drops the ones no triangle uses. */
function reorder(m: BuiltMesh): BuiltMesh {
  const indices = new Uint32Array(m.indices);
  // Rewrites `indices` in place, already pointing at the new places.
  const [remap, unique] = MeshoptEncoder.reorderMesh(indices, true, true);
  const move = <T extends Float32Array | Uint8Array>(from: T, size: number): T => {
    const to = new (from.constructor as new (n: number) => T)(unique * size);
    for (let i = 0; i < from.length / size; i++) {
      const at = remap[i]!;
      if (at >= unique) continue;
      for (let c = 0; c < size; c++) to[at * size + c] = from[i * size + c]!;
    }
    return to;
  };
  return {
    ...m,
    indices,
    positions: move(m.positions, 3), normals: move(m.normals, 3), colors: move(m.colors, 3),
    ...(m.uvs && { uvs: move(m.uvs, 2) }),
    ...(m.joints && { joints: move(m.joints, 4) }),
    ...(m.weights && { weights: move(m.weights, 4) }),
  };
}

/**
 * Fractions as 16 bit numbers with only the upper `bits` in use: the empty low
 * bits compress to nothing. The value read back is at most 0.4 % smaller.
 */
const packed = (values: Float32Array, bits: number, signed: boolean): Int16Array | Uint16Array => {
  const out = signed ? new Int16Array(values.length) : new Uint16Array(values.length);
  const steps = 2 ** (signed ? bits - 1 : bits) - 1, shift = 2 ** (16 - bits);
  values.forEach((v, i) => {
    out[i] = Math.round(Math.max(signed ? -1 : 0, Math.min(1, v)) * steps) * shift;
  });
  return out;
};

/** Weights as bytes that still add up to exactly 255. Fifteen steps are plenty for soft clay and compress far better. */
function packWeights(weights: Float32Array): Uint8Array {
  const out = new Uint8Array(weights.length);
  for (let v = 0; v < weights.length; v += 4) {
    let sum = 0, top = v;
    for (let i = v; i < v + 4; i++) {
      out[i] = Math.round(weights[i]! * 15) * 17;
      sum += out[i]!;
      if (out[i]! > out[top]!) top = i;
    }
    out[top]! += 255 - sum;
  }
  return out;
}

/**
 * Writes models to one compressed GLB and returns its size in bytes.
 *
 * Node and mesh names: `<layer>_lod<n>` for a model with a skeleton (one per
 * file); without one `<model>_lod<n>`, and `<model>_<layer>_lod<n>` for its
 * layers other than "clay". Materials are named after the layer.
 *
 * Positions are 16 bit fractions of the model's reach. When that is more than 1
 * unit the node carries the scale, so instanced models must multiply the node's
 * matrix into each instance.
 */
export async function writeGlb(file: string, models: GlbModel[]): Promise<number> {
  const io = await glbIO();
  const doc = new Document();
  doc.getRoot().getAsset().generator = "petgame tools/models";
  const buffer = doc.createBuffer();
  const scene = doc.createScene("scene");
  const accessor = (type: "SCALAR" | "VEC2" | "VEC3" | "VEC4" | "MAT4", array: Float32Array | Int16Array | Uint16Array | Uint32Array | Uint8Array, normalized = false): Accessor =>
    doc.createAccessor().setType(type).setArray(array as never).setNormalized(normalized).setBuffer(buffer);
  const materials = new Map<string, ReturnType<Document["createMaterial"]>>();
  for (const model of models) {
    let skin: ReturnType<Document["createSkin"]> | undefined;
    if (model.skeleton) {
      skin = doc.createSkin(model.name);
      const nodes = new Map<string, ReturnType<Document["createNode"]>>();
      const inverse = new Float32Array(model.skeleton.length * 16);
      model.skeleton.forEach((b, i) => {
        const parent = b.parent === undefined ? undefined : model.skeleton!.find((o) => o.name === b.parent);
        const from = parent?.at ?? [0, 0, 0];
        const node = doc.createNode(b.name).setTranslation([0, 1, 2].map((a) => Math.round((b.at[a]! - from[a]!) * 1e5) / 1e5) as [number, number, number]);
        if (parent) nodes.get(parent.name)!.addChild(node);
        else scene.addChild(node);
        nodes.set(b.name, node);
        skin!.addJoint(node);
        for (let d = 0; d < 4; d++) inverse[i * 16 + d * 5] = 1;
        for (let a = 0; a < 3; a++) inverse[i * 16 + 12 + a] = -b.at[a]!;
      });
      skin.setInverseBindMatrices(accessor("MAT4", inverse));
      skin.setSkeleton(nodes.get(model.skeleton[0]!.name)!);
    }
    let reach = 0;
    for (const m of model.meshes) for (const v of m.positions) reach = Math.max(reach, Math.abs(v));
    if (!Number.isFinite(reach)) throw new Error(`${model.name}: a vertex is not a number`);
    if (skin && reach > 1) throw new Error(`${model.name}: reaches ${reach.toFixed(2)}, but a model with a skeleton must stay within 1 unit of its origin`);
    const size = reach > 1 ? Math.ceil(reach * 4) / 4 : 1;
    for (const built of model.meshes) {
      const m = reorder(built);
      const name = model.skeleton ? `${m.layer}_lod${m.lod}` : `${model.name}${m.layer === "clay" ? "" : `_${m.layer}`}_lod${m.lod}`;
      if (!materials.has(m.layer)) materials.set(m.layer, doc.createMaterial(m.layer));
      const count = m.positions.length / 3;
      const primitive = doc.createPrimitive()
        .setMaterial(materials.get(m.layer)!)
        .setIndices(accessor("SCALAR", count > 65535 ? m.indices : new Uint16Array(m.indices)))
        .setAttribute("POSITION", accessor("VEC3", packed(size === 1 ? m.positions : m.positions.map((v) => v / size), POSITION_BITS, true), true))
        .setAttribute("NORMAL", accessor("VEC3", packed(m.normals, NORMAL_BITS, true), true))
        .setAttribute("COLOR_0", accessor("VEC3", packed(m.colors, COLOR_BITS, false), true));
      if (m.uvs) primitive.setAttribute("TEXCOORD_0", accessor("VEC2", packed(m.uvs, UV_BITS, true), true));
      if (m.joints && m.weights) {
        primitive.setAttribute("JOINTS_0", accessor("VEC4", m.joints)).setAttribute("WEIGHTS_0", accessor("VEC4", packWeights(m.weights), true));
      }
      const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive));
      if (skin) node.setSkin(skin);
      if (size !== 1) node.setScale([size, size, size]);
      scene.addChild(node);
    }
  }
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const bytes = await io.writeBinary(doc);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
  return bytes.length;
}
