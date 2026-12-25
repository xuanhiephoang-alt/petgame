import { Color, Fog, Vector3, type Scene, type WebGLRenderer } from "three";
import { daylight, type Terrain } from "@petgame/shared";
import { dayAt, emptyDayLook, sunDirection, type DayLook } from "./dayPalette.ts";
import { look } from "./look/index.ts";
import { biomeLook, emptyBiomeLook, type BiomeLook } from "./palettes.ts";
import type { Quality } from "./quality.ts";

/** Uniforms of the light and the air, shared by ground, water and sky; rewritten every frame. */
export const air = {
  uSunDirection: { value: new Vector3(0, 1, 0) },
  /** Colour times strength. */
  uSunLight: { value: new Color() },
  uZenith: { value: new Color() },
  uHorizon: { value: new Color() },
  uHaze: { value: new Color() },
  /** 0 by day, 1 in full night; and 1 while the moon is up instead of the sun. */
  uNight: { value: 0 },
  uMoon: { value: 0 },
  /** Where the haze hides everything (units from the camera). */
  uFar: { value: 60 },
};

/** Seconds for the air of a new land to come in. */
const LAND_EASE = 1.8;
/** The reach (units) the haze distances of the palettes are for. */
const PALETTE_REACH = 36;
const DAY_RIM = 0.55, NIGHT_RIM = 0.25;

/** The day's light and the land's air together: haze, exposure, and the uniforms above. */
export class Atmosphere {
  readonly day: DayLook = emptyDayLook();
  private readonly here: BiomeLook = emptyBiomeLook();
  private readonly shown: BiomeLook = emptyBiomeLook();
  private readonly fog = new Fog("#cfe9f2", 30, 60);
  private settled = false;

  constructor(private readonly terrain: Terrain, private readonly scene: Scene, private readonly renderer: WebGLRenderer) {
    scene.fog = this.fog;
  }

  /** (x, y): the player (px); `distance`: how far the camera is from them (units), as the haze is measured from the player. */
  update(dayTime: number, x: number, y: number, distance: number, quality: Quality, dt: number): void {
    const { day, here, shown } = this;
    dayAt(dayTime, day);
    biomeLook(this.terrain, x, y, here);
    const k = this.settled ? 1 - Math.exp(-dt / LAND_EASE) : 1;
    this.settled = true;
    shown.haze.lerp(here.haze, k);
    shown.near += (here.near - shown.near) * k;
    shown.far += (here.far - shown.far) * k;

    const night = 1 - daylight(dayTime), reach = quality.reach / PALETTE_REACH;
    sunDirection(day, air.uSunDirection.value);
    air.uSunLight.value.copy(day.sun).multiplyScalar(day.sunPower);
    air.uZenith.value.copy(day.zenith);
    // What is left of the land's own colour dims with the light, or the night would be misty grey.
    air.uHaze.value.copy(shown.haze).multiplyScalar(1 - 0.75 * night).lerp(day.haze, day.hazeMix);
    // The lowest sky takes some of the land's own air: dusty over the desert, green over the swamp.
    air.uHorizon.value.copy(day.horizon).lerp(air.uHaze.value, 0.35);
    air.uNight.value = night;
    air.uMoon.value = day.moon;
    look.rimColor.value.copy(day.sun).lerp(day.sky, 0.25);
    look.rimStrength.value = DAY_RIM + (NIGHT_RIM - DAY_RIM) * night;

    this.fog.color.copy(air.uHaze.value);
    this.fog.near = distance + shown.near * reach;
    this.fog.far = air.uFar.value = distance + shown.far * reach;
    this.renderer.toneMappingExposure = day.exposure;
  }

  /** Where the haze hides everything (units from the camera). */
  get far(): number {
    return this.fog.far;
  }

  dispose(): void {
    this.scene.fog = null;
  }
}
