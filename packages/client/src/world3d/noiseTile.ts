import { mulberry32, smoothstep } from "@petgame/shared";

/** Side of the noise tile (texels). */
export const NOISE_SIZE = 256;

export interface NoiseTile {
  /** RGBA bytes: broad patches, fine grain, brush dabs, and cracks (0 along the edges of cells, up to 1 in their middle). */
  readonly tile: Uint8Array;
  /** Slope of a clay surface with those dabs and that grain: RG bytes in RGBA, 0.5 = level. */
  readonly bumps: Uint8Array;
}

const N = NOISE_SIZE;
const at = (x: number, y: number) => (y & (N - 1)) * N + (x & (N - 1));

/** Smooth noise on a lattice of `cells` × `cells` that repeats at the edges of the tile. */
function lattice(cells: number, random: () => number): Float32Array {
  const spots = Float32Array.from({ length: cells * cells }, random), out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    const v = (y * cells) / N, r = Math.floor(v), fy = smoothstep(0, 1, v - r);
    for (let x = 0; x < N; x++) {
      const u = (x * cells) / N, c = Math.floor(u), fx = smoothstep(0, 1, u - c);
      const r1 = ((r + 1) % cells) * cells, c1 = (c + 1) % cells, r0 = r * cells;
      const top = spots[r0 + c] + (spots[r0 + c1] - spots[r0 + c]) * fx, low = spots[r1 + c] + (spots[r1 + c1] - spots[r1 + c]) * fx;
      out[y * N + x] = top + (low - top) * fy;
    }
  }
  return out;
}

/** Adds layers of finer and finer noise and stretches the sum over 0..1. */
function layers(cells: readonly number[], random: () => number, fade = 0.5): Float32Array {
  const out = new Float32Array(N * N);
  cells.forEach((n, layer) => {
    const one = lattice(n, random);
    for (let i = 0; i < out.length; i++) out[i] += one[i] * fade ** layer;
  });
  return stretch(out);
}

function stretch(data: Float32Array): Float32Array {
  let low = Infinity, high = -Infinity;
  for (const v of data) {
    low = Math.min(low, v);
    high = Math.max(high, v);
  }
  for (let i = 0; i < data.length; i++) data[i] = (data[i] - low) / (high - low);
  return data;
}

/** Bends noise by slower noise: on its own its patches have straight sides, along the lattice. */
function bend(data: Float32Array, reach: number, random: () => number): Float32Array {
  const across = lattice(7, random), down = lattice(7, random), out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = at(x, y), u = x + (across[i] - 0.5) * reach, v = y + (down[i] - 0.5) * reach, c = Math.floor(u), r = Math.floor(v), fx = u - c, fy = v - r;
      const top = data[at(c, r)] * (1 - fx) + data[at(c + 1, r)] * fx, low = data[at(c, r + 1)] * (1 - fx) + data[at(c + 1, r + 1)] * fx;
      out[i] = top * (1 - fy) + low * fy;
    }
  }
  return stretch(out);
}

/** Overlapping strokes of a small round brush, mostly upright, each lighter toward its tip: grass and clay from afar. */
function dabs(count: number, random: () => number): Float32Array {
  const out = new Float32Array(N * N).fill(0.4);
  for (let k = 0; k < count; k++) {
    const cx = random() * N, cy = random() * N, angle = (random() - 0.5) * 1.5, long = 8 + random() * 9, wide = 2.4 + random() * 2.2;
    const value = 0.18 + random() * 0.64, sin = Math.sin(angle), cos = Math.cos(angle), reach = Math.ceil(long);
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        const along = (y * cos + x * sin) / long, across = (x * cos - y * sin) / (wide * (1 - 0.35 * Math.abs(along)));
        const d = along * along + across * across;
        if (d >= 1) continue;
        const i = at(Math.round(cx + x), Math.round(cy + y));
        out[i] += (value - along * 0.2 - out[i]) * (1 - smoothstep(0.35, 1, d)) * 0.8;
      }
    }
  }
  return stretch(out);
}

/** How far each texel is from the border between two cells of a random mosaic. */
function cracks(count: number, random: () => number): Float32Array {
  const spots = Array.from({ length: count }, () => [random() * N, random() * N]), out = new Float32Array(N * N);
  const wrapped = (d: number) => Math.min(Math.abs(d), N - Math.abs(d));
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let first = Infinity, second = Infinity;
      for (const [sx, sy] of spots) {
        const d = Math.hypot(wrapped(x - sx), wrapped(y - sy));
        if (d < first) {
          second = first;
          first = d;
        } else if (d < second) second = d;
      }
      out[y * N + x] = second - first;
    }
  }
  return stretch(out);
}

/** Paints the tile that gives ground, water, clouds and sky their texture. Nothing is downloaded. */
export function buildNoiseTile(): NoiseTile {
  const random = mulberry32(77);
  const patches = bend(layers([4, 8, 16, 32], random), 90, mulberry32(5)), grain = layers([48, 96], random, 0.7), strokes = dabs(2600, random), mosaic = cracks(46, random);
  const tile = new Uint8Array(N * N * 4), bumps = new Uint8Array(N * N * 4), relief = new Float32Array(N * N);
  for (let i = 0; i < relief.length; i++) {
    relief[i] = strokes[i] * 0.6 + grain[i] * 0.4;
    tile[i * 4] = patches[i] * 255;
    tile[i * 4 + 1] = grain[i] * 255;
    tile[i * 4 + 2] = strokes[i] * 255;
    tile[i * 4 + 3] = mosaic[i] * 255;
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = at(x, y) * 4, slope = (d: number) => Math.min(255, Math.max(0, 127.5 + d * 420));
      bumps[i] = slope(relief[at(x + 1, y)] - relief[at(x - 1, y)]);
      bumps[i + 1] = slope(relief[at(x, y + 1)] - relief[at(x, y - 1)]);
      bumps[i + 3] = 255;
    }
  }
  return { tile, bumps };
}
