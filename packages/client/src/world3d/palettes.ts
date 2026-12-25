import { Color } from "three";
import { terrainAt, type Region, type Terrain, type TerrainKind } from "@petgame/shared";
import { UNIT } from "./coords.ts";

/** Colours of one kind of land (docs/design/3d.md, section 2.1). */
export interface LandPalette {
  readonly dark: string;
  readonly mid: string;
  readonly light: string;
  /** Grass blades, root and tip. */
  readonly grass: readonly [string, string];
}

export const LAND: Record<Region | "forest", LandPalette> = {
  meadow: { dark: "#5f9e3e", mid: "#76b64a", light: "#9acb58", grass: ["#4e8f35", "#b6dd62"] },
  forest: { dark: "#4b7a36", mid: "#5c8c3e", light: "#8c7a45", grass: ["#3c6e2e", "#8dbb4c"] },
  swamp: { dark: "#4f5d2f", mid: "#66753c", light: "#7e8f3e", grass: ["#445c2a", "#93a84a"] },
  desert: { dark: "#dcb06e", mid: "#f0cf8a", light: "#f8e2ae", grass: ["#b59a4c", "#dcc878"] },
  snow: { dark: "#b9cde6", mid: "#d4e2f0", light: "#f4f8fc", grass: ["#b9c4b4", "#c9d3c4"] },
  volcano: { dark: "#433c39", mid: "#5d5450", light: "#75675f", grass: ["#5a4a3c", "#a0643a"] },
  island: { dark: "#6fb044", mid: "#86c752", light: "#a6d964", grass: ["#5aa03a", "#c6e66e"] },
};

export const TRAIL = "#c4a36c";
/** Wet earth between the ponds of the swamp. */
export const MUD = "#6b5f3c";
/** The strip between each land and the sea. */
export const BEACH: Record<Region, string> = {
  meadow: "#efd9a0", desert: "#f3dda6", island: "#efd9a0", swamp: "#b3a56c", snow: "#d6dbdc", volcano: "#6f625b",
};
export const WET_SAND = "#d9bf86";
export const SEA_BED = "#3a8fae";
export const LAKE_BED = "#4aa3a5";
export const LAVA = { edge: "#ff6a1a", core: "#ffd36b" };

/** Water from the shore to the deep. */
export const WATER = {
  sea: ["#6fe0d6", "#2fb3c9", "#1c6fa8"],
  lake: ["#8fdcc8", "#56b8ba", "#2c8fa6"],
  swamp: ["#8a9a5a", "#55744a", "#27483a"],
  foam: "#f4ffff",
} as const;

/** Haze over each kind of land: its colour, and where it begins and hides everything (units around the player, at the medium level). */
const HAZE: Record<TerrainKind, { color: Color; near: number; far: number }> = {
  meadow: { color: new Color("#cfe9f2"), near: 22, far: 44 },
  swamp: { color: new Color("#a9b89a"), near: 12, far: 34 },
  desert: { color: new Color("#f6e0b5"), near: 24, far: 48 },
  snow: { color: new Color("#e3eef8"), near: 16, far: 38 },
  volcano: { color: new Color("#d9b8a4"), near: 16, far: 38 },
  island: { color: new Color("#cdeff5"), near: 26, far: 52 },
  sea: { color: new Color("#c6e8f4"), near: 28, far: 56 },
};

export interface BiomeLook {
  /** Colour of the haze by day. */
  readonly haze: Color;
  near: number;
  far: number;
}

export const emptyBiomeLook = (): BiomeLook => ({ haze: new Color(), near: 22, far: 44 });

/** Rings around the player (px) and spots on each: enough to melt one land's air into the next. */
const RINGS = [0, 3, 6, 9].map((units) => units * UNIT);
const SPOTS = 8;

/** The air around a place (px): the average of the lands within 9 units, so it changes gradually across a border. */
export function biomeLook(terrain: Terrain, x: number, y: number, out: BiomeLook): BiomeLook {
  out.haze.setRGB(0, 0, 0);
  out.near = out.far = 0;
  let sum = 0;
  for (let ring = 0; ring < RINGS.length; ring++) {
    const spots = ring ? SPOTS : 1, weight = (RINGS.length - ring) / spots;
    for (let s = 0; s < spots; s++) {
      const angle = ((s + ring / 2) / spots) * Math.PI * 2;
      const air = HAZE[terrainAt(terrain, x + Math.cos(angle) * RINGS[ring], y + Math.sin(angle) * RINGS[ring])];
      out.haze.r += air.color.r * weight;
      out.haze.g += air.color.g * weight;
      out.haze.b += air.color.b * weight;
      out.near += air.near * weight;
      out.far += air.far * weight;
      sum += weight;
    }
  }
  out.haze.multiplyScalar(1 / sum);
  out.near /= sum;
  out.far /= sum;
  return out;
}
