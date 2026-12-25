/** How a species walks. Lengths are in body heights. */
export interface Gait {
  /** Distance covered in one full cycle of the legs. */
  walk: number;
  run: number;
  /** Share of the cycle a foot stays on the ground. */
  duty: number;
  runDuty: number;
  /** How high the feet are lifted, and how far the body bounces. */
  lift: number;
  bounce: number;
  /** Speed (body heights per second) of a full walk, and where it has become a run. */
  walkSpeed: number;
  runSpeed: number;
  /** Share of the usual crouch it can do before its belly is on the ground (default 1). */
  crouch?: number;
}

const QUAD: Gait = { walk: 0.5, run: 1.15, duty: 0.6, runDuty: 0.42, lift: 0.075, bounce: 0.018, walkSpeed: 1.1, runSpeed: 2.6 };
const BIPED: Gait = { walk: 0.42, run: 0.8, duty: 0.6, runDuty: 0.42, lift: 0.06, bounce: 0.028, walkSpeed: 1, runSpeed: 2.6 };

/** One hop per cycle, all feet together. */
const FROG: Gait = { walk: 0.62, run: 1, duty: 0.5, runDuty: 0.42, lift: 0, bounce: 0, walkSpeed: 0.9, runSpeed: 2.4 };
/** Six short legs: many small steps, three feet always down. */
const CRAB: Gait = { walk: 0.36, run: 0.62, duty: 0.56, runDuty: 0.5, lift: 0.05, bounce: 0.01, walkSpeed: 0.9, runSpeed: 2.2 };

const GAITS: Record<string, Gait> = {
  emberpup: QUAD,
  // Very short legs: small quick steps.
  voltmouse: { ...BIPED, walk: 0.27, run: 0.52, lift: 0.045 },
  frostfang: { ...QUAD, crouch: 0.88 },
  // Sits on its seat already.
  bogbloom: { ...FROG, walk: 0.5, run: 0.86, crouch: 0.3 },
  leafkit: { ...BIPED, walk: 0.32, run: 0.62, lift: 0.05 },
  // Waddle on flat feet.
  ripplefin: { ...BIPED, walk: 0.26, run: 0.5, lift: 0.045 },
  pebblet: { ...BIPED, walk: 0.24, run: 0.46, lift: 0.04, bounce: 0.02 },
  // Heavy: short steps that hardly leave the ground.
  boulderhorn: { ...QUAD, crouch: 0.55, walk: 0.4, run: 0.78, lift: 0.05, bounce: 0.012, walkSpeed: 0.8, runSpeed: 2 },
  boss: { ...QUAD, crouch: 0.55, walk: 0.4, run: 0.78, lift: 0.05, bounce: 0.012, walkSpeed: 0.8, runSpeed: 2 },
};

export const gaitOf = (id: string, plan: string): Gait => GAITS[id] ?? (plan === "crab" ? CRAB : plan === "frog" ? FROG : plan === "quad" || plan === "lizard" ? QUAD : BIPED);

const ease = (t: number): number => t * t * (3 - 2 * t);

/** The furthest a foot may be from its resting place: a little more than any regular step takes it. */
export const farOf = (g: Gait): number => 0.63 * Math.max(g.walk * g.duty, g.run * g.runDuty);

/** What the feet need to know of this frame. */
export interface Pace {
  /** Position in the cycle, and how far it moved on in this frame (in cycles). */
  phase: number;
  cycle: number;
  /** Distance the body moved in this frame, in body heights; negative when it goes backwards (pushed back). `cycle` counts up all the same. */
  travel: number;
  /** Distance per cycle, and share of it a foot is down. */
  stride: number;
  duty: number;
  /** Came to a halt: the feet go back to where they rest. */
  home: boolean;
}

/** Closer to its resting place than this, a foot stays where it is. */
const NEAR = 0.008;
/** In a frame longer than this (in cycles) no foot can be followed: a stutter, or the pal was put elsewhere. */
const LOST = 0.25;
/** Cycles per second while the feet go home. */
export const HOMING = 2.4;

/**
 * One foot. It is a thing with a place, not a function of the phase: once down
 * it is locked to the ground and falls behind exactly as far as the body moves
 * on, at any speed, forwards or backwards, and through any change of speed. It
 * only gets elsewhere by being lifted.
 */
export class Foot {
  /** Ahead of its resting place, above the ground, and tipped (toes down is positive). */
  z = 0;
  y = 0;
  pitch = 0;
  /** Progress of the step in the air, -1 while on the ground. */
  private t = -1;
  private span = 1;
  private from = 0;
  private to = 0;
  private high = 1;
  /** Has been down since its last step at the time feet should be down. */
  private ready = true;

  /** Neither in the air nor away from its resting place. */
  get home(): boolean {
    return this.t < 0 && Math.abs(this.z) <= NEAR;
  }

  /** `offset` is the foot's share of the cycle. Further than `far` from its resting place, it steps out of turn. */
  step(g: Pace, offset: number, lift: number, far: number): void {
    const p = g.phase + offset - Math.floor(g.phase + offset);
    // Steps land ahead in the direction of travel.
    const reach = g.home ? 0 : ((g.travel < 0 ? -1 : 1) * g.stride * g.duty) / 2;
    if (Math.abs(g.travel) > LOST * g.stride) {
      this.join(g, p, reach);
    } else if (this.t < 0) {
      this.z -= g.travel;
      if (p < g.duty) this.ready = true;
      const over = Math.abs(this.z) - far, due = p >= g.duty && this.ready && !(g.home && this.home);
      if (g.cycle > 0 && (due || over > 0)) {
        // It left the ground somewhere within this frame, and was locked only until then.
        const late = Math.max(due ? Math.min(g.cycle, p - g.duty) : 0, over > 0 && g.travel ? Math.min(1, over / Math.abs(g.travel)) * g.cycle : 0);
        this.ready = false;
        this.from = this.z + g.travel * (late / g.cycle);
        this.to = reach;
        // Setting off in the middle of the cycle still leaves time for a decent step.
        this.span = Math.max(due ? 1 - p + late : 0, 0.6 * (1 - g.duty));
        this.t = late / this.span;
        this.high = Math.min(1, 0.25 + Math.abs(reach - this.z) / 0.2);
      }
    } else {
      this.t += g.cycle / this.span;
      // Aims anew when the speed changes, less and less towards the landing.
      this.to += (reach - this.to) * Math.min(1, g.cycle * 8) * Math.max(0, 1 - this.t);
    }
    const t = this.t;
    if (t >= 1) {
      // Down for the rest of this frame already.
      this.z = this.to - g.travel * Math.min(1, ((t - 1) * this.span) / g.cycle);
      this.t = -1;
    } else if (t >= 0) {
      this.z = this.from + (this.to - this.from) * ease(t);
      this.y = lift * this.high * Math.sin(Math.PI * t) ** 0.8;
      // Toes trail on the way up and rise before landing.
      this.pitch = this.high * (0.75 * Math.sin(Math.PI * Math.min(1, t * 1.25)) * (1 - t) - 0.22 * Math.sin(Math.PI * t) * t);
      return;
    }
    this.y = this.pitch = 0;
  }

  /** Forgets where it was and goes to where a steady walk would have it now. */
  private join(g: Pace, p: number, reach: number): void {
    this.from = -reach;
    this.to = reach;
    this.span = 1 - g.duty;
    this.high = 1;
    this.ready = p < g.duty;
    this.t = this.ready ? -1 : (p - g.duty) / this.span;
    this.z = reach * (1 - (2 * p) / g.duty);
  }
}
