import { UNIT } from "../coords.ts";

/** How solid something in the way of the view stays, and how fast it gets there (seconds). */
export const VEIL = 0.25;
const VEIL_SECONDS = 0.2;
/** Nothing stays solid this close to the camera (units). */
const LENS_CLEARANCE = 2.5;

/** An upright cylinder around something that can hide what stands behind it (units). */
export interface Column {
  x: number;
  z: number;
  /** From here up it hides; below is only a trunk. */
  bottom: number;
  top: number;
  radius: number;
}

/** The camera, and what must stay in sight (units): the player's chest and the aimed pal's. */
export interface Sight {
  eyeX: number; eyeY: number; eyeZ: number;
  readonly targets: { x: number; y: number; z: number }[];
  /** How many of `targets` count this frame. */
  count: number;
}

/** Whether a column stands between the camera and a point: the straight line to it passes through, not just before it. */
export function hides(c: Column, eyeX: number, eyeY: number, eyeZ: number, x: number, y: number, z: number): boolean {
  const dx = x - eyeX, dy = y - eyeY, dz = z - eyeZ, flat = dx * dx + dz * dz;
  if (flat < 1e-6) return false;
  // Where the line enters and leaves the round wall, from 0 (the camera) to 1 (the target).
  const ox = eyeX - c.x, oz = eyeZ - c.z, b = ox * dx + oz * dz, inside = b * b - flat * (ox * ox + oz * oz - c.radius * c.radius);
  if (inside <= 0) return false;
  const root = Math.sqrt(inside);
  let from = Math.max(0, (-b - root) / flat), to = Math.min(1, (-b + root) / flat);
  if (dy !== 0) {
    const low = (c.bottom - eyeY) / dy, high = (c.top - eyeY) / dy;
    from = Math.max(from, Math.min(low, high));
    to = Math.min(to, Math.max(low, high));
  } else if (eyeY < c.bottom || eyeY > c.top) return false;
  return from < to;
}

/** Whether a column must let the player see through it. */
export function inTheWay(c: Column, sight: Sight): boolean {
  const { eyeX, eyeY, eyeZ, targets } = sight, reach = c.radius + LENS_CLEARANCE;
  if (eyeY < c.top + LENS_CLEARANCE && (eyeX - c.x) ** 2 + (eyeZ - c.z) ** 2 < reach * reach) return true;
  for (let i = 0; i < sight.count; i++) if (hides(c, eyeX, eyeY, eyeZ, targets[i].x, targets[i].y, targets[i].z)) return true;
  return false;
}

/** The next solidity on the way to VEIL or back to 1. */
export function easeVeil(solid: number, veiled: boolean, dt: number): number {
  const step = ((1 - VEIL) / VEIL_SECONDS) * dt;
  return veiled ? Math.max(VEIL, solid - step) : Math.min(1, solid + step);
}

/** Height (units) of what must stay visible: a chest, not the feet. */
export const CHEST = 26 / UNIT;
