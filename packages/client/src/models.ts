/**
 * Model viewer for development (models.html, not part of the build), and the
 * studio in which `npm run models:sheet` takes its pictures.
 *
 * ?show=<id|all>&clip=<name>&t=<0..1>&yaw=<deg>&pitch=<deg>&lod=<0|1>&light=noon|dusk|night&quality=high|low
 */
import {
  CircleGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, NeutralToneMapping, OrthographicCamera, PCFShadowMap,
  PerspectiveCamera, Scene, SkeletonHelper, WebGLRenderer, type Camera, type SkinnedMesh,
} from "three";
import { PAL_SPECIES } from "@petgame/shared";
import { look, setShading } from "./world3d/look/index.ts";
import { createPalRig, loadPalModels, type PalRig } from "./world3d/pals/index.ts";
import { CLIPS, CLIP_SECONDS, clipMotion, type Clip } from "./world3d/pals/clips.ts";

type Light = "noon" | "dusk" | "night";
/** docs/design/3d.md §2.2: sun or moon, its height and side (degrees, 0 = south, 90 = west), sky, ground, backdrop. */
const LIGHTS: Record<Light, { sun: string; power: number; up: number; side: number; sky: string; ground: string; fill: number; exposure: number; back: string; grass: string; rim: number }> = {
  noon: { sun: "#fff0cf", power: 2.8, up: 52, side: 38, sky: "#d4ecff", ground: "#b4a870", fill: 1.55, exposure: 1, back: "#cfe9f2", grass: "#8cc65a", rim: 0.55 },
  dusk: { sun: "#ff9a5c", power: 2, up: 20, side: 80, sky: "#a9a6e0", ground: "#9a6a58", fill: 1.05, exposure: 1.02, back: "#f0b48a", grass: "#8cc65a", rim: 0.6 },
  night: { sun: "#8fb0ff", power: 0.75, up: 48, side: -40, sky: "#5b74c8", ground: "#3a4468", fill: 0.8, exposure: 1.12, back: "#2a3a6e", grass: "#8cc65a", rim: 0.25 },
};

export interface ShotOptions {
  id: string | string[];
  clip?: Clip;
  /** 0..1 through the clip. */
  t?: number;
  /** Degrees the pal is turned: 0 faces the camera, 90 shows it facing right. */
  yaw?: number | number[];
  /** Camera height in degrees. */
  pitch?: number;
  lod?: 0 | 1;
  light?: Light;
  /** flat: orthographic on nothing, one unit = `unit` px (for measuring); studio: on the ground with a shadow; game: from the game's distance. */
  view?: "flat" | "studio" | "game";
  width: number;
  height: number;
  unit?: number;
  /** Feet above the lower edge (px), flat view only. */
  floor?: number;
  /** Real heights instead of all one unit tall. */
  scale?: "same" | "game";
  /** Studio: distance between pals, and how much of the scene is seen (units, vertical). */
  gap?: number;
  span?: number;
  /** Where each one stands, [right, towards the camera] in units, instead of in a row. */
  place?: [number, number][];
  /** Height the camera looks at. */
  middle?: number;
  backdrop?: string;
}

const params = new URLSearchParams(location.search);
if (params.get("quality") === "low") setShading("lambert");
const dpr = Math.min(2, Number(params.get("dpr")) || devicePixelRatio);

const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.toneMapping = NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
document.body.prepend(renderer.domElement);

const scene = new Scene();
const sun = new DirectionalLight();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 5;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.015;
const fill = new HemisphereLight();
scene.add(sun, sun.target, fill);
const ground = new Mesh(new CircleGeometry(60, 48).rotateX(-Math.PI / 2), new MeshStandardMaterial({ roughness: 1 }));
ground.receiveShadow = true;
scene.add(ground);

function setLight(name: Light, reach: number, backdrop?: string): void {
  const l = LIGHTS[name], up = (l.up * Math.PI) / 180, side = (l.side * Math.PI) / 180;
  sun.color.set(l.sun);
  sun.intensity = l.power;
  sun.position.set(-Math.sin(side) * Math.cos(up), Math.sin(up), Math.cos(side) * Math.cos(up)).multiplyScalar(12);
  const box = sun.shadow.camera;
  box.left = box.bottom = -reach;
  box.right = box.top = reach;
  box.far = 40;
  box.updateProjectionMatrix();
  fill.color.set(l.sky);
  fill.groundColor.set(l.ground);
  fill.intensity = l.fill;
  renderer.toneMappingExposure = l.exposure;
  look.rimStrength.value = l.rim;
  look.rimColor.value.set(name === "night" ? "#9fb8ff" : "#ffdcaa");
  (ground.material as MeshStandardMaterial).color.set(backdrop ?? l.grass);
  scene.background = new Color(backdrop ?? l.back);
}

const palHeight = (id: string): number => ((PAL_SPECIES.find((s) => s.id === id)?.size ?? 16) * 3.1) / 32;
/** Height in the world, in units; the boss is a boulderhorn, 2.4 times as big (docs/design/3d.md §2). */
const gameHeight = (id: string): number => (id === "boss" ? palHeight("boulderhorn") * 2.4 : palHeight(id));

/** Runs a fresh pal up to a moment of a clip, so that springs and blends are where they would be. */
function posed(rig: PalRig, clip: Clip, t: number): void {
  const motion = clipMotion("idle", 0), step = 1 / 60;
  // Looping clips start mid-stride; the others come out of standing still.
  const lead = clip === "walk" || clip === "run" || clip === "fly" || clip === "dizzy" ? 1.2 : clip === "sleep" ? 2.5 : 0;
  for (let i = 0; i < 40; i++) rig.animate(step, motion);
  const total = lead + t * CLIP_SECONDS[clip];
  for (let s = step; s <= total + 1e-6; s += step) rig.animate(step, clipMotion(clip, lead > 0 ? s % 1000 : s, motion));
}

/** Draws one picture and returns it as a PNG data URL. */
function capture(o: ShotOptions): string {
  const ids = Array.isArray(o.id) ? o.id : [o.id];
  const view = o.view ?? "studio", gap = o.gap ?? 1.2;
  const rigs = ids.map((id, i) => {
    const rig = createPalRig(id, o.scale === "game" ? gameHeight(id) : 1);
    rig.setLod(o.lod ?? 0);
    posed(rig, o.clip ?? "idle", o.t ?? 0);
    const yaw = Array.isArray(o.yaw) ? (o.yaw[i] ?? 0) : (o.yaw ?? 0);
    rig.root.rotation.y = (yaw * Math.PI) / 180;
    const spot = o.place?.[i];
    rig.root.position.set(spot ? spot[0] : (i - (ids.length - 1) / 2) * gap, 0, spot ? spot[1] : 0);
    scene.add(rig.root);
    return rig;
  });
  setLight(o.light ?? "noon", view === "flat" ? 1.2 : o.place ? 9 : Math.max(2, ids.length * gap), o.backdrop);
  ground.visible = view !== "flat";
  const pitch = ((o.pitch ?? 0) * Math.PI) / 180;
  let camera: Camera;
  if (view === "flat") {
    scene.background = null;
    const unit = o.unit ?? 256, w = o.width / unit / 2, floor = (o.floor ?? 0) / unit;
    const c = new OrthographicCamera(-w, w, o.height / unit - floor, -floor, 0.1, 20);
    c.position.set(0, Math.sin(pitch) * 6, Math.cos(pitch) * 6);
    c.rotation.x = -pitch;
    camera = c;
  } else {
    const span = o.span ?? (view === "game" ? 8.7 : 1.35);
    const fov = view === "game" ? 40 : 24;
    const far = span / 2 / Math.tan((fov * Math.PI) / 360);
    const c = new PerspectiveCamera(fov, o.width / o.height, 0.1, 200);
    const middle = o.middle ?? (view === "game" ? 0.6 : span * 0.385);
    c.position.set(0, middle + Math.sin(pitch) * far, Math.cos(pitch) * far);
    c.lookAt(0, middle, 0);
    camera = c;
  }
  renderer.setPixelRatio(dpr);
  renderer.setSize(o.width, o.height, false);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL("image/png");
  for (const rig of rigs) rig.dispose();
  return url;
}

const stats = (id: string, lod: 0 | 1): { calls: number; triangles: number } => {
  capture({ id, lod, view: "flat", width: 64, height: 64 });
  return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
};

/** The interactive page. */
function browse(): void {
  const ids = [...PAL_SPECIES.map((s) => s.id), "boss"];
  let show = params.get("show") ?? ids[0]!, clip = (params.get("clip") ?? "idle") as Clip, light = (params.get("light") ?? "noon") as Light;
  let lod = (params.get("lod") === "1" ? 1 : 0) as 0 | 1, bones = false;
  let yaw = Number(params.get("yaw") ?? 25), pitch = Number(params.get("pitch") ?? 12), zoom = 1;
  const still = params.has("t") ? Number(params.get("t")) : undefined;
  let rigs: PalRig[] = [], helpers: SkeletonHelper[] = [];
  const bar = document.getElementById("bar")!, info = document.getElementById("info")!;
  const build = (): void => {
    rigs.forEach((r) => r.dispose());
    helpers.forEach((h) => {
      h.removeFromParent();
      h.dispose();
    });
    const list = show === "all" ? ids : [show];
    rigs = list.map((id, i) => {
      const rig = createPalRig(id, show === "all" ? gameHeight(id) : 1);
      rig.setLod(lod);
      if (still !== undefined) posed(rig, clip, still);
      rig.root.position.x = (i - (list.length - 1) / 2) * 1.9;
      scene.add(rig.root);
      return rig;
    });
    helpers = bones ? rigs.map((r) => new SkeletonHelper(r.root)) : [];
    helpers.forEach((h) => scene.add(h));
  };
  const menu = (): void => {
    bar.replaceChildren();
    const pick = (values: readonly string[], now: string, set: (v: string) => void): void => {
      const select = document.createElement("select");
      for (const v of values) select.add(new Option(v, v, false, v === now));
      select.onchange = () => {
        set(select.value);
        build();
      };
      bar.append(select);
    };
    pick(["all", ...ids], show, (v) => (show = v));
    pick(["noon", "dusk", "night"], light, (v) => (light = v as Light));
    pick(["0", "1"], String(lod), (v) => (lod = Number(v) as 0 | 1));
    for (const c of CLIPS) {
      const b = document.createElement("button");
      b.textContent = c;
      b.classList.toggle("active", c === clip);
      b.onclick = () => {
        clip = c;
        age = 0;
        menu();
      };
      bar.append(b);
    }
    const b = document.createElement("button");
    b.textContent = "Xương";
    b.classList.toggle("active", bones);
    b.onclick = () => {
      bones = !bones;
      menu();
      build();
    };
    bar.append(b);
  };
  let age = 0, last = performance.now();
  const motion = clipMotion("idle", 0);
  const camera = new PerspectiveCamera(24, 1, 0.1, 200);
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!e.buttons) return;
    yaw += e.movementX * 0.5;
    pitch = Math.max(-5, Math.min(89, pitch + e.movementY * 0.3));
  });
  renderer.domElement.addEventListener("wheel", (e) => {
    zoom = Math.max(0.3, Math.min(4, zoom * Math.exp(e.deltaY * 0.001)));
  }, { passive: true });
  menu();
  build();
  const loop: Clip[] = ["idle", "walk", "run", "fly", "dizzy", "sleep"];
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    age += dt;
    // One-off movements repeat after a short rest.
    const length = CLIP_SECONDS[clip];
    if (!loop.includes(clip) && age > length + 0.8) age = 0;
    if (still === undefined) {
      clipMotion(loop.includes(clip) || age < length ? clip : "idle", age, motion);
      for (const r of rigs) r.animate(dt, motion);
    }
    look.time.value += dt;
    for (const r of rigs) r.root.rotation.y = (yaw * Math.PI) / 180;
    setLight(light, show === "all" ? 16 : 2);
    const span = (show === "all" ? 9 : 1.5) * zoom, far = span / 2 / Math.tan((24 * Math.PI) / 360), p = (pitch * Math.PI) / 180;
    renderer.setPixelRatio(dpr);
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    camera.position.set(0, 0.5 + Math.sin(p) * far, Math.cos(p) * far);
    camera.lookAt(0, 0.5, 0);
    renderer.render(scene, camera);
    info.textContent = `${renderer.info.render.triangles} tam giác, ${renderer.info.render.calls} lệnh vẽ (gồm bóng)`;
  });
}

declare global {
  interface Window {
    __models: {
      ready: boolean;
      capture: typeof capture;
      stats: typeof stats;
      /** Shows one moment of a clip on the page. */
      pose(id: string, clip: Clip, t: number, yaw: number, pitch: number, lod: 0 | 1): void;
      /** Meshes of a pal that came from its GLB; empty when it is still the stand-in. */
      meshes(id: string): string[];
    };
  }
}

window.__models = {
  ready: false,
  capture,
  stats,
  pose: (id, clip, t, yaw, pitch, lod) => {
    renderer.setAnimationLoop(null);
    capture({ id, clip, t, yaw, pitch, lod, width: innerWidth, height: innerHeight });
  },
  meshes: (id) => {
    const rig = createPalRig(id, 1), names: string[] = [];
    rig.root.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) names.push(o.name);
    });
    rig.dispose();
    return names;
  },
};
await loadPalModels();
if (!params.has("studio")) browse();
window.__models.ready = true;
