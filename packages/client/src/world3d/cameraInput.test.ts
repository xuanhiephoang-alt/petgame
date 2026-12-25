import { describe, expect, it } from "vitest";
import { CameraGesture } from "./cameraInput.ts";

describe("CameraGesture", () => {
  it("turns only after six pixels of drag, and mouse and finger at their own pace", () => {
    const g = new CameraGesture();
    g.down(1, "canvas", 500, 300, 0);
    expect(g.move(1, 505, 300).yaw).toBe(0);
    expect(g.move(1, 510, 300).yaw).toBe(0); // the step that crosses the line does not jump
    const r = g.move(1, 520, 290);
    expect(r.yaw).toBeCloseTo((3.5 * Math.PI) / 180);
    expect(r.pitch).toBeCloseTo((-1.8 * Math.PI) / 180);
    g.up(1, 500);
    g.down(2, "mouse", 0, 0, 600);
    g.move(2, 10, 0);
    expect(g.move(2, 20, 0).yaw).toBeCloseTo((3 * Math.PI) / 180);
  });

  it("never turns with the joystick's finger", () => {
    const g = new CameraGesture();
    g.down(1, "joystick", 100, 300, 0);
    for (let x = 100; x < 200; x += 5) expect(g.move(1, x, 300)).toMatchObject({ yaw: 0, pitch: 0, zoom: 1 });
  });

  it("makes a pinch of a second finger within 250 ms, and frees the joystick", () => {
    const g = new CameraGesture();
    g.down(1, "joystick", 100, 300, 0);
    g.move(1, 108, 300);
    expect(g.down(2, "canvas", 308, 300, 200).cancelJoystick).toBe(true);
    expect(g.move(2, 508, 300).zoom).toBeCloseTo(0.5);
    g.up(1, 400);
    expect(g.move(2, 600, 300)).toMatchObject({ yaw: 0, zoom: 1 }); // what is left of a pinch turns nothing
  });

  it("walks and looks at once when the second finger comes later or the first has already steered", () => {
    const late = new CameraGesture();
    late.down(1, "joystick", 100, 300, 0);
    expect(late.down(2, "canvas", 600, 300, 300).cancelJoystick).toBe(false);
    late.move(2, 610, 300);
    expect(late.move(2, 620, 300).yaw).toBeGreaterThan(0);
    const steering = new CameraGesture();
    steering.down(1, "joystick", 100, 300, 0);
    steering.move(1, 120, 300);
    expect(steering.down(2, "canvas", 600, 300, 100).cancelJoystick).toBe(false);
    const looking = new CameraGesture();
    looking.down(1, "canvas", 600, 300, 0);
    expect(looking.down(2, "joystick", 100, 300, 50).cancelJoystick).toBe(false);
  });

  it("goes back to the default view on a double tap", () => {
    const g = new CameraGesture();
    const tap = (id: number, x: number, at: number) => {
      g.down(id, "canvas", x, 300, at);
      return g.up(id, at + 60).reset;
    };
    expect(tap(1, 600, 0)).toBe(false);
    expect(tap(2, 610, 200)).toBe(true);
    expect(tap(3, 610, 300)).toBe(false);
    expect(tap(4, 900, 450)).toBe(false);
    expect(tap(5, 900, 1500)).toBe(false);
  });
});
