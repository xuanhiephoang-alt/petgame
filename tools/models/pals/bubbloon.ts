import { coats, curve, mix, op, pair, part, prim, region, seen, seenHex, smax, smoothstep, type Sdf, type Vec3 } from "../lib/index.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { skeleton } from "./plans.ts";

const { ellipsoid, sphere, tube, sheet } = prim;

const SKY = seen("#96d6f5"), DEEP = seen("#6fb5e6"), PALE = seen("#cdeefd"), PALE_LOW = seen("#abd3f5");
const FIN = seen("#4891c6"), FIN_LIGHT = seen("#67aedb"), FIN_DARK = seen("#33709f"), LINE = seen("#24406e"), BLUSH = seen("#f9b0b4");

const MIDDLE: Vec3 = [0, 0.448, 0], R = 0.362;
const ball = sphere(MIDDLE, R);

// Curl of water on top: a snail shell of a tube, turned so that it reads from the front and from the side.
const CURL_TURN = -0.32;
const curlPoint = (x: number, y: number): Vec3 => [x * Math.cos(CURL_TURN), y, x * Math.sin(CURL_TURN)];
const spiral: Vec3[] = [curlPoint(0.045, 0.775), curlPoint(-0.03, 0.8)];
for (let i = 0; i <= 14; i++) {
  // Up the left side, over the top and inwards: one turn and a quarter.
  const t = i / 14, a = Math.PI * (1.12 - 2.22 * t), r = 0.088 - 0.06 * t;
  spiral.push(curlPoint(-0.012 + 0.03 * t + Math.cos(a) * r, 0.904 - 0.006 * t + Math.sin(a) * r * 0.86));
}
const CURL = curve(spiral, 60);
const curlRadius = (t: number): number => 0.039 - 0.023 * smoothstep(0.12, 0.95, t) + 0.026 * smoothstep(0.13, 0, t);
const curl = tube(CURL, curlRadius, 60);
const curlPiece = (from: number, to: number): Sdf => tube(CURL.slice(from, to + 1), (t) => curlRadius((from + (to - from) * t) / 60), to - from);
const lower = curlPiece(0, 14), upper = curlPiece(14, 60);

/** Outline of a rounded fan. */
const fan = (wide: number) => (t: number): number =>
  wide * (0.36 + 0.64 * Math.sin(Math.min(1, t * 1.2) * Math.PI * 0.5)) * Math.sqrt(1 - 0.8 * Math.max(0, (t - 0.6) / 0.4) ** 2);
const FIN_AT: Vec3 = [0.325, 0.375, 0.03], FIN_TURN: Vec3 = [0.35, 0.5, -1.95];
const finSheet = sheet({ at: FIN_AT, rot: FIN_TURN, length: 0.178, width: fan(0.082), half: 0.019, bend: 0.012 });

// Tail fin: two round lobes like a heart, hanging below and behind so that it shows from the front as well.
const lobe = op.smoothUnion(0.03,
  ellipsoid([0.066, 0.083, -0.352], [0.058, 0.08, 0.033], [0.75, 0, 0.55]),
  ellipsoid([0.03, 0.118, -0.315], [0.05, 0.058, 0.036], [0.75, 0, 0.3]));
const tailRoot = tube([[0, 0.24, -0.19], [0, 0.172, -0.262], [0, 0.128, -0.31]], [0.105, 0.07, 0.042]);

const fins = op.mirrorX(finSheet), tail = op.smoothUnion(0.02, op.mirrorX(lobe), tailRoot);
/** Rays of a fin: thin lines from its root to its edge. */
const local = (at: Vec3, rot: Vec3, points: [number, number][], side: 1 | -1): Vec3[] => {
  const c = [Math.cos(rot[0]), Math.sin(rot[0]), Math.cos(rot[1]), Math.sin(rot[1]), Math.cos(rot[2]), Math.sin(rot[2])] as const;
  const [a, b, d, e, f, g] = c;
  return points.map(([x, y]): Vec3 => [
    side * (d * f * x - d * g * y + at[0]),
    (a * g + b * f * e) * x + (a * f - b * g * e) * y + at[1],
    (b * g - a * f * e) * x + (b * f + a * g * e) * y + at[2],
  ]);
};
const rays = ([1, -1] as const).flatMap((side) => [
  ...[[[-0.006, 0.05], [-0.03, 0.135]], [[0.01, 0.05], [0.022, 0.142]]].flatMap((l) => [0.03, -0.03].map((z) => ({
    points: local(FIN_AT, FIN_TURN, l as [number, number][], side).map((p): Vec3 => [p[0], p[1], p[2] + z]), radius: 0.0048, color: FIN_DARK, bone: side > 0 ? "finL" : "finR", lift: 0,
  }))),
]);

const belly: Sdf = (x, y, z) => {
  // A cap of the ball below and in front.
  const l = Math.hypot(x, y - MIDDLE[1], z) || 1;
  return (0.685 - (-(y - MIDDLE[1]) * 0.86 + z * 0.51) / l) * 0.3;
};
const body = region(ball, curl, fins, tail);
const on = (mark: Sdf): Sdf => (x, y, z) => smax(body(x, y, z), mark(x, y, z), 0.002);
const fade = (p: Vec3): number => smoothstep(0.1, 0.62, p[1]);

const coat = coats((p) => mix(DEEP, SKY, fade(p)), [
  { where: on(belly), paint: (p) => mix(PALE_LOW, PALE, smoothstep(0.1, 0.24, p[1])) },
  { where: region(curl, ball), paint: (p) => mix(FIN, FIN_LIGHT, smoothstep(0.82, 1, p[1])) },
  { where: region(fins, ball), paint: (p) => mix(FIN_LIGHT, FIN, smoothstep(0.34, 0.44, Math.abs(p[0]))) },
  { where: region(tail, ball), paint: (p) => mix(FIN, FIN_LIGHT, smoothstep(0.02, 0.16, p[1])) },
  { where: op.mirrorX(ellipsoid([0.218, 0.39, 0.29], [0.05, 0.027, 0.09])), paint: BLUSH, cover: 0.9 },
]);

export const bubbloon: PalModel = {
  id: "bubbloon",
  plan: "float",
  radius: 0.33,
  eye: {
    top: "#1c2f63", bottom: "#4fb0de", ring: "#172650", pupil: "#101c44", white: "#f4fbff", lash: "#1c2c58", lid: seenHex("#92d1f3"),
    iris: [0.93, 0.95], inward: 0.02, aspect: 0.96, pupilSize: 0.52, line: 0.12,
  },
  palette: { body: "#9ad8f3", belly: "#d3f0fb", fins: "#4a94c6" },
  spec: {
    name: "bubbloon",
    step: 0.01,
    tris: { lod0: 7800, lod1: 1580 },
    ao: 0.6,
    skeleton: skeleton("float", {
      hips: MIDDLE, jaw: [0, 0.418, 0.36], "eye*": [0.158, 0.482, 0.32], "fin*": [0.325, 0.375, 0.03],
      tail1: [0, 0.18, -0.21], tail2: [0, 0.11, -0.275], top1: [0.01, 0.79, 0], top2: curlPoint(-0.07, 0.9),
    }),
    layers: [
      {
        name: "clay",
        ...coat,
        parts: [
          part("ball", ball, { bone: "hips" }),
          ...pair("fin", finSheet, { bone: "fin", blend: 0.022, tau: 0.02 }),
          part("tailRoot", tailRoot, { bone: "tail1", blend: 0.06, tau: 0.035 }),
          ...pair("lobe", lobe, { blend: 0.02, tau: 0.03 }).map((p) => ({ ...p, bone: "tail2" })),
          part("curlLow", lower, { bone: "top1", blend: 0.03, tau: 0.03 }),
          part("curlHigh", upper, { bone: "top2", blend: 0.004, tau: 0.03 }),
          part("curl", curl, { bone: "top2", blend: 0, tau: 0.03 }),
        ],
        // Water lets light through: the shaded half glows a little instead of turning grey.
        surface: (p) => [0.3, body(...p) < 0 ? 0.24 * smoothstep(0.62, 0.2, p[1]) : 0],
        strokes: [
          { points: [[-0.042, 0.43, 0.355], [-0.024, 0.413, 0.36], [0, 0.407, 0.362], [0.024, 0.413, 0.36], [0.042, 0.43, 0.355]], radius: 0.0052, color: LINE, bone: "hips" },
          ...rays,
        ],
        patches: [...mouth([0, 0.402, 0.36], [0.038, 0.036])],
      },
      {
        name: "glass",
        detail: 0.6,
        parts: [part("shell", sphere(MIDDLE, R + 0.007), { bone: "hips" })],
        color: () => seen("#d8f3ff"),
      },
    ],
    eyes: [
      { bone: "eyeL", at: [0.158, 0.482, 0.32], size: [0.066, 0.069], bulge: 0.02 },
      { bone: "eyeR", at: [-0.158, 0.482, 0.32], size: [0.066, 0.069], bulge: 0.02 },
    ],
  },
};
