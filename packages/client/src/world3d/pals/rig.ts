import { Color, Group, Matrix4, Skeleton, SkinnedMesh, Sphere, Vector3, type Material, type Mesh } from "three";
import { clayMaterial, eyeMaterial, glassMaterial, glowMaterial, look, setFade, type EyeState } from "../look/index.ts";
import { addFlash, addWarmth, makeFlash, type Flash } from "./flash.ts";
import { gaitOf, HOMING, type Foot } from "./gait.ts";
import { lowestOf } from "./hull.ts";
import type { LayerName, PalModel } from "./models.ts";
import { biped } from "./motion/biped.ts";
import { crab } from "./motion/crab.ts";
import { float } from "./motion/float.ts";
import { flyer } from "./motion/flyer.ts";
import { frog } from "./motion/frog.ts";
import { lizard } from "./motion/lizard.ts";
import { quad } from "./motion/quad.ts";
import { clamp01, newState, smooth, type Plan, type PoseState } from "./motion/state.ts";
import { Skel } from "./skel.ts";
import { Trail, type TrailSpec } from "./spring.ts";
import { dizzyStars } from "./stars.ts";
import type { PalMotion, PalRig } from "./types.ts";

const PLANS: Record<string, Plan> = { quad, biped, float, lizard, frog, crab, flyer };
const FLOATS = new Set(["float", "flyer"]);

/** Loose ends of each plan. Ears that hang down, stand up, tails that point back: the rest direction tells them apart. */
const TRAILS: Record<string, TrailSpec[]> = {
  quad: [
    { bone: "earL", dir: [0.45, -0.9, 0], gain: 0.34, frequency: 3.4, damping: 0.36 },
    { bone: "earR", dir: [-0.45, -0.9, 0], gain: 0.34, frequency: 3.4, damping: 0.36 },
    { bone: "top1", dir: [0, 1, 0], gain: 0.12, frequency: 4.2 }, { bone: "top2", dir: [0, 1, 0], gain: 0.2, frequency: 3.6 },
    { bone: "tail1", dir: [0, 0.4, -0.9], gain: 0.1, frequency: 4 }, { bone: "tail2", dir: [0, 0.9, -0.4], gain: 0.12, frequency: 3.6 },
    { bone: "tail3", dir: [0, 1, 0], gain: 0.2, frequency: 3.2 },
  ],
  biped: [
    { bone: "earL", dir: [0.7, 0.7, 0], gain: 0.13, frequency: 5, damping: 0.35 }, { bone: "earR", dir: [-0.7, 0.7, 0], gain: 0.13, frequency: 5, damping: 0.35 },
    { bone: "top1", dir: [0, 1, 0], gain: 0.14, frequency: 5 }, { bone: "top2", dir: [0, 1, 0], gain: 0.2, frequency: 4.5 },
    { bone: "armL", dir: [0.4, -0.9, 0], gain: 0.1, frequency: 5 }, { bone: "armR", dir: [-0.4, -0.9, 0], gain: 0.1, frequency: 5 },
    { bone: "tail1", dir: [0, 0, -1], gain: 0.09, frequency: 3.4 }, { bone: "tail2", dir: [0, 0.2, -1], gain: 0.1, frequency: 3.2 },
    { bone: "tail3", dir: [0, 0.6, -0.8], gain: 0.12, frequency: 3 }, { bone: "tail4", dir: [0, 1, -0.3], gain: 0.14, frequency: 3 },
  ],
  lizard: [
    { bone: "tail2", dir: [-0.6, 0.2, -0.7], gain: 0.05, frequency: 3.4 }, { bone: "tail3", dir: [-0.3, 0.9, 0], gain: 0.07, frequency: 3.2 },
    { bone: "tail4", dir: [0, 1, 0.3], gain: 0.09, frequency: 3 }, { bone: "tail5", dir: [-0.5, 0.8, 0], gain: 0.11, frequency: 3 },
  ],
  crab: [
    { bone: "stalkL", dir: [0.2, 1, 0], gain: 0.1, frequency: 5 }, { bone: "stalkR", dir: [-0.2, 1, 0], gain: 0.1, frequency: 5 },
    { bone: "clawL1", dir: [0.9, 0.5, 0], gain: 0.06, frequency: 4.4 }, { bone: "clawR1", dir: [-0.9, 0.5, 0], gain: 0.06, frequency: 4.4 },
    { bone: "top1", dir: [0, 1, 0], gain: 0.04, frequency: 5 },
  ],
  flyer: [
    { bone: "antL1", dir: [0.4, 0.9, 0], gain: 0.16, frequency: 3.6 }, { bone: "antR1", dir: [-0.4, 0.9, 0], gain: 0.16, frequency: 3.6 },
    { bone: "antL2", dir: [0.9, 0.2, 0.3], gain: 0.2, frequency: 3 }, { bone: "antR2", dir: [-0.9, 0.2, 0.3], gain: 0.2, frequency: 3 },
    { bone: "armL", dir: [-0.3, -0.8, 0.4], gain: 0.12, frequency: 4 }, { bone: "armR", dir: [0.3, -0.8, 0.4], gain: 0.12, frequency: 4 },
    { bone: "legL", dir: [0, -1, 0], gain: 0.2, frequency: 3.4 }, { bone: "legR", dir: [0, -1, 0], gain: 0.2, frequency: 3.4 },
  ],
  frog: [
    { bone: "collar", dir: [0, 0, 1], gain: 0.05, frequency: 4.2 },
    { bone: "top1", dir: [0, 1, 0], gain: 0.05, frequency: 4.6 }, { bone: "top2", dir: [0, 1, 0], gain: 0.09, frequency: 4 },
  ],
  float: [
    { bone: "top1", dir: [0, 1, 0], gain: 0.22, frequency: 3.4, damping: 0.35 }, { bone: "top2", dir: [0, 1, 0], gain: 0.28, frequency: 3, damping: 0.35 },
    { bone: "tail1", dir: [0, -0.4, -0.9], gain: 0.14, frequency: 3.4 }, { bone: "tail2", dir: [0, -0.4, -0.9], gain: 0.2, frequency: 3 },
    { bone: "finL", dir: [1, 0, 0], gain: 0.16, frequency: 4 }, { bone: "finR", dir: [-1, 0, 0], gain: 0.16, frequency: 4 },
  ],
};

/** Everything a pal can do stays within this of its middle, so the skinned bounds need no recomputing. */
const BOUNDS = new Sphere(new Vector3(0, 0.55, 0), 1.35);

/** An attack this long (seconds) after its wind-up no longer belongs to it. */
const FORGET = 0.5;
/** The number itself, or 0 when it is missing or no number at all. */
const sane = (v: number | undefined): number => (Number.isFinite(v) ? v! : 0);
const away = (f: Foot): boolean => !f.home;

let made = 0;
/** Repeatable "random" number for a pal's n-th decision. */
const chance = (seed: number, n: number): number => {
  const v = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Shine and glow of the clay come with each vertex (uv), so a wet nose needs no material of its own. */
const clayOf = (flash: Flash): Material => clayMaterial({
  key: "pal", fade: "uniform",
  extend: (shader) => {
    shader.vertexShader = `varying vec2 vSurface;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurface = uv;");
    shader.fragmentShader = `varying vec2 vSurface;\n${shader.fragmentShader}`
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.22, clamp(vSurface.x, 0.0, 1.0));")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * max(vSurface.y, 0.0);");
    addWarmth(shader);
    addFlash(shader, flash);
  },
});

/**
 * Flames and orbs. In a flame `uv.x` is the height within it, 0..1, the
 * normal points away from its axis and `uv.y` is how far away that is, in flame
 * widths: enough to draw a hot heart that is a clean drop from every side,
 * however few triangles the flame has.
 * An orb has -1 there and real normals, and is lit softly from inside.
 */
const glowOf = (flash: Flash): Material => glowMaterial({
  key: "pal", fade: "uniform",
  extend: (shader) => {
    shader.uniforms.uTime = look.time;
    shader.vertexShader = `varying vec3 vGlowNormal, vGlowView, vAxis;\nvarying float vHeat;\n${shader.vertexShader}`
      .replace("#include <project_vertex>", /* glsl */ `
        // Three.js works out objectNormal for every skinned basic material.
        vGlowNormal = normalMatrix * objectNormal;
        vHeat = uv.x;
        vAxis = vGlowNormal * uv.y * 2.0;
        #include <project_vertex>
        vGlowView = -mvPosition.xyz;`);
    shader.fragmentShader = `uniform float uTime;\nvarying vec3 vGlowNormal, vGlowView, vAxis;\nvarying float vHeat;\n${shader.fragmentShader}`
      .replace("#include <opaque_fragment>", /* glsl */ `
        vec3 glowUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), glowEye = normalize(vGlowView);
        if (vHeat < -0.5) {
          vec3 orbN = normalize(vGlowNormal);
          float orbFacing = saturate(dot(orbN, glowEye));
          outgoingLight *= 0.72 + 0.42 * orbFacing + 0.16 * dot(orbN, glowUp);
          float orbShine = 1.0 - smoothstep(0.28, 0.36, length(orbN.xy - vec2(-0.36, 0.42)));
          outgoingLight = mix(outgoingLight, vec3(0.92, 1.0, 0.97), orbShine * 0.75);
        } else {
          // How far to the left or right of the flame's axis this point is on screen, in flame radii.
          vec3 across = cross(glowUp, glowEye);
          float off = dot(vAxis, across) / max(length(across), 0.05);
          // The hot heart: a drop, round below, drawn out to a point that sways as it burns.
          float u = clamp((vHeat - 0.04) / 0.72, 0.0, 1.0);
          off += u * u * (0.16 * sin(uTime * 5.0 + vHeat * 5.0) + 0.05 * sin(uTime * 11.0 + vHeat * 13.0));
          float drop = 1.62 * sqrt(u) * pow(1.0 - u, 1.15);
          float heart = 0.70 * drop - abs(off), edge = fwidth(heart) + 0.02;
          vec3 hot = mix(vec3(1.18, 0.86, 0.22), vec3(1.12, 0.66, 0.10), smoothstep(0.15, 0.7, vHeat));
          outgoingLight *= 1.04 - 0.10 * abs(off);
          outgoingLight = mix(outgoingLight, hot, smoothstep(-edge, edge, heart) * step(0.001, u) * step(u, 0.999));
          float core = 0.38 * drop * (1.0 - smoothstep(0.25, 0.75, u)) - abs(off);
          outgoingLight = mix(outgoingLight, vec3(1.25, 1.08, 0.60), 0.75 * smoothstep(-0.02, 0.16, core));
        }
        #include <opaque_fragment>`);
    addFlash(shader, flash, false);
  },
});

/** One pal on screen, from its shared model. */
export function modelRig(id: string, model: PalModel, height: number): PalRig {
  const { entry, joints } = model;
  const root = new Group();
  root.name = id;
  const body = new Group();
  body.scale.setScalar(height);
  root.add(body);

  const skel = new Skel(joints);
  body.add(skel.bones[0]!);
  const inverses = joints.map((j) => new Matrix4().makeTranslation(-j.at.x, -j.at.y, -j.at.z));
  const skeleton = new Skeleton(skel.bones, inverses);

  const flash = makeFlash();
  let eyes: EyeState | undefined;
  const make: Record<LayerName, () => Material> = {
    clay: () => clayOf(flash),
    glow: () => glowOf(flash),
    glass: () => glassMaterial({ key: "pal", fade: "uniform" }),
    eyes: () => {
      const e = eyeMaterial(entry.eye, "uniform", (shader) => {
        addWarmth(shader);
        addFlash(shader, flash);
      }, "-pal");
      eyes = e.state;
      return e.material;
    },
  };
  const meshes: { name: LayerName; mesh: SkinnedMesh; levels: PalModel["layers"][LayerName] }[] = [];
  for (const name of Object.keys(model.layers) as LayerName[]) {
    const levels = model.layers[name]!;
    const mesh = new SkinnedMesh(levels[0], make[name]());
    mesh.name = name;
    mesh.bind(skeleton, new Matrix4());
    mesh.boundingSphere = BOUNDS;
    // Flames and orbs give light: a shadow of theirs on their own body looks like dirt.
    mesh.castShadow = name === "clay";
    mesh.receiveShadow = name === "clay" || name === "eyes";
    if (name === "glass") mesh.renderOrder = 1;
    body.add(mesh);
    meshes.push({ name, mesh, levels });
  }

  const plan = PLANS[entry.plan] ?? quad, floats = FLOATS.has(entry.plan);
  const gait = gaitOf(id, entry.plan), s: PoseState = newState(gait);
  const hull = model.hull;
  const trails = (TRAILS[entry.plan] ?? []).map((t) => new Trail(skel, t));
  const crown = skel.find("head") >= 0 ? skel.find("head") : skel.find("hips");
  let stars: Mesh | undefined;
  const seed = ++made % 97, warm = new Color();
  let blinkAt = 1.2 + chance(seed, 0) * 2.5, blinks = 0, glanceAt = 2, glances = 0, gazeX = 0, gazeY = 0, closed = 0, before: PalMotion["windup"] = "", beforeAge = 0, lastAct = "";

  /** Eases a value towards a target; `rate` per second. */
  const ease = (now: number, target: number, rate: number, dt: number): number => now + (target - now) * (1 - Math.exp(-rate * dt));

  function face(dt: number, m: PalMotion): void {
    if (!eyes) return;
    // Blinks: 0.14 s, sometimes twice in a row.
    let lid = 0;
    if (s.time > blinkAt) {
      const t = (s.time - blinkAt) / 0.14;
      lid = t < 1 ? Math.sin(Math.PI * t) : 0;
      if (t >= 1) {
        blinks++;
        blinkAt = s.time + (chance(seed, blinks) < 0.18 ? 0.09 : 2.5 + chance(seed, blinks + 50) * 3.5);
      }
    }
    if (s.time > glanceAt) {
      glances++;
      glanceAt = s.time + 1.1 + chance(seed, glances + 200) * 2.6;
      const still = chance(seed, glances + 300) < 0.45;
      gazeX = still ? 0 : (chance(seed, glances + 400) - 0.5) * 0.2;
      gazeY = still ? 0 : (chance(seed, glances + 500) - 0.4) * 0.1;
    }
    const busy = m.windup || m.action ? 0 : 1;
    const x = m.look ? Math.max(-0.14, Math.min(0.14, m.look.x * 0.25)) : gazeX * busy, y = m.look ? Math.max(-0.1, Math.min(0.1, m.look.y * 0.2)) : gazeY * busy;
    const around = s.dizzy * 0.12;
    eyes.gaze.value.set(ease(eyes.gaze.value.x, x + around * Math.cos(s.time * 7), 18, dt), ease(eyes.gaze.value.y, y + around * Math.sin(s.time * 7), 18, dt));
    const joy = m.action === "throw" ? 1 : 0;
    const shut = Math.max(s.sleep, m.action === "ko" ? smooth(0.1, 0.5, s.t) : 0, joy ? smooth(0, 0.15, s.t) * (1 - smooth(0.85, 1, s.t)) : 0, m.action === "hurt" ? 1 - smooth(0.6, 1, s.t) : 0);
    closed = Math.max(shut, s.dizzy * 0.46, 0.3 * s.windup, 0.24 * s.stomp, lid);
    eyes.closed.value = closed;
    eyes.mood.value = s.dizzy - s.windup - s.stomp;
    eyes.happy.value = joy || m.action === "hurt" ? 1 : 0;
  }

  let shadow = true, alphaNow = 1;
  /** The body throws the shadow; not one that is fading away, or its shadow would outlast it. */
  const setShadow = (): void => {
    for (const { mesh, name } of meshes) mesh.castShadow = shadow && alphaNow > 0.5 && name === "clay";
  };

  return {
    root, height, radius: entry.radius * height, flies: floats,
    animate(step: number, m: PalMotion): void {
      // A number gone wrong upstream must not stay in the springs and phases for good.
      const dt = Math.max(0, sane(step));
      s.time += dt;
      // Negative when it is pushed back: then it steps backwards.
      const speed = sane(m.speed) / height, pace = Math.abs(speed);
      s.walk = ease(s.walk, clamp01(pace / (gait.walkSpeed * 0.6)), 12, dt);
      s.run = ease(s.run, smooth(gait.walkSpeed * 1.3, gait.runSpeed, pace), 8, dt);
      s.stride = (gait.walk + (gait.run - gait.walk) * s.run) * (0.55 + 0.45 * clamp01(pace / gait.walkSpeed));
      s.duty = gait.duty + (gait.runDuty - gait.duty) * s.run;
      // By distance, not by time. Standing still, the cycle runs on until every foot is home.
      s.travel = speed * dt;
      s.home = pace < 0.02;
      s.cycle = !s.home ? Math.abs(s.travel) / s.stride : !floats && s.feet.some(away) ? HOMING * dt : 0;
      s.phase = (s.phase + s.cycle) % 1000;
      s.windup = ease(s.windup, m.windup === "bite" ? 1 : 0, m.windup === "bite" ? 11 : 22, dt);
      s.stomp = ease(s.stomp, m.windup === "stomp" ? 1 : 0, m.windup === "stomp" ? 7 : 60, dt);
      s.cast = ease(s.cast, m.windup === "skill" ? 1 : 0, m.windup === "skill" ? 8 : 14, dt);
      s.dizzy = ease(s.dizzy, m.dizzy ? 1 : 0, 7, dt);
      s.sleep = ease(s.sleep, m.asleep ? 1 : 0, 4, dt);
      s.air = ease(s.air, sane(m.air), 14, dt);
      s.turn = ease(s.turn, Math.max(-4, Math.min(4, sane(m.turn))), 8, dt);
      s.lookX = ease(s.lookX, sane(m.look?.x), 7, dt);
      s.lookY = ease(s.lookY, sane(m.look?.y), 7, dt);
      // An interrupted wind-up is forgotten, and so is one that nothing came of: the next attack is a plain one.
      if (m.windup) {
        before = m.windup;
        beforeAge = 0;
      } else if ((beforeAge += dt) > FORGET || m.dizzy || m.asleep || m.action === "hurt" || m.action === "ko") before = "";
      if (m.action !== lastAct && m.action === "attack") {
        s.slam = before === "stomp";
        if (s.slam) s.stomp = 0;
        before = "";
      }
      lastAct = m.action;
      s.action = m.action;
      s.t = clamp01(sane(m.actionT));
      s.mouth = 0.55 * s.cast + 0.18 * s.windup;
      if (m.action === "throw") s.mouth = Math.max(s.mouth, 0.85 * Math.sin(Math.PI * s.t));
      if (m.action === "hurt") s.mouth = Math.max(s.mouth, 0.45 * (1 - s.t));

      s.fallen = s.bump = 0;
      skel.reset();
      plan(skel, s);
      for (const t of trails) t.step(dt, speed, s.turn);
      // Toppling over, popping up or shrinking away, whatever it was doing before: nothing sinks into the ground, and what has fallen lies on it.
      if (m.action === "ko" || m.action === "pop" || m.action === "vanish") {
        skel.update();
        const low = lowestOf(hull, skel);
        skel.move("root", 0, s.bump - (low < 0 ? low : low * s.fallen), 0);
      }
      skel.size("jaw", Math.max(0.001, s.mouth * (0.85 + 0.15 * s.mouth)), Math.max(0.001, s.mouth), Math.max(0.001, s.mouth));
      face(dt, m);

      // Hit flash, or the slow pulse of a wind-up in its warning colour.
      const pulse = m.windup ? (0.16 + 0.14 * Math.sin(sane(m.windupAge) * 18)) * Math.max(s.windup, s.stomp, s.cast) : 0;
      if (m.flash > pulse) {
        flash.amount.value = m.flash * 0.55;
        flash.color.value.setHex(m.flashColor);
      } else {
        flash.amount.value = pulse;
        flash.color.value.copy(warm.setHex(m.windupColor || 0xff5040));
      }

      if (s.dizzy > 0.05 && !stars) {
        stars = dizzyStars();
        body.add(stars);
      }
      if (stars) {
        stars.visible = s.dizzy > 0.05;
        if (stars.visible) {
          skel.place(crown, stars.position);
          // Above the ears and whatever grows between them.
          stars.position.y = 1.05 + 0.02 * Math.sin(s.time * 3);
          stars.rotation.set(0.12 * Math.sin(s.time * 2), s.time * 3.4, 0.12 * Math.cos(s.time * 2));
          stars.scale.setScalar(0.27 * s.dizzy);
        }
      }
    },
    setLod(level: 0 | 1): void {
      for (const { mesh, levels } of meshes) mesh.geometry = levels![level];
    },
    setOpacity(alpha: number): void {
      body.visible = alpha > 0.02;
      alphaNow = alpha;
      setShadow();
      for (const { mesh } of meshes) setFade(mesh.material as Material, alpha);
    },
    setCastShadow(on: boolean): void {
      shadow = on;
      setShadow();
    },
    dispose(): void {
      // Geometry belongs to the shared model.
      for (const { mesh } of meshes) (mesh.material as Material).dispose();
      skeleton.dispose();
      root.removeFromParent();
    },
  };
}
