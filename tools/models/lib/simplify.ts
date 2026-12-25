import { MeshoptSimplifier } from "meshoptimizer";

const COLOR_WEIGHT = 0.6, NORMAL_WEIGHT = 0.3;

/**
 * Marks points along the colour borders that must stay, about `apart` from each
 * other. A border on a flat place costs the simplifier nothing to straighten,
 * so without this a round patch turns into a pentagon.
 */
function borderPosts(mesh: { positions: Float32Array; colors: Float32Array }, apart: number): Uint8Array {
  const count = mesh.positions.length / 3, lock = new Uint8Array(count);
  const twins = new Map<string, number[]>();
  for (let i = 0; i < count; i++) {
    const key = `${mesh.positions[i * 3]},${mesh.positions[i * 3 + 1]},${mesh.positions[i * 3 + 2]}`;
    const list = twins.get(key);
    if (list) list.push(i);
    else twins.set(key, [i]);
  }
  const posts: number[] = [];
  for (const list of twins.values()) {
    const a = list[0]!;
    const differs = list.some((b) => [0, 1, 2].some((c) => Math.abs(mesh.colors[a * 3 + c]! - mesh.colors[b * 3 + c]!) > 0.03));
    if (!differs) continue;
    const at = (i: number, c: number): number => mesh.positions[i * 3 + c]!;
    if (posts.some((p) => (at(p, 0) - at(a, 0)) ** 2 + (at(p, 1) - at(a, 1)) ** 2 + (at(p, 2) - at(a, 2)) ** 2 < apart * apart)) continue;
    posts.push(a);
    for (const i of list) lock[i] = 1;
  }
  return lock;
}

/**
 * Fewer triangles, keeping the shape, the colour borders and the shading.
 * Returns new indices into the same vertices. `target` is in triangles;
 * colour borders keep a corner at least every `apart` units.
 */
export async function simplify(
  mesh: { positions: Float32Array; normals: Float32Array; colors: Float32Array; indices: Uint32Array }, target: number, apart: number,
): Promise<Uint32Array> {
  await MeshoptSimplifier.ready;
  const count = mesh.positions.length / 3;
  const attributes = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    attributes.set(mesh.colors.subarray(i * 3, i * 3 + 3), i * 6);
    attributes.set(mesh.normals.subarray(i * 3, i * 3 + 3), i * 6 + 3);
  }
  // meshoptimizer throws when asked for more indices than there are.
  const want = Math.min(mesh.indices.length, Math.floor(target) * 3);
  const weights = [COLOR_WEIGHT, COLOR_WEIGHT, COLOR_WEIGHT, NORMAL_WEIGHT, NORMAL_WEIGHT, NORMAL_WEIGHT];
  const lock = borderPosts(mesh, apart);
  const run = (error: number): Uint32Array => MeshoptSimplifier.simplifyWithAttributes(
    mesh.indices, mesh.positions, 3, attributes, 6, weights, lock, want, error, ["RegularizeLight"])[0];
  let out = run(0.03);
  // Many borders can hold the count up; allow a bigger error rather than miss the budget.
  if (out.length > want * 1.05) out = run(0.2);
  return out;
}
