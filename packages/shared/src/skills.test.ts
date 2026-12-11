import { describe, expect, it } from "vitest";
import { PAL_SPECIES, getSpecies } from "./pals.ts";
import { DROP_SHELTER_DELAY_MS, TICK_MS } from "./constants.ts";
import { WILD_SKILL_CHANCE, attackLandsWithinMs, wildCastLevel, wildTriesSkill } from "./combat.ts";
import { ALPHA } from "./alphas.ts";
import { BOSS } from "./boss.ts";
import { mulberry32 } from "./noise.ts";
import {
  SKILL_DEFS,
  SKILL_LEVELS,
  WILD_SKILL_MAX_LEVEL,
  getSkill,
  inSkillArea,
  isSupport,
  knownSkills,
  learnset,
  skillPower,
  skillLandsWithinMs,
  skillReach,
  skillTravelMs,
  skillsLearnedBetween,
  wildSkillLevel,
} from "./skills.ts";

describe("skills", () => {
  it("has unique ids and what each shape needs", () => {
    expect(new Set(SKILL_DEFS.map((s) => s.id)).size).toBe(SKILL_DEFS.length);
    for (const s of SKILL_DEFS) {
      expect(s.castMs, s.id).toBeGreaterThan(0);
      expect(s.cooldownMs, s.id).toBeGreaterThan(s.castMs);
      if (!isSupport(s)) expect(s.power, s.id).toBeGreaterThan(0);
      if (["projectile", "lob", "wave"].includes(s.shape)) expect(s.speed, s.id).toBeGreaterThan(0);
      if (s.shape === "cone") expect(s.angle, s.id).toBeGreaterThan(0);
      if (!isSupport(s) && s.shape !== "cone") expect(s.radius, s.id).toBeGreaterThan(0);
      if (["projectile", "lob", "beam", "strike", "zone", "cone", "wave", "melee"].includes(s.shape)) expect(s.range, s.id).toBeGreaterThan(0);
      if (s.shape === "shield") expect(s.shieldMs, s.id).toBeGreaterThan(0);
    }
  });

  it("gives every species three skills, all of them used, the first one at level 1", () => {
    const used = new Set<string>();
    for (const species of PAL_SPECIES) {
      const set = learnset(species);
      expect(set.map((l) => l.level)).toEqual([...SKILL_LEVELS]);
      set.forEach((l) => used.add(l.skill.id));
      expect(isSupport(set[0].skill), species.id).toBe(false); // something to fight with from the start
    }
    expect(used.size).toBe(SKILL_DEFS.length);
  });

  it("learns skills as it levels up", () => {
    const ember = getSpecies("emberpup");
    expect(knownSkills(ember, 1).map((s) => s.id)).toEqual(["ember"]);
    expect(knownSkills(ember, 7).map((s) => s.id)).toEqual(["ember", "fire_breath"]);
    expect(knownSkills(ember, 30).map((s) => s.id)).toEqual(["ember", "fire_breath", "flame_ring"]);
  });

  it("names the skills learned on the way up, however many levels it climbed at once", () => {
    const ember = getSpecies("emberpup");
    const learned = (from: number, to: number) => skillsLearnedBetween(ember, from, to).map((s) => s.id);
    expect(learned(6, 7)).toEqual(["fire_breath"]);
    expect(learned(6, 8)).toEqual(["fire_breath"]); // the gain climbed past the level that teaches it
    expect(learned(7, 8)).toEqual([]);
    expect(learned(1, 30)).toEqual(["fire_breath", "flame_ring"]); // in the order they are learned
    expect(learned(0, 1)).toEqual(["ember"]);
    expect(learned(6, 15)).toEqual(["fire_breath", "flame_ring"]);
    expect(learned(7, 15)).toEqual(["flame_ring"]); // a skill is learned above the starting level, not at it
    expect(learned(14, 15)).toEqual(["flame_ring"]);
    expect(learned(8, 6)).toEqual([]);
    expect(learned(7, 7)).toEqual([]);
    expect(learned(Number.NaN, 30)).toEqual([]); // a message without its starting level announces nothing
  });

  it("hits harder at higher levels", () => {
    const ember = getSkill("ember");
    expect(skillPower(ember, 1)).toBe(ember.power);
    expect(skillPower(ember, 10)).toBe(Math.round(ember.power * (1 + 0.12 * 9)));
    for (let level = 2; level <= 30; level++) expect(skillPower(ember, level)).toBeGreaterThanOrEqual(skillPower(ember, level - 1));
    expect(skillPower(getSkill("meteor"), 15)).toBeGreaterThan(skillPower(getSkill("ember"), 15));
  });

  it("works out a common wild pal's skills at its level up to WILD_SKILL_MAX_LEVEL; a companion's at its own level", () => {
    expect([1, 7, 8, 14, 30].map(wildSkillLevel)).toEqual([1, 7, 8, 8, 8]);
    expect(wildSkillLevel(14)).toBe(WILD_SKILL_MAX_LEVEL);
    expect(skillPower(getSkill("quake"), wildSkillLevel(14))).toBe(33);
    expect(skillPower(getSkill("quake"), 14)).toBe(46); // a level 14 companion
    expect(skillPower(getSkill("frost_breath"), wildSkillLevel(14))).toBe(24);
    expect(skillPower(getSkill("frost_breath"), 14)).toBe(33);
    expect(skillPower(getSkill("healing_rain"), wildSkillLevel(14))).toBe(33); // heals are capped too
  });

  it("travels at its speed, or takes its own time", () => {
    expect(skillTravelMs(getSkill("ember"), 180)).toBe(500);
    expect(skillTravelMs(getSkill("thunder"), 999)).toBe(getSkill("thunder").durationMs);
    expect(skillTravelMs(getSkill("pincer"), 40)).toBe(0);
    expect(skillReach(getSkill("flame_ring"))).toBeLessThan(getSkill("flame_ring").radius!);
  });

  it("covers its area: around where it lands, around the caster, a fan or a line", () => {
    const from = { x: 0, y: 0 }, aim = { x: 100, y: 0 };
    const ember = getSkill("ember");
    expect(inSkillArea(ember, from, aim, { x: 110, y: 0 })).toBe(true);
    expect(inSkillArea(ember, from, aim, { x: 140, y: 0 })).toBe(false);
    expect(inSkillArea(ember, from, aim, { x: 140, y: 0 }, 25)).toBe(true);

    const ring = getSkill("flame_ring");
    expect(inSkillArea(ring, from, aim, { x: -80, y: 30 })).toBe(true);
    expect(inSkillArea(ring, from, aim, { x: 0, y: 120 })).toBe(false);

    const breath = getSkill("fire_breath");
    expect(inSkillArea(breath, from, aim, { x: 60, y: 20 })).toBe(true);
    expect(inSkillArea(breath, from, aim, { x: 0, y: 60 })).toBe(false); // beside, not in front
    expect(inSkillArea(breath, from, aim, { x: -40, y: 0 })).toBe(false); // behind

    const wave = getSkill("tidal_wave");
    expect(inSkillArea(wave, from, aim, { x: 130, y: 20 })).toBe(true); // rolls on past the aim
    expect(inSkillArea(wave, from, aim, { x: 60, y: 60 })).toBe(false);
    expect(inSkillArea(getSkill("pollen"), from, aim, from)).toBe(false);
  });
});

describe("how long an attack takes to land (T25)", () => {
  it("is the cast plus the flight or the duration", () => {
    expect(skillLandsWithinMs(getSkill("blizzard"))).toBe(650 + 700);
    expect(skillLandsWithinMs(getSkill("ember"))).toBe(350 + Math.round((150 / 360) * 1000));
    const noDuration = SKILL_DEFS.find((s) => (s.shape === "melee" || s.shape === "nova") && s.durationMs === undefined)!;
    expect(skillLandsWithinMs(noDuration)).toBe(noDuration.castMs);
  });

  it("is 1350 ms for the longest of all attacks today", () => {
    expect(attackLandsWithinMs(SKILL_DEFS)).toBe(1350);
  });

  it("S1: a boss skill is timed from the boss's centre", () => {
    const bolt = { ...getSkill("ember"), speed: 100 };
    // Longer than every wind-up, so the flight decides.
    expect(attackLandsWithinMs([], [bolt])).toBe(bolt.castMs + Math.round(((skillReach(bolt) + BOSS.radius) / 100) * 1000));
  });

  it("is shorter than DROP_SHELTER_DELAY_MS by at least two ticks, so a dropped connection never calls off a blow", () => {
    // If this fails: a skill or a wind-up got longer. Raise DROP_SHELTER_DELAY_MS or shorten the attack, and say why.
    expect(DROP_SHELTER_DELAY_MS).toBeGreaterThanOrEqual(attackLandsWithinMs(SKILL_DEFS) + 2 * TICK_MS);
  });
});

describe("wildCastLevel", () => {
  // The inline expression of movement.ts before T35.
  const legacyCastLevel = (p: { level: number; boss: boolean; alpha: boolean }) =>
    p.boss ? BOSS.skillLevel : p.alpha ? Math.min(p.level, ALPHA.skillLevel) : wildSkillLevel(p.level);

  it("equals the old branches for every level, boss and pack leader flag (240 cases)", () => {
    let cases = 0;
    for (let level = 1; level <= 60; level++) {
      for (const boss of [false, true]) {
        for (const alpha of [false, true]) {
          expect(wildCastLevel({ level, boss, alpha }), `level ${level} boss ${boss} alpha ${alpha}`).toBe(legacyCastLevel({ level, boss, alpha }));
          cases++;
        }
      }
    }
    expect(cases).toBe(240);
  });

  it("tells the three branches apart with different caps", () => {
    const caps = { wild: 5, alpha: 7, boss: 3 };
    expect(wildCastLevel({ level: 9, boss: false, alpha: false }, caps)).toBe(5);
    expect(wildCastLevel({ level: 4, boss: false, alpha: false }, caps)).toBe(4);
    expect(wildCastLevel({ level: 9, boss: false, alpha: true }, caps)).toBe(7);
    expect(wildCastLevel({ level: 6, boss: false, alpha: true }, caps)).toBe(6);
    expect(wildCastLevel({ level: 2, boss: true, alpha: false }, caps)).toBe(3);
    expect(wildCastLevel({ level: 20, boss: true, alpha: false }, caps)).toBe(3);
    expect(wildCastLevel({ level: 20, boss: true, alpha: true }, caps)).toBe(3);
  });

  it("uses the real caps by default", () => {
    expect(wildCastLevel({ level: 13, boss: false, alpha: false })).toBe(WILD_SKILL_MAX_LEVEL);
    expect(wildCastLevel({ level: 13, boss: true, alpha: false })).toBe(BOSS.skillLevel);
  });
});

describe("wildTriesSkill", () => {
  it("pins the common chance at 6%", () => {
    expect(WILD_SKILL_CHANCE).toBe(0.06);
  });

  it("equals the old test (Math.random() > chance gives up) on seeded draws", () => {
    for (const seed of [1, 2, 3]) {
      const random = mulberry32(seed);
      for (let i = 0; i < 10_000; i++) {
        const r = random();
        for (const alpha of [false, true]) {
          // The old code: `Math.random() > (pal.alpha ? ALPHA.skillChance : 0.06)` returned without a skill.
          expect(wildTriesSkill({ alpha }, () => r)).toBe(!(r > (alpha ? ALPHA.skillChance : 0.06)));
        }
      }
    }
  });

  it("includes the chance itself and nothing above it", () => {
    expect(wildTriesSkill({ alpha: false }, () => WILD_SKILL_CHANCE)).toBe(true);
    expect(wildTriesSkill({ alpha: false }, () => WILD_SKILL_CHANCE + 1e-9)).toBe(false);
    expect(wildTriesSkill({ alpha: true }, () => ALPHA.skillChance)).toBe(true);
    expect(wildTriesSkill({ alpha: true }, () => ALPHA.skillChance + 1e-9)).toBe(false);
  });

  it("gives pack leaders a higher chance", () => {
    expect(wildTriesSkill({ alpha: false }, () => 0.07)).toBe(false);
    expect(wildTriesSkill({ alpha: true }, () => 0.07)).toBe(true);
  });

  it("draws exactly once", () => {
    let draws = 0;
    wildTriesSkill({ alpha: false }, () => (draws++, 0.5));
    expect(draws).toBe(1);
  });
});
