import { describe, expect, it } from "vitest";
import { DirectionalLight, PointLight, Scene, Vector3, type WebGLRenderer } from "three";
import { defaultWorld } from "@petgame/shared";
import type { LanternSpot } from "../view/types.ts";
import { Atmosphere, air } from "./atmosphere.ts";
import type { GroundUniforms } from "./groundTextures.ts";
import { WorldLights } from "./lights.ts";
import { QUALITY } from "./quality.ts";

const setup = (dayTime: number, level: keyof typeof QUALITY) => {
  const scene = new Scene(), lights = new WorldLights(scene, {} as GroundUniforms);
  const sky = new Atmosphere(defaultWorld().layout.terrain, scene, {} as WebGLRenderer);
  lights.setQuality(QUALITY[level]);
  sky.update(dayTime, 3200, 2400, 12, QUALITY[level], 0.016);
  const lamps = () => scene.children.filter((o): o is PointLight => o instanceof PointLight);
  const sun = scene.children.find((o): o is DirectionalLight => o instanceof DirectionalLight)!;
  return { lights, sky, lamps, sun };
};
const lantern = (x: number): LanternSpot => ({ x, y: 2400, lift: 20, radius: 200, color: 0xffd9a0, strength: 1 });

describe("WorldLights", () => {
  it("moves the shadow in whole texels as the player walks", () => {
    const { lights, sky, sun } = setup(0.3, "high"), to = air.uSunDirection.value;
    const across = new Vector3(to.z, 0, -to.x).normalize(), along = new Vector3().crossVectors(to, across), texel = 34 / 2048;
    for (let x = 100; x < 101; x += 0.0137) {
      lights.update(sky, x, 0.3, 75 + x * 0.3, [], 0, () => 0);
      for (const axis of [across, along]) {
        const steps = sun.target.position.dot(axis) / texel;
        expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-3);
      }
      expect(sun.target.position.distanceTo(new Vector3(x, 0.3, 75 + x * 0.3))).toBeLessThan(texel);
    }
  });

  it("hands its lamps to the nearest lanterns at night, and never changes their number", () => {
    const { lights, sky, lamps } = setup(0.85, "medium");
    const lanterns = [3900, 3210, 3500, 3300, 3400, 3250].map(lantern);
    lights.update(sky, 100, 0, 75, lanterns, lanterns.length, () => 0);
    expect(lamps().map((l) => l.position.x * 32)).toEqual([3210, 3250, 3300, 3400]);
    expect(lamps().every((l) => l.intensity > 0)).toBe(true);
    lights.update(sky, 100, 0, 75, lanterns, 1, () => 0);
    expect(lamps().map((l) => l.intensity > 0)).toEqual([true, false, false, false]);
  });

  it("puts the lamps out by day", () => {
    const { lights, sky, lamps } = setup(0.3, "medium");
    lights.update(sky, 100, 0, 75, [lantern(3200)], 1, () => 0);
    expect(lamps()).toHaveLength(4);
    expect(lamps().every((l) => l.intensity === 0)).toBe(true);
  });

  it("gives the old shadow map back when the level drops", () => {
    const { lights, sun } = setup(0.3, "medium"), given: string[] = [];
    for (const level of ["medium", "low"] as const) {
      sun.shadow.map = { dispose: () => given.push(level) } as unknown as typeof sun.shadow.map;
      lights.setQuality(QUALITY[level]);
      expect(sun.shadow.map).toBeNull();
    }
    expect(given).toEqual(["medium", "low"]);
    expect(sun.castShadow).toBe(false);
  });
});
