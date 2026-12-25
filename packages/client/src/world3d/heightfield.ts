import {
  BORDER, CLEARING_RADIUS, TERRAIN_CELL, TERRAIN_KINDS, WORLD_HEIGHT, WORLD_WIDTH, noise2, smoothstep, terrainAt, type Region, type WorldLayout,
} from "@petgame/shared";
import { UNIT, toUnits } from "./coords.ts";

/** Level of the sea, the lakes and the ponds (units). */
export const WATER_Y = -0.12;

/** Distance between two samples (px, units), the same as a terrain cell: samples sit in the middle of cells. */
const CELL = TERRAIN_CELL;
export const STEP = CELL / UNIT;
export const COLS = (WORLD_WIDTH + BORDER * 2) / CELL;
export const ROWS = (WORLD_HEIGHT + BORDER * 2) / CELL;
const SIZE = COLS * ROWS;
/** World position (px) of a sample's column or row. */
export const sampleAt = (index: number): number => (index + 0.5) * CELL - BORDER;

export const REGIONS = TERRAIN_KINDS.filter((k): k is Region => k !== "sea");
/** How much of each region is at each sample; sums to 1 near land, 0 far out at sea. */
export type RegionWeights = Record<Region, Float32Array>;

export interface HeightField {
  /** Height (units) of each sample, row by row. */
  readonly height: Float32Array;
  /** Distance (units) to the nearest shore, sea or lake: positive on land, negative in water. */
  readonly shore: Float32Array;
  /** The same for lakes and ponds alone. */
  readonly lakeShore: Float32Array;
  /** Height above the ground (units) of a position given in px. */
  at(x: number, y: number): number;
}

/** Steepest ground anywhere one can walk; a little under the 0.35 the design allows. */
const STEEPEST = 0.29;
/** The sea floor, and how fast every bed falls away from its shore: the floor is reached 7 units out. */
const SEA_FLOOR = -2.2, BED_SLOPE = 0.3;
/** Height right on the shore line of the layout, a touch above the water. */
const SHORE_Y = -0.1;

/** Distance (samples) from every sample to the nearest one where `site` is `value` (Felzenszwalb and Huttenlocher). */
function distanceTo(site: Uint8Array, value: number): Float32Array {
  const grid = new Float64Array(SIZE), n = Math.max(COLS, ROWS);
  for (let i = 0; i < SIZE; i++) grid[i] = site[i] === value ? 0 : 1e9;
  const f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const line = (start: number, stride: number, length: number) => {
    for (let i = 0; i < length; i++) f[i] = grid[start + i * stride];
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < length; q++) {
      let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * (q - v[k]));
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * (q - v[k]));
      }
      v[++k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < length; q++) {
      while (z[k + 1] < q) k++;
      grid[start + q * stride] = (q - v[k]) ** 2 + f[v[k]];
    }
  };
  for (let c = 0; c < COLS; c++) line(c, COLS, ROWS);
  for (let r = 0; r < ROWS; r++) line(r * COLS, 1, COLS);
  return Float32Array.from(grid, Math.sqrt);
}

/** Averages over a square of `radius` samples each way, `passes` times (three passes are close to a round blur). */
export function blur(data: Float32Array, radius: number, passes: number): Float32Array {
  const temp = new Float32Array(SIZE), width = radius * 2 + 1;
  const line = (from: Float32Array, to: Float32Array, start: number, stride: number, length: number) => {
    const at = (i: number) => from[start + Math.min(length - 1, Math.max(0, i)) * stride];
    let sum = 0;
    for (let i = -radius; i <= radius; i++) sum += at(i);
    for (let i = 0; i < length; i++) {
      to[start + i * stride] = sum / width;
      sum += at(i + radius + 1) - at(i - radius);
    }
  };
  for (let pass = 0; pass < passes; pass++) {
    for (let r = 0; r < ROWS; r++) line(data, temp, r * COLS, 1, COLS);
    for (let c = 0; c < COLS; c++) line(temp, data, c, COLS, ROWS);
  }
  return data;
}

/** Region of every sample as weights that melt into each other over about `radius` samples; the sea takes its neighbours' land. */
export function regionWeights(layout: Pick<WorldLayout, "terrain">, radius: number): RegionWeights {
  const weights = {} as RegionWeights;
  for (const kind of REGIONS) weights[kind] = new Float32Array(SIZE);
  for (let r = 0, i = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++, i++) {
      const kind = terrainAt(layout.terrain, sampleAt(c), sampleAt(r));
      if (kind !== "sea") weights[kind][i] = 1;
    }
  }
  for (const kind of REGIONS) blur(weights[kind], radius, 2);
  for (let i = 0; i < SIZE; i++) {
    let sum = 0;
    for (const kind of REGIONS) sum += weights[kind][i];
    if (sum > 1e-4) for (const kind of REGIONS) weights[kind][i] /= sum;
  }
  return weights;
}

/** Height of a region's land well away from water (units); x, z in units. */
const RELIEF: Record<Region, (x: number, z: number) => number> = {
  meadow: (x, z) => 0.1 + 0.85 * smoothstep(0.22, 0.85, noise2(x / 9.5 + 3, z / 9.5 + 8) * 0.8 + noise2(x / 7 + 40, z / 7) * 0.2),
  swamp: (x, z) => 0.03 + 0.22 * noise2(x / 6 + 11, z / 6 + 31),
  desert: (x, z) => {
    // Dunes: long on the windward side, short on the other.
    const along = (x * 0.92 + z * 0.4) / 15 + noise2(x / 17 + 5, z / 17 + 9) * 1.5;
    const t = along - Math.floor(along);
    const crest = t < 0.68 ? smoothstep(0, 0.68, t) : 1 - smoothstep(0.68, 1, t);
    return 0.12 + 1.15 * crest * (0.45 + 0.55 * noise2(x / 14 + 60, z / 14 + 21));
  },
  snow: (x, z) => {
    const ridge = 1 - Math.abs(noise2(x / 13 + 71, z / 13 + 17) - 0.5) * 2;
    return 0.3 + 1.9 * ridge * ridge * (0.45 + 0.55 * noise2(x / 21 + 7, z / 21 + 77));
  },
  volcano: (x, z) => 0.1 + 1.0 * noise2(x / 8 + 23, z / 8 + 51),
  island: () => 0.8,
};

/** Signed distance (units) to the edge of the lakes, positive outside, with soft corners where circles meet; and how deep the water there gets. */
function lakeShape(layout: WorldLayout): { shore: Float32Array; depth: Float32Array } {
  const shore = new Float32Array(SIZE).fill(99), depth = new Float32Array(SIZE), sum = new Float32Array(SIZE), deep = new Float32Array(SIZE);
  const SHARP = 5, REACH = 5 * UNIT;
  for (const lake of layout.lake) {
    const reach = lake.r + REACH, most = Math.min(1.1, 0.45 * toUnits(lake.r));
    const first = (v: number) => Math.max(0, Math.floor((v - reach + BORDER) / CELL));
    const c1 = Math.min(COLS, Math.ceil((lake.x + reach + BORDER) / CELL)), r1 = Math.min(ROWS, Math.ceil((lake.y + reach + BORDER) / CELL));
    for (let r = first(lake.y); r < r1; r++) {
      for (let c = first(lake.x); c < c1; c++) {
        const inside = toUnits(lake.r - Math.hypot(sampleAt(c) - lake.x, sampleAt(r) - lake.y));
        if (inside < -5) continue;
        const w = Math.exp(inside * SHARP);
        sum[r * COLS + c] += w;
        deep[r * COLS + c] += w * most;
      }
    }
  }
  for (let i = 0; i < SIZE; i++) {
    if (sum[i] === 0) continue;
    shore[i] = -Math.log(sum[i]) / SHARP;
    depth[i] = deep[i] / sum[i];
  }
  return { shore, depth };
}

/** Lowers walkable ground wherever it is steeper than STEEPEST, from the low side up. */
function limitSlopes(height: Float32Array, walkable: Uint8Array): void {
  const side = STEEPEST * STEP, corner = side * Math.SQRT2;
  const from = (i: number, j: number, rise: number) => {
    if (walkable[j] && height[i] > height[j] + rise) height[i] = height[j] + rise;
  };
  for (let round = 0; round < 3; round++) {
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        const i = r * COLS + c;
        if (!walkable[i]) continue;
        from(i, i - 1, side);
        from(i, i - COLS, side);
        from(i, i - COLS - 1, corner);
        from(i, i - COLS + 1, corner);
      }
    }
    for (let r = ROWS - 2; r > 0; r--) {
      for (let c = COLS - 2; c > 0; c--) {
        const i = r * COLS + c;
        if (!walkable[i]) continue;
        from(i, i + 1, side);
        from(i, i + COLS, side);
        from(i, i + COLS + 1, corner);
        from(i, i + COLS - 1, corner);
      }
    }
  }
}

/** Shapes the land from the world's layout: the same layout always gives the same ground. */
export function buildHeightField(layout: WorldLayout): HeightField {
  const isSea = new Uint8Array(SIZE);
  for (let r = 0, i = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++, i++) isSea[i] = terrainAt(layout.terrain, sampleAt(c), sampleAt(r)) === "sea" ? 1 : 0;
  }
  const toLand = distanceTo(isSea, 0), toSea = distanceTo(isSea, 1);
  const coast = new Float32Array(SIZE);
  for (let i = 0; i < SIZE; i++) coast[i] = (isSea[i] ? 0.5 - toLand[i] : toSea[i] - 0.5) * STEP;
  blur(coast, 1, 2); // the square cells become curves
  const lakes = lakeShape(layout);
  const weights = regionWeights(layout, 5);

  const height = new Float32Array(SIZE), shore = new Float32Array(SIZE), walkable = new Uint8Array(SIZE);
  const center = { x: toUnits(WORLD_WIDTH / 2), z: toUnits(WORLD_HEIGHT / 2) }, volcano = layout.volcano;
  for (let r = 0, i = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++, i++) {
      const px = sampleAt(c), py = sampleAt(r), x = toUnits(px), z = toUnits(py), sea = coast[i], lake = lakes.shore[i];
      shore[i] = Math.min(sea, lake);
      if (sea <= 0) {
        height[i] = Math.max(SEA_FLOOR, SHORE_Y + sea * BED_SLOPE);
        continue;
      }
      let land = 0;
      for (const kind of REGIONS) {
        const w = weights[kind][i];
        if (w > 0.002) land += w * (kind === "island" ? 0.1 + 0.7 * smoothstep(1, 9, sea) : RELIEF[kind](x, z));
      }
      land += 0.9 * (1 - smoothstep(volcano.r * 0.8, volcano.r + 6 * UNIT, Math.hypot(px - volcano.x, py - volcano.y)));
      const camp = Math.hypot(x - center.x, z - center.z), clearing = toUnits(CLEARING_RADIUS);
      land = 0.26 + (land - 0.26) * smoothstep(clearing + 0.5, clearing + 9, camp);
      const beach = 0.02 + 0.11 * Math.min(3, sea);
      land = beach + (land - beach) * smoothstep(1.5, 8, sea);
      if (lake <= 0) {
        height[i] = SHORE_Y - Math.min(lakes.depth[i], -lake * BED_SLOPE);
      } else {
        land = 0.04 + (land - 0.04) * smoothstep(0.4, 4, lake);
        height[i] = Math.min(land, SHORE_Y + shore[i] * BED_SLOPE);
        walkable[i] = 1;
      }
    }
  }
  limitSlopes(height, walkable);
  const smooth = blur(height.slice(), 1, 1);
  for (let i = 0; i < SIZE; i++) if (shore[i] > 0.8 || shore[i] < -1) height[i] = smooth[i];
  return { height, shore, lakeShore: lakes.shore, at: (x, y) => sample(height, x, y) };
}

/** Reads a field between its samples (px in; bilinear, like the GPU does). */
export function sample(field: Float32Array, x: number, y: number): number {
  const u = Math.min(COLS - 1.001, Math.max(0, (x + BORDER) / CELL - 0.5)), v = Math.min(ROWS - 1.001, Math.max(0, (y + BORDER) / CELL - 0.5));
  const c = Math.floor(u), r = Math.floor(v), fx = u - c, fy = v - r, i = r * COLS + c;
  const top = field[i] + (field[i + 1] - field[i]) * fx, low = field[i + COLS] + (field[i + COLS + 1] - field[i + COLS]) * fx;
  return top + (low - top) * fy;
}
