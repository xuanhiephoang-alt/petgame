import type { Sdf, Vec3 } from "./sdf.ts";

/** One piece of a layer. Pieces are joined in order. */
export interface Part {
  name: string;
  /** Bone that carries it (models with a skeleton). */
  bone?: string;
  sdf: Sdf;
  bounds: { min: Vec3; max: Vec3 };
  /** Melts into the pieces before it over this distance; 0 leaves a crease. */
  blend?: number;
  /** Follows its bone completely: horns, crystals, claws. */
  rigid?: boolean;
  /** How far its bone's pull reaches into the neighbours (default 0.035). */
  tau?: number;
  /** Feet: below this height it follows its bone completely, so that a sole stays flat on the ground. */
  grip?: number;
  /** Lies on the pieces around it (moss, warts) and moves with them instead of having a bone. */
  lying?: boolean;
  /** Cut out of the pieces before it instead of added. */
  carve?: boolean;
}

/** Thin raised line laid on the surface: mouth, brows, veins, whiskers. Too thin for the grid, so it is swept directly. */
export interface Stroke {
  /** Control points near the surface; they are dropped onto it. */
  points: Vec3[];
  radius: number;
  /** sRGB 0..1. */
  color: Vec3;
  /** Bone that carries it; left out, it is skinned like the surface below it. */
  bone?: string;
  /** Thickness at the ends relative to the middle (default 0.35). */
  taper?: number;
  /** How much of it stands above the surface, in radii (default 0.35). */
  lift?: number;
  /** The two free numbers of the material (Layer.surface). */
  surface?: [number, number];
  /** Too fine to show from far away: left out of the coarse mesh. */
  near?: boolean;
}

/** Round patch that hugs the surface: an eye, an open mouth. */
export interface Patch {
  /** Bone that carries it; left out, it is skinned like the surface below it. */
  bone?: string;
  /** Near the surface; the patch is dropped onto it along `facing`. */
  at: Vec3;
  /** Half width and half height. */
  size: [number, number];
  /** Direction it looks at; the surface normal at `at` when left out. */
  facing?: Vec3;
  /** Turned in its own plane (radians). */
  tilt?: number;
  /** How far the middle stands out of the surface. */
  bulge?: number;
  /** Radius of the outline (1 = `size`) for an angle, 0 = right, anticlockwise. */
  outline?: (angle: number) => number;
  /** sRGB colour at (u, v), each -1..1. Unused by eyes. */
  color?: (u: number, v: number) => Vec3;
  /** The two free numbers of the material (Layer.surface) on the patch. */
  surface?: [number, number];
  /** Raises the whole patch, to lie over another one. */
  lift?: number;
  rings?: number;
  segments?: number;
  /** Too fine to show from far away: left out of the coarse mesh. */
  near?: boolean;
}

export interface Layer {
  name: "clay" | "eyes" | "glow" | "glass";
  parts: Part[];
  /** sRGB 0..1 at a surface point. */
  color(p: Vec3, n: Vec3): Vec3;
  /** Borders between colours: the mesh is cut along their zero line, so the border is sharp at any size. */
  edges?: Sdf[];
  /** Two free numbers for the material (uv). Clay of creatures: gloss, glow (0..1). Glow: heat of the core, unused. */
  surface?(p: Vec3, n: Vec3): [number, number];
  strokes?: Stroke[];
  patches?: Patch[];
  /** Normal to store instead of the real one, for materials that use it as something else (flames: away from their axis). */
  normal?(p: Vec3): Vec3;
  /** Share of the triangle budget relative to its size (default 1). */
  detail?: number;
}

export interface Bone { name: string; parent?: string; at: Vec3 }

export interface ModelSpec {
  name: string;
  /** Grid step of the extraction, in units. */
  step: number;
  layers: Layer[];
  tris: { lod0: number; lod1: number };
  skeleton?: Bone[];
  /** Strength of the baked contact shadow (default 1, 0 turns it off). */
  ao?: number;
  /** Eyes, laid on the "clay" layer; they come out as the layer "eyes". */
  eyes?: Patch[];
}

export interface BuiltMesh {
  layer: string;
  lod: 0 | 1;
  positions: Float32Array;
  normals: Float32Array;
  /** Linear RGB. */
  colors: Float32Array;
  uvs?: Float32Array;
  joints?: Uint8Array;
  weights?: Float32Array;
  indices: Uint32Array;
}
