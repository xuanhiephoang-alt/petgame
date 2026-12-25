import { describe, expect, it } from "vitest";
import { FrameGovernor, pickQuality } from "./quality.ts";

const desktop = { renderer: "ANGLE (NVIDIA GeForce RTX 3060)", touch: false, cores: 12 };

describe("pickQuality", () => {
  it("knows software renderers", () => {
    for (const renderer of ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))", "llvmpipe (LLVM 15)", "Microsoft Basic Render Driver"]) {
      expect(pickQuality({ ...desktop, renderer })).toBe("software");
      expect(pickQuality({ ...desktop, renderer, touch: true })).toBe("software");
    }
  });

  it("obeys the address first, then the saved choice, and ignores unknown names", () => {
    expect(pickQuality({ ...desktop, param: "low", saved: "medium" })).toBe("low");
    expect(pickQuality({ ...desktop, saved: "medium" })).toBe("medium");
    expect(pickQuality({ ...desktop, param: "ultra", saved: "toString" })).toBe("high");
    expect(pickQuality({ renderer: "SwiftShader", touch: false, param: "high" })).toBe("high");
  });

  it("guesses from the device", () => {
    expect(pickQuality(desktop)).toBe("high");
    expect(pickQuality({ ...desktop, cores: 4 })).toBe("medium");
    expect(pickQuality({ renderer: "Adreno 740", touch: true, cores: 8 })).toBe("medium");
    expect(pickQuality({ renderer: "Mali-G52", touch: true, cores: 8, memory: 3 })).toBe("low");
    expect(pickQuality({ renderer: "Mali-G52", touch: true, cores: 4 })).toBe("low");
  });
});

describe("FrameGovernor", () => {
  const run = (g: FrameGovernor, ms: number, frames: number, hidden = false) => {
    let changes = 0;
    for (let i = 0; i < frames; i++) if (g.frame(ms, hidden)) changes++;
    return changes;
  };
  const settled = (level: "software" | "low" | "medium" | "high") => {
    const g = new FrameGovernor(level);
    run(g, 100, 30);
    return g;
  };

  it("waits three seconds, then judges 120 frames by their median", () => {
    const g = new FrameGovernor("high");
    expect(run(g, 30, 100)).toBe(0); // the first 3 s
    expect(run(g, 30, 119)).toBe(0);
    expect(g.frame(30, false)).toBe(true);
    expect(g.ratio).toBeCloseTo(0.8);
    const steady = settled("high");
    for (let i = 0; i < 600; i++) expect(steady.frame(i % 3 ? 16 : 60, false)).toBe(false);
  });

  it("lowers the pixels twice, then the level, down to low and never up", () => {
    const g = settled("high");
    run(g, 40, 240);
    expect(g.ratio).toBeCloseTo(0.64);
    expect(g.level).toBe("high");
    run(g, 40, 120);
    expect([g.level, g.ratio]).toEqual(["medium", 1]);
    run(g, 5, 2000);
    expect([g.level, g.ratio]).toEqual(["medium", 1]);
    run(g, 40, 3000);
    expect(g.level).toBe("low");
    expect(g.ratio).toBeCloseTo(0.64);
  });

  it("does not count hidden frames or hitches, and leaves software alone", () => {
    expect(run(settled("high"), 40, 1000, true)).toBe(0);
    expect(run(settled("high"), 300, 1000)).toBe(0);
    expect(run(settled("software"), 60, 1000)).toBe(0);
  });
});
