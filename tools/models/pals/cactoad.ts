import { coats, mix, op, pair, part, prim, region, seen, seenHex, smax, smoothstep, withBounds, type Sdf, type Stroke, type Vec3 } from "../lib/index.ts";
import { fine, spots } from "./marks.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { flower, petalPaint } from "./plants.ts";
import { skeleton } from "./plans.ts";

const { ellipsoid, roundCone } = prim;

const GREEN = seen("#7fa75c"), DEEP = seen("#588a4e"), CREAM = seen("#faf2d0"), SAND = seen("#e0cda6"), LINE = seen("#2f5a36"), BLUSH = seen("#f0928e");
const CACTUS = seen("#62975a"), CACTUS_LOW = seen("#44784a"), RIB = seen("#33643e"), PINK = seen("#fbd0d6"), ROSE = seen("#e57f97"), WART = seen("#6a9654");

// Head and body are one: a big sitting toad with a flat brow and a wide mouth.
const seat = ellipsoid([0, 0.3, -0.09], [0.352, 0.255, 0.31]);
const breast = ellipsoid([0, 0.335, 0.115], [0.315, 0.255, 0.275]);
const face = ellipsoid([0, 0.55, 0.165], [0.27, 0.125, 0.235]);
const snout = ellipsoid([0, 0.545, 0.29], [0.17, 0.085, 0.115]);
const bump = ellipsoid([0.2, 0.665, 0.17], [0.115, 0.113, 0.12]);
const headShape = op.smoothUnion(0.06, op.smoothUnion(0.1, face, snout), op.mirrorX(bump));
const back = ellipsoid([0, 0.49, -0.08], [0.24, 0.17, 0.2]);

const thigh = op.smoothUnion(0.07, ellipsoid([0.31, 0.225, -0.17], [0.115, 0.15, 0.165], [0.35, 0.15, -0.15]), roundCone([0.33, 0.17, -0.08], [0.3, 0.075, -0.02], 0.085, 0.05));
const armShape = op.smoothUnion(0.04, roundCone([0.27, 0.32, 0.12], [0.235, 0.14, 0.17], 0.088, 0.066), roundCone([0.235, 0.14, 0.17], [0.19, 0.06, 0.2], 0.062, 0.052));
const toes = (x: number, z: number, wide: number, turn: number): Sdf => {
  const c = Math.cos(turn), s = Math.sin(turn);
  const at = (dx: number, dz: number, y: number): Vec3 => [x + dx * c + dz * s, y, z - dx * s + dz * c];
  return op.smoothUnion(0.022, ellipsoid(at(0, 0, 0.032), [wide * 0.72, 0.034, wide * 0.8], [0, turn, 0]),
    ...([[-0.75, 0.62], [-0.02, 0.98], [0.72, 0.66]] as const).map(([dx, dz]) => roundCone(at(dx * wide * 0.3, dz * wide * 0.3, 0.03), at(dx * wide, dz * wide, 0.027), 0.03, 0.026)));
};
const hand = toes(0.188, 0.225, 0.07, -0.12), foot = toes(0.29, 0.0, 0.085, 0.3);
const floor: Sdf = (_x, y) => y - 0.003;

// Warts: low bumps, most of them on the back.
const WARTS: [number, number, number, number][] = [
  [0.13, 0.6, -0.16, 0.034], [0.2, 0.55, -0.08, 0.026], [0.24, 0.47, -0.2, 0.036], [0.1, 0.5, -0.33, 0.032], [0.18, 0.4, -0.34, 0.03], [0.31, 0.42, -0.06, 0.03], [0.29, 0.34, -0.26, 0.026],
  [0.33, 0.44, 0.08, 0.022], [0.05, 0.4, -0.385, 0.024], [0.25, 0.52, 0.0, 0.022], [0.12, 0.28, -0.37, 0.026], [0.36, 0.28, -0.09, 0.022], [0.335, 0.14, -0.12, 0.022],
];
const main = op.smoothUnion(0.12, seat, breast, back);
const warts = op.union(...WARTS.map(([x, y, z, r], i) => {
  // Set onto the skin, a third of each standing out; the two sides a little different.
  const f = main(x, y, z), k = 1 - (f + r * 0.45) / Math.hypot(x, y - 0.33, z + 0.06);
  return op.union(...([1, -1] as const).map((s) => {
    const j = s < 0 ? 1 + 0.05 * Math.sin(i * 7.3) : 1;
    return ellipsoid([s * x * k * j, 0.33 + (y - 0.33) * k, -0.06 + (z + 0.06) * k], [r, r * 0.85, r]);
  }));
}));
const limbs = op.mirrorX(op.union(armShape, hand, foot));

// Cactus: a ribbed ball sitting in a dimple of the back, leaning back a little.
const POT: Vec3 = [0, 0.775, -0.155], LEAN = -0.2;
const RIBS = 10;
const cactus: Sdf = op.rotate(withBounds((x, y, z) => {
  const px = x - POT[0], py = y - POT[1], pz = z - POT[2];
  const r = Math.sqrt(px * px + (py / 1.02) ** 2 + pz * pz), a = Math.atan2(px, pz), side = Math.sqrt(px * px + pz * pz) / (r || 1);
  // Rounded ribs with a sharp valley between them.
  return (r - 0.137 + 0.02 * side * (1 - Math.abs(Math.cos((a * RIBS) / 2)) ** 0.9)) * 0.85;
}, { min: [-0.15, 0.62, -0.31], max: [0.15, 0.93, 0] }), [LEAN, 0, 0], POT);
const turned = (p: Vec3): Vec3 => {
  const y = p[1] - POT[1], z = p[2] - POT[2];
  return [p[0], POT[1] + y * Math.cos(LEAN) - z * Math.sin(LEAN), POT[2] + y * Math.sin(LEAN) + z * Math.cos(LEAN)];
};
/** Thorns: short dark ticks on the ribs. */
const thorns = Array.from({ length: RIBS }, (_, i) => [0.35, 0.05, -0.28].map((h, j): Stroke => {
  const a = ((i + 0.06 * (j - 1)) / RIBS) * Math.PI * 2, up = h + (i % 2) * 0.15;
  const at = (u: number, da: number): Vec3 => turned([POT[0] + Math.sin(a + da) * Math.cos(u) * 0.137, POT[1] + Math.sin(u) * 0.139, POT[2] + Math.cos(a + da) * Math.cos(u) * 0.137]);
  return fine({ points: [at(up - 0.07, -0.02), at(up, 0), at(up + 0.09, 0.05)], radius: 0.0042, color: CREAM, bone: "top1", lift: 0.5 });
})).flat();

const BLOOM = turned([0, 0.9, -0.155]);
const { petals } = flower(BLOOM, [
  { count: 6, length: 0.094, width: 0.036, open: 1.1, out: 0.012, up: 0.004, half: 0.0125 },
  { count: 5, length: 0.102, width: 0.036, open: 0.5, out: 0.014, up: 0.006, turn: 0.5, half: 0.0125 },
], [LEAN, 0]);

/** The mouth: up in the middle, sagging, corners turned up. */
const lip = (x: number): number => 0.508 + 0.009 * Math.cos(Math.min(1, Math.abs(x) / 0.13) * Math.PI) + 5.2 * Math.max(0, Math.abs(x) - 0.13) ** 2;
const belly: Sdf = (x, y, z) => smax(ellipsoid([0, 0.31, 0.27], [0.328, 0.255, 0.335])(x, y, z), y - lip(x), 0.004);
const onBody = region(op.smoothUnion(0.08, main, headShape), limbs, op.mirrorX(thigh));
const on = (where: Sdf, mark: Sdf): Sdf => (x, y, z) => smax(where(x, y, z), mark(x, y, z), 0.002);
const under: Sdf = (x, y, z) => smax(y - 0.13, -0.2 - z, 0.02) + 0.1 * Math.max(0, Math.abs(x) - 0.25);

const coat = coats((p) => mix(DEEP, GREEN, smoothstep(0.08, 0.5, p[1])), [
  { where: warts, paint: (p) => mix(DEEP, WART, smoothstep(0.1, 0.55, p[1])), soft: 0.012, cover: 0.7 },
  { where: on(onBody, (x, y, z) => Math.min(belly(x, y, z), under(x, y, z))), paint: (p) => mix(SAND, CREAM, smoothstep(0.1, 0.22, p[1])) },
  { where: region(cactus, main, headShape), paint: (p) => {
    const a = Math.atan2(p[0] - POT[0], p[2] - POT[2]);
    return mix(RIB, mix(CACTUS_LOW, CACTUS, smoothstep(0.66, 0.84, p[1])), smoothstep(0.02, 0.4, Math.abs(Math.cos((a * RIBS) / 2))));
  } },
  { where: region(petals, cactus), paint: petalPaint(BLOOM, 0.105, ROSE, PINK) },
]);

export const cactoad: PalModel = {
  id: "cactoad",
  plan: "frog",
  radius: 0.36,
  eye: {
    top: "#e3b24a", bottom: "#ffe08a", ring: "#8a5a1c", pupil: "#33220a", white: "#fff6d8", lash: "#30431c", lid: seenHex("#90b268"),
    iris: [0.93, 0.94], inward: 0, aspect: 1, pupilSize: 0.66, line: 0.1,
  },
  palette: { coat: "#86ab62", belly: "#f6eecc", cactus: "#6f9f55" },
  spec: {
    name: "cactoad",
    step: 0.01,
    tris: { lod0: 7800, lod1: 1590 },
    ao: 0.75,
    skeleton: skeleton("frog", {
      hips: [0, 0.22, -0.12], chest: [0, 0.34, 0.03], head: [0, 0.47, 0.08], throat: [0, 0.4, 0.33], jaw: [0, 0.515, 0.4], "eye*": [0.225, 0.675, 0.25], collar: [0, 0.45, 0],
      top1: [0, 0.65, -0.13], top2: BLOOM, "arm*": [0.27, 0.32, 0.12], "hand*": [0.19, 0.05, 0.21], "leg*1": [0.32, 0.26, -0.15], "leg*2": [0.29, 0.045, 0],
    }),
    layers: [
      {
        name: "clay",
        ...coat,
        parts: [
          part("seat", seat, { bone: "hips" }),
          part("breast", breast, { bone: "chest", blend: 0.12, tau: 0.07 }),
          part("back", back, { bone: "chest", blend: 0.12, tau: 0.07 }),
          part("head", headShape, { bone: "head", blend: 0.08, tau: 0.06 }),
          part("warts", warts, { lying: true, blend: 0.02 }),
          ...pair("thigh", thigh, { bone: "leg*1", blend: 0.055 }),
          ...pair("arm", armShape, { bone: "arm", blend: 0.035, tau: 0.03 }),
          ...pair("hand", hand, { bone: "hand", blend: 0.025, tau: 0.02, grip: 0.03 }),
          ...pair("foot", foot, { bone: "leg*2", blend: 0.025, tau: 0.02, grip: 0.03 }),
          part("cactus", cactus, { bone: "top1", blend: 0.008, tau: 0.02 }),
          part("petals", petals, { bone: "top2", blend: 0.003, tau: 0.015 }),
          part("floor", floor, { carve: true, blend: 0.01, bounds: { min: [-1, -1, -1], max: [1, 0.05, 1] } }),
        ],
        surface: (p) => [0.22, petals(...p) < 0.004 ? 0.12 : on(onBody, belly)(...p) < 0 ? 0.12 : 0.03],
        strokes: [
          { points: [-0.245, -0.205, -0.16, -0.11, -0.055, 0, 0.055, 0.11, 0.16, 0.205, 0.245].map((x): Vec3 => [x, lip(x), 0.42 - 2 * x * x]), radius: 0.0058, color: LINE, bone: "head" },
          ...thorns,
        ],
        patches: [
          ...mouth([0, 0.462, 0.41], [0.12, 0.05], [0, 0.05, 1]),
          ...spots([0.036, 0.59, 0.39], [0.011, 0.0065], LINE, { bone: "head", segments: 10, tilt: 0.7 }),
          ...spots([0.265, 0.54, 0.3], [0.045, 0.024], BLUSH, { bone: "head" }),
        ],
      },
    ],
    eyes: [
      { bone: "eyeL", at: [0.24, 0.683, 0.28], size: [0.086, 0.086], facing: [0.34, 0.15, 0.93], bulge: 0.03 },
      { bone: "eyeR", at: [-0.24, 0.683, 0.28], size: [0.086, 0.086], facing: [-0.34, 0.15, 0.93], bulge: 0.03 },
    ],
  },
};
