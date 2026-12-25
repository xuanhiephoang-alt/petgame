import { readFileSync } from "node:fs";
import { Group, Matrix4, MeshBasicMaterial, MeshLambertMaterial, ShaderLib, UniformsUtils, Vector3, type Material, type SkinnedMesh, type WebGLProgramParametersWithUniforms } from "three";
import { ALPHA, BOSS, getSpecies, PIXELS_PER_UNIT } from "@petgame/shared";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CLIPS, CLIP_SECONDS, clipMotion } from "./clips.ts";
import { gaitOf } from "./gait.ts";
import { createPalRig, loadPalModels, restingMotion, type PalRig } from "./index.ts";
import type { PalEntry } from "./models.ts";
import type { PalMotion } from "./types.ts";

const FOLDER = new URL("../../../public/assets/models/pals/", import.meta.url);
const index = JSON.parse(readFileSync(new URL("index.json", FOLDER), "utf8")) as Record<string, PalEntry>;
const ids = Object.keys(index), STEP = 1 / 60;

/** Serves the model folder; `broken` maps a file to what comes back instead. */
function serve(broken: Record<string, () => Response> = {}): void {
  vi.stubGlobal("fetch", async (url: string) => {
    const file = url.slice(url.lastIndexOf("/") + 1);
    return broken[file]?.() ?? new Response(readFileSync(new URL(file, FOLDER)));
  });
}

const layers = (rig: PalRig): SkinnedMesh[] => {
  const out: SkinnedMesh[] = [];
  rig.root.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) out.push(o as SkinnedMesh);
  });
  return out;
};
const materialOf = (rig: PalRig, name: string): Material => layers(rig).find((m) => m.name === name)!.material as Material;
/** The uniforms a material hands to its shader. */
function uniforms(material: Material): WebGLProgramParametersWithUniforms["uniforms"] {
  const source = ShaderLib[material instanceof MeshBasicMaterial ? "basic" : material instanceof MeshLambertMaterial ? "lambert" : "standard"];
  const shader = { uniforms: UniformsUtils.clone(source.uniforms), vertexShader: source.vertexShader, fragmentShader: source.fragmentShader } as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, undefined as never);
  return shader.uniforms;
}
/** Everything that stands on the ground: feet, and the hands of frogs. */
const feet = (id: string): string[] => index[id]!.bones.filter((b) => /^(leg.*2|hand[LR])$/.test(b));
/** The upper end of the limb a foot or hand belongs to. */
const limbOf = (foot: string): string => foot.replace(/2$/, "1").replace("hand", "arm");
const walkers = ids.filter((id) => feet(id).length);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("loading", () => {
  it("replaces only the pal whose file is broken or missing", async () => {
    vi.resetModules();
    const fresh = await import("./index.ts");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    serve({ "emberpup.glb": () => new Response("not a model"), "voltmouse.glb": () => new Response("", { status: 404 }) });
    await expect(fresh.loadPalModels("http://test/")).resolves.toBeUndefined();
    expect(layers(fresh.createPalRig("bubbloon", 1))).not.toHaveLength(0);
    for (const id of ["emberpup", "voltmouse", "no-such-pal"]) expect(layers(fresh.createPalRig(id, 1)), id).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

describe("loading a broken list", () => {
  it.each(["null", "7", '"text"', "[null]", '{"emberpup":null}', "{", ""])("%s: never rejects, and uses stand-ins", async (body) => {
    vi.resetModules();
    const fresh = await import("./index.ts");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    serve({ "index.json": () => new Response(body) });
    await expect(fresh.loadPalModels("http://test/")).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
    expect(layers(fresh.createPalRig("emberpup", 1))).toHaveLength(0);
  });
});

describe("a pal from its model", () => {
  beforeAll(async () => {
    serve();
    await loadPalModels("http://test/");
  });

  it.each(ids)("%s: no part of the body sinks into the ground at any time in any movement", (id) => {
    const at = new Vector3(), low: string[] = [];
    for (const clip of CLIPS) {
      const rig = createPalRig(id, 1), motion = restingMotion();
      const body = layers(rig).find((m) => m.name === "clay")!;
      for (let i = 0; i < 40; i++) rig.animate(STEP, motion);
      let worst = 0, when = 0;
      for (let s = STEP, frame = 1; s <= CLIP_SECONDS[clip] + 1e-9; s += STEP, frame++) {
        rig.animate(STEP, clipMotion(clip, s, motion));
        // Every third frame is close enough and three times as fast.
        if (frame % 3) continue;
        rig.root.updateMatrixWorld(true);
        for (let i = 0; i < body.geometry.getAttribute("position").count; i++) {
          const y = body.getVertexPosition(i, at).applyMatrix4(body.matrixWorld).y;
          // Also true for NaN.
          if (!(y >= worst)) [worst, when] = [y, s];
        }
      }
      if (!(worst >= -0.03)) low.push(`${clip}: ${worst.toFixed(3)} at ${when.toFixed(2)} s`);
      rig.dispose();
    }
    expect(low).toEqual([]);
  }, 30_000);

  it.each(ids)("%s: does not sink either when one movement cuts into another", (id) => {
    const at = new Vector3(), low: string[] = [];
    const before: Record<string, Partial<PalMotion>> = { walking: { speed: 1.2 }, running: { speed: 2.6 }, asleep: { asleep: true }, dizzy: { dizzy: true } };
    const after: Record<string, Partial<PalMotion>> = { vanish: { action: "vanish" }, hurt: { action: "hurt" }, ko: { action: "ko" }, bite: { windup: "bite" } };
    for (const [was, first] of Object.entries(before)) for (const [then, second] of Object.entries(after)) for (const keep of [true, false]) {
      // Nobody winds up for a bite in his sleep.
      if (keep && was === "asleep" && then === "bite") continue;
      const rig = createPalRig(id, 1), motion = Object.assign(restingMotion(), first);
      const body = layers(rig).find((m) => m.name === "clay")!;
      for (let i = 0; i < 73; i++) rig.animate(STEP, motion);
      Object.assign(motion, keep ? {} : restingMotion(), second);
      let worst = 0;
      for (let n = 0; n <= 30; n++) {
        if (motion.action) motion.actionT = n / 30;
        else motion.windupAge = n * STEP;
        rig.animate(STEP, motion);
        if (n % 3) continue;
        rig.root.updateMatrixWorld(true);
        for (let i = 0; i < body.geometry.getAttribute("position").count; i++) {
          const y = body.getVertexPosition(i, at).applyMatrix4(body.matrixWorld).y;
          if (!(y >= worst)) worst = y;
        }
      }
      if (!(worst >= -0.03)) low.push(`${was}, then ${then}${keep ? " (both)" : ""}: ${worst.toFixed(3)}`);
      rig.dispose();
    }
    expect(low).toEqual([]);
  }, 60_000);

  /** Furthest any foot moves over the ground while it carries weight, in units. */
  function slide(id: string, height: number, speedAt: (seconds: number) => number, from: number, to: number): number {
    const rig = createPalRig(id, height), motion = restingMotion(), at = new Vector3();
    rig.animate(STEP, motion);
    rig.root.updateMatrixWorld(true);
    const bones = feet(id).map((f) => rig.root.getObjectByName(f)!), rest = bones.map((b) => b.getWorldPosition(at).y);
    const start: (number | undefined)[] = bones.map(() => undefined);
    let travelled = 0, worst = 0;
    for (let s = STEP; s <= to; s += STEP) {
      motion.speed = speedAt(s);
      rig.animate(STEP, motion);
      travelled += motion.speed * STEP;
      rig.root.updateMatrixWorld(true);
      bones.forEach((b, i) => {
        b.getWorldPosition(at);
        if (s < from || at.y - rest[i]! > 1e-3) start[i] = undefined;
        else worst = Math.max(worst, Math.abs(at.z + travelled - (start[i] ??= at.z + travelled)));
      });
    }
    rig.dispose();
    return worst;
  }
  /** Height and walking speed in the game; the boss is a boulderhorn drawn larger. */
  const real = (id: string): { height: number; speed: number } => {
    const species = getSpecies(id === "boss" ? "boulderhorn" : id);
    return { height: (species.size * 3.1) / 32 * (id === "boss" ? BOSS.displayScale : 1), speed: species.speed / PIXELS_PER_UNIT };
  };

  it.each(walkers)("%s: no foot slides at the speeds of the game", (id) => {
    const { height, speed } = real(id);
    for (const v of [speed, speed * 1.5, speed * 2]) expect(slide(id, height, () => v, 2, 5), `${v}`).toBeLessThan(0.02);
  });

  it.each(walkers)("%s: no foot slides when it walks slowly", (id) => {
    const { height, speed } = real(id);
    expect(slide(id, height, () => speed * 0.25, 2, 6)).toBeLessThan(0.02);
  });

  // Big and slow: they never reach a full walk, so every step they take is one of these. The speeds are those of a stroll, a walk and a chase.
  it.each([["the boss", "boss", 1], ["a boulderhorn pack leader", "boulderhorn", ALPHA.displayScale], ["a pebblet pack leader", "pebblet", ALPHA.displayScale], ["a coralcrab pack leader", "coralcrab", ALPHA.displayScale]] as const)(
    "%s: no foot slides", (_who, body, scale) => {
      const { height, speed } = real(body);
      for (const v of [0.4, 0.7, 1, 1.5, 2]) expect(slide(body, height * scale, () => speed * v, 2, 8), `${v}`).toBeLessThan(0.02);
    });

  it.each(walkers)("%s: no foot slides when it sets off, changes speed or stops", (id) => {
    const { height, speed } = real(id);
    // Stands, sets off at once, runs, strolls, stands.
    const change = (s: number): number => (s < 0.5 ? 0 : s < 1.7 ? speed : s < 3 ? speed * 2 : s < 4.3 ? speed * 0.35 : 0);
    expect(slide(id, height, change, 0, 6)).toBeLessThan(0.02);
    // And at every moment of the cycle at which it may stop and set off again.
    for (let stop = 1; stop < 1.6; stop += 0.05) expect(slide(id, height, (s) => (s < stop || s > stop + 0.2 ? speed : 0), 0, 3), `${stop}`).toBeLessThan(0.02);
  });

  it.each(walkers)("%s: puts its feet back in place after a halt, and lifts them for it", (id) => {
    const { height, speed } = real(id);
    for (let stop = 1; stop < 1.6; stop += 0.05) {
      const rig = createPalRig(id, height), motion = restingMotion(), at = new Vector3();
      rig.animate(STEP, motion);
      rig.root.updateMatrixWorld(true);
      const bones = feet(id).map((f) => rig.root.getObjectByName(f)!), rest = bones.map((b) => b.getWorldPosition(new Vector3()));
      for (let s = 0; s < stop + 0.7; s += STEP) {
        motion.speed = s < stop ? speed : 0;
        rig.animate(STEP, motion);
      }
      rig.root.updateMatrixWorld(true);
      bones.forEach((b, i) => expect(b.getWorldPosition(at).distanceTo(rest[i]!), `${b.name} ${stop}`).toBeLessThan(0.02));
      rig.dispose();
    }
  });

  it.each(walkers)("%s: legs keep their length through long frames, jumps of place and being pushed back", (id) => {
    const { height, speed } = real(id), at = new Vector3(), hip = new Vector3();
    /** Longest any leg gets, relative to standing, when `frame` says how each frame differs from walking. */
    const longest = (frame: (i: number) => { dt?: number; speed?: number }): number => {
      const rig = createPalRig(id, height), motion = restingMotion();
      rig.animate(STEP, motion);
      const legs = feet(id).map((f) => [rig.root.getObjectByName(f)!, rig.root.getObjectByName(limbOf(f))!] as const);
      const length = (): number[] => {
        rig.root.updateMatrixWorld(true);
        return legs.map(([foot, top]) => foot.getWorldPosition(at).distanceTo(top.getWorldPosition(hip)));
      };
      const rest = length();
      let most = 0;
      for (let i = 0; i < 600; i++) {
        const now = frame(i);
        motion.speed = now.speed ?? speed;
        rig.animate(now.dt ?? STEP, motion);
        length().forEach((l, k) => (most = Math.max(most, Number.isNaN(l) ? Infinity : l / rest[k]!)));
      }
      rig.dispose();
      return most;
    };
    // An ordinary run is the yardstick: nothing else may stretch a leg much further.
    const limit = 1.5 * Math.max(longest(() => ({})), longest(() => ({ speed: speed * 2 })));
    const odd = (i: number): boolean => i >= 60 && i % 23 === 0;
    const cases = {
      "a frame of 0.25 s": longest((i) => (odd(i) ? { dt: 0.25 } : {})),
      "back to the tab after 30 s": longest((i) => (odd(i) ? { dt: 30 } : {})),
      "a jump of 50 units, as speed": longest((i) => (odd(i) ? { speed: 3000 } : {})),
      "pushed back": longest((i) => (i % 60 > 45 ? { speed: -6 } : {})),
    };
    expect(Object.entries(cases).filter(([, most]) => most > limit).map(([name, most]) => `${name}: ${most.toFixed(1)}x, limit ${limit.toFixed(1)}x`)).toEqual([]);
  });

  /** Runs `frames` frames and gives the longest leg relative to standing, and how far feet slid on the ground. */
  function ordeal(id: string, height: number, frames: number, frame: (i: number) => { dt: number; speed: number }): { longest: number; slid: number } {
    const rig = createPalRig(id, height), motion = restingMotion(), at = new Vector3(), hip = new Vector3();
    rig.animate(STEP, motion);
    rig.root.updateMatrixWorld(true);
    const legs = feet(id).map((f) => [rig.root.getObjectByName(f)!, rig.root.getObjectByName(limbOf(f))!] as const);
    const rest = legs.map(([foot, top]) => ({ y: foot.getWorldPosition(at).y, length: at.distanceTo(top.getWorldPosition(hip)) }));
    const start: (number | undefined)[] = legs.map(() => undefined);
    let longest = 0, slid = 0, travelled = 0;
    for (let i = 0; i < frames; i++) {
      const { dt, speed } = frame(i);
      motion.speed = speed;
      rig.animate(dt, motion);
      rig.root.updateMatrixWorld(true);
      travelled += speed * dt;
      // In frames longer than a quarter of its stride there is no step left to follow: the feet are put where they belong instead.
      const lost = Math.abs(speed * dt) > 0.25 * gaitOf(id, index[id]!.plan).walk * height;
      legs.forEach(([foot, top], k) => {
        const length = foot.getWorldPosition(at).distanceTo(top.getWorldPosition(hip)) / rest[k]!.length;
        longest = Math.max(longest, Number.isNaN(length) ? Infinity : length);
        if (lost || at.y - rest[k]!.y > 1e-3 * height) start[k] = undefined;
        else slid = Math.max(slid, Math.abs(at.z + travelled - (start[k] ??= at.z + travelled)));
      });
    }
    rig.dispose();
    return { longest, slid };
  }

  it.each(walkers.flatMap((id) => [[id, 1], [id, ALPHA.displayScale], [id, BOSS.displayScale]] as const))("%s, %f times its size: nothing that can happen in a frame stretches a leg", (id, scale) => {
    const { height: h, speed } = real(id), height = h * scale;
    // The yardstick is an ordinary run at full stretch.
    const plain = ordeal(id, height, 400, () => ({ dt: STEP, speed: 4 * height })).longest;
    // The long frame comes in every frame, often, or rarely.
    for (const dt of [0.1, 0.25, 1, 30]) for (const every of [1, 7, 23]) for (const v of [0, speed, speed * 2, -speed]) {
      expect(ordeal(id, height, 200, (i) => ({ dt: i % every ? STEP : dt, speed: v })).longest, `${dt} s every ${every}, speed ${v}`).toBeLessThan(plain * 1.2);
    }
    for (const jump of [0.3, 1, 3, 50, -1, -50]) for (const then of [0, speed, -speed]) {
      expect(ordeal(id, height, 200, (i) => ({ dt: STEP, speed: i % 23 ? then : jump / STEP })).longest, `jump ${jump}, then ${then}`).toBeLessThan(plain * 1.2);
    }
  });

  it.each(walkers)("%s: pushed back it steps backwards, without sliding or stretching", (id) => {
    const { height, speed } = real(id);
    // The yardstick is an ordinary run at full stretch.
    const plain = ordeal(id, height, 400, () => ({ dt: STEP, speed: 4 * height })).longest;
    for (const push of [-0.5, -2, -6, -12]) for (const then of [0, speed]) {
      const { longest, slid } = ordeal(id, height, 300, (i) => ({ dt: STEP, speed: i % 60 > 47 ? push : then }));
      // Turned round in the middle of a step, a foot may be a finger's breadth further out than in a run.
      expect(longest, `${push}, then ${then}`).toBeLessThan(plain * 1.35);
      expect(slid, `${push}, then ${then}`).toBeLessThan(0.02);
    }
  });

  it("forgets a wind-up that was interrupted or came to nothing", () => {
    /** How far the front of the body comes down from being raised, as it does only in a slam. */
    const headAfter = (between: (rig: PalRig, motion: ReturnType<typeof restingMotion>) => void): number => {
      const rig = createPalRig("emberpup", 1), motion = restingMotion(), at = new Vector3();
      const run = (seconds: number): void => {
        for (let s = 0; s < seconds; s += STEP) rig.animate(STEP, motion);
      };
      run(0.5);
      motion.windup = "stomp";
      run(0.6);
      motion.windup = "";
      between(rig, motion);
      motion.action = "attack";
      motion.actionT = 0.05;
      rig.animate(STEP, motion);
      rig.root.updateMatrixWorld(true);
      const foot = rig.root.getObjectByName("legFL2")!.getWorldPosition(at).y;
      rig.dispose();
      return foot;
    };
    const wait = (rig: PalRig, motion: ReturnType<typeof restingMotion>, seconds: number, change: object, back: object): void => {
      Object.assign(motion, change);
      for (let s = 0; s < seconds; s += STEP) rig.animate(STEP, motion);
      Object.assign(motion, back);
      for (let s = 0; s < 0.3; s += STEP) rig.animate(STEP, motion);
    };
    // Straight after the wind-up it is a slam: front paws still in the air.
    expect(headAfter(() => {})).toBeGreaterThan(0.2);
    for (const [change, back] of [[{ dizzy: true }, { dizzy: false }], [{ asleep: true }, { asleep: false }], [{ action: "hurt", actionT: 0.2 }, { action: "", actionT: 0 }], [{}, {}]]) {
      expect(headAfter((rig, motion) => wait(rig, motion, 0.3, change!, back!)), JSON.stringify(change)).toBeLessThan(0.15);
    }
  });

  it.each([["dizzy", { dizzy: true }, { dizzy: false }], ["asleep", { asleep: true }, { asleep: false }]] as const)("forgets a wind-up at once when it is made %s, however short", (_what, change, back) => {
    /** Height of a front paw at the start of an attack 0.2 s after the wind-up: raised only when it is still the slam. */
    const paw = (interrupted: boolean): number => {
      const rig = createPalRig("emberpup", 1), motion = restingMotion(), run = (seconds: number): void => {
        for (let s = 0; s < seconds; s += STEP) rig.animate(STEP, motion);
      };
      motion.windup = "stomp";
      run(0.6);
      motion.windup = "";
      if (interrupted) Object.assign(motion, change);
      run(0.1);
      Object.assign(motion, back);
      run(0.1);
      Object.assign(motion, { action: "attack", actionT: 0.05 });
      rig.animate(STEP, motion);
      rig.root.updateMatrixWorld(true);
      const y = rig.root.getObjectByName("legFL2")!.getWorldPosition(new Vector3()).y;
      rig.dispose();
      return y;
    };
    // Well within the half second after which it would be forgotten anyway.
    expect(paw(false)).toBeGreaterThan(0.2);
    expect(paw(true)).toBeLessThan(0.15);
  });

  it("gets over numbers that are none", () => {
    for (const id of ids) for (const bad of [{ speed: NaN }, { speed: Infinity }, { speed: -Infinity }, { turn: NaN }, { look: { x: NaN, y: Infinity } }, { air: NaN }]) {
      const rig = createPalRig(id, 1.4), other = createPalRig(id, 1.4), motion = restingMotion(), at = new Vector3(), to = new Vector3();
      const broken = { ...restingMotion(), ...bad };
      rig.animate(STEP, broken);
      other.animate(STEP, motion);
      motion.speed = 1.5;
      for (let i = 0; i < 90; i++) for (const r of [rig, other]) r.animate(STEP, motion);
      for (const r of [rig, other]) r.root.updateMatrixWorld(true);
      // Walks on exactly like one that never saw them.
      for (const name of index[id]!.bones) {
        rig.root.getObjectByName(name)!.getWorldPosition(at);
        expect(at.distanceTo(other.root.getObjectByName(name)!.getWorldPosition(to)), `${id} ${JSON.stringify(bad)} ${name}`).toBeLessThan(0.05);
      }
      rig.dispose();
      other.dispose();
    }
  });

  it("gets over a frame or an action whose length is no number", () => {
    for (const id of ids) for (const [dt, bad] of [[NaN, {}], [Infinity, {}], [-1, {}], [STEP, { action: "hurt", actionT: NaN }], [STEP, { windup: "bite", windupAge: NaN }], [STEP, { action: "ko", actionT: Infinity }]] as [number, Partial<PalMotion>][]) {
      const rig = createPalRig(id, 1.4), other = createPalRig(id, 1.4), motion = restingMotion(), at = new Vector3(), to = new Vector3();
      const clean = { ...restingMotion(), ...bad, actionT: 0, windupAge: 0 };
      rig.animate(dt, { ...restingMotion(), ...bad });
      other.animate(dt === STEP ? STEP : 0, clean);
      for (let i = 0; i < 150; i++) for (const r of [rig, other]) r.animate(STEP, motion);
      for (const r of [rig, other]) r.root.updateMatrixWorld(true);
      for (const name of index[id]!.bones) {
        rig.root.getObjectByName(name)!.getWorldPosition(at);
        expect(at.distanceTo(other.root.getObjectByName(name)!.getWorldPosition(to)), `${id} ${dt} ${JSON.stringify(bad)} ${name}`).toBeLessThan(0.05);
      }
      for (const part of ["clay", "eyes"]) for (const [name, u] of Object.entries(uniforms(materialOf(rig, part)))) {
        if (typeof u.value === "number") expect(u.value, `${id} ${part} ${name}`).not.toBeNaN();
      }
      rig.dispose();
      other.dispose();
    }
  });

  it("loses its shadow while it is hardly visible, unless it had none", () => {
    const rig = createPalRig("emberpup", 1), clay = layers(rig).find((m) => m.name === "clay")!;
    rig.setOpacity(0.4);
    expect(clay.castShadow).toBe(false);
    rig.setOpacity(1);
    expect(clay.castShadow).toBe(true);
    rig.setCastShadow(false);
    rig.setOpacity(0.4);
    rig.setOpacity(1);
    expect(clay.castShadow).toBe(false);
  });

  it("frees its own materials and bones, not the shape it shares with its kind", () => {
    for (const id of ids) {
      const rig = createPalRig(id, 1), other = createPalRig(id, 1), scene = new Group();
      scene.add(rig.root);
      const freed = { material: 0, geometry: 0 }, meshes = layers(rig);
      const bones = vi.spyOn(meshes[0]!.skeleton, "dispose");
      for (const m of meshes) {
        (m.material as Material).addEventListener("dispose", () => freed.material++);
        m.geometry.addEventListener("dispose", () => freed.geometry++);
        expect(layers(other).find((o) => o.name === m.name)!.geometry).toBe(m.geometry);
        expect(layers(other).find((o) => o.name === m.name)!.material).not.toBe(m.material);
      }
      rig.dispose();
      expect(freed).toEqual({ material: meshes.length, geometry: 0 });
      expect(bones).toHaveBeenCalledOnce();
      expect(scene.children).toHaveLength(0);
    }
  });

  it("flashes and fades alone", () => {
    const a = createPalRig("emberpup", 1), b = createPalRig("emberpup", 1);
    a.setOpacity(0.4);
    a.animate(STEP, { ...restingMotion(), flash: 1, flashColor: 0xff0000 });
    b.animate(STEP, restingMotion());
    for (const name of ["clay", "eyes", "glow"]) {
      const [one, two] = [uniforms(materialOf(a, name)), uniforms(materialOf(b, name))];
      expect([one.uFade!.value, two.uFade!.value], name).toEqual([0.4, 1]);
      expect(one.uFlash!.value, name).toBeGreaterThan(0.5);
      expect(two.uFlash!.value, name).toBe(0);
    }
  });

  it("keeps the lights on its feelers out of the ground when it is beaten in full flight", () => {
    const v = new Vector3();
    for (const speed of [0, 1.5, 3, 5]) {
      const rig = createPalRig("mothlume", 1), motion = { ...restingMotion(), speed }, glow = layers(rig).find((o) => o.name === "glow")!;
      for (let i = 0; i < 90; i++) rig.animate(STEP, motion);
      for (let s = STEP; s <= CLIP_SECONDS.ko; s += STEP) {
        rig.animate(STEP, Object.assign(clipMotion("ko", s, motion), { speed }));
        rig.root.updateMatrixWorld(true);
        for (let i = 0; i < glow.geometry.getAttribute("position").count; i++) expect(glow.getVertexPosition(i, v).y, `${speed} at ${s.toFixed(2)} s`).toBeGreaterThan(0);
      }
      rig.dispose();
    }
  });

  it("bends its skin without tearing it: no edge of the body is pulled long in any movement", () => {
    const a = new Vector3(), b = new Vector3(), m = new Matrix4();
    for (const id of ids) for (const lod of [0, 1] as const) {
      const rig = createPalRig(id, 1);
      rig.setLod(lod);
      const mesh = layers(rig).find((o) => o.name === "clay")!, g = mesh.geometry, at = g.getAttribute("position"), joints = g.getAttribute("skinIndex"), weights = g.getAttribute("skinWeight"), { bones, boneInverses } = mesh.skeleton;
      // Every edge once, with its length in the standing pose.
      const edges = new Map<number, number>(), index = g.index!;
      for (let t = 0; t < index.count; t += 3) for (let c = 0; c < 3; c++) {
        const i = index.getX(t + c), j = index.getX(t + ((c + 1) % 3));
        if (i < j) edges.set(i * at.count + j, a.fromBufferAttribute(at, i).distanceTo(b.fromBufferAttribute(at, j)));
      }
      const posed = new Float32Array(at.count * 3), frames = bones.map(() => new Matrix4());
      for (const clip of CLIPS) {
        rig.animate(1, restingMotion());
        let worst = 0, when = 0;
        for (let i = 1, steps = Math.ceil(CLIP_SECONDS[clip] / STEP); i <= steps; i++) {
          rig.animate(STEP, clipMotion(clip, i * STEP));
          // Shrinking away and popping up change the size of everything.
          if (i % 4 || clip === "vanish" || clip === "pop") continue;
          rig.root.updateMatrixWorld(true);
          bones.forEach((o, k) => frames[k]!.multiplyMatrices(o.matrixWorld, boneInverses[k]!));
          for (let v = 0; v < at.count; v++) {
            m.elements.fill(0);
            for (let k = 0; k < 4; k++) {
              const w = weights.getComponent(v, k), e = frames[joints.getComponent(v, k)]!.elements;
              if (w > 0) for (let n = 0; n < 16; n++) m.elements[n]! += e[n]! * w;
            }
            a.fromBufferAttribute(at, v).applyMatrix4(m).toArray(posed, v * 3);
          }
          for (const [key, rest] of edges) {
            const p = Math.floor(key / at.count) * 3, q = (key % at.count) * 3, longer = Math.hypot(posed[p]! - posed[q]!, posed[p + 1]! - posed[q + 1]!, posed[p + 2]! - posed[q + 2]!) - rest;
            if (longer > worst) {
              worst = longer;
              when = i * STEP;
            }
          }
        }
        expect(worst, `${id} lod${lod} ${clip} at ${when.toFixed(2)} s`).toBeLessThan(0.2);
      }
      rig.dispose();
    }
  }, 60_000);

  it("casts the shadow of its body only, and swaps every layer with the level of detail", () => {
    for (const id of ids) {
      const rig = createPalRig(id, 1), meshes = layers(rig), casting = (): string[] => meshes.filter((m) => m.castShadow).map((m) => m.name);
      expect(casting(), id).toEqual(["clay"]);
      rig.setCastShadow(false);
      expect(casting(), id).toEqual([]);
      rig.setCastShadow(true);
      expect(casting(), id).toEqual(["clay"]);
      const count = (): number => meshes.reduce((n, m) => n + m.geometry.index!.count / 3, 0);
      expect(count(), id).toBe(index[id]!.tris[0]);
      rig.setLod(1);
      expect(count(), id).toBe(index[id]!.tris[1]);
      rig.setLod(0);
      expect(count(), id).toBe(index[id]!.tris[0]);
    }
  });

  it("blinks now and then, and keeps its eyes shut asleep", () => {
    for (const id of ids) {
      const rig = createPalRig(id, 1), closed = uniforms(materialOf(rig, "eyes")).uClosed!, motion = restingMotion();
      let blinks = 0, was = 0, open = 0;
      for (let i = 0; i < 20 * 60; i++) {
        rig.animate(STEP, motion);
        if (closed.value > 0.7 && was <= 0.7) blinks++;
        if (closed.value === 0) open++;
        was = closed.value;
      }
      expect(blinks, id).toBeGreaterThanOrEqual(3);
      expect(blinks, id).toBeLessThanOrEqual(12);
      expect(open / 1200, id).toBeGreaterThan(0.9);
      motion.asleep = true;
      for (let i = 0; i < 180; i++) rig.animate(STEP, motion);
      expect(closed.value, id).toBeGreaterThan(0.97);
    }
  });

  it("survives a standstill and very long frames", () => {
    for (const id of ids) for (const dt of [0, 1e-6, 1, 5]) {
      const rig = createPalRig(id, 1.3);
      for (const clip of CLIPS) for (const t of [0, 0.5, 1]) rig.animate(dt, clipMotion(clip, t * CLIP_SECONDS[clip]));
      rig.root.updateMatrixWorld(true);
      rig.root.traverse((o) => expect(o.matrixWorld.elements.every(Number.isFinite), `${id} ${dt}`).toBe(true));
    }
  });
});

describe("the stand-in", () => {
  it("plays every movement without a broken number and without sinking", () => {
    for (const clip of CLIPS) {
      const rig = createPalRig("no-such-pal", 1.4), motion = restingMotion();
      for (let s = STEP; s <= CLIP_SECONDS[clip]; s += STEP) {
        rig.animate(STEP, clipMotion(clip, s, motion));
        rig.root.updateMatrixWorld(true);
        rig.root.traverse((o) => expect(o.matrixWorld.elements.every(Number.isFinite), clip).toBe(true));
        expect(rig.root.children[0]!.position.y, clip).toBeGreaterThanOrEqual(0);
      }
      rig.dispose();
    }
  });
});
