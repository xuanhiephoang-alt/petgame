/**
 * Builds the pal models: `npm run models [-- --only emberpup,voltmouse]`.
 * Writes <id>.glb and index.json into packages/client/public/assets/models/pals/.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildModel, heightOf, writeGlb, type Bone, type BuiltMesh } from "./lib/index.ts";
import { PALS } from "./pals/index.ts";

const OUT = fileURLToPath(new URL("../../packages/client/public/assets/models/pals/", import.meta.url));

/** Makes the model exactly one unit tall with its lowest point on the ground. */
function fit(meshes: BuiltMesh[], bones: Bone[]): { meshes: BuiltMesh[]; bones: Bone[]; scale: number } {
  const { min, max } = heightOf(meshes);
  const scale = 1 / (max - min);
  return {
    scale,
    meshes: meshes.map((m) => ({ ...m, positions: m.positions.map((v, i) => (i % 3 === 1 ? Math.min(1, (v - min) * scale) : v * scale)) })),
    bones: bones.map((b): Bone => (b.name === "root" ? b : { ...b, at: [b.at[0] * scale, (b.at[1] - min) * scale, b.at[2] * scale] })),
  };
}

const at = process.argv.indexOf("--only");
const only = at >= 0 ? process.argv[at + 1]!.split(",") : undefined;
for (const id of only ?? []) if (!PALS.some((p) => p.id === id)) throw new Error(`No model ${id}; there are: ${PALS.map((p) => p.id).join(", ")}`);

const file = join(OUT, "index.json");
const index: Record<string, unknown> = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>) : {};
for (const pal of PALS) {
  if (only && !only.includes(pal.id)) continue;
  const start = Date.now();
  const built = await buildModel(pal.spec);
  const { meshes, bones, scale } = fit(built, pal.spec.skeleton!);
  const bytes = await writeGlb(join(OUT, `${pal.id}.glb`), [{ name: pal.id, meshes, skeleton: bones }]);
  const tris = [0, 1].map((lod) => meshes.filter((m) => m.lod === lod).reduce((n, m) => n + m.indices.length / 3, 0));
  index[pal.id] = {
    file: `${pal.id}.glb`, plan: pal.plan, bones: bones.map((b) => b.name), tris, bytes,
    radius: Math.round(pal.radius * scale * 1000) / 1000, eye: pal.eye,
  };
  console.log(`${pal.id}: ${tris.join(" / ")} triangles, ${(bytes / 1024).toFixed(1)} kB, was ${(1 / scale).toFixed(3)} tall, ${Date.now() - start} ms`);
}
const sorted = Object.fromEntries(Object.entries(index).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(file, `${JSON.stringify(sorted, null, 2)}\n`);
