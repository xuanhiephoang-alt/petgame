import type { Patch, Stroke, Vec3 } from "../lib/index.ts";

/** What a mark may say besides the usual: no bone (it is then skinned like the skin below it), its own shine and glow, and `near`: left out of the coarse mesh. */
export interface Mark extends Partial<Patch> {
  /** Shine and glow, as in Layer.surface. */
  surface?: [number, number];
  near?: boolean;
}

/** A round spot of colour lying on the skin. Unlike a coat of paint it stays round however few triangles the body gets. */
export function spot(at: Vec3, size: number | [number, number], color: Vec3, more: Mark = {}): Patch {
  const [w, h] = typeof size === "number" ? [size, size] : size, big = Math.max(w, h) > 0.03;
  return { at, size: [w, h], bulge: Math.min(w, h) * 0.12, lift: 0.0012, rings: big ? 2 : 1, segments: big ? 22 : 12, color: () => color, ...more } as Patch;
}

/** The same spot on both cheeks, flanks or shoulders. */
export const spots = (at: Vec3, size: number | [number, number], color: Vec3, more: Mark = {}): [Patch, Patch] => [
  spot(at, size, color, more),
  spot([-at[0], at[1], at[2]], size, color, {
    ...more,
    ...(more.tilt !== undefined && { tilt: -more.tilt }), ...(more.facing && { facing: [-more.facing[0], more.facing[1], more.facing[2]] as Vec3 }), ...(more.bone && { bone: more.bone.replace(/L(?=\d*$)/, "R") }),
  }),
];

/** A stroke too fine to show from far away. */
export const fine = (stroke: Stroke): Stroke => ({ ...stroke, near: true }) as Stroke;

/** The same stroke on both sides. */
export const strokes = (stroke: Stroke): [Stroke, Stroke] => [
  stroke, { ...stroke, points: stroke.points.map((p): Vec3 => [-p[0], p[1], p[2]]), ...(stroke.bone && { bone: stroke.bone.replace(/L(?=\d*$)/, "R") }) },
];
