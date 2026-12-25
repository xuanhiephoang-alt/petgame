import { describe, expect, it } from "vitest";
import { Color } from "three";
import { defaultWorld } from "@petgame/shared";
import { dayAt, emptyDayLook, sunDirection, type DayLook } from "./dayPalette.ts";
import { biomeLook, emptyBiomeLook } from "./palettes.ts";

const at = (t: number) => dayAt(t, emptyDayLook());
const numbers = (l: DayLook) => [
  l.sunPower, l.fillPower, l.hazeMix, l.exposure, ...l.sky.toArray(), ...l.ground.toArray(), ...l.zenith.toArray(), ...l.horizon.toArray(), ...l.haze.toArray(),
];

describe("dayAt", () => {
  it("hits the moments of the design", () => {
    const noon = at(0.3);
    expect(noon.sunPower).toBeCloseTo(2.8);
    expect(noon.sunUp).toBeCloseTo(58);
    expect(noon.sunSide).toBeCloseTo(45);
    expect(noon.moon).toBe(0);
    expect(noon.sun.getHexString()).toBe("fff0cf");
    expect(noon.zenith.getHexString()).toBe("3e97e4");
    const night = at(0.76);
    expect(night.sunPower).toBeCloseTo(0.75);
    expect(night.sunUp).toBeCloseTo(48);
    expect(night.moon).toBe(1);
    expect(night.horizon.getHexString()).toBe("33467e");
    expect(at(0.68).hazeMix).toBeCloseTo(0.6);
  });

  it("runs on without a jump, over midnight too", () => {
    const step = 0.0005;
    let before = numbers(at(-step));
    for (let t = 0; t < 1.001; t += step) {
      const now = numbers(at(t));
      now.forEach((v, i) => expect(Math.abs(v - before[i])).toBeLessThan(0.05));
      before = now;
    }
    expect(numbers(at(0))).toEqual(numbers(at(1)));
  });

  it("swaps the sun and the moon only while both are out", () => {
    expect(at(0.72).sunPower).toBe(0);
    expect(at(0.7199).sunPower).toBeLessThan(0.02);
    let before = at(0);
    for (let t = 0; t <= 1; t += 0.001) {
      const now = at(t);
      if (now.sunPower > 0) expect(now.sunUp).toBeGreaterThan(5);
      if (Math.abs(now.sunSide - before.sunSide) > 5) expect(Math.min(now.sunPower, before.sunPower)).toBeLessThan(0.06);
      before = now;
    }
  });

  it("lights the south side of things, the one the camera sees", () => {
    const d = { x: 0, y: 0, z: 0 };
    for (const t of [0.08, 0.2, 0.3, 0.45, 0.76, 0.85, 0.93]) {
      sunDirection(at(t), d);
      expect(d.z).toBeGreaterThan(0.1);
      expect(d.x ** 2 + d.y ** 2 + d.z ** 2).toBeCloseTo(1);
    }
    sunDirection(at(0.3), d);
    expect(d.x).toBeLessThan(0); // from the west
    sunDirection(at(0.68), d);
    expect(d.x).toBeCloseTo(-Math.cos((14 * Math.PI) / 180));
  });
});

describe("biomeLook", () => {
  const { layout } = defaultWorld();

  it("is the land's own air in its middle", () => {
    const look = biomeLook(layout.terrain, layout.regions.desert.x, layout.regions.desert.y, emptyBiomeLook());
    expect(look.haze.getHexString()).toBe(new Color("#f6e0b5").getHexString());
    expect([look.near, look.far]).toEqual([24, 48]);
  });

  it("changes a little at a time on the way from the meadow to the snow", () => {
    const a = biomeLook(layout.terrain, 3200, 2400, emptyBiomeLook()), b = emptyBiomeLook();
    for (let y = 2400; y > layout.regions.snow.y; y -= 8) {
      biomeLook(layout.terrain, 3200, y, b);
      expect(Math.abs(b.near - a.near)).toBeLessThan(2.5);
      expect(Math.abs(b.haze.r - a.haze.r)).toBeLessThan(0.08);
      a.near = b.near;
      a.haze.copy(b.haze);
    }
    expect(b.near).toBeCloseTo(16);
  });
});
