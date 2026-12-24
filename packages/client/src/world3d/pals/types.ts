import type { Object3D } from "three";

/** Species id, or "boss". */
export type PalModelId = string;

/** What a pal is doing. The world keeps one per pal and rewrites it every frame. */
export interface PalMotion {
  /** Units per second, already smoothed. */
  speed: number;
  /** Radians per second. */
  turn: number;
  windup: "" | "bite" | "stomp" | "skill";
  /** Seconds since the wind-up began. */
  windupAge: number;
  windupColor: number;
  dizzy: boolean;
  asleep: boolean;
  action: "" | "attack" | "hurt" | "throw" | "dash" | "ko" | "vanish" | "pop";
  /** Progress of the action, 0..1. */
  actionT: number;
  /** Colour flash of a hit, 0..1. */
  flash: number;
  flashColor: number;
  /** Where the head wants to look, relative to the body (radians: x to its left, y up). */
  look?: { x: number; y: number };
  /** How far off the ground a walking pal is carried, 0..1: legs tuck in, ears lift. Pals that float ignore it. */
  air?: number;
}

/** One pal on screen. */
export interface PalRig {
  /** Origin at the feet, looks along +z. The owner sets position and rotation.y. */
  readonly root: Object3D;
  /** Units, scale included. */
  readonly height: number;
  /** Half width, for the round shadow and the ring under the feet. */
  readonly radius: number;
  readonly flies: boolean;
  animate(dt: number, motion: PalMotion): void;
  setLod(level: 0 | 1): void;
  setOpacity(alpha: number): void;
  setCastShadow(on: boolean): void;
  dispose(): void;
}

/** A pal standing still. */
export function restingMotion(): PalMotion {
  return {
    speed: 0, turn: 0, windup: "", windupAge: 0, windupColor: 0xff5040, dizzy: false, asleep: false, action: "", actionT: 0, flash: 0, flashColor: 0xffffff,
  };
}
