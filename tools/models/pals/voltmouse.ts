import { coats, curve, mix, op, pair, part, prim, region, seen, seenHex, smax, smoothstep, withBounds, type Sdf, type Vec3 } from "../lib/index.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { skeleton } from "./plans.ts";

const { ellipsoid, roundCone, flame, tube, sphere } = prim;

const YELLOW = seen("#fde07c"), HONEY = seen("#f6c45c"), PALE = seen("#fcf0bb"), PALE_LOW = seen("#f3dfa0");
const PINK = seen("#f7b8a8"), PINK_DEEP = seen("#eb9a8e"), BROWN = seen("#7f5d3b"), WHITE = seen("#fbf6f0"), LINE = seen("#6b4030"), BLUSH = seen("#f7a99c");

// Head: a pear lying down, cheeks far wider than the crown, with a short snout.
const crown = ellipsoid([0, 0.68, 0.005], [0.188, 0.19, 0.208]);
const cheeks = op.smoothUnion(0.08, ellipsoid([0, 0.555, 0.0], [0.232, 0.132, 0.2]), op.mirrorX(ellipsoid([0.125, 0.545, 0.065], [0.13, 0.115, 0.13])));
const snout = ellipsoid([0, 0.53, 0.205], [0.082, 0.062, 0.085]);
// Brows brought forward, so that the eyes stand upright instead of leaning back with the crown.
const brows = op.mirrorX(ellipsoid([0.098, 0.672, 0.082], [0.1, 0.095, 0.118]));
const headShape = op.smoothUnion(0.1, crown, cheeks, brows, snout);

// Ears: big round bowls that look forward and a little outward.
const EAR_AT: Vec3 = [0.278, 0.84, -0.045], EAR_TURN: Vec3 = [-0.24, 0.66, 0];
const earLocal = (f: Sdf): Sdf => op.translate(op.rotate(f, EAR_TURN), EAR_AT);
const bowl = earLocal(op.smoothSubtract(ellipsoid([0, 0, 0], [0.172, 0.16, 0.046]), ellipsoid([0.004, 0.002, 0.058], [0.152, 0.14, 0.07]), 0.014));
const inner = earLocal(ellipsoid([0.004, 0.002, 0.058], [0.14, 0.129, 0.078]));
// The fold where the rim curls into the head.
const earRoot = roundCone([0.13, 0.74, -0.03], [0.2, 0.785, -0.03], 0.058, 0.038);
const earShape = op.smoothUnion(0.035, bowl, earRoot);

const belly = ellipsoid([0, 0.205, -0.01], [0.198, 0.155, 0.176]);
const shoulders = ellipsoid([0, 0.335, -0.012], [0.138, 0.13, 0.13]);
const trunk = op.smoothUnion(0.1, belly, shoulders);
const arm = op.smoothUnion(0.03,
  roundCone([0.12, 0.388, 0.012], [0.246, 0.285, 0.04], 0.046, 0.038),
  ellipsoid([0.262, 0.263, 0.048], [0.035, 0.038, 0.035]));
const shank = roundCone([0.1, 0.12, 0.01], [0.105, 0.045, 0.012], 0.056, 0.044);
const foot = op.smoothUnion(0.014,
  ellipsoid([0.107, 0.024, 0.045], [0.05, 0.03, 0.068]),
  ellipsoid([0.076, 0.02, 0.098], [0.02, 0.02, 0.026]),
  ellipsoid([0.107, 0.021, 0.106], [0.021, 0.021, 0.027]),
  ellipsoid([0.138, 0.02, 0.098], [0.02, 0.02, 0.026]));
const TAIL = curve([[0, 0.13, -0.13], [0.004, 0.105, -0.22], [0.012, 0.115, -0.32], [0.02, 0.18, -0.41], [0.022, 0.265, -0.452]], 24);
const tailRadius = (t: number): number => 0.0135 + 0.0145 * (1 - t) ** 2.2;
const tail = tube(TAIL, tailRadius);
/** A stretch of the tail for one bone; the stretches share their points, so the joints do not show. */
const tailPiece = (from: number, to: number): Sdf => tube(TAIL.slice(from, to + 1), (t) => tailRadius((from + (to - from) * t) / 24), (to - from) * 3);

// Static tuft: locks fanning out from the crown, a fringe falling over the brow.
const lock = (a: Vec3, b: Vec3, r: number, lean: Vec3 = [0, 0, 0]): Sdf => flame(a, b, r, lean);
const tuft = op.smoothUnion(0.018,
  ellipsoid([0, 0.858, 0.085], [0.06, 0.036, 0.062]),
  lock([0, 0.86, 0.075], [0.012, 0.968, 0.045], 0.036, [-0.014, 0, 0.012]),
  lock([0.026, 0.862, 0.08], [0.082, 0.926, 0.055], 0.031, [0.006, 0.012, 0]),
  lock([-0.03, 0.86, 0.08], [-0.078, 0.922, 0.05], 0.032, [-0.008, 0.012, 0]),
  lock([0.04, 0.85, 0.095], [0.092, 0.868, 0.115], 0.027, [0, 0.014, 0]),
  lock([-0.04, 0.85, 0.095], [-0.09, 0.846, 0.118], 0.028, [0, 0.016, 0]),
  lock([0.004, 0.858, 0.11], [0.026, 0.752, 0.196], 0.038, [-0.006, 0.014, 0.026]),
  lock([-0.034, 0.85, 0.115], [-0.05, 0.785, 0.176], 0.03, [-0.004, 0.012, 0.018]),
  lock([0.042, 0.85, 0.11], [0.066, 0.8, 0.158], 0.026, [0.006, 0.01, 0.014]));

const orb = sphere([0.024, 0.315, -0.462], 0.056);

/** A brush stroke seen from behind: a lens between two heights, `bow` bends it sideways. */
const stripe = (x: number, top: number, bottom: number, half: number, bow = 0): Sdf => (px, py, pz) => {
  const t = (py - bottom) / (top - bottom);
  if (pz > 0.06) return 0.1 + pz;
  const w = half * Math.sqrt(Math.max(0, Math.min(1, t * 1.6))) * (t > 0.75 ? Math.sqrt(Math.max(0, (1.12 - t) / 0.37)) : 1);
  const across = Math.abs(px - x - bow * t * t) - w;
  return Math.max(across, t < 0 ? -t * (top - bottom) : t > 1.12 ? (t - 1.12) * (top - bottom) : -1);
};
/** Bands that come round the sides of the head and back, pointed at their front ends. */
const band = (y: number, half: number, from: number, to: number, clear = 0.075): Sdf => (px, py, pz) => {
  const t = (pz - from) / (to - from);
  const w = half * Math.sqrt(Math.max(0, 1 - Math.max(0, t))) * smoothstep(clear, clear * 2, Math.abs(px));
  return Math.max(Math.abs(py - y - 0.02 * Math.max(0, t)) - w, t > 1 ? (t - 1) * (to - from) : -1);
};
const headStripes = op.union(stripe(0, 0.9, 0.62, 0.032), op.mirrorX(stripe(0.088, 0.87, 0.685, 0.022, 0.012)));
const backStripes = op.mirrorX(stripe(0.047, 0.43, 0.165, 0.021, 0));
const sideBands = op.mirrorX(op.union(band(0.585, 0.022, -0.2, -0.105), band(0.67, 0.022, -0.2, -0.1)));
const flankBands = op.mirrorX(op.union(band(0.335, 0.017, -0.16, -0.035, 0.066), band(0.255, 0.018, -0.17, -0.03, 0.07)));

const body = op.smoothUnion(0.03, trunk, op.mirrorX(shank));
const front = withBounds(op.smoothUnion(0.05, ellipsoid([0, 0.235, 0.14], [0.138, 0.185, 0.12]), ellipsoid([0, 0.4, 0.12], [0.1, 0.09, 0.09])), { min: [-1, 0, 0], max: [1, 1, 1] });
const muzzle = op.smoothUnion(0.05, ellipsoid([0, 0.505, 0.2], [0.13, 0.085, 0.13]), op.mirrorX(ellipsoid([0.135, 0.475, 0.12], [0.12, 0.075, 0.12], [0, 0, 0.1])));
const nose = ellipsoid([0, 0.566, 0.283], [0.019, 0.013, 0.013]);
const ears = op.mirrorX(earShape), arms = op.mirrorX(arm), feet = op.mirrorX(foot);
const onHead = region(headShape, ears, tuft), onTrunk = region(body, arms, headShape, tail, feet);
/** Keeps a mark on the part it belongs to. */
const on = (part: Sdf, mark: Sdf): Sdf => (x, y, z) => smax(part(x, y, z), mark(x, y, z), 0.002);
const bellyFront = on(onTrunk, front), earInside = on(region(ears, headShape), op.mirrorX(inner));
const shade = (light: Vec3, dark: Vec3, from: number, to: number) => (p: Vec3): Vec3 => mix(dark, light, smoothstep(from, to, p[1]));

const coat = coats((p) => mix(HONEY, YELLOW, arms(...p) < 0.004 ? smoothstep(0.12, 0.3, p[1]) : p[1] > 0.44 ? smoothstep(0.42, 0.56, p[1]) : smoothstep(0.03, 0.22, p[1])), [
  { where: bellyFront, paint: shade(PALE, PALE_LOW, 0.05, 0.2) },
  { where: on(onHead, muzzle), paint: shade(PALE, PALE_LOW, 0.42, 0.5) },
  { where: on(onHead, headStripes), paint: BROWN },
  { where: on(onHead, sideBands), paint: BROWN },
  { where: on(onTrunk, backStripes), paint: BROWN },
  { where: on(onTrunk, flankBands), paint: BROWN },
  { where: region(feet, body, tail), paint: shade(seen("#f6b59c"), PINK_DEEP, 0, 0.05) },
  { where: earInside, paint: (p) => mix(PINK, PINK_DEEP, smoothstep(0.3, 0.16, Math.abs(p[0])) * 0.8) },
  { where: region(tuft, headShape, ears), paint: shade(WHITE, seen("#e4dce2"), 0.76, 0.86) },
  { where: op.mirrorX(ellipsoid([0.188, 0.527, 0.17], [0.05, 0.028, 0.08])), paint: BLUSH, cover: 0.85 },
  { where: (x, y, z) => nose(x, y, z) - 0.001, paint: PINK_DEEP },
]);

export const voltmouse: PalModel = {
  id: "voltmouse",
  plan: "biped",
  radius: 0.23,
  eye: {
    top: "#35170f", bottom: "#a8622f", ring: "#2a110c", pupil: "#150705", white: "#fffdf8", lash: "#35170f", lid: seenHex("#fadd78"),
    iris: [0.88, 0.95], inward: 0.04, aspect: 1, pupilSize: 0.55, line: 0.13,
  },
  palette: { coat: "#fadd78", belly: "#fbeeb2", ears: "#f2b6a3" },
  spec: {
    name: "voltmouse",
    step: 0.01,
    tris: { lod0: 7000, lod1: 1580 },
    ao: 0.8,
    skeleton: skeleton("biped", {
      hips: [0, 0.16, -0.01], chest: [0, 0.32, -0.01], head: [0, 0.45, -0.005], jaw: [0, 0.492, 0.262], "eye*": [0.128, 0.622, 0.18],
      "ear*": [0.165, 0.755, -0.03], top1: [0, 0.85, 0.08], top2: [0, 0.905, 0.07], "arm*": [0.13, 0.375, 0.01],
      "leg*1": [0.1, 0.12, 0.008], "leg*2": [0.105, 0.045, 0.012],
      tail1: [0, 0.125, -0.15], tail2: [0.006, 0.106, -0.25], tail3: [0.015, 0.14, -0.365], tail4: [0.021, 0.22, -0.435],
    }),
    layers: [
      {
        name: "clay",
        ...coat,
        parts: [
          part("belly", belly, { bone: "hips" }),
          part("shoulders", shoulders, { bone: "chest", blend: 0.1 }),
          ...pair("shank", shank, { bone: "leg*1", blend: 0.03, tau: 0.025 }),
          ...pair("foot", foot, { bone: "leg*2", blend: 0.022, tau: 0.02 }),
          part("tail1", tailPiece(0, 7), { bone: "tail1", blend: 0.03, tau: 0.03 }),
          part("tail2", tailPiece(7, 13), { bone: "tail2" }),
          part("tail3", tailPiece(13, 19), { bone: "tail3" }),
          part("tail4", tailPiece(19, 24), { bone: "tail4" }),
          part("head", headShape, { bone: "head", blend: 0.045 }),
          ...pair("arm", arm, { bone: "arm", blend: 0.016, tau: 0.014 }),
          part("nose", nose, { bone: "head", blend: 0.006 }),
          ...pair("ear", earShape, { bone: "ear", blend: 0.022, tau: 0.03 }),
          part("tuft", tuft, { bone: "top1", blend: 0.008, tau: 0.03 }),
          part("tuftTip", sphere([0.008, 0.94, 0.055], 0.012), { bone: "top2", blend: 0.01, tau: 0.04 }),
          part("floor", (_x, y) => y - 0.003, { carve: true, blend: 0.01, bounds: { min: [-1, -1, -1], max: [1, 0.04, 1] } }),
        ],
        // The thin ears and the pale belly let some light through.
        surface: ([x, y, z]) => [nose(x, y, z) < 0.002 ? 0.7 : 0, earInside(x, y, z) < 0 ? 0.22 : bellyFront(x, y, z) < 0 ? 0.25 : 0.04],
        strokes: [
          { points: [[0, 0.518, 0.285], [0.018, 0.507, 0.28], [0.042, 0.51, 0.265], [0.056, 0.53, 0.25]], radius: 0.0044, color: LINE, bone: "head" },
          { points: [[0, 0.518, 0.285], [-0.018, 0.507, 0.28], [-0.042, 0.51, 0.265], [-0.056, 0.53, 0.25]], radius: 0.0044, color: LINE, bone: "head" },
        ],
        patches: [
          { bone: "head", at: [0.093, 0.722, 0.16], size: [0.028, 0.019], tilt: 0.25, bulge: 0.003, color: () => seen("#fdf4c4"), rings: 3, segments: 16 },
          { bone: "head", at: [-0.093, 0.722, 0.16], size: [0.028, 0.019], tilt: -0.25, bulge: 0.003, color: () => seen("#fdf4c4"), rings: 3, segments: 16 },
          ...mouth([0, 0.494, 0.275], [0.036, 0.034]),
        ],
      },
      {
        name: "glow",
        detail: 0.6,
        parts: [part("orb", orb, { bone: "tail4", rigid: true })],
        color: ([, y]) => mix([0.2, 0.78, 0.68], [0.42, 0.97, 0.85], smoothstep(0.26, 0.36, y)),
        surface: () => [-1, 0],
      },
    ],
    eyes: [
      { bone: "eyeL", at: [0.13, 0.62, 0.2], size: [0.064, 0.069], facing: [0.33, 0.26, 0.91], bulge: 0.02 },
      { bone: "eyeR", at: [-0.13, 0.62, 0.2], size: [0.064, 0.069], facing: [-0.33, 0.26, 0.91], bulge: 0.02 },
    ],
  },
};
