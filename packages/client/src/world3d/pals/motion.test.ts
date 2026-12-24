import { readFileSync, readdirSync } from "node:fs";
import { Vector3, type SkinnedMesh } from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { CLIPS, CLIP_SECONDS, clipMotion, type Clip } from "./clips.ts";
import { Foot, gaitOf, type Pace } from "./gait.ts";
import { parsePal, type PalEntry, type PalModel } from "./models.ts";
import { modelRig } from "./rig.ts";
import { Skel } from "./skel.ts";
import { Spring, Trail } from "./spring.ts";
import type { PalRig } from "./types.ts";

const FOLDER = new URL("../../../public/assets/models/pals/", import.meta.url);
const index = JSON.parse(readFileSync(new URL("index.json", FOLDER), "utf8")) as Record<string, PalEntry>;
const models = new Map<string, PalModel>();

beforeAll(async () => {
  for (const [id, entry] of Object.entries(index)) {
    const bytes = readFileSync(new URL(entry.file, FOLDER));
    models.set(id, await parsePal(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, entry));
  }
});

/** One rig of each kind of body: all of them if there are models for it. */
const ids = Object.keys(index);
const STEP = 1 / 60;

function run(rig: PalRig, clip: Clip, seconds: number, step = STEP, each?: () => void): void {
  for (let s = step; s <= seconds + 1e-9; s += step) {
    rig.animate(step, clipMotion(clip, s));
    each?.();
  }
}
const spot = (rig: PalRig, bone: string): Vector3 => {
  rig.root.updateMatrixWorld(true);
  return rig.root.getObjectByName(bone)!.getWorldPosition(new Vector3());
};
/** Height of the lowest point of the body as drawn. */
const lowest = (rig: PalRig): number => {
  const mesh = rig.root.getObjectByName("clay") as SkinnedMesh, at = new Vector3();
  let low = Infinity;
  for (let i = 0; i < mesh.geometry.getAttribute("position").count; i++) low = Math.min(low, mesh.getVertexPosition(i, at).applyMatrix4(mesh.matrixWorld).y);
  return low;
};
const feet = (id: string): string[] => index[id]!.bones.filter((b) => /^leg.*2$/.test(b));

describe("movements", () => {
  it("covers every file in the folder", () => {
    expect(readdirSync(FOLDER).filter((f) => f.endsWith(".glb")).sort()).toEqual(Object.values(index).map((e) => e.file).sort());
  });

  it.each(ids)("%s: every movement stays finite and above the ground", (id) => {
    for (const clip of CLIPS) {
      const rig = modelRig(id, models.get(id)!, 1);
      rig.setLod(1);
      for (const t of [0, 0.5, 1]) {
        run(rig, "idle", 0.2);
        run(rig, clip, Math.max(STEP, t * CLIP_SECONDS[clip]));
        rig.root.updateMatrixWorld(true);
        rig.root.traverse((o) => expect(o.matrixWorld.elements.every(Number.isFinite), `${clip} ${t}`).toBe(true));
        // The drawn body itself, not its bones: a bone may be low while the foot around it is not.
        expect(lowest(rig), `${clip} ${t}`).toBeGreaterThan(-0.03);
      }
      rig.dispose();
    }
  });

  it.each(ids.filter((id) => feet(id).length))("%s: a foot on the ground does not slide", (id) => {
    for (const [clip, speed] of [["walk", 1.8], ["run", 4]] as const) {
      const height = 1.4, rig = modelRig(id, models.get(id)!, height);
      run(rig, clip, 1.5);
      const foot = feet(id)[0]!, rest = models.get(id)!.joints.find((j) => j.name === foot)!.at.y * height;
      let travelled = 0, start: number | undefined, worst = 0, steps = 0;
      run(rig, clip, 2, STEP, () => {
        travelled += speed * STEP;
        const p = spot(rig, foot);
        if (p.y - rest < 1e-4) {
          const place = p.z + travelled;
          if (start === undefined) {
            start = place;
            steps++;
          }
          worst = Math.max(worst, Math.abs(place - start));
        } else start = undefined;
      });
      expect(steps, clip).toBeGreaterThan(2);
      expect(worst, clip).toBeLessThan(0.02);
      rig.dispose();
    }
  });

  it("moves the same at 20 and at 144 frames per second", () => {
    for (const id of ids) {
      const [slow, fast] = [1 / 20, 1 / 144].map((step) => {
        const rig = modelRig(id, models.get(id)!, 1);
        run(rig, "walk", 3, step);
        run(rig, "idle", 3, step);
        return rig;
      });
      // Standing still again, both have come to rest in the same place.
      expect(spot(slow!, "hips").distanceTo(spot(fast!, "hips"))).toBeLessThan(0.02);
    }
  });

  it("opens the mouth to bite and hides it otherwise", () => {
    const rig = modelRig(ids[0]!, models.get(ids[0]!)!, 1), jaw = rig.root.getObjectByName("jaw")!;
    run(rig, "idle", 1);
    expect(jaw.scale.x).toBeLessThan(0.01);
    run(rig, "bite", 0.52);
    expect(jaw.scale.x).toBeGreaterThan(0.8);
  });
});

describe("gait", () => {
  const g = gaitOf("emberpup", "quad");
  const pace = (phase: number, step: number): Pace => ({ phase, cycle: step, travel: step * g.walk, stride: g.walk, duty: g.duty, home: false });

  it("carries the foot back exactly as fast as the body goes forward, and lifts it without a jump", () => {
    const foot = new Foot(), step = 1e-3;
    let z = 0, y = 0, down = 0, steps = 0;
    for (let i = 1; i <= 4000; i++) {
      foot.step(pace(i * step, step), 0, g.lift, 1);
      if (foot.y === 0 && y === 0) {
        expect(z - foot.z).toBeCloseTo(step * g.walk, 10);
        down++;
      } else if (y === 0) steps++;
      // Lifting and landing meet the ground.
      expect(Math.abs(foot.z - z)).toBeLessThan(3e-3);
      expect(Math.abs(foot.y - y)).toBeLessThan(2e-3);
      [z, y] = [foot.z, foot.y];
    }
    expect(steps).toBe(4);
    expect(down / 4000).toBeCloseTo(g.duty, 1);
  });

  it("steps home after a halt and stays there", () => {
    const foot = new Foot();
    for (let i = 1; i <= 50; i++) foot.step(pace(i * 0.01, 0.01), 0, g.lift, 1);
    expect(foot.home).toBe(false);
    let was = foot.z, highest = 0;
    for (let i = 51; i <= 150; i++) {
      foot.step({ ...pace(i * 0.01, 0.01), travel: 0, home: true }, 0, g.lift, 1);
      if (foot.y === 0 && highest === 0) expect(foot.z).toBe(was);
      was = foot.z;
      highest = Math.max(highest, foot.y);
    }
    expect(foot.home).toBe(true);
    expect(highest).toBeGreaterThan(0.02);
  });
});

describe("springs", () => {
  it("settle on the target with long and with short frames, after one small overshoot", () => {
    for (const dt of [1 / 20, 1 / 144]) {
      const s = new Spring(4, 0.42);
      let most = 0;
      for (let t = 0; t < 3; t += dt) most = Math.max(most, s.step(1, dt));
      expect(s.value).toBeCloseTo(1, 3);
      expect(most).toBeGreaterThan(1.05);
      expect(most).toBeLessThan(1.4);
    }
  });

  it("lag behind their base", () => {
    const skel = new Skel([{ name: "root", parent: -1, at: new Vector3() }, { name: "ear", parent: 0, at: new Vector3(0, 1, 0) }]);
    const trail = new Trail(skel, { bone: "ear", dir: [0, 1, 0], gain: 0.2 });
    for (let i = 0; i < 12; i++) {
      skel.reset();
      skel.move("root", i * 0.03, 0, 0);
      skel.update();
      trail.step(STEP, 0, 0);
    }
    // The base moves towards +x, so the tip leans to -x: a positive turn around z.
    expect(skel.bones[1]!.rotation.z).toBeGreaterThan(0.03);
  });
});
