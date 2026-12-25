import { coats, mix, op, pair, part, prim, region, seen, seenHex, smax, smoothstep, type Sdf, type Vec3 } from "../lib/index.ts";
import { fine, spots, strokes } from "./marks.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { skeleton } from "./plans.ts";
import { shard } from "./stones.ts";

const { ellipsoid, flame, roundCone, sheet, tube } = prim;

const SNOW = seen("#d2e2f4"), SNOW_LOW = seen("#a9c1de"), MANE = seen("#e6effa"), MANE_LOW = seen("#b9c9e6"), SOCK = seen("#95bdd4"), SOCK_LOW = seen("#7ba6c2"), MARK = seen("#9fcbdf");
const INNER = seen("#7fd3dc"), INNER_LOW = seen("#4fa9ba"), NOSE = seen("#3f5a75"), LINE = seen("#3b4f68"), BLUSH = seen("#f4b4b6"), ICE = seen("#c8fbff"), ICE_LOW = seen("#4cc4dc"), TAIL_ICE = seen("#8deef6"), WHITE = seen("#ffffff");

const lock = (a: Vec3, b: Vec3, r: number, out: Vec3 = [0, 0, 0.012]): Sdf => flame(a, b, r, out);
/** The same lock of fur on both sides. */
const locks = (a: Vec3, b: Vec3, r: number, out?: Vec3): Sdf => op.mirrorX(lock(a, b, r, out));

// Head: a puppy's, with a short muzzle and a fan of fur on each cheek.
const skull = op.smoothUnion(0.1, ellipsoid([0, 0.675, 0.155], [0.205, 0.195, 0.2]), op.mirrorX(ellipsoid([0.105, 0.575, 0.19], [0.13, 0.1, 0.14])));
const muzzle = ellipsoid([0, 0.545, 0.355], [0.085, 0.066, 0.1]);
const headShape = op.smoothUnion(0.03, op.smoothUnion(0.08, skull, muzzle),
  locks([0.17, 0.655, 0.12], [0.292, 0.652, 0.07], 0.052, [0, -0.014, 0]), locks([0.185, 0.6, 0.13], [0.314, 0.58, 0.08], 0.056, [0, -0.014, 0]), locks([0.17, 0.54, 0.14], [0.27, 0.5, 0.1], 0.052, [0, -0.012, 0]),
  // Forelock.
  lock([0, 0.835, 0.2], [0.028, 0.965, 0.19], 0.052, [-0.022, 0, 0.012]), lock([0.045, 0.83, 0.2], [0.088, 0.915, 0.215], 0.04, [0, 0, 0.012]), lock([-0.045, 0.83, 0.19], [-0.075, 0.92, 0.18], 0.04, [0, 0, 0.008]),
  // The back of the head runs out in fur too: two rows of locks, lying close, their tips pointing down.
  lock([0, 0.78, 0.0], [0.012, 0.672, -0.088], 0.052, [0, 0.022, -0.02]), locks([0.075, 0.76, 0.01], [0.105, 0.655, -0.07], 0.05, [0.004, 0.02, -0.02]), locks([0.14, 0.72, 0.045], [0.188, 0.628, -0.022], 0.046, [0.012, 0.014, -0.012]),
  locks([0.036, 0.68, -0.01], [0.05, 0.578, -0.082], 0.05, [0, 0.018, -0.02]), locks([0.11, 0.65, 0.02], [0.146, 0.555, -0.045], 0.048, [0.006, 0.014, -0.016]));

// Ears: broad at the base, pointed, turned a little outwards.
const EAR: Vec3 = [0.146, 0.78, 0.105], EAR_TURN: Vec3 = [0.02, 0.3, -0.3];
const triangle = (wide: number) => (t: number): number => wide * (1 - 0.86 * t ** 1.55) * (0.72 + 0.28 * smoothstep(0, 0.22, t));
const earShape = sheet({ at: EAR, rot: EAR_TURN, length: 0.222, width: triangle(0.112), half: 0.02, cup: 0.03 });
const earInner = op.translate(sheet({ at: EAR, rot: EAR_TURN, length: 0.172, width: triangle(0.07), half: 0.012, cup: 0.02 }), [0.007, 0.012, 0.025]);
const earFluff = locks([0.1, 0.8, 0.135], [0.158, 0.888, 0.14], 0.036, [0.006, 0, 0.006]);
const ears = op.mirrorX(earShape);

const breast = ellipsoid([0, 0.33, 0.115], [0.142, 0.15, 0.13]), trunk = ellipsoid([0, 0.315, -0.02], [0.136, 0.125, 0.17]), rump = ellipsoid([0, 0.31, -0.135], [0.15, 0.14, 0.115]);
const neck = roundCone([0, 0.38, 0.1], [0, 0.55, 0.14], 0.13, 0.14);
const foreleg = roundCone([0.09, 0.26, 0.135], [0.092, 0.07, 0.15], 0.072, 0.055);
const thigh = ellipsoid([0.093, 0.235, -0.145], [0.074, 0.115, 0.1], [-0.12, 0, 0.04]), shin = op.smoothUnion(0.03, roundCone([0.095, 0.17, -0.165], [0.097, 0.07, -0.175], 0.062, 0.052));
const paw = (z: number): Sdf => op.smoothUnion(0.014, ellipsoid([0.095, 0.042, z - 0.06], [0.06, 0.044, 0.068]), ...[-0.036, 0, 0.036].map((x) => ellipsoid([0.095 + x, 0.031, z - 0.008 - Math.abs(x) * 0.3], [0.022, 0.031, 0.03])));
const pawF = paw(0.225), pawB = paw(-0.105);
const floor: Sdf = (_x, y) => y - 0.003;

// Mane: a deep ruff, longest in front.
const ruff = op.smoothUnion(0.05, ellipsoid([0, 0.43, 0.09], [0.165, 0.085, 0.165]), ellipsoid([0, 0.36, 0.2], [0.125, 0.1, 0.085]));
const maneShape = op.smoothUnion(0.022, ruff,
  lock([0, 0.33, 0.25], [0, 0.18, 0.252], 0.07, [0, 0, 0.026]), locks([0.055, 0.35, 0.245], [0.074, 0.228, 0.255], 0.054, [0, 0, 0.02]), locks([0.105, 0.38, 0.205], [0.146, 0.262, 0.215], 0.05, [0.008, 0, 0.012]),
  locks([0.135, 0.42, 0.145], [0.198, 0.312, 0.145], 0.05, [0.016, 0, 0]), locks([0.135, 0.435, 0.06], [0.198, 0.345, 0.045], 0.048, [0.016, 0, 0]),
  locks([0.09, 0.45, -0.01], [0.125, 0.385, -0.06], 0.05, [0, 0.01, -0.01]), lock([0, 0.47, -0.02], [0, 0.42, -0.08], 0.055, [0, 0.012, -0.01]));

// Tail: a fat brush, swung to one side so that it shows from the front; its tip is ice.
const brush = op.smoothUnion(0.028,
  tube([[0.0, 0.34, -0.2], [0.02, 0.325, -0.29], [0.05, 0.36, -0.385], [0.075, 0.45, -0.425], [0.085, 0.545, -0.405], [0.07, 0.635, -0.35]], [0.042, 0.075, 0.093, 0.084, 0.055, 0.008], 40),
  lock([0.05, 0.33, -0.36], [0.055, 0.262, -0.44], 0.055, [0, 0, -0.012]), lock([0.065, 0.42, -0.4], [0.03, 0.535, -0.345], 0.05, [0, 0, 0.012]), lock([0.07, 0.4, -0.42], [0.085, 0.4, -0.525], 0.055, [0, 0.012, 0]));

const CRYSTALS = [shard([0, 0.41, -0.15], [0, 0.6, -0.2], 0.052), shard([0.062, 0.4, -0.135], [0.098, 0.51, -0.165], 0.034), shard([-0.062, 0.4, -0.135], [-0.098, 0.51, -0.165], 0.034), shard([0, 0.385, -0.215], [0, 0.495, -0.285], 0.036)];
const crystals = op.union(...CRYSTALS.map((c) => c.shape));

const body = op.smoothUnion(0.05, breast, trunk, rump, neck, op.mirrorX(foreleg), op.mirrorX(thigh), op.mirrorX(shin));
const others = region(brush, body);
const nose = ellipsoid([0, 0.582, 0.452], [0.038, 0.027, 0.024], [-0.2, 0, 0]);
const mark: Sdf = (x, y, z) => {
  // A blaze from the nose up the forehead, forking above the brows.
  const a = Math.abs(x), fork = smoothstep(0.72, 0.8, y), w = 0.02 + 0.02 * smoothstep(0.59, 0.7, y);
  return Math.max(Math.abs(a - 0.034 * fork) - w * (1 - 0.35 * fork) * smoothstep(0.835, 0.78, y), 0.61 - y, 0.12 - z);
};
const shade = (light: Vec3, dark: Vec3, from: number, to: number) => (p: Vec3): Vec3 => mix(dark, light, smoothstep(from, to, p[1]));
const crystalPaint = (p: Vec3): Vec3 => {
  const near = CRYSTALS.reduce((a, b) => (b.shape(...p) < a.shape(...p) ? b : a));
  return mix(ICE_LOW, ICE, near.light(p));
};
const tailTip = ([x, y, z]: Vec3): number => smoothstep(0.43, 0.58, y + 0.1 * (-0.4 - z) + 0.012 * Math.sin(x * 90) + 0.012 * Math.sin(z * 80));

const coat = coats((p) => mix(shade(SNOW, SNOW_LOW, 0.16, 0.36)(p), mix(SOCK_LOW, SOCK, smoothstep(0.02, 0.1, p[1])), smoothstep(0.17, 0.095, p[1])), [
  { where: region(headShape, maneShape, ears), paint: shade(SNOW, SNOW_LOW, 0.46, 0.62) },
  { where: (x, y, z) => smax(mark(x, y, z), region(headShape, maneShape)(x, y, z), 0.002), paint: MARK, soft: 0.01 },
  { where: region(maneShape, headShape, body, crystals), paint: shade(MANE, MANE_LOW, 0.22, 0.4) },
  { where: region(ears, headShape), paint: shade(MARK, SNOW, 0.8, 0.95) },
  { where: (x, y, z) => Math.max(op.mirrorX(earInner)(x, y, z) - 0.004, earFluff(x, y, z) < headShape(x, y, z) && earFluff(x, y, z) < 0.004 ? 0.01 : -1), paint: shade(INNER, INNER_LOW, 0.8, 0.92) },
  { where: region(brush, body), paint: (p) => mix(shade(SNOW, SNOW_LOW, 0.26, 0.38)(p), TAIL_ICE, tailTip(p)) },
  { where: region(crystals, body, maneShape, headShape), paint: crystalPaint },
  { where: (x, y, z) => nose(x, y, z) - 0.001, paint: NOSE },
]);

export const frostfang: PalModel = {
  id: "frostfang",
  plan: "quad",
  radius: 0.25,
  eye: {
    top: "#1f4a70", bottom: "#8fe2f4", ring: "#1c3a56", pupil: "#0e2438", white: "#ffffff", lash: "#2a4058", lid: seenHex("#e2ecf7"),
    iris: [0.88, 0.9], inward: 0.06, aspect: 0.98, pupilSize: 0.54, line: 0.14,
  },
  palette: { coat: "#e6eef9", socks: "#a8c8da", ears: "#8fd8de" },
  spec: {
    name: "frostfang",
    step: 0.01,
    tris: { lod0: 7800, lod1: 1590 },
    ao: 0.7,
    skeleton: skeleton("quad", {
      hips: [0, 0.31, -0.14], spine: [0, 0.34, -0.05], chest: [0, 0.34, 0.07], neck: [0, 0.43, 0.1], head: [0, 0.53, 0.13],
      jaw: [0, 0.52, 0.42], "eye*": [0.12, 0.645, 0.31], "ear*": [0.15, 0.8, 0.115], top1: [0, 0.84, 0.19], top2: [0, 0.89, 0.19],
      "legF*1": [0.09, 0.26, 0.13], "legF*2": [0.093, 0.055, 0.165], "legB*1": [0.093, 0.25, -0.145], "legB*2": [0.095, 0.055, -0.165],
      tail1: [0, 0.34, -0.21], tail2: [0.05, 0.36, -0.375], tail3: [0.08, 0.5, -0.42],
    }),
    layers: [
      {
        name: "clay",
        ...coat,
        parts: [
          part("trunk", trunk, { bone: "spine" }),
          part("breast", breast, { bone: "chest", blend: 0.1 }),
          part("rump", rump, { bone: "hips", blend: 0.1 }),
          part("neck", neck, { bone: "neck", blend: 0.07 }),
          ...pair("foreleg", foreleg, { bone: "legF*1", blend: 0.045 }),
          ...pair("thigh", thigh, { bone: "legB*1", blend: 0.06 }),
          ...pair("shin", shin, { bone: "legB*1", blend: 0.04 }),
          part("brush", tube([[0.0, 0.34, -0.2], [0.02, 0.325, -0.29]], [0.042, 0.075]), { bone: "tail1", blend: 0.03, tau: 0.04 }),
          part("brush2", brush, { bone: "tail2", blend: 0.03, tau: 0.05 }),
          part("brush3", tube([[0.08, 0.5, -0.42], [0.085, 0.545, -0.405], [0.07, 0.635, -0.35]], [0.06, 0.052, 0.008]), { bone: "tail3", blend: 0.01, tau: 0.05 }),
          part("mane", maneShape, { bone: "chest", blend: 0.012 }),
          part("head", headShape, { bone: "head", blend: 0.018 }),
          part("nose", nose, { bone: "head", blend: 0.008 }),
          ...pair("ear", earShape, { bone: "ear", blend: 0.03, tau: 0.03 }),
          part("fluff", earFluff, { bone: "head", blend: 0.012 }),
          ...pair("pawF", pawF, { bone: "legF*2", blend: 0.03, tau: 0.025, grip: 0.03 }),
          ...pair("pawB", pawB, { bone: "legB*2", blend: 0.03, tau: 0.025, grip: 0.03 }),
          part("crystal1", CRYSTALS[1]!.shape, { bone: "hips", blend: 0.004, tau: 0.01 }),
          part("crystal2", CRYSTALS[0]!.shape, { bone: "hips", blend: 0.004, tau: 0.01 }),
          part("crystal3", CRYSTALS[2]!.shape, { bone: "hips", blend: 0.004, tau: 0.01 }),
          part("crystal4", CRYSTALS[3]!.shape, { bone: "hips", blend: 0.004, tau: 0.01 }),
          part("floor", floor, { carve: true, blend: 0.012, bounds: { min: [-1, -1, -1], max: [1, 0.05, 1] } }),
        ],
        surface: (p) => [nose(...p) < 0.002 ? 0.8 : crystals(...p) < 0.004 ? 0.85 : 0, crystals(...p) < 0.004 ? 0.55 : others(...p) < 0 ? 0.42 * tailTip(p) : 0],
        strokes: [
          { points: [[-0.074, 0.527, 0.4], [-0.05, 0.505, 0.42], [-0.015, 0.512, 0.44], [0, 0.522, 0.45], [0.015, 0.512, 0.44], [0.05, 0.505, 0.42], [0.074, 0.527, 0.4]], radius: 0.005, color: LINE, bone: "head" },
          fine({ points: [[0, 0.558, 0.46], [0, 0.522, 0.45]], radius: 0.004, color: LINE, bone: "head", taper: 0.8 }),
          // Two little fangs.
          ...strokes({ points: [[0.05, 0.505, 0.42], [0.051, 0.478, 0.415]], radius: 0.0105, color: WHITE, bone: "head", taper: 0.25, lift: 0.75 }),
        ],
        patches: [
          ...mouth([0, 0.49, 0.43], [0.045, 0.034]),
          ...spots([0.172, 0.557, 0.28], [0.04, 0.02], BLUSH, { bone: "head" }),
          ...spots([0.088, 0.737, 0.33], [0.027, 0.019], SOCK, { bone: "head", tilt: 0.45 }),
        ],
      },
    ],
    eyes: [
      { bone: "eyeL", at: [0.122, 0.645, 0.33], size: [0.06, 0.062], facing: [0.36, 0.09, 0.93], bulge: 0.019 },
      { bone: "eyeR", at: [-0.122, 0.645, 0.33], size: [0.06, 0.062], facing: [-0.36, 0.09, 0.93], bulge: 0.019 },
    ],
  },
};
