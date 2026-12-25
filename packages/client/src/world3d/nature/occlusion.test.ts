import { describe, expect, it } from "vitest";
import { VEIL, easeVeil, hides, inTheWay, type Column } from "./occlusion.ts";

// The usual view: 48 degrees down, 12 units away, to the south of the player at the origin.
const eye = { x: 0, y: 9.8, z: 8 }, me = { x: 0, y: 0.8, z: 0 };
const tree = (x: number, z: number, more: Partial<Column> = {}): Column => ({ x, z, bottom: 1, top: 4, radius: 1.2, ...more });
const covers = (c: Column) => hides(c, eye.x, eye.y, eye.z, me.x, me.y, me.z);

describe("hides", () => {
  it("counts a crown between the camera and the player, not one behind or beside", () => {
    expect(covers(tree(0, 1.5))).toBe(true);
    expect(covers(tree(0, -1.5))).toBe(false);
    expect(covers(tree(1.5, 1.5))).toBe(false);
  });

  it("looks over what is low and under what is high", () => {
    expect(covers(tree(0, 3, { bottom: 0, top: 1 }))).toBe(false);
    expect(covers(tree(0, 1.5, { bottom: 6, top: 9 }))).toBe(false);
  });

  it("does not count what stands behind the camera", () => {
    expect(covers(tree(0, 12, { top: 20, bottom: 0 }))).toBe(false);
  });

  it("works for a level view and straight down", () => {
    expect(hides(tree(0, 4), 0, 2, 8, 0, 2, 0)).toBe(true);
    expect(hides(tree(0, 4), 0, 5, 8, 0, 5, 0)).toBe(false);
    expect(hides(tree(0, 0), 0, 9, 0, 0, 1, 0)).toBe(false);
  });
});

describe("inTheWay", () => {
  const sight = { eyeX: eye.x, eyeY: eye.y, eyeZ: eye.z, targets: [me, { x: 5, y: 0.8, z: 0 }], count: 1 };

  it("watches only the targets of this frame", () => {
    const c = tree(4, 1.6);
    expect(inTheWay(c, sight)).toBe(false);
    expect(inTheWay(c, { ...sight, count: 2 })).toBe(true);
  });

  it("clears what comes near the lens", () => {
    expect(inTheWay(tree(3, 8, { top: 9 }), sight)).toBe(true);
    expect(inTheWay(tree(3, 8, { top: 4 }), sight)).toBe(false);
  });
});

describe("easeVeil", () => {
  it("thins in a fifth of a second and comes back whole", () => {
    let solid = 1;
    for (let i = 0; i < 11; i++) solid = easeVeil(solid, true, 0.02);
    expect(solid).toBe(VEIL);
    for (let i = 0; i < 11; i++) solid = easeVeil(solid, false, 0.02);
    expect(solid).toBe(1);
  });
});
