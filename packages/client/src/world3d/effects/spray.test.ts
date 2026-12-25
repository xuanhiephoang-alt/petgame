import { describe, expect, it, vi } from "vitest";
import { Spray, type BitLook } from "./spray.ts";

const look: BitLook = { glyph: "bead", colors: [0xffffff], size: 4, life: 1, gravity: 100 };

describe("Spray", () => {
  it("flies, falls no deeper than the ground, and is gone after its life", () => {
    const s = new Spray(), put = vi.fn();
    s.add(look, 10, 20, 30, 50, 0, 0, 25);
    s.update(0.2);
    s.draw(put);
    const [glyph, x, y, h] = put.mock.lastCall!;
    expect([glyph, x, y]).toEqual(["bead", 20, 20]);
    expect(h).toBeCloseTo(26);
    s.update(0.6);
    s.draw(put);
    expect(put.mock.lastCall![3]).toBe(25);
    s.update(0.3);
    expect(s.count).toBe(0);
  });

  it("waits for its delay unseen", () => {
    const s = new Spray(), put = vi.fn();
    s.add(look, 0, 0, 0, 10, 0, 0, -Infinity, 0.5);
    s.update(0.2);
    s.draw(put);
    expect(put).not.toHaveBeenCalled();
    s.update(0.4);
    s.draw(put);
    expect(put).toHaveBeenCalledTimes(1);
  });

  it("keeps the others when some die, and never holds more than its store", () => {
    const s = new Spray(5), put = vi.fn(), brief: BitLook = { ...look, life: 0.1 };
    for (let i = 0; i < 9; i++) s.add(i % 2 ? look : brief, i, 0, 0, 0, 0, 0);
    expect(s.count).toBe(5);
    s.update(0.2);
    s.draw(put);
    expect(put.mock.calls.map((c) => c[1]).sort()).toEqual([1, 3]);
  });
});
