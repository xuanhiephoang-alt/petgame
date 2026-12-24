import { hex, type Patch, type Vec3 } from "../lib/index.ts";

/** Pieces several pals share. */

/**
 * Open mouth: a dark patch, flat on top, with a tongue laid over its lower half.
 * The jaw bone shrinks both away inside the head until the pal opens its mouth.
 */
export function mouth(at: Vec3, size: [number, number], facing?: Vec3): Patch[] {
  const [w, h] = size;
  const cavity: Patch = {
    bone: "jaw", at, size, facing, bulge: 0.004, lift: 0.007, rings: 3, segments: 28,
    // Upper half pressed almost flat, corners rounded.
    outline: (a) => 1 / (Math.abs(Math.cos(a)) ** 2.6 + (Math.sin(a) > 0 ? 2.7 * Math.sin(a) : Math.abs(Math.sin(a))) ** 2.6) ** (1 / 2.6),
    color: () => hex("#641a20"),
  };
  const tongue: Patch = {
    bone: "jaw", at: [at[0], at[1] - h * 0.6, at[2] - h * 0.12], size: [w * 0.6, h * 0.36], facing, bulge: 0.005, lift: 0.0095, rings: 3, segments: 18,
    color: () => hex("#ee7478"),
  };
  return [cavity, tongue];
}
