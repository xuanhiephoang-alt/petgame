import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POINTER_CLICK_MS, POINTER_HOLD_MAX_MS, isKeyClick, isPress, onPress } from "./press.ts";

const pointer = (button: number, pointerType = "mouse", ctrlKey = false) => ({ button, ctrlKey, pointerType });

describe("isPress", () => {
  it("takes the left mouse button only", () => {
    expect(isPress(pointer(0))).toBe(true);
    expect(isPress(pointer(1))).toBe(false);
    expect(isPress(pointer(2))).toBe(false);
  });

  it("does not take a Mac's Ctrl+click (its right click)", () => {
    expect(isPress(pointer(0, "mouse", true))).toBe(false);
  });

  it("takes a touch, Ctrl or not (Ctrl only means something for a mouse)", () => {
    expect(isPress(pointer(0, "touch"))).toBe(true);
    expect(isPress(pointer(0, "touch", true))).toBe(true);
  });

  it("takes a pen's tip, not its barrel or eraser button", () => {
    expect(isPress(pointer(0, "pen"))).toBe(true);
    expect(isPress(pointer(2, "pen"))).toBe(false);
    expect(isPress(pointer(5, "pen"))).toBe(false);
  });

  it("takes a second finger too: not only the primary pointer (it presses while the first holds the joystick)", () => {
    // A touch of a second finger has isPrimary false; isPress must not look at it.
    expect(isPress({ ...pointer(0, "touch"), isPrimary: false } as ReturnType<typeof pointer>)).toBe(true);
    expect(isPress({ ...pointer(0, "touch"), isPrimary: true } as ReturnType<typeof pointer>)).toBe(true);
  });
});

describe("isKeyClick", () => {
  it("is a click with no pointer behind it (detail 0)", () => {
    expect(isKeyClick({ detail: 0 })).toBe(true);
    expect(isKeyClick({ detail: 1 })).toBe(false);
    expect(isKeyClick({ detail: 2 })).toBe(false);
  });
});

describe("onPress", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const event = (type: string, extra: { button?: number; ctrlKey?: boolean; pointerType?: string; detail?: number; key?: string; repeat?: boolean }) =>
    Object.assign(new Event(type, { cancelable: true }), { button: 0, ctrlKey: false, pointerType: "mouse", detail: 0, key: "", repeat: false, ...extra });

  function pressable() {
    const target = new EventTarget();
    let runs = 0;
    onPress(target, () => runs++);
    return { target, runs: () => runs };
  }

  it("runs once on a main-button pointerdown, and stops the browser's own handling of it", () => {
    const { target, runs } = pressable();
    const down = event("pointerdown", { button: 0 });
    target.dispatchEvent(down);
    expect(runs()).toBe(1);
    expect(down.defaultPrevented).toBe(true);
  });

  it("ignores a right-button pointerdown and leaves it to the browser (the context menu)", () => {
    const { target, runs } = pressable();
    const down = event("pointerdown", { button: 2 });
    target.dispatchEvent(down);
    expect(runs()).toBe(0);
    expect(down.defaultPrevented).toBe(false);
  });

  it("runs once for a pointerdown and the click that follows it", () => {
    const { target, runs } = pressable();
    target.dispatchEvent(event("pointerdown", { button: 0 }));
    target.dispatchEvent(event("click", { detail: 1 }));
    expect(runs()).toBe(1);
  });

  it("runs once for a click that came from no pointer (Enter)", () => {
    const { target, runs } = pressable();
    target.dispatchEvent(event("click", { detail: 0 }));
    expect(runs()).toBe(1);
  });

  it("does nothing for a middle-button pointerdown and its click", () => {
    const { target, runs } = pressable();
    target.dispatchEvent(event("pointerdown", { button: 1 }));
    target.dispatchEvent(event("click", { detail: 1 }));
    expect(runs()).toBe(0);
  });

  it("runs once for a pointer press and a click with detail 0 right after it (an engine that does not set detail)", () => {
    const { target, runs } = pressable();
    target.dispatchEvent(event("pointerdown", { button: 0 }));
    target.dispatchEvent(event("click", { detail: 0 }));
    expect(runs()).toBe(1);
    target.dispatchEvent(event("pointerup", {}));
    target.dispatchEvent(event("click", { detail: 0 }));
    expect(runs()).toBe(1);
  });

  it("runs twice for a press with no click and, after the window, an Enter click", () => {
    const { target, runs } = pressable();
    target.dispatchEvent(event("pointerdown", { button: 0 }));
    target.dispatchEvent(event("pointerup", {}));
    vi.advanceTimersByTime(POINTER_CLICK_MS + 1);
    target.dispatchEvent(event("click", { detail: 0 }));
    expect(runs()).toBe(2);
  });

  it("runs once for Enter alone", () => {
    const { target, runs } = pressable();
    target.dispatchEvent(event("click", { detail: 0 }));
    expect(runs()).toBe(1);
  });

  it("ignores a detail 0 click within the window after a pointercancel", () => {
    const { target, runs } = pressable();
    target.dispatchEvent(event("pointerdown", { button: 0 }));
    target.dispatchEvent(event("pointercancel", {}));
    vi.advanceTimersByTime(POINTER_CLICK_MS - 50);
    target.dispatchEvent(event("click", { detail: 0 }));
    expect(runs()).toBe(1);
  });

  it("lets Enter through again once a lost pointer has been held for ages", () => {
    const { target, runs } = pressable();
    target.dispatchEvent(event("pointerdown", { button: 0 }));
    vi.advanceTimersByTime(60_000); // no pointerup ever came
    target.dispatchEvent(event("click", { detail: 0 }));
    expect(runs()).toBe(2);
  });

  it("does not let a right-button pointerdown hold back an Enter click (only a press that ran is waited out)", () => {
    const { target, runs } = pressable();
    target.dispatchEvent(event("pointerdown", { button: 2 }));
    target.dispatchEvent(event("click", { detail: 0 }));
    expect(runs()).toBe(1);
  });

  it("does not let a right-button press that is let go hold back an Enter click right after (only a press that ran opens the window)", () => {
    for (const button of [2, 1]) {
      const { target, runs } = pressable();
      target.dispatchEvent(event("pointerdown", { button }));
      target.dispatchEvent(event("pointerup", { button }));
      target.dispatchEvent(event("click", { detail: 0 }));
      expect(runs(), `button ${button}`).toBe(1);
    }
  });

  it("covers its own click when a press held past POINTER_HOLD_MAX_MS ends", () => {
    const { target, runs } = pressable();
    target.dispatchEvent(event("pointerdown", { button: 0 }));
    vi.advanceTimersByTime(POINTER_HOLD_MAX_MS + 1000);
    target.dispatchEvent(event("pointerup", {}));
    target.dispatchEvent(event("click", { detail: 0 }));
    expect(runs()).toBe(1);
  });

  it("ends a press when the pointer leaves the button: an Enter click after the window runs", () => {
    const first = pressable();
    first.target.dispatchEvent(event("pointerdown", { button: 0 }));
    first.target.dispatchEvent(event("pointerleave", {}));
    vi.advanceTimersByTime(POINTER_CLICK_MS + 1);
    first.target.dispatchEvent(event("click", { detail: 0 }));
    expect(first.runs()).toBe(2);
    // Still within the window of the press that ended: the click is its echo.
    const second = pressable();
    second.target.dispatchEvent(event("pointerdown", { button: 0 }));
    second.target.dispatchEvent(event("pointerleave", {}));
    vi.advanceTimersByTime(100);
    second.target.dispatchEvent(event("click", { detail: 0 }));
    expect(second.runs()).toBe(1);
  });

  it("does not open the window for a pointer let go on the button after a press elsewhere", () => {
    const { target, runs } = pressable();
    target.dispatchEvent(event("pointerup", {}));
    target.dispatchEvent(event("click", { detail: 0 }));
    expect(runs()).toBe(1);
  });

  it("stops the click of a held Enter's repeats, not of the first Enter nor of Space", () => {
    const { target } = pressable();
    const repeat = event("keydown", { key: "Enter", repeat: true });
    target.dispatchEvent(repeat);
    expect(repeat.defaultPrevented).toBe(true);
    const first = event("keydown", { key: "Enter", repeat: false });
    target.dispatchEvent(first);
    expect(first.defaultPrevented).toBe(false);
    const space = event("keydown", { key: " ", repeat: true });
    target.dispatchEvent(space);
    expect(space.defaultPrevented).toBe(false);
  });

  it("still runs for a second finger (isPrimary false)", () => {
    const { target, runs } = pressable();
    target.dispatchEvent(event("pointerdown", { button: 0, pointerType: "touch", isPrimary: false } as never));
    expect(runs()).toBe(1);
  });
});
