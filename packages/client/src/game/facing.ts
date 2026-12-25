import type { Vec2 } from "@petgame/shared";

/**
 * Which way the local player turns this frame: along a dash, else where the keys or the stick point, even when blocked;
 * undefined to stay as they are. Never where they drift: the pull toward the server's position runs backwards after a stop.
 */
export function ownFacing(input: Vec2, dashing: { dir: Vec2; leftMs: number }): Vec2 | undefined {
  if (dashing.leftMs > 0) return dashing.dir;
  return input.x !== 0 || input.y !== 0 ? input : undefined;
}
