import { readFileSync } from "node:fs";
import { Scene, Vector4 } from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { defaultWorld } from "@petgame/shared";
import { QUALITY } from "../quality.ts";
import { parseNature, type NatureModel } from "./library.ts";
import { VEIL, type Sight } from "./occlusion.ts";
import { Scenery3d } from "./scenery3d.ts";

const FOLDER = new URL("../../../public/assets/models/nature/", import.meta.url);
const { layout } = defaultWorld();
const NOBODY: Sight = { eyeX: 0, eyeY: 1000, eyeZ: 0, targets: [], count: 0 };
const treeAt = layout.props.findIndex((p) => p.kind === "tree"), tree = layout.props[treeAt];
let models: Map<string, NatureModel>;

beforeAll(async () => {
  const file = readFileSync(new URL("nature.glb", FOLDER));
  models = await parseNature(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, JSON.parse(readFileSync(new URL("index.json", FOLDER), "utf8")));
});
const make = () => new Scenery3d(new Scene(), layout, models, () => 0.5, QUALITY.medium);
const stand = (s: Scenery3d, sight = NOBODY, dt = 0.05) => s.update(tree.x / 32, tree.y / 32 + 2, sight, dt);

describe("the nature models", () => {
  it("has one for everything in the world, as tall as its list says", () => {
    for (const p of layout.props) if (!p.model.startsWith("Grass")) expect(models.has(p.model), p.model).toBe(true);
    for (const [name, m] of models) {
      for (const g of m.lods) g.computeBoundingBox();
      expect(m.lods[0].boundingBox!.max.y, name).toBeCloseTo(m.height, 1);
      expect(m.lods[1].index!.count, name).toBeLessThanOrEqual(m.lods[0].index!.count);
    }
  });
});

describe("Scenery3d", () => {
  it("draws what is near, not the whole world", () => {
    const s = make();
    stand(s);
    expect(s.drawn).toBeGreaterThan(5);
    expect(s.drawn).toBeLessThan(layout.props.length / 5);
  });

  it("chops a tree to a stump and grows it back", () => {
    const s = make(), tall = s.propTop(treeAt)!.height;
    s.hitProp(treeAt);
    stand(s);
    expect(s.debugProp(treeAt)!.shake).toBeGreaterThan(0);
    s.setFelled(treeAt, true);
    expect(s.debugProp(treeAt)!.felled).toBe(true);
    expect(s.propTop(treeAt)!.height).toBeLessThan(tall / 2);
    s.setFelled(treeAt, false);
    for (let i = 0; i < 20; i++) stand(s);
    expect(s.debugProp(treeAt)).toMatchObject({ felled: false, shake: 0, grow: 0, skew: 0 });
    expect(s.propTop(treeAt)!.height).toBe(tall);
    s.setFelled(1e6, true);
    s.hitProp(1e6);
    expect(s.propTop(1e6)).toBeUndefined();
  });

  it("thins a tree that hides the player, and only while it does", () => {
    const s = make(), x = tree.x / 32, z = tree.y / 32;
    const behind: Sight = { eyeX: x, eyeY: 10, eyeZ: z + 6, targets: [{ x, y: 1.3, z: z - 1.5 }], count: 1 };
    for (let i = 0; i < 10; i++) stand(s, behind);
    expect(s.debugProp(treeAt)!.solid).toBe(VEIL);
    for (let i = 0; i < 10; i++) stand(s);
    expect(s.debugProp(treeAt)!.solid).toBe(1);
  });

  it("hangs fruit on every fruit bush", () => {
    const s = make(), color = new Vector4();
    expect(() => layout.fruits.forEach((_, i) => s.setRipe(i, true))).not.toThrow();
    let shown = 0;
    for (let id = 0; id < s.mesh.instanceCount; id++) if (s.mesh.getVisibleAt(id)) shown++;
    stand(s);
    expect(shown).toBeGreaterThanOrEqual(layout.fruits.length);
    s.mesh.getColorAt(0, color);
    expect(color.w).toBeGreaterThanOrEqual(1);
    s.dispose();
  });

  it("shows fruit only where its bush is drawn, once it is ripe, from near and from afar", () => {
    const s = make(), { x, y } = layout.fruits[0], seen = () => {
      let n = 0;
      for (let id = 0; id < s.mesh.instanceCount; id++) if (s.mesh.getVisibleAt(id)) n++;
      return n - s.drawn; // what is seen besides the plants
    };
    const go = (wx: number, wy: number) => s.update(wx / 32, wy / 32, NOBODY, 0.05);
    const nearby = () => layout.fruits.filter((f) => Math.hypot(f.x - x, f.y - y) < 60).length;
    go(0, 0);
    layout.fruits.forEach((_, i) => s.setRipe(i, true));
    expect(seen()).toBe(0);
    go(x, y);
    expect(seen()).toBeGreaterThanOrEqual(nearby());
    layout.fruits.forEach((_, i) => s.setRipe(i, false));
    expect(seen()).toBe(0);
    s.setRipe(0, true);
    expect(seen()).toBe(1);
    go(0, 0);
    expect(seen()).toBe(0);
    s.dispose();
  });

  it("paints with the plainer clay once the level drops", () => {
    const s = make(), before = s.mesh.material;
    s.setQuality(QUALITY.high);
    expect(s.mesh.material).toBe(before);
    s.setQuality(QUALITY.low);
    expect(s.mesh.material).not.toBe(before);
    s.dispose();
  });
});
