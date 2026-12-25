import { coats, curve, hex, mix, op, pair, part, prim, region, seen, seenHex, smax, smin, smoothstep, type Sdf, type Vec3 } from "../lib/index.ts";
import { flames, type Tongue } from "./flames.ts";
import { spot, spots } from "./marks.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { skeleton } from "./plans.ts";

const { ellipsoid, roundCone, tube } = prim;

const RED = seen("#d65b46"), DEEP = seen("#b84a3d"), CREAM = seen("#fff0bb"), SAND = seen("#f3d49a"), STRIPE = seen("#98403a");
const LINE = seen("#7a2c26"), EMBER = seen("#ffd257"), BLUSH = seen("#f59a8e");

// Head: broad and flat like a frog's, with a brow bump over each eye and a blunt snout.
const skull = ellipsoid([0, 0.675, 0.325], [0.242, 0.178, 0.21]);
const jaws = ellipsoid([0, 0.575, 0.385], [0.325, 0.125, 0.24]);
const snout = ellipsoid([0, 0.585, 0.51], [0.18, 0.092, 0.15]);
const brow = ellipsoid([0.178, 0.745, 0.365], [0.114, 0.105, 0.118]);
const headShape = op.smoothUnion(0.1, skull, jaws, snout, op.mirrorX(brow));

// Body: low and long, slung between short legs.
const breast = ellipsoid([0, 0.315, 0.12], [0.185, 0.195, 0.165]);
const trunk = ellipsoid([0, 0.3, -0.07], [0.18, 0.18, 0.2]);
const rump = ellipsoid([0, 0.27, -0.22], [0.165, 0.155, 0.145]);
const neck = roundCone([0, 0.38, 0.15], [0, 0.58, 0.27], 0.16, 0.165);

// Tail: an S that swings out to the creature's right and curls forward at the tip.
const TAIL = curve([[0, 0.245, -0.24], [-0.03, 0.2, -0.37], [-0.13, 0.185, -0.5], [-0.29, 0.245, -0.61], [-0.4, 0.38, -0.655], [-0.39, 0.53, -0.6], [-0.345, 0.655, -0.505], [-0.37, 0.765, -0.5], [-0.47, 0.8, -0.6]], 60);
const tailRadius = (t: number): number => 0.13 - 0.056 * smoothstep(0, 0.45, t) - 0.058 * smoothstep(0.45, 1, t);
const tail = tube(TAIL, tailRadius, 60);
const tailPiece = (from: number, to: number): Sdf => tube(TAIL.slice(from, to + 1), (t) => tailRadius((from + (to - from) * t) / 60), to - from);

const foreleg = op.smoothUnion(0.04, roundCone([0.12, 0.27, 0.13], [0.2, 0.155, 0.13], 0.082, 0.066), roundCone([0.2, 0.155, 0.13], [0.215, 0.05, 0.165], 0.064, 0.054));
const hindleg = op.smoothUnion(0.04, ellipsoid([0.155, 0.2, -0.22], [0.085, 0.095, 0.105], [0, 0, 0.35]), roundCone([0.2, 0.15, -0.22], [0.215, 0.05, -0.2], 0.062, 0.05));
/** Four round toes, spread. */
const foot = (x: number, z: number): Sdf => op.smoothUnion(0.018,
  ellipsoid([x, 0.034, z], [0.062, 0.036, 0.065]),
  ...([[-0.055, 0.03], [-0.02, 0.066], [0.026, 0.066], [0.062, 0.036]] as const).map(([dx, dz]) => roundCone([x + dx * 0.5, 0.03, z + dz * 0.4], [x + dx, 0.022, z + dz], 0.026, 0.02)));
const footF = foot(0.222, 0.185), footB = foot(0.222, -0.175);
const floor: Sdf = (_x, y) => y - 0.004;

const body = op.smoothUnion(0.08, breast, trunk, rump, neck, tail);
const limbs = op.mirrorX(op.union(foreleg, hindleg, footF, footB));

/** The mouth: a wide smile, its corners a little up. */
const lip = (x: number): number => 0.552 + 0.42 * Math.max(0, Math.abs(x) - 0.12) ** 1.6 + 0.008 * Math.cos(Math.min(1, Math.abs(x) / 0.13) * Math.PI);
const chin: Sdf = (x, y, z) => smax(y - lip(x) - 0.12 * Math.max(0, 0.36 - z), 0.265 - z + 0.3 * Math.max(0, 0.5 - y), 0.05);
/** Pale front from the throat to the belly, and under the tail. */
const front: Sdf = (x, y, z) => (Math.abs(x) - 0.13 + 0.05 * smoothstep(0.3, 0.14, y) - 0.05 * smoothstep(0.4, 0.5, y)) * 0.8 + 1.1 * Math.max(0, 0.1 + 0.3 * (y - 0.28) + 1.7 * Math.max(0, y - 0.4) - z);
const under: Sdf = (x, y, z) => smax(y - 0.165 - 0.02 * Math.sin(z * 11), Math.abs(x) - 0.14, 0.02);
const tailUnder: Sdf = (x, y, z) => {
  // Below and outside of the tail's middle line.
  let best = Infinity, at = 0;
  TAIL.forEach((p, i) => {
    const d = (x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2;
    if (d < best) {
      best = d;
      at = i;
    }
  });
  const p = TAIL[at]!, r = tailRadius(at / 60);
  const out = ((x - p[0]) * -0.25 + (y - p[1]) * -0.8 * smoothstep(38, 18, at) + (z - p[2]) * -0.62 * smoothstep(12, 34, at)) / r;
  return (0.74 + 0.5 * smoothstep(34, 50, at) - out) * r;
};
const onBody = region(body, headShape, limbs), onHead = region(headShape, neck);
const on = (where: Sdf, mark: Sdf): Sdf => (x, y, z) => smax(where(x, y, z), mark(x, y, z), 0.002);
/** Curved bands over the flanks, pointed below. */
const stripe = (z: number, top: number, low: number, half: number): Sdf => (px, py, pz) => {
  const t = (top - py) / (top - low);
  if (t < -0.4 || t > 1.4) return 0.1;
  const w = half * Math.sqrt(Math.max(0, 1 - t)) * smoothstep(-0.35, 0.1, t) * smoothstep(0.03, 0.09, Math.abs(px));
  return Math.max(Math.abs(pz - z - 0.05 * t * t) - w, (t - 1) * (top - low));
};
const stripes = op.union(stripe(0.1, 0.43, 0.27, 0.021), stripe(-0.015, 0.42, 0.22, 0.026), stripe(-0.13, 0.4, 0.21, 0.024));

/** Embers: spots that glow along the tail, big ones in the lower bend. */
const EMBERS: [number, number, number][] = [
  [7, 0.4, 0.016], [10, 1.5, 0.022], [13, 0.2, 0.013], [16, 1.1, 0.026], [19, 2.2, 0.015], [21, 0.3, 0.03], [25, 1.7, 0.02], [27, 0.6, 0.013], [30, 2.5, 0.022],
  [31, -0.6, 0.022], [35, 1, 0.024], [38, -0.4, 0.014], [40, 2.1, 0.018], [44, 0.6, 0.017], [48, 1.8, 0.013], [51, 0.2, 0.012], [12, 2.7, 0.02], [23, 3.2, 0.024], [33, 3.6, 0.018], [17, 3.4, 0.016],
];
const embers = EMBERS.map(([i, angle, r]): { at: Vec3; r: number } => {
  const p = TAIL[i]!, a = TAIL[i - 1]!, b = TAIL[i + 1]!;
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), d: Vec3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
  // Two directions across the tail; angle 0 faces up and outwards.
  const u: Vec3 = [d[1], -d[0], 0].map((v) => v / (Math.hypot(d[0], d[1]) || 1)) as Vec3;
  const v: Vec3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const k = tailRadius(i / 60);
  return { at: [0, 1, 2].map((c) => p[c]! + (u[c]! * Math.cos(angle) + v[c]! * Math.sin(angle)) * k) as Vec3, r };
});
const ember: Sdf = (x, y, z) => {
  let d = Infinity;
  for (const s of embers) d = Math.min(d, Math.hypot(x - s.at[0], y - s.at[1], z - s.at[2]) - s.r);
  return d;
};
const warmth = (p: Vec3): number => Math.exp(-Math.max(0, ember(...p)) / 0.016);

const coat = coats((p) => {
  const c = mix(DEEP, RED, smoothstep(0.06, 0.4, p[1]));
  return p[2] < -0.28 ? mix(c, seen("#f59a48"), 0.7 * warmth(p)) : c;
}, [
  { where: on(onBody, tailUnder), paint: SAND },
  // One coat for throat, breast and belly, so that no seam shows between them.
  { where: on(onBody, (x, y, z) => smin(front(x, y, z), under(x, y, z), 0.06)), paint: (p) => mix(mix(SAND, CREAM, smoothstep(0.1, 0.24, p[1])), SAND, smoothstep(0.38, 0.46, p[1])) },
  { where: on(onHead, chin), paint: (p) => mix(SAND, CREAM, smoothstep(0.42, 0.52, p[1])) },
  { where: on(onBody, stripes), paint: STRIPE },
]);

/** The frill: big flames on the crown, smaller and smaller ones down the back. */
const frill = ([
  // z, y of the root, height, radius, lean back
  [0.44, 0.79, 0.095, 0.03, -0.02], [0.335, 0.81, 0.19, 0.05, -0.05], [0.205, 0.765, 0.13, 0.04, -0.06], [0.125, 0.67, 0.105, 0.034, -0.06],
  [0.075, 0.57, 0.095, 0.03, -0.05], [0.02, 0.475, 0.095, 0.031, -0.04], [-0.065, 0.455, 0.12, 0.036, -0.045], [-0.15, 0.435, 0.09, 0.03, -0.04], [-0.23, 0.4, 0.072, 0.025, -0.035], [-0.3, 0.35, 0.05, 0.019, -0.03],
] as const).map(([z, y, h, r, back], i): Tongue => ({
  base: [0, y, z], tip: [0, y + h, z + back], radius: r, lean: [0, 0, 0.012], taper: 1.1, bone: i < 4 ? "head" : i < 6 ? "chest" : i < 7 ? "spine" : i < 9 ? "hips" : "tail1", low: y - 0.01,
}));
const tuft = [1, -1].map((s): Tongue => ({ base: [s * 0.088, 0.8, 0.335], tip: [s * 0.112, 0.925, 0.3], radius: 0.034, lean: [s * 0.012, 0, 0], taper: 1.1, bone: "head", low: 0.79 }));

export const scorchtail: PalModel = {
  id: "scorchtail",
  plan: "lizard",
  radius: 0.3,
  eye: {
    top: "#5a3212", bottom: "#ffc24e", ring: "#4a230f", pupil: "#2a1208", white: "#fffaf2", lash: "#4e1a1a", lid: seenHex("#dd6450"),
    iris: [0.84, 0.9], inward: 0.1, aspect: 1, pupilSize: 0.56, line: 0.13,
  },
  palette: { coat: "#dc6350", belly: "#fbe3aa" },
  spec: {
    name: "scorchtail",
    step: 0.01,
    tris: { lod0: 7600, lod1: 1580 },
    ao: 0.75,
    skeleton: skeleton("lizard", {
      hips: [0, 0.27, -0.2], spine: [0, 0.29, -0.07], chest: [0, 0.31, 0.08], neck: [0, 0.4, 0.14], head: [0, 0.56, 0.25], jaw: [0, 0.535, 0.62],
      "eye*": [0.18, 0.7, 0.45], "legF*1": [0.13, 0.26, 0.13], "legF*2": [0.215, 0.06, 0.165], "legB*1": [0.13, 0.22, -0.2], "legB*2": [0.215, 0.06, -0.195],
      tail1: TAIL[5]!, tail2: TAIL[17]!, tail3: TAIL[28]!, tail4: TAIL[39]!, tail5: TAIL[49]!,
    }),
    layers: [
      {
        name: "clay",
        ...coat,
        parts: [
          part("trunk", trunk, { bone: "spine" }),
          part("breast", breast, { bone: "chest", blend: 0.1 }),
          part("rump", rump, { bone: "hips", blend: 0.1 }),
          part("neck", neck, { bone: "neck", blend: 0.08 }),
          part("tail1", tailPiece(0, 14), { bone: "tail1", blend: 0.07 }),
          part("tail2", tailPiece(14, 26), { bone: "tail2", blend: 0.003 }),
          part("tail3", tailPiece(26, 37), { bone: "tail3", blend: 0.003 }),
          part("tail4", tailPiece(37, 48), { bone: "tail4", blend: 0.003 }),
          part("tail5", tailPiece(48, 60), { bone: "tail5", blend: 0.003 }),
          ...pair("foreleg", foreleg, { bone: "legF*1", blend: 0.05 }),
          ...pair("hindleg", hindleg, { bone: "legB*1", blend: 0.06 }),
          part("head", headShape, { bone: "head", blend: 0.07 }),
          ...pair("footF", footF, { bone: "legF*2", blend: 0.03, tau: 0.025, grip: 0.03 }),
          ...pair("footB", footB, { bone: "legB*2", blend: 0.03, tau: 0.025, grip: 0.03 }),
          part("floor", floor, { carve: true, blend: 0.012, bounds: { min: [-1, -1, -1], max: [1, 0.05, 1] } }),
        ],
        surface: (p) => [0.25, p[2] < -0.28 ? 0.7 * warmth(p) : on(onHead, chin)(...p) < 0 || on(onBody, front)(...p) < 0 ? 0.16 : 0],
        strokes: [
          { points: [-0.275, -0.23, -0.18, -0.12, -0.06, 0, 0.06, 0.12, 0.18, 0.23, 0.275].map((x): Vec3 => [x, lip(x), 0.66 - 1.4 * x * x - 0.8 * Math.abs(x) ** 3]), radius: 0.0062, color: LINE, bone: "head" },
          ...([1, -1] as const).map((s) => ({ points: [[s * 0.036, 0.63, 0.64], [s * 0.05, 0.622, 0.63]] as Vec3[], radius: 0.0072, color: LINE, bone: "head", taper: 0.8 })),
        ],
        patches: [
          ...mouth([0, 0.515, 0.62], [0.095, 0.05]),
          ...spots([0.28, 0.61, 0.49], [0.052, 0.027], BLUSH, { bone: "head" }),
          ...embers.map((e) => spot(e.at, e.r, EMBER, { surface: [0.2, 0.75] })),
        ],
      },
      flames([frill[1]!, ...tuft, ...frill.filter((_, i) => i !== 1)], { root: hex("#ffb23c"), tip: hex("#f5812a") }, { detail: 0.8 }),
    ],
    eyes: [
      { bone: "eyeL", at: [0.186, 0.705, 0.455], size: [0.076, 0.078], facing: [0.45, 0.13, 0.88], bulge: 0.024 },
      { bone: "eyeR", at: [-0.186, 0.705, 0.455], size: [0.076, 0.078], facing: [-0.45, 0.13, 0.88], bulge: 0.024 },
    ],
  },
};
