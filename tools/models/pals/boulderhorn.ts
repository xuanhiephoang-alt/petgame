import { coats, mix, noise3, op, pair, part, prim, region, seen, seenHex, smax, smoothstep, withBounds, type Part, type Sdf, type Stroke, type Vec3 } from "../lib/index.ts";
import { fine, spots, strokes } from "./marks.ts";
import { mouth } from "./parts.ts";
import type { PalModel } from "./pal.ts";
import { skeleton } from "./plans.ts";
import { blot, moss, mossPaint, shard } from "./stones.ts";

const { ellipsoid, flame, roundCone, tube } = prim;

/** A rhinoceros grown out of rock. The boss is the same creature: older, darker, overgrown, and crowned. */
function rhino(boss: boolean): PalModel {
  /** On-screen colour, a tenth darker for the boss. */
  const tone = (color: string): Vec3 => seen(boss ? `#${[1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * 0.88).toString(16).padStart(2, "0")).join("")}` : color);
  const STONE = tone("#a0a6a9"), STONE_LOW = tone("#6f7280"), PALE = tone("#bfc4c4"), DARK = tone("#696b78"), NAIL = tone("#d8d3cf");
  const HORN = seen("#f8f1ea"), HORN_LOW = seen("#d9c8bd"), MOSS = tone("#8aa552"), MOSS_LOW = tone("#557a3c"), LINE = tone("#5d525a"), BLUSH = seen("#f0a29c"), GOLD = seen("#f3c65a"), GOLD_LOW = seen("#b98235"), GEM = seen("#e5484d");
  const EMBER = seen("#ffb347");

  const barrel = ellipsoid([0, 0.45, -0.15], [0.335, 0.31, 0.31]), withers = ellipsoid([0, 0.55, -0.03], [0.285, 0.28, 0.24]), rump = ellipsoid([0, 0.38, -0.27], [0.3, 0.25, 0.205]);
  const trunk = op.noise(op.smoothUnion(0.12, barrel, withers, rump), 0.007, 7, 3);
  // Head: one big egg, its blunt snout low in front.
  const skull = ellipsoid([0, 0.63, 0.2], [0.268, 0.27, 0.25], [0.25, 0, 0]), jowl = ellipsoid([0, 0.5, 0.25], [0.29, 0.19, 0.225]), snout = ellipsoid([0, 0.43, 0.405], [0.19, 0.115, 0.115]);
  const headShape = op.noise(op.smoothUnion(0.12, skull, jowl, snout), 0.005, 8, 5);

  const EAR: Vec3 = [0.05, 0.3, -0.62];
  const earShape = op.smoothSubtract(op.smoothUnion(0.03, ellipsoid([0.246, 0.893, 0.095], [0.07, 0.092, 0.042], EAR), roundCone([0.15, 0.79, 0.1], [0.215, 0.85, 0.095], 0.05, 0.05), flame([0.265, 0.92, 0.095], [0.318, 0.985, 0.085], 0.045)), ellipsoid([0.258, 0.903, 0.136], [0.042, 0.064, 0.036], EAR), 0.02);
  const ears = op.mirrorX(earShape);
  const bigHorn = tube([[0, 0.51, 0.45], [0, 0.585, 0.515], [0, 0.67, 0.55], [0, 0.765, 0.552]], [0.086, 0.07, 0.045, 0.008], 24);
  const smallHorn = tube([[0, 0.69, 0.4], [0, 0.735, 0.43], [0, 0.79, 0.436]], [0.052, 0.036, 0.007], 14);
  const horns = op.union(bigHorn, smallHorn);

  const leg = (z: number, top: number): Sdf => op.smoothUnion(0.04, roundCone([0.185, top, z - 0.01], [0.185, 0.12, z], 0.122, 0.1), ellipsoid([0.187, 0.05, z + 0.012], [0.112, 0.056, 0.118]));
  const foreleg = leg(0.09, 0.3), hindleg = leg(-0.3, 0.3);
  const nailsAt = (z: number): Sdf => op.union(...[-0.066, 0, 0.066].map((x) => ellipsoid([0.187 + x, 0.03, z + 0.118 - Math.abs(x) * 0.42], [0.031, 0.036, 0.024])));
  const nailsF = nailsAt(0.09), nailsB = nailsAt(-0.3), nails = op.mirrorX(op.union(nailsF, nailsB));
  const floor: Sdf = (_x, y) => y - 0.004;
  const tailShape = tube([[0, 0.46, -0.44], [0.012, 0.42, -0.505], [0.04, 0.34, -0.535], [0.062, 0.29, -0.565]], [0.045, 0.03, 0.022, 0.008], 16);

  // A row of stones down the spine.
  const big = boss ? 1.5 : 1;
  const RIDGE: [number, number, number, number, number][] = [
    // z, y of the root, lean back, height, radius
    [-0.1, 0.8, 0.045, 0.125, 0.066], [-0.215, 0.76, 0.065, 0.12, 0.064], [-0.315, 0.69, 0.08, 0.1, 0.057], [-0.39, 0.595, 0.085, 0.08, 0.047], [-0.435, 0.5, 0.075, 0.055, 0.036],
  ];
  const stones = RIDGE.map(([z, y, back, h, r]) => shard([0, y - 0.025, z], [0, y - 0.025 + (h + 0.025) * big, z - back * big], r * (boss ? 1.3 : 1), 0.005));
  if (boss) for (const [x, y, z, h] of [[0.15, 0.735, -0.2, 0.09], [-0.16, 0.7, -0.27, 0.085], [0.17, 0.66, -0.33, 0.07], [-0.13, 0.76, -0.13, 0.075]] as const) stones.push(shard([x, y - 0.02, z], [x * 1.45, y + h, z - 0.06], 0.04, 0.005));
  const ridge = op.union(...stones.map((s) => s.shape));

  const MOSSES: [Vec3, Vec3, number][] = [
    [[0.17, 0.72, -0.16], [0.11, 0.1, 0.15], 1], [[-0.19, 0.7, -0.2], [0.1, 0.12, 0.14], 2], [[0.22, 0.52, -0.38], [0.1, 0.09, 0.09], 3], [[-0.27, 0.5, -0.33], [0.09, 0.1, 0.08], 4],
    [[0.29, 0.33, 0.06], [0.06, 0.055, 0.07], 5], [[-0.16, 0.86, 0.2], [0.09, 0.075, 0.08], 6], [[-0.28, 0.27, 0.12], [0.06, 0.07, 0.06], 8], [[0.0, 0.76, -0.24], [0.14, 0.04, 0.17], 9],
    ...(boss ? [[[0.17, 0.85, 0.16], [0.09, 0.07, 0.09], 10], [[0.3, 0.45, -0.12], [0.07, 0.12, 0.13], 11], [[-0.31, 0.42, -0.1], [0.06, 0.13, 0.1], 12], [[0.0, 0.62, -0.42], [0.2, 0.1, 0.07], 13], [[0.25, 0.2, -0.27], [0.08, 0.06, 0.08], 14]] as [Vec3, Vec3, number][] : []),
  ];
  const mossMark = MOSSES.map(([at, r, seed]) => blot(at, r, seed, 0.5));
  const mossy: Sdf = (x, y, z) => {
    let d = Infinity;
    for (const f of mossMark) d = Math.min(d, f(x, y, z));
    return d;
  };
  const body = op.smoothUnion(0.05, trunk, op.mirrorX(foreleg), op.mirrorX(hindleg));
  const skin = op.smoothUnion(0.02, body, headShape);
  const mossBody = moss(body, mossy, { min: [-0.4, 0.1, -0.54], max: [0.4, 0.88, 0.24] }, 0.022), mossHead = moss(headShape, mossy, { min: [-0.32, 0.72, 0.0], max: [0.32, 0.97, 0.36] }, 0.02);

  // Cracks: zigzags in the stone. On the boss's back something glows inside.
  const crack = (points: Vec3[], bone: string | undefined, width = 0.0058, glow = false): Stroke => fine({ points, radius: width, color: glow ? EMBER : LINE, ...(bone && { bone }), taper: 0.25, lift: 0.05, ...(glow && { surface: [0, 0.6] }) } as Stroke);
  const cracks: Stroke[] = [
    ...strokes({ points: [[0.3, 0.56, -0.12], [0.33, 0.52, -0.17], [0.33, 0.47, -0.16], [0.34, 0.42, -0.2]], radius: 0.0058, color: LINE, bone: "spine", taper: 0.25, lift: 0.05 }).map(fine),
    // Folds above the feet.
    ...[0.2, 0.165].flatMap((y) => strokes({ points: [[0.12, y, 0.19], [0.18, y - 0.014, 0.205], [0.25, y + 0.002, 0.18]], radius: 0.005, color: LINE, bone: "legFL1", taper: 0.25, lift: 0.05 }).map(fine)),
    crack([[0.05, 0.89, 0.22], [0.1, 0.875, 0.2], [0.12, 0.85, 0.25], [0.17, 0.83, 0.22]], "head"),
    ...(boss ? [] : [crack([[0.24, 0.72, 0.24], [0.262, 0.68, 0.21], [0.27, 0.66, 0.25], [0.285, 0.62, 0.22]], "head")]),
    crack([[-0.27, 0.6, -0.36], [-0.24, 0.52, -0.42], [-0.25, 0.47, -0.4], [-0.2, 0.42, -0.45]], "hips"),
    crack([[0.1, 0.55, -0.46], [0.14, 0.5, -0.47], [0.13, 0.45, -0.48], [0.19, 0.4, -0.45]], "hips"),
    ...(boss ? [
      crack([[0.08, 0.77, -0.17], [0.13, 0.76, -0.22], [0.12, 0.72, -0.27], [0.19, 0.68, -0.29], [0.18, 0.63, -0.34]], undefined, 0.0075, true),
      crack([[-0.07, 0.78, -0.18], [-0.11, 0.75, -0.25], [-0.17, 0.73, -0.24], [-0.19, 0.66, -0.31]], undefined, 0.0075, true),
      crack([[0.06, 0.64, -0.4], [0.1, 0.58, -0.43], [0.08, 0.53, -0.46], [0.13, 0.47, -0.47]], undefined, 0.007, true),
      crack([[-0.05, 0.62, -0.41], [-0.1, 0.57, -0.44], [-0.09, 0.51, -0.46]], undefined, 0.007, true),
      crack([[0.33, 0.6, -0.08], [0.35, 0.54, -0.12], [0.33, 0.5, -0.09], [0.35, 0.44, -0.12]], undefined, 0.007, true),
      crack([[-0.33, 0.6, -0.08], [-0.35, 0.55, -0.13], [-0.33, 0.5, -0.12], [-0.35, 0.45, -0.17]], undefined, 0.007, true),
      crack([[-0.25, 0.74, 0.2], [-0.26, 0.7, 0.25], [-0.28, 0.66, 0.22]], "head"),
    ] : []),
  ];

  // The crown has grown out of the rock between its ears: a rough ring of splinters of uneven height, with ore in their tips.
  const C: Vec3 = [0, 0.9, 0.165], RIM = 0.122;
  const tilt = (f: Sdf): Sdf => op.rotate(f, [0.12, 0, 0], C);
  const SPLINTERS: [number, number, number][] = [
    // Share of the way round, height, radius
    [0, 0.145, 0.05], [0.15, 0.095, 0.043], [0.29, 0.13, 0.046], [0.43, 0.09, 0.042], [0.57, 0.11, 0.044], [0.71, 0.135, 0.046], [0.855, 0.09, 0.043],
  ];
  const splinters = SPLINTERS.map(([share, h, r]) => {
    const a = share * Math.PI * 2, at = (out: number, y: number): Vec3 => [C[0] + Math.sin(a) * out, C[1] + y, C[2] + Math.cos(a) * out];
    return shard(at(RIM, -0.02), at(RIM + 0.024, h), r, 0.004);
  });
  const band: Sdf = withBounds((x, y, z) => {
    const a = Math.atan2(x - C[0], z - C[2]), rough = 0.006 * Math.sin(a * 9 + 1) + 0.004 * Math.sin(a * 17);
    return smax(Math.abs(Math.hypot(x - C[0], z - C[2]) - RIM - rough) - 0.025, Math.abs(y - C[1] + 0.012) - 0.03 - rough, 0.012) * 0.85;
  }, { min: [C[0] - 0.17, C[1] - 0.06, C[2] - 0.17], max: [C[0] + 0.17, C[1] + 0.04, C[2] + 0.17] });
  const crownShape = tilt(op.union(band, ...splinters.map((f) => f.shape)));
  const gem = tilt(ellipsoid([C[0], C[1] + 0.012, C[2] + RIM + 0.05], [0.036, 0.04, 0.024]));
  /** The skin of the face at this place, seen from the front. */
  const faceAt = (x: number, y: number): Vec3 => {
    let z = 0.7;
    for (let i = 0; i < 40; i++) z -= headShape(x, y, z) * 0.8;
    return [x, y, z - 0.012];
  };
  // Heavy ledges of stone over the eyes, low towards the nose.
  const brows = op.mirrorX(tube([faceAt(0.078, 0.655), faceAt(0.125, 0.672), faceAt(0.185, 0.703), faceAt(0.24, 0.742)], [0.022, 0.036, 0.034, 0.012], 14));

  const shade = (light: Vec3, dark: Vec3, from: number, to: number) => (p: Vec3): Vec3 => mix(dark, light, smoothstep(from, to, p[1]));
  /** Stone is never one colour: paler and darker flecks. */
  const stone = (from: number, to: number) => (p: Vec3): Vec3 => mix(mix(STONE_LOW, STONE, smoothstep(from, to, p[1])), noise3(p[0] * 9, p[1] * 9, p[2] * 9, 11) > 0 ? PALE : DARK, 0.28 * Math.abs(noise3(p[0] * 9, p[1] * 9, p[2] * 9, 11)));
  const stonePaint = (p: Vec3): Vec3 => mix(DARK, PALE, stones.reduce((a, b) => (b.shape(...p) < a.shape(...p) ? b : a)).light(p));
  /** Dark stone at the root of the crown, raw gold towards its tips. */
  const orePaint = (p: Vec3): Vec3 => {
    const light = splinters.reduce((a, b) => (b.shape(...p) < a.shape(...p) ? b : a)).light(p);
    return mix(mix(DARK, PALE, 0.7 * light), mix(GOLD_LOW, GOLD, light), smoothstep(0.915, 0.945, p[1] + 0.02 * noise3(p[0] * 22, 5, p[2] * 22, 8)));
  };
  const others = op.union(horns, ears, nails, ridge);
  const onMoss: Sdf = (x, y, z) => Math.max(mossy(x, y, z), skin(x, y, z) - 0.03, 0.002 - skin(x, y, z), -others(x, y, z));
  const coat = coats(stone(0.1, 0.55), [
    { where: region(boss ? op.union(headShape, brows) : headShape, body, ears), paint: stone(0.32, 0.6) },
    { where: region(ears, headShape), paint: stone(0.8, 0.95) },
    { where: op.mirrorX(ellipsoid([0.258, 0.903, 0.136], [0.043, 0.065, 0.037], EAR)), paint: DARK },
    { where: onMoss, paint: mossPaint(MOSS, MOSS_LOW, 0.35, 0.8) },
    { where: region(ridge, body, headShape), paint: stonePaint },
    { where: region(nails, body), paint: NAIL },
    { where: region(horns, headShape), paint: (p) => mix(HORN_LOW, HORN, smoothstep(0.52, 0.66, p[1])) },
    ...(boss ? [
      { where: region(crownShape, headShape, ears, gem), paint: orePaint },
      { where: region(brows, horns), paint: shade(DARK, STONE_LOW, 0.66, 0.72) },
      { where: (x: number, y: number, z: number) => gem(x, y, z) - 0.0015, paint: GEM },
    ] : []),
  ]);
  const at = (name: string, i: number, bone: string): Part => part(`${name}${i}`, stones[i]!.shape, { bone, blend: 0.004, tau: 0.012 });

  return {
    id: boss ? "boss" : "boulderhorn",
    plan: "quad",
    radius: 0.36,
    eye: {
      top: boss ? "#a8520f" : "#2a0f1c", bottom: boss ? "#ffc94f" : "#8a4a60", ring: boss ? "#4a1c08" : "#260e1a", pupil: "#14060d", white: boss ? "#ffe9c4" : "#fff8f4", lash: "#33202a", lid: seenHex(boss ? "#7d7a80" : "#a8a6a2"),
      iris: [0.93, 0.94], inward: 0, aspect: 1, pupilSize: boss ? 0.5 : 0.56, line: 0.13,
      // Half closed and slanting: it looks down on everybody. And its eyes glow like the cracks in its back.
      ...(boss && { rest: [0.33, -1.1] as [number, number], glow: 0.45 }),
    },
    palette: { coat: boss ? "#969492" : "#a8a6a3", horn: "#f7f0eb", moss: boss ? "#80954f" : "#929b64" },
    spec: {
      name: boss ? "boss" : "boulderhorn",
      step: boss ? 0.0085 : 0.01,
      tris: boss ? { lod0: 12000, lod1: 2800 } : { lod0: 7600, lod1: 1590 },
      ao: 0.8,
      skeleton: skeleton("quad", {
        hips: [0, 0.42, -0.26], spine: [0, 0.48, -0.13], chest: [0, 0.48, 0.0], neck: [0, 0.52, 0.06], head: [0, 0.55, 0.12],
        jaw: [0, 0.375, 0.49], "eye*": [0.165, 0.6, 0.36], "ear*": [0.225, 0.84, 0.075], top1: [0, 0.87, 0.165], top2: [0, 0.93, 0.165],
        "legF*1": [0.185, 0.32, 0.08], "legF*2": [0.187, 0.07, 0.1], "legB*1": [0.185, 0.32, -0.31], "legB*2": [0.187, 0.07, -0.29],
        tail1: [0, 0.45, -0.45], tail2: [0.015, 0.41, -0.51], tail3: [0.04, 0.34, -0.535],
      }),
      layers: [
        {
          name: "clay",
          ...coat,
          parts: [
            part("trunk", trunk, { bone: "spine" }),
            part("withers", withers, { bone: "chest", blend: 0.08 }),
            part("rump", rump, { bone: "hips", blend: 0.08 }),
            ...pair("foreleg", foreleg, { bone: "legF*1", blend: 0.045, tau: 0.05 }),
            ...pair("hindleg", hindleg, { bone: "legB*1", blend: 0.045, tau: 0.05 }),
            ...pair("footF", ellipsoid([0.187, 0.05, 0.102], [0.112, 0.056, 0.118]), { bone: "legF*2", blend: 0.01, tau: 0.03, grip: 0.03 }),
            ...pair("footB", ellipsoid([0.187, 0.05, -0.288], [0.112, 0.056, 0.118]), { bone: "legB*2", blend: 0.01, tau: 0.03, grip: 0.03 }),
            part("tail", tailShape, { bone: "tail2", blend: 0.02, tau: 0.03 }),
            part("mossBody", mossBody, { lying: true, blend: 0.004 }),
            part("head", headShape, { bone: "head", blend: 0.02, tau: 0.035 }),
            part("mossHead", mossHead, { lying: true, blend: 0.004 }),
            ...pair("ear", earShape, { bone: "ear", blend: 0.02, tau: 0.025 }),
            ...(boss ? [part("brows", brows, { bone: "head", blend: 0.012 })] : []),
            part("bigHorn", bigHorn, { bone: "head", blend: 0.008 }),
            part("smallHorn", smallHorn, { bone: "head", blend: 0.008 }),
            ...pair("nailsF", nailsF, { bone: "legF*2", blend: 0.004, tau: 0.02 }),
            ...pair("nailsB", nailsB, { bone: "legB*2", blend: 0.004, tau: 0.02 }),
            at("stone", 0, "spine"), at("stone", 1, "spine"), at("stone", 2, "hips"), at("stone", 3, "hips"), at("stone", 4, "hips"),
            ...stones.slice(5).map((s, i) => part(`side${i}`, s.shape, { bone: "spine", blend: 0.004, tau: 0.012 })),
            ...(boss ? [part("crown", crownShape, { bone: "top1", blend: 0.003, tau: 0.01 }), part("gem", gem, { bone: "top1", blend: 0.002, tau: 0.01 })] : []),
            part("floor", floor, { carve: true, blend: 0.014, bounds: { min: [-1, -1, -1], max: [1, 0.05, 1] } }),
          ],
          surface: (p) => [horns(...p) < 0.003 ? 0.45 : boss && (crownShape(...p) < 0.003 || gem(...p) < 0.003) ? 0.6 : 0, boss && gem(...p) < 0.003 ? 0.25 : boss && crownShape(...p) < 0.003 ? 0.08 : 0],
          strokes: [
            // The young one smiles; the old one does not.
            { points: (boss ? [[-0.15, 0.366, 0.46], [-0.1, 0.386, 0.49], [-0.04, 0.394, 0.5], [0, 0.39, 0.5], [0.04, 0.394, 0.5], [0.1, 0.386, 0.49], [0.15, 0.366, 0.46]] : [[-0.15, 0.4, 0.46], [-0.1, 0.374, 0.49], [-0.04, 0.366, 0.5], [0, 0.372, 0.5], [0.04, 0.366, 0.5], [0.1, 0.374, 0.49], [0.15, 0.4, 0.46]]) as Vec3[], radius: boss ? 0.007 : 0.006, color: LINE, bone: "head" },
            ...cracks,
          ],
          patches: [
            ...mouth([0, 0.352, 0.49], [0.075, 0.036]),
            ...spots([0.082, 0.452, 0.5], [0.021, 0.016], LINE, { bone: "head", tilt: 0.6 }),
            ...(boss ? [] : [...spots([0.222, 0.508, 0.36], [0.044, 0.023], BLUSH, { bone: "head" }), ...spots([0.15, 0.71, 0.37], [0.033, 0.0165], DARK, { bone: "head", tilt: 0.12 })]),
          ],
        },
      ],
      eyes: [
        { bone: "eyeL", at: [0.165, 0.602, 0.39], size: [0.054, 0.056], facing: [0.42, 0.1, 0.9], bulge: 0.018 },
        { bone: "eyeR", at: [-0.165, 0.602, 0.39], size: [0.054, 0.056], facing: [-0.42, 0.1, 0.9], bulge: 0.018 },
      ],
    },
  };
}

export const boulderhorn = rhino(false), boss = rhino(true);
