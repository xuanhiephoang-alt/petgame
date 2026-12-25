import { coats, curve, mix, op, pair, part, prim, region, seen, seenHex, smax, smoothstep, type Sdf, type Stroke, type Vec3 } from "../lib/index.ts";
import { fine, spots, strokes } from "./marks.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { leaf } from "./plants.ts";
import { skeleton } from "./plans.ts";

const { ellipsoid, roundCone, tube } = prim;

const GREEN = seen("#86b97e"), DEEP = seen("#5f9b63"), CREAM = seen("#d6e8b6"), CREAM_LOW = seen("#b7d09a");
const LEAF = seen("#79b157"), LEAF_LOW = seen("#478a48"), LEAF_EDGE = seen("#a9d088"), VEIN = seen("#4a7a42"), BROW = seen("#5f8f58"), NOSE = seen("#ee8f8c"), LINE = seen("#4a3a30"), BLUSH = seen("#f2a09a"), LIPS = seen("#ea8584");

// Head: a wide ball with a point of fur on each cheek and a little muzzle.
const skull = op.smoothUnion(0.1, ellipsoid([0, 0.64, 0.065], [0.228, 0.212, 0.21]), ellipsoid([0, 0.55, 0.09], [0.246, 0.13, 0.195]));
const muzzle = ellipsoid([0, 0.525, 0.262], [0.075, 0.056, 0.058]);
const headShape = op.smoothUnion(0.055, op.smoothUnion(0.06, skull, muzzle),
  op.mirrorX(roundCone([0.17, 0.6, 0.08], [0.31, 0.565, -0.005], 0.072, 0.006)), op.mirrorX(roundCone([0.16, 0.54, 0.085], [0.276, 0.487, 0.008], 0.07, 0.006)));

/** Ears are two leaves, grown from the sides of the crown. */
const ear = leaf({ at: [0.142, 0.755, 0.025], rot: [0.06, 0.44, -0.56], length: 0.33, wide: 0.122, half: 0.0145, cup: 0.028, bend: -0.03, widest: 0.42 });
const ears = op.mirrorX(ear.shape);

const chest = ellipsoid([0, 0.3, 0.03], [0.122, 0.125, 0.105]), tummy = ellipsoid([0, 0.225, 0.04], [0.147, 0.13, 0.133]);
const trunk = op.smoothUnion(0.1, chest, tummy, roundCone([0, 0.36, 0.03], [0, 0.45, 0.04], 0.09, 0.1));
const arm = roundCone([0.112, 0.345, 0.045], [0.192, 0.235, 0.085], 0.044, 0.04);
const legShape = roundCone([0.075, 0.16, 0.02], [0.08, 0.055, 0.03], 0.066, 0.055);
const foot = op.smoothUnion(0.014, ellipsoid([0.082, 0.036, 0.055], [0.056, 0.038, 0.066]),
  ...[-0.034, 0, 0.034].map((x) => ellipsoid([0.082 + x, 0.027, 0.108 - Math.abs(x) * 0.25], [0.02, 0.027, 0.026])));
const floor: Sdf = (_x, y) => y - 0.003;

// The tail is a vine: it dips, climbs in an arc and rolls itself up; a leaf grows where it turns.
const OUT: Vec3 = [-0.77, 0, -0.64];
const vine = (d: number, y: number, side = 0): Vec3 => [OUT[0] * d + side * 0.64, y, -0.06 + OUT[2] * d - side * 0.77];
const TAIL = curve([vine(0, 0.175), vine(0.09, 0.14), vine(0.22, 0.122), vine(0.34, 0.155), vine(0.402, 0.24), vine(0.376, 0.322), vine(0.303, 0.352), vine(0.235, 0.318), vine(0.234, 0.256), vine(0.283, 0.238), vine(0.305, 0.272)], 60);
const tailRadius = (t: number): number => 0.031 - 0.0165 * smoothstep(0, 0.8, t);
const tailPiece = (from: number, to: number): Sdf => tube(TAIL.slice(from, to + 1), (t) => tailRadius((from + (to - from) * t) / 60), to - from);
const TURN = Math.atan2(OUT[0], OUT[2]);
const tailLeaf = leaf({ at: vine(0.352, 0.342), rot: [0.0, TURN + Math.PI / 2, 0.42], length: 0.165, wide: 0.055, half: 0.0125, bend: 0.012, cup: 0.012 });
const bud = leaf({ at: vine(0.2, 0.14), rot: [0, TURN + Math.PI / 2, -0.75], length: 0.074, wide: 0.026, half: 0.0125 });
const greens = op.union(tailLeaf.shape, bud.shape), tail = tailPiece(0, 60);

const body = op.union(trunk, op.mirrorX(arm), op.mirrorX(legShape), op.mirrorX(foot));
const on = (where: Sdf, mark: Sdf): Sdf => (x, y, z) => smax(where(x, y, z), mark(x, y, z), 0.002);
const onTrunk = region(trunk, op.mirrorX(arm), headShape);
const belly: Sdf = (x, y, z) => Math.max(ellipsoid([0, 0.232, 0.1], [0.14, 0.142, 0.165])(x, y, z), 0.03 - z);
const face: Sdf = op.smoothUnion(0.05, ellipsoid([0, 0.505, 0.27], [0.136, 0.07, 0.13]), ellipsoid([0, 0.548, 0.3], [0.05, 0.052, 0.06]));
const paws: Sdf = (x, y, z) => Math.min(y - 0.046 - 0.006 * Math.sin(x * 70), Math.hypot(Math.abs(x) - 0.2, y - 0.218, z - 0.09) - 0.047);
const nose = ellipsoid([0, 0.557, 0.316], [0.024, 0.0155, 0.014]);
const shade = (light: Vec3, dark: Vec3, from: number, to: number) => (p: Vec3): Vec3 => mix(dark, light, smoothstep(from, to, p[1]));
const earPaint = (p: Vec3): Vec3 => {
  const [across, along] = ear.on([Math.abs(p[0]), p[1], p[2]]);
  return mix(mix(LEAF_LOW, LEAF, smoothstep(-0.05, 0.6, along - 0.25 * across)), LEAF_EDGE, 0.7 * smoothstep(-0.55, -0.95, across));
};

const coat = coats(shade(GREEN, DEEP, 0.04, 0.42), [
  { where: on(onTrunk, belly), paint: shade(CREAM, CREAM_LOW, 0.09, 0.2) },
  { where: region(headShape, body, ears), paint: shade(GREEN, DEEP, 0.41, 0.6) },
  { where: paws, paint: shade(CREAM, CREAM_LOW, 0, 0.03) },
  { where: on(region(headShape, body, ears), face), paint: shade(CREAM, CREAM_LOW, 0.42, 0.5) },
  { where: region(ears, headShape), paint: earPaint },
  { where: region(greens, tail, body, headShape, ears), paint: shade(LEAF, LEAF_LOW, 0.3, 0.45) },
  { where: (x, y, z) => nose(x, y, z) - 0.001, paint: NOSE },
]);
const mirrored = (list: Stroke[]): Stroke[] => list.flatMap((v) => strokes(v));

export const leafkit: PalModel = {
  id: "leafkit",
  plan: "biped",
  radius: 0.2,
  eye: {
    top: "#4a1e0c", bottom: "#f5a83a", ring: "#3c1a0c", pupil: "#230d05", white: "#fffef8", lash: "#33241a", lid: seenHex("#90bb75"),
    iris: [0.82, 0.88], inward: 0.08, aspect: 0.94, pupilSize: 0.55, line: 0.14,
  },
  palette: { coat: "#97bf7c", belly: "#dbeab8", ears: "#7fae55" },
  spec: {
    name: "leafkit",
    step: 0.01,
    tris: { lod0: 7500, lod1: 1580 },
    ao: 0.75,
    skeleton: skeleton("biped", {
      hips: [0, 0.18, 0.01], chest: [0, 0.29, 0.02], head: [0, 0.43, 0.03], jaw: [0, 0.51, 0.31], "eye*": [0.112, 0.61, 0.24], "ear*": [0.15, 0.775, 0.025],
      top1: [0, 0.84, 0.06], top2: [0, 0.86, 0.06], "arm*": [0.105, 0.345, 0.04], "leg*1": [0.075, 0.16, 0.02], "leg*2": [0.08, 0.045, 0.04],
      tail1: TAIL[2]!, tail2: TAIL[17]!, tail3: TAIL[28]!, tail4: TAIL[38]!,
    }),
    layers: [
      {
        name: "clay",
        ...coat,
        parts: [
          part("trunk", trunk, { bone: "chest" }),
          part("tummy", tummy, { bone: "hips", blend: 0.03, tau: 0.07 }),
          ...pair("arm", arm, { bone: "arm", blend: 0.022, tau: 0.022 }),
          ...pair("leg", legShape, { bone: "leg*1", blend: 0.035, tau: 0.03 }),
          ...pair("foot", foot, { bone: "leg*2", blend: 0.02, tau: 0.02, grip: 0.03 }),
          part("head", headShape, { bone: "head", blend: 0.02, tau: 0.03 }),
          part("nose", nose, { bone: "head", blend: 0.006 }),
          ...pair("ear", ear.shape, { bone: "ear", blend: 0.02, tau: 0.025 }),
          part("tail1", tailPiece(0, 17), { bone: "tail1", blend: 0.03, tau: 0.03 }),
          part("tail2", tailPiece(17, 28), { bone: "tail2", blend: 0.002, tau: 0.03 }),
          part("tail3", tailPiece(28, 38), { bone: "tail3", blend: 0.002, tau: 0.02 }),
          part("tail4", tailPiece(38, 60), { bone: "tail4", blend: 0.002, tau: 0.02 }),
          part("tailLeaf", tailLeaf.shape, { bone: "tail3", blend: 0.006, tau: 0.012 }),
          part("bud", bud.shape, { bone: "tail1", blend: 0.006, tau: 0.012 }),
          part("floor", floor, { carve: true, blend: 0.01, bounds: { min: [-1, -1, -1], max: [1, 0.05, 1] } }),
        ],
        surface: (p) => [nose(...p) < 0.002 ? 0.7 : ears(...p) < 0.003 || greens(...p) < 0.003 ? 0.3 : 0, ears(...p) < 0.003 ? 0.04 : 0],
        strokes: [
          { points: [[-0.054, 0.516, 0.31], [-0.036, 0.498, 0.32], [-0.01, 0.503, 0.32], [0, 0.516, 0.32], [0.01, 0.503, 0.32], [0.036, 0.498, 0.32], [0.054, 0.516, 0.31]], radius: 0.005, color: LINE, bone: "head" },
          fine({ points: [[0, 0.545, 0.33], [0, 0.516, 0.32]], radius: 0.0042, color: LINE, bone: "head", taper: 0.8 }),
          ...mirrored(ear.veins(VEIN, "earL", 1, 0.0058)).map(fine), ...mirrored(ear.veins(VEIN, "earL", -1, 0.005, 2)).map(fine),
          ...tailLeaf.veins(VEIN, "tail3", 1, 0.0042, 2).map(fine), ...tailLeaf.veins(VEIN, "tail3", -1, 0.0042, 2).map(fine),
        ],
        patches: [
          { bone: "head", at: [0, 0.489, 0.32], size: [0.024, 0.017], bulge: 0.004, lift: 0.0015, rings: 2, segments: 16, outline: (a) => (Math.sin(a) > 0 ? 1 / (1 + 1.4 * Math.sin(a)) : 1), color: () => LIPS },
          ...mouth([0, 0.486, 0.32], [0.04, 0.034]),
          ...spots([0.172, 0.532, 0.235], [0.042, 0.022], BLUSH, { bone: "head" }),
          ...spots([0.112, 0.713, 0.25], [0.026, 0.0135], BROW, { bone: "head", tilt: -0.12 }),
        ],
      },
    ],
    eyes: [
      { bone: "eyeL", at: [0.116, 0.608, 0.27], size: [0.06, 0.064], facing: [0.34, 0.08, 0.94], bulge: 0.02 },
      { bone: "eyeR", at: [-0.116, 0.608, 0.27], size: [0.06, 0.064], facing: [-0.34, 0.08, 0.94], bulge: 0.02 },
    ],
  },
};
