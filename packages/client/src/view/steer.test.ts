import { describe, expect, it } from "vitest";
import { InputPace, cameraToWorld } from "./steer.ts";

const turn = (sx: number, sy: number, yaw: number) => cameraToWorld(sx, sy, yaw, { x: 0, y: 0 });
const KEYS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

describe("cameraToWorld", () => {
  it("passes everything through untouched when the camera looks north", () => {
    for (const [x, y] of KEYS) expect(turn(x, y, 0)).toEqual({ x, y });
    expect(turn(0.123456, -0.0421, 0)).toEqual({ x: 0.123456, y: -0.0421 });
  });

  it("turns with the camera", () => {
    const cases = [[Math.PI / 2, 0, -1, 1, 0], [Math.PI, 0, -1, 0, 1], [-Math.PI / 2, 0, -1, -1, 0], [Math.PI / 2, 1, 0, 0, 1]];
    for (const [yaw, sx, sy, x, y] of cases) {
      const v = turn(sx, sy, yaw);
      expect(v.x).toBeCloseTo(x);
      expect(v.y).toBeCloseTo(y);
    }
  });

  it("rounds to 1/64 of a turn and tenths of the length, never above 1", () => {
    for (let yaw = 0.01; yaw < 7; yaw += 0.137) {
      for (const [sx, sy] of [...KEYS, [0.33, 0.21], [-0.7, 0.68]]) {
        const v = turn(sx, sy, yaw), length = Math.hypot(v.x, v.y), steps = (Math.atan2(v.y, v.x) / (Math.PI * 2)) * 64;
        expect(length).toBeLessThanOrEqual(1 + 1e-9);
        expect(Math.abs(length * 10 - Math.round(length * 10))).toBeLessThan(1e-6);
        expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-6);
      }
    }
    expect(turn(0, 0, 1)).toEqual({ x: 0, y: 0 });
  });
});

describe("InputPace", () => {
  it("sends a turning camera's headings at most 20 times a second", () => {
    const pace = new InputPace();
    let sent = 0;
    for (let ms = 0; ms < 3000; ms += 1000 / 60) if (pace.due(0, -1, ms)) sent++;
    expect(sent).toBeGreaterThan(20);
    expect(sent).toBeLessThanOrEqual(61);
  });

  it("sends a new intent at once", () => {
    const pace = new InputPace();
    expect(pace.due(1, 0, 1)).toBe(true);
    expect(pace.due(1, 0, 2)).toBe(false);
    expect(pace.due(0, 1, 3)).toBe(true);
    expect(pace.due(0, 0, 4)).toBe(true);
    expect(pace.due(0, 0, 54)).toBe(true);
  });
});
