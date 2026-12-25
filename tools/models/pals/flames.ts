import { mix, op, part, prim, smoothstep, type Layer, type Part, type Sdf, type Vec3 } from "../lib/index.ts";

/** One tongue of fire. Tongues of a group share a bone. */
export interface Tongue {
  base: Vec3;
  tip: Vec3;
  radius: number;
  lean?: Vec3;
  /** Above 1 the point is drawn out long and thin. */
  taper?: number;
  bone: string;
  /** Tongues of the same group melt into one flame around the first one: they share its axis and its hot heart. */
  group?: string;
  /** Lowest and highest point of the flame, when it reaches further down than `base`. */
  low?: number; high?: number;
}

/**
 * The "glow" layer made of flames. The material wants to know of every point
 * how high up its flame it is (uv.x), and how far from the flame's axis:
 * the direction is stored as the normal, the distance in flame widths as uv.y.
 */
export function flames(list: Tongue[], colors: { root: Vec3; tip: Vec3 }, more: { detail?: number; blend?: number; roots?: Part[] } = {}): Layer {
  const shapes = list.map((t) => prim.flame(t.base, t.tip, t.radius, t.lean, t.taper));
  const heads = list.map((t) => (t.group ? list.findIndex((o) => o.group === t.group) : list.indexOf(t)));
  const nearest = (x: number, y: number, z: number): Tongue => {
    let best = Infinity, at = 0;
    shapes.forEach((f: Sdf, i) => {
      const d = f(x, y, z);
      if (d < best) {
        best = d;
        at = i;
      }
    });
    return list[heads[at]!]!;
  };
  const climb = (t: Tongue, y: number): number => {
    const low = t.low ?? t.base[1] - t.radius, high = t.high ?? t.tip[1];
    return (y - low) / (high - low);
  };
  /** From the axis of the flame, level, to a point. */
  const away = (t: Tongue, x: number, y: number, z: number): [number, number] => {
    const k = Math.max(0, Math.min(1, (y - t.base[1]) / (t.tip[1] - t.base[1] || 1))), lean = t.lean ?? [0, 0, 0], push = Math.sin(Math.PI * k) * 0.9;
    return [x - (t.base[0] + (t.tip[0] - t.base[0]) * k + lean[0] * push), z - (t.base[2] + (t.tip[2] - t.base[2]) * k + lean[2] * push)];
  };
  // Each group is one part, so that its tongues melt together.
  const parts: Part[] = [];
  heads.forEach((head, i) => {
    if (head !== i) return;
    const mine = shapes.filter((_, k) => heads[k] === i);
    parts.push(part(`flame${i}`, mine.length > 1 ? op.smoothUnion(more.blend ?? 0.022, ...mine) : mine[0]!, { bone: list[i]!.bone, tau: 0.05 }));
  });
  return {
    name: "glow",
    detail: more.detail,
    parts: [...parts, ...(more.roots ?? [])],
    color: ([x, y, z]) => mix(colors.root, colors.tip, smoothstep(0.12, 0.85, climb(nearest(x, y, z), y))),
    surface: ([x, y, z]) => {
      const t = nearest(x, y, z), [dx, dz] = away(t, x, y, z);
      return [climb(t, y), Math.min(1, Math.hypot(dx, dz) / t.radius / 2)];
    },
    normal: ([x, y, z]) => {
      const [dx, dz] = away(nearest(x, y, z), x, y, z), l = Math.hypot(dx, dz) || 1;
      return [dx / l, 0, dz / l];
    },
  };
}
