/** The browser gives a lost picture back within this time (ms) while the page is seen, or the player is told. */
export const LOST_MS = 5000;

/** Follows the picture as the browser takes it away and gives it back, and says so only once it has been gone for a while. */
export class PictureWatch {
  lost = false;
  private told = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** `hidden`: whether the page is in the background now. */
  constructor(private hidden: boolean, private readonly onLost: () => void, private readonly onBack: () => void) {}

  /** The browser took the picture away. */
  take(): void {
    this.lost = true;
    this.wait();
  }

  /** The browser gave it back. */
  give(): void {
    this.lost = false;
    this.stop();
    if (!this.told) return;
    this.told = false;
    this.onBack();
  }

  /** A page in the background gets no picture back: the wait starts over when it is seen again. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.wait();
  }

  stop(): void {
    clearTimeout(this.timer);
  }

  private wait(): void {
    this.stop();
    if (!this.lost || this.told || this.hidden) return;
    this.timer = setTimeout(() => {
      this.told = true;
      this.onLost();
    }, LOST_MS);
  }
}
