import type { Glyph } from "./glyphs.ts";

/** How one kind of bit looks and moves (px, seconds, radians). */
export interface BitLook {
  glyph: Glyph;
  colors: readonly number[];
  size: number;
  /** Up to this much is added to the size at random. */
  sizeMore?: number;
  life: number;
  /** Pull downwards (px/s²). */
  gravity?: number;
  /** Growth per second, a share of its size; negative shrinks. */
  grow?: number;
  /** Turns at up to this speed, either way (rad/s). */
  spin?: number;
  alpha?: number;
  /** How much it shines by itself, 0..1. */
  light?: number;
}

type Draw = (glyph: Glyph, x: number, y: number, h: number, size: number, color: number, alpha: number, light: number, turn: number) => void;

const NUMBERS = 13;

/** Bits thrown into the air: each flies, falls, turns and fades by itself. A fixed store, so a storm of them costs no garbage. */
export class Spray {
  /** x, y, h, vx, vy, vh, age, life, size, turn, spin, color, ground, one row per bit. */
  private readonly data: Float32Array;
  private readonly looks: BitLook[] = [];
  private live = 0;

  constructor(private readonly capacity = 900, private readonly random: () => number = Math.random) {
    this.data = new Float32Array(capacity * NUMBERS);
  }

  get count(): number {
    return this.live;
  }

  /** `h` is its height above the zero level and `ground` that of the ground, below which it does not fall; `delay` in seconds. */
  add(look: BitLook, x: number, y: number, h: number, vx: number, vy: number, vh: number, ground = -Infinity, delay = 0): void {
    if (this.live >= this.capacity) return;
    const { random, data } = this, i = this.live++, o = i * NUMBERS;
    this.looks[i] = look;
    data[o] = x; data[o + 1] = y; data[o + 2] = h;
    data[o + 3] = vx; data[o + 4] = vy; data[o + 5] = vh;
    data[o + 6] = -delay; data[o + 7] = look.life;
    data[o + 8] = look.size + random() * (look.sizeMore ?? 0);
    data[o + 9] = look.spin ? random() * Math.PI * 2 : 0;
    data[o + 10] = (random() * 2 - 1) * (look.spin ?? 0);
    data[o + 11] = look.colors[Math.floor(random() * look.colors.length)];
    data[o + 12] = ground;
  }

  update(dt: number): void {
    const { data } = this;
    for (let i = 0; i < this.live; i++) {
      const o = i * NUMBERS, look = this.looks[i];
      data[o + 6] += dt;
      if (data[o + 6] >= data[o + 7]) {
        // The last one takes its place.
        const last = --this.live;
        data.copyWithin(o, last * NUMBERS, (last + 1) * NUMBERS);
        this.looks[i] = this.looks[last];
        i--;
        continue;
      }
      if (data[o + 6] <= 0) continue;
      data[o] += data[o + 3] * dt;
      data[o + 1] += data[o + 4] * dt;
      data[o + 5] -= (look.gravity ?? 0) * dt;
      data[o + 2] = Math.max(data[o + 12], data[o + 2] + data[o + 5] * dt);
      data[o + 9] += data[o + 10] * dt;
    }
  }

  draw(put: Draw): void {
    const { data } = this;
    for (let i = 0; i < this.live; i++) {
      const o = i * NUMBERS, look = this.looks[i], age = data[o + 6];
      if (age < 0) continue;
      const left = 1 - age / data[o + 7];
      put(look.glyph, data[o], data[o + 1], data[o + 2], data[o + 8] * Math.max(0, 1 + (look.grow ?? 0) * age), data[o + 11],
        (look.alpha ?? 1) * Math.min(1, 1.6 * left), look.light ?? 0, data[o + 9]);
    }
  }

  clear(): void {
    this.live = 0;
  }
}
