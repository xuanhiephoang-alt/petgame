import { parsePal, type PalEntry, type PalModel } from "./models.ts";
import { placeholderRig } from "./placeholder.ts";
import { modelRig } from "./rig.ts";
import type { PalModelId, PalRig } from "./types.ts";

export { restingMotion } from "./types.ts";
export type { PalModelId, PalMotion, PalRig } from "./types.ts";

const models = new Map<PalModelId, PalModel>();

/**
 * Loads every pal GLB. A missing or broken one is replaced by a stand-in; never rejects.
 * `base` is the folder with index.json.
 */
export async function loadPalModels(base = `${import.meta.env.BASE_URL}assets/models/pals/`): Promise<void> {
  const get = async (file: string): Promise<Response> => {
    const res = await fetch(base + file);
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
    return res;
  };
  let index: Record<string, PalEntry>;
  try {
    index = (await (await get("index.json")).json()) as Record<string, PalEntry>;
    if (!index || typeof index !== "object") throw new Error("index.json: not a list of models");
  } catch (err) {
    console.warn("Pal models not loaded, using stand-ins", err);
    return;
  }
  await Promise.all(Object.entries(index).map(async ([id, entry]) => {
    try {
      models.set(id, await parsePal(await (await get(entry.file)).arrayBuffer(), entry));
    } catch (err) {
      console.warn(`Model of ${id} not loaded, using a stand-in`, err);
    }
  }));
}

/** Makes a pal `height` units tall. Works before and without loadPalModels, with a stand-in shape. */
export function createPalRig(id: PalModelId, height: number): PalRig {
  const model = models.get(id);
  return model ? modelRig(id, model, height) : placeholderRig(id, height);
}
