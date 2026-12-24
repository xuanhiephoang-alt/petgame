/** What a model is built as: a round crown, a tiered pine, a palm, a cactus, a bush or a rock. */
export type NatureKind = "round" | "pine" | "palm" | "cactus" | "bush" | "rock";

export interface NatureEntry {
  kind: NatureKind;
  /** How tall it stands at scale 1 (world px). */
  height: number;
}

/**
 * Every tree, bush and rock of the world layout (worldgen.ts), by its model name.
 * The heights are those of the 2D client (HEIGHT in packages/client/src/game/art/nature.ts).
 */
export const NATURE: Record<string, NatureEntry> = {
  Tree_1_A: { kind: "round", height: 112 },
  Tree_1_B: { kind: "round", height: 108 },
  Tree_2_A: { kind: "round", height: 128 },
  Tree_2_C: { kind: "round", height: 124 },
  Tree_3_A: { kind: "round", height: 116 },
  Tree_7_A: { kind: "round", height: 120 },
  Tree_4_A: { kind: "pine", height: 102 },
  Tree_4_B: { kind: "pine", height: 118 },
  Tree_5_A: { kind: "pine", height: 122 },
  Tree_6_A: { kind: "pine", height: 96 },
  Palm: { kind: "palm", height: 132 },
  Cactus: { kind: "cactus", height: 58 },
  Bush_1_A: { kind: "bush", height: 30 },
  Bush_1_C: { kind: "bush", height: 32 },
  Bush_2_A: { kind: "bush", height: 34 },
  Bush_2_C: { kind: "bush", height: 32 },
  Bush_4_A: { kind: "bush", height: 26 },
  Rock_1_A: { kind: "rock", height: 17 },
  Rock_1_E: { kind: "rock", height: 30 },
  Rock_2_A: { kind: "rock", height: 11 },
  Rock_3_A: { kind: "rock", height: 25 },
  Rock_3_E: { kind: "rock", height: 32 },
  Rock_5_A: { kind: "rock", height: 9 },
};
