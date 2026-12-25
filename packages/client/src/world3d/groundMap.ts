import { CLEARING_RADIUS, WORLD_HEIGHT, WORLD_WIDTH, fbm, noise2, smoothstep, type Region, type WorldLayout } from "@petgame/shared";
import { UNIT } from "./coords.ts";
import { COLS, ROWS, REGIONS, STEP, blur, regionWeights, sampleAt, type HeightField } from "./heightfield.ts";
import { BEACH, LAKE_BED, LAND, MUD, SEA_BED, TRAIL, WET_SAND } from "./palettes.ts";

/** Shore distances are kept from -SHORE_RANGE to +SHORE_RANGE units in one byte. */
export const SHORE_RANGE = 8;

/** What the ground looks like, one texel per height sample (RGBA bytes). */
export interface GroundMap {
  /** sRGB colour of the grass; alpha: how deep in the shade of trees. */
  readonly color: Uint8Array;
  /** What lies where nothing grows: rock, snow, dunes, trails, beaches, the beds of the water; alpha: how much it covers the grass. */
  readonly bare: Uint8Array;
  /** How much grass, sand dunes, volcanic rock and snow. */
  readonly kinds: Uint8Array;
  /** Shore distance (0.5 = the shore, above = water), how much of it is fresh water, how much swamp. */
  readonly water: Uint8Array;
}

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mixInto = (out: Rgb, b: Rgb, t: number) => {
  for (let i = 0; i < 3; i++) out[i] += (b[i] - out[i]) * t;
};
const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);

/** Lands with grass on them; the others are drawn over the grass, so where they meet there is a painted edge and not a blur. */
const GREEN: Record<Region, boolean> = { meadow: true, swamp: true, island: true, snow: false, desert: false, volcano: false };

/** Trees darken the ground this far around them (units). */
const SHADE_REACH = 4;

/** How deep each place is in the shade of trees, 0..1: this is what makes a wood out of a clump of trees. */
function treeShade(layout: WorldLayout): Float32Array {
  const shade = new Float32Array(COLS * ROWS), reach = SHADE_REACH / STEP;
  for (const p of layout.props) {
    if (p.kind !== "tree" || p.model === "Cactus" || p.model === "Palm") continue;
    const c0 = (p.x - sampleAt(0)) / (STEP * UNIT), r0 = (p.y - sampleAt(0)) / (STEP * UNIT);
    for (let r = Math.max(0, Math.ceil(r0 - reach)); r <= Math.min(ROWS - 1, r0 + reach); r++) {
      for (let c = Math.max(0, Math.ceil(c0 - reach)); c <= Math.min(COLS - 1, c0 + reach); c++) {
        const near = 1 - ((c - c0) ** 2 + (r - r0) ** 2) / (reach * reach);
        if (near > 0) shade[r * COLS + c] += near * near;
      }
    }
  }
  for (let i = 0; i < shade.length; i++) shade[i] = 1 - Math.exp(-shade[i] * 0.55);
  return shade;
}

/** Paints the ground: lands melting into each other and their woods, and apart from them the bare ground of trails and beaches. */
export function buildGroundMap(layout: WorldLayout, field: HeightField): GroundMap {
  const size = COLS * ROWS;
  const color = new Uint8Array(size * 4), bareColor = new Uint8Array(size * 4), kinds = new Uint8Array(size * 4), water = new Uint8Array(size * 4);
  const weights = regionWeights(layout, 2), shade = treeShade(layout);
  // Hollows are a little darker and crests lighter than the slopes: soft shapes read better from above.
  const level = blur(field.height.slice(), 5, 2);
  const land = Object.fromEntries(Object.entries(LAND).map(([name, p]) => [name, { dark: rgb(p.dark), mid: rgb(p.mid), light: rgb(p.light) }])) as
    Record<keyof typeof LAND, Record<"dark" | "mid" | "light", Rgb>>;
  const beach = Object.fromEntries(REGIONS.map((kind) => [kind, rgb(BEACH[kind])])) as Record<Region, Rgb>;
  const trailColor = rgb(TRAIL), mudColor = rgb(MUD), wetSand = rgb(WET_SAND), seaBed = rgb(SEA_BED), lakeBed = rgb(LAKE_BED);
  const sum: Rgb = [0, 0, 0], one: Rgb = [0, 0, 0], floor: Rgb = [0, 0, 0];

  for (let r = 0, i = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++, i++) {
      const px = sampleAt(c), py = sampleAt(r), x = px / UNIT, z = py / UNIT, shore = field.shore[i], fresh = field.lakeShore[i];
      // The look-up is pushed around by noise, so borders wander instead of following the cells.
      const wc = Math.min(COLS - 1, Math.max(0, c + Math.round((noise2(x * 0.7, z * 0.7) - 0.5) * 6)));
      const wr = Math.min(ROWS - 1, Math.max(0, r + Math.round((noise2(x * 0.7 + 50, z * 0.7) - 0.5) * 6)));
      const j = wr * COLS + wc;
      let trail = 0, mud = 0, green = 0, stark = 0;
      sum[0] = sum[1] = sum[2] = floor[0] = floor[1] = floor[2] = 0;
      if (shore > -3) {
        const patch = fbm(x * 0.09 + 50, z * 0.09 + 50);
        for (const kind of REGIONS) {
          const w = weights[kind][j];
          if (w < 0.004) continue;
          const p = land[kind];
          let lightness = smoothstep(0.28, 0.72, patch);
          if (kind === "meadow") {
            const way = 1 - Math.abs(fbm(x * 0.035 + 20, z * 0.035 + 20) - 0.5) * 2, worn = fbm(x * 0.09 + 100, z * 0.09 + 100);
            trail = w * Math.max(smoothstep(0.935, 0.975, way), smoothstep(0.76, 0.83, worn) * 0.8);
          } else if (kind === "desert") {
            lightness = lightness * 0.35 + 0.5 * smoothstep(-0.25, 0.3, field.height[i] - level[i]);
          } else if (kind === "snow") {
            lightness = 0.35 + lightness * 0.65;
          } else if (kind === "swamp") {
            mud = w * smoothstep(0.55, 0.68, fbm(x * 0.13 + 5, z * 0.13 + 5));
          }
          one[0] = p.dark[0]; one[1] = p.dark[1]; one[2] = p.dark[2];
          mixInto(one, p.mid, Math.min(1, lightness * 2));
          mixInto(one, p.light, Math.max(0, lightness * 2 - 1));
          if (GREEN[kind]) green += w;
          else stark += w;
          const layer = GREEN[kind] ? sum : floor;
          for (let k = 0; k < 3; k++) layer[k] += one[k] * w;
        }
      }
      for (let k = 0; k < 3; k++) {
        sum[k] = green > 0 ? sum[k] / green : land.meadow.mid[k];
        floor[k] = stark > 0 ? floor[k] / stark : trailColor[k];
      }
      // Worn ground in the middle of the camp.
      const camp = Math.hypot(px - WORLD_WIDTH / 2, py - WORLD_HEIGHT / 2) + (noise2(x * 0.8, z * 0.8) - 0.5) * 2.4 * UNIT;
      trail = Math.max(trail, 0.85 * (1 - smoothstep(CLEARING_RADIUS * 0.25, CLEARING_RADIUS * 0.6, camp)));
      const wood = shade[i] * (weights.meadow[j] + weights.swamp[j]);
      mixInto(sum, land.forest.dark, wood * 0.62);
      mixInto(sum, land.forest.light, wood * 0.5 * smoothstep(0.5, 0.7, fbm(x * 0.35 + 9, z * 0.35 + 70)));
      const relief = 1 + Math.min(0.12, Math.max(-0.12, (field.height[i] - level[i]) * 0.55));
      for (let k = 0; k < 3; k++) {
        sum[k] *= relief;
        floor[k] *= relief;
      }

      // What covers the grass, each over the ones before: rock, snow or sand of its land, mud, a trail, the beach.
      let cover = stark;
      if (mud > 0) {
        mixInto(floor, mudColor, smoothstep(0, 0.4, mud - cover));
        cover = Math.max(cover, mud);
      }
      if (trail > 0) {
        mixInto(floor, trailColor, smoothstep(0, 0.4, trail - cover));
        cover = Math.max(cover, trail);
      }
      const wander = (noise2(x * 0.55 + 7, z * 0.55 + 3) - 0.5) * 1.6;
      const atSea = fresh > shore + 0.01, swamp = weights.swamp[i];
      let strand = 0;
      if (atSea) {
        strand = 1 - smoothstep(1.8, 3.6, shore + wander);
        one[0] = one[1] = one[2] = 0;
        for (const kind of REGIONS) for (let k = 0; k < 3; k++) one[k] += beach[kind][k] * weights[kind][i];
        if (shore <= -3) for (let k = 0; k < 3; k++) one[k] = seaBed[k];
        mixInto(one, wetSand, 0.5 * (1 - smoothstep(0.15, 0.8, shore)));
        mixInto(one, seaBed, smoothstep(0.2, 3, -shore) * 0.8);
      } else {
        strand = (1 - smoothstep(0.3, 1.5, shore + wander * 0.5)) * (1 - swamp * 0.45);
        for (let k = 0; k < 3; k++) one[k] = wetSand[k];
        mixInto(one, land.swamp.dark, swamp * 0.8);
        mixInto(one, lakeBed, smoothstep(0, 1.6, -shore) * (1 - swamp) * 0.8);
      }
      // Over bare land the sand comes in softly; over grass its edge is the painted one.
      mixInto(floor, one, cover > 0.05 ? smoothstep(0, 0.5, strand - (1 - Math.min(1, cover)) * 0.3) : 1);
      cover = Math.max(cover, strand);
      const o = i * 4;
      for (let k = 0; k < 3; k++) {
        color[o + k] = Math.min(255, sum[k]);
        bareColor[o + k] = Math.min(255, floor[k]);
      }
      color[o + 3] = byte(wood);
      bareColor[o + 3] = byte(cover);
      kinds[o] = byte(green > 0 ? ((weights.meadow[j] + weights.swamp[j] * 0.85 + weights.island[j]) / green) * smoothstep(-0.2, 0.3, shore) : 0);
      kinds[o + 1] = byte(weights.desert[j] * smoothstep(0.8, 3, shore));
      kinds[o + 2] = byte(weights.volcano[j] * smoothstep(1.5, 4, shore));
      kinds[o + 3] = byte(weights.snow[j] * smoothstep(0.6, 2.4, shore));
      water[o] = byte(0.5 - shore / (2 * SHORE_RANGE));
      water[o + 1] = byte(atSea ? 0 : 1);
      water[o + 2] = byte(swamp * (atSea ? 0 : 1));
    }
  }
  return { color, bare: bareColor, kinds, water };
}
