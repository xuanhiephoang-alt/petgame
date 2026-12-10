import { COMPANION_DAMAGE } from "./constants.ts";

/** The highest level a pal reaches; XP over it is dropped (addXp). */
export const MAX_LEVEL = 30;
/** XP a companion earns for each hit it lands. */
export const XP_PER_HIT = 4;
/** XP the following companion earns when its owner captures a level 1 pal (finishXp raises it with the pal's level). */
export const XP_PER_CAPTURE = 25;
/** XP a working pal earns per item it produces. */
export const XP_PER_WORK = 2;
/** XP the following companion earns when its owner knocks out a level 1 wild pal (finishXp raises it with the pal's level). */
export const XP_PER_KNOCKOUT = 12;

/** XP from level L to L+1 = XP_CURVE × L^XP_CURVE_POWER, rounded (xpToNext): 13 at level 1, 191 at 6, 681 at 14. */
export const XP_CURVE = 13;
/** How fast the XP per level grows (see XP_CURVE): 1.5 keeps the first levels quick (level 2 within the first fight) and level 20+ a long-term goal. */
export const XP_CURVE_POWER = 1.5;
/** Finishing XP grows this many percent for each level of the wild pal above 1. */
export const XP_PERCENT_PER_WILD_LEVEL = 10;

/** XP needed to go from `level` to `level + 1`. */
export function xpToNext(level: number): number {
  return Math.round(XP_CURVE * Math.pow(level, XP_CURVE_POWER));
}

/**
 * XP for finishing off (knocking out or catching) a wild pal of level `wildLevel`: `base` at level 1, and
 * XP_PERCENT_PER_WILD_LEVEL percent of it more for each level above. Whole percents, multiplied before the
 * division, so a half rounds up exactly (a level 14 catch: 57.5 -> 58). A level that is not a number, or
 * is below 1, counts as 1.
 */
export function finishXp(base: number, wildLevel: number): number {
  const level = Number.isFinite(wildLevel) ? Math.max(1, Math.floor(wildLevel)) : 1;
  return Math.round((base * (100 + XP_PERCENT_PER_WILD_LEVEL * (level - 1))) / 100);
}

export interface LevelState {
  level: number;
  xp: number;
}

/** Adds XP, levelling up as many times as it covers. Caps at MAX_LEVEL. */
export function addXp(state: LevelState, gained: number): LevelState & { levelsGained: number } {
  let { level, xp } = state;
  xp += Math.max(0, gained);
  let levelsGained = 0;
  while (level < MAX_LEVEL && xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level += 1;
    levelsGained += 1;
  }
  if (level >= MAX_LEVEL) xp = 0;
  return { level, xp, levelsGained };
}

/** Damage a companion deals per hit: +15% per level above 1. */
export function companionDamage(level: number): number {
  return Math.round(COMPANION_DAMAGE * (1 + 0.15 * (level - 1)));
}

/** Wild pals get 20% more HP per level above 1. */
export function scaledMaxHp(baseHp: number, level: number): number {
  return Math.round(baseHp * (1 + 0.2 * (level - 1)));
}

/** Higher-level wild pals are harder to catch (-6% catch rate per level, floor 30% of base). */
export function levelCatchRate(catchRate: number, level: number): number {
  return catchRate * Math.max(0.3, 1 - 0.06 * (level - 1));
}

/** Highest wild level at a spot: 6 near the spawn, up to 14 at the edges (see dangerAt). */
export function wildMaxLevel(danger: number): number {
  return 6 + Math.round(Math.min(1, Math.max(0, danger)) * 8);
}

/** Wild pal level, weighted toward low levels. `roll` is in [0, 1). */
export function rollWildLevel(roll: number, maxLevel = 6): number {
  return 1 + Math.floor(Math.pow(roll, 2) * maxLevel);
}
