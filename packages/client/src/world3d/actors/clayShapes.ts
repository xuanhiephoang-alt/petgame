import { BoxGeometry, BufferAttribute, Color, Euler, Matrix4, Quaternion, SphereGeometry, Vector3, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Triple = readonly [number, number, number];

/** One lump of clay in its place. */
export interface Lump {
  shape: BufferGeometry;
  color: string | number;
  at?: Triple;
  turn?: Triple;
  size?: Triple | number;
  /** The colour toward its underside, for a little depth; its own, darker, when left out. */
  low?: string | number;
}

/** A ball, or whatever `size` squeezes it to. */
export const ball = (detail = 20): BufferGeometry => new SphereGeometry(0.5, detail, Math.round(detail * 0.7));

/** A box of unit size with round edges: the corners of a fine box drawn in toward a smaller one. */
export function softBox(width: number, height: number, depth: number, round: number): BufferGeometry {
  const g = new BoxGeometry(width, height, depth, 6, 6, 6), p = g.attributes.position, n = g.attributes.normal, v = new Vector3(), core = new Vector3();
  const w = width / 2 - round, h = height / 2 - round, d = depth / 2 - round;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    core.set(Math.max(-w, Math.min(w, v.x)), Math.max(-h, Math.min(h, v.y)), Math.max(-d, Math.min(d, v.z)));
    v.sub(core).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, core.x + v.x * round, core.y + v.y * round, core.z + v.z * round);
  }
  return g;
}

/** Joins lumps into one coloured mesh; their shapes are used up. */
export function clay(lumps: readonly Lump[]): BufferGeometry {
  const matrix = new Matrix4(), at = new Vector3(), turn = new Quaternion(), size = new Vector3(), euler = new Euler();
  const parts = lumps.map((l) => {
    const g = l.shape.index ? l.shape.toNonIndexed() : l.shape;
    if (g !== l.shape) l.shape.dispose();
    const color = new Color(l.color), low = l.low === undefined ? color.clone().multiplyScalar(0.72) : new Color(l.low), c = new Color();
    const n = g.attributes.normal, colors = new Float32Array(n.count * 3);
    at.set(...(l.at ?? [0, 0, 0]));
    turn.setFromEuler(euler.set(...(l.turn ?? [0, 0, 0])));
    if (typeof l.size === "number") size.setScalar(l.size);
    else size.set(...(l.size ?? [1, 1, 1]));
    g.applyMatrix4(matrix.compose(at, turn, size));
    for (let i = 0; i < n.count; i++) {
      c.copy(low).lerp(color, Math.min(1, Math.max(0, n.getY(i) * 0.8 + 0.75)));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new BufferAttribute(colors, 3));
    for (const name of Object.keys(g.attributes)) if (!["position", "normal", "color"].includes(name)) g.deleteAttribute(name);
    return g;
  });
  const whole = mergeGeometries(parts)!;
  for (const g of parts) g.dispose();
  return whole;
}
