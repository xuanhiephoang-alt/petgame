import { PIXELS_PER_UNIT } from "@petgame/shared";

/** Server pixels in one unit of the 3D world. x stays x (east), server y becomes z (south), up is y. */
export const UNIT = PIXELS_PER_UNIT;

export const toUnits = (px: number): number => px / UNIT;

/** rotation.y of a model (built looking along +z) that faces a direction on the server's axes. */
export const headingYaw = (dx: number, dy: number): number => Math.atan2(dx, dy);
