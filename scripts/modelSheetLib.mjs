// Pure helpers of scripts/modelSheet.mjs: comparing a rendered model with its drawing.

/**
 * @typedef {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray }} Picture RGBA, row by row
 */

const SOLID = 128;

/** Share of the common outline: pixels both have over pixels either has. `shift` and `drop` move `b` right and down by whole pixels. */
export function overlap(a, b, shift = 0, drop = 0) {
  let both = 0, either = 0;
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const inA = a.data[(y * a.width + x) * 4 + 3] >= SOLID;
      const bx = x - shift, by = y - drop;
      const inB = bx >= 0 && bx < b.width && by >= 0 && by < b.height && b.data[(by * b.width + bx) * 4 + 3] >= SOLID;
      if (inA && inB) both++;
      if (inA || inB) either++;
    }
  }
  return either ? both / either : 0;
}

/**
 * Best overlap when `b` may slide sideways up to `reach` px: a drawing's cell
 * is not always centred on the body. `reachY` lets it slide up and down as
 * well, for pals that float: their height above the ground is not part of the drawing.
 */
export function bestOverlap(a, b, reach, reachY = 0) {
  let best = { iou: -1, shift: 0, drop: 0 };
  for (let drop = 0 - reachY; drop <= reachY; drop += reachY > 0 ? 2 : 1) {
    for (let shift = 0 - reach; shift <= reach; shift++) {
      const iou = overlap(a, b, shift, drop);
      if (iou > best.iou || (iou === best.iou && Math.abs(shift) < Math.abs(best.shift))) best = { iou, shift, drop };
    }
  }
  return best;
}

/** sRGB 0..255 to CIE Lab (D65). */
export function lab(r, g, b) {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.95047);
  const y = f(0.2126 * lr + 0.7152 * lg + 0.0722 * lb);
  const z = f((0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** CIE76 colour difference; about 2 is just visible. */
export const deltaE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Pixels of a colour area this close to its palette colour count as part of it. */
const NEAR = 20;
/** Smaller areas (share of the drawing's pixels) are too thin to compare. */
const LARGE = 0.04;

/**
 * Compares each colour area of the drawing with the model at the same place.
 * An area is every pixel of `drawing` near its palette colour, away from the
 * border of that area, where the model is solid too.
 * @returns {Record<string, { deltaE: number, drawing: string, model: string, pixels: number }>}
 */
export function compareColors(drawing, model, { shift, drop }, palette) {
  const { width, height } = drawing;
  const areas = Object.entries(palette).map(([name, hex]) => ({ name, lab: lab(...parse(hex)) }));
  const of = new Int8Array(width * height).fill(-1);
  let solid = 0;
  for (let i = 0; i < width * height; i++) {
    if (drawing.data[i * 4 + 3] < SOLID) continue;
    solid++;
    const c = lab(drawing.data[i * 4], drawing.data[i * 4 + 1], drawing.data[i * 4 + 2]);
    let best = NEAR;
    areas.forEach((a, k) => {
      const d = deltaE(c, a.lab);
      if (d < best) {
        best = d;
        of[i] = k;
      }
    });
  }
  const sums = areas.map(() => ({ n: 0, a: [0, 0, 0], b: [0, 0, 0] }));
  const edge = 2;
  for (let y = edge; y < height - edge; y++) {
    for (let x = edge; x < width - edge; x++) {
      const i = y * width + x, k = of[i];
      if (k < 0 || of[i - edge] !== k || of[i + edge] !== k || of[i - edge * width] !== k || of[i + edge * width] !== k) continue;
      const mx = x - shift;
      const my = y - drop;
      if (mx < 0 || mx >= model.width || my < 0 || my >= model.height) continue;
      const j = my * model.width + mx;
      if (model.data[j * 4 + 3] < SOLID) continue;
      const s = sums[k];
      s.n++;
      for (let c = 0; c < 3; c++) {
        s.a[c] += drawing.data[i * 4 + c];
        s.b[c] += model.data[j * 4 + c];
      }
    }
  }
  const hex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  const out = {};
  areas.forEach(({ name }, k) => {
    const { n, a, b } = sums[k];
    if (n < solid * LARGE) return;
    const mean = (v) => v.map((c) => c / n);
    out[name] = { deltaE: Math.round(deltaE(lab(...mean(a)), lab(...mean(b))) * 10) / 10, drawing: hex(mean(a)), model: hex(mean(b)), pixels: n };
  });
  return out;
}

/** Limits of docs/design/3d.md §7.6. */
export const LIMITS = { front: 0.82, side: 0.75, deltaE: 14 };

/** What misses the limits, in words; empty when all is well. */
export function misses(report) {
  const out = [];
  if (report.iou.front < LIMITS.front) out.push(`front outline ${report.iou.front} < ${LIMITS.front}`);
  if (report.iou.side < LIMITS.side) out.push(`side outline ${report.iou.side} < ${LIMITS.side}`);
  for (const [view, areas] of Object.entries(report.colors)) {
    for (const [name, area] of Object.entries(areas)) if (area.deltaE > LIMITS.deltaE) out.push(`${name} (${view}) ΔE ${area.deltaE} > ${LIMITS.deltaE}`);
  }
  return out;
}

/** `--only a,b --lineup` as an object; throws on anything unknown. */
export function parseArgs(argv, ids) {
  const out = { only: ids, lineup: false, look: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--lineup") out.lineup = true;
    else if (argv[i] === "--look") out.look = true;
    else if (argv[i] === "--only" && argv[i + 1]) {
      out.only = argv[++i].split(",");
      for (const id of out.only) if (!ids.includes(id)) throw new Error(`No model "${id}"; there are: ${ids.join(", ")}`);
    } else throw new Error(`Unknown option ${argv[i]} (use --only <ids>, --lineup, --look)`);
  }
  return out;
}
