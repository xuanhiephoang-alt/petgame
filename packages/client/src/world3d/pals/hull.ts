import { Vector3, type BufferGeometry } from "three";
import type { Skel } from "./skel.ts";

/** Loose ends are soft: they may press into the ground by GIVE before they carry the body. */
const LOOSE = /^(ear|arm|tail|top|fin|jaw|eye|wing)/, GIVE = 0.018;

/** The outermost points of a body, each tied to the bone it follows most. `give`: how deep each may sink. */
export interface Hull { bones: Uint8Array; points: Float32Array; give: Float32Array }

/** Picks, for every bone, its outermost point in 26 directions. */
export function hullOf(geometry: BufferGeometry, names: string[]): Hull {
  const at = geometry.getAttribute("position"), index = geometry.getAttribute("skinIndex"), weight = geometry.getAttribute("skinWeight");
  const best = new Map<string, { bone: number; far: number; vertex: number }>();
  for (let i = 0; i < at.count; i++) {
    let c = 0;
    for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, c)) c = k;
    const bone = index.getComponent(i, c);
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
    for (let d = 0; d < 27; d++) {
      const dx = (d % 3) - 1, dy = (Math.floor(d / 3) % 3) - 1, dz = Math.floor(d / 9) - 1;
      if (!dx && !dy && !dz) continue;
      const far = x * dx + y * dy + z * dz, key = `${bone}/${d}`, known = best.get(key);
      if (!known) best.set(key, { bone, far, vertex: i });
      else if (far > known.far) {
        known.far = far;
        known.vertex = i;
      }
    }
  }
  const picked = [...new Map([...best.values()].map((b) => [b.vertex, b])).values()];
  const hull: Hull = { bones: new Uint8Array(picked.length), points: new Float32Array(picked.length * 3), give: new Float32Array(picked.length) };
  picked.forEach((b, i) => {
    hull.bones[i] = b.bone;
    hull.give[i] = LOOSE.test(names[b.bone]!) ? GIVE : 0;
    hull.points.set([at.getX(b.vertex), at.getY(b.vertex), at.getZ(b.vertex)], i * 3);
  });
  return hull;
}

const p = new Vector3();
/** Height of the lowest hull point in the pose of the last `skel.update()`. */
export function lowestOf(hull: Hull, skel: Skel): number {
  let low = Infinity;
  for (let i = 0; i < hull.bones.length; i++) {
    const bone = hull.bones[i]!;
    p.fromArray(hull.points, i * 3).sub(skel.joints[bone]!.at).applyMatrix4(skel.frames[bone]!);
    low = Math.min(low, p.y + hull.give[i]!);
  }
  return low;
}
