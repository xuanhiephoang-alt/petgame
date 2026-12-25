import { coats, mix, op, pair, part, prim, region, seen, seenHex, smax, smoothstep, withBounds, type Sdf, type Vec3 } from "../lib/index.ts";
import { spot, spots } from "./marks.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { skeleton } from "./plans.ts";

const { ellipsoid, roundCone, sphere, tube } = prim;

const PINK = seen("#f28586"), DEEP = seen("#d8626c"), SHELL = seen("#e4626b"), SHELL_LOW = seen("#b84657"), PALE = seen("#f8b0b2"), LINE = seen("#6b1f33"), BLUSH = seen("#e0606c");
const CORAL = seen("#e8636f"), ORANGE = seen("#f29a66"), TIP = seen("#fbc3a4");

// The soft front of the crab, and the domed shell it carries like a rucksack.
const bodyShape = ellipsoid([0, 0.385, 0.03], [0.358, 0.285, 0.262]);
const dome = ellipsoid([0, 0.425, -0.12], [0.388, 0.305, 0.325]);
/** Where the shell ends towards the face. */
const front = (x: number, y: number): number => 0.02 + 0.32 * (y - 0.4) - 0.42 * x * x;
const shellShape = op.smoothUnion(0.09,
  op.smoothSubtract(dome, (x, y, z) => Math.min(front(x, y) - z, y - 0.235) * 0.9, 0.05),
  // The rolled rim round the lower edge.
  op.mirrorX(tube([[0.352, 0.34, -0.05], [0.362, 0.275, -0.14], [0.315, 0.25, -0.27], [0.19, 0.24, -0.37], [0, 0.236, -0.41]], [0.022, 0.03, 0.034, 0.034, 0.034])));

const stalk = op.smoothUnion(0.03, tube([[0.135, 0.585, 0.14], [0.155, 0.66, 0.16], [0.17, 0.72, 0.16]], [0.045, 0.036, 0.036]), sphere([0.178, 0.735, 0.16], 0.088));

/** Three pointed legs a side: hip, knee, tip. */
const LEGS: [Vec3, Vec3, Vec3][] = [
  [[0.2, 0.22, 0.11], [0.325, 0.185, 0.15], [0.335, 0.012, 0.185]],
  [[0.22, 0.22, -0.04], [0.385, 0.2, -0.035], [0.432, 0.012, -0.03]],
  [[0.2, 0.22, -0.18], [0.325, 0.19, -0.255], [0.365, 0.012, -0.32]],
];
const legs = LEGS.map(([hip, knee, tip]) => op.smoothUnion(0.03, roundCone(hip, knee, 0.055, 0.05), tube([knee, [knee[0] + 0.022, 0.12, (knee[2] * 2 + tip[2]) / 3], tip], [0.05, 0.042, 0.013])));

// Claws: a round mitten with a wedge cut into it; the inner half above the notch is the finger that moves.
const CLAW: Vec3 = [0.5, 0.54, 0.215];
const arm = tube([[0.28, 0.34, 0.13], [0.385, 0.34, 0.205], [0.465, 0.41, 0.215]], [0.055, 0.052, 0.06]);
const mitten = op.smoothUnion(0.05, ellipsoid(CLAW, [0.15, 0.15, 0.108]),
  // Two blunt points, bent towards each other.
  tube([[0.405, 0.57, 0.215], [0.385, 0.65, 0.225], [0.422, 0.718, 0.24]], [0.055, 0.05, 0.016]), tube([[0.59, 0.57, 0.215], [0.617, 0.65, 0.225], [0.575, 0.722, 0.24]], [0.06, 0.055, 0.016]));
/** The gap runs right through, narrow below and wide between the points. */
const gap: Sdf = (x, y) => (Math.abs(x - 0.497 - 0.05 * (y - 0.58)) - 0.006 - 0.3 * Math.max(0, y - 0.585)) * 0.9 + 1.2 * Math.max(0, 0.585 - y);
const clawShape = withBounds(op.smoothSubtract(mitten, gap, 0.022), { min: [0.32, 0.37, 0.08], max: [0.7, 0.75, 0.36] });
const cut: Sdf = (x, y) => Math.max(0.585 - y, x - 0.497) * 0.9;
const palm: Sdf = (x, y, z) => smax(clawShape(x, y, z), -cut(x, y, z), 0.004), finger: Sdf = (x, y, z) => smax(clawShape(x, y, z), cut(x, y, z), 0.004);
const clawBox = { min: [0.32, 0.36, 0.08] as Vec3, max: [0.7, 0.76, 0.36] as Vec3 };

/** Coral: each branch a stem and its twigs, thick as fingers, with round ends. */
interface Branch { color: Vec3; lines: Vec3[][] }
const BRANCHES: Branch[] = [
  { color: ORANGE, lines: [[[-0.085, 0.66, -0.09], [-0.08, 0.78, -0.08], [-0.125, 0.92, -0.075]], [[-0.083, 0.79, -0.08], [-0.035, 0.87, -0.06]], [[-0.1, 0.82, -0.08], [-0.155, 0.845, -0.05]]] },
  { color: CORAL, lines: [[[0.03, 0.68, -0.17], [0.035, 0.84, -0.17], [0.0, 0.97, -0.17]], [[0.035, 0.86, -0.17], [0.08, 0.98, -0.18]], [[0.033, 0.78, -0.17], [0.095, 0.86, -0.15]]] },
  { color: CORAL, lines: [[[0.18, 0.63, -0.08], [0.18, 0.78, -0.09], [0.165, 0.915, -0.09]], [[0.18, 0.75, -0.09], [0.275, 0.82, -0.1]], [[0.178, 0.82, -0.09], [0.215, 0.88, -0.05]]] },
  { color: CORAL, lines: [[[-0.2, 0.62, -0.12], [-0.215, 0.74, -0.13], [-0.285, 0.82, -0.13]], [[-0.21, 0.72, -0.13], [-0.295, 0.73, -0.1]]] },
  { color: ORANGE, lines: [[[-0.19, 0.64, -0.2], [-0.2, 0.78, -0.21], [-0.18, 0.89, -0.21]], [[-0.2, 0.77, -0.21], [-0.245, 0.86, -0.22]]] },
  { color: CORAL, lines: [[[0.03, 0.67, -0.03], [0.02, 0.76, -0.01], [-0.02, 0.83, 0]], [[0.02, 0.76, -0.01], [0.065, 0.815, 0.01]]] },
  { color: ORANGE, lines: [[[0.12, 0.64, -0.24], [0.13, 0.76, -0.26], [0.11, 0.86, -0.27]], [[0.13, 0.76, -0.26], [0.185, 0.82, -0.28]]] },
];
const branchShapes = BRANCHES.map((b) => op.smoothUnion(0.022, ...b.lines.map((l, i) => tube(l, i ? [0.027, 0.024] : [0.034, 0.03, 0.0255], 10))));
const crown = op.smoothUnion(0.018, ...branchShapes);
const ends = BRANCHES.flatMap((b) => b.lines.map((l) => l[l.length - 1]!));
const coralPaint = (p: Vec3): Vec3 => {
  let best = Infinity, at = 0;
  branchShapes.forEach((f, i) => {
    const d = f(...p);
    if (d < best) {
      best = d;
      at = i;
    }
  });
  let end = Infinity;
  for (const e of ends) end = Math.min(end, Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]));
  const c = BRANCHES[at]!.color;
  return mix(mix(mix(c, SHELL_LOW, 0.35), c, smoothstep(0.66, 0.78, p[1])), TIP, 0.75 * smoothstep(0.075, 0.02, end));
};

const belly: Sdf = (x, y, z) => smax(y - 0.268 + 1.35 * x * x, -0.05 - z, 0.02) * 0.8;
const limbs = op.mirrorX(op.union(...legs, arm, clawShape, stalk));
const onBody = region(bodyShape, shellShape, limbs);
const shade = (light: Vec3, dark: Vec3, from: number, to: number) => (p: Vec3): Vec3 => mix(dark, light, smoothstep(from, to, p[1]));
const claws = op.mirrorX(clawShape);
/** All of it that shows: also where the soft body lies just under it. */
const onShell: Sdf = (x, y, z) => { const d = shellShape(x, y, z); return Math.max(z - front(x, y) - 0.004, d - 0.014, d - limbs(x, y, z), 0.009 - crown(x, y, z)); };

const coat = coats(shade(PINK, DEEP, 0.1, 0.5), [
  { where: onShell, paint: shade(SHELL, SHELL_LOW, 0.2, 0.52) },
  { where: (x, y, z) => smax(onBody(x, y, z), belly(x, y, z), 0.002), paint: PALE },
  { where: region(claws, op.mirrorX(arm)), paint: shade(PINK, DEEP, 0.38, 0.6) },
  { where: (x, y, z) => crown(x, y, z) - 0.009, paint: coralPaint },
]);

export const coralcrab: PalModel = {
  id: "coralcrab",
  plan: "crab",
  radius: 0.42,
  eye: {
    top: "#1c0d12", bottom: "#8a4a50", ring: "#1c0b10", pupil: "#100608", white: "#fff8f4", lash: "#4e1526", lid: seenHex("#ee7a7d"),
    iris: [0.94, 0.95], inward: 0, aspect: 1, pupilSize: 0.6, line: 0.13,
  },
  palette: { coat: "#ee777a", belly: "#f6a9ab" },
  spec: {
    name: "coralcrab",
    step: 0.01,
    tris: { lod0: 7700, lod1: 1580 },
    ao: 0.75,
    skeleton: skeleton("crab", {
      hips: [0, 0.3, 0], jaw: [0, 0.42, 0.28], "stalk*": [0.14, 0.61, 0.145], "eye*": [0.178, 0.735, 0.16],
      "claw*1": [0.3, 0.34, 0.12], "claw*2": [0.465, 0.41, 0.215], "claw*3": [0.43, 0.585, 0.215],
      "legF*1": LEGS[0]![0], "legF*2": [0.33, 0.06, 0.175], "legM*1": LEGS[1]![0], "legM*2": [0.42, 0.06, -0.032], "legB*1": LEGS[2]![0], "legB*2": [0.355, 0.06, -0.3],
      top1: [0, 0.68, -0.12],
    }),
    layers: [
      {
        name: "clay",
        ...coat,
        parts: [
          part("body", bodyShape, { bone: "hips" }),
          part("shell", shellShape, { bone: "hips", blend: 0.008 }),
          ...["F", "M", "B"].flatMap((n, i) => pair(`leg${n}`, legs[i]!, { bone: `leg${n}*1`, blend: 0.03, tau: 0.025 })),
          ...["F", "M", "B"].flatMap((n, i) => pair(`tip${n}`, roundCone([(LEGS[i]![2][0] + LEGS[i]![1][0]) / 2 + 0.012, 0.06, LEGS[i]![1][2] * 0.35 + LEGS[i]![2][2] * 0.65], LEGS[i]![2], 0.016, 0.012), { bone: `leg${n}*2`, blend: 0.004, tau: 0.03, grip: 0.035 })),
          ...pair("arm", arm, { bone: "claw*1", blend: 0.035, tau: 0.03 }),
          ...pair("palm", palm, { bone: "claw*2", blend: 0.012, tau: 0.02, bounds: clawBox }),
          ...pair("finger", finger, { bone: "claw*3", blend: 0.002, tau: 0.02, bounds: clawBox }),
          ...pair("stalk", stalk, { bone: "stalk", blend: 0.03, tau: 0.025 }),
          part("crown", crown, { bone: "top1", blend: 0.014, tau: 0.02 }),
        ],
        // Wet and smooth, the shell most of all.
        surface: (p) => [onShell(...p) < 0 ? 0.75 : crown(...p) < 0.01 ? 0.1 : 0.45, crown(...p) < 0.006 ? 0.06 : 0],
        strokes: [
          { points: [[-0.056, 0.462, 0.3], [-0.034, 0.437, 0.3], [0, 0.427, 0.3], [0.034, 0.437, 0.3], [0.056, 0.462, 0.3]], radius: 0.0062, color: LINE, bone: "hips" },
        ],
        patches: [
          ...mouth([0, 0.418, 0.3], [0.05, 0.036]),
          ...spots([0.165, 0.435, 0.27], [0.05, 0.028], BLUSH, { bone: "hips" }),
          // Shine painted on the shell, as on a glazed pot.
          ...([[[-0.2, 0.56, -0.34], [0.062, 0.034], 0.45], [[-0.27, 0.5, -0.29], [0.02, 0.016], 0.4]] as [Vec3, [number, number], number][]).map(([at, size, tilt]) => spot(at, size, PALE, { bone: "hips", tilt, near: true })),
        ],
      },
    ],
    eyes: [
      { bone: "eyeL", at: [0.192, 0.742, 0.24], size: [0.07, 0.072], facing: [0.16, 0.12, 0.98], bulge: 0.022 },
      { bone: "eyeR", at: [-0.192, 0.742, 0.24], size: [0.07, 0.072], facing: [-0.16, 0.12, 0.98], bulge: 0.022 },
    ],
  },
};
