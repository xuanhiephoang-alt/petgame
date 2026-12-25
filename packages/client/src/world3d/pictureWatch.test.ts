import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOST_MS, PictureWatch } from "./pictureWatch.ts";

describe("PictureWatch", () => {
  let said: string[];
  const make = (hidden = false) => new PictureWatch(hidden, () => said.push("lost"), () => said.push("back"));
  beforeEach(() => {
    said = [];
    vi.useFakeTimers();
  });
  afterEach(() => void vi.useRealTimers());

  it("says nothing when the picture is back in time", () => {
    const p = make();
    p.take();
    expect(p.lost).toBe(true);
    vi.advanceTimersByTime(LOST_MS - 1);
    p.give();
    vi.advanceTimersByTime(LOST_MS * 2);
    expect(p.lost).toBe(false);
    expect(said).toEqual([]);
  });

  it("says it is lost after a while, and that it is back when it comes late, every time", () => {
    const p = make();
    for (let i = 0; i < 2; i++) {
      p.take();
      vi.advanceTimersByTime(LOST_MS);
      p.give();
    }
    expect(said).toEqual(["lost", "back", "lost", "back"]);
  });

  it("counts only while the page is seen", () => {
    const p = make();
    p.take();
    vi.advanceTimersByTime(LOST_MS - 100);
    p.setHidden(true);
    vi.advanceTimersByTime(LOST_MS * 10);
    expect(said).toEqual([]);
    p.setHidden(false);
    vi.advanceTimersByTime(LOST_MS - 100);
    expect(said).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(said).toEqual(["lost"]);
  });

  it("waits for the page when the picture goes in the background, and does not say it twice", () => {
    const p = make(true);
    p.take();
    vi.advanceTimersByTime(LOST_MS * 2);
    expect(said).toEqual([]);
    p.setHidden(false);
    vi.advanceTimersByTime(LOST_MS);
    p.setHidden(true);
    p.setHidden(false);
    vi.advanceTimersByTime(LOST_MS);
    expect(said).toEqual(["lost"]);
  });

  it("is quiet once stopped", () => {
    const p = make();
    p.take();
    p.stop();
    vi.advanceTimersByTime(LOST_MS * 2);
    expect(said).toEqual([]);
  });
});
