import type { CameraInputs, CameraView } from "../view/types.ts";
import { CameraGesture, type GestureResult, type PointerZone } from "./cameraInput.ts";
import type { Stage3d } from "./stage3d.ts";

/** One notch of the wheel, or one press of + or -, brings the camera this much nearer. */
const NOTCH = 1.1;
/** Wheel travel of one notch (px); a touchpad sends many small ones. */
const NOTCH_PX = 100;
const LINE_PX = 34;
const RIGHT_BUTTON = 2;

/** Hands what the pointers do on the canvas (and on the joystick's zone) to the camera. */
export class CameraPointers implements CameraView {
  private readonly gesture = new CameraGesture();
  private readonly off = new AbortController();
  private inputs: CameraInputs | undefined;
  /** The mouse whose right button is held. */
  private mouse: number | undefined;

  constructor(private readonly stage: Stage3d) {}

  bind(inputs: CameraInputs): void {
    this.inputs = inputs;
    this.stage.turnKeys = inputs.turnKeys;
    const { signal } = this.off, canvas = this.stage.renderer.domElement, zone = inputs.joystick?.zone;
    this.listen(canvas, "canvas");
    if (zone) this.listen(zone, "joystick");
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const notches = (e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? e.deltaY : e.deltaY * LINE_PX) / NOTCH_PX;
      this.zoom(-Math.min(1, Math.max(-1, notches)));
    }, { signal, passive: false });
  }

  reset(): void {
    this.stage.rig.reset();
  }

  zoom(notch: number): void {
    this.stage.rig.turn(0, 0, NOTCH ** -notch);
  }

  dispose(): void {
    this.off.abort();
  }

  private listen(element: HTMLElement, zone: PointerZone): void {
    // Before the joystick's own listeners, so its zone gives up a mouse's right button.
    const options = { signal: this.off.signal, capture: true };
    element.addEventListener("contextmenu", (e) => e.preventDefault(), options);
    element.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse") {
        if (this.mouseButton(e, element)) e.stopImmediatePropagation();
        return;
      }
      if (zone === "canvas") element.setPointerCapture(e.pointerId);
      this.apply(this.gesture.down(e.pointerId, zone, e.clientX, e.clientY, e.timeStamp));
    }, options);
    element.addEventListener("pointermove", (e) => {
      // A second button pressed or lifted while another is held comes as a move.
      if (e.pointerType === "mouse") this.mouseButton(e, element);
      this.apply(this.gesture.move(e.pointerId, e.clientX, e.clientY));
    }, options);
    const up = (e: PointerEvent) => {
      if (e.pointerId === this.mouse) this.mouse = undefined;
      this.apply(this.gesture.up(e.pointerId, e.timeStamp));
    };
    element.addEventListener("pointerup", up, options);
    element.addEventListener("pointercancel", up, options);
  }

  /** Follows the mouse's right button; true while it is held. */
  private mouseButton(e: PointerEvent, element: HTMLElement): boolean {
    const held = (e.buttons & RIGHT_BUTTON) !== 0;
    if (held === (this.mouse !== undefined)) return held;
    if (held) {
      this.mouse = e.pointerId;
      element.setPointerCapture(e.pointerId);
      this.gesture.down(e.pointerId, "mouse", e.clientX, e.clientY, e.timeStamp);
    } else {
      this.mouse = undefined;
      this.gesture.up(e.pointerId, e.timeStamp);
    }
    return held;
  }

  private apply(g: GestureResult): void {
    if (g.cancelJoystick) this.inputs?.joystick?.cancel();
    if (g.reset) this.stage.rig.reset();
    else if (g.yaw || g.pitch || g.zoom !== 1) this.stage.rig.turn(g.yaw, g.pitch, g.zoom);
  }
}
