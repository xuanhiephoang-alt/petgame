import { describe, expect, it } from "vitest";
import { focusAfterDraw, type DrawnCard } from "./party.ts";

const card = (palId: string, ...actions: DrawnCard["actions"][number][]): DrawnCard => ({ palId, actions });

describe("focusAfterDraw", () => {
  it("F1: keeps the focus on 'Thả bớt' while it is shown", () => {
    expect(focusAfterDraw({ kind: "toggle" }, [card("A", "summon"), card("B", "summon")], true)).toEqual({ kind: "toggle" });
  });

  it("F2: moves the focus from 'Thả bớt' to the close button once it is hidden", () => {
    expect(focusAfterDraw({ kind: "toggle" }, [], false)).toEqual({ kind: "close" });
  });

  it("F3: keeps the focus on the close button", () => {
    expect(focusAfterDraw({ kind: "close" }, [card("A", "summon"), card("B", "summon")], true)).toEqual({ kind: "close" });
  });

  it("F4: keeps the same button of the same pal (its XP changed, the button is still there)", () => {
    expect(focusAfterDraw({ kind: "card", palId: "A", action: "summon", index: 0 }, [card("A", "summon"), card("B", "summon")], true)).toEqual({ kind: "card", palId: "A", action: "summon" });
  });

  it("F5: goes to the first usable button of the same pal when its button is gone", () => {
    expect(focusAfterDraw({ kind: "card", palId: "A", action: "summon", index: 0 }, [card("A", "rest"), card("B", "summon")], true)).toEqual({ kind: "card", palId: "A", action: "rest" });
  });

  it("F6: goes to the card now at its place when the pal is gone", () => {
    expect(focusAfterDraw({ kind: "card", palId: "A", action: "rest", index: 0 }, [card("B", "summon"), card("C", "rest")], true)).toEqual({ kind: "card", palId: "B", action: "summon" });
  });

  it("F7: goes back to the card before when the last card is gone", () => {
    expect(focusAfterDraw({ kind: "card", palId: "C", action: "release", index: 2 }, [card("A", "release"), card("B", "release")], true)).toEqual({ kind: "card", palId: "B", action: "release" });
  });

  it("F8: skips a card with no usable button", () => {
    expect(focusAfterDraw({ kind: "card", palId: "A", action: "rest", index: 0 }, [card("A"), card("B", "rest")], true)).toEqual({ kind: "card", palId: "B", action: "rest" });
  });

  it("F9: goes to the close button when no pal is left and 'Thả bớt' is hidden", () => {
    expect(focusAfterDraw({ kind: "card", palId: "A", action: "release", index: 0 }, [], false)).toEqual({ kind: "close" });
  });

  it("F10: looks for the pal by id before the place", () => {
    expect(focusAfterDraw({ kind: "card", palId: "A", action: "work", index: 1 }, [card("A", "summon"), card("B")], true)).toEqual({ kind: "card", palId: "A", action: "summon" });
  });
});
