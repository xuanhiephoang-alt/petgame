import { NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from "three";
import type { Vec2 } from "@petgame/shared";
import type { StageView } from "../view/types.ts";
import { CameraRig } from "./cameraRig.ts";
import { UNIT, toUnits } from "./coords.ts";
import { DrawLoop } from "./frameLoop.ts";
import { WATER_Y, type HeightField } from "./heightfield.ts";
import { PictureWatch } from "./pictureWatch.ts";
import { FrameGovernor, QUALITY, pickQuality, type Quality } from "./quality.ts";

/** Where the chosen level is kept. */
const QUALITY_KEY = "petgame:quality";
/** Share of the shake kept for people who asked for less motion. */
const CALM_SHAKE = 0.25;

/** Name of the GPU, asked from a throwaway context: the real one needs to know before it is made. */
function gpuName(): string {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return "";
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return name;
}

function firstLevel(touch: boolean) {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(QUALITY_KEY);
  } catch {
    // Storage is blocked: guess.
  }
  const { deviceMemory, hardwareConcurrency } = navigator as Navigator & { deviceMemory?: number };
  return pickQuality({
    param: new URLSearchParams(location.search).get("quality"), saved, renderer: gpuName(), touch, memory: deviceMemory, cores: hardwareConcurrency,
  });
}

/** The Three.js canvas, its camera and its frame loop. */
export class Stage3d implements StageView {
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  readonly lens = new PerspectiveCamera(40, 1, 0.3, 100);
  readonly rig: CameraRig;
  readonly app: { readonly ticker: DrawLoop };
  readonly camera = { x: 0, y: 0, zoom: 1 };
  width = 1;
  height = 1;
  /** Called when the picture was lost and did not come back for a while, and when it did after all. */
  onLost: () => void = () => {};
  onBack: () => void = () => {};
  /** Called with the new level after the pace made it drop. */
  onQuality: (q: Quality) => void = () => {};
  /** Asked every frame which way the turn keys held now turn it: -1, 0 or 1. */
  turnKeys: () => number = () => 0;
  private readonly governor: FrameGovernor;
  private readonly sizes: ResizeObserver;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly picture = new PictureWatch(document.hidden, () => this.onLost(), () => this.onBack());
  private lastFrame = 0;

  constructor(private readonly parent: HTMLElement, touch: boolean, field: HeightField) {
    this.governor = new FrameGovernor(firstLevel(touch));
    this.renderer = new WebGLRenderer({ antialias: this.quality.antialias, powerPreference: "high-performance" });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.enabled = this.quality.shadowMap > 0;
    this.rig = new CameraRig((x, z) => Math.max(WATER_Y, field.at(x * UNIT, z * UNIT)));
    this.app = { ticker: new DrawLoop(() => this.draw()) };
    const { domElement } = this.renderer;
    domElement.addEventListener("webglcontextlost", this.pictureLost);
    domElement.addEventListener("webglcontextrestored", this.pictureBack);
    document.addEventListener("visibilitychange", this.pageSeen);
    parent.append(domElement);
    this.sizes = new ResizeObserver(() => this.resize());
    this.sizes.observe(parent);
    this.resize();
  }

  get quality(): Quality {
    return QUALITY[this.governor.level];
  }

  get yaw(): number {
    return this.rig.yaw;
  }

  resize(): void {
    const { clientWidth, clientHeight } = this.parent;
    this.width = Math.max(1, clientWidth);
    this.height = Math.max(1, clientHeight);
    this.rig.resize(this.width, this.height);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.quality.pixelRatio) * this.governor.ratio);
    this.renderer.setSize(this.width, this.height);
    this.lens.aspect = this.width / this.height;
    this.lens.fov = (this.rig.lens.fov * 180) / Math.PI;
    this.lens.updateProjectionMatrix();
  }

  /** The haze hides everything past `far` units, so the camera does not draw it. */
  setFar(far: number): void {
    if (Math.abs(this.lens.far - far) < 0.5) return;
    this.lens.far = far;
    this.lens.updateProjectionMatrix();
  }

  look(x: number, y: number, shake: number, dt: number): void {
    this.camera.x = x;
    this.camera.y = y;
    this.rig.step(this.turnKeys(), dt);
    const strength = toUnits(shake) * (this.calm.matches ? CALM_SHAKE : 1);
    const pose = this.rig.follow(x, y, (Math.random() - 0.5) * strength, (Math.random() - 0.5) * strength);
    this.camera.zoom = this.rig.pixelZoom;
    this.lens.position.set(pose.eyeX, pose.eyeY, pose.eyeZ);
    this.lens.lookAt(pose.atX, pose.atY, pose.atZ);
    this.lens.updateMatrixWorld();
  }

  toScreen(x: number, y: number, lift: number, out: Vec2): boolean {
    return this.rig.toScreen(x, y, lift, out);
  }

  restingNameTop(actorHeight: number): number {
    return this.rig.restingNameTop(this.parent.clientWidth || this.width, this.parent.clientHeight || this.height, actorHeight);
  }

  destroy(): void {
    this.app.ticker.stop();
    this.sizes.disconnect();
    this.picture.stop();
    document.removeEventListener("visibilitychange", this.pageSeen);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.pictureLost);
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.pictureBack);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private draw(): void {
    if (this.picture.lost) return;
    this.renderer.render(this.scene, this.lens);
    const now = performance.now(), before = this.governor.level;
    if (this.governor.frame(now - this.lastFrame, document.hidden)) {
      this.resize();
      if (this.governor.level !== before) {
        this.renderer.shadowMap.enabled = this.quality.shadowMap > 0;
        this.onQuality(this.quality);
      }
    }
    this.lastFrame = now;
  }

  // Three.js itself asks the browser to give the context back, and uploads everything again when it does.
  private readonly pictureLost = (): void => this.picture.take();
  private readonly pictureBack = (): void => this.picture.give();
  private readonly pageSeen = (): void => this.picture.setHidden(document.hidden);
}
