import { describe, expect, it } from "vitest";
import { CLEARING_RADIUS, WORLD_HEIGHT, WORLD_WIDTH, defaultWorld, isSea } from "@petgame/shared";
import { COLS, ROWS, STEP, WATER_Y, buildHeightField, sampleAt } from "./heightfield.ts";

const { layout } = defaultWorld();
const field = buildHeightField(layout);
const inLake = (x: number, y: number, margin = 0) => layout.lake.some((l) => Math.hypot(x - l.x, y - l.y) < l.r + margin);
const walkable = (x: number, y: number) => !isSea(layout.terrain, x, y) && !inLake(x, y);

describe("buildHeightField", () => {
  it("is never steeper than 0.35 where one can walk", () => {
    let steepest = 0;
    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < COLS - 1; c++) {
        const x = sampleAt(c), y = sampleAt(r), i = r * COLS + c;
        if (!walkable(x, y) || !walkable(x + 16, y) || !walkable(x, y + 16)) continue;
        steepest = Math.max(steepest, Math.hypot(field.height[i + 1] - field.height[i], field.height[i + COLS] - field.height[i]) / STEP);
      }
    }
    expect(steepest).toBeLessThanOrEqual(0.35);
  });

  it("has a flat clearing where players start", () => {
    let low = Infinity, high = -Infinity;
    for (let a = 0; a < 40; a++) {
      for (const k of [0, 0.3, 0.7, 1]) {
        const h = field.at(WORLD_WIDTH / 2 + Math.cos(a) * CLEARING_RADIUS * k, WORLD_HEIGHT / 2 + Math.sin(a) * CLEARING_RADIUS * k);
        low = Math.min(low, h);
        high = Math.max(high, h);
      }
    }
    expect(high - low).toBeLessThanOrEqual(0.06);
    expect(low).toBeGreaterThan(0);
  });

  it("draws the shore where the server has it, within half a unit", () => {
    const wet = (x: number, y: number) => isSea(layout.terrain, x, y) || inLake(x, y);
    let checked = 0;
    for (let y = 8; y < WORLD_HEIGHT; y += 16) {
      for (let x = 8; x < WORLD_WIDTH; x += 16) {
        // Points whose surroundings are all water or all land for the server must be drawn so.
        const here = wet(x, y);
        let same = true;
        for (let a = 0; a < 8 && same; a++) same = wet(x + Math.cos((a * Math.PI) / 4) * 16, y + Math.sin((a * Math.PI) / 4) * 16) === here;
        if (!same) continue;
        checked++;
        if (field.at(x, y) < WATER_Y !== here) throw new Error(`${x},${y}: server says ${here ? "water" : "land"}, height ${field.at(x, y)}`);
      }
    }
    expect(checked).toBeGreaterThan(50_000);
  });

  it("lies under water out at sea and in the lakes, down to the depths of the design", () => {
    expect(field.at(-300, -300)).toBeCloseTo(-2.2, 1);
    for (const l of layout.lake) expect(field.at(l.x, l.y)).toBeLessThan(WATER_Y - 0.05);
    expect(field.at(layout.lake[0].x, layout.lake[0].y)).toBeCloseTo(-1.2, 1);
  });

  it("gives every region its relief", () => {
    let highest = 0;
    for (const h of field.height) highest = Math.max(highest, h);
    expect(highest).toBeGreaterThan(1.4);
    expect(highest).toBeLessThan(2.3);
  });

  it("comes out the same every time", () => {
    expect(buildHeightField(layout).height).toEqual(field.height);
  });
});
