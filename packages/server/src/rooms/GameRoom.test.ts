import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ColyseusTestServer } from "@colyseus/testing";
import { CloseCode, ErrorCode, defineRoom, defineServer } from "colyseus";
import {
  CLOSE_REPLACED,
  Companion,
  EMPTY_WORLD_HOLD_MS,
  COMPANION_FOLLOW_DISTANCE,
  CollisionGrid,
  NavGrid,
  WILD_ATTACK_RANGE,
  type Circle,
  ClientMessage,
  ROOM_NAME,
  ServerMessage,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  XP_PER_CAPTURE,
  XP_PER_KNOCKOUT,
  addXp,
  CAPTURE_NEWS_DELAY_MS,
  captureRevealMs,
  companionMaxHp,
  PLAYER_SPEED,
  distance,
  finishXp,
  fleeSpeed,
  scaledMaxHp,
  xpToNext,
  getSpecies,
  type BossStompMessage,
  type HitMessage,
  type LevelUpMessage,
  type NoticeMessage,
  type ProducedMessage,
  defaultWorld,
  SNACK_XP,
  workerCap,
  PLAYER_MAX_HP,
  PAL_RESPAWN_MS,
  WEARABLES,
  getWearable,
  BERRY_HEAL,
  EAT_COOLDOWN_MS,
  TICK_MS,
  DROP_SHELTER_DELAY_MS,
  WildPal,
  OwnedPal,
  Chest,
  MAX_LEVEL,
  NOTICES,
  MAX_PARTY,
  MAX_PLAYERS,
  PARTY_FULL_TEXT,
  type Player,
  type DamageMessage,
  type SkillCastMessage,
  type HealedMessage,
  getSkill,
  skillPower,
  WILD_SKILL_MAX_LEVEL,
  knownSkills,
  captureChance,
  levelCatchRate,
  ALPHA,
  ALPHAS,
  WILD_CHASE_SPEED_FACTOR,
  alphaLairs,
  BOSS,
  mulberry32,
  QUESTS,
  CHEST_COUNT,
  type ChestOpenedMessage,
  type QuestDoneMessage,
  type HarvestedMessage,
  isSea,
  DEFAULT_WORN,
  STARTER_WARDROBE,
  weaponStats,
  DASH_MS,
  DASH_SPEED,
  DIZZY_RECOVER,
  CRIT_MULTIPLIER,
  NODE_HITS,
  PLAYER_RADIUS,
  gatherNodes,
  nodeId,
  type CaptureResultMessage,
  type DefeatedMessage,
  type GatheredMessage,
  type LungeMessage,
  biomeAt,
  pickSpecies,
  type Biome,
  type Vec2,
  type AimCandidate,
  THROW_RANGE,
  THROW_REACH_SLACK,
  throwTarget,
} from "@petgame/shared";
import { GameRoom, useStore } from "./GameRoom.ts";
import { PathPlanner } from "../ai/pathing.ts";
import { SqliteStore, emptyProfile, type Profile } from "../persistence/store.ts";

// Profiles go to an in-memory database for tests (opened lazily on first join).
process.env.PETGAME_DB = ":memory:";

let colyseus: ColyseusTestServer;

/**
 * Starts the test server on a port picked by the OS. `boot()` ignores its port argument when given
 * a `Server` (it always uses 2568), and `Server.listen` hangs instead of failing when that port is
 * taken, so parallel vitest runs would clash and surface only as "Hook timed out".
 */
async function bootTestServer(): Promise<ColyseusTestServer> {
  const server = defineServer({
    rooms: { [ROOM_NAME]: defineRoom(GameRoom) },
    greet: false,
    gracefullyShutdown: false,
  });
  await server.listen(0, "127.0.0.1");
  const address = server.transport.server?.address();
  if (!address || typeof address !== "object") throw new Error("the test server is not listening on a TCP port");
  server["port"] = address.port; // ColyseusTestServer points its SDK at server["port"], which listen() set to 0
  return new ColyseusTestServer(server);
}

beforeAll(async () => {
  colyseus = await bootTestServer();
  // The first room generates the world and nav grid (~0.45 s, ~1.6 s when busy): pay it here, not in the first test.
  await colyseus.createRoom(ROOM_NAME);
  await colyseus.cleanup();
});
afterAll(() => colyseus?.shutdown());
afterEach(async () => {
  vi.restoreAllMocks();
  await colyseus.cleanup();
});

async function setup(token?: string) {
  const room = await colyseus.createRoom<GameRoom>(ROOM_NAME);
  const client = await colyseus.connectTo(room, { name: "Tester", token });
  await room.waitForNextTimestep();
  const player = room.state.players.get(client.sessionId)!;
  return { room, client, player };
}

/** Places the first wild pal right next to the player and returns its id. */
function palNextTo(room: GameRoom, at: { x: number; y: number }, dx = 30): string {
  const [id, pal] = [...room.state.pals.entries()][0];
  pal.x = at.x + dx;
  pal.y = at.y;
  return id;
}

async function capture(room: GameRoom, client: Awaited<ReturnType<typeof setup>>["client"], at: { x: number; y: number }) {
  const palId = palNextTo(room, at, 60);
  vi.spyOn(Math, "random").mockReturnValue(0); // always below the capture chance
  client.send(ClientMessage.Throw, { palId });
  await client.waitForMessage(ServerMessage.CaptureResult);
  vi.restoreAllMocks();
}

const bossOf = (room: GameRoom) => [...room.state.pals.entries()].find(([, p]) => p.boss);

/**
 * Makes the room's clock advance exactly TICK_MS per tick, however late the real tick runs: Colyseus' Clock reads
 * its own `now` (Date.now) once per tick, so a stall on a busy machine would otherwise jump the room's time by
 * hundreds of ms and move the edges of tests that measure time. Ticks still come at the real 50 ms pace.
 */
function steadyClock(room: GameRoom) {
  const clock = room.clock as any;
  let time: number = clock.currentTime;
  clock.now = () => (time += TICK_MS);
}

const ticks = async (room: GameRoom, n: number) => {
  for (let i = 0; i < n; i++) await room.waitForNextTimestep();
};

describe("party and companions", () => {
  it("adds a captured pal to the party and makes it follow", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);

    expect(player.pals.length).toBe(1);
    expect(player.activePalId).toBe(player.pals[0].id);
    const companion = room.state.companions.get(player.activePalId)!;
    expect(companion.ownerId).toBe(client.sessionId);
    expect(companion.speciesId).toBe(player.pals[0].speciesId);
    expect(player.pals[0].alpha).toBe(false); // a common pal is an explicit false, not undefined
    expect(companion.alpha).toBe(false);
  });

  it("companion walks toward its owner", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    const companion = room.state.companions.get(player.activePalId)!;
    companion.x = player.x - 300;
    companion.y = player.y;
    const before = distance(companion, player);
    await ticks(room, 10);
    expect(distance(companion, player)).toBeLessThan(before - 50);
  });

  it("summon switches or dismisses the companion and ignores unknown ids", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    const first = player.activePalId;

    client.send(ClientMessage.Summon, { palId: "nope" });
    await ticks(room, 2);
    expect(player.activePalId).toBe(first);

    client.send(ClientMessage.Summon, { palId: "" });
    await ticks(room, 2);
    expect(player.activePalId).toBe("");
    expect(room.state.companions.size).toBe(0);

    client.send(ClientMessage.Summon, { palId: first });
    await ticks(room, 2);
    expect(room.state.companions.has(first)).toBe(true);
  });

  it("companion attacks the wild pal its owner hit", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    const targetId = palNextTo(room, player, 30);
    // Keep the rest of the (crowded) world away so the target is the nearest.
    room.state.pals.forEach((pal, id) => {
      if (id !== targetId && distance(pal, player) < 300) pal.x = pal.x < player.x ? player.x - 600 : player.x + 600;
    });
    const hits: HitMessage[] = [];
    client.onMessage(ServerMessage.Hit, (m: HitMessage) => hits.push(m));
    client.send(ClientMessage.Attack);
    // Companion needs to walk over, then attacks once per cooldown.
    for (let i = 0; i < 60 && !hits.some((h) => h.companionId); i++) await room.waitForNextTimestep();
    const companionHit = hits.find((h) => h.companionId);
    expect(companionHit?.palId).toBe(targetId);
    expect(companionHit?.companionId).toBe(player.activePalId);
    expect(room.state.pals.get(targetId)!.hp).toBeGreaterThanOrEqual(1);
  });

  it("removes the companion when its owner leaves", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    expect(room.state.companions.size).toBe(1);
    room.shelterDelayMs = 0; // the goodbye's stand (T93) is not under test here
    await client.leave();
    await ticks(room, 2);
    expect(room.state.companions.size).toBe(0);
  });
});

describe("wild pal levels", () => {
  it("spawns pals with a level and HP scaled to it", async () => {
    const { room } = await setup();
    room.state.pals.forEach((pal) => {
      if (pal.boss || pal.alpha) return; // the boss and pack leaders have their own HP rules
      expect(pal.level).toBeGreaterThanOrEqual(1);
      expect(pal.maxHp).toBe(scaledMaxHp(getSpecies(pal.speciesId).maxHp, pal.level));
    });
  });
});

describe("progression", () => {
  it("captured pals keep the wild level and the follower earns capture XP by that level", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    const follower = player.pals[0];
    expect(follower.level).toBeGreaterThanOrEqual(1);
    // A follower far from the next level (a catch pays 78 at most), so the whole gain shows in its XP.
    follower.level = 10;
    follower.xp = 0;
    await ticks(room, 20); // wait out the throw cooldown
    // The pal the next catch takes is the first one in the world (what `capture` throws at); make it level 8.
    [...room.state.pals.values()][0].level = 8;
    await capture(room, client, player);
    expect(player.pals.length).toBe(2);
    expect(player.pals[1].level).toBe(8);
    expect(follower.xp).toBe(0); // the throw pays nothing: the XP comes once the ball has clicked shut
    await ticks(room, Math.ceil((captureRevealMs(3) + CAPTURE_NEWS_DELAY_MS) / 50) + 3);
    expect(follower.level).toBe(10);
    expect(follower.xp).toBe(finishXp(XP_PER_CAPTURE, 8));
    expect(follower.xp).toBeGreaterThan(XP_PER_CAPTURE);
  });

  it("knocking out a wild pal pays more XP the higher its level", async () => {
    const { room, client, player } = await setup();
    const { owned } = await giveCompanion(room, client, player, "emberpup", 10);
    owned.xp = 0;
    room.state.pals.clear();
    const id = placeWild(room, "leafkit", player);
    const pal = room.state.pals.get(id)!;
    pal.level = 10;
    pal.hp = 1;
    (room as any).daze(id, pal);
    (room as any).knockOut(id, pal, client.sessionId);
    expect(owned.level).toBe(10);
    expect(owned.xp).toBe(finishXp(XP_PER_KNOCKOUT, 10));
    expect(owned.xp).toBeGreaterThan(XP_PER_KNOCKOUT);
  });

  it("feeding a snack tells of the meal first, so a level-up (and its new skill) is the last thing read", async () => {
    const { room, client, player } = await setup();
    const { owned } = await giveCompanion(room, client, player, "emberpup", 6);
    owned.xp = xpToNext(6) - SNACK_XP; // one snack short of level 7, where Phun lửa is learned
    player.snacks = 1;
    player.palAuto = false;
    // What this client reads, in the order it arrives.
    const order: string[] = [];
    client.onMessage(ServerMessage.Notice, (m: NoticeMessage) => order.push(m.text));
    client.onMessage(ServerMessage.LevelUp, (m: LevelUpMessage) => order.push(`LevelUp ${m.fromLevel} -> ${m.level}`));
    client.send(ClientMessage.Feed, { palId: owned.id });
    await client.waitForMessage(ServerMessage.LevelUp);
    await ticks(room, 2);
    expect(player.snacks).toBe(0);
    expect([owned.level, owned.xp]).toEqual([7, 0]);
    expect(order).toEqual([`Emberpup ăn ngon lành! +${SNACK_XP} XP`, "LevelUp 6 -> 7"]); // one LevelUp, and it comes last
  });

  it("a pal at MAX_LEVEL is not fed: no snack is used and the notice says why", async () => {
    const { room, client, player } = await setup();
    const { owned } = await giveCompanion(room, client, player, "emberpup", MAX_LEVEL);
    owned.xp = 0;
    player.snacks = 1;
    player.palAuto = false;
    const notices = collect<NoticeMessage>(client, ServerMessage.Notice);
    const levelUps = collect<LevelUpMessage>(client, ServerMessage.LevelUp);
    client.send(ClientMessage.Feed, { palId: owned.id });
    await ticks(room, 3);
    expect(player.snacks).toBe(1);
    expect([owned.level, owned.xp]).toEqual([MAX_LEVEL, 0]);
    const last = notices.at(-1)!;
    expect(last).toEqual(NOTICES.palMaxLevel("Emberpup", MAX_LEVEL));
    expect(last.text).not.toContain("XP");
    expect(levelUps).toHaveLength(0);
  });

  it("the test hook clears the wild pals around the sender, but never the boss, a pack leader, a pal in a ball or anyone's own pal", async () => {
    vi.stubEnv("PETGAME_DEBUG", "1");
    try {
      const { room, client, player } = await setup();
      const { owned, companion } = await giveCompanion(room, client, player, "emberpup", 6);
      const inner = room as any;
      const [bossId, boss] = bossOf(room)!;
      for (const id of [...room.state.pals.keys()]) if (id !== bossId) room.state.pals.delete(id);
      boss.x = player.x + 150;
      boss.y = player.y;
      const ember = placeWild(room, "emberpup", player, 100);
      const pebble = placeWild(room, "pebblet", player, 600); // right on the edge
      const leaf = placeWild(room, "leafkit", player, 700);
      const leader = placeWild(room, "frostfang", player, 80);
      room.state.pals.get(leader)!.alpha = true;
      const ball = placeWild(room, "bubbloon", player, 120);
      inner.inBall.set(ball, room.clock.currentTime + 5000);
      // The companion is fighting the first one.
      const control = inner.controls.get(client.sessionId);
      control.targetPalId = ember;
      control.aggroUntil = Infinity;
      inner.provoke(ember, { kind: "companion", id: owned.id });
      const before = { quest: [player.questIndex, player.questProgress], wood: player.wood, stone: player.stone, pals: player.pals.length };
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});

      client.send("debug:clearPals");
      await ticks(room, 2);
      for (const gone of [ember, pebble]) {
        expect(room.state.pals.has(gone)).toBe(false);
        expect(inner.brains.has(gone)).toBe(false);
        expect(inner.wildAggro.has(gone)).toBe(false);
      }
      for (const stays of [leaf, leader, bossId, ball]) expect(room.state.pals.has(stays), stays).toBe(true);
      expect(room.state.companions.get(owned.id)).toBe(companion);
      expect(companion.ownerId).toBe(client.sessionId);
      expect([[player.questIndex, player.questProgress], player.wood, player.stone, player.pals.length]).toEqual([before.quest, before.wood, before.stone, before.pals]);
      await ticks(room, 10);
      expect(errors).not.toHaveBeenCalled();
      expect(control.targetPalId === ember && room.state.pals.has(ember)).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("the clear-pals radius is clamped and a bad one falls back to the default", async () => {
    vi.stubEnv("PETGAME_DEBUG", "1");
    try {
      const { room, client, player } = await setup();
      const bossId = bossOf(room)![0];
      const fresh = (inside: number, outside: number) => {
        for (const id of [...room.state.pals.keys()]) if (id !== bossId) room.state.pals.delete(id);
        return [placeWild(room, "leafkit", player, inside), placeWild(room, "pebblet", player, outside)] as const;
      };
      const survivors = async (radius: unknown, inside: number, outside: number) => {
        const [a, b] = fresh(inside, outside);
        client.send("debug:clearPals", { radius });
        await ticks(room, 2);
        return [room.state.pals.has(a), room.state.pals.has(b)];
      };
      expect(await survivors(1e9, 1900, 2100)).toEqual([false, true]); // the cap is 2000
      expect(await survivors(-5, 30, 30)).toEqual([true, true]); // radius 0
      for (const bad of ["far", Number.NaN, Number.POSITIVE_INFINITY]) expect(await survivors(bad, 590, 610), String(bad)).toEqual([false, true]); // the default is 600
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("cleared pals come back through the normal spawner", async () => {
    vi.stubEnv("PETGAME_DEBUG", "1");
    try {
      const { room, client, player } = await setup();
      const bossId = bossOf(room)![0];
      for (const id of [...room.state.pals.keys()]) if (id !== bossId) room.state.pals.delete(id);
      for (let i = 0; i < 3; i++) placeWild(room, "leafkit", player, 50 + i * 20);
      client.send("debug:clearPals");
      await ticks(room, 2);
      const left = room.state.pals.size;
      (room as any).respawnTimer = 0;
      (room as any).wild.tickRespawn(PAL_RESPAWN_MS);
      expect(room.state.pals.size).toBe(left + 1);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("the clear-pals hook is not there on a real server (PETGAME_DEBUG not 1)", async () => {
    vi.stubEnv("PETGAME_DEBUG", undefined);
    try {
      const { room, client, player } = await setup();
      const bossId = bossOf(room)![0];
      for (const id of [...room.state.pals.keys()]) if (id !== bossId) room.state.pals.delete(id);
      const near = placeWild(room, "leafkit", player, 50);
      client.send("debug:clearPals", { radius: 2000 });
      await ticks(room, 3);
      expect(room.state.pals.has(near)).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("the test hook that gives XP goes through the real level-up path", async () => {
    vi.stubEnv("PETGAME_DEBUG", "1"); // the hooks are registered when the room is created
    try {
      const { room, client, player } = await setup();
      const { owned, companion } = await giveCompanion(room, client, player, "emberpup", 6);
      owned.xp = 0;
      const levelUps = collect<LevelUpMessage>(client, ServerMessage.LevelUp);

      // Not an amount, not above zero, not an amount at all: nothing happens.
      for (const message of [{ amount: "lots" }, { amount: -5 }, { amount: 0 }, { amount: Number.POSITIVE_INFINITY }, {}]) client.send("debug:xp", message);
      await ticks(room, 3);
      expect([owned.level, owned.xp]).toEqual([6, 0]);
      expect(levelUps).toHaveLength(0);

      // 450 XP is the 191 for level 7, the 241 for level 8 and 18 over: one gain, two levels, one message.
      client.send("debug:xp", { amount: 450 });
      await client.waitForMessage(ServerMessage.LevelUp);
      await ticks(room, 2);
      expect([owned.level, owned.xp]).toEqual([8, 450 - xpToNext(6) - xpToNext(7)]);
      expect(levelUps).toHaveLength(1);
      expect(levelUps[0]).toMatchObject({ playerId: client.sessionId, palId: owned.id, speciesId: "emberpup", fromLevel: 6, level: 8 });
      expect(companion.level).toBe(8);
      expect(companion.maxHp).toBe(companionMaxHp(getSpecies("emberpup"), 8));
      expect(companion.hp).toBe(companion.maxHp); // levelling up heals
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("the test hook that gives XP is not there on a real server (PETGAME_DEBUG not 1)", async () => {
    vi.stubEnv("PETGAME_DEBUG", undefined); // unset, as in production; the hooks are registered when the room is created
    try {
      const { room, client, player } = await setup();
      const { owned } = await giveCompanion(room, client, player, "emberpup", 6);
      owned.xp = 0;
      player.palAuto = false; // no hits of its own to count
      const levelUps = collect<LevelUpMessage>(client, ServerMessage.LevelUp);
      client.send("debug:xp", { amount: 450 });
      await ticks(room, 5);
      expect([owned.level, owned.xp]).toEqual([6, 0]);
      expect(levelUps).toHaveLength(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("saving", () => {
  it("restores pals, follower, base and resources when rejoining with the same token", async () => {
    const token = "test-token-0123456789";
    const first = await setup(token);
    await capture(first.room, first.client, first.player);
    first.player.wood = 5;
    const palId = first.player.pals[0].id;
    await first.client.leave();
    await colyseus.cleanup();

    const second = await setup(token);
    expect(second.player.pals.map((p) => p.id)).toEqual([palId]);
    expect(second.player.activePalId).toBe(palId);
    expect(second.room.state.companions.has(palId)).toBe(true);
    expect(second.player.wood).toBe(5);
  });

  it("does not save without a token", async () => {
    const first = await setup();
    await capture(first.room, first.client, first.player);
    await first.client.leave();
    await colyseus.cleanup();
    const second = await setup();
    expect(second.player.pals.length).toBe(0);
  });

  it("an old save with more XP than the cheaper curve needs comes back a level up, and its quest counts it", async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const token = "old-xp-token-0123456789";
    const trainer = QUESTS.findIndex((q) => q.id === "trainer"); // "raise a pal to level 5"
    // Saved before the curve got cheaper: level 4 with 159 XP over (the old curve asked 160 for level 5, the new one 104).
    db.save(token, {
      ...emptyProfile("Old"),
      pals: [{ id: "old-leafkit", speciesId: "leafkit", level: 4, xp: 159, assignment: "follow", alpha: false }],
      quest: { index: trainer, progress: 0 },
    });
    const { room, player } = await setup(token);
    const pal = player.pals[0];
    expect([pal.level, pal.xp]).toEqual([5, 159 - xpToNext(4)]);
    const companion = room.state.companions.get(pal.id)!;
    expect(companion.level).toBe(5);
    expect(companion.maxHp).toBe(companionMaxHp(getSpecies("leafkit"), 5));
    expect(player.questIndex).toBe(trainer + 1);
  });

  it("an old save without the mark loads its pals as common pals", async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const token = "old-mark-token-0123456789";
    // Saved before T8: no `alpha` on the pal.
    db.save(token, {
      ...emptyProfile("Old"),
      pals: [{ id: "old-voltmouse", speciesId: "voltmouse", level: 15, xp: 0, assignment: "follow" }],
    } as Profile);
    const { room, player } = await setup(token);
    expect(player.pals[0].alpha).toBe(false);
    expect(room.state.companions.get(player.pals[0].id)!.alpha).toBe(false);
  });
});

describe("base and work", () => {
  it("refuses a base next to the campfire and places one in the open", async () => {
    const { room, client, player } = await setup();
    const notices: string[] = [];
    client.onMessage(ServerMessage.Notice, (m: NoticeMessage) => notices.push(m.text));

    const { campfire } = defaultWorld().layout;
    player.x = campfire.x;
    player.y = campfire.y + 50;
    client.send(ClientMessage.PlaceBase);
    await ticks(room, 3);
    expect(player.hasBase).toBe(false);
    expect(notices.at(-1)).toContain("lửa trại");

    player.x = WORLD_WIDTH / 2;
    player.y = WORLD_HEIGHT / 2 + 150;
    client.send(ClientMessage.PlaceBase);
    await ticks(room, 3);
    expect(player.hasBase).toBe(true);
    expect([player.baseX, player.baseY]).toEqual([WORLD_WIDTH / 2, WORLD_HEIGHT / 2 + 150]);
  });

  it("needs a base before working", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    const notices: string[] = [];
    client.onMessage(ServerMessage.Notice, (m: NoticeMessage) => notices.push(m.text));
    client.send(ClientMessage.Assign, { palId: player.pals[0].id, assignment: "work" });
    await ticks(room, 3);
    expect(player.pals[0].assignment).toBe("follow");
    expect(notices.at(-1)).toContain("đặt trại");
  });

  it("a working pal walks to the base and produces resources", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    player.x = WORLD_WIDTH / 2;
    player.y = WORLD_HEIGHT / 2 + 150;
    client.send(ClientMessage.PlaceBase);
    await ticks(room, 2);
    const pal = player.pals[0];
    client.send(ClientMessage.Assign, { palId: pal.id, assignment: "work" });
    await ticks(room, 2);
    expect(pal.assignment).toBe("work");
    expect(player.activePalId).toBe("");
    const worker = room.state.companions.get(pal.id)!;
    expect(worker.mode).toBe("work");

    // Let it reach its spot, then skip the wait for its next item.
    await ticks(room, 30);
    expect(distance(worker, { x: player.baseX, y: player.baseY })).toBeLessThan(80);
    const produced: ProducedMessage[] = [];
    client.onMessage(ServerMessage.Produced, (m: ProducedMessage) => produced.push(m));
    const before = { wood: player.wood, stone: player.stone, berries: player.berries };
    (room as any).companionTimers.get(pal.id).lastWorkAt = 0;
    await ticks(room, 3);
    expect(produced).toHaveLength(1);
    const resource = produced[0].resource as "wood" | "stone" | "berries";
    expect(player[resource]).toBe(before[resource] + 1);

    // Calling it back stops the work.
    client.send(ClientMessage.Assign, { palId: pal.id, assignment: "" });
    await ticks(room, 2);
    expect(pal.assignment).toBe("");
    expect(room.state.companions.has(pal.id)).toBe(false);
  });
});

describe("crafting", () => {
  async function atCamp() {
    const ctx = await setup();
    ctx.player.x = WORLD_WIDTH / 2;
    ctx.player.y = WORLD_HEIGHT / 2 + 150;
    ctx.client.send(ClientMessage.PlaceBase);
    await ticks(ctx.room, 3);
    expect(ctx.player.hasBase).toBe(true);
    return ctx;
  }

  it("refuses without materials and crafts once they are there", async () => {
    const { room, client, player } = await atCamp();
    const notices: string[] = [];
    client.onMessage(ServerMessage.Notice, (m: NoticeMessage) => notices.push(m.text));
    client.send(ClientMessage.Craft, { recipeId: "great_ball" });
    await ticks(room, 3);
    expect(player.greatBalls).toBe(0);
    expect(notices.at(-1)).toContain("nguyên liệu");

    player.wood = 5;
    player.stone = 5;
    client.send(ClientMessage.Craft, { recipeId: "great_ball" });
    await ticks(room, 3);
    expect(player.greatBalls).toBe(1);
    expect([player.wood, player.stone]).toEqual([2, 3]);
  });

  it("must be crafted at your own camp", async () => {
    const { room, client, player } = await atCamp();
    player.wood = 5;
    player.stone = 5;
    player.x += 400;
    client.send(ClientMessage.Craft, { recipeId: "great_ball" });
    await ticks(room, 3);
    expect(player.greatBalls).toBe(0);
  });

  it("camp upgrades raise the worker cap", async () => {
    const { room, client, player } = await atCamp();
    player.wood = 50;
    player.stone = 50;
    client.send(ClientMessage.Craft, { recipeId: "camp_2" });
    await ticks(room, 3);
    expect(player.baseLevel).toBe(2);
    expect(workerCap(player.baseLevel)).toBe(4);
  });

  it("snacks feed a pal for XP; great balls are used up", async () => {
    const { room, client, player } = await atCamp();
    await capture(room, client, player);
    const pal = player.pals[0];
    player.snacks = 1;
    const before = pal.level * 1e6 + pal.xp;
    client.send(ClientMessage.Feed, { palId: pal.id });
    await ticks(room, 3);
    expect(player.snacks).toBe(0);
    expect(pal.level * 1e6 + pal.xp).toBeGreaterThanOrEqual(before + Math.min(SNACK_XP, 1));

    player.greatBalls = 2;
    await ticks(room, 20);
    const palId = palNextTo(room, player, 60);
    client.send(ClientMessage.Throw, { palId, ball: "great" });
    await client.waitForMessage(ServerMessage.CaptureResult);
    expect(player.greatBalls).toBe(1);
  });
});

describe("offline production", () => {
  it("credits what workers made while the player was away", async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const token = "offline-token-0123456789";
    db.save(token, {
      name: "Away",
      pals: [{ id: "w1", speciesId: "pebblet", level: 1, xp: 0, assignment: "work", alpha: false }],
      base: { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 + 150 },
      baseLevel: 1,
      resources: { wood: 0, stone: 0, berries: 0 },
      items: { greatBalls: 0, snacks: 0, raft: 0 },
      look: null,
      wardrobe: [...STARTER_WARDROBE],
      worn: { ...DEFAULT_WORN },
      quest: { index: 0, progress: 0 },
      palAuto: true,
      savedAt: Date.now() - 60 * 60 * 1000, // one hour ago
    });
    const { client, player } = await setup(token);
    expect(player.stone).toBe(180); // 1 h at half speed, one stone per 10 s
    const notice = await client.waitForMessage(ServerMessage.Notice);
    expect(notice.text).toContain("đi vắng");
  });
});

/** Puts a wild pal of the given species right next to a point. */
function placeWild(room: GameRoom, speciesId: string, at: { x: number; y: number }, dx = 30): string {
  const pal = new WildPal();
  pal.speciesId = speciesId;
  pal.level = 1;
  pal.maxHp = getSpecies(speciesId).maxHp;
  pal.hp = pal.maxHp;
  pal.x = at.x + dx;
  pal.y = at.y;
  const id = `test-${speciesId}-${Math.random().toString(36).slice(2, 8)}`;
  room.state.pals.set(id, pal);
  (room as any).brains.set(id, { target: { x: pal.x, y: pal.y }, idleMs: 60_000 });
  return id;
}

describe("combat", () => {
  it("passive pals never fight back", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    placeWild(room, "leafkit", player);
    const damage: DamageMessage[] = [];
    client.onMessage(ServerMessage.Damage, (m: DamageMessage) => damage.push(m));
    client.send(ClientMessage.Attack);
    await ticks(room, 40);
    expect(damage).toHaveLength(0);
    expect(player.hp).toBe(PLAYER_MAX_HP);
  });

  it("defensive pals fight back against whoever hit them", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const id = placeWild(room, "emberpup", player);
    client.send(ClientMessage.Attack);
    const hit: DamageMessage = await client.waitForMessage(ServerMessage.Damage);
    expect(hit).toMatchObject({ targetType: "player", targetId: client.sessionId, attackerId: id });
    expect(player.hp).toBeLessThan(PLAYER_MAX_HP);
    expect(room.state.pals.get(id)!.angry).toBe(true);
  });

  it("aggressive pals attack on sight", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    placeWild(room, "boulderhorn", player, 90);
    const hit: DamageMessage = await client.waitForMessage(ServerMessage.Damage);
    expect(hit.targetId).toBe(client.sessionId);
  });

  it("a knocked-out player wakes at the campfire with full health", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    player.x = 300;
    player.y = 300;
    player.hp = 1;
    placeWild(room, "boulderhorn", player, 30);
    await client.waitForMessage(ServerMessage.Fainted);
    expect(player.hp).toBe(PLAYER_MAX_HP);
    expect(distance(player, defaultWorld().layout.campfire)).toBeLessThan(200);
  });

  it("a knocked-out companion returns to the party and must rest", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    room.state.pals.clear();
    const palId = player.activePalId;
    const companion = room.state.companions.get(palId)!;
    companion.hp = 1;
    placeWild(room, "boulderhorn", companion, 25);
    // The player stands just behind it: the companion stays put (close enough to its owner) and is the closest target.
    player.x = companion.x - 50;
    player.y = companion.y;
    await client.waitForMessage(ServerMessage.Fainted);
    expect(room.state.companions.has(palId)).toBe(false);
    expect(player.activePalId).toBe("");
    const notices: string[] = [];
    client.onMessage(ServerMessage.Notice, (m: NoticeMessage) => notices.push(m.text));
    client.send(ClientMessage.Summon, { palId });
    await ticks(room, 3);
    expect(room.state.companions.has(palId)).toBe(false);
    expect(notices.at(-1)).toContain("đang nghỉ");
  });

  it("eating a berry heals; health regenerates after a pause", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    player.hp = 50;
    player.berries = 1;
    client.send(ClientMessage.Eat);
    await ticks(room, 2);
    expect(player.berries).toBe(0);
    expect(player.hp).toBeGreaterThanOrEqual(50 + BERRY_HEAL);
    const before = player.hp;
    await ticks(room, 20);
    expect(player.hp).toBeGreaterThan(before);
  });
});

/** A cup of overlapping trees open to the north: nothing fits inside, so only a detour leaves it. */
function treeCup(c: Vec2): Circle[] {
  const tree = (x: number, y: number): Circle => ({ x, y, r: 14 });
  const out: Circle[] = [];
  for (let x = c.x - 80; x <= c.x + 80; x += 20) out.push(tree(x, c.y + 40));
  for (let y = c.y + 20; y >= c.y - 60; y -= 20) out.push(tree(c.x - 80, y), tree(c.x + 80, y));
  return out;
}

/** Only `circles` stand in this room's world from now on (its real trees and rocks go), with paths around them. */
function plantTrees(room: GameRoom, circles: Circle[]) {
  const grid = new CollisionGrid(circles);
  (room as any).obstacles = grid;
  (room as any).paths = new PathPlanner(new NavGrid(grid, defaultWorld().layout.terrain));
}

/** A land spot just inside the west coast, with sea right next to it. */
function westShore() {
  const { layout } = defaultWorld();
  let x = layout.regions.swamp.x;
  const y = layout.regions.swamp.y;
  while (!isSea(layout.terrain, x - 30, y)) x -= 10;
  return { x, y };
}

describe("finding a way around trees", () => {
  const C = { x: 3200, y: 2560 };

  it("a wild pal walks out of a cup of trees and around it to the player behind it", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    plantTrees(room, treeCup(C));
    player.x = C.x;
    player.y = C.y + 120;
    const id = placeWild(room, "emberpup", C, 0);
    (room as any).skillGapUntil.set(`w:${id}`, Infinity); // walks only
    (room as any).provoke(id, { kind: "player", id: client.sessionId });
    const pal = room.state.pals.get(id)!;
    let arrived = false;
    for (let i = 0; i < 100 && !arrived; i++) {
      await room.waitForNextTimestep();
      arrived = distance(pal, player) <= WILD_ATTACK_RANGE;
    }
    expect(arrived).toBe(true);
    (room as any).removePal(id);
    expect((room as any).paths.has(`w:${id}`)).toBe(false);
  }, 15_000);

  it("a following pal walks around a cup of trees to its owner, without jumping", async () => {
    const { room, client, player } = await setup();
    const { owned } = await giveCompanion(room, client, player, "emberpup");
    room.state.pals.clear();
    plantTrees(room, treeCup(C));
    player.x = C.x;
    player.y = C.y + 120;
    const companion = room.state.companions.get(owned.id)!;
    companion.x = C.x;
    companion.y = C.y;
    let last = { x: companion.x, y: companion.y };
    let arrived = false;
    for (let i = 0; i < 80 && !arrived; i++) {
      await room.waitForNextTimestep();
      expect(distance(companion, last)).toBeLessThan(20);
      last = { x: companion.x, y: companion.y };
      arrived = distance(companion, player) <= COMPANION_FOLLOW_DISTANCE + 8;
    }
    expect(arrived).toBe(true);
  }, 15_000);

  it("a following pal goes around a cup of trees to the wild pal its owner fights", async () => {
    const { room, client, player } = await setup();
    const { owned } = await giveCompanion(room, client, player, "emberpup");
    room.state.pals.clear();
    plantTrees(room, treeCup(C));
    player.x = C.x;
    player.y = C.y - 150;
    player.palAuto = false; // walks and bites only, no skills flying through the wall
    const companion = room.state.companions.get(owned.id)!;
    companion.x = C.x;
    companion.y = C.y;
    const hits = collect<HitMessage>(client, ServerMessage.Hit);
    const id = placeWild(room, "leafkit", { x: C.x, y: C.y + 120 }, 0);
    const control = (room as any).controls.get(client.sessionId);
    control.targetPalId = id;
    control.aggroUntil = room.clock.currentTime + 6000;
    for (let i = 0; i < 80 && !hits.some((h) => h.companionId === owned.id && h.palId === id); i++) await room.waitForNextTimestep();
    expect(hits.some((h) => h.companionId === owned.id && h.palId === id)).toBe(true);
  }, 15_000);
});

describe("boss movement", () => {
  const C = { x: 3200, y: 2560 };
  const wall = (y: number, x0: number, x1: number): Circle[] => {
    const out: Circle[] = [];
    for (let x = x0; x <= x1; x += 20) out.push({ x, y, r: 14 });
    return out;
  };

  /** Only the boss stays among the wild pals, calm at `at` with `home`, the player far off. */
  function calmBoss(room: GameRoom, player: { x: number; y: number }, at: Vec2, home: Vec2): [string, WildPal] {
    const [id, boss] = bossOf(room)!;
    for (const other of [...room.state.pals.keys()]) if (other !== id) room.state.pals.delete(other);
    player.x = at.x + 1500;
    player.y = at.y;
    boss.x = at.x;
    boss.y = at.y;
    (room as any).bossHome = { ...home };
    (room as any).bossReturning = false;
    (room as any).wildAggro.delete(id);
    return [id, boss];
  }

  it("a boss walking home that is provoked fights, then keeps walking home, even once within its leash", async () => {
    const { room, client, player } = await setup();
    const inner = room as any;
    const home = C;
    const [id, boss] = calmBoss(room, player, { x: C.x + BOSS.leash + 150, y: C.y }, home);
    for (let i = 0; i < 10 && !inner.bossReturning; i++) await room.waitForNextTimestep();
    expect(inner.bossReturning).toBe(true);

    // Provoked while walking home: it turns on the player, and the walk home is only paused.
    player.x = boss.x + 60;
    player.y = boss.y;
    inner.provoke(id, { kind: "player", id: client.sessionId });
    await ticks(room, 5);
    expect(inner.wildAggro.get(id)).toBeDefined();
    expect(inner.bossReturning).toBe(true);

    // The player is gone and the fight is over; the boss stands inside its leash but outside its home ring.
    player.x = boss.x + 1500;
    inner.wildAggro.delete(id);
    boss.x = home.x + BOSS.leash - 50;
    boss.y = home.y;
    const before = distance(boss, home);
    await ticks(room, 20);
    expect(distance(boss, home)).toBeLessThan(before);
    for (let i = 0; i < 40 && inner.bossReturning; i++) await room.waitForNextTimestep();
    expect(inner.bossReturning).toBe(false);
    expect(distance(boss, home)).toBeLessThanOrEqual(BOSS.homeRadius + 1);
  }, 15_000);

  it("movement tells the path planner what each walk is for: a boss walking home says home, one chasing says chase, a follower says follow (a new purpose drops the old path)", async () => {
    const { room, client, player } = await setup();
    const inner = room as any;
    const steer = vi.spyOn(inner.paths, "steer");
    const purposesOf = (key: string) => steer.mock.calls.filter((c: unknown[]) => c[0] === key).map((c: unknown[]) => c[5]);

    // A boss that strayed walks home.
    const [bossId, boss] = calmBoss(room, player, { x: C.x + BOSS.leash + 150, y: C.y }, C);
    await ticks(room, 6);
    expect(purposesOf(`w:${bossId}`).length).toBeGreaterThan(0);
    expect(new Set(purposesOf(`w:${bossId}`))).toEqual(new Set(["home"]));

    // Then it is provoked and chases the player.
    steer.mockClear();
    player.x = boss.x + 200;
    player.y = boss.y;
    inner.provoke(bossId, { kind: "player", id: client.sessionId });
    for (let i = 0; i < 40 && !purposesOf(`w:${bossId}`).includes("chase"); i++) await ticks(room, 1);
    expect(purposesOf(`w:${bossId}`)).toContain("chase");
  }, 15_000);

  it("bossReturning clears when the boss is defeated, and the boss that appears again starts calm at home", async () => {
    const { room, client, player } = await setup();
    const inner = room as any;
    const [, boss] = calmBoss(room, player, C, C);
    inner.bossReturning = true;
    player.x = boss.x - 50;
    player.y = boss.y;
    boss.hp = 5;
    client.send(ClientMessage.Attack);
    await client.waitForMessage(ServerMessage.BossDefeated);
    expect(inner.bossReturning).toBe(false);

    inner.leaders.spawnBoss(); // without waiting for BOSS.respawnMs
    const [, again] = bossOf(room)!;
    expect(again).toBeDefined();
    expect(inner.bossReturning).toBe(false);
    expect(distance(again, inner.bossHome)).toBeLessThan(1);
  }, 15_000);

  it("the boss wanders with its whole body and does not squeeze through a gap narrower than itself", async () => {
    const { room, player } = await setup();
    plantTrees(room, [...wall(C.y + 60, C.x - 400, C.x - 40), ...wall(C.y + 60, C.x + 40, C.x + 400)]);
    const [id, boss] = calmBoss(room, player, C, C);
    const brain = (room as any).brains.get(id);
    brain.target = { x: C.x, y: C.y + 180 };
    brain.idleMs = 0;
    // No wild pal respawns during the test, so the boss's wandering takes every random roll (see below).
    (room as any).respawnTimer = -Infinity;
    // Where the boss turns to once the trees stop it is a fixed sequence, so a failure replays.
    // Stopping inside a tree on arrival is covered by the next test and by wander.test.ts, not by this seed.
    vi.spyOn(Math, "random").mockImplementation(mulberry32(42));
    let deepest = -Infinity;
    for (let i = 0; i < 100; i++) {
      await room.waitForNextTimestep();
      expect(boss.y).toBeLessThan(C.y + 60);
      expect((room as any).obstacles.blocked(boss, BOSS.radius - 1)).toBe(false);
      deepest = Math.max(deepest, boss.y - C.y);
    }
    vi.restoreAllMocks();
    // It walked into the gap until the trees on both sides stopped its body (23.7 px deep at radius 40; a
    // radius-20 body goes through). The end spot is not checked: random turns can bring it back near the start.
    expect(deepest).toBeGreaterThanOrEqual(20);
  }, 15_000);

  it("the boss that arrives at a wander target overlapping a tree stops beside the tree, not inside it", async () => {
    const { room, player } = await setup();
    const treeR = 14;
    const reach = BOSS.radius + treeR;
    plantTrees(room, [{ x: C.x + reach + 1, y: C.y, r: treeR }]);
    const [id, boss] = calmBoss(room, player, C, C);
    const brain = (room as any).brains.get(id);
    // The target is 2 px away, so the first step arrives; it lies 1 px inside the tree's keep-out ring.
    brain.target = { x: C.x + 2, y: C.y };
    brain.idleMs = 0;
    for (let i = 0; i < 5 && brain.idleMs <= 0; i++) await room.waitForNextTimestep();
    expect(brain.idleMs).toBeGreaterThan(0);
    expect((room as any).obstacles.blocked(boss, BOSS.radius - 0.5)).toBe(false);
  }, 15_000);

  it("walks the boss home around a wall in its way, at its own size", async () => {
    const { room, player } = await setup();
    plantTrees(room, wall(C.y + 60, C.x - 100, C.x + 100));
    const home = { x: C.x, y: C.y + 290 };
    const [, boss] = calmBoss(room, player, C, home);
    let arrived = false;
    for (let i = 0; i < 160 && !arrived; i++) {
      await room.waitForNextTimestep();
      expect((room as any).obstacles.blocked(boss, BOSS.radius - 1)).toBe(false);
      expect(boss.angry).toBe(false);
      arrived = distance(boss, home) <= BOSS.homeRadius;
    }
    expect(arrived).toBe(true);
    await ticks(room, 2);
    expect((room as any).bossReturning).toBe(false);
  }, 15_000);

  it("the boss stays and stomps a player just behind a long wall instead of walking far round", async () => {
    const { room, client, player } = await setup();
    plantTrees(room, wall(C.y + 50, C.x - 200, C.x + 200));
    const start = { x: C.x, y: C.y - 10 };
    const [id, boss] = calmBoss(room, player, start, start);
    const P = { x: C.x, y: C.y + 90 };
    (room as any).skillGapUntil.set(`w:${id}`, Infinity);
    (room as any).bossLastStompAt = -Infinity;
    const stomps = collect<BossStompMessage>(client, ServerMessage.BossStomp);
    (room as any).provoke(id, { kind: "player", id: client.sessionId });
    let far = 0;
    for (let i = 0; i < 60; i++) {
      player.x = P.x;
      player.y = P.y;
      player.hp = PLAYER_MAX_HP;
      await room.waitForNextTimestep();
      far = Math.max(far, distance(boss, start));
    }
    expect(far).toBeLessThanOrEqual(40);
    expect(stomps.some((m) => m.bossId === id)).toBe(true);
  }, 15_000);
});

describe("eating berries", () => {
  const nextEatAt = (room: GameRoom, sessionId: string): number => (room as any).controls.get(sessionId).nextEatAt;
  const now = (room: GameRoom): number => (room as any).clock.currentTime;
  /** Ticks until the room's clock reaches `time`. */
  async function until(room: GameRoom, time: number) {
    while (now(room) < time) await ticks(room, 1);
  }

  it("eating: a second berry right away is refused quietly and kept, and goes down once the wait is over", async () => {
    const { room, client, player } = await setup();
    steadyClock(room);
    const clockStart = now(room);
    room.state.pals.clear();
    player.hp = 20;
    player.berries = 3;
    const healed = collect<HealedMessage>(client, ServerMessage.Healed);
    const notices = collect<NoticeMessage>(client, ServerMessage.Notice);
    const sid = client.sessionId;

    client.send(ClientMessage.Eat);
    await ticks(room, 2);
    // Guard: fails at once if the clock no longer steps exactly TICK_MS per tick (steadyClock would be doing nothing).
    expect((now(room) - clockStart) % TICK_MS).toBe(0);
    expect(player.berries).toBe(2);
    expect(healed.filter((m) => m.targetType === "player")).toEqual([{ targetType: "player", targetId: sid, amount: BERRY_HEAL, berry: true }]);
    const readyAt = nextEatAt(room, sid);
    expect(readyAt - now(room)).toBeGreaterThan(EAT_COOLDOWN_MS - 500);
    expect(readyAt - now(room)).toBeLessThanOrEqual(EAT_COOLDOWN_MS);

    // Right away, and then just before the wait is over (less than one tick early is let through, so not that close).
    client.send(ClientMessage.Eat);
    await ticks(room, 2);
    await until(room, readyAt - 500);
    client.send(ClientMessage.Eat);
    await ticks(room, 2);
    expect(player.berries).toBe(2);
    expect(healed.filter((m) => m.targetType === "player")).toHaveLength(1);
    expect(notices).toHaveLength(0);
    expect(nextEatAt(room, sid)).toBe(readyAt);

    await until(room, readyAt);
    client.send(ClientMessage.Eat);
    await ticks(room, 2);
    expect(player.berries).toBe(1);
    expect(healed.filter((m) => m.targetType === "player")).toHaveLength(2);
    expect(player.hp).toBeLessThan(100);
  }, 20_000);

  it("eating: only a berry eaten starts the wait; no berries and full health are said first, even while it runs", async () => {
    const { room, client, player } = await setup();
    steadyClock(room);
    room.state.pals.clear();
    const healed = collect<HealedMessage>(client, ServerMessage.Healed);
    const notices = collect<NoticeMessage>(client, ServerMessage.Notice);
    const sid = client.sessionId;
    const eat = async () => {
      client.send(ClientMessage.Eat);
      await ticks(room, 2);
    };

    player.berries = 0;
    await eat();
    expect(notices.at(-1)?.text).toBe("Hết 🫐 quả mọng");
    player.berries = 2;
    await eat();
    expect(notices.at(-1)?.text).toBe("Máu đang đầy");
    // Neither refusal started a wait.
    player.hp = 50;
    await eat();
    expect(player.berries).toBe(1);
    expect(healed.filter((m) => m.targetType === "player")).toHaveLength(1);

    // While the wait runs, what a notice can say is still said first.
    player.hp = player.maxHp;
    let count = notices.length;
    await eat();
    expect(notices).toHaveLength(count + 1);
    expect(notices.at(-1)?.text).toBe("Máu đang đầy");
    player.berries = 0;
    player.hp = 50;
    count = notices.length;
    await eat();
    expect(notices).toHaveLength(count + 1);
    expect(notices.at(-1)?.text).toBe("Hết 🫐 quả mọng");
    // The wait itself is silent and changes nothing.
    player.berries = 1;
    const readyAt = nextEatAt(room, sid);
    const said = notices.length;
    await eat();
    expect(notices).toHaveLength(said);
    expect(player.berries).toBe(1);
    expect(nextEatAt(room, sid)).toBe(readyAt);
  });

  it("eating: one tick early is let through, a little more is not", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const control = (room as any).controls.get(client.sessionId);
    const serverClient = { sessionId: client.sessionId };
    player.berries = 3;
    player.hp = 20;
    // No await in between: the clock cannot move, so the edge is exact (a message could land a tick later).
    control.nextEatAt = now(room) + TICK_MS;
    (room as any).eat(serverClient);
    expect(player.berries).toBe(2);
    player.hp = 20;
    control.nextEatAt = now(room) + TICK_MS + 1;
    (room as any).eat(serverClient);
    expect(player.berries).toBe(2);
  });

  it("eating: each player has their own wait, and everyone near sees the berry heal", async () => {
    const { room, client, player } = await setup();
    const other = await colyseus.connectTo(room, { name: "Other" });
    await room.waitForNextTimestep();
    const otherPlayer = room.state.players.get(other.sessionId)!;
    room.state.pals.clear();
    for (const p of [player, otherPlayer]) {
      p.hp = 50;
      p.berries = 2;
    }
    const seen = collect<HealedMessage>(other, ServerMessage.Healed);
    client.send(ClientMessage.Eat);
    await ticks(room, 1);
    other.send(ClientMessage.Eat);
    await ticks(room, 2);
    expect(player.berries).toBe(1);
    expect(otherPlayer.berries).toBe(1);
    await vi.waitFor(() => expect(seen.some((m) => m.targetId === client.sessionId && m.berry === true)).toBe(true));
  });
});

describe("day and night", () => {
  /**
   * A roll for `pickSpecies` that gives `speciesId` in this biome at this hour: the one in the middle of the
   * rolls that do. Lets a test choose which pal a spawn draws without leaving the room's own way of picking.
   * Throws when none of the 1000 rolls picks `speciesId` there (it does not live in that biome at that hour), so a
   * changed spawn table fails here with that message rather than later as the wrong pal.
   */
  function rollFor(speciesId: string, where: { biome: Biome; night: boolean }): number {
    const rolls = Array.from({ length: 1000 }, (_, k) => (k + 0.5) / 1000).filter((roll) => pickSpecies(roll, where)?.id === speciesId);
    if (rolls.length === 0) throw new Error(`no roll picks ${speciesId} in the ${where.biome} ${where.night ? "at night" : "by day"}`);
    return rolls[Math.floor(rolls.length / 2)];
  }

  it("syncs the time of day and spawns night pals at night", async () => {
    const { room } = await setup();
    expect(room.state.dayTime).toBeGreaterThan(0);
    room.state.pals.clear();
    // Fix the place and the draw of a spawn; the room still picks the species from the biome and the hour.
    const { layout } = defaultWorld();
    const at = layout.regions.meadow;
    const roll = rollFor("mothlume", { biome: biomeAt(layout, at.x, at.y), night: true });
    expect(() => rollFor("mothlume", { biome: biomeAt(layout, at.x, at.y), night: false })).toThrow(/no roll picks mothlume/);
    const spawnWith = (draw: number): string => {
      const spy = vi.spyOn(Math, "random").mockReturnValue(draw);
      try {
        return (room as any).spawnPal({ ...at });
      } finally {
        spy.mockRestore(); // only this spy: other mocks of the test stay
      }
    };

    // The same draw by day gives a day pal: Mothlume only comes out at night.
    expect(room.state.pals.get(spawnWith(roll))!.speciesId).not.toBe("mothlume");
    expect(vi.isMockFunction(Math.random)).toBe(false); // the spawn's own spy is gone: later rolls in the room are real

    (room as any).dayTime = 0.8; // night
    await ticks(room, 30);
    expect(room.state.dayTime).toBeCloseTo(0.8, 1); // the synced copy follows (once a second)
    const moth = spawnWith(roll);
    expect(room.state.pals.get(moth)!.speciesId).toBe("mothlume");

    // Dawn: night pals leave.
    (room as any).dayTime = 0.999;
    await ticks(room, 10);
    expect(room.state.pals.has(moth)).toBe(false);
    expect([...room.state.pals.values()].some((p) => p.speciesId === "mothlume" && !p.angry)).toBe(false);
  });
});

/** Gives the player a following companion of a given species (skips capturing). */
async function giveCompanion(room: GameRoom, client: any, player: any, speciesId: string, level = 1) {
  await capture(room, client, player);
  const owned = player.pals[0];
  owned.speciesId = speciesId;
  owned.level = level;
  const companion = room.state.companions.get(owned.id)!;
  companion.speciesId = speciesId;
  companion.level = level;
  return { owned, companion };
}

/** Collects messages of one type from now on. */
function collect<T>(client: any, type: string): T[] {
  const list: T[] = [];
  client.onMessage(type, (m: T) => list.push(m));
  return list;
}

describe("elements and skills", () => {
  it("companion hits carry their element matchup", async () => {
    const { room, client, player } = await setup();
    await giveCompanion(room, client, player, "emberpup"); // fire
    room.state.pals.clear();
    placeWild(room, "leafkit", player, 30); // grass: weak to fire
    const hits: HitMessage[] = [];
    client.onMessage(ServerMessage.Hit, (m: HitMessage) => hits.push(m));
    client.send(ClientMessage.Attack);
    for (let i = 0; i < 80 && !hits.some((h) => h.companionId); i++) await room.waitForNextTimestep();
    expect(hits.find((h) => h.companionId)?.effect).toBe("super");
  });

  it("companions cast their first skill on the pal their owner fights, as strong as their level", async () => {
    const { room, client, player } = await setup();
    const { companion } = await giveCompanion(room, client, player, "emberpup", 1);
    room.state.pals.clear();
    const target = placeWild(room, "pebblet", player, 110); // out of reach of a bite, in reach of a fireball
    room.state.pals.get(target)!.maxHp = room.state.pals.get(target)!.hp = 999;
    (room as any).controls.get(client.sessionId).targetPalId = target;
    (room as any).controls.get(client.sessionId).aggroUntil = Infinity;
    const casts = collect<SkillCastMessage>(client, ServerMessage.SkillCast);
    const hits = collect<HitMessage>(client, ServerMessage.Hit);
    for (let i = 0; i < 60 && !hits.some((h) => h.skill); i++) await ticks(room, 1);
    expect(casts[0]).toMatchObject({ caster: "companion", casterId: player.activePalId, skill: "ember", homing: true, targetId: target });
    expect(hits.find((h) => h.skill)).toMatchObject({ palId: target, skill: "ember", damage: skillPower(getSkill("ember"), 1) });
    expect(companion.level).toBe(1);
  });

  it("knows more skills and hits harder at higher levels, with no cap (unlike wild pals)", async () => {
    const { room, client, player } = await setup();
    await giveCompanion(room, client, player, "emberpup", 14);
    room.state.pals.clear();
    const target = placeWild(room, "pebblet", player, 60);
    room.state.pals.get(target)!.maxHp = room.state.pals.get(target)!.hp = 999;
    (room as any).controls.get(client.sessionId).targetPalId = target;
    (room as any).controls.get(client.sessionId).aggroUntil = Infinity;
    const hits = collect<HitMessage>(client, ServerMessage.Hit);
    const casts = collect<SkillCastMessage>(client, ServerMessage.SkillCast);
    for (let i = 0; i < 80 && !hits.some((h) => h.skill === "fire_breath"); i++) await ticks(room, 1);
    const breath = hits.find((h) => h.skill === "fire_breath")!;
    expect(breath.damage).toBe(skillPower(getSkill("fire_breath"), 14));
    expect(breath.damage).toBeGreaterThan(skillPower(getSkill("fire_breath"), 1));
    // a companion is never capped like a wild pal
    expect(breath.damage).toBeGreaterThan(skillPower(getSkill("fire_breath"), WILD_SKILL_MAX_LEVEL));
    expect(casts.find((c) => c.skill === "fire_breath")?.level).toBe(14);
    expect(hits.some((h) => h.skill === "flame_ring")).toBe(false); // learned at level 15
  });

  it("an ordered attack skill of a level 14 follower is not capped like a wild pal's", async () => {
    const { room, client, player } = await setup();
    await giveCompanion(room, client, player, "emberpup", 14);
    player.palAuto = false; // only the order makes it cast
    room.state.pals.clear();
    const target = placeWild(room, "pebblet", player, 60);
    room.state.pals.get(target)!.maxHp = room.state.pals.get(target)!.hp = 999;
    const hits = collect<HitMessage>(client, ServerMessage.Hit);
    const casts = collect<SkillCastMessage>(client, ServerMessage.SkillCast);
    client.send(ClientMessage.PalSkill, { skill: "fire_breath" });
    await vi.waitFor(() => expect(hits.some((h) => h.skill === "fire_breath")).toBe(true), { timeout: 4000 });
    const cast = casts.find((c) => c.skill === "fire_breath")!;
    expect(cast).toMatchObject({ caster: "companion", skill: "fire_breath", level: 14 });
    const breath = hits.find((h) => h.skill === "fire_breath")!;
    expect(breath.damage).toBe(skillPower(getSkill("fire_breath"), 14));
    expect(breath.damage).toBeGreaterThan(skillPower(getSkill("fire_breath"), WILD_SKILL_MAX_LEVEL));
    expect((room as any).controls.get(client.sessionId).skillOrder).toBeUndefined();
  });

  it("an ordered heal of a level 14 follower (bubbloon's healing_rain) heals at level 14, not at the wild cap", async () => {
    const { room, client, player } = await setup();
    await giveCompanion(room, client, player, "bubbloon", 14);
    player.palAuto = false;
    room.state.pals.clear();
    player.hp = 30;
    const casts = collect<SkillCastMessage>(client, ServerMessage.SkillCast);
    client.send(ClientMessage.PalSkill, { skill: "healing_rain" });
    const healed: HealedMessage = await client.waitForMessage(ServerMessage.Healed, 4000);
    expect(casts.find((c) => c.skill === "healing_rain")?.level).toBe(14);
    expect(healed).toMatchObject({ targetType: "player", targetId: client.sessionId, amount: skillPower(getSkill("healing_rain"), 14) });
    expect(healed.amount).toBeGreaterThan(skillPower(getSkill("healing_rain"), WILD_SKILL_MAX_LEVEL));
  });

  it("water companions heal a hurt owner (once they learn it)", async () => {
    const { room, client, player } = await setup();
    await giveCompanion(room, client, player, "bubbloon", 7);
    room.state.pals.clear();
    player.hp = 40;
    const healed: HealedMessage = await client.waitForMessage(ServerMessage.Healed, 4000);
    expect(healed).toMatchObject({ targetType: "player", targetId: client.sessionId, amount: skillPower(getSkill("healing_rain"), 7) });
    expect(player.hp).toBeGreaterThanOrEqual(40 + skillPower(getSkill("healing_rain"), 7) - 1);
  });

  it("a stone shield halves what the owner takes", async () => {
    const { room, client, player } = await setup();
    await giveCompanion(room, client, player, "pebblet", 7);
    room.state.pals.clear();
    const target = placeWild(room, "leafkit", player, 300);
    (room as any).controls.get(client.sessionId).targetPalId = target;
    (room as any).controls.get(client.sessionId).aggroUntil = Infinity;
    const casts = collect<SkillCastMessage>(client, ServerMessage.SkillCast);
    for (let i = 0; i < 40 && !casts.some((c) => c.skill === "stone_shield"); i++) await ticks(room, 1);
    const cast = casts.find((c) => c.skill === "stone_shield")!;
    await ticks(room, Math.ceil((cast.castMs + cast.travelMs) / 50) + 2); // it goes up once it lands
    (room as any).damage({ kind: "player", id: client.sessionId }, 20, "");
    expect(player.hp).toBe(PLAYER_MAX_HP - 10);
  });

  it("vines hold a wild pal in place", async () => {
    const { room, client, player } = await setup();
    await giveCompanion(room, client, player, "leafkit", 7);
    room.state.pals.clear();
    const target = placeWild(room, "emberpup", player, 100);
    const pal = room.state.pals.get(target)!;
    pal.maxHp = pal.hp = 999;
    (room as any).controls.get(client.sessionId).targetPalId = target;
    (room as any).controls.get(client.sessionId).aggroUntil = Infinity;
    const hits = collect<HitMessage>(client, ServerMessage.Hit);
    for (let i = 0; i < 60 && !hits.some((h) => h.skill === "vine_bind"); i++) await ticks(room, 1);
    expect(hits.some((h) => h.skill === "vine_bind")).toBe(true);
    expect((room as any).rootedUntil.get(target)).toBeGreaterThan(room.clock.currentTime);
  });

  it("chain lightning jumps on to more pals, weaker each time", async () => {
    const { room, client, player } = await setup();
    await giveCompanion(room, client, player, "voltmouse", 15);
    room.state.pals.clear();
    const ids = [placeWild(room, "ripplefin", player, 120), placeWild(room, "ripplefin", player, 190), placeWild(room, "ripplefin", player, 260)];
    for (const id of ids) room.state.pals.get(id)!.maxHp = room.state.pals.get(id)!.hp = 999;
    (room as any).controls.get(client.sessionId).targetPalId = ids[0];
    (room as any).controls.get(client.sessionId).aggroUntil = Infinity;
    (room as any).skillReady.set(`c:${player.activePalId}`, new Map([["thunder", Infinity], ["spark", Infinity]]));
    const hits = collect<HitMessage>(client, ServerMessage.Hit);
    for (let i = 0; i < 60 && !hits.some((h) => h.skill === "chain_lightning"); i++) await ticks(room, 1);
    await ticks(room, 2);
    const chained = hits.filter((h) => h.skill === "chain_lightning");
    expect(chained.map((h) => h.palId)).toEqual(ids);
    expect(chained[1].damage).toBeLessThan(chained[0].damage);
    expect(chained[2].damage).toBeLessThan(chained[1].damage);
  });

  it("wild pals cast too: their skill lands where the target stood, so stepping away dodges it", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const id = placeWild(room, "emberpup", player, 120);
    const pal = room.state.pals.get(id)!;
    pal.level = 8;
    pal.maxHp = pal.hp = 999;
    (room as any).provoke(id, { kind: "player", id: client.sessionId });
    const casts = collect<SkillCastMessage>(client, ServerMessage.SkillCast);
    const damage = collect<DamageMessage>(client, ServerMessage.Damage);
    // A fighting wild pal tries a skill on only about 6% of its ticks (wildSkill); with every draw below that, it casts at once.
    vi.spyOn(Math, "random").mockReturnValue(0);
    // With every draw at 0 it casts on its first fighting tick (measured: 2 ticks); 20 ticks is 1 s, well
    // inside the 5 s test limit, so a pal that never casts fails at the expect below, not as a timeout.
    const CAST_WITHIN_TICKS = 20;
    for (let i = 0; i < CAST_WITHIN_TICKS && casts.length === 0; i++) await ticks(room, 1);
    vi.restoreAllMocks();
    expect(casts.length, "a provoked wild pal with every draw at 0 casts within CAST_WITHIN_TICKS ticks").toBeGreaterThan(0);
    const cast = casts[0];
    expect(cast).toMatchObject({ caster: "wild", casterId: id, homing: false, targetId: client.sessionId });
    expect(cast.at).toEqual({ x: player.x, y: player.y });
    // Step well away from where it is aimed and from its fan of fire.
    player.x -= 200;
    await ticks(room, Math.ceil((cast.castMs + cast.travelMs) / 50) + 3);
    expect(damage.filter((d) => d.skill === cast.skill)).toHaveLength(0);
  });

  it("a fighting wild pal draws its skill chance every time it is asked, even inside its skill gap (the order of Math.random draws)", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const id = placeWild(room, "emberpup", player, 120);
    const pal = room.state.pals.get(id)!;
    const species = getSpecies(pal.speciesId);
    const target = { kind: "player" as const, id: client.sessionId, pos: { x: player.x, y: player.y } };
    const now = room.clock.currentTime;
    (room as any).skillGapUntil.set(`w:${id}`, now + 60_000); // in its gap: it cannot start a skill
    const draws = vi.spyOn(Math, "random").mockReturnValue(0);
    expect((room as any).skills.wildSkill(id, pal, species, target, now)).toBeUndefined();
    vi.restoreAllMocks();
    // The draw still happens before the gap is looked at, so the server's sequence of draws is what it was before T35.
    // This pins T35's refactor (no change of behaviour); the order of draws means nothing to players, so a change that
    // means to look at the gap first (one draw fewer) may change or drop this test, and say so.
    expect(draws).toHaveBeenCalledTimes(1);
  });

  it("a common wild pal's skill is no stronger than at WILD_SKILL_MAX_LEVEL, however high its level", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    // At 120 px only its Ember (range 150) reaches; Fire Breath (range 85) does not.
    const id = placeWild(room, "emberpup", player, 120);
    const pal = room.state.pals.get(id)!;
    pal.level = 14;
    pal.maxHp = pal.hp = 999;
    (room as any).provoke(id, { kind: "player", id: client.sessionId });
    const casts = collect<SkillCastMessage>(client, ServerMessage.SkillCast);
    const damage = collect<DamageMessage>(client, ServerMessage.Damage);
    vi.spyOn(Math, "random").mockReturnValue(0);
    for (let i = 0; i < 40 && casts.length === 0; i++) await ticks(room, 1);
    vi.restoreAllMocks();
    const cast = casts[0];
    expect(cast).toMatchObject({ caster: "wild", casterId: id, skill: "ember", level: WILD_SKILL_MAX_LEVEL });
    // Stop chasing so no bite pushes the player out from under the skill; it is already in flight.
    (room as any).wildAggro.delete(id);
    await ticks(room, Math.ceil((cast.castMs + cast.travelMs) / 50) + 3);
    const hit = damage.find((d) => d.skill === "ember");
    expect(hit).toMatchObject({ targetType: "player", targetId: client.sessionId, amount: skillPower(getSkill("ember"), WILD_SKILL_MAX_LEVEL) });
    expect(hit!.amount).toBeLessThan(skillPower(getSkill("ember"), 14));
    expect(player.hp).toBe(PLAYER_MAX_HP - hit!.amount);
  });

  it("a pal dazed while it winds up a skill never lets it go", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const id = placeWild(room, "emberpup", player, 60);
    const pal = room.state.pals.get(id)!;
    const target = { kind: "player", id: client.sessionId, pos: player };
    (room as any).startCast("wild", id, pal, 5, getSkill("ember"), target);
    expect(pal.windup).toBe("skill");
    const damage = collect<DamageMessage>(client, ServerMessage.Damage);
    (room as any).daze(id, pal);
    await ticks(room, Math.ceil((getSkill("ember").castMs + 400) / 50) + 3);
    expect(pal.windup).toBe("");
    expect((room as any).casts).toHaveLength(0);
    expect(damage.filter((d) => d.skill === "ember")).toHaveLength(0);
    expect(player.hp).toBe(PLAYER_MAX_HP);
  });
});

describe("ordering skills (keys 1-3)", () => {
  it("runs up to the nearest wild pal and uses the skill it was told to", async () => {
    const { room, client, player } = await setup();
    const { companion } = await giveCompanion(room, client, player, "emberpup", 7);
    player.palAuto = false; // only what it is told
    room.state.pals.clear();
    const target = placeWild(room, "leafkit", player, 200);
    room.state.pals.get(target)!.maxHp = room.state.pals.get(target)!.hp = 999;
    const casts = collect<SkillCastMessage>(client, ServerMessage.SkillCast);
    await ticks(room, 1);
    const before = distance(companion, room.state.pals.get(target)!);
    expect(before).toBeGreaterThan(getSkill("fire_breath").range!); // out of reach: it has to run up
    client.send(ClientMessage.PalSkill, { skill: "fire_breath" });
    for (let i = 0; i < 80 && casts.length === 0; i++) await ticks(room, 1);
    expect(casts.map((c) => [c.caster, c.skill, c.targetId])).toEqual([["companion", "fire_breath", target]]);
    expect(distance(companion, room.state.pals.get(target)!)).toBeLessThanOrEqual(getSkill("fire_breath").range! + 1);
  });

  it("with auto off it uses no skill of its own; an order still works", async () => {
    const { room, client, player } = await setup();
    await giveCompanion(room, client, player, "emberpup", 1);
    client.send(ClientMessage.PalAuto, { on: false });
    room.state.pals.clear();
    const target = placeWild(room, "leafkit", player, 100);
    room.state.pals.get(target)!.maxHp = room.state.pals.get(target)!.hp = 999;
    (room as any).controls.get(client.sessionId).targetPalId = target;
    (room as any).controls.get(client.sessionId).aggroUntil = Infinity;
    const casts = collect<SkillCastMessage>(client, ServerMessage.SkillCast);
    await ticks(room, 60);
    expect(player.palAuto).toBe(false);
    expect(casts).toHaveLength(0);
    client.send(ClientMessage.PalSkill, { skill: "ember" });
    await ticks(room, 3);
    expect(casts.map((c) => c.skill)).toEqual(["ember"]);
  });

  it("ignores skills it has not learned or that are still recharging", async () => {
    const { room, client, player } = await setup();
    const { owned } = await giveCompanion(room, client, player, "emberpup", 1);
    player.palAuto = false;
    room.state.pals.clear();
    placeWild(room, "leafkit", player, 60);
    const casts = collect<SkillCastMessage>(client, ServerMessage.SkillCast);
    client.send(ClientMessage.PalSkill, { skill: "fire_breath" }); // learned at level 7
    client.send(ClientMessage.PalSkill, { skill: "meteor" }); // another species' skill
    await ticks(room, 10);
    expect(casts).toHaveLength(0);
    (room as any).skillReady.set(`c:${owned.id}`, new Map([["ember", room.clock.currentTime + 5000]]));
    client.send(ClientMessage.PalSkill, { skill: "ember" });
    await ticks(room, 10);
    expect(casts).toHaveLength(0);
  });

  it("heals at once when told, and says so when there is nothing to fight", async () => {
    const { room, client, player } = await setup();
    await giveCompanion(room, client, player, "bubbloon", 7);
    player.palAuto = false;
    room.state.pals.clear();
    const casts = collect<SkillCastMessage>(client, ServerMessage.SkillCast);
    const notices = collect<NoticeMessage>(client, ServerMessage.Notice);
    client.send(ClientMessage.PalSkill, { skill: "bubble" });
    await ticks(room, 3);
    expect(casts).toHaveLength(0);
    expect(notices.map((n) => n.text)).toContain("Không có thú hoang nào ở gần để đánh");
    client.send(ClientMessage.PalSkill, { skill: "healing_rain" });
    await ticks(room, 2);
    expect(casts.map((c) => c.skill)).toEqual(["healing_rain"]);
  });

  it("remembers whether the pal may use its skills on its own", async () => {
    const token = "auto-token-0123456789";
    const first = await setup(token);
    expect(first.player.palAuto).toBe(true);
    first.client.send(ClientMessage.PalAuto, { on: false });
    await ticks(first.room, 2);
    expect(first.player.palAuto).toBe(false);
    await first.client.leave();
    await colyseus.cleanup();
    const second = await setup(token);
    expect(second.player.palAuto).toBe(false);
  });
});

describe("pack leaders", () => {
  const alphaOf = (room: GameRoom, speciesId: string) => [...room.state.pals.entries()].find(([, p]) => p.alpha && p.speciesId === speciesId)!;

  it("one guards each region's lair: bigger, tougher, knowing all three skills", async () => {
    const { room } = await setup();
    expect([...room.state.pals.values()].filter((p) => p.alpha)).toHaveLength(ALPHAS.length);
    for (const def of ALPHAS) {
      const [, pal] = alphaOf(room, def.speciesId);
      expect(pal.level).toBe(def.level);
      expect(pal.maxHp).toBe(scaledMaxHp(getSpecies(def.speciesId).maxHp, def.level) * ALPHA.hpMultiplier);
      expect(distance(pal, alphaLairs().get(def.region)!)).toBeLessThanOrEqual(ALPHA.roam);
      expect(knownSkills(getSpecies(def.speciesId), pal.level)).toHaveLength(3);
    }
  });

  it("attacks whoever comes close, even a passive kind, and walks home when led too far", async () => {
    const { room, client, player } = await setup();
    const [id, pal] = alphaOf(room, "voltmouse"); // voltmice run away; this one does not
    for (const other of [...room.state.pals.keys()]) if (other !== id) room.state.pals.delete(other);
    player.x = pal.x + 100;
    player.y = pal.y;
    await ticks(room, 3);
    expect((room as any).wildAggro.get(id)?.target).toMatchObject({ kind: "player", id: client.sessionId });
    (room as any).provoke(id, { kind: "player", id: client.sessionId });
    expect((room as any).fleeing.has(id)).toBe(false);
    // Dragged past its leash, it gives up and goes back to its lair.
    const home = alphaLairs().get("meadow")!;
    pal.x = home.x + ALPHA.leash + 40;
    pal.y = home.y;
    player.x = pal.x + 60;
    player.y = pal.y;
    await ticks(room, 2);
    expect((room as any).wildAggro.has(id)).toBe(false);
    for (let i = 0; i < 400 && distance(pal, home) > ALPHA.roam; i++) await ticks(room, 1);
    expect(distance(pal, home)).toBeLessThanOrEqual(ALPHA.roam);
  });

  /** Runs `count` synchronous ticks and returns how far the pal moved in each. */
  const stepsOf = (room: GameRoom, pal: { x: number; y: number }, count: number) => {
    const steps: number[] = [];
    for (let i = 0; i < count; i++) {
      const before = { x: pal.x, y: pal.y };
      (room as any).tick(TICK_MS);
      steps.push(distance(before, pal));
    }
    return steps;
  };
  const capStep = ALPHA.chaseSpeedMax * TICK_MS / 1000;

  it("an alpha Voltmouse chases at most ALPHA.chaseSpeedMax (152 px/s), slower than a walking player", async () => {
    const { room, client, player } = await setup();
    const [id, pal] = alphaOf(room, "voltmouse");
    for (const other of [...room.state.pals.keys()]) if (other !== id) room.state.pals.delete(other);
    plantTrees(room, []);
    (room as any).skillGapUntil.set(`w:${id}`, Number.POSITIVE_INFINITY);
    const home = alphaLairs().get("meadow")!;
    pal.x = home.x;
    pal.y = home.y;
    player.x = home.x + 150;
    player.y = home.y;
    expect(isSea(defaultWorld().layout.terrain, player.x, player.y)).toBe(false);
    const steps = stepsOf(room, pal, 10);
    expect((room as any).wildAggro.get(id)?.target).toMatchObject({ kind: "player", id: client.sessionId });
    for (const step of steps) expect(step).toBeLessThanOrEqual(capStep + 1e-6);
    expect(steps[0]).toBeCloseTo(capStep, 3);
    const total = steps.reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(ALPHA.chaseSpeedMax * 0.5, 1);
    expect(total).toBeLessThan(PLAYER_SPEED * 0.5);
    expect((room as any).alphaReturning.has(id)).toBe(false);
  });

  it("an alpha Voltmouse led past its leash walks home no faster than ALPHA.chaseSpeedMax", async () => {
    const { room, player } = await setup();
    const [id, pal] = alphaOf(room, "voltmouse");
    for (const other of [...room.state.pals.keys()]) if (other !== id) room.state.pals.delete(other);
    plantTrees(room, []);
    (room as any).skillGapUntil.set(`w:${id}`, Number.POSITIVE_INFINITY);
    const home = alphaLairs().get("meadow")!;
    pal.x = home.x + ALPHA.leash + 40;
    pal.y = home.y;
    player.x = pal.x + 60;
    player.y = pal.y;
    const steps = stepsOf(room, pal, 5);
    expect((room as any).alphaReturning.has(id)).toBe(true);
    for (const step of steps) expect(step).toBeLessThanOrEqual(capStep + 1e-6);
    expect(steps[0]).toBeCloseTo(capStep, 3);
  });

  it("a common Scorchtail still chases at the full 1.8x: the cap is only for pack leaders", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    plantTrees(room, []);
    player.x = 3200;
    player.y = 2560;
    const id = placeWild(room, "scorchtail", player, 100);
    const pal = room.state.pals.get(id)!;
    (room as any).skillGapUntil.set(`w:${id}`, Number.POSITIVE_INFINITY);
    (room as any).provoke(id, { kind: "player", id: client.sessionId });
    const steps = stepsOf(room, pal, 5);
    expect(steps[0]).toBeCloseTo((getSpecies("scorchtail").speed * WILD_CHASE_SPEED_FACTOR * TICK_MS) / 1000, 3);
    expect(steps[0]).toBeGreaterThan(capStep);
  });

  it("is harder to catch than its kind, and a ball it breaks out of still says it is a leader", async () => {
    const { room, client, player } = await setup();
    const [id, pal] = alphaOf(room, "voltmouse");
    player.x = pal.x + 40;
    player.y = pal.y;
    const species = getSpecies("voltmouse");
    const expected = captureChance(pal.hp, pal.maxHp, levelCatchRate(species.catchRate, pal.level), 1) * ALPHA.catchMultiplier;
    vi.spyOn(Math, "random").mockReturnValue(0.999); // always above the chance: it breaks out
    client.send(ClientMessage.Throw, { palId: id });
    const result: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult, 2000);
    vi.restoreAllMocks();
    expect(result.chance).toBeCloseTo(expected, 6);
    expect(result.chance).toBeLessThan(0.999); // guard: the roll above can only miss
    expect(result.success).toBe(false);
    expect(result.alpha).toBe(true); // the escape is named "… đầu đàn" too
    expect(room.state.pals.get(id)?.alpha).toBe(true); // still wild, still a leader
    expect(player.pals).toHaveLength(0);
  });

  it("caught, it stays a pack leader: in the party, as a companion, in the client's state, and after rejoining", async () => {
    const token = "alpha-token-0123456789";
    const { room, client, player } = await setup(token);
    const [id, pal] = alphaOf(room, "voltmouse");
    for (const other of [...room.state.pals.keys()]) if (other !== id) room.state.pals.delete(other);
    player.x = pal.x + 40;
    player.y = pal.y;
    vi.spyOn(Math, "random").mockReturnValue(0); // always below the capture chance
    client.send(ClientMessage.Throw, { palId: id });
    const result: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult, 2000);
    vi.restoreAllMocks();
    expect([result.success, result.alpha]).toEqual([true, true]);
    expect(player.pals[0].alpha).toBe(true);
    expect(player.pals[0].level).toBe(15);
    const leaderId = player.pals[0].id;
    expect(player.activePalId).toBe(leaderId); // the first catch follows
    expect(room.state.companions.get(leaderId)!.alpha).toBe(true);
    await vi.waitFor(() => {
      expect(client.state.players.get(client.sessionId)!.pals[0].alpha).toBe(true);
      expect(client.state.companions.get(leaderId)!.alpha).toBe(true);
    });

    // A common pal caught next is not one: no field in the result, a plain false in the party.
    await ticks(room, 20); // wait out the throw cooldown
    const leafId = placeWild(room, "leafkit", player, 60);
    vi.spyOn(Math, "random").mockReturnValue(0);
    client.send(ClientMessage.Throw, { palId: leafId });
    const second: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult, 2000);
    vi.restoreAllMocks();
    expect(second.success).toBe(true);
    expect(second.alpha).toBeUndefined();
    expect(player.pals[1].alpha).toBe(false);

    await client.leave();
    await colyseus.cleanup();
    const again = await setup(token);
    expect(again.player.pals.map((p) => p.alpha)).toEqual([true, false]);
    expect(again.room.state.companions.get(again.player.activePalId)!.alpha).toBe(true);
  });

  it("knocked out, it pays well, its knocker's pal learns a lot, everyone hears, and it comes back", async () => {
    const { room, client, player } = await setup();
    const { owned } = await giveCompanion(room, client, player, "emberpup", 1);
    const [id, pal] = alphaOf(room, "cactoad");
    const notices = collect<NoticeMessage>(client, ServerMessage.Notice);
    const timers = vi.spyOn(room.clock, "setTimeout");
    player.greatBalls = 0;
    player.snacks = 0;
    pal.hp = 1;
    (room as any).daze(id, pal);
    (room as any).knockOut(id, pal, client.sessionId);
    await ticks(room, 2);
    expect(room.state.pals.has(id)).toBe(false);
    expect(player.greatBalls).toBeGreaterThanOrEqual(ALPHA.reward.greatBalls);
    expect(player.snacks).toBeGreaterThanOrEqual(ALPHA.reward.snacks);
    expect(owned.level).toBeGreaterThan(1);
    expect(notices.map((n) => n.text)).toContain(`★ ${player.name} đã hạ Cactoad đầu đàn!`);
    // It is back at its lair once its time is up.
    const respawn = timers.mock.calls.find(([, ms]) => ms === ALPHA.respawnMs)!;
    expect(respawn).toBeDefined();
    (respawn[0] as () => void)();
    const [, back] = alphaOf(room, "cactoad");
    expect(back.hp).toBe(back.maxHp);
    expect(distance(back, alphaLairs().get("desert")!)).toBeLessThan(1);
  });

  it("caught, a pack leader pays the catch XP and ALPHA.xp together once the ball has clicked shut", async () => {
    const { room, client, player } = await setup();
    const { owned } = await giveCompanion(room, client, player, "emberpup", 10);
    owned.xp = 0;
    player.palAuto = false; // no hits of its own to count
    const [id, pal] = alphaOf(room, "cactoad");
    const level = pal.level;
    for (const other of [...room.state.pals.keys()]) if (other !== id) room.state.pals.delete(other);
    await ticks(room, 20); // wait out the throw cooldown of the first catch
    player.x = pal.x + 40;
    player.y = pal.y;
    const levelUps = collect<LevelUpMessage>(client, ServerMessage.LevelUp);
    vi.spyOn(Math, "random").mockReturnValue(0); // always below the capture chance
    client.send(ClientMessage.Throw, { palId: id });
    const result: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult, 2000);
    vi.restoreAllMocks();
    expect(result.success).toBe(true);

    // The throw pays nothing yet: a level-up now would give the catch away.
    expect(finishXp(XP_PER_CAPTURE, level)).toBeGreaterThan(XP_PER_CAPTURE);
    expect([owned.level, owned.xp]).toEqual([10, 0]);
    expect(levelUps).toHaveLength(0);
    await ticks(room, 5);
    expect([owned.level, owned.xp]).toEqual([10, 0]);

    await ticks(room, Math.ceil((captureRevealMs(result.shakes) + CAPTURE_NEWS_DELAY_MS) / 50) + 3);
    const total = addXp({ level: 10, xp: 0 }, finishXp(XP_PER_CAPTURE, level) + ALPHA.xp);
    expect([owned.level, owned.xp]).toEqual([total.level, total.xp]);
  });

  it("caught, everyone else hears the news before the level-up the ball's click pays for; the thrower is not told twice", async () => {
    const { room, client, player } = await setup();
    const { owned } = await giveCompanion(room, client, player, "emberpup", 6);
    owned.xp = 0;
    player.palAuto = false; // no hits of its own to count
    const watcher = await colyseus.connectTo(room, { name: "Watcher" });
    const [id, pal] = alphaOf(room, "cactoad");
    const level = pal.level;
    for (const other of [...room.state.pals.keys()]) if (other !== id) room.state.pals.delete(other);
    await ticks(room, 20); // wait out the throw cooldown of the first catch
    player.x = pal.x + 40;
    player.y = pal.y;
    // What this client reads, in the order it arrives. The news and the XP wait for the same moment (the ball
    // clicking shut), and timers due in the same tick run last-registered first: so the order is not a given.
    const order: string[] = [];
    client.onMessage(ServerMessage.Notice, (m: NoticeMessage) => order.push(m.text));
    client.onMessage(ServerMessage.LevelUp, (m: LevelUpMessage) => order.push(`LevelUp ${m.fromLevel} -> ${m.level}`));
    const heard: string[] = [];
    watcher.onMessage(ServerMessage.Notice, (m: NoticeMessage) => heard.push(m.text));
    watcher.onMessage(ServerMessage.LevelUp, (m: LevelUpMessage) => heard.push(`LevelUp ${m.fromLevel} -> ${m.level}`));
    vi.spyOn(Math, "random").mockReturnValue(0); // always below the capture chance
    client.send(ClientMessage.Throw, { palId: id });
    const result: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult, 2000);
    vi.restoreAllMocks();
    expect(result.success).toBe(true);
    // Nothing is paid at the throw; the XP of the click carries the pal over (and teaches Phun lửa).
    expect(order.filter((m) => m.startsWith("LevelUp"))).toEqual([]);
    await ticks(room, Math.ceil((captureRevealMs(result.shakes) + CAPTURE_NEWS_DELAY_MS) / 50) + 3);
    const expected = addXp({ level: 6, xp: 0 }, finishXp(XP_PER_CAPTURE, level) + ALPHA.xp);
    expect(expected.level).toBe(7);
    expect([owned.level, owned.xp]).toEqual([expected.level, expected.xp]);
    // The watcher reads the news, then one level-up from the old level (the last thing read).
    await vi.waitFor(() => expect(heard).toContain("LevelUp 6 -> 7"));
    const news = heard.indexOf(`★ ${player.name} đã bắt được Cactoad đầu đàn!`);
    expect(news).toBeGreaterThanOrEqual(0);
    expect(heard.filter((m) => m.startsWith("LevelUp"))).toEqual(["LevelUp 6 -> 7"]);
    expect(heard.indexOf("LevelUp 6 -> 7")).toBeGreaterThan(news);
    // The thrower read it in the result ("★ Bắt được ..."), so no second ★ notice, and still the one level-up.
    await vi.waitFor(() => expect(order).toContain("LevelUp 6 -> 7"));
    expect(order.filter((m) => m.startsWith("★"))).toEqual([]);
    expect(order.filter((m) => m.startsWith("LevelUp"))).toEqual(["LevelUp 6 -> 7"]);
    expect(result.alpha).toBe(true);
  });

  it("caught, if the thrower leaves before the ball clicks shut, the others still hear the news and no XP is paid", async () => {
    const { room, client, player } = await setup();
    const { owned } = await giveCompanion(room, client, player, "emberpup", 6);
    owned.xp = 0;
    player.palAuto = false; // no hits of its own to count
    const watcher = await colyseus.connectTo(room, { name: "Watcher" });
    const heard = collect<NoticeMessage>(watcher, ServerMessage.Notice);
    const levelUps = collect<LevelUpMessage>(watcher, ServerMessage.LevelUp);
    const [id, pal] = alphaOf(room, "cactoad");
    for (const other of [...room.state.pals.keys()]) if (other !== id) room.state.pals.delete(other);
    await ticks(room, 20); // wait out the throw cooldown of the first catch
    player.x = pal.x + 40;
    player.y = pal.y;
    vi.spyOn(Math, "random").mockReturnValue(0); // always below the capture chance
    client.send(ClientMessage.Throw, { palId: id });
    const result: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult, 2000);
    vi.restoreAllMocks();
    expect(result.success).toBe(true);

    // The news and the XP share one timer: it must not lose the news because the pal that was to learn is gone.
    const news = `★ ${player.name} đã bắt được Cactoad đầu đàn!`;
    const sessionId = client.sessionId;
    room.shelterDelayMs = 0; // the goodbye's stand (T93) is not under test here
    await client.leave();
    await vi.waitFor(() => expect(room.state.players.has(sessionId)).toBe(false));
    await ticks(room, Math.ceil((captureRevealMs(result.shakes) + CAPTURE_NEWS_DELAY_MS) / 50) + 3);
    expect(heard.map((n) => n.text)).toContain(news);
    expect(levelUps).toHaveLength(0); // nobody to pay: no level-up is told for a pal that has gone with its owner
  });

  /** A level-6 emberpup one point short of level 7, following; returns it with a plain wild pal placed to throw at. */
  async function readyToCatch(room: GameRoom, client: any, player: Player) {
    const { owned } = await giveCompanion(room, client, player, "emberpup", 6);
    owned.xp = xpToNext(6) - 1;
    player.palAuto = false; // no hits of its own to count
    await ticks(room, 20); // wait out the throw cooldown of the first catch
    room.state.pals.clear();
    const id = placeWild(room, "leafkit", player, 60);
    return { owned, id };
  }

  it("a catch pays its XP once the ball has clicked shut, never before (a level-up must not give the catch away)", async () => {
    const { room, client, player } = await setup();
    const { owned, id } = await readyToCatch(room, client, player);
    const levelUps = collect<LevelUpMessage>(client, ServerMessage.LevelUp);
    vi.spyOn(Math, "random").mockReturnValue(0); // always below the capture chance
    client.send(ClientMessage.Throw, { palId: id });
    const result: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult, 2000);
    vi.restoreAllMocks();
    expect(result.success).toBe(true);

    await ticks(room, Math.ceil(captureRevealMs(result.shakes) / 50));
    expect(levelUps).toHaveLength(0);
    expect([owned.level, owned.xp]).toEqual([6, xpToNext(6) - 1]);

    await ticks(room, Math.ceil(CAPTURE_NEWS_DELAY_MS / 50) + 5);
    expect(levelUps.map((m) => [m.fromLevel, m.level])).toEqual([[6, 7]]);
  });

  it("a pal let go before the ball clicks shut learns nothing from that catch", async () => {
    const { room, client, player } = await setup();
    const { owned, id } = await readyToCatch(room, client, player);
    const levelUps = collect<LevelUpMessage>(client, ServerMessage.LevelUp);
    vi.spyOn(Math, "random").mockReturnValue(0); // always below the capture chance
    client.send(ClientMessage.Throw, { palId: id });
    const result: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult, 2000);
    vi.restoreAllMocks();
    client.send(ClientMessage.Release, { palId: owned.id });
    await ticks(room, Math.ceil((captureRevealMs(result.shakes) + CAPTURE_NEWS_DELAY_MS) / 50) + 5);
    expect(player.pals.includes(owned)).toBe(false);
    expect(levelUps).toHaveLength(0);
  });

  it("every notice says what it is about", async () => {
    const { room, client, player } = await setup();
    const watcher = await colyseus.connectTo(room, { name: "Watcher" });
    const notices = collect<NoticeMessage>(client, ServerMessage.Notice);
    const heard = collect<NoticeMessage>(watcher, ServerMessage.Notice);
    const kindOf = (start: string) => notices.find((n) => n.text.startsWith(start))?.kind;

    // refused: a berry with full health
    player.berries = 1;
    client.send(ClientMessage.Eat);
    await ticks(room, 3);
    expect(kindOf("Máu đang đầy")).toBe("refused");

    // quest + (after releasing it) done: the first catch finishes a quest
    await capture(room, client, player);
    await ticks(room, 3);
    expect(kindOf("Xong nhiệm vụ")).toBe("quest");
    client.send(ClientMessage.Release, { palId: player.pals[0].id });
    await ticks(room, 3);
    expect(kindOf("Đã thả")).toBe("done");

    // reward: a chest
    const chest = new Chest();
    chest.x = player.x;
    chest.y = player.y;
    room.state.chests.set("chest-kind", chest);
    (room as any).openChest(client.sessionId, "chest-kind", chest);
    await ticks(room, 3);
    expect(kindOf("Rương báu!")).toBe("reward");

    // news: a pack leader beaten, heard by everyone
    const [id, pal] = alphaOf(room, "cactoad");
    pal.hp = 1;
    (room as any).daze(id, pal);
    (room as any).knockOut(id, pal, client.sessionId);
    await ticks(room, 3);
    expect(kindOf("★")).toBe("news");
    expect(heard.find((n) => n.text.startsWith("★"))?.kind).toBe("news");
  });

  it("a big gain skips levels: one LevelUp from the old level, after the news", async () => {
    const { room, client, player } = await setup();
    const { owned } = await giveCompanion(room, client, player, "emberpup", 6);
    owned.xp = 190;
    player.palAuto = false;
    // What this client reads, in the order it arrives.
    const order: string[] = [];
    client.onMessage(ServerMessage.Notice, (m: NoticeMessage) => order.push(m.text));
    client.onMessage(ServerMessage.LevelUp, (m: LevelUpMessage) => order.push(`LevelUp ${m.fromLevel} -> ${m.level}`));
    const [id, pal] = alphaOf(room, "cactoad");
    pal.hp = 1;
    (room as any).daze(id, pal);
    (room as any).knockOut(id, pal, client.sessionId);
    await ticks(room, 2);
    // 190 + 300 is the 191 for level 7, the 241 for level 8 and 58 over: past the level that teaches the second skill.
    expect([owned.level, owned.xp]).toEqual([8, 190 + ALPHA.xp - xpToNext(6) - xpToNext(7)]);
    const news = order.indexOf(`★ ${player.name} đã hạ Cactoad đầu đàn!`);
    expect(news).toBeGreaterThanOrEqual(0);
    expect(order.filter((m) => m.startsWith("LevelUp"))).toEqual(["LevelUp 6 -> 8"]);
    expect(order.indexOf("LevelUp 6 -> 8")).toBeGreaterThan(news); // the level-up is the last thing read
  });
});

describe("boss", () => {

  it("spawns one boss by the volcano that cannot be captured", async () => {
    const { room, client, player } = await setup();
    player.hat = "nonla"; // the volcano is hot
    const [bossId, boss] = bossOf(room)!;
    expect(boss.maxHp).toBeGreaterThan(500);
    expect(boss.level).toBe(BOSS.level);
    player.x = boss.x - 60;
    player.y = boss.y;
    const notices: string[] = [];
    client.onMessage(ServerMessage.Notice, (m: NoticeMessage) => notices.push(m.text));
    client.send(ClientMessage.Throw, { palId: bossId });
    await ticks(room, 3);
    expect(room.state.pals.has(bossId)).toBe(true);
    expect(notices.at(-1)).toContain("trùm");
  });

  it("stomps everyone nearby", async () => {
    const { room, client, player } = await setup();
    player.hat = "nonla"; // the volcano is hot
    const [, boss] = bossOf(room)!;
    player.x = boss.x - 50;
    player.y = boss.y;
    await client.waitForMessage(ServerMessage.BossStomp, 8000);
    expect(player.hp).toBeLessThan(PLAYER_MAX_HP);
  });

  it("rewards everyone who helped when defeated", async () => {
    const { room, client, player } = await setup();
    player.hat = "nonla"; // the volcano is hot
    const [bossId, boss] = bossOf(room)!;
    // Only the boss in reach (a wild pal wandering closer would take the hit).
    for (const id of [...room.state.pals.keys()]) if (id !== bossId) room.state.pals.delete(id);
    player.x = boss.x - 50;
    player.y = boss.y;
    boss.hp = 5;
    const before = { stone: player.stone, greatBalls: player.greatBalls };
    client.send(ClientMessage.Attack);
    await client.waitForMessage(ServerMessage.BossDefeated);
    expect(room.state.pals.has(bossId)).toBe(false);
    expect(player.stone).toBe(before.stone + BOSS.reward.stone);
    expect(player.greatBalls).toBe(before.greatBalls + BOSS.reward.greatBalls);
  });

  it("the pal of everyone who helped learns BOSS.xp, after the reward notice", async () => {
    const { room, client, player } = await setup();
    player.hat = "nonla"; // the volcano is hot
    const { owned } = await giveCompanion(room, client, player, "emberpup", 6);
    owned.xp = 190;
    player.palAuto = false;
    // A second helper with no pal: the reward still reaches them, without the XP line.
    const friend = await colyseus.connectTo(room, { name: "Helper" });
    const other = room.state.players.get(friend.sessionId)!;
    (room as any).bossHelpers.add(friend.sessionId);
    const stoneBefore = other.stone;
    const friendNotices = collect<NoticeMessage>(friend, ServerMessage.Notice);
    const friendLevelUps = collect<LevelUpMessage>(friend, ServerMessage.LevelUp);

    const [bossId, boss] = bossOf(room)!;
    for (const id of [...room.state.pals.keys()]) if (id !== bossId) room.state.pals.delete(id);
    player.x = boss.x - 50;
    player.y = boss.y;
    boss.hp = 5;
    // What the first player reads, in the order it arrives.
    const order: string[] = [];
    const rewardKinds = collect<NoticeMessage>(client, ServerMessage.Notice);
    client.onMessage(ServerMessage.Notice, (m: NoticeMessage) => order.push(m.text));
    client.onMessage(ServerMessage.LevelUp, (m: LevelUpMessage) => order.push(`LevelUp ${m.fromLevel} -> ${m.level}`));
    client.send(ClientMessage.Attack);
    await client.waitForMessage(ServerMessage.BossDefeated);
    await ticks(room, 2);

    // 190 + 250 is the 191 for level 7, the 241 for level 8 and 8 over.
    expect([owned.level, owned.xp]).toEqual([8, 190 + BOSS.xp - xpToNext(6) - xpToNext(7)]);
    expect(order.filter((m) => m.startsWith("LevelUp"))).toEqual(["LevelUp 6 -> 8"]);
    const won = order.findIndex((m) => m.startsWith("Hạ được trùm"));
    expect(won).toBeGreaterThanOrEqual(0);
    expect(order[won]).toContain(`Emberpup +${BOSS.xp} XP`);
    expect(rewardKinds.find((n) => n.text.startsWith("Hạ được trùm"))?.kind).toBe("reward");
    expect(order.indexOf("LevelUp 6 -> 8")).toBeGreaterThan(won); // the level-up is the last thing read

    expect(other.stone).toBe(stoneBefore + BOSS.reward.stone);
    expect(friendNotices.find((n) => n.text.startsWith("Hạ được trùm"))?.text).not.toContain("XP");
    expect(friendLevelUps.filter((m) => m.playerId === friend.sessionId)).toHaveLength(0);
  });

  it("a pal already at MAX_LEVEL is promised no XP in the boss reward", async () => {
    const { room, client, player } = await setup();
    player.hat = "nonla"; // the volcano is hot
    const { owned } = await giveCompanion(room, client, player, "emberpup", MAX_LEVEL);
    owned.xp = 0;
    player.palAuto = false;
    const [bossId, boss] = bossOf(room)!;
    for (const id of [...room.state.pals.keys()]) if (id !== bossId) room.state.pals.delete(id);
    player.x = boss.x - 50;
    player.y = boss.y;
    boss.hp = 5;
    const notices = collect<NoticeMessage>(client, ServerMessage.Notice);
    const levelUps = collect<LevelUpMessage>(client, ServerMessage.LevelUp);
    client.send(ClientMessage.Attack);
    await client.waitForMessage(ServerMessage.BossDefeated);
    await ticks(room, 2);
    const won = notices.find((n) => n.text.startsWith("Hạ được trùm"));
    expect(won).toBeDefined();
    expect(won!.text).not.toContain("XP");
    expect(levelUps).toHaveLength(0);
    expect([owned.level, owned.xp]).toEqual([MAX_LEVEL, 0]);
  });

  const bossItems = WEARABLES.filter((w) => w.from === "boss");
  const sums = "🪵\xa015  🪨\xa025  🫐\xa010  🔵\xa02";
  /** Beats the boss with these boss wearables already owned; returns the reward notice's text, checked for kind and no-break spaces. */
  const defeat = async (owned: string[]) => {
    const { room, client, player } = await setup();
    player.hat = "nonla"; // the volcano is hot
    for (const id of owned) player.wardrobe.push(id);
    const [bossId, boss] = bossOf(room)!;
    for (const id of [...room.state.pals.keys()]) if (id !== bossId) room.state.pals.delete(id);
    player.x = boss.x - 50;
    player.y = boss.y;
    boss.hp = 5;
    const notices = collect<NoticeMessage>(client, ServerMessage.Notice);
    client.send(ClientMessage.Attack);
    await client.waitForMessage(ServerMessage.BossDefeated);
    await ticks(room, 2);
    const won = notices.find((n) => n.text.startsWith("Hạ được trùm"))!;
    expect(won).toBeDefined();
    expect(won.kind).toBe("reward");
    expect(won.text).not.toMatch(/(🪵|🪨|🫐|🔵) \d/u); // no plain space between an icon and its number
    return won.text;
  };

  it("the boss reward notice says the resources, each icon held to its number by a no-break space, when nothing is left to win", async () => {
    expect(await defeat(bossItems.map((w) => w.id))).toBe(`Hạ được trùm! 🏆 ${sums}`);
  });

  it("the boss reward notice names the one item left to win after the resources", async () => {
    const wear = getWearable(bossItems[0].id)!;
    expect(await defeat(bossItems.slice(1).map((w) => w.id))).toBe(`Hạ được trùm! 🏆 ${sums}  ${wear.icon}\xa0${wear.name}`);
  });
});

describe("exploration", () => {
  it("has a closed chest at every chest spot", async () => {
    const { room } = await setup();
    expect(room.state.chests.size).toBe(CHEST_COUNT);
    const spots = defaultWorld().layout.chests;
    room.state.chests.forEach((chest, id) => {
      const spot = spots[Number(id.replace("chest", ""))];
      expect([chest.x, chest.y]).toEqual([spot.x, spot.y]);
    });
  });

  it("opens a chest the player walks up to and pays out its loot", async () => {
    const { room, client, player } = await setup();
    const [chestId, chest] = [...room.state.chests.entries()][0];
    const before = player.wood + player.stone + player.berries;
    player.x = chest.x + 10;
    player.y = chest.y;
    const opened: ChestOpenedMessage = await client.waitForMessage(ServerMessage.ChestOpened);
    expect(opened.chestId).toBe(chestId);
    expect(opened.playerId).toBe(client.sessionId);
    const gained = (opened.loot.wood ?? 0) + (opened.loot.stone ?? 0) + (opened.loot.berries ?? 0);
    expect(player.wood + player.stone + player.berries).toBe(before + gained);
    expect(room.state.chests.has(chestId)).toBe(false);
  });

  it("starts the quest chain and completes the first catch", async () => {
    const { room, client, player } = await setup();
    expect(player.questIndex).toBe(0);
    const done = client.waitForMessage(ServerMessage.QuestDone);
    const berries = player.berries;
    const snacks = player.snacks;
    await capture(room, client, player);
    const message: QuestDoneMessage = await done;
    expect(message.questId).toBe("first_catch");
    expect(player.questIndex).toBe(1);
    expect(player.berries).toBe(berries + (QUESTS[0].reward.berries ?? 0));
    expect(player.snacks).toBe(snacks + (QUESTS[0].reward.snacks ?? 0));
    expect(QUESTS[0].reward.snacks).toBeGreaterThan(0); // the snack teaches the feed button from the first pal on
  });

  it("counts reaching the snow mountains", async () => {
    const { room, player } = await setup();
    const snowQuest = QUESTS.findIndex((q) => q.id === "snow");
    player.questIndex = snowQuest;
    const { snow } = defaultWorld().layout.regions;
    const spot = (room as any).obstacles.resolve({ x: snow.x, y: snow.y }, 14);
    player.x = spot.x;
    player.y = spot.y;
    await ticks(room, 2);
    expect(player.questIndex).toBe(snowQuest + 1);
  });

  it("saves quest progress with the profile", async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const token = "quest-token-0123456789";
    const { room, client, player } = await setup(token);
    await capture(room, client, player);
    await client.leave();
    await ticks(room, 1);
    expect(db.load(token)!.quest.index).toBe(1);
  });
});

describe("regions and climate", () => {
  /**
   * A straight walk over open ground near the volcano, found in the fixed world: `home`, `stray` far from it and
   * `away` further along the same line. Nothing on the line (tree, rock, lake, volcano, sea) touches even the
   * boss's whole body, so a boss walking it is never pushed off its way, and the walk never depends on chance.
   */
  function bossWalk(): { home: Vec2; stray: Vec2; away: Vec2 } {
    const STRAY = 600; // beyond the boss's leash
    const PAST = 150; // more than the boss walks in the test
    const { layout, grid } = defaultWorld();
    const open = (p: Vec2) => !grid.blocked(p, BOSS.radius) && !isSea(layout.terrain, p.x, p.y);
    const clear = (from: Vec2, to: Vec2) => {
      const steps = Math.ceil(distance(from, to) / 8);
      for (let i = 0; i <= steps; i++) {
        if (!open({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps })) return false;
      }
      return true;
    };
    const unit = (degrees: number): Vec2 => ({ x: Math.cos((degrees * Math.PI) / 180), y: Math.sin((degrees * Math.PI) / 180) });
    const { volcano } = layout;
    // A fixed order (the rings the boss spawns on, then the angles), so the first walk found is always the same.
    for (let ring = 3; ring <= 13; ring++) {
      const r = volcano.r + ring * 32;
      for (let a = 0; a < 360; a += 5) {
        const spot = unit(a);
        const home = { x: volcano.x + spot.x * r, y: volcano.y + spot.y * r };
        for (let b = 0; b < 360; b += 5) {
          const dir = unit(b);
          const along = (d: number) => ({ x: home.x + dir.x * d, y: home.y + dir.y * d });
          if (clear(home, along(STRAY + PAST))) return { home, stray: along(STRAY), away: along(STRAY + PAST) };
        }
      }
    }
    throw new Error("no straight open walk for the boss near the volcano");
  }

  it("stops players at the sea until they build a raft", async () => {
    const { room, client, player } = await setup();
    const shore = (room as any).obstacles.resolve(westShore(), 14);
    player.x = shore.x;
    player.y = shore.y;
    client.send(ClientMessage.Input, { x: -1, y: 0 });
    await ticks(room, 10);
    expect(isSea(defaultWorld().layout.terrain, player.x, player.y)).toBe(false);
    player.raft = 1;
    await ticks(room, 10);
    expect(isSea(defaultWorld().layout.terrain, player.x, player.y)).toBe(true);
  });

  // Waits for real: one climate tick (2 s from room creation), then 50 ticks = 2.5 s. Measured 4.5 s in
  // `npm test` and over 5 s when run alone on a busy machine, hence the explicit limit.
  it("hurts players in the snow unless they wear a coat", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear(); // the snow's pack leader lives right there
    const notices: string[] = [];
    const noticeKinds = collect<NoticeMessage>(client, ServerMessage.Notice);
    client.onMessage(ServerMessage.Notice, (m: NoticeMessage) => notices.push(m.text));
    const { snow } = defaultWorld().layout.regions;
    const spot = (room as any).obstacles.resolve(snow, 14);
    player.x = spot.x;
    player.y = spot.y;
    const damage: DamageMessage = await client.waitForMessage(ServerMessage.Damage, 4000);
    expect(damage.cause).toBe("cold");
    expect(player.hp).toBeLessThan(PLAYER_MAX_HP);
    expect(notices.some((n) => n.includes("lạnh"))).toBe(true);
    expect(noticeKinds.find((n) => n.text.includes("lạnh"))?.kind).toBe("warning");

    player.outfit = "coat";
    player.hp = PLAYER_MAX_HP;
    await ticks(room, 50); // 2.5 s: more than one climate tick
    expect(player.hp).toBe(PLAYER_MAX_HP);
  }, 15_000);

  it("lets players pick berries from a fruit bush", async () => {
    const { room, client, player } = await setup();
    const [fruitId, fruit] = [...room.state.fruits.entries()][0];
    player.x = fruit.x + 20;
    player.y = fruit.y;
    // Keep wild pals away so the attack picks the bush.
    room.state.pals.forEach((pal) => {
      if (distance(pal, player) < 200) pal.x = player.x + 600;
    });
    const berries = player.berries;
    client.send(ClientMessage.Attack);
    const harvested: HarvestedMessage = await client.waitForMessage(ServerMessage.Harvested);
    expect(harvested.fruitId).toBe(fruitId);
    expect(player.berries).toBe(berries + harvested.amount);
    expect(room.state.fruits.has(fruitId)).toBe(false);
  });

  it("puts the boss at the foot of the volcano and wild pals on land", async () => {
    const { room } = await setup();
    const { layout } = defaultWorld();
    const [, boss] = bossOf(room)!;
    expect(distance(boss, layout.volcano)).toBeLessThan(layout.volcano.r + 15 * 32);
    room.state.pals.forEach((pal) => expect(isSea(layout.terrain, pal.x, pal.y)).toBe(false));
  });

  it("walks the boss back home when it strays", async () => {
    const { room } = await setup();
    const [bossId, boss] = bossOf(room)!;
    const { home, stray, away } = bossWalk();
    (room as any).bossHome = { ...home };
    boss.x = stray.x;
    boss.y = stray.y;
    // Left alone it would walk on, further out; only the leash can turn it back.
    const brain = (room as any).brains.get(bossId);
    brain.target = { ...away };
    brain.idleMs = 0;
    const before = distance(boss, home);
    await ticks(room, 40);
    expect(distance(boss, home)).toBeLessThan(before);
  });

  it("saves the wardrobe, what is worn and the look", async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const token = "gear-token-0123456789ab";
    const { room, client, player } = await setup(token);
    player.wardrobe.push("sword");
    client.send(ClientMessage.Equip, { slot: "weapon", id: "sword" });
    client.send(ClientMessage.SetLook, { hair: "bun", skin: 4 });
    await ticks(room, 3);
    await client.leave();
    await ticks(room, 1);
    const saved = db.load(token)!;
    expect(saved.wardrobe).toContain("sword");
    expect(saved.worn.weapon).toBe("sword");
    expect(saved.look).toMatchObject({ hair: "bun", skin: 4 });
  });
});

describe("looks, clothes and weapons", () => {
  it("joins with the look picked before, or a slot's own", async () => {
    const room = await colyseus.createRoom<GameRoom>(ROOM_NAME);
    const a = await colyseus.connectTo(room, { name: "A", look: { hair: "twintails", hairColor: 5, skin: 2 } });
    const b = await colyseus.connectTo(room, { name: "B", look: { hair: "mohawk", hairColor: 99 } });
    await room.waitForNextTimestep();
    expect(room.state.players.get(a.sessionId)).toMatchObject({ hair: "twintails", hairColor: 5, skin: 2 });
    const other = room.state.players.get(b.sessionId)!;
    expect(other.hair).not.toBe("mohawk"); // unknown: the slot's default
    expect(other.hairColor).toBeLessThan(8);
    expect([...other.wardrobe]).toEqual([...STARTER_WARDROBE]);
    expect(other.outfit).toBe(DEFAULT_WORN.outfit);
  });

  it("changes the look and wears only what is owned", async () => {
    const { room, client, player } = await setup();
    const notices: string[] = [];
    client.onMessage(ServerMessage.Notice, (m: NoticeMessage) => notices.push(m.text));
    client.send(ClientMessage.SetLook, { hair: "curly", hairColor: 3 });
    client.send(ClientMessage.Equip, { slot: "weapon", id: "bow" }); // not owned
    client.send(ClientMessage.Equip, { slot: "hat", id: "cap" });
    client.send(ClientMessage.Equip, { slot: "outfit", id: "" }); // always dressed
    await ticks(room, 3);
    expect(player).toMatchObject({ hair: "curly", hairColor: 3, weapon: "", hat: "cap", outfit: "explorer" });
    expect(notices.some((n) => n.includes("chưa có"))).toBe(true);
    client.send(ClientMessage.Equip, { slot: "hat", id: "" });
    await ticks(room, 2);
    expect(player.hat).toBe("");
  });

  it("hits harder with a weapon, and from afar with a bow", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    player.wardrobe.push("sword", "bow");
    player.weapon = "sword";
    placeWild(room, "leafkit", player);
    vi.spyOn(Math, "random").mockReturnValue(0.5); // no critical hits
    client.send(ClientMessage.Attack);
    const hit: HitMessage = await client.waitForMessage(ServerMessage.Hit);
    expect(hit.damage).toBe(weaponStats("sword").damage);

    room.state.pals.clear();
    player.weapon = "bow";
    placeWild(room, "leafkit", player, 150); // far beyond a swing
    await ticks(room, 15); // past the sword's cooldown
    client.send(ClientMessage.Attack);
    const shot: HitMessage = await client.waitForMessage(ServerMessage.Hit);
    expect(shot.damage).toBe(weaponStats("bow").damage);
  });

  it("armor stops part of the damage", async () => {
    const { room, client, player } = await setup();
    (room as any).damage({ kind: "player", id: client.sessionId }, 20, "");
    expect(player.hp).toBe(PLAYER_MAX_HP - 20);
    player.hp = PLAYER_MAX_HP;
    player.outfit = "knight";
    (room as any).damage({ kind: "player", id: client.sessionId }, 20, "");
    expect(player.hp).toBe(PLAYER_MAX_HP - 13); // 35% stopped
  });

  it("puts crafted clothes and weapons on right away", async () => {
    const { room, client, player } = await setup();
    player.x = WORLD_WIDTH / 2;
    player.y = WORLD_HEIGHT / 2 + 150;
    client.send(ClientMessage.PlaceBase);
    await ticks(room, 3);
    player.wood = 20;
    player.berries = 20;
    client.send(ClientMessage.Craft, { recipeId: "club" });
    client.send(ClientMessage.Craft, { recipeId: "warm_coat" });
    await ticks(room, 3);
    expect([...player.wardrobe]).toEqual(expect.arrayContaining(["club", "coat"]));
    expect(player.weapon).toBe("club");
    expect(player.outfit).toBe("coat");
    client.send(ClientMessage.Craft, { recipeId: "club" }); // only one of each
    await ticks(room, 3);
    expect(player.wardrobe.filter((id) => id === "club")).toHaveLength(1);
  });
});

describe("chopping, dodging, dizzy pals", () => {
  /** A tree or rock in the open, away from fruit bushes, the player standing next to it. */
  function besideNode(kind: "tree" | "rock") {
    const { layout } = defaultWorld();
    const node = gatherNodes(layout).find((n) =>
      n.kind === kind && n.x > 600 && n.y > 600 && layout.fruits.every((f) => distance(f, n) > 160)
      && !isSea(layout.terrain, n.x + n.radius + 20, n.y));
    return { node: node!, spot: { x: node!.x + node!.radius + PLAYER_RADIUS + 3, y: node!.y } };
  }

  it("chops wood from a tree until it is used up", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const { spot } = besideNode("tree");
    player.x = spot.x;
    player.y = spot.y;
    const gathered: GatheredMessage[] = [];
    client.onMessage(ServerMessage.Gathered, (m: GatheredMessage) => gathered.push(m));
    for (let i = 0; i < NODE_HITS.tree; i++) {
      client.send(ClientMessage.Attack);
      await ticks(room, 10); // past the punch's cooldown
    }
    expect(gathered).toHaveLength(NODE_HITS.tree);
    const node = gathered[0].node;
    expect(gathered.every((m) => m.node === node && m.resource === "wood" && m.amount === 1)).toBe(true);
    expect(gathered.map((m) => m.depleted)).toEqual([...Array(NODE_HITS.tree - 1).fill(false), true]);
    expect(player.wood).toBe(NODE_HITS.tree);
    expect(room.state.felled.has(nodeId(node))).toBe(true);
  });

  it("breaks twice the stone with a hammer", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const { spot } = besideNode("rock");
    player.x = spot.x;
    player.y = spot.y;
    player.wardrobe.push("hammer");
    player.weapon = "hammer";
    client.send(ClientMessage.Attack);
    const msg: GatheredMessage = await client.waitForMessage(ServerMessage.Gathered);
    expect(msg).toMatchObject({ resource: "stone", amount: 2 });
    expect(player.stone).toBe(2);
  });

  it("dashes a fixed distance, then waits for the cooldown", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    player.x = WORLD_WIDTH / 2;
    player.y = WORLD_HEIGHT / 2 + 150;
    const startX = player.x;
    client.send(ClientMessage.Dash, { x: 1, y: 0 });
    await ticks(room, 8);
    expect(player.x).toBeCloseTo(startX + (DASH_SPEED * DASH_MS) / 1000, 0);
    const afterFirst = player.x;
    client.send(ClientMessage.Dash, { x: -1, y: 0 });
    await ticks(room, 4);
    expect(player.x).toBe(afterFirst);
  });

  it("winds up before biting: stepping away dodges it", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const id = placeWild(room, "emberpup", player);
    const pal = room.state.pals.get(id)!;
    pal.maxHp = pal.hp = 500;
    const damage: DamageMessage[] = [];
    client.onMessage(ServerMessage.Damage, (m: DamageMessage) => damage.push(m));
    client.send(ClientMessage.Attack);
    for (let i = 0; i < 40 && pal.windup !== "bite"; i++) await ticks(room, 1);
    expect(pal.windup).toBe("bite");
    player.x -= 160;
    const lunge: LungeMessage = await client.waitForMessage(ServerMessage.Lunge);
    expect(lunge).toMatchObject({ palId: id, targetId: client.sessionId, dodged: true });
    expect(damage).toHaveLength(0);
    expect(player.hp).toBe(PLAYER_MAX_HP);
  });

  it("misses a dashing player, and bites push the others back", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const id = placeWild(room, "emberpup", player);
    room.state.pals.get(id)!.maxHp = room.state.pals.get(id)!.hp = 500;
    (room as any).controls.get(client.sessionId).invulnerableUntil = Infinity;
    client.send(ClientMessage.Attack);
    const dodged: LungeMessage = await client.waitForMessage(ServerMessage.Lunge);
    expect(dodged.dodged).toBe(true);
    expect(player.hp).toBe(PLAYER_MAX_HP);

    (room as any).controls.get(client.sessionId).invulnerableUntil = 0;
    (room as any).skillGapUntil.set(`w:${id}`, Infinity); // bites only
    const before = { x: player.x, y: player.y };
    const bite: DamageMessage = await client.waitForMessage(ServerMessage.Damage, 4000);
    expect(bite.skill).toBeUndefined();
    expect(bite.push).toBeGreaterThan(0);
    expect(distance(player, before)).toBeGreaterThan(5);
  });

  it("makes a pal dizzy at 1 HP; one more hit knocks it out for loot", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const id = placeWild(room, "pebblet", player);
    const pal = room.state.pals.get(id)!;
    pal.hp = 5;
    client.send(ClientMessage.Attack);
    await ticks(room, 2);
    expect(pal.hp).toBe(1);
    expect(pal.dizzy).toBe(true);
    const where = { x: pal.x, y: pal.y };
    await ticks(room, 10);
    expect(pal).toMatchObject({ ...where, windup: "" }); // reeling, not fighting

    const before = player.stone + player.wood + player.berries;
    client.send(ClientMessage.Attack);
    const ko: DefeatedMessage = await client.waitForMessage(ServerMessage.Defeated);
    expect(ko).toMatchObject({ palId: id, playerId: client.sessionId });
    expect(room.state.pals.has(id)).toBe(false);
    expect(ko.loot.stone).toBeGreaterThan(0);
    expect(player.stone + player.wood + player.berries).toBe(before + ko.loot.stone);
  });

  it("shakes off the daze with some health back; a dizzy pal is easier to catch", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const id = placeWild(room, "pebblet", player, 60);
    const pal = room.state.pals.get(id)!;
    pal.hp = 1;
    vi.spyOn(Math, "random").mockReturnValue(0.999); // every catch fails
    client.send(ClientMessage.Throw, { palId: id });
    const calm: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult);
    (room as any).daze(id, pal);
    (room as any).inBall.delete(id);
    await ticks(room, 20); // past the throw cooldown
    client.send(ClientMessage.Throw, { palId: id });
    const dizzy: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult);
    vi.restoreAllMocks();
    expect(dizzy.chance).toBeGreaterThan(calm.chance);
    expect(dizzy.shakes).toBeGreaterThanOrEqual(1);

    (room as any).inBall.delete(id);
    (room as any).dizzyUntil.set(id, 0);
    await ticks(room, 2);
    expect(pal.dizzy).toBe(false);
    expect(pal.hp).toBe(Math.round(pal.maxHp * DIZZY_RECOVER));
  });

  it("holds a pal in the ball while it wobbles, then lets it break out", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const id = placeWild(room, "emberpup", player, 40);
    vi.spyOn(Math, "random").mockReturnValue(0.999);
    client.send(ClientMessage.Throw, { palId: id });
    const result: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult);
    vi.restoreAllMocks();
    expect(result).toMatchObject({ success: false, shakes: 1 });
    const hits: HitMessage[] = [];
    client.onMessage(ServerMessage.Hit, (m: HitMessage) => hits.push(m));
    client.send(ClientMessage.Attack);
    await ticks(room, 4);
    expect(hits).toHaveLength(0); // cannot be hit inside the ball
    await ticks(room, 30);
    expect((room as any).inBall.has(id)).toBe(false);
    expect(room.state.pals.get(id)!.angry).toBe(true); // out, and cross with the thrower
  });

  it("lands critical hits and knocks pals back", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const id = placeWild(room, "pebblet", player);
    const pal = room.state.pals.get(id)!;
    pal.maxHp = pal.hp = 500;
    vi.spyOn(Math, "random").mockReturnValue(0); // a critical hit
    const startX = pal.x;
    (room as any).handleAttack(room.clients.find((c) => c.sessionId === client.sessionId));
    vi.restoreAllMocks();
    expect(pal.hp).toBe(500 - Math.round(weaponStats("").damage * CRIT_MULTIPLIER));
    expect(pal.x).toBeCloseTo(startX + weaponStats("").knockback, 0);
    const hit: HitMessage = await client.waitForMessage(ServerMessage.Hit);
    expect(hit.crit).toBe(true);
  });

  it("passive pals run away when hit", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const id = placeWild(room, "leafkit", player);
    client.send(ClientMessage.Attack);
    await ticks(room, 20);
    // From 30 px away it runs at chase speed (about 90 px/s) for FLEE_MS.
    expect(distance(room.state.pals.get(id)!, player)).toBeGreaterThan(100);
  });

  it("a hit Voltmouse runs away slower than the player", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    plantTrees(room, []);
    player.x = 3200;
    player.y = 2560;
    const id = placeWild(room, "voltmouse", player);
    const pal = room.state.pals.get(id)!;
    (room as any).provoke(id, { kind: "player", id: client.sessionId });
    const start = { x: pal.x, y: pal.y };
    // Synchronous loop: the room clock never runs, so the flee timer stays valid throughout.
    for (let i = 0; i < 20; i++) (room as any).tick(TICK_MS);
    const seconds = (20 * TICK_MS) / 1000;
    expect(distance(pal, start)).toBeCloseTo(fleeSpeed(getSpecies("voltmouse").speed) * seconds, 0);
    expect(distance(pal, start)).toBeLessThan(PLAYER_SPEED * seconds);
    expect(pal.x).toBeGreaterThan(start.x);
  });

  /** Runs 20 real ticks and reports how far the pal got, how many ticks it stood nearly still, and whether it ever touched the sea. */
  async function fleeRun(room: GameRoom, id: string) {
    const pal = room.state.pals.get(id)!;
    const terrain = defaultWorld().layout.terrain;
    const start = { x: pal.x, y: pal.y };
    const minStep = 0.3 * fleeSpeed(getSpecies("voltmouse").speed) * (TICK_MS / 1000);
    let stuck = 0, swam = false;
    for (let i = 0; i < 20; i++) {
      const before = { x: pal.x, y: pal.y };
      await room.waitForNextTimestep();
      if (distance(pal, before) < minStep) stuck++;
      if (isSea(terrain, pal.x, pal.y)) swam = true;
    }
    return { moved: distance(pal, start), stuck, swam };
  }

  it("a hit passive pal with a tree right behind it runs around the tree", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const C = { x: 3200, y: 2560 };
    const tree = { x: C.x + 40, y: C.y, r: 14 };
    plantTrees(room, [tree]);
    player.x = C.x - 30;
    player.y = C.y;
    const id = placeWild(room, "voltmouse", player, 30);
    (room as any).provoke(id, { kind: "player", id: client.sessionId });
    const run = await fleeRun(room, id);
    const pal = room.state.pals.get(id)!;
    expect(run.moved).toBeGreaterThanOrEqual(70);
    expect(run.stuck).toBeLessThanOrEqual(1);
    expect(distance(pal, player)).toBeGreaterThan(80);
    expect(distance(pal, tree)).toBeGreaterThanOrEqual(14 + 12 - 0.01);
  });

  it("a hit passive pal at the shore runs along it instead of standing still", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    plantTrees(room, []);
    const s = westShore();
    player.x = s.x + 30;
    player.y = s.y;
    const id = placeWild(room, "voltmouse", player, -30);
    (room as any).provoke(id, { kind: "player", id: client.sessionId });
    const run = await fleeRun(room, id);
    expect(run.swam).toBe(false);
    expect(run.moved).toBeGreaterThanOrEqual(70);
    expect(run.stuck).toBeLessThanOrEqual(1);
  });

  it("a hit again from the other side makes a fleeing pal pick a new heading at once", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    plantTrees(room, []);
    player.x = 3200;
    player.y = 2560;
    const id = placeWild(room, "voltmouse", player);
    const pal = room.state.pals.get(id)!;
    const hit = { kind: "player", id: client.sessionId };
    (room as any).provoke(id, hit);
    // Synchronous ticks: the room clock stands still, so a held heading would stay held.
    (room as any).tick(TICK_MS);
    const east = pal.x;
    expect(east).toBeGreaterThan(3230);
    expect((room as any).fleeing.get(id).steerUntil).toBeGreaterThan(0);
    player.x = pal.x + 30;
    (room as any).provoke(id, hit);
    expect((room as any).fleeing.get(id).steerUntil).toBe(0);
    (room as any).tick(TICK_MS);
    expect(pal.x).toBeLessThan(east);
  });

  it("only passive common pals flee and steer: aggressive, defensive and alpha pals fight back", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const hit = { kind: "player", id: client.sessionId };
    const ids = [placeWild(room, "scorchtail", player), placeWild(room, "emberpup", player), placeWild(room, "voltmouse", player)];
    room.state.pals.get(ids[2])!.alpha = true;
    for (const id of ids) {
      (room as any).provoke(id, hit);
      expect((room as any).fleeing.has(id)).toBe(false);
      expect((room as any).wildAggro.has(id)).toBe(true);
    }
  });

  it("companions leave a dizzy pal for their owner", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    room.state.pals.clear();
    const id = placeWild(room, "pebblet", player);
    room.state.pals.get(id)!.hp = 3;
    client.send(ClientMessage.Attack);
    await ticks(room, 2);
    expect(room.state.pals.get(id)!.dizzy).toBe(true);
    const companionHits: HitMessage[] = [];
    client.onMessage(ServerMessage.Hit, (m: HitMessage) => m.companionId && companionHits.push(m));
    await ticks(room, 30);
    expect(companionHits).toHaveLength(0);
    expect(room.state.pals.has(id)).toBe(true);
  });

  it("the boss rears up before it stomps, and a dashing player gets away", async () => {
    const { room, client, player } = await setup();
    player.hat = "nonla"; // the volcano is hot
    const [, boss] = bossOf(room)!;
    player.x = boss.x - 50;
    player.y = boss.y;
    (room as any).controls.get(client.sessionId).invulnerableUntil = Infinity;
    let reared = false;
    for (let i = 0; i < 160 && !reared; i++) {
      await ticks(room, 1);
      reared = boss.windup === "stomp";
    }
    expect(reared).toBe(true);
    await client.waitForMessage(ServerMessage.BossStomp, 3000);
    expect(player.hp).toBe(PLAYER_MAX_HP);
  });
});

/** Puts resting pals straight into a player's party (no catching needed) and returns them. */
function addPals(player: Pick<Player, "pals">, n: number, speciesId = "leafkit"): OwnedPal[] {
  const added: OwnedPal[] = [];
  for (let i = 0; i < n; i++) {
    const owned = new OwnedPal();
    owned.id = `fill-${player.pals.length}-${Math.random().toString(36).slice(2, 8)}`;
    owned.speciesId = speciesId;
    owned.level = 1;
    owned.xp = 0;
    owned.assignment = "";
    owned.alpha = false;
    player.pals.push(owned);
    added.push(owned);
  }
  return added;
}

describe("releasing pals and a full party", () => {
  it("lets a resting pal go for good; ignores unknown ids, bad payloads and other players' pals", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player); // A follows
    const [b, c] = addPals(player, 2);
    const [idA, idB, idC] = [player.pals[0].id, b.id, c.id];
    const other = await colyseus.connectTo(room, { name: "Other" });
    const notices = collect<NoticeMessage>(client, ServerMessage.Notice);
    const ids = () => player.pals.map((p) => p.id);

    other.send(ClientMessage.Release, { palId: idB }); // somebody else's pal
    client.send(ClientMessage.Release, { palId: "nope" });
    client.send(ClientMessage.Release, { palId: 42 });
    client.send(ClientMessage.Release, {});
    client.send(ClientMessage.Release);
    await ticks(room, 3);
    expect(ids()).toEqual([idA, idB, idC]);
    expect(notices).toHaveLength(0); // refusals are silent: nothing to learn from them, nothing to flood with

    client.send(ClientMessage.Release, { palId: idB });
    await ticks(room, 3);
    expect(ids()).toEqual([idA, idC]);
    // The client's own copy of the state loses it too (a removal from the middle of the list).
    await vi.waitFor(() => expect([...client.state.players.get(client.sessionId)!.pals].map((p: OwnedPal) => p.id)).toEqual([idA, idC]));
    expect(notices.at(-1)?.text).toContain("Đã thả");
    expect(player.activePalId).toBe(idA); // the follower is untouched
    expect(room.state.companions.has(idA)).toBe(true);
  });

  it("releasing the follower, even the last pal, sends it away and forgets it", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    const id = player.pals[0].id;
    expect(player.activePalId).toBe(id);
    // Things only the server keeps about a pal: an order for it, its tiredness, its recharges and its cast.
    // Standing mid-cast keeps the order from being carried out (or dropped) before the release arrives.
    const inner = room as any;
    inner.controls.get(client.sessionId).skillOrder = { companionId: id, skill: "seed_shot", until: Number.MAX_SAFE_INTEGER };
    inner.faintedUntil.set(id, Number.MAX_SAFE_INTEGER);
    inner.skillReady.set(`c:${id}`, new Map([["seed_shot", Number.MAX_SAFE_INTEGER]]));
    inner.castingUntil.set(`c:${id}`, Number.MAX_SAFE_INTEGER);

    client.send(ClientMessage.Release, { palId: id });
    await ticks(room, 2);
    expect(player.pals.length).toBe(0);
    expect(player.activePalId).toBe("");
    expect(room.state.companions.has(id)).toBe(false);
    expect(inner.controls.get(client.sessionId).skillOrder).toBeUndefined();
    expect(inner.faintedUntil.has(id)).toBe(false);
    expect(inner.skillReady.has(`c:${id}`)).toBe(false);
    expect(inner.castingUntil.has(`c:${id}`)).toBe(false);

    // Like a new player's first catch: the next pal follows by itself.
    await ticks(room, 20);
    await capture(room, client, player);
    expect(player.pals.length).toBe(1);
    expect(player.activePalId).toBe(player.pals[0].id);
  });

  it("releasing a worker takes it off the camp; the other workers carry on", async () => {
    const { room, client, player } = await setup();
    player.x = WORLD_WIDTH / 2;
    player.y = WORLD_HEIGHT / 2 + 150;
    client.send(ClientMessage.PlaceBase);
    await ticks(room, 3);
    expect(player.hasBase).toBe(true);
    await capture(room, client, player);
    const [b] = addPals(player, 1);
    const [idA, idB] = [player.pals[0].id, b.id];
    client.send(ClientMessage.Assign, { palId: idA, assignment: "work" });
    client.send(ClientMessage.Assign, { palId: idB, assignment: "work" });
    await ticks(room, 2);
    expect(room.state.companions.get(idA)?.mode).toBe("work");
    expect(room.state.companions.get(idB)?.mode).toBe("work");

    client.send(ClientMessage.Release, { palId: idA });
    await ticks(room, 2);
    expect(room.state.companions.has(idA)).toBe(false);
    expect(player.pals.map((p) => p.id)).toEqual([idB]);
    expect(room.state.companions.get(idB)?.mode).toBe("work");
  });

  it("a released pal stays gone after rejoining", async () => {
    const token = "release-token-0123456789";
    const first = await setup(token);
    await capture(first.room, first.client, first.player); // A follows
    const [b] = addPals(first.player, 1);
    const idA = first.player.pals[0].id;
    first.client.send(ClientMessage.Release, { palId: idA });
    await ticks(first.room, 2);
    await first.client.leave();
    await colyseus.cleanup();

    const second = await setup(token);
    expect(second.player.pals.map((p) => p.id)).toEqual([b.id]);
    expect(second.player.activePalId).toBe("");
    expect(second.room.state.companions.size).toBe(0);
  });

  // The test above leaves the room, so onLeave saves and a missing scheduleSave in release() goes unseen; this one stays.
  // Waits SAVE_DELAY_MS (2 s) for real: the batched save, not the one made on leaving. About 2.3 s in all.
  it("a release is saved within the batch delay while the player stays in the world", { timeout: 10_000 }, async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const token = "release-save-token-0123456789";
    const { room, client, player } = await setup(token);
    room.state.pals.clear(); // no wild pal to fight or catch: only the release asks for a save
    const [a, b] = addPals(player, 2);
    const inner = room as any;
    inner.saves.saveNow(client.sessionId); // the saved profile has both
    expect(db.load(token)!.pals.map((p) => p.id)).toEqual([a.id, b.id]);
    expect(inner.controls.get(client.sessionId).saveScheduled).toBeFalsy(); // guard: no other save is on its way
    const scheduled = vi.spyOn(inner.saves, "scheduleSave");
    client.send(ClientMessage.Release, { palId: a.id });
    await vi.waitFor(() => expect(player.pals.map((p) => p.id)).toEqual([b.id]));
    expect(scheduled).toHaveBeenCalledWith(client.sessionId); // the release itself asked for the save
    await vi.waitFor(() => expect(db.load(token)!.pals.map((p) => p.id)).toEqual([b.id]), { timeout: 5000, interval: 100 });
    expect(room.state.players.has(client.sessionId)).toBe(true); // still in the world: no leave saved it
    expect(room.clients).toHaveLength(1);
  });

  it("a full party cannot throw: no ball is used and nothing is caught or lost, pack leaders included", async () => {
    const { room, client, player } = await setup();
    addPals(player, MAX_PARTY);
    const [alphaId, alpha] = [...room.state.pals.entries()].find(([, p]) => p.alpha)!;
    // Only the pals this test names are around: nobody else bites, and the throw's target is chosen by id.
    for (const id of [...room.state.pals.keys()]) if (id !== alphaId) room.state.pals.delete(id);
    const leaf = placeWild(room, "leafkit", player, 60);
    const leafPal = room.state.pals.get(leaf)!;
    leafPal.hp = 1; // a throw that went through would very likely catch it
    player.greatBalls = 1;
    const notices = collect<NoticeMessage>(client, ServerMessage.Notice);
    const results = collect<CaptureResultMessage>(client, ServerMessage.CaptureResult);

    // Twice in a row: only the first is answered (a refusal waits out the cooldown too).
    client.send(ClientMessage.Throw, { palId: leaf, ball: "great" });
    client.send(ClientMessage.Throw, { palId: leaf, ball: "great" });
    await ticks(room, 3);
    expect(results).toHaveLength(0);
    expect(room.state.pals.has(leaf)).toBe(true);
    expect((room as any).inBall.has(leaf)).toBe(false);
    expect(player.pals.length).toBe(MAX_PARTY);
    expect(player.greatBalls).toBe(1);
    expect(notices.map((n) => n.text)).toEqual([PARTY_FULL_TEXT]);

    // A pack leader gets the same answer.
    await ticks(room, 20);
    player.x = alpha.x + 40;
    player.y = alpha.y;
    client.send(ClientMessage.Throw, { palId: alphaId });
    await ticks(room, 3);
    expect(results).toHaveLength(0);
    expect(room.state.pals.has(alphaId)).toBe(true);
    expect(player.pals.length).toBe(MAX_PARTY);
    expect(notices.map((n) => n.text)).toEqual([PARTY_FULL_TEXT, PARTY_FULL_TEXT]);

    // Back by the leafkit, one place is freed and the next catch goes through: the party is full again, nothing lost.
    player.x = leafPal.x - 60;
    player.y = leafPal.y;
    client.send(ClientMessage.Release, { palId: player.pals[0].id });
    await ticks(room, 2);
    expect(player.pals.length).toBe(MAX_PARTY - 1);
    await ticks(room, 20);
    vi.spyOn(Math, "random").mockReturnValue(0); // always below the capture chance
    client.send(ClientMessage.Throw, { palId: leaf });
    const caught: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult);
    vi.restoreAllMocks();
    expect(caught.success).toBe(true);
    expect(player.pals.length).toBe(MAX_PARTY);
    expect(room.state.pals.has(leaf)).toBe(false);
  });

  it("the test hook that gives a pal says why when the party is full", async () => {
    vi.stubEnv("PETGAME_DEBUG", "1"); // the hooks are registered when the room is created
    try {
      const { room, client, player } = await setup();
      addPals(player, MAX_PARTY);
      const notices = collect<NoticeMessage>(client, ServerMessage.Notice);
      client.send("debug:givePal", { species: "leafkit" });
      await ticks(room, 3);
      expect(player.pals.length).toBe(MAX_PARTY);
      expect(notices.at(-1)?.text).toBe(PARTY_FULL_TEXT);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("the test hook that gives a pal makes a caught pack leader only with alpha: true", async () => {
    vi.stubEnv("PETGAME_DEBUG", "1"); // the hooks are registered when the room is created
    try {
      const { room, client, player } = await setup();
      client.send("debug:givePal", { species: "voltmouse", level: 15, alpha: true });
      await ticks(room, 3);
      expect(player.pals[0].alpha).toBe(true);
      expect(room.state.companions.get(player.pals[0].id)!.alpha).toBe(true);
      client.send("debug:givePal", { species: "leafkit", alpha: "yes" }); // only the value true counts
      await ticks(room, 3);
      expect(player.pals[1].alpha).toBe(false);
      expect(room.state.companions.get(player.activePalId)!.speciesId).toBe("leafkit");
      expect(room.state.companions.get(player.activePalId)!.alpha).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("the test hook that gives a pal keeps its level within 1..MAX_LEVEL", async () => {
    vi.stubEnv("PETGAME_DEBUG", "1"); // the hooks are registered when the room is created
    try {
      const { room, client, player } = await setup();
      for (const level of [50, 0, "x", 7.9]) {
        client.send("debug:givePal", { species: "leafkit", level });
        await ticks(room, 3);
      }
      expect(player.pals.map((p) => p.level)).toEqual([MAX_LEVEL, 1, 1, 7]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("letting a caught pack leader go names it so", async () => {
    const { room, client, player } = await setup();
    const [a] = addPals(player, 1, "voltmouse");
    a.alpha = true;
    const notices = collect<NoticeMessage>(client, ServerMessage.Notice);
    client.send(ClientMessage.Release, { palId: a.id });
    await ticks(room, 3);
    expect(notices.at(-1)?.text).toBe("Đã thả Voltmouse đầu đàn. Tạm biệt! 👋");
  });
});

describe("reconnecting after a dropped connection", () => {
  type TestClient = Awaited<ReturnType<typeof setup>>["client"];

  /**
   * Kills a player's socket from the server's side: the server sees it close abnormally (1006), as when the network dies.
   * The shelter of a drop normally waits shelterDelayMs (T25); here it starts at the next tick, so the tests about the
   * away state do not each wait 1.5 s. The tests of that delay itself pass `realDelay: true`.
   */
  function cutConnection(room: GameRoom, sessionId: string, { realDelay = false } = {}) {
    // Both ways, so the order of calls cannot silently drop the real delay (T25b).
    room.shelterDelayMs = realDelay ? DROP_SHELTER_DELAY_MS : 0;
    (room.clients.find((c) => c.sessionId === sessionId) as any).ref.terminate();
  }

  /**
   * Lets the client's own reconnection start right away (by default it waits for 5 s of uptime) but holds its
   * first try at a gate: the player stays away until the returned function opens it.
   */
  function holdReconnect(client: TestClient): () => void {
    client.reconnection.minUptime = 0;
    client.reconnection.minDelay = 10;
    client.reconnection.maxDelay = 50;
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    const reconnect = client.connection.reconnect.bind(client.connection);
    client.connection.reconnect = (query) => void gate.then(() => reconnect(query));
    return open;
  }

  /** Resolves once the client is back and the full state sent on its return is applied. Ask for it before opening the gate. */
  async function reconnected(client: TestClient) {
    await new Promise<void>((resolve) => client.onReconnect.once(resolve));
    await client.waitForNextPatch();
  }

  /** A world with `n` players: the first from `setup`, then `n - 1` more. */
  async function crowd(n: number) {
    const { room, client } = await setup();
    const clients = [client];
    for (let i = 1; i < n; i++) clients.push(await colyseus.connectTo(room, { name: `Player ${i + 1}` }));
    return { room, clients };
  }

  const holdsOf = (room: GameRoom) => (room as any).holds as Map<string, unknown>;

  it("holds a dropped player where they stood, safe, with their pal frozen; the SDK's own retry brings the same player back", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    const sessionId = client.sessionId;
    const palId = player.activePalId;
    const companion = room.state.companions.get(palId)!;
    client.send(ClientMessage.Input, { x: 1, y: 0 });
    await ticks(room, 3);
    // The pal lags well behind (a pal that still followed would run up to its owner) and is hurt (time would heal it).
    companion.x = player.x - 200;
    companion.y = player.y;
    companion.hp = Math.round(companion.maxHp / 2);
    const letGo = holdReconnect(client);
    cutConnection(room, sessionId);
    await vi.waitFor(() => expect(player.offline).toBe(true));
    const still = { x: player.x, y: player.y, hp: player.hp, palX: companion.x, palY: companion.y, palHp: companion.hp };

    // A biter right next to them and after them, and blows that land anyway (with a shove): none of it counts.
    room.state.pals.clear();
    const foe = placeWild(room, "scorchtail", player, 30);
    (room as any).provoke(foe, { kind: "player", id: sessionId });
    (room as any).damage({ kind: "player", id: sessionId, pos: player }, 40, foe, 20);
    (room as any).damage({ kind: "companion", id: palId, pos: companion }, 40, foe, 20);
    await ticks(room, 20);
    expect([player.x, player.y, player.hp]).toEqual([still.x, still.y, still.hp]);
    expect([companion.x, companion.y, companion.hp]).toEqual([still.palX, still.palY, still.palHp]);
    expect((room as any).wildAggro.get(foe)?.target.id).not.toBe(sessionId);
    expect(room.state.players.size).toBe(1);

    room.state.pals.delete(foe); // out of the way for the walk below
    const back = reconnected(client);
    letGo();
    await back;
    expect(client.sessionId).toBe(sessionId);
    expect(player.offline).toBe(false);
    expect(holdsOf(room).size).toBe(0); // nobody is waited for any more
    expect(room.state.players.size).toBe(1);
    expect(room.state.players.get(sessionId)).toBe(player); // the same player, not a new one
    expect(room.state.companions.get(palId)).toBe(companion);
    expect(companion.ownerId).toBe(sessionId);
    expect(client.state.players.size).toBe(1);
    expect(client.state.players.get(sessionId)!.offline).toBe(false);
    const x = player.x;
    client.send(ClientMessage.Input, { x: 1, y: 0 });
    await ticks(room, 10);
    expect(player.x).toBeGreaterThan(x + 20);
  });

  it("a drop wipes what the player was doing: the walk, a dash, an ordered skill, the fight and the skill their pal was winding up", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    const sessionId = client.sessionId;
    const palId = player.activePalId;
    const inner = room as any;
    const control = inner.controls.get(sessionId);
    client.send(ClientMessage.Input, { x: 1, y: 0 });
    await ticks(room, 2);
    // The pal winds up a skill that would never go off by itself; its owner has ordered one, picked a fight and is
    // dashing (the pal stands casting, so the order stays pending).
    inner.startCast("companion", palId, room.state.companions.get(palId)!, 1, getSkill("seed_shot"), undefined, sessionId);
    for (const cast of inner.casts) cast.firesAt = cast.landsAt = Number.MAX_SAFE_INTEGER;
    inner.castingUntil.set(`c:${palId}`, Number.MAX_SAFE_INTEGER);
    control.skillOrder = { companionId: palId, skill: "seed_shot", until: Number.MAX_SAFE_INTEGER };
    control.aggroUntil = Number.MAX_SAFE_INTEGER;
    control.dashDir = { x: 1, y: 0 };
    control.dashLeftMs = 100_000;
    holdReconnect(client);
    cutConnection(room, sessionId);
    await vi.waitFor(() => expect(player.offline).toBe(true));

    expect(control.input).toEqual({ x: 0, y: 0 });
    expect(control.dashLeftMs).toBe(0);
    expect(control.skillOrder).toBeUndefined();
    expect(control.aggroUntil).toBe(0);
    expect(inner.casts.some((c: { casterId: string }) => c.casterId === palId)).toBe(false);
    expect(inner.castingUntil.has(`c:${palId}`)).toBe(false);
    const at = { x: player.x, y: player.y };
    await ticks(room, 5);
    expect([player.x, player.y]).toEqual([at.x, at.y]);
  });

  it("time stands still for a player who is away: the cold does not hurt, nothing heals, no chest opens, no quest moves", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear(); // the snow's pack leader lives right there
    const { snow } = defaultWorld().layout.regions;
    const spot = (room as any).obstacles.resolve(snow, 14);
    player.x = spot.x;
    player.y = spot.y;
    holdReconnect(client);
    cutConnection(room, client.sessionId);
    await vi.waitFor(() => expect(player.offline).toBe(true));
    // Hurt and not hit lately: time alone would heal them (4 HP a second), and the snow, unprotected, would hurt them.
    player.hp = 50;
    (room as any).lastDamagedAt.delete(`p:${client.sessionId}`);
    // A chest at their feet, and a quest that asks for the snowfield they stand in.
    const chest = new Chest();
    chest.x = player.x + 5;
    chest.y = player.y;
    room.state.chests.set("chest-away", chest);
    const snowQuest = QUESTS.findIndex((q) => q.id === "snow");
    player.questIndex = snowQuest;
    await ticks(room, 50); // 2.5 s: more than one climate tick
    expect(player.hp).toBe(50);
    expect(room.state.chests.has("chest-away")).toBe(true);
    expect(player.questIndex).toBe(snowQuest);
  });

  it("saves at the drop and lets the player go when the grace runs out; a late try is refused", async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const token = "grace-token-0123456789ab";
    const { room, client, player } = await setup(token);
    (room as any).reconnectGraceMs = 1000;
    await capture(room, client, player);
    const sessionId = client.sessionId;
    const palId = player.activePalId;
    const watcher = await colyseus.connectTo(room, { name: "Watcher" });
    const letGo = holdReconnect(client);
    const refused = new Promise<number>((resolve) => client.onLeave.once(resolve));
    cutConnection(room, sessionId);
    await vi.waitFor(() => expect(player.offline).toBe(true));
    // Saved as the drop counts (the shelter): the batched save (2 s after the catch) has not run, and the grace is not over yet.
    expect(db.load(token)?.pals).toHaveLength(1);

    await vi.waitFor(() => expect(room.state.players.has(sessionId)).toBe(false), { timeout: 4000 });
    expect(room.state.companions.has(palId)).toBe(false);
    expect((room as any).controls.has(sessionId)).toBe(false);
    expect(holdsOf(room).size).toBe(0);
    expect(db.load(token)?.pals).toHaveLength(1);
    await vi.waitFor(() => expect(watcher.state.players.has(sessionId)).toBe(false));

    letGo();
    expect(await refused).toBe(CloseCode.FAILED_TO_RECONNECT);
  });

  it("keeps the place of a dropped player in a full world until their grace runs out", async () => {
    const { room, clients } = await crowd(MAX_PLAYERS);
    (room as any).reconnectGraceMs = 1500;
    const away = clients[MAX_PLAYERS - 1];
    away.reconnection.enabled = false; // this player does not come back
    cutConnection(room, away.sessionId);
    await vi.waitFor(() => expect(room.state.players.get(away.sessionId)?.offline).toBe(true));
    // Their place is still theirs.
    await expect(colyseus.connectTo(room, { name: "Sixth" })).rejects.toThrow();

    await vi.waitFor(() => expect(room.state.players.has(away.sessionId)).toBe(false), { timeout: 4000 });
    await vi.waitFor(() => colyseus.connectTo(room, { name: "Sixth" }), { timeout: 4000 });
    expect(room.state.players.size).toBe(MAX_PLAYERS);
  });

  it("a goodbye in a full world: no held place, the seat is free at once, and a newcomer waits until the leaver is gone (never six)", async () => {
    const { room, clients } = await crowd(MAX_PLAYERS);
    const hold = vi.spyOn(room, "allowReconnection");
    const leaving = clients[MAX_PLAYERS - 1];
    let most = 0;
    room.clock.setInterval(() => {
      most = Math.max(most, room.state.players.size);
    }, TICK_MS);
    await leaving.leave();
    expect(hold).not.toHaveBeenCalled();
    expect(holdsOf(room).size).toBe(0);
    // The seat is free at once (a held one would stay taken for the whole grace, 20 s); the leaver stands 1.5 s, so the newcomer waits for it.
    const newcomer = await colyseus.connectTo(room, { name: "Newcomer" });
    expect(room.state.players.has(leaving.sessionId)).toBe(false);
    expect(room.state.players.has(newcomer.sessionId)).toBe(true);
    expect(room.state.players.size).toBe(MAX_PLAYERS);
    expect(most).toBeLessThanOrEqual(MAX_PLAYERS);
  });

  it("a protected player who says goodbye goes at once, and leaves the spot and health behind", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "goodbye-n4-token-0123456789";
    const { room, client, player } = await setup(token);
    room.state.pals.clear();
    const sid = client.sessionId;
    player.x += 300;
    player.hp = 55;
    const left = { x: player.x, y: player.y };
    room.shelterDelayMs = 0;
    client.send(ClientMessage.Away);
    await vi.waitFor(() => expect(player.away).toBe(true));
    room.shelterDelayMs = DROP_SHELTER_DELAY_MS;
    await client.leave();
    await ticks(room, 2);
    expect(room.state.players.has(sid)).toBe(false); // no stand: they were sheltered already
    const again = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    const back = room.state.players.get(again.sessionId)!;
    expect([back.x, back.y]).toEqual([left.x, left.y]);
    expect(back.hp).toBeCloseTo(55, -1);
  });

  it("a goodbye during an away's first delay stands its own shelterDelayMs, unprotected", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "goodbye-n5-token-0123456789";
    const { room, client, player } = await setup(token);
    const watcher = await colyseus.connectTo(room, { name: "Watcher" });
    steadyClock(room);
    const damage = collect<DamageMessage>(watcher, ServerMessage.Damage);
    const sid = client.sessionId;
    stompOn(room, player, sid);
    const seen = watchOffline(room, player);
    client.send(ClientMessage.Away);
    await ticks(room, 1);
    await client.leave();
    await ticks(room, 1);
    const t = room.clock.currentTime;
    await untilClock(room, t + DROP_SHELTER_DELAY_MS + 100);
    expect(damage.some((d) => d.targetId === sid)).toBe(true);
    expect(seen.offline).toBe(false); // the away's timer was called off: no shelter in the middle of the stand
    expect(room.state.players.has(sid)).toBe(false);
  });

  it("a spot left by a goodbye is only for this world and lasts resumeMs", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "goodbye-n7-token-0123456789";
    const { room, client, player } = await setup(token);
    room.state.pals.clear();
    room.shelterDelayMs = 0;
    room.resumeMs = 300;
    player.x += 300;
    player.hp = 37;
    await client.leave();
    await vi.waitFor(() => expect(room.state.players.size).toBe(0));
    const other = await colyseus.createRoom<GameRoom>(ROOM_NAME);
    const elsewhere = await colyseus.connectTo(other, { name: "Tester", token });
    await other.waitForNextTimestep();
    const there = other.state.players.get(elsewhere.sessionId)!;
    expect([there.hp, there.y]).toEqual([PLAYER_MAX_HP, WORLD_HEIGHT / 2]);
    await elsewhere.leave();
    await ticks(room, 10); // 500 ms of the old world's clock: the spot ran out
    const again = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    const back = room.state.players.get(again.sessionId)!;
    expect([back.hp, back.y]).toEqual([PLAYER_MAX_HP, WORLD_HEIGHT / 2]);
  });

  it("a reconnection token works once and only for its own session", async () => {
    const { room, client, player } = await setup();
    const sessionId = client.sessionId;
    const letGo = holdReconnect(client);
    const oldToken = client.reconnectionToken;
    cutConnection(room, sessionId);
    await vi.waitFor(() => expect(player.offline).toBe(true));
    // Not a token the server handed out.
    await expect(colyseus.sdk.reconnect(`${room.roomId}:not-the-token`)).rejects.toThrow();

    const back = reconnected(client);
    letGo();
    await back;
    expect(client.reconnectionToken).not.toBe(oldToken);
    expect(client.sessionId).toBe(sessionId);
    // Used up: the server gave a new one on the way back.
    await expect(colyseus.sdk.reconnect(oldToken)).rejects.toThrow();
    expect(room.state.players.size).toBe(1);
    expect(player.offline).toBe(false);
  });

  it("eating: the wait carries over a dropped connection (same player, still waiting)", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const sid = client.sessionId;
    player.hp = 40;
    player.berries = 3;
    client.send(ClientMessage.Eat);
    await ticks(room, 2);
    expect(player.berries).toBe(2);
    const control = (room as any).controls.get(sid);
    control.nextEatAt = (room as any).clock.currentTime + 60_000;
    const letGo = holdReconnect(client);
    cutConnection(room, sid);
    await vi.waitFor(() => expect(player.offline).toBe(true));
    const waiting = control.nextEatAt;
    const back = reconnected(client);
    letGo();
    await back;
    expect(control.nextEatAt).toBe(waiting);
    expect((room as any).controls.get(sid)).toBe(control);
    player.hp = 40;
    client.send(ClientMessage.Eat);
    await ticks(room, 2);
    expect(player.berries).toBe(2);
    control.nextEatAt = (room as any).clock.currentTime;
    client.send(ClientMessage.Eat);
    await ticks(room, 2);
    expect(player.berries).toBe(1);
  });

  it("eating: a new session of the same device keeps the wait and the health it left with (T93), and eats again once the wait is over", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "eat-token-0123456789abcd";
    const { room, client, player } = await setup(token);
    room.state.pals.clear();
    player.hp = 40;
    player.berries = 3;
    client.send(ClientMessage.Eat);
    await ticks(room, 2);
    expect(player.berries).toBe(2);
    const oldId = client.sessionId;
    const eatAt = (room as any).controls.get(oldId).nextEatAt;

    const second = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    expect(room.state.players.has(oldId)).toBe(false);
    expect((room as any).controls.has(oldId)).toBe(false);
    const fresh = room.state.players.get(second.sessionId)!;
    expect(fresh.hp).toBeCloseTo(player.hp, 0); // the health the replaced session had, not the full health of a fresh start
    expect(fresh.hp).toBeLessThan(PLAYER_MAX_HP - 20);
    expect(fresh.berries).toBe(2);
    expect((room as any).controls.get(second.sessionId).nextEatAt).toBe(eatAt); // the wait carries over
    room.state.pals.clear();
    fresh.hp = 40;
    second.send(ClientMessage.Eat);
    await ticks(room, 2);
    expect(fresh.berries).toBe(2); // still waiting
    (room as any).controls.get(second.sessionId).nextEatAt = room.clock.currentTime;
    second.send(ClientMessage.Eat);
    await ticks(room, 2);
    expect(fresh.berries).toBe(1);
  });

  it("one device, one player: joining again from another tab ends the first session", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "device-token-0123456789a";
    const first = await setup(token);
    const { room } = first;
    await capture(room, first.client, first.player);
    const palId = first.player.pals[0].id;
    const replaced = new Promise<number>((resolve) => first.client.onLeave.once(resolve));

    const second = await colyseus.connectTo(room, { name: "Tester", token });
    expect(await replaced).toBe(CLOSE_REPLACED);
    expect(room.state.players.size).toBe(1);
    expect(room.state.players.has(first.client.sessionId)).toBe(false);
    // The catch is not in the batched save yet: only the old session being saved before the new one read the
    // profile can have handed it over.
    expect(room.state.players.get(second.sessionId)!.pals.map((p) => p.id)).toEqual([palId]);
    expect(room.state.companions.size).toBe(1);
    expect(room.state.companions.get(palId)?.ownerId).toBe(second.sessionId);
    // The first tab's socket finishing closing runs onLeave for it once more: that must leave the new pal alone,
    // which has the same id.
    await vi.waitFor(() => expect(room.clients.length).toBe(1));
    await ticks(room, 2);
    expect(room.state.companions.get(palId)?.ownerId).toBe(second.sessionId);
  });

  it("one device, one player: a fresh join ends a session waiting to reconnect, in this world or another, so it cannot save over newer progress", async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const token = "twin-token-0123456789abc";

    // The same world: a session is waiting to reconnect when its device joins again.
    const a = await setup(token);
    await capture(a.room, a.client, a.player);
    a.client.reconnection.enabled = false; // this tab is gone for good
    cutConnection(a.room, a.client.sessionId);
    await vi.waitFor(() => expect(a.player.offline).toBe(true));
    const b = await colyseus.connectTo(a.room, { name: "Tester", token });
    expect(a.room.state.players.has(a.client.sessionId)).toBe(false);
    expect(holdsOf(a.room).size).toBe(0);
    expect(a.room.state.players.size).toBe(1);
    const bPlayer = a.room.state.players.get(b.sessionId)!;
    expect(bPlayer.pals.length).toBe(1);

    // Another world: that session is waiting too when the device joins a different world. Its world is full, with
    // its place held.
    b.reconnection.enabled = false;
    cutConnection(a.room, b.sessionId);
    await vi.waitFor(() => expect(bPlayer.offline).toBe(true));
    for (let i = 1; i < MAX_PLAYERS; i++) await colyseus.connectTo(a.room, { name: `Player ${i}` });
    expect(a.room.hasReachedMaxClients()).toBe(true);
    const other = await colyseus.createRoom<GameRoom>(ROOM_NAME);
    const c = await colyseus.connectTo(other, { name: "Tester", token });
    expect(a.room.state.players.has(b.sessionId)).toBe(false);
    expect(holdsOf(a.room).size).toBe(0);
    expect(a.room.hasReachedMaxClients()).toBe(false); // the place is free at once, not after the 20 s of grace

    // Newer progress in the new world; the old session has nothing left to save over it.
    other.state.players.get(c.sessionId)!.wood = 77;
    await c.leave();
    await vi.waitFor(() => expect(db.load(token)?.resources.wood).toBe(77));
    (a.room as any).saveNow(b.sessionId);
    expect(db.load(token)!.resources.wood).toBe(77);
  });

  /**
   * Loses a held place the way a flapping network does: the new connection's first message is JOIN_ROOM, and the
   * line dies before the client reads it, so the server sees the socket close while the session is still joining.
   * Resolves with the close code the client is left with (the server's refusal of the old reconnection token).
   */
  async function loseWhileComingBack(room: GameRoom, client: TestClient): Promise<number> {
    const letGo = holdReconnect(client);
    const left = new Promise<number>((resolve) => client.onLeave.once(resolve));
    const player = room.state.players.get(client.sessionId)!;
    cutConnection(room, client.sessionId);
    await vi.waitFor(() => expect(player.offline).toBe(true));
    const original = client.connection.events.onmessage;
    client.connection.events.onmessage = () => {
      client.connection.events.onmessage = original;
      (client.connection.transport as any).ws.close(); // the SDK socket is undici: no terminate()
    };
    letGo();
    return left;
  }

  const resumesOf = (room: GameRoom) => (room as any).resumes as Map<string, any>;

  /**
   * The way to dodge that T25b closes: a drop with the real shelter delay, then the new connection dies before the
   * client reads JOIN_ROOM, so the server loses the place (T24) at once and, without T25b, removed the player and
   * called off any blow under way. Does not wait for the player to go offline. Resolves with the client's close code (4003).
   */
  async function loseQuickly(room: GameRoom, client: TestClient): Promise<number> {
    const open = holdReconnect(client);
    const left = new Promise<number>((resolve) => client.onLeave.once(resolve));
    cutConnection(room, client.sessionId, { realDelay: true });
    await vi.waitFor(() => expect(holdsOf(room).has(client.sessionId)).toBe(true));
    const original = client.connection.events.onmessage;
    client.connection.events.onmessage = () => {
      client.connection.events.onmessage = original;
      (client.connection.transport as any).ws.close();
    };
    open();
    return left;
  }

  /** Waits until the server has marked the place as lost and returns the room's time then. */
  async function lostAt(room: GameRoom, sessionId: string): Promise<number> {
    await vi.waitFor(() => expect((room as any).lostPlaces.has(sessionId)).toBe(true));
    return room.clock.currentTime;
  }

  it("a place lost while coming back (the line died before the client heard JOIN_ROOM) is refused with the old code, and the device token takes the same spot back with the same health", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "resume-a1-token-0123456789";
    const { room, client, player } = await setup(token);
    await capture(room, client, player);
    const spawn = { x: player.x, y: player.y };
    player.x = spawn.x + 300;
    player.y = spawn.y + 200;
    player.hp = 37;
    const control = (room as any).controls.get(client.sessionId);
    control.nextEatAt = room.clock.currentTime + 60_000;
    const where = { x: player.x, y: player.y, color: player.color, eatAt: control.nextEatAt };
    const palSpecies = player.pals[0].speciesId;

    expect(await loseWhileComingBack(room, client)).toBe(CloseCode.FAILED_TO_RECONNECT);
    await vi.waitFor(() => expect(room.state.players.size).toBe(0));
    expect(room.state.companions.size).toBe(0);
    expect(room.canResume(token)).toBe(true);
    expect(room.canResume("some-other-token-0123456789")).toBe(false);

    const again = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    const back = room.state.players.get(again.sessionId)!;
    expect([back.x, back.y, back.color]).toEqual([where.x, where.y, where.color]);
    expect(back.hp).toBeCloseTo(37, 0); // the health it had (it regenerates a little before the drop)
    expect(back.pals.length).toBe(1);
    expect(back.pals[0].speciesId).toBe(palSpecies);
    expect([...room.state.companions.values()].filter((c) => c.ownerId === again.sessionId)).toHaveLength(1);
    expect((room as any).controls.get(again.sessionId).nextEatAt).toBe(where.eatAt);
    expect(room.canResume(token)).toBe(false); // one use

    // Another session of the device (a second tab) takes the spot and the health the session it replaces had when it
    // was removed (T93), not a fresh start in the middle of the map at full health.
    const tab = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    const fresh = room.state.players.get(tab.sessionId)!;
    expect([fresh.x, fresh.y]).toEqual([back.x, back.y]);
    expect(fresh.hp).toBeCloseTo(back.hp, 0);
    expect(resumesOf(room).size).toBe(0);
  });

  it("a drop whose grace runs out (or is ended by the test hook) is no place to go back to on its own, but the device's next join takes the spot and health it left with (T93)", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "resume-a2-token-0123456789";
    const { room, client, player } = await setup(token);
    room.reconnectGraceMs = 1000;
    client.reconnection.enabled = false;
    player.x += 300;
    player.hp = 50;
    const left = { x: player.x, y: player.y };
    cutConnection(room, client.sessionId);
    await vi.waitFor(() => expect(player.offline).toBe(true));
    await vi.waitFor(() => expect(room.state.players.size).toBe(0), { timeout: 4000 });
    expect(room.canResume(token)).toBe(false); // the game does not go back in on its own after this
    const again = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    const fresh = room.state.players.get(again.sessionId)!;
    expect([fresh.x, fresh.y]).toEqual([left.x, left.y]);
    expect(fresh.hp).toBeGreaterThanOrEqual(50);
    expect(fresh.hp).toBeLessThan(PLAYER_MAX_HP - 20);
    // A goodbye also leaves its spot, as one the game does not go back to on its own.
    fresh.hp = 40;
    await again.leave();
    await vi.waitFor(() => expect(room.state.players.size).toBe(0));
    expect(room.canResume(token)).toBe(false);
    expect(resumesOf(room).get(token)?.lost).toBe(false);
  });

  it("G1: a reconnection taken after its socket already died is a lost place: the device takes the same spot and health back", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "resume-g1-token-0123456789";
    const { room, client, player } = await setup(token);
    room.state.pals.clear(); // no wild pal bites while the player stands there
    player.x += 300;
    player.y += 200;
    player.hp = 37;
    const where = { x: player.x, y: player.y };
    const open = holdReconnect(client);
    cutConnection(room, client.sessionId, { realDelay: true });
    await vi.waitFor(() => expect(holdsOf(room).has(client.sessionId)).toBe(true));
    // The new connection is taken, then its socket is found dead: Colyseus refuses it with 4003 and calls onLeave.
    const original = room.onReconnect.bind(room);
    room.onReconnect = (c) => {
      room.onReconnect = original;
      original(c);
      (c as any).ref.terminate();
    };
    open();
    await vi.waitFor(() => expect((room as any).lostPlaces.has(client.sessionId)).toBe(true));
    expect(room.canResume(token)).toBe(true);
    expect(room.state.players.has(client.sessionId)).toBe(true); // still standing in the world until letGo (T25b)
    await vi.waitFor(() => expect(room.state.players.size).toBe(0), { timeout: 4000 });
    expect(room.canResume(token)).toBe(true);
    const again = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    const back = room.state.players.get(again.sessionId)!;
    expect([back.x, back.y]).toEqual([where.x, where.y]);
    // The health it had, plus the little it regenerated while standing there 1.5 s: not the full health of a fresh start.
    expect(back.hp).toBeGreaterThanOrEqual(37);
    expect(back.hp).toBeLessThan(PLAYER_MAX_HP - 20);
    expect(room.canResume(token)).toBe(false); // one use
  });

  it("G2: a wait that runs out after the browser closed with 4003 itself is no place to go back to on its own, and the next join takes its spot (T93)", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "resume-g2-token-0123456789";
    const { room, client, player } = await setup(token);
    room.reconnectGraceMs = 1000;
    client.reconnection.enabled = false;
    player.x += 300;
    player.hp = 50;
    // The drop's own close code is 4003 (a client may pick any): onLeave gets it when the wait ends, with the session
    // still in `holds`.
    const ws = (room.clients.find((c) => c.sessionId === client.sessionId) as any).ref;
    room.shelterDelayMs = 0;
    ws.close(CloseCode.FAILED_TO_RECONNECT);
    await vi.waitFor(() => expect(player.offline).toBe(true));
    await vi.waitFor(() => expect(room.state.players.size).toBe(0), { timeout: 4000 });
    expect(room.canResume(token)).toBe(false);
    expect((room as any).lostPlaces.size).toBe(0);
    const left = { x: player.x, y: player.y };
    const again = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    const fresh = room.state.players.get(again.sessionId)!;
    expect([fresh.x, fresh.y]).toEqual([left.x, left.y]);
    expect(fresh.hp).toBeGreaterThanOrEqual(50);
    expect(fresh.hp).toBeLessThan(PLAYER_MAX_HP - 20);
  });

  it("a spot to take back lasts resumeMs", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "resume-a3-token-0123456789";
    const { room, client, player } = await setup(token);
    room.resumeMs = 300;
    player.x += 300;
    player.hp = 37;
    expect(await loseWhileComingBack(room, client)).toBe(CloseCode.FAILED_TO_RECONNECT);
    await vi.waitFor(() => expect(room.state.players.size).toBe(0));
    expect(room.canResume(token)).toBe(true);
    await ticks(room, 10); // 500 ms of the room's clock
    expect(room.canResume(token)).toBe(false);
    const again = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    const fresh = room.state.players.get(again.sessionId)!;
    expect([fresh.hp, fresh.y]).toEqual([PLAYER_MAX_HP, WORLD_HEIGHT / 2]);
  });

  it("a pack leader caught while the thrower drops and comes back before the ball clicks shut: no second ★ for the thrower, one for the others, the XP paid once", async () => {
    const { room, client, player } = await setup();
    const { owned } = await giveCompanion(room, client, player, "emberpup", 6);
    owned.xp = 0;
    player.palAuto = false; // no hits of its own to count
    const watcher = await colyseus.connectTo(room, { name: "Watcher" });
    const [id, pal] = [...room.state.pals.entries()].find(([, p]) => p.alpha && p.speciesId === "cactoad")!;
    const level = pal.level;
    for (const other of [...room.state.pals.keys()]) if (other !== id) room.state.pals.delete(other);
    await ticks(room, 20); // wait out the throw cooldown of the first catch
    player.x = pal.x + 40;
    player.y = pal.y;
    // Registered before the cut: the SDK reconnects on the same Room, so these listeners stay.
    const told = collect<NoticeMessage>(client, ServerMessage.Notice);
    const heard = collect<NoticeMessage>(watcher, ServerMessage.Notice);
    vi.spyOn(Math, "random").mockReturnValue(0); // always below the capture chance
    const threwAt = room.clock.currentTime; // the click timer was set at or after this
    client.send(ClientMessage.Throw, { palId: id });
    const result: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult, 2000);
    vi.restoreAllMocks();
    expect(result.success).toBe(true);
    expect(result.alpha).toBe(true);
    const revealAt = threwAt + captureRevealMs(result.shakes) + CAPTURE_NEWS_DELAY_MS;

    const letGo = holdReconnect(client);
    cutConnection(room, client.sessionId);
    await vi.waitFor(() => expect(player.offline).toBe(true));
    const back = reconnected(client);
    letGo();
    await back;
    // The ball must still be shaking, or this proves nothing.
    expect(room.clock.currentTime, "the thrower was back after the ball clicked shut: inconclusive").toBeLessThan(revealAt);
    while (room.clock.currentTime < revealAt) await ticks(room, 1);
    await ticks(room, 4);

    const expected = addXp({ level: 6, xp: 0 }, finishXp(XP_PER_CAPTURE, level) + ALPHA.xp);
    expect([owned.level, owned.xp]).toEqual([expected.level, expected.xp]);
    await vi.waitFor(() => expect(heard.map((m) => m.text)).toContain(`★ ${player.name} đã bắt được Cactoad đầu đàn!`));
    expect(heard.filter((m) => m.text.startsWith("★"))).toHaveLength(1);
    expect(told.filter((m) => m.text.startsWith("★"))).toEqual([]);
  });

  /** Ticks until the room's clock reaches `time` (use after steadyClock for exact marks). */
  async function untilClock(room: GameRoom, time: number) {
    while (room.clock.currentTime < time) await ticks(room, 1);
  }

  /** Cuts the player's socket with the real shelter delay and returns the room's time when the drop was seen. */
  async function dropForReal(room: GameRoom, sessionId: string): Promise<number> {
    cutConnection(room, sessionId, { realDelay: true });
    await vi.waitFor(() => expect(holdsOf(room).has(sessionId)).toBe(true));
    return room.clock.currentTime;
  }

  /** Notes (once a tick) whether the player was ever marked away. */
  function watchOffline(room: GameRoom, player: { offline: boolean }) {
    const seen = { offline: false };
    room.clock.setInterval(() => {
      if (player.offline) seen.offline = true;
    }, TICK_MS);
    return seen;
  }

  /** A wild scorchtail beside the player, tough enough not to fall, after them. */
  function foeBeside(room: GameRoom, player: { x: number; y: number }, sessionId: string, dx = 30): string {
    const foe = placeWild(room, "scorchtail", player, dx);
    const pal = room.state.pals.get(foe)!;
    pal.maxHp = pal.hp = 999;
    (room as any).provoke(foe, { kind: "player", id: sessionId });
    return foe;
  }

  it("a quick drop and return calls off nothing: the bite being wound up lands", async () => {
    const { room, client, player } = await setup();
    steadyClock(room);
    room.state.pals.clear();
    const sid = client.sessionId;
    const foe = foeBeside(room, player, sid);
    const aggro = () => (room as any).wildAggro.get(foe);
    // A bite that lands 900 ms from now, longer than the reconnection takes.
    (room as any).combat.windUp(room.state.pals.get(foe)!, aggro(), "bite", 900);
    const landsAt: number = aggro().windupUntil;
    const hpBefore = player.hp;
    const sheltered = watchOffline(room, player);
    holdReconnect(client)();
    const back = reconnected(client);
    cutConnection(room, sid, { realDelay: true });
    await back;
    expect(room.clock.currentTime, "the player was back only after the bite landed: inconclusive").toBeLessThan(landsAt);
    await untilClock(room, landsAt + 2 * TICK_MS);
    expect(player.hp).toBeLessThan(hpBefore);
    expect(aggro()?.target.id).toBe(sid);
    expect(sheltered.offline).toBe(false);
    expect(holdsOf(room).size).toBe(0);
  });

  it("the boss's stomp under way when the player drops still lands; the shelter comes after", async () => {
    const { room, client, player } = await setup();
    steadyClock(room);
    const sid = client.sessionId;
    const [bossId, boss] = bossOf(room)!;
    boss.maxHp = boss.hp = 99_999;
    player.x = boss.x + 60;
    player.y = boss.y;
    (room as any).provoke(bossId, { kind: "player", id: sid });
    const aggro = () => (room as any).wildAggro.get(bossId);
    (room as any).combat.windUp(boss, aggro(), "stomp", BOSS.stompWindupMs);
    const hpBefore = player.hp;
    client.reconnection.enabled = false;
    const dropAt = await dropForReal(room, sid);
    await untilClock(room, dropAt + BOSS.stompWindupMs + 100);
    expect(player.hp).toBeLessThan(hpBefore);
    expect(player.offline).toBe(false);
    await untilClock(room, dropAt + DROP_SHELTER_DELAY_MS + 100);
    expect(player.offline).toBe(true);
    expect(aggro()?.target.id).not.toBe(sid);
  });

  it("dropping again and again shelters nothing and saves nothing", async () => {
    const { room, client, player } = await setup();
    steadyClock(room);
    room.state.pals.clear();
    const sid = client.sessionId;
    const foe = foeBeside(room, player, sid);
    const saved = vi.spyOn((room as any).saves, "saveNow");
    const bites = vi.spyOn((room as any).combat, "damage");
    const sheltered = watchOffline(room, player);
    const hpBefore = player.hp;
    client.reconnection.minUptime = 0;
    client.reconnection.minDelay = 10;
    client.reconnection.maxDelay = 50;
    for (let i = 0; i < 7; i++) { // long enough for a few bites (a wild pal bites about once a second and a half)
      const back = reconnected(client);
      cutConnection(room, sid, { realDelay: true });
      await back;
      await ticks(room, 6);
    }
    expect(sheltered.offline).toBe(false);
    expect(saved.mock.calls.filter(([id]) => id === sid)).toEqual([]);
    expect(bites.mock.calls.filter(([target]: any[]) => target.kind === "player").length).toBeGreaterThanOrEqual(2);
    expect(player.hp).toBeLessThan(hpBefore);
    expect((room as any).wildAggro.get(foe)?.target.id).toBe(sid);
  });

  it("the shelter of an old drop never lands on a newer one", async () => {
    const { room, client, player } = await setup();
    steadyClock(room);
    room.state.pals.clear();
    const sid = client.sessionId;
    const open1 = holdReconnect(client);
    const back1 = reconnected(client);
    const dropAt1 = await dropForReal(room, sid);
    open1();
    await back1;
    await untilClock(room, dropAt1 + 700);
    const open2 = holdReconnect(client);
    const dropAt2 = await dropForReal(room, sid);
    expect(dropAt2, "the second drop came too late to test the first one's timer").toBeLessThan(dropAt1 + DROP_SHELTER_DELAY_MS);
    await untilClock(room, dropAt1 + DROP_SHELTER_DELAY_MS + 100);
    expect(player.offline).toBe(false); // the first drop's timer saw another hold
    await untilClock(room, dropAt2 + DROP_SHELTER_DELAY_MS + 100);
    expect(player.offline).toBe(true);
    const back2 = reconnected(client);
    open2();
    await back2;
  });

  it("a real outage is sheltered after DROP_SHELTER_DELAY_MS, as before", async () => {
    useStore(new SqliteStore(":memory:"));
    const { room, client, player } = await setup("shelter-t5-token-0123456789");
    steadyClock(room);
    await capture(room, client, player);
    room.state.pals.clear();
    const sid = client.sessionId;
    const palId = player.activePalId;
    const inner = room as any;
    const control = inner.controls.get(sid);
    client.send(ClientMessage.Input, { x: 1, y: 0 });
    await ticks(room, 2);
    inner.startCast("companion", palId, room.state.companions.get(palId)!, 1, getSkill("seed_shot"), undefined, sid);
    for (const cast of inner.casts) cast.firesAt = cast.landsAt = Number.MAX_SAFE_INTEGER;
    inner.castingUntil.set(`c:${palId}`, Number.MAX_SAFE_INTEGER);
    control.skillOrder = { companionId: palId, skill: "seed_shot", until: Number.MAX_SAFE_INTEGER };
    control.aggroUntil = Number.MAX_SAFE_INTEGER;
    control.dashDir = { x: 1, y: 0 };
    control.dashLeftMs = 100_000;
    // Far enough not to reach them within the wait: only its aim is checked.
    const foe = foeBeside(room, player, sid, 400);
    const saved = vi.spyOn(inner.saves, "saveNow");
    client.reconnection.enabled = false;
    const dropAt = await dropForReal(room, sid);

    expect(control.input).toEqual({ x: 0, y: 0 });
    expect(control.dashLeftMs).toBe(0);
    expect(control.skillOrder).toBeUndefined();
    const at = { x: player.x, y: player.y };
    await ticks(room, 10);
    expect([player.x, player.y]).toEqual([at.x, at.y]);

    await untilClock(room, dropAt + DROP_SHELTER_DELAY_MS - 100);
    expect(player.offline).toBe(false);
    expect(inner.casts.some((c: { casterId: string }) => c.casterId === palId)).toBe(true);
    expect(saved.mock.calls.filter(([id]) => id === sid)).toEqual([]);

    await untilClock(room, dropAt + DROP_SHELTER_DELAY_MS + 100);
    expect(player.offline).toBe(true);
    const aimed = inner.wildAggro.get(foe)?.target.id;
    expect(aimed !== sid && aimed !== palId).toBe(true);
    expect(inner.casts.some((c: { casterId: string }) => c.casterId === palId)).toBe(false);
    expect(saved.mock.calls.filter(([id]) => id === sid)).toHaveLength(1);
    const hp = player.hp;
    inner.damage({ kind: "player", id: sid, pos: player }, 40, foe, 20);
    expect(player.hp).toBe(hp);
  });

  it("a wait that ends before the shelter leaves nothing behind", async () => {
    const fails = vi.spyOn(console, "error").mockImplementation(() => {});
    const { room, client, player } = await setup();
    steadyClock(room);
    room.reconnectGraceMs = 800;
    client.reconnection.enabled = false;
    const dropAt = await dropForReal(room, client.sessionId);
    await vi.waitFor(() => expect(room.state.players.size).toBe(0), { timeout: 3000 });
    await untilClock(room, dropAt + DROP_SHELTER_DELAY_MS + 200);
    expect(player.offline).toBe(false); // never marked: the timer found no hold
    expect(room.state.players.size).toBe(0);
    expect((room as any).emptyHold).toBeDefined();
    expect(fails).not.toHaveBeenCalled();

    // The test hook that ends the wait, before the delay is up.
    vi.stubEnv("PETGAME_DEBUG", "1");
    try {
      const second = await setup();
      steadyClock(second.room);
      const watcher = await colyseus.connectTo(second.room, { name: "Watcher" });
      second.client.reconnection.enabled = false;
      const secondDrop = await dropForReal(second.room, second.client.sessionId);
      watcher.send("debug:endGrace");
      await vi.waitFor(() => expect(second.room.state.players.has(second.client.sessionId)).toBe(false), { timeout: 2000 });
      await untilClock(second.room, secondDrop + DROP_SHELTER_DELAY_MS + 200);
      expect(second.room.state.players.size).toBe(1); // only the watcher
      expect(fails).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("a place lost while coming back does not call off the boss's stomp: the player stands until DROP_SHELTER_DELAY_MS, the stomp lands, and the spot taken back is the one after it", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "exposed-b1-token-0123456789";
    const { room, client, player } = await setup(token);
    steadyClock(room);
    const sid = client.sessionId;
    const [bossId, boss] = bossOf(room)!;
    boss.maxHp = boss.hp = 99_999;
    player.x = boss.x + 60;
    player.y = boss.y;
    (room as any).provoke(bossId, { kind: "player", id: sid });
    (room as any).combat.windUp(boss, (room as any).wildAggro.get(bossId), "stomp", BOSS.stompWindupMs);
    const hp0 = player.hp;
    const spot0 = { x: player.x, y: player.y };

    expect(await loseQuickly(room, client)).toBe(CloseCode.FAILED_TO_RECONNECT);
    const t = await lostAt(room, sid);
    expect(room.state.players.has(sid)).toBe(true);
    expect(player.offline).toBe(false);
    expect(room.canResume(token)).toBe(true);

    await untilClock(room, t + BOSS.stompWindupMs + 100);
    expect(player.hp).toBeLessThan(hp0);
    expect(Math.hypot(player.x - spot0.x, player.y - spot0.y)).toBeGreaterThan(5); // shoved
    const after = { x: player.x, y: player.y };
    await untilClock(room, t + DROP_SHELTER_DELAY_MS + 100);
    expect(room.state.players.has(sid)).toBe(false);
    const point = resumesOf(room).get(token)!;
    expect(point.hp).toBeLessThan(hp0);
    expect(Math.hypot(point.x - after.x, point.y - after.y)).toBeLessThan(80);

    const again = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    const back = room.state.players.get(again.sessionId)!;
    expect(back.hp).toBeCloseTo(point.hp, 0); // it regenerates a little by the next tick
    expect([back.x, back.y]).toEqual([point.x, point.y]);
  });

  it("a rejoin of the same device inside the window waits for it, and gets the health after the blow", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "exposed-b2-token-0123456789";
    const { room, client, player } = await setup(token);
    steadyClock(room);
    room.state.pals.clear();
    const sid = client.sessionId;
    const foe = foeBeside(room, player, sid);
    (room as any).combat.windUp(room.state.pals.get(foe)!, (room as any).wildAggro.get(foe), "bite", 900);
    const hp0 = player.hp;
    let most = 0;
    room.clock.setInterval(() => {
      let n = 0;
      room.state.players.forEach((_p, id) => {
        if ((room as any).controls.get(id)?.token === token) n++;
      });
      most = Math.max(most, n);
    }, TICK_MS);

    expect(await loseQuickly(room, client)).toBe(CloseCode.FAILED_TO_RECONNECT);
    const t = await lostAt(room, sid);
    const joined = colyseus.connectTo(room, { name: "Tester", token });
    const again = await joined;
    const joinedAt = room.clock.currentTime;
    expect(joinedAt).toBeGreaterThanOrEqual(t + DROP_SHELTER_DELAY_MS - 50);
    expect(most).toBeLessThanOrEqual(1);
    await room.waitForNextTimestep();
    expect(room.state.players.get(again.sessionId)!.hp).toBeLessThan(hp0);
  });

  // T93: leaving on purpose, or opening a second tab, is no way to dodge a blow under way or to refill health.

  /** A boss next to the player, its stomp winding up on them; returns what the tests below compare against. */
  function stompOn(room: GameRoom, player: { x: number; y: number; hp: number }, sid: string) {
    const [bossId, boss] = bossOf(room)!;
    boss.maxHp = boss.hp = 99_999;
    player.x = boss.x + 60;
    player.y = boss.y;
    (room as any).provoke(bossId, { kind: "player", id: sid });
    (room as any).combat.windUp(boss, (room as any).wildAggro.get(bossId), "stomp", BOSS.stompWindupMs);
    return { hp0: player.hp, spot0: { x: player.x, y: player.y } };
  }

  /** The most players of one device the room ever holds at once, sampled every tick. */
  function watchMostWithToken(room: GameRoom, token: string) {
    const seen = { most: 0 };
    room.clock.setInterval(() => {
      let n = 0;
      room.state.players.forEach((_p, id) => {
        if ((room as any).controls.get(id)?.token === token) n++;
      });
      seen.most = Math.max(seen.most, n);
    }, TICK_MS);
    return seen;
  }

  it("a goodbye mid-stomp does not call off the stomp: the player stands shelterDelayMs, then a join of the same device takes the spot and the health after it", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "goodbye-n1-token-0123456789";
    const { room, client, player } = await setup(token);
    const watcher = await colyseus.connectTo(room, { name: "Watcher" });
    steadyClock(room);
    const damage = collect<DamageMessage>(watcher, ServerMessage.Damage);
    const sid = client.sessionId;
    const { hp0 } = stompOn(room, player, sid);
    const eatAt = room.clock.currentTime + 60_000;
    (room as any).controls.get(sid).nextEatAt = eatAt;
    const hold = vi.spyOn(room, "allowReconnection");

    await client.leave();
    await ticks(room, 1);
    const t = room.clock.currentTime;
    expect(room.state.players.has(sid)).toBe(true);
    expect(hold).not.toHaveBeenCalled();
    expect(holdsOf(room).size).toBe(0);

    await untilClock(room, t + BOSS.stompWindupMs + 100);
    expect(damage.some((d) => d.targetId === sid)).toBe(true);
    expect(player.hp).toBeLessThan(hp0);
    await untilClock(room, t + DROP_SHELTER_DELAY_MS + 100);
    expect(room.state.players.has(sid)).toBe(false);
    const point = resumesOf(room).get(token)!;
    expect(point.lost).toBe(false);
    expect(point.hp).toBeLessThan(hp0);
    expect(room.canResume(token)).toBe(false);

    const again = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    const back = room.state.players.get(again.sessionId)!;
    expect([back.x, back.y]).toEqual([point.x, point.y]);
    expect(back.hp).toBeCloseTo(point.hp, 0);
    expect((room as any).controls.get(again.sessionId).nextEatAt).toBe(eatAt);
  });

  it("a second tab mid-stomp: the first tab is told at once, the stomp lands on the old session, and the new one takes its spot and health", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "twin-n2-token-0123456789";
    const { room, client, player } = await setup(token);
    const watcher = await colyseus.connectTo(room, { name: "Watcher" });
    steadyClock(room);
    const damage = collect<DamageMessage>(watcher, ServerMessage.Damage);
    const sid = client.sessionId;
    const { hp0 } = stompOn(room, player, sid);
    const seen = watchMostWithToken(room, token);
    const left = new Promise<{ code: number; at: number }>((resolve) => client.onLeave.once((code) => resolve({ code, at: room.clock.currentTime })));
    const t = room.clock.currentTime;

    const joined = colyseus.connectTo(room, { name: "Tester", token });
    const told = await left;
    // Told, and standing: not a held place (onDrop must leave a standing session alone), and not a lost place to go back to.
    await room.waitForNextTimestep();
    expect(holdsOf(room).size).toBe(0);
    expect(room.canResume(token)).toBe(false);
    const again = await joined;
    const joinedAt = room.clock.currentTime;
    expect(told.code).toBe(CLOSE_REPLACED);
    expect(told.at).toBeLessThan(joinedAt - 500); // told at once, the join waited for the blow
    expect(joinedAt).toBeGreaterThanOrEqual(t + DROP_SHELTER_DELAY_MS - 50);
    expect(damage.some((d) => d.targetId === sid)).toBe(true);
    expect(holdsOf(room).size).toBe(0);
    expect(seen.most).toBeLessThanOrEqual(1);
    await room.waitForNextTimestep();
    const back = room.state.players.get(again.sessionId)!;
    expect(back.hp).toBeLessThan(hp0);
    expect(Math.hypot(back.x - player.x, back.y - player.y)).toBeLessThan(80);
  });

  it("two joins of the same device that both wait for the window end with one player: the later one replaces the earlier", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "exposed-twin-token-0123456789";
    const { room, client } = await setup(token);
    steadyClock(room);
    room.state.pals.clear();
    expect(await loseQuickly(room, client)).toBe(CloseCode.FAILED_TO_RECONNECT);
    await lostAt(room, client.sessionId);
    // Both start inside the window, so both wait; each must read who is live again after the wait (a stale answer would leave two).
    const joins = await Promise.allSettled([
      colyseus.connectTo(room, { name: "First", token }),
      colyseus.connectTo(room, { name: "Second", token }),
    ]);
    await ticks(room, 4);
    const withToken = [...room.state.players.keys()].filter((id) => (room as any).controls.get(id)?.token === token);
    expect(withToken, `joins: ${joins.map((j) => j.status).join(", ")}`).toHaveLength(1);
  });

  it("a faint in the window: the spot taken back is the campfire, with full health", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "exposed-b3-token-0123456789";
    const { room, client, player } = await setup(token);
    steadyClock(room);
    room.state.pals.clear();
    const sid = client.sessionId;
    const watcher = await colyseus.connectTo(room, { name: "Watcher" });
    const fainted = collect<{ targetId: string }>(watcher, ServerMessage.Fainted);
    // Far from the campfire, so the foe does not follow them there within the window.
    const far = (room as any).obstacles.resolve({ x: WORLD_WIDTH / 2 + 500, y: WORLD_HEIGHT / 2 }, 14);
    player.x = far.x;
    player.y = far.y;
    const foe = foeBeside(room, player, sid);
    (room as any).combat.windUp(room.state.pals.get(foe)!, (room as any).wildAggro.get(foe), "bite", 900);
    player.hp = 1;

    expect(await loseQuickly(room, client)).toBe(CloseCode.FAILED_TO_RECONNECT);
    const t = await lostAt(room, sid);
    await untilClock(room, t + DROP_SHELTER_DELAY_MS + 100);
    expect(fainted.some((m) => m.targetId === sid)).toBe(true);
    const home = (room as any).obstacles.resolve({ x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 }, 14);
    const point = resumesOf(room).get(token)!;
    expect([point.x, point.y, point.hp]).toEqual([home.x, home.y, PLAYER_MAX_HP]);
    const again = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    const back = room.state.players.get(again.sessionId)!;
    expect([back.x, back.y]).toEqual([home.x, home.y]);
    expect(back.hp).toBeCloseTo(PLAYER_MAX_HP, 0);
  });

  it("an honest lost place with nothing under way: same spot, same health, standing still", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "exposed-b4-token-0123456789";
    const { room, client, player } = await setup(token);
    steadyClock(room);
    room.state.pals.clear();
    const sid = client.sessionId;
    player.hp = 37;
    // The client sends a walk the moment it is back (the room hears it before the line dies again).
    const control = (room as any).controls.get(sid);
    const reconnectedOnce = room.onReconnect.bind(room);
    room.onReconnect = (c) => {
      reconnectedOnce(c);
      control.input = { x: 1, y: 0 };
    };

    expect(await loseQuickly(room, client)).toBe(CloseCode.FAILED_TO_RECONNECT);
    const t = await lostAt(room, sid);
    const spot = { x: player.x, y: player.y };
    await untilClock(room, t + DROP_SHELTER_DELAY_MS - 100);
    expect([player.x, player.y]).toEqual([spot.x, spot.y]);
    const last = { x: player.x, y: player.y, hp: player.hp };
    await untilClock(room, t + DROP_SHELTER_DELAY_MS + 100);
    expect(room.state.players.has(sid)).toBe(false);
    const point = resumesOf(room).get(token)!;
    expect([point.x, point.y]).toEqual([last.x, last.y]);
    expect(point.hp).toBeGreaterThanOrEqual(37); // it still regenerates while not sheltered
    expect(point.hp).toBeLessThan(45);

    const again = await colyseus.connectTo(room, { name: "Tester", token });
    await room.waitForNextTimestep();
    const back = room.state.players.get(again.sessionId)!;
    expect([back.x, back.y]).toEqual([point.x, point.y]);
    expect(back.hp).toBeCloseTo(point.hp, 0);
    expect(room.canResume(token)).toBe(false);
  });

  it("a fresh join of the same device while its held place is in the first 1.5 s waits for the shelter, so a blow under way lands on the old session first", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "exposed-b5-token-0123456789";
    const { room, client, player } = await setup(token);
    steadyClock(room);
    const sid = client.sessionId;
    const watcher = await colyseus.connectTo(room, { name: "Watcher" });
    const damage = collect<DamageMessage>(watcher, ServerMessage.Damage);
    const [bossId, boss] = bossOf(room)!;
    boss.maxHp = boss.hp = 99_999;
    player.x = boss.x + 60;
    player.y = boss.y;
    (room as any).provoke(bossId, { kind: "player", id: sid });
    (room as any).combat.windUp(boss, (room as any).wildAggro.get(bossId), "stomp", BOSS.stompWindupMs);
    client.reconnection.enabled = false;
    cutConnection(room, sid, { realDelay: true });
    await vi.waitFor(() => expect(holdsOf(room).has(sid)).toBe(true));
    const dropAt = room.clock.currentTime;
    const again = await colyseus.connectTo(room, { name: "Tester", token });
    const joinedAt = room.clock.currentTime;
    expect(joinedAt).toBeGreaterThanOrEqual(dropAt + DROP_SHELTER_DELAY_MS - 50);
    expect(damage.some((m) => m.targetId === sid && m.attackerId === bossId)).toBe(true);
    expect(room.state.players.has(sid)).toBe(false);
    // T93: the new session takes the spot and the health the old one had when it was removed, not the middle of the map at full health.
    const left = { x: player.x, y: player.y, hp: player.hp };
    expect(left.hp).toBeLessThan(PLAYER_MAX_HP);
    await room.waitForNextTimestep();
    const fresh = room.state.players.get(again.sessionId)!;
    expect(fresh.hp).toBeCloseTo(left.hp, 0);
    expect([fresh.x, fresh.y]).toEqual([left.x, left.y]);
  });

  it("/resume says yes while a lost place still stands, and only for that device", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "exposed-b6-token-0123456789";
    const { room, client } = await setup(token);
    steadyClock(room);
    room.state.pals.clear();
    const sid = client.sessionId;
    expect(await loseQuickly(room, client)).toBe(CloseCode.FAILED_TO_RECONNECT);
    const t = await lostAt(room, sid);
    expect(room.canResume(token)).toBe(true);
    expect(room.canResume("exposed-other-token-0123456789")).toBe(false);
    await untilClock(room, t + DROP_SHELTER_DELAY_MS + 100);
    expect(room.state.players.has(sid)).toBe(false);
    expect(room.canResume(token)).toBe(true);
    await colyseus.connectTo(room, { name: "Tester", token });
    expect(room.canResume(token)).toBe(false);
  });

  it("a world closing while a lost place still stands saves the player", async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const token = "exposed-b7-token-0123456789";
    const { room, client, player } = await setup(token);
    steadyClock(room);
    room.state.pals.clear();
    player.wood = 77;
    expect(await loseQuickly(room, client)).toBe(CloseCode.FAILED_TO_RECONNECT);
    await lostAt(room, client.sessionId);
    // A join of the same device waits on the lost place; it must not hang when the world goes. Close only once it waits.
    const waiting = vi.spyOn(room.exposures, "settled");
    const joining = colyseus.connectTo(room, { name: "Tester", token }).then(
      () => "joined",
      () => "refused",
    );
    await vi.waitFor(() => expect(waiting).toHaveBeenCalled());
    await room.disconnect();
    expect(db.load(token)?.resources.wood).toBe(77);
    const outcome = await Promise.race([joining, new Promise((resolve) => setTimeout(() => resolve("hung"), 3000))]);
    // Refused, not joined: a join that wakes in a closed world must not make a session that points at it.
    expect(outcome).toBe("refused");
    expect(room.state.players.size, "no player may be added to a world that has closed").toBe(0);
  });

  it("a world closing while an ordinary drop still stands (held place, not yet sheltered) does not leave a waiting join hanging", async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const token = "exposed-close-token-0123456789";
    const { room, client } = await setup(token);
    steadyClock(room);
    room.state.pals.clear();
    client.reconnection.enabled = false;
    await dropForReal(room, client.sessionId);
    expect(room.exposures.isOpen(client.sessionId)).toBe(true);
    // Close only once the join really waits in onJoin (otherwise this proves nothing).
    const waiting = vi.spyOn(room.exposures, "settled");
    const joining = colyseus.connectTo(room, { name: "Tester", token }).then(
      () => "joined",
      () => "refused",
    );
    await vi.waitFor(() => expect(waiting).toHaveBeenCalled());
    expect(room.exposures.isOpen(client.sessionId), "the exposure ended before the room closed: inconclusive").toBe(true);
    await room.disconnect();
    const outcome = await Promise.race([joining, new Promise((resolve) => setTimeout(() => resolve("hung"), 3000))]);
    expect(outcome).not.toBe("hung");
    expect(room.exposures.isOpen(client.sessionId)).toBe(false);
  });

  it("a removal that throws still ends the session: a join of the same device is not left waiting for ever", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "exposed-b9-token-0123456789";
    const { room, client, player } = await setup(token);
    steadyClock(room);
    await capture(room, client, player);
    const sid = client.sessionId;
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn((room as any).party, "despawnCompanion").mockImplementationOnce(() => {
      throw new Error("test: despawn failed");
    });
    expect(await loseQuickly(room, client)).toBe(CloseCode.FAILED_TO_RECONNECT);
    const t = await lostAt(room, sid);
    const again = await Promise.race([
      colyseus.connectTo(room, { name: "Tester", token }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("the join hung")), 4000)),
    ]);
    // Done as soon as the lost place was let go, not only after the cap on the wait.
    expect(room.clock.currentTime).toBeLessThan(t + DROP_SHELTER_DELAY_MS + 600);
    expect(quiet).toHaveBeenCalled();
    expect(room.state.players.has(sid)).toBe(false);
    expect(room.exposures.isOpen(sid)).toBe(false);
    expect(room.state.players.has(again.sessionId)).toBe(true);
  });

  it("a join waiting on a session that never settles is let in at the cap, not left waiting for ever", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "exposed-cap-token-0123456789";
    const { room, client } = await setup(token);
    steadyClock(room);
    room.state.pals.clear();
    expect(await loseQuickly(room, client)).toBe(CloseCode.FAILED_TO_RECONNECT);
    const t = await lostAt(room, client.sessionId);
    vi.spyOn(room.exposures, "settled").mockReturnValue(new Promise<void>(() => {})); // never ends
    const again = await Promise.race([
      colyseus.connectTo(room, { name: "Tester", token }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("the join hung")), 6000)),
    ]);
    // Let in only after the cap (2 x the delay and a tick), and as the one player of the device.
    expect(room.clock.currentTime).toBeGreaterThanOrEqual(t + 2 * DROP_SHELTER_DELAY_MS);
    const withToken = [...room.state.players.keys()].filter((id) => (room as any).controls.get(id)?.token === token);
    expect(withToken).toEqual([again.sessionId]);
  });

  it("the last player's lost place ends with the empty world held", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "exposed-b8-token-0123456789";
    const { room, client } = await setup(token);
    steadyClock(room);
    room.state.pals.clear();
    const sid = client.sessionId;
    expect(await loseQuickly(room, client)).toBe(CloseCode.FAILED_TO_RECONNECT);
    const t = await lostAt(room, sid);
    expect(room.state.players.size).toBe(1);
    await untilClock(room, t + DROP_SHELTER_DELAY_MS + 100);
    expect(room.state.players.size).toBe(0);
    expect((room as any).emptyHold).toBeDefined();
  });

  it("calming the pals after a player clears a bite's or a stomp's wind-up pose, and leaves a skill being cast alone", async () => {
    const { room, client, player } = await setup();
    steadyClock(room);
    const keep = bossOf(room)![0];
    const clearPals = () => room.state.pals.forEach((_p, id) => id !== keep && room.state.pals.delete(id));
    clearPals();
    const a = client.sessionId;
    const other = await colyseus.connectTo(room, { name: "Other" });
    await room.waitForNextTimestep();
    const b = other.sessionId;
    const inner = room as any;

    // A bite: the pal lets go of A, pose and all, and goes for B (nearer); a pal after B keeps its pose.
    const foe = foeBeside(room, player, a);
    const pal = room.state.pals.get(foe)!;
    inner.combat.windUp(pal, inner.wildAggro.get(foe), "bite", 900);
    const bPlayer = room.state.players.get(b)!;
    bPlayer.x = pal.x;
    bPlayer.y = pal.y + 10;
    const third = foeBeside(room, bPlayer, b, 15);
    inner.combat.windUp(room.state.pals.get(third)!, inner.wildAggro.get(third), "bite", 900);
    const hpBefore = player.hp;
    expect(pal.windup).toBe("bite");
    inner.combat.calmPalsTargeting("player", a);
    expect(pal.windup).toBe("");
    expect(inner.wildAggro.get(foe)).toBeUndefined();
    expect(room.state.pals.get(third)!.windup).toBe("bite"); // not after A: untouched
    await ticks(room, 25);
    expect(player.hp).toBeGreaterThanOrEqual(hpBefore);

    // A stomp.
    clearPals();
    const [bossId, boss] = bossOf(room)!;
    player.x = boss.x + 60;
    player.y = boss.y;
    inner.provoke(bossId, { kind: "player", id: a });
    inner.combat.windUp(boss, inner.wildAggro.get(bossId), "stomp", BOSS.stompWindupMs);
    inner.combat.calmPalsTargeting("player", a);
    expect(boss.windup).toBe("");
    expect(inner.wildAggro.get(bossId)).toBeUndefined();

    // A skill being cast flies on: the pose stays, the cast stays.
    const caster = foeBeside(room, player, a, 100);
    const caskPal = room.state.pals.get(caster)!;
    inner.skills.startCast("wild", caster, caskPal, 1, getSkill("ember"), { kind: "player", id: a, pos: { x: player.x, y: player.y } });
    expect(caskPal.windup).toBe("skill");
    inner.combat.calmPalsTargeting("player", a);
    expect(caskPal.windup).toBe("skill");
    expect(inner.casts.some((c: { casterId: string }) => c.casterId === caster)).toBe(true);
  });

  it("a pal that starts winding up during the 1.5 s after a drop is called off by the shelter, pose and all, while the bite under way at the drop still lands", async () => {
    const { room, client, player } = await setup();
    steadyClock(room);
    room.state.pals.clear();
    const sid = client.sessionId;
    const inner = room as any;
    const foe1 = foeBeside(room, player, sid);
    inner.combat.windUp(room.state.pals.get(foe1)!, inner.wildAggro.get(foe1), "bite", 900);
    const foe2 = foeBeside(room, player, sid, -30);
    const pal2 = room.state.pals.get(foe2)!;
    const hp0 = player.hp;
    client.reconnection.enabled = false;
    // Read the pose the moment the shelter returns, before the pal's own AI of the same tick could clear it: only the
    // shelter's call-off (cancelWindup in calmPalsTargeting) makes it empty here.
    const protect = inner.protect.bind(inner);
    let atShelter: string | undefined;
    vi.spyOn(inner, "protect").mockImplementation((...args: unknown[]) => {
      protect(...(args as [string]));
      atShelter = pal2.windup;
    });
    const dropAt = await dropForReal(room, sid);
    await untilClock(room, dropAt + 1200);
    expect(player.hp).toBeLessThan(hp0); // the bite under way at the drop landed (900 ms)
    expect(player.offline).toBe(false);
    inner.combat.windUp(pal2, inner.wildAggro.get(foe2), "bite", 900);
    expect(pal2.windup).toBe("bite");
    await untilClock(room, dropAt + DROP_SHELTER_DELAY_MS + 100);
    expect(player.offline).toBe(true);
    expect(atShelter, "the shelter did not run: inconclusive").toBeDefined();
    expect(atShelter).toBe("");
    expect(pal2.windup).toBe("");
    expect(inner.wildAggro.get(foe2)).toBeUndefined();
    const hp = player.hp;
    await ticks(room, 25);
    expect(player.hp).toBe(hp);
  });

  it("a reconnection that finds no player is sent away as replaced, and leaves no client behind", async () => {
    const { room, client } = await setup();
    const sid = client.sessionId;
    const open = holdReconnect(client);
    const left = new Promise<number>((resolve) => client.onLeave.once(resolve));
    cutConnection(room, sid);
    await vi.waitFor(() => expect(room.state.players.get(sid)?.offline).toBe(true));
    const original = room.onReconnect.bind(room);
    // The character is ended while the reconnection is resolving.
    vi.spyOn(room, "onReconnect").mockImplementation((c) => {
      (room as any).removePlayer(c.sessionId);
      return original(c);
    });
    open();
    expect(await left).toBe(CLOSE_REPLACED);
    await vi.waitFor(() => {
      expect(room.clients.some((c) => c.sessionId === sid)).toBe(false);
      expect(room.state.players.size).toBe(0);
      expect(holdsOf(room).size).toBe(0);
    });
  });

  it("the test hook that ends the wait lets a dropped player go at once", async () => {
    vi.stubEnv("PETGAME_DEBUG", "1"); // the hooks are registered when the room is created
    try {
      useStore(new SqliteStore(":memory:"));
      const token = "resume-hook-token-0123456789";
      const { room, client, player } = await setup(token);
      const watcher = await colyseus.connectTo(room, { name: "Watcher" });
      const sessionId = client.sessionId;
      client.reconnection.enabled = false;
      cutConnection(room, sessionId);
      await vi.waitFor(() => expect(player.offline).toBe(true));
      watcher.send("debug:endGrace");
      // Far short of the 20 s grace.
      await vi.waitFor(() => expect(room.state.players.has(sessionId)).toBe(false), { timeout: 2000 });
      expect(holdsOf(room).size).toBe(0);
      expect(room.canResume(token)).toBe(false); // the server let go on purpose: nothing to take back
      expect(resumesOf(room).get(token)?.lost).toBe(false); // the spot is kept for a join the player makes (T93)
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("a pal at work makes nothing while its owner is away, and carries on once they are back", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    player.x = WORLD_WIDTH / 2;
    player.y = WORLD_HEIGHT / 2 + 150;
    client.send(ClientMessage.PlaceBase);
    await ticks(room, 2);
    const pal = player.pals[0];
    client.send(ClientMessage.Assign, { palId: pal.id, assignment: "work" });
    await ticks(room, 30); // it walks to its spot at the camp
    const worker = room.state.companions.get(pal.id)!;
    expect(worker.mode).toBe("work");
    const stock = () => player.wood + player.stone + player.berries;

    const letGo = holdReconnect(client);
    cutConnection(room, client.sessionId);
    await vi.waitFor(() => expect(player.offline).toBe(true));
    const before = stock();
    // An item is due this very moment: only time standing still keeps it from being made.
    (room as any).companionTimers.get(pal.id).lastWorkAt = 0;
    await ticks(room, 10);
    expect(stock()).toBe(before);
    expect(room.state.companions.get(pal.id)).toBe(worker); // still there, waiting with its owner

    const back = reconnected(client);
    letGo();
    await back;
    await ticks(room, 3);
    expect(stock()).toBe(before + 1);
  });

  it("closing the world saves everyone, those connected and those waited for, and leaves nothing waiting", async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const hereToken = "closing-here-0123456789abc";
    const awayToken = "closing-away-0123456789abc";
    // Closing a room refuses every new wait (and rejects the ones running): none of that may end as an unhandled rejection.
    const stray: unknown[] = [];
    const note = (reason: unknown) => void stray.push(reason);
    process.on("unhandledRejection", note);
    try {
      const here = await setup(hereToken);
      const away = await colyseus.connectTo(here.room, { name: "Away", token: awayToken });
      const awayPlayer = here.room.state.players.get(away.sessionId)!;
      away.reconnection.enabled = false; // this one does not come back
      cutConnection(here.room, away.sessionId);
      await vi.waitFor(() => expect(awayPlayer.offline).toBe(true));
      // Progress made since each was last saved.
      here.player.wood = 11;
      awayPlayer.wood = 22;

      await here.room.disconnect(CloseCode.SERVER_SHUTDOWN);
      expect(db.load(hereToken)?.resources.wood).toBe(11);
      expect(db.load(awayToken)?.resources.wood).toBe(22);
      expect(here.room.state.players.size).toBe(0);
      expect(holdsOf(here.room).size).toBe(0);
      await new Promise((resolve) => setTimeout(resolve, 100)); // a stray rejection would have surfaced by now
      expect(stray).toEqual([]);
    } finally {
      process.off("unhandledRejection", note);
    }
  });

  describe("away while the page is hidden (T24b)", () => {
    const controlOf = (room: GameRoom, sid: string) => (room as any).controls.get(sid) as {
      input: { x: number; y: number };
      lastAttackAt: number;
      nextEatAt: number;
      away?: { timer: { elapsedTime: number; active: boolean } };
    };

    /** Sends a message and waits until the room has handled it (a real moment and a tick pass). */
    async function say(room: GameRoom, client: TestClient, type: string, message?: unknown) {
      client.send(type, message);
      await new Promise((resolve) => setTimeout(resolve, 60));
      await ticks(room, 1);
    }

    /** Ticks until the away timer has `leftMs` or less to run (needs steadyClock). */
    async function untilAwayLeft(room: GameRoom, sid: string, leftMs: number) {
      const timer = controlOf(room, sid).away!.timer;
      while (timer.active && room.shelterDelayMs - timer.elapsedTime > leftMs) await ticks(room, 1);
    }

    it("W1: a bite already under way still lands; then the player is sheltered and saved", async () => {
      const db = new SqliteStore(":memory:");
      useStore(db);
      const token = "away-token-0123456789abc";
      const { room, client, player } = await setup(token);
      steadyClock(room);
      room.state.pals.clear();
      const sid = client.sessionId;
      const foe = foeBeside(room, player, sid);
      const aggro = () => (room as any).wildAggro.get(foe);
      (room as any).combat.windUp(room.state.pals.get(foe)!, aggro(), "bite", 900);
      const bites = vi.spyOn((room as any).combat, "damage");
      const hpBefore = player.hp;
      await say(room, client, ClientMessage.Away);
      expect(controlOf(room, sid).away).toBeDefined();
      await untilAwayLeft(room, sid, 2 * TICK_MS);
      expect(player.offline).toBe(false);
      expect(player.away).toBe(false);
      expect(player.hp).toBeLessThan(hpBefore);
      expect(bites.mock.calls.some(([target]: any[]) => target.kind === "player")).toBe(true);
      await vi.waitFor(() => expect(player.offline).toBe(true), { timeout: 4000 });
      expect(player.away).toBe(true);
      expect(aggro()?.target.id).not.toBe(sid);
      expect(db.load(token)).toBeDefined();
    });

    it("W2: away and back inside the delay changes nothing", async () => {
      const { room, client, player } = await setup();
      steadyClock(room);
      room.state.pals.clear();
      const sid = client.sessionId;
      const foe = foeBeside(room, player, sid);
      const aggro = () => (room as any).wildAggro.get(foe);
      (room as any).combat.windUp(room.state.pals.get(foe)!, aggro(), "bite", 600);
      const hpBefore = player.hp;
      const sheltered = watchOffline(room, player);
      await say(room, client, ClientMessage.Away);
      await untilAwayLeft(room, sid, 16 * TICK_MS);
      await say(room, client, ClientMessage.Back);
      expect(controlOf(room, sid).away).toBeUndefined();
      await ticks(room, Math.ceil(room.shelterDelayMs / TICK_MS) + 4);
      expect(sheltered.offline).toBe(false);
      expect(player.away).toBe(false);
      expect(player.hp).toBeLessThan(hpBefore);
    });

    it("W3: while away nothing the player sends counts; after back it does", async () => {
      const { room, client, player } = await setup();
      steadyClock(room);
      room.state.pals.clear();
      const sid = client.sessionId;
      const control = controlOf(room, sid);
      await say(room, client, ClientMessage.Away);
      const attackAt = control.lastAttackAt;
      const eatAt = control.nextEatAt;
      const spam = async () => {
        client.send(ClientMessage.Attack);
        client.send(ClientMessage.Eat);
        await say(room, client, ClientMessage.Input, { x: 1, y: 0 });
      };
      await spam(); // while the delay runs
      expect(control.input).toEqual({ x: 0, y: 0 });
      expect(control.lastAttackAt).toBe(attackAt);
      expect(control.nextEatAt).toBe(eatAt);
      await vi.waitFor(() => expect(player.away).toBe(true), { timeout: 4000 });
      await spam(); // sheltered
      expect(control.input).toEqual({ x: 0, y: 0 });
      expect(control.lastAttackAt).toBe(attackAt);
      expect(control.nextEatAt).toBe(eatAt);
      await say(room, client, ClientMessage.Back);
      expect(player.offline).toBe(false);
      expect(player.away).toBe(false);
      await say(room, client, ClientMessage.Input, { x: 1, y: 0 });
      expect(control.input).toEqual({ x: 1, y: 0 });
    });

    it("W4: a stray back, repeated aways and odd payloads are harmless", async () => {
      const db = new SqliteStore(":memory:");
      useStore(db);
      const token = "away-token-4567890123abc";
      const { room, client, player } = await setup(token);
      steadyClock(room);
      room.shelterDelayMs = 400; // short: the rules under test do not depend on the length
      room.state.pals.clear();
      const sid = client.sessionId;
      await say(room, client, ClientMessage.Back);
      expect(controlOf(room, sid).away).toBeUndefined();
      expect(player.offline).toBe(false);
      const save = vi.spyOn(db, "save");
      for (let i = 0; i < 5; i++) client.send(ClientMessage.Away);
      client.send(ClientMessage.Away, 42);
      client.send(ClientMessage.Away, { evil: 1 });
      await say(room, client, ClientMessage.Away);
      await vi.waitFor(() => expect(player.offline).toBe(true), { timeout: 4000 });
      await ticks(room, Math.ceil(room.shelterDelayMs / TICK_MS) + 4);
      expect(save).toHaveBeenCalledTimes(1);
      // An away on top of a spell away starts no second timer: a second delay later nothing was sheltered or saved again.
      const first = controlOf(room, sid).away;
      await say(room, client, ClientMessage.Away);
      expect(controlOf(room, sid).away).toBe(first);
      await ticks(room, Math.ceil(room.shelterDelayMs / TICK_MS) + 4);
      expect(save).toHaveBeenCalledTimes(1);
      await say(room, client, ClientMessage.Back);
      expect(player.offline).toBe(false);
      // Flapping: away, back, away, back ... then back; no shelter ever starts.
      const sheltered = watchOffline(room, player);
      for (let i = 0; i < 100; i++) client.send(i % 2 === 0 ? ClientMessage.Away : ClientMessage.Back);
      await say(room, client, ClientMessage.Back);
      await ticks(room, Math.ceil(room.shelterDelayMs / TICK_MS) + 4);
      expect(sheltered.offline).toBe(false);
      expect(controlOf(room, sid).away).toBeUndefined();
    });

    it("W5: a drop while away follows the drop rules; coming back ends the spell away", async () => {
      const { room, client, player } = await setup();
      const sid = client.sessionId;
      await say(room, client, ClientMessage.Away);
      await vi.waitFor(() => expect(player.away).toBe(true), { timeout: 4000 });
      expect(player.offline).toBe(true);
      const open = holdReconnect(client);
      const back = reconnected(client);
      cutConnection(room, sid);
      await vi.waitFor(() => expect(holdsOf(room).has(sid)).toBe(true));
      expect(controlOf(room, sid).away).toBeUndefined();
      expect(player.away).toBe(false);
      // A stray spell away in the gap (the room has no client to hear it from, so start it from inside) ends on return.
      (room as any).goAway(sid);
      expect(controlOf(room, sid).away).toBeDefined();
      open();
      await back;
      expect(player.offline).toBe(false);
      expect(player.away).toBe(false);
      expect(controlOf(room, sid).away).toBeUndefined();
    });

    it("W6: every message that acts on the world is ignored while away, and runs again after back", async () => {
      const { room, client, player } = await setup();
      room.shelterDelayMs = 200;
      room.state.pals.clear();
      const sid = client.sessionId;
      const inner = room as any;
      const calls: string[] = [];
      const watch = (system: string, method: string) => vi.spyOn(inner[system], method).mockImplementation((() => void calls.push(`${system}.${method}`)) as any);
      watch("combat", "handleAttack");
      watch("movement", "dash");
      watch("skills", "orderSkill");
      watch("wild", "handleThrow");
      watch("party", "summon");
      watch("party", "sendToWork");
      watch("party", "rest");
      watch("party", "release");
      watch("party", "feed");
      watch("camp", "placeBase");
      watch("camp", "craft");
      watch("camp", "eat");
      watch("camp", "setLook");
      watch("camp", "equip");
      // One valid-looking message of every kind the room listens to, but away and back.
      const everything: [string, unknown][] = [
        [ClientMessage.Input, { x: 1, y: 0 }],
        [ClientMessage.Attack, undefined],
        [ClientMessage.Dash, { x: 1, y: 0 }],
        [ClientMessage.PalSkill, { skill: "fire_breath" }],
        [ClientMessage.PalAuto, { on: !player.palAuto }],
        [ClientMessage.Throw, { palId: "x" }],
        [ClientMessage.Summon, { palId: "x" }],
        [ClientMessage.Assign, { palId: "x", assignment: "work" }],
        [ClientMessage.Assign, { palId: "x", assignment: "" }],
        [ClientMessage.Release, { palId: "x" }],
        [ClientMessage.PlaceBase, undefined],
        [ClientMessage.Craft, { recipeId: "berry_snack" }],
        [ClientMessage.Eat, undefined],
        [ClientMessage.SetLook, { hair: "curly" }],
        [ClientMessage.Equip, { slot: "hat", id: "nonla" }],
        [ClientMessage.Feed, { palId: "x" }],
      ];
      // A new kind of message must be listed here (and wrapped in present()) or this test says so.
      const kinds = new Set(everything.map(([type]) => type));
      for (const type of Object.values(ClientMessage)) {
        if (type !== ClientMessage.Away && type !== ClientMessage.Back) expect(kinds.has(type), `${type} is not covered`).toBe(true);
      }
      const palAuto = player.palAuto;
      const sendAll = async () => {
        for (const [type, message] of everything) client.send(type, message);
        await say(room, client, ClientMessage.Eat); // one more, so the last one has been handled
      };

      await say(room, client, ClientMessage.Away);
      await sendAll(); // while the delay runs
      await vi.waitFor(() => expect(player.away).toBe(true), { timeout: 4000 });
      await sendAll(); // sheltered
      expect(calls).toEqual([]);
      expect(controlOf(room, sid).input).toEqual({ x: 0, y: 0 });
      expect(player.palAuto).toBe(palAuto);

      await say(room, client, ClientMessage.Back);
      await sendAll();
      expect(new Set(calls).size, `after back these ran: ${[...new Set(calls)]}`).toBe(14);
      expect(player.palAuto).toBe(!palAuto);
    });

    it("W7: no way to act and be sheltered at once, or to be sheltered sooner than the delay after the last away", async () => {
      const { room, client, player } = await setup();
      room.shelterDelayMs = 700;
      room.state.pals.clear();
      const sid = client.sessionId;
      const seen: { offline: boolean; away: boolean; control: boolean }[] = [];
      vi.spyOn((room as any).combat, "handleAttack").mockImplementation((() => {
        seen.push({ offline: player.offline, away: player.away, control: !!controlOf(room, sid).away });
      }) as any);

      // Sheltered for real, then back and an attack in the very same burst: the shelter is lifted before the blow.
      await say(room, client, ClientMessage.Away);
      await vi.waitFor(() => expect(player.offline).toBe(true), { timeout: 4000 });
      client.send(ClientMessage.Back);
      client.send(ClientMessage.Attack);
      await say(room, client, ClientMessage.Away);
      expect(seen).toEqual([{ offline: false, away: false, control: false }]);

      // The last away starts a new delay: not sheltered a moment after it, only after the whole delay.
      await say(room, client, ClientMessage.Back);
      for (let i = 0; i < 20; i++) {
        client.send(ClientMessage.Away);
        client.send(ClientMessage.Attack); // ignored: away
        client.send(ClientMessage.Back);
        client.send(ClientMessage.Attack); // counts, and the player is not sheltered
      }
      await say(room, client, ClientMessage.Away);
      expect(seen.length).toBe(21);
      expect(seen.every((s) => !s.offline && !s.away && !s.control)).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(player.offline).toBe(false);
      await vi.waitFor(() => expect(player.offline).toBe(true), { timeout: 4000 });
    });

    it("W8: an away right after joining waits the whole delay; a drop and a return clear it and a new one starts afresh", async () => {
      const { room, client, player } = await setup();
      room.shelterDelayMs = 700;
      const sid = client.sessionId;
      client.send(ClientMessage.Away); // the very first thing after joining
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(player.offline).toBe(false);
      expect(controlOf(room, sid).away).toBeDefined();
      await vi.waitFor(() => expect(player.away).toBe(true), { timeout: 4000 });

      const open = holdReconnect(client);
      const back = reconnected(client);
      cutConnection(room, sid);
      await vi.waitFor(() => expect(holdsOf(room).has(sid)).toBe(true));
      open();
      await back;
      room.shelterDelayMs = 700; // cutConnection made it 0
      expect(player.offline).toBe(false);
      expect(player.away).toBe(false);
      expect(controlOf(room, sid).away).toBeUndefined();
      client.send(ClientMessage.Away); // the page is still hidden: it says so again
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(player.offline).toBe(false);
      await vi.waitFor(() => expect(player.away).toBe(true), { timeout: 4000 });
    });
  });
});

describe("keeping an empty world open", () => {
  const isOpen = (room: GameRoom) => colyseus.getRoomById(room.roomId) !== undefined;
  const emptyHoldOf = (room: GameRoom) => (room as any).emptyHold as { active: boolean; time: number } | undefined;

  it("keeps a world nobody is in open for the hold, still running; whoever comes back in time finds it, then it closes once the hold runs out", async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const token = "hold-token-0123456789";
    const { room, client, player } = await setup(token);
    (room as any).emptyHoldMs = 1000; // about 3 times what leaving and coming back takes
    await capture(room, client, player); // restores all mocks, so the spy comes after it
    const closes = vi.spyOn(room as any, "closeIfStillEmpty");
    room.shelterDelayMs = 0; // the goodbye's stand (T93) is not under test here
    await client.leave();
    await vi.waitFor(() => expect(room.state.players.size).toBe(0));
    expect(emptyHoldOf(room)?.active).toBe(true);
    expect(isOpen(room)).toBe(true);
    const dayBefore = (room as any).dayTime;
    await ticks(room, 5);
    expect((room as any).dayTime).toBeGreaterThan(dayBefore); // the world keeps running

    // The hold has not run out as the player starts to come back.
    expect(emptyHoldOf(room)?.active).toBe(true);
    expect(room.autoDispose).toBe(false);
    const back = await colyseus.sdk.joinById<any>(room.roomId, { name: "Back", token });
    expect(back.roomId).toBe(room.roomId);
    await vi.waitFor(() => expect(room.state.players.size).toBe(1));
    expect(emptyHoldOf(room)).toBeUndefined();
    expect(room.autoDispose).toBe(false);
    expect(room.state.players.get(back.sessionId)!.pals.length).toBe(1);

    await new Promise((resolve) => setTimeout(resolve, 1200)); // longer than the hold: still open, someone is in
    expect(closes).not.toHaveBeenCalled(); // the countdown was cancelled by the join, it did not run out
    expect(isOpen(room)).toBe(true);
    expect(room.autoDispose).toBe(false);

    await back.leave();
    await vi.waitFor(() => expect(isOpen(room)).toBe(false), { timeout: 5000 }); // 1 s hold, up to 1 s for Colyseus
    expect(closes).toHaveBeenCalledTimes(1);
    const err: any = await colyseus.sdk.joinById(room.roomId, {}).then(
      () => undefined,
      (e) => e,
    );
    expect(err?.code).toBe(ErrorCode.MATCHMAKE_INVALID_ROOM_ID);
    expect(String(err?.message)).not.toContain("is locked");
  });

  it("the hold starts only when a dropped player's grace has run out", async () => {
    const { room, client, player } = await setup();
    (room as any).reconnectGraceMs = 500;
    (room as any).emptyHoldMs = 400;
    client.reconnection.enabled = false;
    room.shelterDelayMs = 0; // the shelter starts at once here
    (room.clients.find((c) => c.sessionId === client.sessionId) as any).ref.terminate();
    await vi.waitFor(() => expect(player.offline).toBe(true));
    expect(emptyHoldOf(room)).toBeUndefined();
    expect(room.autoDispose).toBe(false);
    await vi.waitFor(() => expect(room.state.players.size).toBe(0), { timeout: 4000 });
    expect(emptyHoldOf(room)?.active).toBe(true);
    expect(isOpen(room)).toBe(true);
    await vi.waitFor(() => expect(isOpen(room)).toBe(false), { timeout: 4000 });
  });

  const holdsOf = (room: GameRoom) => (room as any).holds as Map<string, unknown>;

  it("a leave that fails half-way is logged, and the world is still held and closes", async () => {
    const { room, client } = await setup();
    (room as any).emptyHoldMs = 300;
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(room as any, "removePlayer").mockImplementation(() => {
      throw new Error("boom");
    });
    room.shelterDelayMs = 0; // the goodbye's stand (T93) is not under test here
    await client.leave();
    await vi.waitFor(() => expect(emptyHoldOf(room)?.active).toBe(true));
    expect(room.state.players.size).toBe(1); // the failed removal left the player behind: emptiness does not look at it
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0][0])).toContain(room.roomId);
    await vi.waitFor(() => expect(isOpen(room)).toBe(false), { timeout: 4000 });
  });

  it("E1: a device joining again ends its old session even when saving it fails", async () => {
    useStore(new SqliteStore(":memory:"));
    const token = "end-e1-token-0123456789ab";
    const { room, client: first } = await setup(token);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn((room as any).saves, "saveNow").mockImplementationOnce(() => {
      throw new Error("boom");
    });
    const left = new Promise<number>((resolve) => first.onLeave.once(resolve));
    const second = await colyseus.connectTo(room, { name: "Tester", token }).then(() => "joined", () => "refused");
    expect(second).toBe("refused"); // the failure still reaches the join
    expect(await left).toBe(CLOSE_REPLACED);
    expect(room.state.players.has(first.sessionId)).toBe(false);
    const third = await colyseus.connectTo(room, { name: "Tester", token });
    expect(room.state.players.has(third.sessionId)).toBe(true);
    errors.mockRestore();
  });

  it("E2: a pal that fails to be put away does not stop the rest, and nothing of the player is left behind", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    const sid = client.sessionId;
    const extra = new Companion();
    extra.ownerId = sid;
    room.state.companions.set("extra-pal", extra);
    const mine = () => [...room.state.companions.values()].filter((c) => c.ownerId === sid);
    expect(mine().length).toBe(2);
    vi.spyOn((room as any).party, "despawnCompanion").mockImplementationOnce(() => {
      throw new Error("boom");
    });
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => (room as any).removePlayer(sid)).not.toThrow();
    expect(mine()).toEqual([]);
    expect(errors).toHaveBeenCalledTimes(1);
    expect(room.state.players.has(sid)).toBe(false);
  });

  it("E3: saving a leaving player fails: still none of their pals is left behind", async () => {
    const { room, client, player } = await setup();
    await capture(room, client, player);
    const sid = client.sessionId;
    const mine = () => [...room.state.companions.values()].filter((c) => c.ownerId === sid);
    expect(mine().length).toBe(1);
    vi.spyOn((room as any).saves, "saveNow").mockImplementationOnce(() => {
      throw new Error("boom");
    });
    expect(() => (room as any).removePlayer(sid)).toThrow("boom");
    expect(mine()).toEqual([]);
    expect(room.state.players.has(sid)).toBe(false);
  });

  it("a dropped player whose grace runs out while leaving fails does not take the server down; the world still closes", async () => {
    const { room, client, player } = await setup();
    (room as any).reconnectGraceMs = 300;
    (room as any).emptyHoldMs = 300;
    client.reconnection.enabled = false;
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(room as any, "removePlayer").mockImplementation(() => {
      throw new Error("boom");
    });
    // Colyseus calls onLeave for this path outside any try/catch: a throw would be an unhandled rejection.
    const stray: unknown[] = [];
    const note = (reason: unknown) => void stray.push(reason);
    process.on("unhandledRejection", note);
    try {
      room.shelterDelayMs = 0; // the shelter starts at once here
      (room.clients.find((c) => c.sessionId === client.sessionId) as any).ref.terminate();
      await vi.waitFor(() => expect(player.offline).toBe(true));
      await vi.waitFor(() => {
        expect(holdsOf(room).size).toBe(0);
        expect(emptyHoldOf(room)?.active).toBe(true);
      }, { timeout: 4000 });
      await vi.waitFor(() => expect(isOpen(room)).toBe(false), { timeout: 4000 });
      await new Promise((resolve) => setTimeout(resolve, 100)); // a stray rejection would have surfaced by now
      expect(stray).toEqual([]);
      expect(errors).toHaveBeenCalled();
    } finally {
      process.off("unhandledRejection", note);
    }
  });

  it("a world made but never joined closes after the hold", async () => {
    const room = await colyseus.createRoom<GameRoom>(ROOM_NAME);
    expect(emptyHoldOf(room)?.active).toBe(true);
    expect(emptyHoldOf(room)!.time).toBe(EMPTY_WORLD_HOLD_MS);
    (room as any).emptyHoldMs = 300;
    const first = emptyHoldOf(room)!;
    (room as any).holdEmptyWorld(); // starting again replaces the old countdown
    expect(first.active).toBe(false);
    expect(emptyHoldOf(room)!.time).toBe(300);
    await vi.waitFor(() => expect(isOpen(room)).toBe(false), { timeout: 4000 });
  });

  // Waits 2.3 s for real (past SAVE_DELAY_MS): about 2.6 s in all.
  it("saves a player once as they leave and not again while the world is empty; the next session reads it", { timeout: 8000 }, async () => {
    const db = new SqliteStore(":memory:");
    useStore(db);
    const token = "hold-save-token-0123456789";
    const { room, client, player } = await setup(token);
    player.wood = 33;
    client.send(ClientMessage.PalAuto, { on: false }); // queues a save in 2 s
    await ticks(room, 2);
    room.shelterDelayMs = 0; // the goodbye's stand (T93) is not under test here
    await client.leave();
    await vi.waitFor(() => expect(room.state.players.size).toBe(0));
    expect(db.load(token)?.resources.wood).toBe(33);

    const save = vi.spyOn(db, "save");
    await new Promise((resolve) => setTimeout(resolve, 2300));
    expect(save).not.toHaveBeenCalled();
    expect(isOpen(room)).toBe(true);

    const back = await colyseus.sdk.joinById<any>(room.roomId, { name: "Back", token });
    await vi.waitFor(() => expect(room.state.players.get(back.sessionId)?.wood).toBe(33));
  });

  it("the test hook shortens the hold of the sender's world, never lengthens it", async () => {
    vi.stubEnv("PETGAME_DEBUG", "1");
    try {
      const { room, client } = await setup();
      client.send("debug:emptyHold", { ms: 10 ** 9 });
      await ticks(room, 2);
      expect((room as any).emptyHoldMs).toBe(EMPTY_WORLD_HOLD_MS);
      client.send("debug:emptyHold", { ms: "x" });
      await ticks(room, 2);
      expect((room as any).emptyHoldMs).toBe(EMPTY_WORLD_HOLD_MS);
      client.send("debug:emptyHold", { ms: 0 });
      await vi.waitFor(() => expect((room as any).emptyHoldMs).toBe(0));
      await client.leave();
      await vi.waitFor(() => expect(isOpen(room)).toBe(false), { timeout: 3000 });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("the hold hook is not there on a real server (PETGAME_DEBUG not 1)", async () => {
    vi.stubEnv("PETGAME_DEBUG", undefined); // unset, as in production; the hooks are registered when the room is created
    try {
      const { room, client } = await setup();
      client.send("debug:emptyHold", { ms: 0 }); // no handler: the server ignores or drops this client, never shortens the hold
      await ticks(room, 5);
      expect((room as any).emptyHoldMs).toBe(EMPTY_WORLD_HOLD_MS);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("throwing at the aimed pal", () => {
  /** Aim candidates built from the server's pals, as the client builds them from its own view. */
  function candidates(room: GameRoom): AimCandidate[] {
    const list: AimCandidate[] = [];
    room.state.pals.forEach((p, id) => {
      list.push({ id, x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp, dizzy: p.dizzy, boss: p.boss, inBall: (room as any).inBall.has(id) });
    });
    return list;
  }

  it("the ball goes at the pal throwTarget picks from the server's view: a hurt pal 2 px farther wins over a healthy one", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const healthy = placeWild(room, "leafkit", player, 36);
    const hurt = placeWild(room, "leafkit", player, -38);
    const hurtPal = room.state.pals.get(hurt)!;
    hurtPal.hp = hurtPal.maxHp - 5;
    let cands = candidates(room);
    expect(throwTarget(player, cands, cands.length)?.id).toBe(hurt);
    vi.spyOn(Math, "random").mockReturnValue(0.999);
    client.send(ClientMessage.Throw, { palId: hurt });
    const result: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult);
    vi.restoreAllMocks();
    expect(result.palId).toBe(hurt);
    expect(result.success).toBe(false);
    cands = candidates(room);
    expect(throwTarget(player, cands, cands.length)?.id).toBe(healthy); // the other is in the ball
  });

  it("accepts a throw a little beyond THROW_RANGE (the client sees pals late), refuses one beyond the slack", async () => {
    const { room, client, player } = await setup();
    room.state.pals.clear();
    const reachable = placeWild(room, "leafkit", player, THROW_RANGE + THROW_REACH_SLACK - 2);
    vi.spyOn(Math, "random").mockReturnValue(0.999);
    client.send(ClientMessage.Throw, { palId: reachable });
    const result: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult, 2000);
    vi.restoreAllMocks();
    expect(result.palId).toBe(reachable);
    await ticks(room, 20);
    const tooFar = placeWild(room, "leafkit", player, THROW_RANGE + THROW_REACH_SLACK + 4);
    const results = collect<CaptureResultMessage>(client, ServerMessage.CaptureResult);
    const before = (room as any).controls.get(client.sessionId).lastThrowAt;
    client.send(ClientMessage.Throw, { palId: tooFar });
    await ticks(room, 6);
    expect(results.filter((r) => r.palId === tooFar)).toHaveLength(0);
    expect((room as any).inBall.has(tooFar)).toBe(false);
    expect((room as any).controls.get(client.sessionId).lastThrowAt).toBe(before);
  });
});
