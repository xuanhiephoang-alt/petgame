import { describe, expect, it } from "vitest";
import { SCENES, parseArgs3d, scenesOf } from "./shots3dLib.mjs";

describe("shots3d", () => {
  it("shoots every scene at medium by default, the phones on their own screens", () => {
    const o = parseArgs3d([]);
    expect(o.qualities).toEqual(["medium"]);
    const groups = scenesOf(o);
    expect(groups.map(([, scenes]) => scenes.length)).toEqual([12, 1, 1]);
    expect(groups.flatMap(([, scenes]) => scenes).length).toBe(SCENES.length);
    expect(groups[1][0].viewport).toEqual({ width: 390, height: 844 });
  });

  it("takes scenes, qualities and a camera", () => {
    const o = parseArgs3d(["--name", "a", "--only", "sky-low,lake", "--quality", "software,high", "--yaw", "135", "--no-build"]);
    expect(o).toMatchObject({ name: "a", qualities: ["software", "high"], build: false });
    const [[, scenes]] = scenesOf(o);
    expect(scenes.map((s) => [s.name, s.yaw, s.pitch])).toEqual([["lake", 135, 48], ["sky-low", 135, 16]]);
  });

  it("refuses what it does not know", () => {
    for (const bad of [["--only", "moon"], ["--only"], ["--quality", "best"], ["--yaw", "x"], ["--name", "--only"], ["--what", "1"]]) expect(() => parseArgs3d(bad)).toThrow();
  });
});
