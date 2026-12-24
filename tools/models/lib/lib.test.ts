import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { boneHops, skinWeights } from "./skin.ts";
import { extract } from "./mesh.ts";
import { cutAlong } from "./paint.ts";
import { buildModel, coats, compose, glbIO, hex, op, pair, part, prim, smin, writeGlb, type Bone, type ModelSpec, type Sdf, type Vec3 } from "./index.ts";

/** Edges used by exactly two triangles, with positions as identity: colour borders double vertices on purpose. */
function closed(positions: Float32Array, indices: Uint32Array): boolean {
  const key = (i: number): string => `${positions[i * 3]},${positions[i * 3 + 1]},${positions[i * 3 + 2]}`;
  const edges = new Map<string, number>();
  for (let t = 0; t < indices.length; t += 3) {
    for (let c = 0; c < 3; c++) {
      const a = key(indices[t + c]!), b = key(indices[t + ((c + 1) % 3)]!);
      edges.set(`${a}|${b}`, (edges.get(`${a}|${b}`) ?? 0) + 1);
    }
  }
  for (const [e, n] of edges) {
    const [a, b] = e.split("|");
    if (edges.get(`${b}|${a}`) !== n) return false;
  }
  return edges.size > 0;
}

const near = (a: number, b: number, within: number): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(within);

describe("shapes", () => {
  it("keeps every shape inside its own bounds", () => {
    const shapes: Record<string, Sdf> = {
      sphere: prim.sphere([0.1, 0.2, 0], 0.3),
      ellipsoid: prim.ellipsoid([0, 0.1, 0], [0.1, 0.3, 0.2], [0.4, 0.8, 1.1]),
      roundCone: prim.roundCone([0, 0, 0], [0.2, 0.5, 0.1], 0.1, 0.04),
      roundBox: prim.roundBox([0, 0, 0], [0.2, 0.1, 0.3], 0.03, [0.3, 0.2, 0.7]),
      disc: prim.disc([0, 0, 0], [0, 1, 1], 0.3, 0.03),
      tube: prim.tube([[0, 0, 0], [0.2, 0.3, 0], [0, 0.5, 0.2]], [0.05, 0.03, 0.02]),
      sheet: prim.sheet({ at: [0, 0, 0], rot: [0.4, 0.3, 0.9], length: 0.4, width: (t) => 0.15 * Math.sin(Math.PI * (0.1 + 0.9 * t)), half: 0.02, bend: 0.1, cup: 0.05 }),
      flame: prim.flame([0, 0, 0], [0.1, 0.5, 0], 0.1, [0.05, 0, 0.05]),
      cone: prim.cone([0, 0, 0], [0.1, 0.5, 0.1], 0.1, 0.01),
      mirrored: op.mirrorX(prim.sphere([0.3, 0, 0], 0.1)),
      moved: op.translate(op.scale(op.rotate(prim.roundBox([0.1, 0, 0], [0.2, 0.1, 0.1], 0.02), [0.3, 0.4, 0.5]), [1, 2, 0.5]), [0.3, 0.1, 0]),
      noisy: op.noise(prim.sphere([0, 0, 0], 0.2), 0.012, 12, 3),
      melted: op.smoothUnion(0.1, prim.sphere([0, 0, 0], 0.2), prim.sphere([0.25, 0, 0], 0.15)),
      carved: op.smoothSubtract(prim.sphere([0, 0, 0], 0.2), prim.sphere([0.2, 0, 0], 0.1), 0.02),
    };
    for (const [name, f] of Object.entries(shapes)) {
      const { bounds } = part(name, f);
      let inside = 0;
      for (let x = -1; x <= 1; x += 0.04) for (let y = -1; y <= 1.4; y += 0.04) for (let z = -1; z <= 1; z += 0.04) {
        if (f(x, y, z) > -0.001) continue;
        inside++;
        const p: Vec3 = [x, y, z];
        for (let a = 0; a < 3; a++) {
          expect(p[a]!, name).toBeGreaterThanOrEqual(bounds.min[a]! - 1e-6);
          expect(p[a]!, name).toBeLessThanOrEqual(bounds.max[a]! + 1e-6);
        }
      }
      expect(inside, name).toBeGreaterThan(5);
    }
  });

  it("melts shapes outwards only, and leaves them alone past the blend distance", () => {
    for (let a = -0.2; a <= 0.2; a += 0.01) {
      for (let b = -0.2; b <= 0.2; b += 0.01) {
        const m = smin(a, b, 0.1);
        expect(m).toBeLessThanOrEqual(Math.min(a, b) + 1e-12);
        expect(m).toBeGreaterThanOrEqual(Math.min(a, b) - 0.1 / 6 - 1e-12);
        if (Math.abs(a - b) >= 0.1) near(m, Math.min(a, b), 1e-9);
      }
    }
  });

  it("refuses a hand written shape without bounds", () => {
    expect(() => part("ball", (x, y, z) => Math.hypot(x, y, z) - 1)).toThrow(/bounds/);
  });
});

describe("extract", () => {
  const ball = part("ball", prim.sphere([0, 0, 0], 1));

  it("turns a sphere into a closed mesh on the sphere, with normals pointing out", () => {
    const m = extract([ball], 0.05);
    expect(closed(m.positions, m.indices)).toBe(true);
    for (let i = 0; i < m.positions.length; i += 3) {
      const [x, y, z] = [m.positions[i]!, m.positions[i + 1]!, m.positions[i + 2]!];
      near(Math.hypot(x, y, z), 1, 0.01);
      expect(x * m.normals[i]! + y * m.normals[i + 1]! + z * m.normals[i + 2]!).toBeGreaterThan(0.99);
    }
    // Triangles face outwards too.
    let volume = 0;
    const at = (i: number): Vec3 => [m.positions[i * 3]!, m.positions[i * 3 + 1]!, m.positions[i * 3 + 2]!];
    for (let t = 0; t < m.indices.length; t += 3) {
      const [a, b, c] = [at(m.indices[t]!), at(m.indices[t + 1]!), at(m.indices[t + 2]!)];
      volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
    near(volume, (4 / 3) * Math.PI, 0.03);
  });

  it("carves one part out of the others", () => {
    const f = compose([ball, part("hole", prim.sphere([1, 0, 0], 0.4), { carve: true, blend: 0.02 })]);
    expect(f(0.9, 0, 0)).toBeGreaterThan(0);
    expect(f(-0.9, 0, 0)).toBeLessThan(0);
  });

  it("cuts the mesh along a colour border without opening it", () => {
    const border: Sdf = (x, y) => y - 0.3 - 0.1 * Math.sin(x * 6);
    const second: Sdf = (_x, _y, z) => z - 0.111;
    const raw = extract([ball], 0.05);
    const cut = cutAlong(raw, [border, second], ball.sdf, 0.05);
    expect(closed(cut.positions, cut.indices)).toBe(true);
    for (const f of [border, second]) {
      for (let t = 0; t < cut.indices.length; t += 3) {
        const values = [0, 1, 2].map((c) => {
          const i = cut.indices[t + c]! * 3;
          return f(cut.positions[i]! + cut.nudge[i]!, cut.positions[i + 1]! + cut.nudge[i + 1]!, cut.positions[i + 2]! + cut.nudge[i + 2]!);
        });
        // Every triangle lies on one side.
        expect(Math.min(...values) > -2e-3 || Math.max(...values) < 2e-3).toBe(true);
      }
    }
  });
});

const bones: Bone[] = [
  { name: "root", at: [0, 0, 0] },
  { name: "low", parent: "root", at: [0, 0, 0] },
  { name: "mid", parent: "low", at: [0, 0.4, 0] },
  { name: "high", parent: "mid", at: [0, 0.8, 0] },
  { name: "armL", parent: "high", at: [0.1, 0.8, 0] },
  { name: "armR", parent: "high", at: [-0.1, 0.8, 0] },
];
const limb = [
  part("a", prim.roundCone([0, 0, 0], [0, 0.4, 0], 0.1, 0.1), { bone: "low" }),
  part("b", prim.roundCone([0, 0.4, 0], [0, 0.8, 0], 0.1, 0.1), { bone: "mid", blend: 0.05 }),
  part("c", prim.sphere([0, 0.95, 0], 0.14), { bone: "high", blend: 0.05 }),
  ...pair("arm", prim.roundCone([0.12, 0.85, 0], [0.16, 0.1, 0], 0.03, 0.03), { bone: "arm", blend: 0.02 }),
];

describe("skinWeights", () => {
  it("adds up to one, on at most four bones", () => {
    const { joints, weights } = skinWeights(extract(limb, 0.02), limb, bones);
    expect(joints.length).toBe(weights.length);
    for (let v = 0; v < weights.length; v += 4) near(weights[v]! + weights[v + 1]! + weights[v + 2]! + weights[v + 3]!, 1, 1e-5);
  });

  it("never lets a hanging arm pull the leg next to it", () => {
    const mesh = extract(limb, 0.02);
    const { joints, weights } = skinWeights(mesh, limb, bones);
    for (let v = 0; v < mesh.positions.length / 3; v++) {
      if (mesh.positions[v * 3 + 1]! > 0.2 || Math.abs(mesh.positions[v * 3]!) > 0.09) continue;
      for (let k = 0; k < 4; k++) if (joints[v * 4 + k]! >= 4) expect(weights[v * 4 + k]!).toBeLessThan(0.01);
    }
  });

  it("counts steps along the skeleton", () => {
    expect(boneHops(bones)[4]).toEqual([4, 3, 2, 1, 0, 2]);
  });
});

describe("buildModel and writeGlb", () => {
  // A file with a skeleton must stay within one unit of its origin.
  const small = bones.map((b): Bone => ({ ...b, at: [b.at[0] * 0.8, b.at[1] * 0.8, b.at[2] * 0.8] }));
  const pieces = limb.map((p) => ({ ...p, sdf: op.scale(p.sdf, 0.8), bounds: { min: [-0.3, -0.2, -0.3] as Vec3, max: [0.3, 1, 0.3] as Vec3 } }));
  const spec: ModelSpec = {
    name: "limb", step: 0.02, tris: { lod0: 1600, lod1: 300 }, skeleton: small,
    layers: [
      { name: "clay", parts: pieces, ...coats(hex("#ef8946"), [{ where: (_x, y) => y - 0.5, paint: hex("#fadab2") }]), surface: () => [0.2, 0],
        strokes: [{ points: [[-0.05, 0.76, 0.11], [0, 0.74, 0.11], [0.05, 0.76, 0.11]], radius: 0.006, color: hex("#401010") }] },
      { name: "glow", parts: [part("spark", prim.sphere([0, 0.92, 0], 0.05), { bone: "high" })], color: () => [1, 0.8, 0.2] },
    ],
    eyes: [{ bone: "high", at: [0.04, 0.8, 0.1], size: [0.03, 0.04] }, { bone: "high", at: [-0.04, 0.8, 0.1], size: [0.03, 0.04] }],
  };

  it("meets the triangle budget and gives clean numbers", async () => {
    const meshes = await buildModel(spec);
    expect(meshes.map((m) => `${m.layer}${m.lod}`)).toEqual(["clay0", "glow0", "eyes0", "clay1", "glow1", "eyes1"]);
    for (const lod of [0, 1]) {
      const tris = meshes.filter((m) => m.lod === lod).reduce((n, m) => n + m.indices.length / 3, 0);
      expect(tris).toBeLessThanOrEqual((lod ? 300 : 1600) * 1.05);
      expect(tris).toBeGreaterThan((lod ? 300 : 1600) * 0.6);
    }
    for (const m of meshes) {
      for (const list of [m.positions, m.normals, m.colors, m.weights!]) expect(list.every(Number.isFinite)).toBe(true);
      for (const i of m.indices) expect(i).toBeLessThan(m.positions.length / 3);
      for (let i = 0; i < m.normals.length; i += 3) near(Math.hypot(m.normals[i]!, m.normals[i + 1]!, m.normals[i + 2]!), 1, 1e-3);
    }
  });

  it("keeps skin, bones, colours and names in the file, and repeats itself byte for byte", async () => {
    const dir = mkdtempSync(join(tmpdir(), "glb-"));
    const a = join(dir, "a.glb"), b = join(dir, "b.glb");
    const bytes = await writeGlb(a, [{ name: "limb", meshes: await buildModel(spec), skeleton: small }]);
    await writeGlb(b, [{ name: "limb", meshes: await buildModel(spec), skeleton: small }]);
    expect(readFileSync(a).equals(readFileSync(b))).toBe(true);
    expect(bytes).toBe(readFileSync(a).length);
    const doc = await (await glbIO()).read(a);
    expect(doc.getRoot().listMeshes().map((m) => m.getName())).toEqual(["clay_lod0", "glow_lod0", "eyes_lod0", "clay_lod1", "glow_lod1", "eyes_lod1"]);
    expect(doc.getRoot().listSkins()[0]!.listJoints().map((j) => j.getName())).toEqual(bones.map((o) => o.name));
    const primitive = doc.getRoot().listMeshes()[0]!.listPrimitives()[0]!;
    expect(primitive.listSemantics().sort()).toEqual(["COLOR_0", "JOINTS_0", "NORMAL", "POSITION", "TEXCOORD_0", "WEIGHTS_0"]);
    expect(primitive.getMaterial()!.getName()).toBe("clay");
    let top = 0;
    const p = primitive.getAttribute("POSITION")!, e: number[] = [];
    for (let i = 0; i < p.getCount(); i++) top = Math.max(top, p.getElement(i, e)[1]!);
    near(top, 0.872, 0.02);
    const w = primitive.getAttribute("WEIGHTS_0")!;
    for (let i = 0; i < w.getCount(); i++) near(w.getElement(i, e).reduce((x, y) => x + y, 0), 1, 1e-6);
  }, 20000);

  it("names static models after themselves and scales big ones on the node", async () => {
    const file = join(mkdtempSync(join(tmpdir(), "glb-")), "n.glb");
    const meshes = await buildModel({ name: "Tree_1_A", step: 0.1, tris: { lod0: 400, lod1: 80 }, layers: [
      { name: "clay", parts: [part("crown", prim.sphere([0, 2, 0], 1))], color: () => [0.3, 0.7, 0.3] },
    ] });
    await writeGlb(file, [{ name: "Tree_1_A", meshes }]);
    const nodes = (await (await glbIO()).read(file)).getRoot().listNodes();
    expect(nodes.map((n) => n.getName())).toEqual(["Tree_1_A_lod0", "Tree_1_A_lod1"]);
    near(nodes[0]!.getScale()[0], 3, 1e-6);
  });
});
