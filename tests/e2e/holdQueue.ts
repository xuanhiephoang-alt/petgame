/** Colyseus frame codes (first byte & 31, @colyseus/shared-types Protocol) that openWithSwitch tells apart. */
export const FRAME = { JOIN_ROOM: 10, ROOM_DATA: 13, ROOM_STATE: 14, ROOM_STATE_PATCH: 15 } as const;

/**
 * Throws when a holdState request could never work or would match the wrong frame: `after` a state frame code (state frames
 * never trigger a hold) or empty text (it matches the first message, whatever it is), or a bad `ms`.
 */
export function checkHold(ms: number, after: string | number): void {
  if (after === FRAME.ROOM_STATE || after === FRAME.ROOM_STATE_PATCH) {
    throw new Error("holdState: after must not be a state frame code (state frames never trigger a hold)");
  }
  if (after === "") throw new Error("holdState: after must not be empty (it would match the first message, whatever it is)");
  if (!(Number.isFinite(ms) && ms >= 0)) throw new Error("holdState: ms must be a finite number ≥ 0");
}

/**
 * Keeps state frames back while one or more holds run, and lets them all out, in arrival order, when the last one ends.
 * The end is the timer's own call, never a clock comparison: timers may fire a millisecond before Date.now() says the
 * time is up, and a frame that came in that gap used to stay queued for ever (T99). A hold started while another runs
 * lasts until both have ended (the later end wins; a hold is never shortened).
 */
export class HoldQueue<T> {
  private active = 0;
  private readonly queue: T[] = [];

  constructor(
    private readonly deliver: (frame: T) => void,
    private readonly schedule: (end: () => void, ms: number) => void = (end, ms) => void setTimeout(end, ms),
  ) {}

  /** Whether a hold is running (frames passed now are kept). */
  get holding(): boolean {
    return this.active > 0;
  }

  /** How many frames are kept right now. */
  get waiting(): number {
    return this.queue.length;
  }

  /** Starts a hold of `ms`. */
  hold(ms: number): void {
    this.active++;
    this.schedule(() => this.end(), ms);
  }

  /** A state frame from the server: delivered at once, or kept (returns true) while a hold runs. */
  pass(frame: T): boolean {
    if (!this.holding) {
      this.deliver(frame);
      return false;
    }
    this.queue.push(frame);
    return true;
  }

  /** The socket closed: forget what is kept (a new connection gets the full state). */
  drop(): void {
    this.queue.length = 0;
  }

  /** One hold ended; the last one lets everything out, in the same synchronous call, so nothing is left behind. */
  private end(): void {
    this.active--;
    if (this.active > 0) return;
    for (const frame of this.queue.splice(0)) {
      try {
        this.deliver(frame);
      } catch {
        // The socket has closed: a new try gets the full state.
      }
    }
  }
}
