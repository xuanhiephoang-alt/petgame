/** Where a pointer went down. */
export type PointerZone = "mouse" | "canvas" | "joystick";

/** What a pointer event asks of the camera; rewritten by every call. */
export interface GestureResult {
  /** Turns to add (rad). */
  yaw: number;
  pitch: number;
  /** Multiplies the distance. */
  zoom: number;
  /** The joystick must let its finger go: it is half of a pinch. */
  cancelJoystick: boolean;
  /** Back to the default view. */
  reset: boolean;
}

const DEG = Math.PI / 180;
const MOUSE_YAW = 0.3 * DEG, TOUCH_YAW = 0.35 * DEG, PITCH = 0.18 * DEG;
/** A pointer that moved less than this (px) has not dragged. */
const DRAG_PX = 6;
/** The joystick's finger can still become half of a pinch this long (ms) after it landed, if it moved no farther (px). */
const PINCH_MS = 250;
const PINCH_JOYSTICK_PX = 12;
const TAP_MS = 250;
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_PX = 40;

interface Pointer {
  id: number;
  zone: PointerZone;
  startX: number;
  startY: number;
  x: number;
  y: number;
  downAt: number;
  /** Farthest it has been from its start (px). */
  strayed: number;
  /** Took part in a pinch: it turns nothing until it is lifted. */
  spent: boolean;
}

/** Dragging and pinching, as a plain state machine: it only sees pointers that are not on a button or a panel. */
export class CameraGesture {
  private readonly pointers: Pointer[] = [];
  private readonly result: GestureResult = { yaw: 0, pitch: 0, zoom: 1, cancelJoystick: false, reset: false };
  private pinch: [Pointer, Pointer] | undefined;
  private tapAt = -Infinity;
  private tapX = 0;
  private tapY = 0;

  down(id: number, zone: PointerZone, x: number, y: number, now: number): GestureResult {
    const out = this.clear();
    const pointer: Pointer = { id, zone, startX: x, startY: y, x, y, downAt: now, strayed: 0, spent: false };
    this.pointers.push(pointer);
    if (this.pinch || zone === "mouse") return out;
    for (const other of this.pointers) {
      if (other === pointer || other.zone === "mouse" || other.spent) continue;
      if (zone === "joystick" && other.zone === "joystick") continue;
      const stick = other.zone === "joystick" ? other : zone === "joystick" ? pointer : undefined;
      // A finger on the joystick walks. It pinches only when it has just landed, before the other one.
      if (stick && (stick === pointer || now - stick.downAt > PINCH_MS || stick.strayed > PINCH_JOYSTICK_PX)) continue;
      out.cancelJoystick = !!stick;
      this.pinch = [other, pointer];
      other.spent = pointer.spent = true;
      this.tapAt = -Infinity;
      break;
    }
    return out;
  }

  move(id: number, x: number, y: number): GestureResult {
    const out = this.clear();
    const p = this.find(id);
    if (!p) return out;
    const before = this.pinch ? spread(this.pinch) : 0;
    const wasDragging = p.strayed >= DRAG_PX;
    p.strayed = Math.max(p.strayed, Math.hypot(x - p.startX, y - p.startY));
    const dx = x - p.x, dy = y - p.y;
    p.x = x;
    p.y = y;
    if (this.pinch?.includes(p)) {
      out.zoom = before / spread(this.pinch);
    } else if (wasDragging && !p.spent && p.zone !== "joystick") {
      out.yaw = dx * (p.zone === "mouse" ? MOUSE_YAW : TOUCH_YAW);
      out.pitch = dy * PITCH;
    }
    return out;
  }

  up(id: number, now: number): GestureResult {
    const out = this.clear();
    const p = this.find(id);
    if (!p) return out;
    this.pointers.splice(this.pointers.indexOf(p), 1);
    if (this.pinch?.includes(p)) this.pinch = undefined;
    if (p.zone !== "canvas" || p.spent || p.strayed >= DRAG_PX || now - p.downAt > TAP_MS) return out;
    if (now - this.tapAt < DOUBLE_TAP_MS && Math.hypot(p.x - this.tapX, p.y - this.tapY) < DOUBLE_TAP_PX) {
      out.reset = true;
      this.tapAt = -Infinity;
    } else {
      this.tapAt = now;
      this.tapX = p.x;
      this.tapY = p.y;
    }
    return out;
  }

  private find(id: number): Pointer | undefined {
    for (const p of this.pointers) if (p.id === id) return p;
    return undefined;
  }

  private clear(): GestureResult {
    const r = this.result;
    r.yaw = r.pitch = 0;
    r.zoom = 1;
    r.cancelJoystick = r.reset = false;
    return r;
  }
}

/** Distance between two fingers, never so small that a pinch jumps. */
function spread([a, b]: [Pointer, Pointer]): number {
  return Math.max(24, Math.hypot(a.x - b.x, a.y - b.y));
}
