/** What a pointerdown needs to be a press of a game button. */
export interface PressPointer {
  button: number;
  ctrlKey: boolean;
  pointerType: string;
}

/**
 * Whether a pointerdown presses a game button: the main button only (a finger, a pen's tip, the left mouse button),
 * never a right or middle click, a pen's barrel or eraser button, or a Mac's Ctrl+click (its right click). Any finger
 * counts, not only the first: a second finger presses while the first holds the joystick.
 */
export function isPress(e: PressPointer): boolean {
  return e.button === 0 && !(e.pointerType === "mouse" && e.ctrlKey);
}

/** Whether a click came from no pointer: Enter on the focused button, an assistive tool, or element.click() (detail 0). */
export function isKeyClick(e: { detail: number }): boolean {
  return e.detail === 0;
}

/**
 * How long (ms) after a pointer press ends (pointerup or pointercancel) a click with no pointer (detail 0) is taken as
 * that press's own click and ignored. A tap's click follows its pointerup within a frame or two; 800 ms leaves room for a
 * busy phone and for engines (WebKit, VoiceOver, TalkBack, switch control) that do not set `detail` on it, yet is far
 * shorter than a person takes to look at a button and press Enter.
 */
export const POINTER_CLICK_MS = 800;

/** A pointer held down this long (ms) without a pointerup, pointercancel or pointerleave (a lost pointer) no longer hides a key click. */
export const POINTER_HOLD_MAX_MS = 5000;

/**
 * Runs `action` as soon as a finger, pen or the left mouse button goes down on `target` (buttons used on the move: a
 * phone makes no click for a second finger's tap while the first holds the joystick), and on a click that came from no
 * pointer (Enter on the focused button, an assistive tool), so it works by keyboard too. A pointer's own click is
 * ignored, whatever its `detail`: a click before the press ends or within POINTER_CLICK_MS after it belongs to the press
 * that already ran, so one press is one action. A press that is ignored is not prevented, so the browser's context menu
 * and middle-click scrolling work as on any page. Not for what needs a user gesture (share sheet, clipboard): a touch
 * only gives one as the finger lifts. Only a press that ran opens the window, and it ends on pointerup, pointercancel or the pointer leaving the button.
 * Enter held down presses once. The state is a number and a flag in the closure: nothing is allocated per event.
 */
export function onPress(target: EventTarget, action: () => void): void {
  /** Until when (performance.now) a click with no pointer is taken as the echo of a pointer press. */
  let echoUntil = 0;
  /** A press that ran has not ended yet: no pointerup, pointercancel or pointerleave since its pointerdown. */
  let held = false;
  // Only a press that ran opens the window (a right click's pointerup does not, T97); held, not "echoUntil not passed
  // yet", so a press held past POINTER_HOLD_MAX_MS still covers its own click when it ends.
  const ends = () => {
    if (!held) return;
    held = false;
    echoUntil = performance.now() + POINTER_CLICK_MS;
  };
  target.addEventListener("pointerdown", (e) => {
    if (!isPress(e as PointerEvent)) return;
    held = true;
    echoUntil = performance.now() + POINTER_HOLD_MAX_MS;
    e.preventDefault();
    action();
  });
  target.addEventListener("pointerup", ends);
  target.addEventListener("pointercancel", ends);
  // A mouse is not captured by the button: dragged off and let go elsewhere, the button never sees the pointerup (T97).
  target.addEventListener("pointerleave", ends);
  // Enter held down: the browser clicks again on each repeat; one press is one action, as for a finger (T97).
  target.addEventListener("keydown", (e) => {
    const k = e as KeyboardEvent;
    if (k.key === "Enter" && k.repeat) k.preventDefault();
  });
  target.addEventListener("click", (e) => {
    if (isKeyClick(e as MouseEvent) && performance.now() >= echoUntil) action();
  });
}
