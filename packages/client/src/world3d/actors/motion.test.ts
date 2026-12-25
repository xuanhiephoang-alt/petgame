import { describe, expect, it } from "vitest";
import { ACTION_SECONDS, ActorMotion } from "./motion.ts";

const make = () => new ActorMotion({ base: 6, gain: 0.05 });
const walk = (m: ActorMotion, dx: number, dy: number, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.02) {
    m.move(dx * 0.02, dy * 0.02, 0.02);
    m.step(0.02);
  }
};

describe("ActorMotion", () => {
  it("faces where it walks and turns there the short way", () => {
    const m = make();
    walk(m, 80, 0, 1);
    expect(m.heading).toEqual({ x: 1, y: 0 });
    expect(m.yaw).toBeCloseTo(Math.PI / 2, 2);
    // From just past north on one side to the other: never by the south.
    m.yaw = 3.0;
    m.face(-0.2, -1);
    for (let i = 0; i < 60; i++) {
      m.step(0.02);
      expect(Math.cos(m.yaw)).toBeLessThan(-0.9);
    }
    expect(Math.sin(m.yaw)).toBeCloseTo(-0.2 / Math.hypot(0.2, 1), 2);
  });

  it("does not turn for the drift of standing still", () => {
    const m = make();
    walk(m, 3, 0, 1);
    expect(m.heading).toEqual({ x: 0, y: 1 });
    expect(m.moving).toBe(false);
    m.face(0, 0);
    expect(m.heading).toEqual({ x: 0, y: 1 });
  });

  it("keeps looking where it did when what moves it is not its own walk", () => {
    const m = make();
    walk(m, 80, 0, 0.3);
    m.move(-3, 0, 0.02, false);
    expect(m.heading).toEqual({ x: 1, y: 0 });
    m.move(-3, 0, 0.02);
    expect(m.heading).toEqual({ x: -1, y: 0 });
  });

  it("keeps its speed finite when no time passes", () => {
    const m = make();
    m.move(5, 0, 0);
    expect(m.speed).toBe(0);
  });

  it("pushed back by a blow it steps backwards, facing who hit it", () => {
    const m = make();
    walk(m, 100, 0, 0.5);
    m.play("hurt");
    for (let i = 0; i < 10; i++) {
      m.move(-4, 0, 0.02);
      m.step(0.02);
      expect(m.speed).toBeLessThanOrEqual(0);
    }
    expect(m.speed).toBeLessThan(-50);
    expect(m.heading).toEqual({ x: 1, y: 0 });
    // Pushed ahead (hit from behind) it does not run either.
    m.play("hurt");
    m.move(4, 0, 0.02);
    expect(m.speed).toBeLessThanOrEqual(0);
  });

  it("does not run to where it is put", () => {
    const m = make();
    m.face(0, 1);
    // Gliding 900 px as the client smooths a jump of the server's.
    for (let left = 900; left > 2; left *= 0.89) {
      m.move(left * 0.11, 0, 0.0167);
      expect(m.speed).toBe(0);
    }
    expect(m.heading).toEqual({ x: 0, y: 1 });
    m.move(0, 0, 0.0167);
    walk(m, 60, 0, 0.5);
    expect(m.speed).toBeGreaterThan(40);
  });

  it("lands a foot once per half turn of the walk, and none at rest", () => {
    const m = make();
    let steps = 0;
    for (let i = 0; i < 100; i++) {
      m.move(2, 0, 0.02);
      m.step(0.02);
      if (m.takeStep()) steps++;
    }
    expect(steps).toBe(Math.floor(m.walk / Math.PI));
    expect(steps).toBeGreaterThan(4);
    walk(m, 0, 0, 1);
    m.takeStep();
    walk(m, 0, 0, 1);
    expect(m.takeStep()).toBe(false);
  });

  it("plays each action for its time", () => {
    for (const [name, seconds] of Object.entries(ACTION_SECONDS)) {
      const m = make();
      m.play(name as keyof typeof ACTION_SECONDS);
      m.step(seconds * 0.5);
      expect([m.action, +m.actionT.toFixed(3)]).toEqual([name, 0.5]);
      m.step(seconds * 0.51);
      expect(m.action).toBe("");
    }
  });

  it("flashes when hurt, and holds everything while frozen", () => {
    const m = make();
    m.play("hurt");
    expect(m.flash).toBe(1);
    m.freeze(0.05);
    expect(m.step(0.04)).toBe(false);
    expect([m.flash, m.actionT]).toEqual([1, 0]);
    m.step(0.04);
    expect(m.step(0.04)).toBe(true);
    expect(m.flash).toBeLessThan(1);
  });
});
