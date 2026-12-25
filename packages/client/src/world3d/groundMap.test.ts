import { describe, expect, it } from "vitest";
import { defaultWorld } from "@petgame/shared";
import { buildGroundMap } from "./groundMap.ts";
import { COLS, buildHeightField, sampleAt } from "./heightfield.ts";

const { layout } = defaultWorld();
const map = buildGroundMap(layout, buildHeightField(layout));
const texel = (data: Uint8Array, x: number, y: number) => {
  const i = (Math.round((y - sampleAt(0)) / 16) * COLS + Math.round((x - sampleAt(0)) / 16)) * 4;
  return [...data.subarray(i, i + 4)];
};

describe("buildGroundMap", () => {
  it("marks each land where it is", () => {
    const { desert, volcano, snow, swamp } = layout.regions;
    expect(texel(map.kinds, desert.x, desert.y)[1]).toBeGreaterThan(200);
    expect(texel(map.kinds, volcano.x, volcano.y)[2]).toBeGreaterThan(200);
    expect(texel(map.kinds, snow.x, snow.y)[3]).toBeGreaterThan(200);
    expect(texel(map.kinds, swamp.x + 600, swamp.y)[0] + texel(map.kinds, swamp.x, swamp.y - 200)[0]).toBeGreaterThan(100);
  });

  it("grows no grass in water, and knows lakes from the sea", () => {
    const [lake] = layout.lake;
    expect(texel(map.kinds, lake.x, lake.y)[0]).toBe(0);
    expect(texel(map.bare, lake.x, lake.y)[3]).toBe(255);
    expect(texel(map.water, lake.x, lake.y)[0]).toBeGreaterThan(140);
    expect(texel(map.water, lake.x, lake.y)[1]).toBe(255);
    expect(texel(map.water, -200, -200)).toEqual([255, 0, 0, 0]);
  });

  it("is darker among trees than in the open", () => {
    const tree = layout.props.filter((p) => p.kind === "tree" && p.model.startsWith("Tree"))[10];
    expect(texel(map.color, tree.x, tree.y)[3]).toBeGreaterThan(60);
    expect(texel(map.color, 3200, 2400)[3]).toBeLessThan(20);
  });
});
