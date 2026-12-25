import { Vector3, type BufferGeometry } from "three";
import type { Skel } from "./skel.ts";

/** Loose ends are soft: they may press into the ground by GIVE before they carry the body. */
const LOOSE = /^(ear|arm|tail|top|fin|jaw|eye|wing)/, GIVE = 0.012;

/** The outermost points of a body, each with its four bones and their weights. `give`: how deep each may sink. */
export interface Hull { bones: Uint8Array; weights: Float32Array; points: Float32Array; give: Float32Array }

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
  const hull: Hull = { bones: new Uint8Array(picked.length * 4), weights: new Float32Array(picked.length * 4), points: new Float32Array(picked.length * 3), give: new Float32Array(picked.length) };
  picked.forEach((b, i) => {
    for (let k = 0; k < 4; k++) {
      hull.bones[i * 4 + k] = index.getComponent(b.vertex, k);
      hull.weights[i * 4 + k] = weight.getComponent(b.vertex, k);
    }
    hull.give[i] = LOOSE.test(names[b.bone]!) ? GIVE : 0;
    hull.points.set([at.getX(b.vertex), at.getY(b.vertex), at.getZ(b.vertex)], i * 3);
  });
  return hull;
}

const p = new Vector3();
/** Height of the lowest hull point in the pose of the last `skel.update()`. */
export function lowestOf(hull: Hull, skel: Skel): number {
  let low = Infinity;
  for (let i = 0; i < hull.give.length; i++) {
    let y = hull.give[i]!;
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const share = hull.weights[k]!, bone = hull.bones[k]!;
      if (share > 0) y += share * p.fromArray(hull.points, i * 3).sub(skel.joints[bone]!.at).applyMatrix4(skel.frames[bone]!).y;
    }
    low = Math.min(low, y);
  }
  return low;
}
