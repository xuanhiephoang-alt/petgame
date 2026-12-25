import { describe, expect, it } from "vitest";
import { overlayFace } from "./connection.ts";
import { CONNECTION_TEXT } from "./strings.ts";

describe("overlayFace", () => {
  it("shows nothing while the connection and the picture are fine", () => {
    expect(overlayFace({ state: "online" }, false)).toBeUndefined();
  });

  it("keeps the lost picture on screen when the connection comes back", () => {
    expect(overlayFace({ state: "reconnecting" }, true)).toEqual({ text: CONNECTION_TEXT.reconnecting, lost: false });
    expect(overlayFace({ state: "online" }, true)).toEqual({ text: CONNECTION_TEXT.picture, lost: true });
  });

  it("keeps the lost connection on screen when the picture comes back", () => {
    expect(overlayFace({ state: "lost", reason: "failed" }, true)).toEqual({ text: CONNECTION_TEXT.failed, lost: true });
    expect(overlayFace({ state: "lost", reason: "failed" }, false)).toEqual({ text: CONNECTION_TEXT.failed, lost: true });
    expect(overlayFace({ state: "reconnecting" }, false)).toEqual({ text: CONNECTION_TEXT.reconnecting, lost: false });
  });

  it("does not call a refused world lost: the page is about to enter it again", () => {
    expect(overlayFace({ state: "lost", reason: "refused" }, false)).toEqual({ text: CONNECTION_TEXT.refused, lost: false });
  });
});
