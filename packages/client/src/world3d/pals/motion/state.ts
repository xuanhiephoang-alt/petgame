import { Foot, type Gait, type Pace } from "../gait.ts";
import type { Skel } from "../skel.ts";
import type { PalMotion } from "../types.ts";

/** What a body plan needs to pose a pal: the motion, with every switch turned into a soft 0..1. */
export interface PoseState extends Pace {
  time: number;
  /** The feet, in the order of the plan's legs. */
  feet: Foot[];
  walk: number;
  run: number;
  windup: number;
  stomp: number;
  cast: number;
  dizzy: number;
  sleep: number;
  air: number;
  action: PalMotion["action"];
  /** Progress of the action, 0..1. */
  t: number;
  /** The attack ends a stomp rather than a bite. */
  slam: boolean;
  /** How far the mouth is open, 0..1 (output). */
  mouth: number;
  turn: number;
  lookX: number;
  lookY: number;
  /** How far the body has given in to its weight, 0..1: the rig then lays it on the ground (output). */
  fallen: number;
  /** Bounce above the ground after falling (output). */
  bump: number;
  gait: Gait;
}

export function newState(gait: Gait): PoseState {
  return {
    time: 0, feet: [0, 1, 2, 3, 4, 5].map(() => new Foot()), phase: 0, cycle: 0, travel: 0, stride: gait.walk, duty: gait.duty, home: true, walk: 0, run: 0, windup: 0, stomp: 0, cast: 0, dizzy: 0, sleep: 0, air: 0,
    action: "", t: 0, slam: false, mouth: 0, turn: 0, lookX: 0, lookY: 0, fallen: 0, bump: 0, gait,
  };
}

/** Moves the bones for one frame. Feet are planted after the body is posed. */
export type Plan = (k: Skel, s: PoseState) => void;

export const TAU = Math.PI * 2;
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 0 at both ends, 1 at `peak`. */
export const hump = (t: number, peak: number): number => (t < peak ? smooth(0, peak, t) : 1 - smooth(peak, 1, t));
/** 0 to 1 with a playful overshoot. */
export const back = (t: number): number => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
