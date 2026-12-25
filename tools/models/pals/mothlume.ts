import { coats, hex, mix, op, pair, part, prim, region, seen, seenHex, smoothstep, type Patch, type Sdf, type Vec3 } from "../lib/index.ts";
import { rotation } from "../lib/sdf.ts";
import { spots, type Mark } from "./marks.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { skeleton } from "./plans.ts";

const { ellipsoid, flame, roundCone, sheet, sphere, tube } = prim;

const LILAC = seen("#ddd1ec"), LILAC_LOW = seen("#b9a8d2"), SNOW = seen("#f9f1fb"), SNOW_LOW = seen("#d9cbe4"), WING = seen("#ab98c6"), WING_LIGHT = seen("#cdbde0"), RIM = seen("#eedbe4");
const PLUM = seen("#5d4668"), BLUSH = seen("#f7a3ab"), GLOW = seen("#fbef9e"), GLOW_SOFT = seen("#e9dcc0");

const lock = (a: Vec3, b: Vec3, r: number, out: Vec3 = [0, 0, 0.012]): Sdf => flame(a, b, r, out);

// Head: a soft ball with a tiny muzzle and wisps of fur on the crown and cheeks.
const skull = op.smoothUnion(0.07, ellipsoid([0, 0.665, 0.1], [0.203, 0.183, 0.188]), ellipsoid([0, 0.6, 0.24], [0.085, 0.06, 0.062]), op.mirrorX(ellipsoid([0.1, 0.595, 0.14], [0.105, 0.085, 0.12])));
const headShape = op.smoothUnion(0.055, skull,
  // A small tuft on the crown, and fur brushed back along the cheeks.
  lock([0.004, 0.815, 0.1], [0.046, 0.895, 0.105], 0.034, [-0.012, 0, 0]), lock([-0.018, 0.81, 0.09], [-0.032, 0.888, 0.085], 0.032),
  op.mirrorX(lock([0.165, 0.665, 0.1], [0.236, 0.612, 0.085], 0.05, [0.014, 0.004, 0])), op.mirrorX(lock([0.145, 0.59, 0.11], [0.206, 0.522, 0.1], 0.048, [0.014, 0, 0])));

// Collar: a thick ruff with a long point in front and a shorter one behind.
const ruff = op.smoothUnion(0.05, ellipsoid([0, 0.465, 0.055], [0.178, 0.075, 0.15]), ellipsoid([0, 0.482, -0.03], [0.125, 0.07, 0.085]), ellipsoid([0, 0.415, 0.12], [0.125, 0.08, 0.095]));
const collarShape = op.smoothUnion(0.02, ruff,
  lock([0, 0.4, 0.17], [0, 0.262, 0.185], 0.062, [0, 0, 0.022]),
  op.mirrorX(lock([0.05, 0.42, 0.175], [0.07, 0.31, 0.19], 0.048, [0, 0, 0.018])), op.mirrorX(lock([0.105, 0.44, 0.145], [0.137, 0.348, 0.155], 0.044, [0.008, 0, 0.01])),
  op.mirrorX(lock([0.14, 0.46, 0.09], [0.198, 0.385, 0.09], 0.042, [0.014, 0, 0])), op.mirrorX(lock([0.14, 0.475, 0.03], [0.205, 0.42, 0.015], 0.04, [0.012, 0.004, 0])),
  op.mirrorX(lock([0.085, 0.49, -0.05], [0.125, 0.4, -0.12], 0.048, [0.004, 0.012, -0.014])), lock([0, 0.5, -0.065], [0, 0.365, -0.142], 0.058, [0, 0.016, -0.02]),
  op.mirrorX(lock([0.045, 0.49, -0.065], [0.062, 0.385, -0.138], 0.046, [0, 0.014, -0.018])));

// Body: a furry drop, narrow at the feet, with two rows of locks lying close to it.
const trunk = op.smoothUnion(0.08, ellipsoid([0, 0.29, 0.005], [0.18, 0.16, 0.15]), ellipsoid([0, 0.185, -0.012], [0.142, 0.105, 0.12]));
const ring = (angles: number[], one: (s: number, c: number) => Sdf): Sdf[] => angles.map((a) => (Math.abs(Math.sin(a)) < 0.01 ? one(0, Math.cos(a)) : op.mirrorX(one(Math.sin(a), Math.cos(a)))));
const fur = [
  ...ring([0, 0.7, 1.4, 2.1, 2.8], (s, c) => lock([s * 0.13, 0.285, c * 0.105 - 0.005], [s * 0.186, 0.168, c * 0.152 - 0.008], 0.05, [s * 0.016, 0.004, c * 0.016])),
  ...ring([0.35, 1.05, 1.75, 2.45, Math.PI], (s, c) => lock([s * 0.105, 0.19, c * 0.085 - 0.012], [s * 0.138, 0.078, c * 0.11 - 0.014], 0.047, [s * 0.018, 0, c * 0.018])),
];
const bodyShape = op.smoothUnion(0.035, trunk, ...fur);
const legShape = op.smoothUnion(0.02, roundCone([0.062, 0.15, 0.0], [0.07, 0.045, 0.03], 0.042, 0.033), ellipsoid([0.071, 0.032, 0.045], [0.034, 0.031, 0.043]));
const armShape = roundCone([0.115, 0.33, 0.125], [0.078, 0.25, 0.2], 0.036, 0.03);
const floor: Sdf = (_x, y) => y - 0.003;

// Wings: thick soft petals, swept back a little. `at` is the root, `aim` the turn from straight up towards the side.
interface Wing { at: Vec3; aim: number; back: number; length: number; wide: number; bend: number; cup: number }
const UPPER: Wing = { at: [0.07, 0.48, -0.055], aim: 1.07, back: 0.3, length: 0.65, wide: 0.186, bend: -0.055, cup: 0.03 };
const LOWER: Wing = { at: [0.07, 0.385, -0.06], aim: 2.1, back: 0.38, length: 0.43, wide: 0.122, bend: -0.03, cup: 0.02 };
const HALF = 0.0135;
/** Narrow at the root, broad and round at the end. */
const outline = (wide: number) => (t: number): number => {
  const grow = 0.2 + 0.8 * Math.sin(Math.min(1, t / 0.68) * Math.PI * 0.5) ** 1.25;
  return wide * grow * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.62) / 0.38) ** 2.3));
};
const wingShape = (w: Wing): Sdf => op.rotate(sheet({ at: w.at, rot: [0, 0, -w.aim], length: w.length, width: outline(w.wide), half: HALF, bend: w.bend, cup: w.cup }), [0, w.back, 0], w.at);
const upper = wingShape(UPPER), lower = wingShape(LOWER);
/** From a point on the wing (across -1..1, along 0..1) to model space, and back. */
const turn = (w: Wing): ((p: Vec3) => Vec3)[] => {
  const a = rotation([0, 0, -w.aim]), b = rotation([0, w.back, 0]);
  const times = (m: number[], p: Vec3): Vec3 => [0, 1, 2].map((r) => m[r * 3]! * p[0] + m[r * 3 + 1]! * p[1] + m[r * 3 + 2]! * p[2]) as Vec3;
  const undo = (m: number[], p: Vec3): Vec3 => [0, 1, 2].map((c) => m[c]! * p[0] + m[c + 3]! * p[1] + m[c + 6]! * p[2]) as Vec3;
  return [(p) => times(b, times(a, p)), (p) => undo(a, undo(b, p))];
};
const wingPoint = (w: Wing, across: number, along: number): Vec3 => {
  const p = turn(w)[0]!([across * w.wide, along * w.length, w.bend * along * along + w.cup * across * across]);
  return [p[0] + w.at[0], p[1] + w.at[1], p[2] + w.at[2]];
};
/** A round window of light, seen from both sides: a soft ring and a bright middle. */
const lamp = (w: Wing, bone: string, across: number, along: number, size: [number, number]): Patch[] => {
  const at = wingPoint(w, across, along), front = turn(w)[0]!([0, 0, 1]);
  return [1, -1].flatMap((side) => {
    const facing = front.map((v) => v * side) as Vec3, on = at.map((v, i) => v + facing[i]! * 0.03) as Vec3;
    const more: Mark = { bone, facing, tilt: side * (0.4 - w.aim) };
    return [...spots(on, [size[0] * 1.3, size[1] * 1.3], GLOW_SOFT, { ...more, surface: [0, 0.16], near: true }), ...spots(on, size, GLOW, { ...more, lift: 0.0045, surface: [0, 0.8] })];
  });
};
const wingPaint = (w: Wing) => (p: Vec3): Vec3 => {
  const q = turn(w)[1]!([Math.abs(p[0]) - w.at[0], p[1] - w.at[1], p[2] - w.at[2]]), along = q[1] / w.length, across = q[0] / Math.max(0.02, outline(w.wide)(along));
  // Light along the upper edge, a pale vein or two, darker towards the lower edge.
  const c = mix(WING, WING_LIGHT, 0.85 * smoothstep(0.75, -0.6, across));
  const vein = Math.abs(across + 0.25 - 0.35 * along) < 0.05 * (1 - along) ? 0.4 : 0;
  return mix(mix(c, RIM, vein), RIM, 0.9 * smoothstep(-0.78, -0.93, across));
};
const upperPair = op.mirrorX(upper), lowerPair = op.mirrorX(lower);

const antenna = tube([[0.066, 0.815, 0.12], [0.092, 0.915, 0.135], [0.16, 0.972, 0.17], [0.225, 0.965, 0.2], [0.262, 0.93, 0.215]], 0.0115);
const BEAD: Vec3 = [0.278, 0.915, 0.222], bead = sphere(BEAD, 0.034);
const antennae = op.mirrorX(antenna);

const body = op.union(bodyShape, op.mirrorX(legShape), op.mirrorX(armShape)), wings = op.union(upperPair, lowerPair);
const shade = (light: Vec3, dark: Vec3, from: number, to: number) => (p: Vec3): Vec3 => mix(dark, light, smoothstep(from, to, p[1]));
const coat = coats(shade(LILAC, LILAC_LOW, 0.08, 0.36), [
  { where: region(headShape, collarShape, wings, antennae), paint: shade(LILAC, mix(LILAC, LILAC_LOW, 0.6), 0.5, 0.66) },
  { where: region(collarShape, headShape, body, wings), paint: shade(SNOW, SNOW_LOW, 0.27, 0.42) },
  { where: region(upperPair, headShape, collarShape, body, lowerPair), paint: wingPaint(UPPER) },
  { where: region(lowerPair, headShape, collarShape, body, upperPair), paint: wingPaint(LOWER) },
  { where: region(antennae, headShape), paint: PLUM },
]);

export const mothlume: PalModel = {
  id: "mothlume",
  plan: "flyer",
  radius: 0.3,
  eye: {
    top: "#33205c", bottom: "#a888e0", ring: "#2a1a4c", pupil: "#1c1038", white: "#fffdff", lash: "#35214a", lid: seenHex("#dccde6"),
    iris: [0.92, 0.93], inward: 0.02, aspect: 0.92, pupilSize: 0.56, line: 0.13,
  },
  palette: { coat: "#e3d6ec", collar: "#f8eefa", wings: "#c6b4d4" },
  spec: {
    name: "mothlume",
    step: 0.01,
    tris: { lod0: 7500, lod1: 1590 },
    ao: 0.55,
    skeleton: skeleton("flyer", {
      hips: [0, 0.25, 0], chest: [0, 0.38, 0.01], head: [0, 0.52, 0.06], jaw: [0, 0.572, 0.295], "eye*": [0.11, 0.655, 0.25],
      "ant*1": [0.066, 0.82, 0.12], "ant*2": [0.16, 0.972, 0.17], "wing*1": UPPER.at, "wing*2": LOWER.at, "arm*": [0.12, 0.34, 0.115], "leg*": [0.062, 0.14, 0],
    }),
    layers: [
      {
        name: "clay",
        ...coat,
        parts: [
          part("body", bodyShape, { bone: "hips", tau: 0.08 }),
          ...pair("arm", armShape, { bone: "arm", blend: 0.012, tau: 0.02 }),
          ...pair("leg", legShape, { bone: "leg", blend: 0.02, tau: 0.025 }),
          part("collar", collarShape, { bone: "chest", blend: 0.008, tau: 0.05 }),
          part("head", headShape, { bone: "head", blend: 0.008, tau: 0.03 }),
          ...pair("upper", upper, { bone: "wing*1", blend: 0.03, tau: 0.03 }),
          ...pair("lower", lower, { bone: "wing*2", blend: 0.03, tau: 0.03 }),
          ...pair("antenna", tube([[0.066, 0.815, 0.12], [0.092, 0.915, 0.135], [0.16, 0.972, 0.17]], 0.0115), { bone: "ant*1", blend: 0.008, tau: 0.015 }),
          ...pair("tipOfAntenna", tube([[0.16, 0.972, 0.17], [0.225, 0.965, 0.2], [0.262, 0.93, 0.215]], 0.0115), { bone: "ant*2", blend: 0.002, tau: 0.02 }),
          part("floor", floor, { carve: true, blend: 0.01, bounds: { min: [-1, -1, -1], max: [1, 0.05, 1] } }),
        ],
        surface: (p) => [wings(...p) < 0.004 ? 0.25 : 0, wings(...p) < 0.004 ? 0.05 : collarShape(...p) < 0.004 ? 0.05 : 0.03],
        strokes: [
          { points: [[-0.032, 0.598, 0.31], [-0.018, 0.588, 0.315], [0, 0.597, 0.32], [0.018, 0.588, 0.315], [0.032, 0.598, 0.31]], radius: 0.0048, color: PLUM, bone: "head" },
        ],
        patches: [
          ...mouth([0, 0.578, 0.3], [0.03, 0.024]),
          ...spots([0.148, 0.588, 0.24], [0.047, 0.03], BLUSH, { bone: "head" }),
          ...lamp(UPPER, "wingL1", -0.06, 0.8, [0.052, 0.042]), ...lamp(UPPER, "wingL1", 0.42, 0.62, [0.028, 0.024]), ...lamp(LOWER, "wingL2", 0, 0.7, [0.03, 0.026]),
        ],
      },
      {
        name: "glow",
        detail: 0.45,
        parts: pair("bead", bead, { bone: "ant*2", rigid: true }),
        color: ([, y]) => mix(hex("#ffd873"), hex("#fff6c4"), smoothstep(0.89, 0.945, y)),
        surface: () => [-1, 0],
      },
    ],
    eyes: [
      { bone: "eyeL", at: [0.112, 0.66, 0.27], size: [0.064, 0.069], facing: [0.38, 0.1, 0.92], bulge: 0.02 },
      { bone: "eyeR", at: [-0.112, 0.66, 0.27], size: [0.064, 0.069], facing: [-0.38, 0.1, 0.92], bulge: 0.02 },
    ],
  },
};
