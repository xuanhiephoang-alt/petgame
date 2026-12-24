import { describe, expect, it } from "vitest";
import { bestOverlap, compareColors, deltaE, lab, misses, overlap, parseArgs } from "./modelSheetLib.mjs";

/** A picture filled where `inside` says so. */
function picture(width, height, inside, color = [200, 100, 50]) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (inside(x, y)) data.set([...(typeof color === "function" ? color(x, y) : color), 255], (y * width + x) * 4);
  }
  return { width, height, data };
}
const box = (x0, x1) => (x, y) => x >= x0 && x < x1 && y >= 5 && y < 25;

describe("outline overlap", () => {
  it("is 1 for the same shape, 0 for shapes apart, and the shared part in between", () => {
    const a = picture(40, 30, box(10, 20));
    expect(overlap(a, a)).toBe(1);
    expect(overlap(a, picture(40, 30, box(25, 35)))).toBe(0);
    expect(overlap(a, picture(40, 30, box(15, 25)))).toBeCloseTo(1 / 3);
    expect(overlap(picture(4, 4, () => false), picture(4, 4, () => false))).toBe(0);
  });

  it("finds the sideways shift that fits best", () => {
    expect(bestOverlap(picture(40, 30, box(10, 20)), picture(40, 30, box(13, 23)), 5)).toEqual({ iou: 1, shift: -3, drop: 0 });
    expect(bestOverlap(picture(40, 30, box(10, 20)), picture(40, 30, box(20, 30)), 5).shift).toBe(-5);
    const low = picture(40, 30, (x, y) => box(10, 20)(x, y - 4));
    expect(bestOverlap(picture(40, 30, box(10, 20)), low, 2).iou).toBeLessThan(0.8);
    expect(bestOverlap(picture(40, 30, box(10, 20)), low, 2, 6)).toEqual({ iou: 1, shift: 0, drop: -4 });
  });
});

describe("colour", () => {
  it("matches known Lab values", () => {
    const white = lab(255, 255, 255), red = lab(255, 0, 0);
    expect(white[0]).toBeCloseTo(100, 0);
    expect(Math.abs(white[1]) + Math.abs(white[2])).toBeLessThan(0.1);
    expect(red.map(Math.round)).toEqual([53, 80, 67]);
    expect(deltaE(white, lab(0, 0, 0))).toBeCloseTo(100, 0);
  });

  it("compares each large area at its own place, and leaves out small ones", () => {
    const drawing = picture(60, 40, () => true, (x, y) => (x < 3 && y < 3 ? [0, 0, 255] : x < 30 ? [240, 140, 72] : [250, 220, 178]));
    const model = picture(60, 40, () => true, (x) => (x < 30 ? [240, 140, 72] : [200, 170, 130]));
    const out = compareColors(drawing, model, { shift: 0, drop: 0 }, { coat: "#f08c48", cream: "#fadab2", spot: "#0000ff" });
    expect(Object.keys(out)).toEqual(["coat", "cream"]);
    expect(out.coat.deltaE).toBe(0);
    expect(out.cream.deltaE).toBeGreaterThan(14);
    expect(out.cream.drawing).toBe("#fadcb2");
  });
});

describe("report", () => {
  it("names what misses the limits", () => {
    const good = { iou: { front: 0.9, side: 0.8 }, colors: { front: { coat: { deltaE: 5 } } } };
    expect(misses(good)).toEqual([]);
    expect(misses({ iou: { front: 0.8, side: 0.7 }, colors: { side: { coat: { deltaE: 15 } } } })).toHaveLength(3);
  });

  it("reads its options and refuses unknown ones", () => {
    expect(parseArgs([], ["a", "b"])).toEqual({ only: ["a", "b"], lineup: false, look: false });
    expect(parseArgs(["--only", "b", "--lineup", "--look"], ["a", "b"])).toEqual({ only: ["b"], lineup: true, look: true });
    expect(() => parseArgs(["--only", "c"], ["a"])).toThrow(/No model "c"/);
    expect(() => parseArgs(["--fast"], ["a"])).toThrow(/Unknown option/);
  });
});
