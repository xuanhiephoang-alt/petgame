import { describe, expect, it } from "vitest";
import { DrawLoop } from "./frameLoop.ts";

/** A clock that runs one frame per tick(). */
function setup() {
  let next: { id: number; fn: () => void } | undefined, ids = 0;
  const log: string[] = [];
  const loop = new DrawLoop(() => log.push("draw"), {
    request: (fn) => {
      next = { id: ++ids, fn };
      return ids;
    },
    cancel: (id) => {
      if (next?.id === id) next = undefined;
    },
  });
  const tick = () => {
    const now = next;
    next = undefined;
    now?.fn();
  };
  return { loop, log, tick };
}

describe("DrawLoop", () => {
  it("draws after everything that was added", () => {
    const { loop, log, tick } = setup();
    loop.add(() => log.push("a"));
    loop.start();
    loop.add(() => log.push("b"));
    tick();
    expect(log).toEqual(["a", "b", "draw"]);
  });

  it("stops and starts again, and starting twice runs once", () => {
    const { loop, log, tick } = setup();
    loop.start();
    loop.start();
    tick();
    loop.stop();
    expect(loop.started).toBe(false);
    tick();
    expect(log).toEqual(["draw"]);
    loop.start();
    tick();
    tick();
    expect(log).toEqual(["draw", "draw", "draw"]);
  });

  it("finishes and draws the frame it is stopped in", () => {
    const { loop, log, tick } = setup();
    loop.add(() => loop.stop());
    loop.add(() => log.push("later"));
    loop.start();
    tick();
    tick();
    expect(log).toEqual(["later", "draw"]);
  });

  it("does not run what an earlier job just removed, and runs what it added from the next frame", () => {
    const { loop, log, tick } = setup();
    const late = () => log.push("late"), added = () => log.push("added");
    const first = () => {
      loop.remove(first);
      loop.remove(late);
      loop.add(added);
    };
    loop.add(first);
    loop.add(late);
    loop.start();
    tick();
    tick();
    expect(log).toEqual(["draw", "added", "draw"]);
  });

  it("goes on after a frame that failed", () => {
    const { loop, log, tick } = setup();
    let bad = true;
    loop.add(() => {
      if (bad) throw new Error("once");
    });
    loop.start();
    expect(tick).toThrow("once");
    bad = false;
    tick();
    expect(log).toEqual(["draw"]);
  });
});
