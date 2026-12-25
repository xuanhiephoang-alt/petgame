import type { Vec2 } from "@petgame/shared";

const TURN = Math.PI * 2;
/** Headings are rounded to this many steps of a turn, so turning the camera while walking does not send every frame. */
const HEADINGS = 64;

/**
 * Turns an intent on the screen (x right, y down) into one on the server's axes, for a camera turned `yaw`.
 * Facing north it passes through untouched, bit for bit. Otherwise the heading and the length are rounded.
 */
export function cameraToWorld(sx: number, sy: number, yaw: number, out: Vec2): Vec2 {
  if (yaw === 0 || (sx === 0 && sy === 0)) {
    out.x = sx;
    out.y = sy;
    return out;
  }
  const step = TURN / HEADINGS;
  const heading = Math.round((Math.atan2(sy, sx) + yaw) / step) * step;
  const length = Math.min(1, Math.round(Math.hypot(sx, sy) * 10) / 10);
  out.x = Math.cos(heading) * length;
  out.y = Math.sin(heading) * length;
  return out;
}

/** Least time (ms) between two inputs that differ only because the camera turned: 20 a second. */
const TURN_SEND_MS = 50;

/** Decides when a changed heading goes to the server: at once for a new intent, at most 20 times a second for a turning camera. */
export class InputPace {
  private sx = 0;
  private sy = 0;
  private sentAt = -Infinity;

  /** (sx, sy): what the keys or the joystick say, before cameraToWorld. True means it is sent now. */
  due(sx: number, sy: number, now: number): boolean {
    if (sx === this.sx && sy === this.sy && now - this.sentAt < TURN_SEND_MS) return false;
    this.sx = sx;
    this.sy = sy;
    this.sentAt = now;
    return true;
  }
}
