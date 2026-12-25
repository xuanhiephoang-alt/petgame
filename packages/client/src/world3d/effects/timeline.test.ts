import { describe, expect, it, vi } from "vitest";
import { Timeline } from "./timeline.ts";

describe("Timeline", () => {
  it("runs a step from the first frame to exactly 1, then ends once", () => {
    const t = new Timeline(), seen: number[] = [], end = vi.fn();
    t.add(1, (k) => void seen.push(k), end);
    for (let i = 0; i < 5; i++) t.update(0.4);
    expect(seen.map((k) => +k.toFixed(2))).toEqual([0.4, 0.8, 1]);
    expect(end).toHaveBeenCalledTimes(1);
    expect(t.count).toBe(0);
  });

  it("keeps effects started by others while they run or end", () => {
    const t = new Timeline(), late = vi.fn(), later = vi.fn();
    t.add(0.1, () => t.count < 5 && t.add(1, late), () => t.after(0.1, later));
    t.update(0.2);
    expect(late).not.toHaveBeenCalled();
    t.update(0.2);
    expect(late).toHaveBeenCalledTimes(1);
    expect(later).toHaveBeenCalledTimes(1);
    expect(t.count).toBe(1);
  });

  it("stops early on false, and cleans up after everything when cleared", () => {
    const t = new Timeline(), a = vi.fn(), b = vi.fn();
    t.add(9, () => false, a);
    t.add(9, () => {}, b);
    t.update(0.1);
    expect([a.mock.calls.length, b.mock.calls.length]).toEqual([1, 0]);
    t.clear();
    expect([b.mock.calls.length, t.count]).toEqual([1, 0]);
  });
});
