import { describe, expect, it } from "vitest";
import { createPalRig, loadPalModels, restingMotion } from "./index.ts";

describe("createPalRig without models", () => {
  it("gives a stand-in for any id, also an unknown one", () => {
    for (const id of ["emberpup", "boss", "no-such-pal"]) {
      const rig = createPalRig(id, 1.5);
      expect(rig.height).toBe(1.5);
      expect(rig.radius).toBeGreaterThan(0.2);
      const motion = { ...restingMotion(), speed: 2, action: "attack" as const, actionT: 0.5 };
      for (let i = 0; i < 20; i++) rig.animate(1 / 20, motion);
      rig.root.updateMatrixWorld(true);
      rig.root.traverse((o) => expect(o.matrixWorld.elements.every(Number.isFinite)).toBe(true));
      rig.setLod(1);
      rig.setOpacity(0.5);
      rig.setCastShadow(false);
      rig.dispose();
    }
  });

  it("never rejects when the files cannot be reached", async () => {
    await expect(loadPalModels("http://localhost:1/nothing/")).resolves.toBeUndefined();
  });
});
