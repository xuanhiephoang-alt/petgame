import type { Bone, Vec3 } from "../lib/index.ts";

/** Body plans: which bones a pal has and how they hang together (docs/design/3d.md §7.3). */
export type Plan = "biped" | "quad" | "frog" | "lizard" | "float" | "flyer" | "crab";

/** `[bone, parent]`. "*" stands for both sides: L (+x, the creature's left) and R. */
const TREES: Record<Plan, [string, string][]> = {
  biped: [
    ["chest", "hips"], ["head", "chest"], ["jaw", "head"], ["eye*", "head"], ["ear*", "head"], ["top1", "head"], ["top2", "top1"],
    ["arm*", "chest"], ["leg*1", "hips"], ["leg*2", "leg*1"], ["tail1", "hips"], ["tail2", "tail1"], ["tail3", "tail2"], ["tail4", "tail3"],
  ],
  quad: [
    ["spine", "hips"], ["chest", "spine"], ["neck", "chest"], ["head", "neck"], ["jaw", "head"], ["eye*", "head"], ["ear*", "head"],
    ["top1", "head"], ["top2", "top1"], ["legF*1", "chest"], ["legF*2", "legF*1"], ["legB*1", "hips"], ["legB*2", "legB*1"],
    ["tail1", "hips"], ["tail2", "tail1"], ["tail3", "tail2"],
  ],
  frog: [
    ["chest", "hips"], ["head", "chest"], ["throat", "head"], ["jaw", "head"], ["eye*", "head"], ["collar", "chest"], ["top1", "head"], ["top2", "top1"],
    ["arm*", "chest"], ["hand*", "arm*"], ["leg*1", "hips"], ["leg*2", "leg*1"],
  ],
  lizard: [
    ["spine", "hips"], ["chest", "spine"], ["neck", "chest"], ["head", "neck"], ["jaw", "head"], ["eye*", "head"],
    ["legF*1", "chest"], ["legF*2", "legF*1"], ["legB*1", "hips"], ["legB*2", "legB*1"],
    ["tail1", "hips"], ["tail2", "tail1"], ["tail3", "tail2"], ["tail4", "tail3"], ["tail5", "tail4"],
  ],
  float: [["jaw", "hips"], ["eye*", "hips"], ["fin*", "hips"], ["tail1", "hips"], ["tail2", "tail1"], ["top1", "hips"], ["top2", "top1"]],
  flyer: [
    ["chest", "hips"], ["head", "chest"], ["jaw", "head"], ["eye*", "head"], ["ant*1", "head"], ["ant*2", "ant*1"],
    ["wing*1", "chest"], ["wing*2", "chest"], ["arm*", "chest"], ["leg*", "hips"],
  ],
  crab: [
    ["jaw", "hips"], ["stalk*", "hips"], ["eye*", "stalk*"], ["claw*1", "hips"], ["claw*2", "claw*1"], ["claw*3", "claw*2"],
    ["legF*1", "hips"], ["legF*2", "legF*1"], ["legM*1", "hips"], ["legM*2", "legM*1"], ["legB*1", "hips"], ["legB*2", "legB*1"], ["top1", "hips"],
  ],
};

/** Every bone name of a plan, parents first. */
export function planBones(plan: Plan): { name: string; parent?: string }[] {
  const out: { name: string; parent?: string }[] = [{ name: "root" }, { name: "hips", parent: "root" }];
  for (const [name, parent] of TREES[plan]) {
    if (!name.includes("*")) out.push({ name, parent });
    else for (const side of ["L", "R"]) out.push({ name: name.replace("*", side), parent: parent.replace("*", side) });
  }
  // A pair may be listed before the rest of its parent chain: put parents first.
  const done = new Set<string>(), sorted: typeof out = [];
  while (sorted.length < out.length) {
    for (const b of out) {
      if (done.has(b.name) || (b.parent !== undefined && !done.has(b.parent))) continue;
      sorted.push(b);
      done.add(b.name);
    }
  }
  return sorted;
}

/**
 * The skeleton of one pal. `joints` places each bone in the standing pose;
 * paired bones are given once with "*", for the left side. The root sits at the origin.
 */
export function skeleton(plan: Plan, joints: Record<string, Vec3>): Bone[] {
  const used = new Set<string>();
  const bones = planBones(plan).map(({ name, parent }): Bone => {
    if (name === "root") return { name, at: [0, 0, 0] };
    let at = joints[name];
    if (at) used.add(name);
    else {
      const key = Object.keys(joints).find((k) => k.includes("*") && (k.replace("*", "L") === name || k.replace("*", "R") === name));
      if (!key) throw new Error(`Bone ${name} of plan ${plan} has no place`);
      used.add(key);
      const p = joints[key]!;
      at = key.replace("*", "L") === name ? p : [-p[0], p[1], p[2]];
    }
    return { name, parent, at };
  });
  for (const key of Object.keys(joints)) if (!used.has(key)) throw new Error(`Plan ${plan} has no bone ${key}`);
  return bones;
}
