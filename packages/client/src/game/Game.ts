import {
  ClientMessage,
  throwTarget,
  type AimCandidate,
  distance,
  stepWithDash,
  gatherNodes,
  DAY_LENGTH_MS,
  daylight,
  phaseAt,
  isSea,
  type Vec2,
  defaultWorld,
} from "@petgame/shared";
import type { GameRoom } from "../net/connection.ts";
import type { ConnectionWatch } from "../net/reconnect.ts";
import { Hud } from "../ui/hud.ts";
import { PartyPanel } from "../ui/party.ts";
import { SkillBar } from "../ui/skillbar.ts";
import { CraftPanel } from "../ui/crafting.ts";
import { WardrobePanel } from "../ui/wardrobe.ts";
import { Sound } from "../ui/audio.ts";
import { Joystick } from "../ui/joystick.ts";
import { Keyboard } from "../ui/keyboard.ts";
import { Minimap } from "../ui/minimap.ts";
import { QuestTracker } from "../ui/quests.ts";
import type { ActorView, CampView, ChestView, FrameContext, PalView, PlayerView, WorldView } from "../view/types.ts";
import { Labels, type Tag } from "./labels.ts";
import { CAMERA_LEAD_PX } from "./labelLayout.ts";
import { ownFacing } from "./facing.ts";
import { SkillCasts } from "./skillCasts.ts";
import { ServerEvents } from "./serverEvents.ts";
import { Controls } from "./controls.ts";
import { HudBridge } from "./hudBridge.ts";
import { StateSync } from "./stateSync.ts";
import { GAME_TEXT } from "../ui/strings.ts";
import { awayIntent } from "../net/away.ts";

export interface Named<A extends ActorView> {
  actor: A;
  tag: Tag;
  label: HTMLDivElement;
}

export interface PalEntity extends Named<PalView> {
  hp: number;
  maxHp: number;
  hpFill: HTMLDivElement;
  /** Inside a ball (being caught): hidden, label too. */
  inBall?: boolean;
  /** What aiming sees of this pal; updated in place every frame (no allocation). */
  aim: AimCandidate;
  /** `performance.now()` until which aiming treats the pal as in a ball (set when a CaptureResult arrives; Infinity once caught). */
  heldUntil: number;
}

interface Camp {
  view: CampView;
  level: number;
  color: number;
  tag: Tag;
  at: Vec2;
}

/** A treasure chest on screen; tests and `npm run shots` read its body and gem here. */
interface Chest extends Pick<ChestView, "body" | "gem"> {
  view: ChestView;
  at: Vec2;
}

/** Wild pals farther than this (pixels) from the player are not drawn or animated. */
const PAL_DRAW_DISTANCE = 1000;
/** Above this distance (pixels) the predicted local player snaps to the server. */
const SNAP_DISTANCE = 64;
/** No walking: what the local player does while the connection is down (never changed, so it can be shared). */
const STILL: Vec2 = { x: 0, y: 0 };

/**
 * The game screen: owns the state and the frame loop (prediction, camera, drawing order) and hands the rest to its parts:
 * stateSync (synced state on screen), serverEvents (server messages), skillCasts (skills), controls (the player's actions),
 * hudBridge (the HUD).
 */
export class Game {
  /**
   * Game state. The screen's parts (skillCasts.ts, serverEvents.ts, controls.ts, hudBridge.ts, stateSync.ts) read and write it
   * through `this.game` when they need it and never keep a copy. E2E tests and scripts/shots.mjs read some of it through
   * window.__petgame.game (docs/architecture.md), so keep the names.
   */
  labels!: Labels;
  hud!: Hud;
  keyboard!: Keyboard;
  joystick?: Joystick;
  players = new Map<string, Named<PlayerView>>();
  pals = new Map<string, PalEntity>();
  companions = new Map<string, Named<PalView>>();
  party!: PartyPanel;
  skillBar!: SkillBar;
  /** The pal whose skills the bar shows ("" none). */
  skillBarPal = "";
  /** Pack leaders (by species) whose lair the player was warned about this session. */
  alphasMet = new Set<string>();
  craft!: CraftPanel;
  wardrobe!: WardrobePanel;
  /** When the local player last attacked (ms), to keep to the weapon's pace. */
  lastAttackAt = -Infinity;
  /** The local player's dash (predicted like walking) and when the next one may start. */
  dashing = { dir: { x: 0, y: 0 }, leftMs: 0 };
  nextDashAt = 0;
  /** Explorers leaving a trail of afterimages until then (ms), and when the last one was left. */
  trails = new Map<ActorView, { until: number; last: number }>();
  /** Where each companion's chain lightning hit last (`lift` px up, and when), to draw the jump to the next. */
  chains = new Map<string, { at: Vec2; lift: number; time: number }>();
  /** Trees and rocks (to face the one being chopped). */
  nodes = gatherNodes(defaultWorld().layout);
  /** Wild pals gone from the state but still on screen: caught (in a ball), knocked out (falling over), or fading. */
  leaving = new Map<string, { entity: PalEntity; since: number; fate?: "ko" | "caught" }>();
  /** One-time tips already shown this session. */
  tips = new Set<string>();
  /** Whether the controls are touch (the tips name the buttons or the keys). */
  touch = false;
  /** How wild pals left the world, when the news came before the state did. */
  fates = new Map<string, "ko" | "caught">();
  /** When the local player was last knocked back or dashed (ms): its position may run ahead of the server's for a moment. */
  knockedAt = -Infinity;
  defaultLayout = defaultWorld().layout;
  /** Pals just caught ("<owner>:<species>"): where the ball lies and when it clicks shut, so a new follower waits in it. */
  catches = new Map<string, { at: Vec2; revealAt: number }>();
  /** Whether the next throw should use a crafted great ball. */
  useGreatBall = false;
  minimap!: Minimap;
  quests!: QuestTracker;
  chests = new Map<string, Chest>();
  /** Region the local player was last in (for the HUD and the arrival toast). */
  region = "";
  /** Camps by owner session id. */
  camps = new Map<string, Camp>();
  /** Last synced time of day and when it arrived; the client extrapolates between syncs. */
  serverDay = 0;
  serverDayAt = performance.now();
  sound = new Sound();
  /** Current boss (wild pal id), shown with a big HP bar when near. */
  bossId: string | undefined;
  /** The wild pal a ball would hit ("" when none): set every frame from throwTarget; the pinned label, the Bắt button and E all use it. */
  aimedId = "";
  aimPool: AimCandidate[] = [];
  /** Camera shake strength (world px), decays every frame. */
  shake = 0;
  lastSentInput: Vec2 = { x: 0, y: 0 };
  /** Whether the server was told "away" (the page is hidden) on this connection. */
  private toldAway = false;
  lastFrame = performance.now();
  camera = { x: 0, y: 0, ready: false };
  /** Frames drawn so far (tests and the screenshot tool wait on it). */
  frames = 0;
  /** The connection is lost for good: the ticker stops after one more frame (T26). */
  private halting = false;
  /** Same obstacles the server uses, so prediction matches its collisions. */
  obstacles = defaultWorld().grid;
  terrain = defaultWorld().layout.terrain;
  /** What the view is told every frame (one object, written again each time). */
  private frameContext: FrameContext = { now: 0, dt: 0, dayTime: 0, daylight: 1, focus: undefined, aimAt: undefined, lanterns: [], lanternCount: 0 };

  readonly skillCasts = new SkillCasts(this);
  readonly serverEvents = new ServerEvents(this);
  readonly controls = new Controls(this);
  readonly hudBridge = new HudBridge(this);
  readonly stateSync = new StateSync(this);

  private constructor(private container: HTMLElement, readonly room: GameRoom, readonly view: WorldView, readonly watch: ConnectionWatch) {}

  get stage() {
    return this.view.stage;
  }

  get scenery() {
    return this.view.scenery;
  }

  get effects() {
    return this.view.effects;
  }

  static async create(container: HTMLElement, room: GameRoom, view: WorldView, watch: ConnectionWatch): Promise<Game> {
    const game = new Game(container, room, view, watch);
    try {
      await game.init();
    } catch (err) {
      view.destroy();
      throw err;
    }
    return game;
  }

  /** Sends a message to the server, but only while the connection is up: nothing is kept to be sent when it comes back. */
  send(type: string, message?: unknown) {
    if (this.watch.online) this.room.send(type, message);
  }

  private async init() {
    const container = this.container;
    const isTouch = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
    this.touch = isTouch;
    await this.view.init(container, isTouch);
    this.labels = new Labels(container, this.stage);

    this.hudBridge.build(container, isTouch);

    this.bindRoom();
    this.watchConnection();
    // The page may already be hidden: the connection came online while the pictures loaded, before any listener.
    this.tellAway();
    this.stage.app.ticker.add(() => this.frame());
    // It may have been lost for good while the pictures loaded: the listener was not there for that change.
    this.hud.setInert(this.watch.status.state !== "online");
    if (this.watch.status.state === "lost") this.halting = true;
  }

  /**
   * What the game does as the connection goes and comes back. While it is down nothing is sent and the local player
   * stands still (the server holds them where they stood); the connection screen itself is in main.ts.
   */
  private watchConnection() {
    this.watch.onChange((status, previous) => {
      this.hud.setInert(status.state !== "online");
      if (status.state === "lost") this.halting = true;
      if (previous.state === "online") {
        this.dashing.leftMs = 0; // a dash does not carry on across the gap
        this.toldAway = false; // the server ends a spell away when the connection drops
      }
      if (status.state !== "online") return;
      this.tellAway(); // back on a page that is still hidden: say so again
      if (previous.state !== "reconnecting") return;
      // The server cleared the walk when the connection dropped: the next frame says which way is held now.
      this.lastSentInput = STILL;
      this.hud.showToast(GAME_TEXT.reconnected, "normal");
    });
    // A phone changing apps stops this loop, yet the server keeps the last walk: tell it the page is away (it stops
    // the walk and shelters us after the drop delay), and back when the page is shown again.
    document.addEventListener("visibilitychange", () => this.tellAway());
  }

  /** Sends "away" or "back" if the page's visibility and what the server was told differ (see awayIntent). */
  private tellAway() {
    const intent = awayIntent(document.hidden, this.watch.online, this.toldAway);
    if (!intent) return;
    this.toldAway = intent === "away";
    this.send(intent === "away" ? ClientMessage.Away : ClientMessage.Back);
    if (this.toldAway) this.lastSentInput = STILL;
  }

  private bindRoom() {
    this.stateSync.bind();
    this.serverEvents.bind();
  }

  me(): PlayerView | undefined {
    return this.players.get(this.room.sessionId)?.actor;
  }

  private frame() {
    const now = performance.now();
    const delta = Math.min(now - this.lastFrame, 100);
    this.lastFrame = now;
    const dt = delta / 1000;

    // With the connection down the player stands still, as the server holds them; the held keys count again once it is back.
    const input = this.watch.online ? this.controls.walkInput(now) : STILL;
    if (this.watch.online && (input.x !== this.lastSentInput.x || input.y !== this.lastSentInput.y)) {
      this.send(ClientMessage.Input, input);
      this.lastSentInput = input;
    }

    const lerp = 1 - Math.pow(0.001, dt);
    this.players.forEach(({ actor }, sessionId) => {
      const mine = sessionId === this.room.sessionId;
      const prev = { x: actor.pos.x, y: actor.pos.y };
      if (mine) {
        const facing = ownFacing(input, this.dashing);
        if (facing) actor.face(facing.x, facing.y);
        // Client-side prediction (dashes too), gently corrected toward the server.
        const raft = (this.room.state.players.get(sessionId)?.raft ?? 0) > 0;
        const step = stepWithDash(actor.pos, input, delta, this.dashing, this.obstacles, { terrain: this.terrain, canSail: raft });
        this.dashing.leftMs = step.dashLeftMs;
        const predicted = step.pos;
        // Just after a dash or a push the server lags behind by up to a round trip: allow a wider gap.
        const snap = now - this.knockedAt < 600 ? SNAP_DISTANCE * 2.5 : SNAP_DISTANCE;
        if (distance(predicted, actor.server) > snap) actor.pos = { ...actor.server };
        else actor.pos = {
          x: predicted.x + (actor.server.x - predicted.x) * 0.05,
          y: predicted.y + (actor.server.y - predicted.y) * 0.05,
        };
      } else {
        actor.pos.x += (actor.server.x - actor.pos.x) * lerp;
        actor.pos.y += (actor.server.y - actor.pos.y) * lerp;
      }
      actor.place(prev, dt, !mine);
      actor.atSea = isSea(this.terrain, actor.pos.x, actor.pos.y);
      actor.update(dt);
      if (actor.takeStep() && !actor.atSea && this.nearMe(actor.pos, 700)) this.effects.dust(actor.pos, 0.7);
    });
    this.trails.forEach((trail, actor) => {
      if (now > trail.until) return void this.trails.delete(actor);
      if (now - trail.last < 34) return;
      trail.last = now;
      actor.leaveTrail();
    });
    const focus = this.me()?.pos;

    // Wild pals a ball could be thrown at, for throwTarget below (the pool is reused every frame).
    let aimCount = 0;
    this.pals.forEach((pal) => {
      const { actor } = pal;
      const prev = { x: actor.pos.x, y: actor.pos.y };
      actor.pos.x += (actor.server.x - actor.pos.x) * lerp;
      actor.pos.y += (actor.server.y - actor.pos.y) * lerp;
      // Far-away pals are hidden and not animated (the world is big).
      const d = focus ? distance(focus, actor.pos) : Infinity;
      const near = !focus || d < PAL_DRAW_DISTANCE;
      if (near && !pal.inBall) {
        pal.aim.x = actor.pos.x;
        pal.aim.y = actor.pos.y;
        pal.aim.inBall = now < pal.heldUntil;
        this.aimPool[aimCount++] = pal.aim;
      }
      actor.show(near && !pal.inBall);
      pal.tag.visible = near && !pal.inBall;
      if (!near) return;
      actor.place(prev, dt);
      actor.update(dt);
      // The boss shakes the ground as it walks.
      if (pal.actor === this.bossActor() && actor.takeStep() && focus) {
        this.effects.dust(actor.pos, 2.2);
        const bossDist = distance(focus, actor.pos);
        if (bossDist < 420) this.shake = Math.max(this.shake, 2.5 * (1 - bossDist / 420));
      }
    });
    // The pal a thrown ball would hit now (the Bắt button and E throw at exactly this one).
    const target = focus && this.watch.online ? throwTarget(focus, this.aimPool, aimCount, this.aimedId) : undefined;
    this.aimedId = target?.id ?? "";
    const aimed = target && this.pals.get(target.id);
    if (aimed && focus) this.view.aim.show(target.id, aimed.actor.pos.x, aimed.actor.pos.y, aimed.actor.bodyHeight, now);
    else this.view.aim.hide();
    // Pals already gone from the state: falling over, in a ball, or fading out.
    this.leaving.forEach((l, id) => {
      const age = now - l.since;
      l.entity.tag.visible = false;
      // The body only: its shadow stays under the ball.
      if (l.entity.inBall) l.entity.actor.root.visible = false;
      l.entity.actor.update(dt);
      if (!l.fate) l.entity.actor.fade(Math.max(0, 1 - age / 300));
      if (age > (l.fate === "ko" ? 750 : l.fate === "caught" ? 1200 : 300)) {
        this.stateSync.removeActor(l.entity);
        this.leaving.delete(id);
      }
    });

    this.companions.forEach(({ actor }) => {
      const prev = { x: actor.pos.x, y: actor.pos.y };
      actor.pos.x += (actor.server.x - actor.pos.x) * lerp;
      actor.pos.y += (actor.server.y - actor.pos.y) * lerp;
      actor.place(prev, dt);
      actor.update(dt);
    });

    // Camera: follow the player smoothly, shake on impacts.
    const me = this.me();
    if (me) {
      const k = 1 - Math.pow(0.0005, dt);
      this.camera.x += (me.pos.x - this.camera.x) * k;
      this.camera.y += (me.pos.y - CAMERA_LEAD_PX - this.camera.y) * k;
    }
    this.shake *= Math.pow(0.02, dt);
    this.stage.look(this.camera.x, this.camera.y, this.shake > 0.3 ? this.shake : 0, dt);

    const dayTime = (this.serverDay + (now - this.serverDayAt) / DAY_LENGTH_MS) % 1;
    const context = this.frameContext;
    context.now = now;
    context.dt = dt;
    context.dayTime = dayTime;
    context.daylight = daylight(dayTime);
    context.focus = focus;
    context.aimAt = aimed?.actor.pos;
    this.hangLanterns(context);
    this.view.update(context);
    this.skillBar.tick(now);
    this.hud.tickToasts(now);
    this.hud.tickEat(now);
    const phase = phaseAt(dayTime);
    this.hud.setTime(phase);
    this.sound.setNight(phase === "night");
    this.hudBridge.updateBossBar();
    this.hudBridge.updateHud();
    this.labels.update(now, aimed?.tag);
    this.frames++;
    // One more frame was drawn (the renderer is a listener of this same ticker), so the world behind the connection
    // screen is never empty; from here nothing more comes from the server and the screen is DOM and CSS.
    if (this.halting) this.stage.app.ticker.stop();
  }

  /** The night lights of players, camps, chests and following pals, and one on the aimed pal's feet. */
  private hangLanterns(context: FrameContext) {
    context.lanternCount = 0;
    const me = this.me();
    if (me) hangLantern(context, me.pos.x, me.pos.y, 20, 210, 0xffd9a0, 1);
    const { aim } = this.view;
    if (aim.shown) hangLantern(context, aim.x, aim.y, 4, 56, 0xfff4d6, 0.6);
    this.players.forEach(({ actor }, id) => {
      if (id !== this.room.sessionId) hangLantern(context, actor.pos.x, actor.pos.y, 20, 120, 0xffd9a0, 0.8);
    });
    this.camps.forEach((camp) => hangLantern(context, camp.at.x, camp.at.y, 20, camp.level >= 2 ? 200 : 140, 0xffb74d, 0.9));
    this.chests.forEach(({ at }) => hangLantern(context, at.x, at.y, 30, 60, 0x7cf3ff, 0.8));
    this.companions.forEach(({ actor }) => hangLantern(context, actor.pos.x, actor.pos.y, 16, 70, 0xfff0c0, 0.5));
  }

  /** Whether a point is within `range` pixels of the local player (sounds and effects far away are skipped). */
  nearMe(at: Vec2, range: number): boolean {
    const me = this.me();
    return !me || distance(me.pos, at) < range;
  }

  private bossActor(): PalView | undefined {
    return this.bossId ? this.pals.get(this.bossId)?.actor : undefined;
  }

  /** Numbers for tests and the screenshot tool; `prop` also reports the shake and regrow state of the tree or rock with that layout index. */
  debugInfo(prop?: number) {
    const me = this.me();
    const stats = this.view.stats();
    return {
      prop: prop === undefined ? undefined : this.scenery.debugProp(prop),
      frames: this.frames,
      camera: { x: this.camera.x, y: this.camera.y },
      me: me ? { ...me.pos } : undefined,
      server: me ? { ...me.server } : undefined,
      objects: stats.objects,
      labels: { ...this.labels.counts },
      // The wild pal the Bắt button and E throw at ("" when none), whether its ring shows, and where.
      aim: { id: this.aimedId, shown: this.view.aim.shown, x: this.view.aim.x, y: this.view.aim.y },
      view: { kind: this.view.kind, quality: stats.quality, calls: stats.calls, triangles: stats.triangles, yaw: this.stage.yaw },
    };
  }
}

/** Adds one light to the frame, reusing the spots of earlier frames. */
function hangLantern(context: FrameContext, x: number, y: number, lift: number, radius: number, color: number, strength: number) {
  const spot = (context.lanterns[context.lanternCount++] ??= { x, y, lift, radius, color, strength });
  spot.x = x;
  spot.y = y;
  spot.lift = lift;
  spot.radius = radius;
  spot.color = color;
  spot.strength = strength;
}
