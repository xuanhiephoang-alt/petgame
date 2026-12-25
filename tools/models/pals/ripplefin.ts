import { boundsOf, coats, curve, mix, op, pair, part, prim, region, seen, seenHex, smax, smoothstep, withBounds, type Sdf, type Vec3 } from "../lib/index.ts";
import { fan, plate } from "./fins.ts";
import { fine, spot, spots, strokes } from "./marks.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { skeleton } from "./plans.ts";

const { ellipsoid, roundCone } = prim;

const SKIN = seen("#66c5be"), SKIN_LOW = seen("#41a09e"), BELLY = seen("#eef0ea"), BELLY_LOW = seen("#bfd3d4"), FIN = seen("#55b5b1"), FIN_LOW = seen("#358a8a"), FIN_EDGE = seen("#8ad8d0");
const DOT = seen("#f0e6bd"), DOT_LOW = seen("#ece0bc"), LINE = seen("#1f5a5c"), BROW = seen("#2f8482"), BLUSH = seen("#f09c98"), RIB = seen("#2c7a7b");

// One egg from head to foot, a little snout, two flat feet.
// The brow stands out a little, so that the eyes look ahead instead of up.
const egg = op.smoothUnion(0.14, op.mirrorX(ellipsoid([0.105, 0.672, 0.14], [0.115, 0.1, 0.13])), ellipsoid([0, 0.44, 0.035], [0.3, 0.335, 0.275]), ellipsoid([0, 0.59, 0.05], [0.268, 0.272, 0.262]));
const snout = ellipsoid([0, 0.61, 0.295], [0.125, 0.06, 0.07]);
const trunk = op.smoothUnion(0.12, egg, snout);
const legShape = roundCone([0.115, 0.17, 0.0], [0.125, 0.05, 0.005], 0.078, 0.062);
const foot = op.smoothUnion(0.016, ellipsoid([0.128, 0.04, 0.04], [0.078, 0.042, 0.088]), ...[-0.045, 0.002, 0.048].map((x) => ellipsoid([0.128 + x, 0.032, 0.112 - Math.abs(x) * 0.35], [0.028, 0.032, 0.034])));
const floor: Sdf = (_x, y) => y - 0.003;

/** Outline drawn through these points, softly rounded. */
const DORSAL = curve([[0, 0.84, 0.07], [0, 0.915, 0.05], [0, 0.968, -0.005], [0, 1.0, -0.085], [0, 0.975, -0.1], [0, 0.925, -0.108], [0, 0.905, -0.155], [0, 0.87, -0.17], [0, 0.8, -0.172], [0, 0.72, -0.17], [0, 0.72, -0.05]], 56).map((p): [number, number] => [p[2], p[1]]);
const LOWER = curve([[0, 0.79, -0.15], [0, 0.735, -0.235], [0, 0.665, -0.3], [0, 0.615, -0.322], [0, 0.585, -0.29], [0, 0.535, -0.272], [0, 0.49, -0.245], [0, 0.52, -0.15], [0, 0.68, -0.13]], 44).map((p): [number, number] => [p[2], p[1]]);
const dorsal = plate(DORSAL, 0.034), lower = plate(LOWER, 0.028);

const side = fan({ at: [0.268, 0.475, 0.02], grow: [0.5, -0.86, -0.06], face: [0.8, 0.45, 0.42], length: 0.215, root: 0.042, wide: 0.085, half: 0.019, cup: -0.02, reach: (a) => 1 - 0.3 * a * a });
const arms = op.mirrorX(side.shape);
// Who moves what. The skin of the flanks lies closer to the fins than to the rough egg that stands for the chest: without
// a part of its own it would go up with a raised fin like a cape. The fin holds only what is clear of the body.
const flanks = withBounds((x, y, z) => smax(trunk(x, y, z), Math.max(0.22 - Math.abs(x), 0.2 - y, y - 0.6, Math.abs(z - 0.01) - 0.1), 0.03), boundsOf(trunk));
// Mouth and cheeks go with the head: half chest, the lips would slide off the open mouth, which hangs on the head.
const face = withBounds((x, y, z) => smax(trunk(x, y, z), smax(0.535 - y, 0.06 - z, 0.05), 0.02), boundsOf(trunk));
const blade = withBounds((x, y, z) => smax(side.shape(x, y, z), 0.016 - trunk(x, y, z), 0.006), boundsOf(side.shape));
const tailFan = fan({ at: [0, 0.255, -0.165], grow: [0, -0.5, -0.87], face: [0, 0.87, -0.5], length: 0.225, root: 0.035, wide: 0.165, half: 0.02, cup: 0.1, reach: (a) => 0.7 + 0.3 * smoothstep(0, 0.75, Math.abs(a)) - 0.12 * smoothstep(0.75, 1, Math.abs(a)) });
const tailRoot = roundCone([0, 0.22, -0.13], [0, 0.222, -0.225], 0.075, 0.034);
const fins = op.union(dorsal, lower, arms, tailFan.shape);

const skin = op.smoothUnion(0.04, trunk, op.mirrorX(legShape), op.mirrorX(foot), tailRoot);
const belly = ellipsoid([0, 0.31, 0.29], [0.292, 0.232, 0.335]);
const shade = (light: Vec3, dark: Vec3, from: number, to: number) => (p: Vec3): Vec3 => mix(dark, light, smoothstep(from, to, p[1]));
const flat = (rim: (p: Vec3) => number) => (p: Vec3): Vec3 => { const t = rim(p); return mix(mix(FIN, FIN_LOW, 0.55 * smoothstep(0, 0.85, t)), FIN_EDGE, 0.75 * smoothstep(0.8, 0.97, t)); };
const onTail = region(tailFan.shape, arms, dorsal, lower), onArms = region(arms, dorsal, tailFan.shape);

const coat = coats(shade(SKIN, SKIN_LOW, 0.12, 0.42), [
  { where: (x, y, z) => smax(region(trunk, op.mirrorX(legShape), op.mirrorX(foot))(x, y, z), belly(x, y, z), 0.002), paint: shade(BELLY, BELLY_LOW, 0.14, 0.26) },
  { where: region(fins, skin), paint: (p) => (onTail(...p) < 0 ? flat(tailFan.along)(p) : onArms(...p) < 0 ? flat((q) => side.along([Math.abs(q[0]), q[1], q[2]]))(p) : mix(FIN_LOW, FIN, smoothstep(0.55, 0.95, p[1]))) },
]);
const rib = (points: [number, number][]) => [0.03, -0.03].map((x) => fine({ points: points.map(([z, y]): Vec3 => [x, y, z]), radius: 0.0048, color: RIB, taper: 0.4, lift: 0.15 }));

export const ripplefin: PalModel = {
  id: "ripplefin",
  plan: "biped",
  radius: 0.27,
  eye: {
    top: "#123c40", bottom: "#3f9c9c", ring: "#0f3437", pupil: "#07191b", white: "#fbfffe", lash: "#1d4a4c", lid: seenHex("#62c0b9"),
    iris: [0.93, 0.94], inward: 0, aspect: 1, pupilSize: 0.58, line: 0.13,
  },
  palette: { coat: "#66c4bd", belly: "#eef0ea", fins: "#4fadaa" },
  spec: {
    name: "ripplefin",
    step: 0.01,
    tris: { lod0: 7300, lod1: 1580 },
    ao: 0.7,
    skeleton: skeleton("biped", {
      hips: [0, 0.2, 0.02], chest: [0, 0.32, 0.03], head: [0, 0.5, 0.03], jaw: [0, 0.6, 0.345], "eye*": [0.14, 0.67, 0.22], "ear*": [0.2, 0.75, 0.03],
      top1: [0, 0.84, -0.02], top2: [0, 0.91, -0.05], "arm*": [0.262, 0.485, 0.02], "leg*1": [0.115, 0.19, 0.0], "leg*2": [0.126, 0.05, 0.02],
      tail1: [0, 0.22, -0.16], tail2: [0, 0.22, -0.22], tail3: [0, 0.185, -0.285], tail4: [0, 0.16, -0.33],
    }),
    layers: [
      {
        name: "clay",
        ...coat,
        parts: [
          part("egg", ellipsoid([0, 0.27, 0.035], [0.23, 0.14, 0.22]), { bone: "hips", tau: 0.09 }),
          part("trunk", ellipsoid([0, 0.42, 0.035], [0.29, 0.16, 0.265]), { bone: "chest", blend: 0.05, tau: 0.09 }),
          part("top", ellipsoid([0, 0.68, 0.05], [0.24, 0.2, 0.24]), { bone: "head", blend: 0.05, tau: 0.09 }),
          part("skin", trunk, { lying: true, blend: 0.02 }),
          ...pair("leg", legShape, { bone: "leg*1", blend: 0.045, tau: 0.03 }),
          ...pair("foot", foot, { bone: "leg*2", blend: 0.024, tau: 0.02, grip: 0.03 }),
          part("tailRoot", tailRoot, { bone: "tail1", blend: 0.06, tau: 0.03 }),
          part("tail", tailFan.shape, { bone: "tail2", blend: 0.014, tau: 0.03 }),
          part("dorsal", dorsal, { bone: "top1", blend: 0.014, tau: 0.03 }),
          part("lower", lower, { bone: "head", blend: 0.014, tau: 0.03 }),
          part("face", face, { bone: "head", blend: 0.004, tau: 0.05, rigid: true }),
          part("flanks", flanks, { bone: "chest", blend: 0.004, tau: 0.05 }),
          ...pair("arm", side.shape, { blend: 0.02, lying: true }),
          ...pair("armHold", blade, { bone: "arm", blend: 0.004, tau: 0.015, rigid: true }),
          part("floor", floor, { carve: true, blend: 0.01, bounds: { min: [-1, -1, -1], max: [1, 0.05, 1] } }),
        ],
        // Always a little wet.
        surface: () => [0.42, 0],
        // Marks have no bone of their own: they move with the skin, which bends all over on a body that is one egg.
        strokes: [
          { points: [[-0.068, 0.61, 0.32], [-0.045, 0.588, 0.34], [-0.014, 0.592, 0.36], [0, 0.602, 0.36], [0.014, 0.592, 0.36], [0.045, 0.588, 0.34], [0.068, 0.61, 0.32]], radius: 0.0062, color: LINE, lift: 0.75 },
          fine({ points: [[-0.03, 0.652, 0.34], [0, 0.66, 0.35], [0.03, 0.652, 0.34]], radius: 0.0045, color: BROW, taper: 0.3, lift: 0.5 }),
          ...rib([[0.03, 0.88], [-0.015, 0.915], [-0.062, 0.965]]), ...rib([[-0.03, 0.865], [-0.065, 0.89], [-0.093, 0.92]]), ...rib([[-0.07, 0.83], [-0.11, 0.85], [-0.15, 0.875]]),
          ...rib([[-0.2, 0.71], [-0.24, 0.68], [-0.285, 0.64]]), ...rib([[-0.215, 0.64], [-0.245, 0.615], [-0.28, 0.59]]),
          ...side.ribs(RIB, [-0.5, 0, 0.5], 0.0045).flatMap((s) => strokes(s)),
          ...tailFan.ribs(RIB, [-0.72, -0.36, 0, 0.36, 0.72], 0.0045),
        ],
        patches: [
          ...mouth([0, 0.572, 0.36], [0.05, 0.034]),
          ...spots([0.205, 0.592, 0.24], [0.046, 0.025], BLUSH),
          ...spots([0.155, 0.762, 0.22], [0.027, 0.0145], BROW, { tilt: -0.22 }),
          ...spots([0.26, 0.7, -0.075], [0.026, 0.03], DOT, { tilt: 0.15 }), ...spots([0.27, 0.625, -0.145], [0.031, 0.044], DOT, { tilt: 0.2 }), ...spots([0.29, 0.545, -0.085], [0.029, 0.035], DOT),
          ...spots([0.27, 0.47, -0.17], [0.022, 0.034], DOT), ...spots([0.28, 0.375, -0.125], [0.024, 0.033], DOT), ...spots([0.3, 0.46, -0.11], [0.014, 0.018], DOT, { near: true }),
          ...spots([0.27, 0.45, 0.17], [0.022, 0.034], DOT), ...spots([0.282, 0.53, 0.15], [0.013, 0.017], DOT, { near: true }),
          spot([0.125, 0.43, 0.3], [0.031, 0.034], DOT_LOW), spot([0.172, 0.365, 0.28], [0.014, 0.018], DOT_LOW, { near: true }),
        ],
      },
    ],
    eyes: [
      { bone: "eyeL", at: [0.15, 0.672, 0.25], size: [0.055, 0.057], facing: [0.3, 0.03, 0.95], bulge: 0.018 },
      { bone: "eyeR", at: [-0.15, 0.672, 0.25], size: [0.055, 0.057], facing: [-0.3, 0.03, 0.95], bulge: 0.018 },
    ],
  },
};
