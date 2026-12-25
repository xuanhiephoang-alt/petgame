/** Called with 0..1 over an effect's life; returning false ends it early. */
export type Step = (k: number) => boolean | void;

interface Running { step: Step; age: number; seconds: number; end?: () => void }

/** Runs short effects by the game's own clock, so they stand still when it does. */
export class Timeline {
  private running: Running[] = [];
  private spare: Running[] = [];

  /** `end` runs once when the effect is over, however it ends. */
  add(seconds: number, step: Step, end?: () => void): void {
    this.running.push({ step, age: 0, seconds: Math.max(1e-3, seconds), end });
  }

  after(seconds: number, then: () => void): void {
    this.add(seconds, () => {}, then);
  }

  update(dt: number): void {
    // Effects started by these (a ball bursting open) join the new list and begin with the next frame.
    const now = this.running;
    this.running = this.spare;
    for (const e of now) {
      e.age += dt;
      const k = Math.min(1, e.age / e.seconds);
      if (e.step(k) !== false && k < 1) this.running.push(e);
      else e.end?.();
    }
    now.length = 0;
    this.spare = now;
  }

  get count(): number {
    return this.running.length;
  }

  /** Drops everything, cleaning up after each. */
  clear(): void {
    const now = this.running;
    this.running = [];
    for (const e of now) e.end?.();
    this.running.length = 0;
  }
}
