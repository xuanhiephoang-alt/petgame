import type { FrameLoop } from "../view/types.ts";

/** Asks for the next frame and takes it back; a test passes its own. */
export interface FrameClock {
  request(fn: () => void): number;
  cancel(id: number): void;
}

const BROWSER: FrameClock = { request: (fn) => requestAnimationFrame(fn), cancel: (id) => cancelAnimationFrame(id) };

/** Runs what was added, in order, then draws: the last frame before a stop is always a whole one. */
export class DrawLoop implements FrameLoop {
  started = false;
  private pending = 0;
  /** Replaced, never changed in place, so adding or removing during a frame does not disturb that frame. */
  private jobs: readonly (() => void)[] = [];

  constructor(private readonly draw: () => void, private readonly clock: FrameClock = BROWSER) {}

  start(): void {
    if (this.started) return;
    this.started = true;
    this.pending = this.clock.request(this.frame);
  }

  stop(): void {
    this.started = false;
    this.clock.cancel(this.pending);
  }

  add(fn: () => void): void {
    this.jobs = [...this.jobs, fn];
  }

  remove(fn: () => void): void {
    this.jobs = this.jobs.filter((job) => job !== fn);
  }

  private readonly frame = (): void => {
    if (!this.started) return;
    // Asked for first: an error in one frame does not end the loop.
    this.pending = this.clock.request(this.frame);
    const jobs = this.jobs;
    for (const job of jobs) if (this.jobs === jobs || this.jobs.includes(job)) job();
    this.draw();
  };
}
