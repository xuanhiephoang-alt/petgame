import { smoothstep, type Vec2 } from "@petgame/shared";
import { CAMERA_LEAD_PX, HURT_BAR_PX, NAME_TAG_PX, PLAYER_TAG_LIFT_PX } from "../game/labelLayout.ts";
import { toUnits, UNIT } from "./coords.ts";

const DEG = Math.PI / 180;
/** How the camera frames the player on a wide screen (width/height ≥ 1) and on a tall phone. */
const WIDE = { aspect: 1, fov: 40 * DEG, distance: 12 };
const TALL = { aspect: 0.46, fov: 50 * DEG, distance: 22 };
export const PITCH = { least: 15 * DEG, normal: 48 * DEG, most: 65 * DEG };
export const ZOOM = { near: 0.65, far: 1.5 };
/** The camera tips down less when it is close, more when it is far. */
const NEAR_TIP = 8 * DEG, FAR_TIP = 6 * DEG;
/** It looks at a point this far above the player's feet (units). */
const EYE_LEVEL = 0.9;
/** Least height of the camera above the ground under it (units). */
const CLEARANCE = 0.6;
/** Keys Z and X: turns per second at full speed (rad), and seconds to get there. */
const KEY_TURN = 110 * DEG, KEY_EASE = 0.15;
const RESET_SECONDS = 0.35;
/** Nothing nearer or farther than this (units) gets a label. */
const LABEL_NEAR = 0.5, LABEL_FAR = 60;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Vertical opening angle (rad) and normal distance (units) for a screen's width/height. */
export function framing(aspect: number, out: { fov: number; distance: number }): { fov: number; distance: number } {
  const k = clamp((aspect - TALL.aspect) / (WIDE.aspect - TALL.aspect), 0, 1);
  out.fov = TALL.fov + (WIDE.fov - TALL.fov) * k;
  out.distance = TALL.distance + (WIDE.distance - TALL.distance) * k;
  return out;
}

/** The tilt drawn for the tilt chosen by the player, at a zoom factor. */
export function tiltFor(pitch: number, zoom: number): number {
  const tip = zoom < 1 ? (-NEAR_TIP * (1 - zoom)) / (1 - ZOOM.near) : (FAR_TIP * (zoom - 1)) / (ZOOM.far - 1);
  return clamp(pitch + tip, PITCH.least, PITCH.most);
}

/** Where the camera is, what it looks at (units), and its axes. */
export interface CameraPose {
  eyeX: number; eyeY: number; eyeZ: number;
  atX: number; atY: number; atZ: number;
  rightX: number; rightZ: number;
  upX: number; upY: number; upZ: number;
  aheadX: number; aheadY: number; aheadZ: number;
}

export function emptyPose(): CameraPose {
  return { eyeX: 0, eyeY: 0, eyeZ: 0, atX: 0, atY: 0, atZ: 0, rightX: 1, rightZ: 0, upX: 0, upY: 1, upZ: 0, aheadX: 0, aheadY: 0, aheadZ: -1 };
}

/** Puts the camera `distance` from the point it looks at, turned `yaw` (0 = north, clockwise) and tipped `tilt` down, above the ground. */
export function placeCamera(
  out: CameraPose, x: number, y: number, z: number, yaw: number, tilt: number, distance: number, groundAt: (x: number, z: number) => number,
): CameraPose {
  const sin = Math.sin(yaw), cos = Math.cos(yaw), flat = Math.cos(tilt) * distance;
  out.atX = x;
  out.atY = y;
  out.atZ = z;
  out.eyeX = x - sin * flat;
  out.eyeZ = z + cos * flat;
  out.eyeY = Math.max(y + Math.sin(tilt) * distance, groundAt(out.eyeX, out.eyeZ) + CLEARANCE);
  const ax = x - out.eyeX, ay = y - out.eyeY, az = z - out.eyeZ, length = Math.hypot(ax, ay, az);
  out.aheadX = ax / length;
  out.aheadY = ay / length;
  out.aheadZ = az / length;
  out.rightX = cos;
  out.rightZ = sin;
  // up = right × ahead
  out.upX = -sin * out.aheadY;
  out.upY = sin * out.aheadX - cos * out.aheadZ;
  out.upZ = cos * out.aheadY;
  return out;
}

/** Screen position (CSS px) of a point (units); returns how far ahead of the camera it is (negative behind it). */
export function project(pose: CameraPose, fov: number, width: number, height: number, x: number, y: number, z: number, out: Vec2): number {
  const dx = x - pose.eyeX, dy = y - pose.eyeY, dz = z - pose.eyeZ;
  const depth = dx * pose.aheadX + dy * pose.aheadY + dz * pose.aheadZ;
  const scale = height / 2 / Math.tan(fov / 2) / Math.max(depth, 1e-3);
  out.x = width / 2 + (dx * pose.rightX + dz * pose.rightZ) * scale;
  out.y = height / 2 - (dx * pose.upX + dy * pose.upY + dz * pose.upZ) * scale;
  return depth;
}

/** Top of my name tag (CSS px) while I stand still on flat ground, for a figure `actorHeight` px tall, its health bar showing. */
export function restingNameTop(width: number, height: number, actorHeight: number, pitch: number = PITCH.normal, zoom = 1): number {
  const lens = framing(width / height, { fov: 0, distance: 0 });
  const pose = placeCamera(emptyPose(), 0, EYE_LEVEL, 0, 0, tiltFor(pitch, zoom), lens.distance * zoom, () => -Infinity);
  const at = { x: 0, y: 0 };
  project(pose, lens.fov, width, height, 0, toUnits(actorHeight + PLAYER_TAG_LIFT_PX), 0, at);
  return at.y - NAME_TAG_PX - HURT_BAR_PX;
}

/** The camera behind the player: what they chose (turn, tilt, distance) and where that puts it each frame. */
export class CameraRig {
  yaw = 0;
  pitch: number = PITCH.normal;
  zoom = 1;
  readonly pose = emptyPose();
  readonly lens = { fov: WIDE.fov, distance: WIDE.distance };
  private width = 1;
  private height = 1;
  private keyTurn = 0;
  /** Seconds left of the way back to the default view, and where it began. */
  private resetLeft = 0;
  private readonly from = { yaw: 0, pitch: 0, zoom: 1 };

  /** `groundAt` takes and gives units. */
  constructor(private readonly groundAt: (x: number, z: number) => number) {}

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    framing(width / height, this.lens);
  }

  /** Turns by angles (rad) and multiplies the distance; stops a reset under way. */
  turn(yaw: number, pitch: number, zoom = 1): void {
    this.resetLeft = 0;
    this.yaw = wrap(this.yaw + yaw);
    this.pitch = clamp(this.pitch + pitch, PITCH.least, PITCH.most);
    this.zoom = clamp(this.zoom * zoom, ZOOM.near, ZOOM.far);
  }

  /** Glides back to north and the default tilt and distance. */
  reset(): void {
    this.from.yaw = this.yaw;
    this.from.pitch = this.pitch;
    this.from.zoom = this.zoom;
    this.resetLeft = RESET_SECONDS;
  }

  /** Advances the turn keys (-1, 0, 1) and the reset. */
  step(keys: number, dt: number): void {
    const most = (KEY_TURN / KEY_EASE) * dt;
    this.keyTurn += clamp(keys * KEY_TURN - this.keyTurn, -most, most);
    if (this.keyTurn !== 0) this.turn(this.keyTurn * dt, 0);
    if (this.resetLeft <= 0) return;
    this.resetLeft = Math.max(0, this.resetLeft - dt);
    const left = smoothstep(0, 1, this.resetLeft / RESET_SECONDS);
    this.yaw = this.from.yaw * left; // exactly 0 at the end: walking then sends the same numbers as in 2D
    this.pitch = PITCH.normal + (this.from.pitch - PITCH.normal) * left;
    this.zoom = 1 + (this.from.zoom - 1) * left;
  }

  /** Looks at the player for the game's camera point (px, CAMERA_LEAD_PX above the feet); shake in units along the screen. */
  follow(x: number, y: number, shakeX = 0, shakeY = 0): CameraPose {
    const ux = toUnits(x), uz = toUnits(y + CAMERA_LEAD_PX), p = this.pose;
    placeCamera(p, ux, this.groundAt(ux, uz) + EYE_LEVEL, uz, this.yaw, tiltFor(this.pitch, this.zoom), this.lens.distance * this.zoom, this.groundAt);
    if (shakeX || shakeY) {
      const dx = p.rightX * shakeX + p.upX * shakeY, dy = p.upY * shakeY, dz = p.rightZ * shakeX + p.upZ * shakeY;
      p.eyeX += dx; p.eyeY += dy; p.eyeZ += dz;
      p.atX += dx; p.atY += dy; p.atZ += dz;
    }
    return p;
  }

  /** Screen px of one world px where the camera looks. */
  get pixelZoom(): number {
    return this.height / 2 / Math.tan(this.lens.fov / 2) / (this.lens.distance * this.zoom) / UNIT;
  }

  /** Screen position of a point (px, `lift` px above the ground); false when no label belongs there. */
  toScreen(x: number, y: number, lift: number, out: Vec2): boolean {
    const ux = toUnits(x), uz = toUnits(y);
    const depth = project(this.pose, this.lens.fov, this.width, this.height, ux, this.groundAt(ux, uz) + toUnits(lift), uz, out);
    return depth > LABEL_NEAR && depth < LABEL_FAR;
  }

  restingNameTop(width: number, height: number, actorHeight: number): number {
    return restingNameTop(width, height, actorHeight, this.pitch, this.zoom);
  }
}

/** Keeps an angle within half a turn of north, so a reset takes the short way. */
function wrap(angle: number): number {
  const turn = Math.PI * 2;
  return angle - turn * Math.round(angle / turn);
}
