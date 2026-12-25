import { coats, mix, noise3, op, pair, part, prim, region, seen, seenHex, smoothstep, type Sdf, type Stroke, type Vec3 } from "../lib/index.ts";
import { fine, spots, strokes } from "./marks.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { leaf } from "./plants.ts";
import { skeleton } from "./plans.ts";
import { blot, moss, mossPaint } from "./stones.ts";

const { ellipsoid, flame, roundBox, roundCone, tube } = prim;

const STONE = seen("#abaeae"), STONE_LOW = seen("#74758a"), LIGHT = seen("#c0c1bd"), DARK = seen("#878993"), CHIP = seen("#dbd2c4"), CHIP_LOW = seen("#b2a89f");
const MOSS = seen("#a3c75c"), MOSS_LOW = seen("#5f9440"), LEAF = seen("#9ace5c"), LEAF_LOW = seen("#5fa548"), VEIN = seen("#4a7d38"), STEM = seen("#9a7358"), BROW = seen("#5c585c"), LINE = seen("#56444b"), BLUSH = seen("#ef9f9b");

// A boulder: a few big lumps with dents between them.
const boulder = op.noise(op.smoothUnion(0.09,
  ellipsoid([0, 0.46, 0], [0.33, 0.35, 0.305]), ellipsoid([0.06, 0.62, -0.02], [0.235, 0.21, 0.225]), ellipsoid([-0.06, 0.6, 0.01], [0.225, 0.2, 0.225]),
  ellipsoid([-0.18, 0.37, 0.06], [0.175, 0.2, 0.2]), ellipsoid([0.19, 0.4, -0.05], [0.165, 0.2, 0.22]), ellipsoid([0.02, 0.42, -0.2], [0.23, 0.19, 0.13]), ellipsoid([0.03, 0.33, 0.13], [0.24, 0.19, 0.18])), 0.013, 6, 9);
const legShape = op.noise(op.smoothUnion(0.03, roundCone([0.14, 0.2, 0.0], [0.142, 0.07, 0.003], 0.09, 0.076), roundBox([0.143, 0.046, 0.014], [0.077, 0.044, 0.084], 0.036)), 0.004, 12, 5);
const armShape = op.noise(op.smoothUnion(0.03, roundCone([0.31, 0.4, 0], [0.392, 0.25, 0.03], 0.058, 0.062), ellipsoid([0.398, 0.225, 0.045], [0.056, 0.07, 0.075]), ellipsoid([0.35, 0.205, 0.1], [0.027, 0.042, 0.03])), 0.004, 13, 8);
const floor: Sdf = (_x, y) => y - 0.003;

/** Paler stones stuck in it, half out. */
const chip = (at: Vec3, size: Vec3, rot: Vec3): Sdf => op.noise(op.rotate(roundBox(at, size, Math.min(...size) * 0.55), rot, at), 0.006, 14, at[0] * 20);
const chips = op.union(
  chip([-0.2, 0.3, 0.215], [0.09, 0.06, 0.05], [0.25, -0.55, -0.35]), chip([0.2, 0.32, 0.21], [0.066, 0.038, 0.045], [0.2, 0.6, 0.5]), chip([-0.265, 0.545, 0.155], [0.028, 0.025, 0.03], [0, -0.9, 0.3]),
  chip([-0.195, 0.725, 0.09], [0.05, 0.035, 0.05], [0, -0.5, 0.6]), chip([0.265, 0.69, -0.05], [0.03, 0.04, 0.055], [0, 0.2, 0.5]), chip([0.2, 0.62, -0.185], [0.07, 0.062, 0.04], [-0.2, -0.75, 0.2]),
  chip([-0.29, 0.665, -0.03], [0.026, 0.034, 0.03], [0, 0.2, -0.4]), chip([0.29, 0.29, 0.13], [0.025, 0.022, 0.03], [0, 0.9, 0.2]));

/** Moss cap: its rim hangs down in lobes, furthest over the forehead. */
const rim = (x: number, z: number): number => {
  const a = Math.atan2(x, z);
  return 0.775 - 0.022 * Math.sin(a * 5 + 0.6) - 0.014 * Math.sin(a * 9 + 2) - 0.02 * Math.cos(a);
};
const capMark: Sdf = (x, y, z) => (rim(x, z) - y) * 0.8;
const cap = moss(boulder, capMark, { min: [-0.36, 0.68, -0.34], max: [0.36, 0.95, 0.34] }, 0.032);
const PATCHES = [blot([-0.22, 0.31, -0.2], [0.09, 0.075, 0.1], 3, 0.45), blot([0.21, 0.29, -0.21], [0.1, 0.085, 0.1], 4, 0.45), blot([-0.235, 0.67, -0.14], [0.07, 0.08, 0.08], 6, 0.45), blot([0.3, 0.5, 0.05], [0.05, 0.05, 0.055], 8, 0.4)];
const patchMark: Sdf = (x, y, z) => Math.min(...PATCHES.map((f) => f(x, y, z)));
const patches = moss(boulder, patchMark, { min: [-0.4, 0.15, -0.38], max: [0.4, 0.8, 0.16] }, 0.018);
const greens = op.union(cap, patches);

const stem = tube([[0, 0.8, 0], [0.004, 0.88, 0.002], [-0.004, 0.932, 0.004]], [0.014, 0.0125, 0.012], 10);
const big = leaf({ at: [-0.002, 0.925, 0.004], rot: [0.5, 0, -0.95], length: 0.122, wide: 0.04, half: 0.0135, bend: -0.012, cup: 0.012 }), small = leaf({ at: [-0.004, 0.925, 0.004], rot: [0.5, 0, 1.15], length: 0.094, wide: 0.032, half: 0.0135, bend: -0.01, cup: 0.01 });
const sprout = op.union(big.shape, small.shape);

/** Bushy brows: tufts lying side by side. */
const brow = op.smoothUnion(0.014, ...([[0.075, 0.622, 0.07, 0.668], [0.108, 0.637, 0.118, 0.69], [0.145, 0.636, 0.168, 0.684], [0.18, 0.622, 0.218, 0.652], [0.195, 0.607, 0.232, 0.612]] as const).map(([x0, y0, x1, y1]) =>
  flame([x0, y0, zOf(x0)], [x1, y1, zOf(x1)], 0.03, [0, 0.004, 0.006])), tube([[0.075, 0.624, zOf(0.075)], [0.135, 0.638, zOf(0.135)], [0.205, 0.612, zOf(0.205)]], [0.022, 0.027, 0.02], 12));
function zOf(x: number): number { return 0.272 - 1.5 * x * x; }
const brows = op.mirrorX(brow);

const body = op.smoothUnion(0.03, boulder, op.mirrorX(legShape), op.mirrorX(armShape));
/** Grain of the stone: paler and darker flecks over the shade below. */
const stone = (p: Vec3): Vec3 => {
  const n = noise3(p[0] * 8, p[1] * 8, p[2] * 8, 11);
  return mix(mix(STONE_LOW, STONE, smoothstep(0.08, 0.5, p[1])), n > 0 ? LIGHT : DARK, Math.min(0.5, Math.abs(n) * 0.8));
};
const mossy: Sdf = region(greens, body, chips, brows);
const coat = coats(stone, [
  { where: region(chips, body, greens), paint: (p) => mix(CHIP_LOW, CHIP, smoothstep(-0.35, 0.35, noise3(p[0] * 9, p[1] * 9, p[2] * 9, 2) + (p[1] % 0.2) * 2)) },
  { where: mossy, paint: (p) => (p[1] > 0.7 ? mossPaint(MOSS, MOSS_LOW, 0.74, 0.86)(p) : mossPaint(MOSS, MOSS_LOW, 0.2, 0.45)(p)) },
  { where: region(brows, body), paint: BROW },
  { where: region(stem, greens, sprout), paint: STEM },
  { where: region(sprout, stem, greens), paint: (p) => mix(LEAF_LOW, LEAF, smoothstep(0.1, 0.8, p[0] > 0 ? big.on(p)[1] : small.on(p)[1])) },
]);
const crack = (points: Vec3[], bone?: string): Stroke => fine({ points, radius: 0.0055, color: LINE, ...(bone && { bone }), taper: 0.25, lift: 0.05 } as Stroke);

export const pebblet: PalModel = {
  id: "pebblet",
  plan: "biped",
  radius: 0.3,
  eye: {
    top: "#33141e", bottom: "#955a66", ring: "#2c121a", pupil: "#16070d", white: "#fffaf6", lash: "#3a262c", lid: seenHex("#a9a6a4"),
    iris: [0.93, 0.94], inward: 0, aspect: 1, pupilSize: 0.56, line: 0.13,
  },
  palette: { coat: "#a9a6a5", moss: "#8fb653", stones: "#d6cabf" },
  spec: {
    name: "pebblet",
    step: 0.01,
    tris: { lod0: 7700, lod1: 1590 },
    ao: 0.85,
    skeleton: skeleton("biped", {
      hips: [0, 0.2, 0], chest: [0, 0.3, 0], head: [0, 0.42, 0], jaw: [0, 0.455, 0.31], "eye*": [0.13, 0.545, 0.24], "ear*": [0.2, 0.72, 0],
      top1: [0, 0.86, 0], top2: [0, 0.915, 0.003], "arm*": [0.31, 0.4, 0], "leg*1": [0.14, 0.2, 0], "leg*2": [0.142, 0.06, 0.004],
      tail1: [0, 0.2, -0.2], tail2: [0, 0.2, -0.24], tail3: [0, 0.2, -0.27], tail4: [0, 0.2, -0.3],
    }),
    layers: [
      {
        name: "clay",
        ...coat,
        parts: [
          part("low", ellipsoid([0, 0.25, 0], [0.24, 0.1, 0.22]), { bone: "hips", tau: 0.1 }),
          part("mid", ellipsoid([0, 0.37, 0], [0.3, 0.13, 0.27]), { bone: "chest", blend: 0.05, tau: 0.1 }),
          part("high", ellipsoid([0, 0.62, 0], [0.24, 0.17, 0.23]), { bone: "head", blend: 0.05, tau: 0.1 }),
          part("boulder", boulder, { lying: true, blend: 0.02 }),
          ...pair("leg", legShape, { bone: "leg*1", blend: 0.02, tau: 0.03 }),
          ...pair("foot", roundBox([0.143, 0.046, 0.014], [0.077, 0.044, 0.084], 0.036), { bone: "leg*2", blend: 0.01, tau: 0.02, grip: 0.03 }),
          ...pair("arm", armShape, { bone: "arm", blend: 0.012, tau: 0.02 }),
          part("chips", chips, { lying: true, blend: 0.004 }),
          part("cap", cap, { lying: true, blend: 0.004 }), part("patches", patches, { lying: true, blend: 0.004 }),
          part("brows", brows, { bone: "head", blend: 0.004, tau: 0.02 }),
          part("stem", stem, { bone: "top1", blend: 0.012, tau: 0.012 }),
          part("sprout", sprout, { bone: "top2", blend: 0.006, tau: 0.012 }),
          part("floor", floor, { carve: true, blend: 0.01, bounds: { min: [-1, -1, -1], max: [1, 0.05, 1] } }),
        ],
        surface: (p) => [sprout(...p) < 0.003 ? 0.35 : 0, 0],
        strokes: [
          { points: [[-0.058, 0.476, 0.31], [-0.036, 0.458, 0.32], [-0.012, 0.461, 0.32], [0, 0.47, 0.32], [0.012, 0.461, 0.32], [0.036, 0.458, 0.32], [0.058, 0.476, 0.31]], radius: 0.0055, color: LINE },
          crack([[0.3, 0.6, 0.06], [0.29, 0.565, 0.13], [0.275, 0.54, 0.15], [0.265, 0.495, 0.19]]), crack([[-0.29, 0.44, 0.17], [-0.3, 0.4, 0.15], [-0.275, 0.37, 0.19]]),
          ...strokes({ points: [[0.24, 0.61, -0.2], [0.27, 0.55, -0.16], [0.3, 0.49, -0.13], [0.33, 0.45, -0.08]], radius: 0.0055, color: LINE, taper: 0.25, lift: 0.05 } as Stroke).map(fine),
          crack([[-0.12, 0.56, -0.28], [-0.05, 0.575, -0.29], [0.02, 0.55, -0.3], [0.1, 0.56, -0.28]]), crack([[-0.12, 0.38, -0.32], [-0.03, 0.35, -0.33], [0.04, 0.355, -0.33], [0.11, 0.38, -0.32]]), crack([[0.02, 0.24, 0.29], [0.08, 0.25, 0.3], [0.13, 0.235, 0.28]]),
          ...big.veins(VEIN, "top2", 1, 0.0042, 1).map(fine), ...small.veins(VEIN, "top2", 1, 0.004, 0).map(fine),
        ],
        patches: [
          ...mouth([0, 0.442, 0.32], [0.045, 0.034]),
          ...spots([0.182, 0.47, 0.27], [0.043, 0.0225], BLUSH),
        ],
      },
    ],
    eyes: [
      { bone: "eyeL", at: [0.13, 0.545, 0.28], size: [0.052, 0.054], facing: [0.36, 0.08, 0.93], bulge: 0.018 },
      { bone: "eyeR", at: [-0.13, 0.545, 0.28], size: [0.052, 0.054], facing: [-0.36, 0.08, 0.93], bulge: 0.018 },
    ],
  },
};
