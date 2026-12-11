import { describe, expect, it } from "vitest";
import { awayIntent } from "./away.ts";

describe("awayIntent", () => {
  it("says away once when the page is hidden on a live connection", () => {
    expect(awayIntent(true, true, false)).toBe("away");
    expect(awayIntent(true, true, true)).toBeUndefined();
  });

  it("says back when the page is shown again after away", () => {
    expect(awayIntent(false, true, true)).toBe("back");
    expect(awayIntent(false, true, false)).toBeUndefined();
  });

  it("says nothing without a connection, whatever else", () => {
    for (const hidden of [false, true]) {
      for (const told of [false, true]) expect(awayIntent(hidden, false, told)).toBeUndefined();
    }
  });
});
