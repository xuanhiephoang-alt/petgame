import { describe, expect, it } from "vitest";
import { cameraToWorld } from "../view/steer.ts";
import { CameraRig, PITCH, ZOOM, framing, restingNameTop, tiltFor } from "./cameraRig.ts";

const DEG = Math.PI / 180;
const flat = () => 0;
const rigFor = (width: number, height: number, ground: (x: number, z: number) => number = flat) => {
  const rig = new CameraRig(ground);
  rig.resize(width, height);
  return rig;
};
/** A figure with hair and hat (px). */
const TALLEST = 46;

describe("CameraRig", () => {
  it("keeps the player in the middle, whichever way it is turned", () => {
    const at = { x: 0, y: 0 };
    for (const [w, h] of [[1280, 720], [390, 844], [844, 390]]) {
      const rig = rigFor(w, h);
      for (const yaw of [0, 1, 2.5, -1.2]) {
        rig.yaw = yaw;
        rig.follow(3200, 2384);
        expect(rig.toScreen(3200, 2400, 0.9 * 32, at)).toBe(true);
        expect(at.x).toBeCloseTo(w / 2);
        expect(at.y).toBeCloseTo(h / 2);
        expect(rig.toScreen(3200, 2400, 0, at)).toBe(true);
        expect(at.x).toBeCloseTo(w / 2);
        expect(at.y).toBeGreaterThan(h / 2);
      }
    }
  });

  it("walking up the screen goes up the screen", () => {
    const rig = rigFor(1280, 720), at = { x: 0, y: 0 }, way = { x: 0, y: 0 };
    for (const yaw of [0, 0.7, 2, -2.6]) {
      rig.yaw = yaw;
      rig.follow(3200, 2384);
      cameraToWorld(0, -1, yaw, way);
      rig.toScreen(3200 + way.x * 100, 2400 + way.y * 100, 0, at);
      expect(Math.abs(at.x - 640)).toBeLessThan(12);
      expect(at.y).toBeLessThan(330);
      cameraToWorld(1, 0, yaw, way);
      rig.toScreen(3200 + way.x * 100, 2400 + way.y * 100, 0, at);
      expect(at.x).toBeGreaterThan(740);
    }
  });

  it("pins nothing behind the camera or far away", () => {
    const rig = rigFor(1280, 720), at = { x: 0, y: 0 };
    rig.follow(3200, 2384);
    expect(rig.toScreen(3200, 2400 + 40 * 32, 0, at)).toBe(false);
    expect(rig.toScreen(3200, 2400 - 80 * 32, 0, at)).toBe(false);
  });

  it("frames phones and desktops as designed", () => {
    const lens = { fov: 0, distance: 0 };
    expect(framing(390 / 844, lens).distance).toBeCloseTo(22, 0);
    expect(lens.fov / DEG).toBeCloseTo(50, 0);
    for (const aspect of [1, 16 / 9, 844 / 390]) expect(framing(aspect, lens)).toEqual({ fov: 40 * DEG, distance: 12 });
    expect(rigFor(1280, 720).pixelZoom * 32).toBeCloseTo(82.4, 0);
  });

  it("leaves room for two notices above my name on a tall phone", () => {
    expect(restingNameTop(390, 844, TALLEST)).toBeGreaterThanOrEqual(356);
    expect(restingNameTop(390, 844, TALLEST)).toBeLessThan(422);
    expect(restingNameTop(844, 390, TALLEST)).toBeGreaterThan(80);
    expect(restingNameTop(844, 390, TALLEST)).toBeLessThan(195);
  });

  it("holds tilt and zoom within their limits", () => {
    const rig = rigFor(1280, 720);
    rig.turn(0, 9, 100);
    expect([rig.pitch, rig.zoom]).toEqual([PITCH.most, ZOOM.far]);
    rig.turn(0, -9, 0.001);
    expect([rig.pitch, rig.zoom]).toEqual([PITCH.least, ZOOM.near]);
    expect(tiltFor(PITCH.normal, 1)).toBe(PITCH.normal);
    expect(tiltFor(PITCH.normal, ZOOM.near) / DEG).toBeCloseTo(40);
    expect(tiltFor(PITCH.normal, ZOOM.far) / DEG).toBeCloseTo(54);
    expect(tiltFor(PITCH.least, ZOOM.near)).toBe(PITCH.least);
  });

  it("stays above the hills behind the player", () => {
    const rig = rigFor(1280, 720, (_x, z) => (z > 80 ? 9 : 0));
    rig.pitch = PITCH.least;
    const pose = rig.follow(3200, 2384);
    expect(pose.eyeZ).toBeGreaterThan(80);
    expect(pose.eyeY).toBeCloseTo(9.6);
  });

  it("turns with the keys, gently, and glides back to exactly north", () => {
    const rig = rigFor(1280, 720);
    rig.step(1, 1 / 60);
    expect(rig.yaw).toBeGreaterThan(0);
    expect(rig.yaw).toBeLessThan((110 * DEG) / 60 / 2);
    for (let i = 0; i < 60; i++) rig.step(1, 1 / 60);
    expect(rig.yaw / DEG).toBeGreaterThan(95);
    for (let i = 0; i < 20; i++) rig.step(0, 1 / 60);
    const still = rig.yaw;
    rig.step(0, 1 / 60);
    expect(rig.yaw).toBe(still);
    rig.turn(0, -0.3, 1.3);
    rig.reset();
    for (let i = 0; i < 25; i++) rig.step(0, 1 / 60);
    expect([rig.yaw, rig.pitch, rig.zoom]).toEqual([0, PITCH.normal, 1]);
  });
});
