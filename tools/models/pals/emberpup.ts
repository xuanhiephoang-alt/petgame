import { coats, hex, mix, op, pair, part, prim, region, seen, seenHex, smoothstep, type Sdf, type Vec3 } from "../lib/index.ts";
import { fan } from "./fins.ts";
import { flames, type Tongue } from "./flames.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { skeleton } from "./plans.ts";

const { ellipsoid, roundCone, flame, tube, sphere } = prim;

const ORANGE = seen("#ee8340"), DEEP = seen("#d96c31"), CREAM = seen("#fbdfb8"), SAND = seen("#efc99d");
const EAR = seen("#a93f2c"), EAR_DARK = seen("#872f27"), NOSE = seen("#5d2a26"), LINE = seen("#7c3a22"), EMBER = seen("#ffa02e");

// Head: an egg, wide at the cheeks, with a short muzzle.
const skull = ellipsoid([0, 0.685, 0.145], [0.186, 0.188, 0.19]);
const jowls = op.mirrorX(ellipsoid([0.09, 0.565, 0.195], [0.118, 0.105, 0.125]));
const muzzle = ellipsoid([0, 0.545, 0.315], [0.088, 0.062, 0.08]);
const headShape = op.smoothUnion(0.09, skull, jowls, muzzle);

// Ears: soft flaps, thin like velvet and widest near the tip, that fold over at the crown and hang along the cheeks.
const flap = fan({
  at: [0.185, 0.805, 0.095], grow: [0.4, -0.92, -0.02], face: [0.78, 0.34, 0.52], length: 0.375, root: 0.05, wide: 0.108, half: 0.028, cup: -0.03,
  reach: (a) => 1 - 0.34 * Math.abs(a) ** 2.4,
}).shape;
const earShape = op.smoothUnion(0.05, flap, tube([[0.11, 0.808, 0.095], [0.155, 0.828, 0.095], [0.2, 0.79, 0.095]], [0.038, 0.038, 0.036]));

const trunk = ellipsoid([0, 0.335, -0.09], [0.158, 0.135, 0.195]);
const breast = ellipsoid([0, 0.345, 0.075], [0.165, 0.15, 0.145]);
const rump = ellipsoid([0, 0.325, -0.165], [0.17, 0.145, 0.125]);
const neck = roundCone([0, 0.38, 0.08], [0, 0.54, 0.13], 0.135, 0.13);

// Bib: a ruff around the neck and a cushion on the chest, both edged with locks of fur.
const lock = (a: Vec3, b: Vec3, r: number, out: Vec3 = [0, 0, 0.018]): Sdf => flame(a, b, r, out);
const ruff = op.mirrorX(tube([[0, 0.452, -0.03], [0.085, 0.45, -0.01], [0.142, 0.445, 0.06], [0.12, 0.42, 0.16], [0.05, 0.4, 0.215], [0, 0.395, 0.225]], [0.036, 0.038, 0.04, 0.045, 0.05, 0.05]));
const bibShape = op.smoothUnion(0.02,
  op.smoothUnion(0.05, ruff, ellipsoid([0, 0.365, 0.17], [0.115, 0.11, 0.085])),
  lock([0, 0.33, 0.225], [0, 0.185, 0.21], 0.058),
  op.mirrorX(lock([0.052, 0.35, 0.225], [0.078, 0.222, 0.215], 0.046)),
  op.mirrorX(lock([0.1, 0.39, 0.19], [0.135, 0.272, 0.19], 0.044)),
  op.mirrorX(lock([0.135, 0.44, 0.115], [0.186, 0.34, 0.12], 0.042, [0.012, 0, 0.008])),
  op.mirrorX(lock([0.13, 0.46, 0.045], [0.188, 0.385, 0.03], 0.038, [0.012, 0, 0])),
  op.mirrorX(lock([0.1, 0.46, 0.0], [0.142, 0.425, -0.085], 0.045, [0.008, 0.012, 0])),
  op.mirrorX(lock([0.04, 0.465, -0.02], [0.064, 0.448, -0.125], 0.045, [0, 0.014, 0])),
  lock([0, 0.465, -0.02], [0, 0.462, -0.145], 0.042, [0, 0.012, 0]));

const foreleg = roundCone([0.108, 0.27, 0.105], [0.124, 0.09, 0.118], 0.082, 0.066);
const thigh = ellipsoid([0.108, 0.245, -0.185], [0.078, 0.112, 0.105], [-0.15, 0, 0.05]);
const shin = roundCone([0.118, 0.17, -0.195], [0.124, 0.085, -0.215], 0.07, 0.062);
/** A paw whose front is at `z`: a pad with three round toes. */
const paw = (z: number): Sdf => op.smoothUnion(0.016,
  ellipsoid([0.126, 0.056, z - 0.075], [0.078, 0.056, 0.085]),
  ellipsoid([0.082, 0.04, z - 0.018], [0.03, 0.04, 0.04]),
  ellipsoid([0.128, 0.042, z - 0.008], [0.031, 0.042, 0.042]),
  ellipsoid([0.174, 0.04, z - 0.022], [0.03, 0.04, 0.04]));
const pawF = paw(0.235), pawB = paw(-0.125);
/** Flat soles. */
const floor: Sdf = (_x, y) => y - 0.004;

const bothPaws = (z: number): Sdf => op.mirrorX(op.union(...[0.082, 0.128, 0.174].map((x) => sphere([x, 0.012, z + 0.02], 0.03))));
const toeTips = op.union(bothPaws(0.235), bothPaws(-0.125));

const bodyParts = [
  part("trunk", trunk, { bone: "spine" }),
  part("breast", breast, { bone: "chest", blend: 0.1 }),
  part("rump", rump, { bone: "hips", blend: 0.1 }),
  part("neck", neck, { bone: "neck", blend: 0.07 }),
  ...pair("foreleg", foreleg, { bone: "legF*1", blend: 0.05 }),
  ...pair("thigh", thigh, { bone: "legB*1", blend: 0.07 }),
  ...pair("shin", shin, { bone: "legB*1", blend: 0.05 }),
];
const body = op.smoothUnion(0.05, trunk, breast, rump, neck, op.mirrorX(foreleg), op.mirrorX(thigh));

const face: Sdf = op.smoothUnion(0.045,
  ellipsoid([0, 0.525, 0.33], [0.115, 0.082, 0.14]),
  op.mirrorX(ellipsoid([0.125, 0.515, 0.225], [0.115, 0.068, 0.135], [0, 0, 0.12])));
const sock: Sdf = (x, y, z) => y - 0.098 - 0.011 * Math.sin(x * 62) - 0.007 * Math.sin(z * 55 + 1);
const belly: Sdf = ellipsoid([0, 0.2, -0.05], [0.085, 0.05, 0.2]);
const ear = region(op.mirrorX(earShape), headShape, body, bibShape);
const bib = region(bibShape, body, headShape);
/** Under the chin the fur runs on into the ruff. */
const throat = ellipsoid([0, 0.45, 0.2], [0.15, 0.075, 0.12]);
const nose = ellipsoid([0, 0.582, 0.392], [0.04, 0.027, 0.026], [-0.2, 0, 0]);
const shade = (light: Vec3, dark: Vec3, from: number, to: number) => (p: Vec3): Vec3 => mix(dark, light, smoothstep(from, to, p[1]));

const coat = coats(shade(ORANGE, DEEP, 0.08, 0.46), [
  { where: belly, paint: SAND, soft: 0.02 },
  { where: sock, paint: shade(CREAM, SAND, 0, 0.09) },
  { where: toeTips, paint: EMBER, soft: 0.012 },
  { where: face, paint: shade(CREAM, SAND, 0.44, 0.52) },
  { where: throat, paint: SAND },
  { where: bib, paint: shade(CREAM, SAND, 0.2, 0.42) },
  { where: ear, paint: shade(EAR, EAR_DARK, 0.42, 0.66) },
  { where: (x, y, z) => nose(x, y, z) - 0.001, paint: NOSE },
]);

// Flames: several tongues melted together, the tail one starting well inside the rump.
const both = (t: Tongue): Tongue[] => [t, { ...t, base: [-t.base[0], t.base[1], t.base[2]], tip: [-t.tip[0], t.tip[1], t.tip[2]], lean: t.lean && [-t.lean[0], t.lean[1], t.lean[2]] }];
const crest = { bone: "top1", group: "crest", low: 0.775, high: 1.03 }, brush = { bone: "tail2", group: "tail", low: 0.335, high: 0.75 };
const TONGUES: Tongue[] = [
  { ...crest, base: [0.004, 0.85, 0.235], tip: [-0.034, 1.035, 0.168], radius: 0.084, lean: [0.042, 0, 0.04], taper: 1.15 },
  { ...crest, base: [0.035, 0.85, 0.24], tip: [0.078, 0.955, 0.225], radius: 0.05, lean: [0.02, 0, 0.01] },
  { ...crest, base: [-0.035, 0.85, 0.235], tip: [-0.078, 0.93, 0.22], radius: 0.05, lean: [-0.016, 0, 0.01] },
  { ...crest, base: [0, 0.85, 0.27], tip: [0, 0.765, 0.325], radius: 0.046, lean: [0, 0, 0.012] },
  { ...brush, base: [0, 0.43, -0.3], tip: [0.012, 0.748, -0.282], radius: 0.099, lean: [0.012, 0, -0.06], taper: 1.1 },
  { ...brush, base: [0.01, 0.42, -0.33], tip: [0.02, 0.575, -0.425], radius: 0.066, lean: [0, -0.01, -0.02] },
  { ...brush, base: [-0.01, 0.43, -0.265], tip: [-0.018, 0.625, -0.225], radius: 0.062, lean: [0, 0, 0.022] },
  ...both({ ...brush, base: [0.03, 0.42, -0.305], tip: [0.082, 0.56, -0.315], radius: 0.05, lean: [0.02, 0, 0] }),
];
const fire = flames(TONGUES, { root: hex("#fb8a30"), tip: hex("#f4511e") }, {
  detail: 0.62, blend: 0.026,
  roots: [
    part("crestTip", sphere([0, 0.97, 0.19], 0.02), { bone: "top2", blend: 0.03, tau: 0.05 }),
    part("tailStem", tube([[0, 0.39, -0.21], [0, 0.4, -0.28]], [0.05, 0.075]), { bone: "tail1", blend: 0.03, tau: 0.05 }),
    part("tailTip", sphere([0, 0.62, -0.31], 0.035), { bone: "tail3", blend: 0.03, tau: 0.06 }),
  ],
});

export const emberpup: PalModel = {
  id: "emberpup",
  plan: "quad",
  radius: 0.27,
  eye: {
    top: "#2a0f0b", bottom: "#d8621c", ring: "#240c08", pupil: "#0d0403", white: "#fffdf8", lash: "#2a0f0b", lid: seenHex("#ef8946"),
    iris: [0.8, 0.88], inward: 0.07, aspect: 0.74, pupilSize: 0.6,
  },
  palette: { coat: "#ef8946", cream: "#fadab2", ears: "#aa412b" },
  spec: {
    name: "emberpup",
    step: 0.01,
    tris: { lod0: 7400, lod1: 1500 },
    ao: 0.8,
    skeleton: skeleton("quad", {
      hips: [0, 0.33, -0.17], spine: [0, 0.35, -0.07], chest: [0, 0.35, 0.05], neck: [0, 0.44, 0.09], head: [0, 0.53, 0.13],
      jaw: [0, 0.525, 0.36], "eye*": [0.112, 0.64, 0.3], "ear*": [0.15, 0.8, 0.1], top1: [0, 0.82, 0.23], top2: [0, 0.9, 0.225],
      "legF*1": [0.112, 0.27, 0.1], "legF*2": [0.125, 0.075, 0.125], "legB*1": [0.112, 0.27, -0.18], "legB*2": [0.125, 0.075, -0.215],
      tail1: [0, 0.39, -0.23], tail2: [0, 0.48, -0.3], tail3: [0, 0.6, -0.31],
    }),
    layers: [
      {
        name: "clay",
        ...coat,
        parts: [
          ...bodyParts,
          part("bib", bibShape, { bone: "chest", blend: 0.012 }),
          part("head", headShape, { bone: "head", blend: 0.025 }),
          part("nose", nose, { bone: "head", blend: 0.008 }),
          ...pair("ear", earShape, { bone: "ear", blend: 0.03, tau: 0.03 }),
          ...pair("pawF", pawF, { bone: "legF*2", blend: 0.03, tau: 0.025, grip: 0.03 }),
          ...pair("pawB", pawB, { bone: "legB*2", blend: 0.03, tau: 0.025, grip: 0.03 }),
          part("floor", floor, { carve: true, blend: 0.012, bounds: { min: [-1, -1, -1], max: [1, 0.05, 1] } }),
        ],
        surface: ([x, y, z]) => [nose(x, y, z) < 0.002 ? 0.9 : 0, 0.55 * (1 - smoothstep(-0.012, 0.012, toeTips(x, y, z)))],
        strokes: [
          { points: [[0, 0.56, 0.4], [0, 0.514, 0.395]], radius: 0.004, color: LINE, bone: "head" },
          { points: [[0, 0.514, 0.395], [0.022, 0.498, 0.385], [0.048, 0.503, 0.365], [0.064, 0.526, 0.35]], radius: 0.0044, color: LINE, bone: "head" },
          { points: [[0, 0.514, 0.395], [-0.022, 0.498, 0.385], [-0.048, 0.503, 0.365], [-0.064, 0.526, 0.35]], radius: 0.0044, color: LINE, bone: "head" },
        ],
        patches: [
          { bone: "head", at: [0.092, 0.757, 0.3], size: [0.025, 0.016], tilt: -0.12, bulge: 0.008, color: () => EAR_DARK, rings: 3, segments: 16 },
          { bone: "head", at: [-0.092, 0.757, 0.3], size: [0.025, 0.016], tilt: 0.12, bulge: 0.008, color: () => EAR_DARK, rings: 3, segments: 16 },
          ...mouth([0, 0.497, 0.385], [0.046, 0.04]),
        ],
      },
      fire,
    ],
    eyes: [
      { bone: "eyeL", at: [0.114, 0.638, 0.31], size: [0.05, 0.067], facing: [0.42, 0.1, 0.9], bulge: 0.018 },
      { bone: "eyeR", at: [-0.114, 0.638, 0.31], size: [0.05, 0.067], facing: [-0.42, 0.1, 0.9], bulge: 0.018 },
    ],
  },
};
