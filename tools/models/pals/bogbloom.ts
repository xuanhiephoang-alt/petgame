import { coats, mix, op, pair, part, prim, region, seen, seenHex, smax, smoothstep, withBounds, type Sdf, type Stroke, type Vec3 } from "../lib/index.ts";
import { fine, spot, spots } from "./marks.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { flower, petalPaint } from "./plants.ts";
import { skeleton } from "./plans.ts";

const { ellipsoid, roundCone } = prim;

const OLIVE = seen("#929e58"), DEEP = seen("#6b783f"), CREAM = seen("#eceaa6"), CREAM_LOW = seen("#d6cf88");
const PAD = seen("#7cab58"), PAD_LOW = seen("#5f9148"), VEIN = seen("#93bd6c"), LINE = seen("#4b4a24"), BLUSH = seen("#e89a86");
const PINK = seen("#fbd3de"), ROSE = seen("#dc7c9a"), GOLD = seen("#f2cc55"), LIPS = seen("#e08a8c");

// Head: a wide soft loaf with an eye bump at each end of the brow.
const skull = ellipsoid([0, 0.625, 0.05], [0.29, 0.195, 0.275]);
const cheeks = ellipsoid([0, 0.565, 0.085], [0.332, 0.14, 0.27]);
const bump = ellipsoid([0.2, 0.735, 0.115], [0.108, 0.112, 0.115]);
const headShape = op.smoothUnion(0.07, op.smoothUnion(0.12, skull, cheeks), op.mirrorX(bump));

// Body: a sitting pear.
const seat = ellipsoid([0, 0.2, 0.0], [0.33, 0.205, 0.285]);
const chest = ellipsoid([0, 0.34, 0.03], [0.265, 0.17, 0.235]);
const thigh = ellipsoid([0.315, 0.135, 0.035], [0.095, 0.132, 0.2], [0, 0.12, -0.12]);
const armShape = op.smoothUnion(0.04, roundCone([0.215, 0.31, 0.16], [0.17, 0.11, 0.265], 0.07, 0.052), roundCone([0.17, 0.11, 0.265], [0.16, 0.05, 0.285], 0.05, 0.044));
/** Webbed toes: three round tips joined by a flat pad. */
const webbed = (x: number, z: number, wide: number, turn: number): Sdf => {
  const c = Math.cos(turn), s = Math.sin(turn);
  const at = (dx: number, dz: number, y: number): Vec3 => [x + dx * c + dz * s, y, z - dx * s + dz * c];
  return op.smoothUnion(0.03, ellipsoid(at(0, 0, 0.026), [wide * 0.75, 0.026, wide * 0.9], [0, turn, 0]),
    ...([[-0.72, 0.72], [0, 1.02], [0.72, 0.72]] as const).map(([dx, dz]) => roundCone(at(0, 0, 0.026), at(dx * wide, dz * wide, 0.023), 0.026, 0.024)));
};
const hand = webbed(0.158, 0.275, 0.06, 0.1), foot = webbed(0.3, 0.215, 0.085, 0.35);
const floor: Sdf = (_x, y) => y - 0.003;
const stub = roundCone([0, 0.12, -0.2], [0, 0.075, -0.37], 0.1, 0.035);
const trunk = op.smoothUnion(0.12, seat, chest), body = op.smoothUnion(0.05, trunk, stub, op.mirrorX(thigh));
const limbs = op.mirrorX(op.union(armShape, hand, foot));

// Collar: a lily pad worn round the neck, its rim wavy and drooping, with the notch of the leaf in front.
const RIM: Vec3 = [0.385, 0, 0.335];
const padHeight = (r: number, a: number): number => 0.475 - 0.115 * smoothstep(0.45, 1.02, r) * (1 + 0.28 * Math.cos(a * 5 + 0.4)) + 0.012 * Math.sin(a * 3);
const pad: Sdf = withBounds((x, y, z) => {
  const u = x / RIM[0], v = (z - 0.03) / RIM[2], r = Math.hypot(u, v), a = Math.atan2(u, v);
  const edge = (r - 1 - 0.045 * Math.cos(a * 5 + 0.4) + 0.4 * Math.max(0, 0.16 - Math.abs(a)) / 0.16) * 0.33;
  const high = Math.abs(y - padHeight(Math.min(r, 1.1), a));
  const out = Math.max(0, edge + 0.015);
  return (Math.sqrt(out * out + high * high * 0.8) - 0.0155) * 0.8;
}, { min: [-0.43, 0.28, -0.35], max: [0.43, 0.52, 0.41] });
const padPoint = (r: number, a: number): Vec3 => [Math.sin(a) * r * RIM[0], padHeight(r, a) + 0.016, Math.cos(a) * r * RIM[2] + 0.03];
const veins = Array.from({ length: 11 }, (_, i): Stroke => {
  const a = ((i + 0.5) / 11) * Math.PI * 2 + 0.28;
  return fine({ points: [padPoint(0.62, a), padPoint(0.78, a + 0.03), padPoint(0.93, a + 0.01)], radius: 0.0048, color: VEIN, bone: "collar", lift: 0.15 });
});

// Water lily, three rings of petals around a golden heart.
const LILY: Vec3 = [0, 0.812, 0.03];
const { petals } = flower(LILY, [
  { count: 7, length: 0.168, width: 0.062, open: 1.22, out: 0.03, up: 0.008 },
  { count: 7, length: 0.178, width: 0.062, open: 0.82, out: 0.034, up: 0.012, turn: 0.5 },
  { count: 5, length: 0.17, width: 0.06, open: 0.42, out: 0.042, up: 0.012 },
]);
const heart = ellipsoid([0, 0.868, 0.03], [0.05, 0.05, 0.05]);

const belly: Sdf = (x, y, z) => {
  // Widest under the collar, narrow between the arms.
  const w = 0.105 + 0.085 * smoothstep(0.17, 0.27, y);
  return smax(Math.abs(x) - w, 0.12 - z, 0.03) * 0.8;
};
const onBody = region(op.union(trunk, stub), limbs, headShape, pad, op.mirrorX(thigh));
const on = (where: Sdf, mark: Sdf): Sdf => (x, y, z) => smax(where(x, y, z), mark(x, y, z), 0.002);

const coat = coats((p) => mix(DEEP, OLIVE, p[1] > 0.42 ? smoothstep(0.43, 0.6, p[1]) : 0.25 + 0.75 * smoothstep(0.02, 0.3, p[1])), [
  { where: on(onBody, belly), paint: (p) => mix(CREAM_LOW, CREAM, smoothstep(0.03, 0.2, p[1])) },
  { where: region(pad, headShape, body, limbs), paint: (p) => mix(PAD_LOW, PAD, smoothstep(0.34, 0.46, p[1])) },
  { where: region(petals, headShape, heart), paint: petalPaint(LILY, 0.2, ROSE, PINK) },
  { where: region(heart, petals, headShape), paint: GOLD },
]);

export const bogbloom: PalModel = {
  id: "bogbloom",
  plan: "frog",
  radius: 0.33,
  eye: {
    top: "#2a2114", bottom: "#8f8a4c", ring: "#231b10", pupil: "#150f08", white: "#fffdf2", lash: "#2c2612", lid: seenHex("#aaa55f"),
    iris: [0.95, 0.96], inward: 0, aspect: 0.95, pupilSize: 0.6, line: 0.12,
  },
  palette: { coat: "#a9a55f", belly: "#e8e6a0", pad: "#6e9a4e", lily: "#f0b4c4" },
  spec: {
    name: "bogbloom",
    step: 0.01,
    tris: { lod0: 7800, lod1: 1520 },
    ao: 0.75,
    skeleton: skeleton("frog", {
      hips: [0, 0.16, -0.03], chest: [0, 0.32, 0], head: [0, 0.46, 0.0], throat: [0, 0.5, 0.26], jaw: [0, 0.585, 0.345], "eye*": [0.205, 0.735, 0.2], collar: [0, 0.44, 0.02],
      top1: [0, 0.8, 0.03], top2: [0, 0.87, 0.03], "arm*": [0.215, 0.31, 0.15], "hand*": [0.16, 0.045, 0.285], "leg*1": [0.305, 0.15, 0.07], "leg*2": [0.3, 0.035, 0.2],
    }),
    layers: [
      {
        name: "clay",
        ...coat,
        parts: [
          part("seat", seat, { bone: "hips" }),
          part("stub", stub, { bone: "hips", blend: 0.07 }),
          part("chest", chest, { bone: "chest", blend: 0.12, tau: 0.06 }),
          // The thigh is part of the seat; only the shank swings.
          part("thighs", op.mirrorX(thigh), { bone: "hips", blend: 0.035 }),
          ...pair("shank", roundCone([0.31, 0.1, 0.1], [0.302, 0.045, 0.2], 0.05, 0.035), { bone: "leg*1", blend: 0.02, tau: 0.03 }),
          ...pair("arm", armShape, { bone: "arm", blend: 0.03, tau: 0.025 }),
          ...pair("hand", hand, { bone: "hand", blend: 0.025, tau: 0.02, grip: 0.03 }),
          ...pair("foot", foot, { bone: "leg*2", blend: 0.025, tau: 0.02, grip: 0.03 }),
          part("collar", pad, { bone: "collar", blend: 0.006 }),
          part("head", headShape, { bone: "head", blend: 0.012 }),
          part("petals", petals, { bone: "top1", blend: 0.004, tau: 0.02 }),
          part("heart", heart, { bone: "top2", blend: 0.002, tau: 0.02 }),
          part("floor", floor, { carve: true, blend: 0.01, bounds: { min: [-1, -1, -1], max: [1, 0.05, 1] } }),
        ],
        surface: (p) => [0.25, petals(...p) < 0.004 ? 0.12 : on(onBody, belly)(...p) < 0 ? 0.12 : 0.03],
        strokes: [
          { points: [[-0.092, 0.625, 0.33], [-0.066, 0.603, 0.34], [-0.03, 0.606, 0.35], [0, 0.62, 0.355], [0.03, 0.606, 0.35], [0.066, 0.603, 0.34], [0.092, 0.625, 0.33]], radius: 0.0058, color: LINE, bone: "head" },
          ...veins,
        ],
        patches: [
          { bone: "head", at: [0, 0.594, 0.35], size: [0.046, 0.024], bulge: 0.004, lift: 0.002, rings: 2, segments: 20, outline: (a) => (Math.sin(a) > 0 ? 1 / (1 + 1.6 * Math.sin(a)) : 1), color: () => LIPS },
          ...mouth([0, 0.585, 0.35], [0.066, 0.046]),
          ...spots([0.028, 0.672, 0.33], [0.0075, 0.0095], LINE, { bone: "head", segments: 10 }),
          ...spots([0.22, 0.622, 0.26], [0.047, 0.023], BLUSH, { bone: "head" }),
          spot([0, 0.918, 0.03], 0.03, GOLD, { bone: "top2", facing: [0, 1, 0.01] }),
        ],
      },
    ],
    eyes: [
      { bone: "eyeL", at: [0.222, 0.745, 0.22], size: [0.07, 0.073], facing: [0.28, 0.14, 0.95], bulge: 0.024 },
      { bone: "eyeR", at: [-0.222, 0.745, 0.22], size: [0.07, 0.073], facing: [-0.28, 0.14, 0.95], bulge: 0.024 },
    ],
  },
};
