import { describe, expect, it } from "vitest";
import { ownFacing } from "./facing.ts";

const STILL = { x: 0, y: 0 }, EAST = { x: 1, y: 0 }, NORTH = { x: 0, y: -1 };

describe("ownFacing", () => {
  it("follows the keys or the stick", () => {
    expect(ownFacing(EAST, { dir: NORTH, leftMs: 0 })).toEqual(EAST);
  });

  it("stays as it was once they are let go", () => {
    expect(ownFacing(STILL, { dir: NORTH, leftMs: 0 })).toBeUndefined();
  });

  it("looks along a dash until it ends, whatever is held", () => {
    expect(ownFacing(STILL, { dir: NORTH, leftMs: 40 })).toEqual(NORTH);
    expect(ownFacing(EAST, { dir: NORTH, leftMs: 40 })).toEqual(NORTH);
  });
});
