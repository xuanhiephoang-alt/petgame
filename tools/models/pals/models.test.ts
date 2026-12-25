import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import type { Document } from "@gltf-transform/core";
import { getSpecies, PAL_SPECIES } from "@petgame/shared";
import { glbIO } from "../lib/index.ts";
import { PALS } from "./index.ts";
import { planBones, skeleton } from "./plans.ts";

const FOLDER = fileURLToPath(new URL("../../../packages/client/public/assets/models/pals/", import.meta.url));
const index = JSON.parse(readFileSync(`${FOLDER}index.json`, "utf8")) as Record<string, { file: string; plan: string; bones: string[]; tris: [number, number]; bytes: number; radius: number }>;
/** docs/design/3d.md §7.2. */
const BUDGET = { pal: [8000, 1600], boss: [14000, 3000] };

describe.each(PALS.map((p) => [p.id, p] as const))("%s", (id, pal) => {
  let doc: Document;
  beforeAll(async () => {
    doc = await (await glbIO()).read(FOLDER + index[id]!.file);
  });
  const primitives = () => doc.getRoot().listMeshes().map((m) => ({ name: m.getName(), p: m.listPrimitives()[0]! }));

  it("is a known species with a built file that matches the index", () => {
    if (id !== "boss") expect(getSpecies(id).id).toBe(id);
    expect(existsSync(FOLDER + index[id]!.file)).toBe(true);
    expect(statSync(FOLDER + index[id]!.file).size).toBe(index[id]!.bytes);
    expect(index[id]!.plan).toBe(pal.plan);
  });

  it("has the bones of its plan and the layers of its model, at both levels", () => {
    const bones = planBones(pal.plan).map((b) => b.name);
    expect(doc.getRoot().listSkins()[0]!.listJoints().map((j) => j.getName())).toEqual(bones);
    expect(index[id]!.bones).toEqual(bones);
    const layers = [...pal.spec.layers.map((l) => l.name), "eyes"];
    expect(primitives().map((m) => m.name).sort()).toEqual(layers.flatMap((l) => [`${l}_lod0`, `${l}_lod1`]).sort());
  });

  it("stands on the ground, one unit tall, without a broken number", () => {
    const e: number[] = [];
    let low = Infinity, high = -Infinity;
    for (const { name, p } of primitives()) {
      for (const semantic of p.listSemantics()) {
        const a = p.getAttribute(semantic)!;
        for (let i = 0; i < a.getCount(); i++) {
          a.getElement(i, e);
          expect(e.every(Number.isFinite)).toBe(true);
          if (semantic === "POSITION" && name.endsWith("lod0")) {
            low = Math.min(low, e[1]!);
            high = Math.max(high, e[1]!);
          }
        }
      }
    }
    expect(Math.abs(low)).toBeLessThan(0.02);
    expect(Math.abs(high - 1)).toBeLessThan(0.02);
  });

  it("keeps to the triangle budget", () => {
    const [lod0, lod1] = BUDGET[id === "boss" ? "boss" : "pal"];
    const count = (lod: string): number => primitives().filter((m) => m.name.endsWith(lod)).reduce((n, m) => n + m.p.getIndices()!.getCount() / 3, 0);
    expect(count("lod0")).toBe(index[id]!.tris[0]);
    expect(count("lod0")).toBeLessThanOrEqual(lod0!);
    expect(count("lod1")).toBeLessThanOrEqual(lod1!);
  });
});

describe("all pals", () => {
  it("are all there: every species of the game, and the boss", () => {
    expect(Object.keys(index).sort()).toEqual([...PAL_SPECIES.map((s) => s.id), "boss"].sort());
    expect(PALS.map((p) => p.id).sort()).toEqual(Object.keys(index).sort());
  });

  it("download in 1.6 MB", () => {
    expect(Object.values(index).reduce((n, e) => n + e.bytes, 0)).toBeLessThanOrEqual(1.6 * 1024 * 1024);
  });
});

describe("skeleton", () => {
  it("mirrors paired bones and refuses gaps and typos", () => {
    const joints = { hips: [0, 1, 0], jaw: [0, 1, 1], "eye*": [0.2, 1, 1], "fin*": [0.4, 1, 0], tail1: [0, 1, -1], tail2: [0, 1, -2], top1: [0, 2, 0], top2: [0, 3, 0] } as const;
    const bones = skeleton("float", joints as never);
    expect(bones.find((b) => b.name === "finR")!.at).toEqual([-0.4, 1, 0]);
    expect(bones[0]).toEqual({ name: "root", at: [0, 0, 0] });
    expect(() => skeleton("float", { ...joints, tail2: undefined } as never)).toThrow(/tail2/);
    expect(() => skeleton("float", { ...joints, wing: [0, 0, 0] } as never)).toThrow(/wing/);
  });

  it("lists parents before their children in every plan", () => {
    for (const plan of ["biped", "quad", "frog", "lizard", "float", "flyer", "crab"] as const) {
      const seen = new Set<string>();
      for (const b of planBones(plan)) {
        if (b.parent) expect(seen.has(b.parent), `${plan} ${b.name}`).toBe(true);
        seen.add(b.name);
      }
    }
  });
});
