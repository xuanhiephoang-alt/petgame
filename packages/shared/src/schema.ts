/**
 * Synced world state. Shared so the server encodes and the client decodes
 * with the same definitions (and the client gets typed state callbacks).
 */
import { schema, t, type SchemaType } from "@colyseus/schema";
import type { HairStyle } from "./wardrobe.ts";

/** A pal a player has captured (their party). */
export const OwnedPal = schema(
  {
    id: t.string(),
    speciesId: t.string(),
    level: t.number(),
    xp: t.number(),
    /** "" (resting in the party), "follow" or "work". */
    assignment: t.string(),
    /** Caught while it was a region's pack leader (alphas.ts): shown with a ★, nothing more. */
    alpha: t.boolean(),
  },
  "OwnedPal",
);
export type OwnedPal = SchemaType<typeof OwnedPal>;

export const Player = schema(
  {
    name: t.string(),
    x: t.number(),
    y: t.number(),
    color: t.number(),
    hp: t.number(),
    maxHp: t.number(),
    pals: t.array(OwnedPal),
    /** Id of the OwnedPal currently following the player ("" = none). */
    activePalId: t.string(),
    hasBase: t.boolean(),
    baseX: t.number(),
    baseY: t.number(),
    wood: t.number(),
    stone: t.number(),
    berries: t.number(),
    baseLevel: t.number(),
    greatBalls: t.number(),
    snacks: t.number(),
    /** Gear: 1 once crafted. */
    raft: t.number(),
    /** Looks: hairstyle (HAIR_STYLES), hair color and skin tone (indexes, see wardrobe.ts). */
    hair: t.string<HairStyle>(),
    hairColor: t.number(),
    skin: t.number(),
    /** Worn: an outfit, a hat ("" none) and a weapon ("" bare hands), WEARABLES ids. */
    outfit: t.string(),
    hat: t.string(),
    weapon: t.string(),
    /** Ids of the clothes, hats and weapons the player owns. */
    wardrobe: t.array("string"),
    /** Position in the quest chain (QUESTS index) and progress toward its goal. */
    questIndex: t.number(),
    questProgress: t.number(),
    /** Whether the following pal uses its skills on its own (else only when ordered, keys 1-3). */
    palAuto: t.boolean(),
    /** Waiting to reconnect after the connection dropped (RECONNECT_GRACE_MS): frozen, and nothing targets or hurts them or their pals. */
    offline: t.boolean(),
    /** Sheltered because the page is hidden (T24b); offline is true too. Display only. */
    away: t.boolean(),
  },
  "Player",
);
export type Player = SchemaType<typeof Player>;

export const WildPal = schema(
  {
    speciesId: t.string(),
    x: t.number(),
    y: t.number(),
    hp: t.number(),
    maxHp: t.number(),
    level: t.number(),
    /** True while it is chasing someone (fighting back or hunting). */
    angry: t.boolean(),
    /** About to strike: "bite" (crouching, WILD_WINDUP_MS), "stomp" (the boss rearing up) or "skill" (casting one), "" otherwise. */
    windup: t.string<"" | "bite" | "stomp" | "skill">(),
    /** Reeling at 1 HP (DIZZY_MS): easy to catch, one more hit knocks it out. */
    dizzy: t.boolean(),
    /** The world boss: much bigger, cannot be captured, can be defeated. */
    boss: t.boolean(),
    /** A region's pack leader (alphas.ts): bigger and tougher, guards its lair. */
    alpha: t.boolean(),
  },
  "WildPal",
);
export type WildPal = SchemaType<typeof WildPal>;

/** A captured pal out in the world (following or working). Keyed by OwnedPal id. */
export const Companion = schema(
  {
    ownerId: t.string(),
    speciesId: t.string(),
    x: t.number(),
    y: t.number(),
    level: t.number(),
    /** "follow" or "work". */
    mode: t.string(),
    hp: t.number(),
    maxHp: t.number(),
    /** Its OwnedPal was caught as a pack leader: the name tag shows a ★. Set once when it comes out, like `mode`. */
    alpha: t.boolean(),
  },
  "Companion",
);
export type Companion = SchemaType<typeof Companion>;

/** A closed treasure chest. Opened chests are removed and come back later. */
export const Chest = schema(
  {
    x: t.number(),
    y: t.number(),
  },
  "Chest",
);
export type Chest = SchemaType<typeof Chest>;

/** A fruit bush with ripe berries. Picked bushes are removed and regrow later. */
export const Fruit = schema(
  {
    x: t.number(),
    y: t.number(),
  },
  "Fruit",
);
export type Fruit = SchemaType<typeof Fruit>;

export const GameState = schema(
  {
    players: t.map(Player),
    pals: t.map(WildPal),
    companions: t.map(Companion),
    chests: t.map(Chest),
    fruits: t.map(Fruit),
    /** Trees chopped down and rocks broken (nodeId(index) of gathering.ts), until they grow back. */
    felled: t.map("boolean"),
    /** Time of day in [0, 1): see daycycle.ts. */
    dayTime: t.number(),
  },
  "GameState",
);
export type GameState = SchemaType<typeof GameState>;
