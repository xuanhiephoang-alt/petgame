import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FRAME, HoldQueue, checkHold } from "./holdQueue.ts";

/** A small seeded random number generator, so the mixed run below is the same every time. */
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("HoldQueue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("passes frames at once when no hold runs", () => {
    const out: string[] = [];
    const q = new HoldQueue<string>((f) => out.push(f));
    expect(q.pass("a")).toBe(false);
    expect(out).toEqual(["a"]);
    expect(q.waiting).toBe(0);
  });

  it("keeps frames for the whole hold and lets them out in arrival order", () => {
    const out: string[] = [];
    const q = new HoldQueue<string>((f) => out.push(f));
    q.hold(100);
    expect(["a", "b", "c"].map((f) => q.pass(f))).toEqual([true, true, true]);
    vi.advanceTimersByTime(99);
    expect(out).toEqual([]);
    expect(q.waiting).toBe(3);
    vi.advanceTimersByTime(1);
    expect(out).toEqual(["a", "b", "c"]);
    expect(q.holding).toBe(false);
    expect(q.waiting).toBe(0);
  });

  it("the end is the timer's call: a frame right after it goes straight out, even when the timer fires before the clock says the time is up", () => {
    const out: string[] = [];
    let end = () => {};
    // The timer is ours: it fires without the clock moving, as a timer that runs a millisecond early does.
    const q = new HoldQueue<string>((f) => out.push(f), (e) => (end = e));
    q.hold(100);
    expect(q.pass("a")).toBe(true);
    end();
    expect(q.pass("b")).toBe(false);
    expect(out).toEqual(["a", "b"]);
    expect(q.waiting).toBe(0);
    q.pass("c");
    expect(out).toEqual(["a", "b", "c"]);
  });

  it("a hold started while another runs lasts until the later end", () => {
    const out: string[] = [];
    const q = new HoldQueue<string>((f) => out.push(f));
    q.hold(100);
    vi.advanceTimersByTime(50);
    q.hold(300); // ends at 350
    q.pass("a");
    vi.advanceTimersByTime(50); // 100
    expect(out).toEqual([]);
    expect(q.holding).toBe(true);
    vi.advanceTimersByTime(249); // 349
    expect(out).toEqual([]);
    vi.advanceTimersByTime(1); // 350
    expect(out).toEqual(["a"]);
  });

  it("a shorter hold started meanwhile never shortens the running one", () => {
    const out: string[] = [];
    const q = new HoldQueue<string>((f) => out.push(f));
    q.hold(300);
    vi.advanceTimersByTime(10);
    q.hold(50); // ends at 60
    q.pass("a");
    vi.advanceTimersByTime(50); // 60
    expect(out).toEqual([]);
    vi.advanceTimersByTime(240); // 300
    expect(out).toEqual(["a"]);
  });

  it("after drop() nothing kept is sent, and the end lets nothing out", () => {
    const out: string[] = [];
    const q = new HoldQueue<string>((f) => out.push(f));
    q.hold(100);
    q.pass("a");
    q.drop();
    expect(q.waiting).toBe(0);
    vi.advanceTimersByTime(100);
    expect(out).toEqual([]);
    expect(q.holding).toBe(false);
    q.pass("b");
    expect(out).toEqual(["b"]);
  });

  it("a delivery that throws does not stop the others, and nothing stays kept", () => {
    const out: string[] = [];
    const q = new HoldQueue<string>((f) => {
      if (f === "a") throw new Error("closed");
      out.push(f);
    });
    q.hold(10);
    q.pass("a");
    q.pass("b");
    expect(() => vi.advanceTimersByTime(10)).not.toThrow();
    expect(out).toEqual(["b"]);
    expect(q.waiting).toBe(0);
  });

  it("the invariant: whenever no hold runs, nothing is kept", () => {
    const rand = mulberry32(99);
    const out: number[] = [];
    const q = new HoldQueue<number>((f) => out.push(f));
    const passed: number[] = [];
    const dropped = new Set<number>();
    let next = 0;
    for (let i = 0; i < 200; i++) {
      const step = Math.floor(rand() * 4);
      if (step === 0) q.hold(Math.floor(rand() * 51));
      else if (step === 1) {
        const id = next++;
        passed.push(id);
        q.pass(id);
      } else if (step === 2) vi.advanceTimersByTime(Math.floor(rand() * 21));
      else {
        // What is kept now is the frames passed and not yet out.
        const gone = new Set(out);
        for (const id of passed) if (!gone.has(id)) dropped.add(id);
        q.drop();
      }
      expect(q.holding || q.waiting === 0, `step ${i}`).toBe(true);
    }
    vi.advanceTimersByTime(1000);
    expect(q.waiting).toBe(0);
    expect(out).toEqual(passed.filter((id) => !dropped.has(id)));
  });

  // Guards against a return to a clock comparison (Date.now() against a deadline): fake timers that fire early stand in
  // for real ones; this is not a test of real timers.
  it("the invariant also holds when timers fire up to 1 ms before the clock says the time is up", () => {
    const rand = mulberry32(7);
    const out: number[] = [];
    // A timer that runs early by 0 or 1 ms, as real ones sometimes do (T99: 1 in 100 in a Node measurement).
    const q = new HoldQueue<number>((f) => out.push(f), (end, ms) => void setTimeout(end, Math.max(0, ms - Math.floor(rand() * 2))));
    const passed: number[] = [];
    let next = 0;
    for (let i = 0; i < 400; i++) {
      const step = Math.floor(rand() * 3);
      if (step === 0) q.hold(1 + Math.floor(rand() * 5));
      else if (step === 1) {
        const id = next++;
        passed.push(id);
        q.pass(id);
      } else vi.advanceTimersByTime(1);
      expect(q.holding || q.waiting === 0, `step ${i}`).toBe(true);
    }
    vi.advanceTimersByTime(100);
    expect(q.waiting).toBe(0);
    expect(out).toEqual(passed);
  });
});

describe("checkHold", () => {
  it("refuses a state frame code and a bad ms", () => {
    expect(() => checkHold(1, FRAME.ROOM_STATE)).toThrow();
    expect(() => checkHold(1, FRAME.ROOM_STATE_PATCH)).toThrow();
    expect(() => checkHold(1, "")).toThrow();
    expect(() => checkHold(-1, "x")).toThrow();
    expect(() => checkHold(NaN, "x")).toThrow();
    expect(() => checkHold(0, FRAME.JOIN_ROOM)).not.toThrow();
    expect(() => checkHold(1500, "chestOpened")).not.toThrow();
  });
});
