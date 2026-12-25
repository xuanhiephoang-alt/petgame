/** How richly the world is drawn (docs/design/3d.md, section 6). */
export type QualityLevel = "software" | "low" | "medium" | "high";

export interface Quality {
  readonly level: QualityLevel;
  /** Most canvas pixels per CSS pixel. */
  readonly pixelRatio: number;
  readonly antialias: boolean;
  /** Side of the shadow map (texels), 0 for round blobs only, and of the area it covers (units). */
  readonly shadowMap: number;
  readonly shadowSpan: number;
  readonly pointLights: number;
  readonly grass: number;
  /** How far props are drawn (units). */
  readonly reach: number;
  /** Trees nearer than this get the detailed model (units), and how many pals do. */
  readonly detailReach: number;
  readonly detailPals: number;
  readonly shading: "standard" | "lambert";
  /** Ground, water and sky without their finest touches, for slow GPUs. */
  readonly plain: boolean;
  /** Pals farther than 14 units move their bones once every this many frames. */
  readonly farPalFrames: number;
}

export const QUALITY: Record<QualityLevel, Quality> = {
  software: {
    level: "software", pixelRatio: 0.5, antialias: false, shadowMap: 0, shadowSpan: 0, pointLights: 1, grass: 0,
    reach: 22, detailReach: 0, detailPals: 0, shading: "lambert", plain: true, farPalFrames: 3,
  },
  low: {
    level: "low", pixelRatio: 1, antialias: false, shadowMap: 0, shadowSpan: 0, pointLights: 1, grass: 1200,
    reach: 26, detailReach: 7, detailPals: 1, shading: "lambert", plain: true, farPalFrames: 3,
  },
  medium: {
    level: "medium", pixelRatio: 1.5, antialias: true, shadowMap: 1024, shadowSpan: 28, pointLights: 4, grass: 3500,
    reach: 34, detailReach: 10, detailPals: 4, shading: "standard", plain: false, farPalFrames: 2,
  },
  high: {
    level: "high", pixelRatio: 2, antialias: true, shadowMap: 2048, shadowSpan: 34, pointLights: 8, grass: 11000,
    reach: 48, detailReach: 18, detailPals: 10, shading: "standard", plain: false, farPalFrames: 1,
  },
};

const isLevel = (name: string | null | undefined): name is QualityLevel => !!name && Object.hasOwn(QUALITY, name);

export interface Device {
  /** ?quality= of the page, and the level kept from last time. */
  param?: string | null;
  saved?: string | null;
  /** Name of the GPU as WebGL tells it. */
  renderer: string;
  touch: boolean;
  /** navigator.deviceMemory (GB, not in every browser) and hardwareConcurrency. */
  memory?: number;
  cores?: number;
}

const SOFTWARE = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;

/** The level to start at: what was asked for, else a guess from the device. */
export function pickQuality(d: Device): QualityLevel {
  if (isLevel(d.param)) return d.param;
  if (isLevel(d.saved)) return d.saved;
  if (SOFTWARE.test(d.renderer)) return "software";
  const cores = d.cores ?? 8;
  if (d.touch) return (d.memory ?? 8) <= 3 || cores <= 4 ? "low" : "medium";
  return cores <= 4 ? "medium" : "high";
}

const FRAMES = 120;
const SLOW_MS = 22;
const SETTLE_MS = 3000;
/** Longer frames are a hitch (loading, a switched tab), not the device's pace. */
const HITCH_MS = 250;
const RATIO_STEP = 0.8;
const RATIO_STEPS = 2;
const LOWER: Partial<Record<QualityLevel, QualityLevel>> = { high: "medium", medium: "low" };

/**
 * Watches the pace and lowers the picture when the device cannot keep up: first the pixel ratio, twice, then the
 * level. It never raises anything again, so the picture does not flicker between two looks.
 */
export class FrameGovernor {
  /** Multiplies the level's pixel ratio. */
  ratio = 1;
  private steps = 0;
  private age = 0;
  private count = 0;
  private readonly times = new Float32Array(FRAMES);
  private readonly sorted = new Float32Array(FRAMES);

  constructor(public level: QualityLevel) {}

  /** Takes the length of one frame; true when `ratio` or `level` was just lowered. */
  frame(ms: number, hidden: boolean): boolean {
    if (this.level === "software" || hidden || ms > HITCH_MS) return false;
    if (this.age < SETTLE_MS) {
      this.age += ms;
      return false;
    }
    this.times[this.count++] = ms;
    if (this.count < FRAMES) return false;
    this.count = 0;
    this.sorted.set(this.times);
    this.sorted.sort();
    return this.sorted[FRAMES / 2] > SLOW_MS && this.lower();
  }

  private lower(): boolean {
    if (this.steps < RATIO_STEPS) {
      this.steps++;
      this.ratio *= RATIO_STEP;
      return true;
    }
    const next = LOWER[this.level];
    if (!next) return false;
    this.level = next;
    this.steps = 0;
    this.ratio = 1;
    this.age = 0; // new shaders: let them settle
    return true;
  }
}
