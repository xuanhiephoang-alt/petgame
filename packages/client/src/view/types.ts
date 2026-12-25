import type { Look, SkillDef, Vec2, Worn } from "@petgame/shared";

/**
 * What the client's rules (game/, ui/) know of whatever draws the world: the PixiJS client (game/view2d.ts) or the
 * Three.js one (docs/design/3d.md, section 5). Types only; nothing here may import a drawing library.
 *
 * Positions are always the server's world pixels (x east, y south). A height above the ground goes in its own `lift`
 * parameter (px) and is never taken off `y`: only the 2D view does that, as it draws height up the screen.
 */

/** A short move layered over walking and standing. */
export type Action = "attack" | "hurt" | "throw" | "dash" | "ko" | "vanish" | "pop";
/** A pal holding still before it strikes: a bite, the boss's stomp, or a skill. */
export type Windup = "" | "bite" | "stomp" | "skill";

/** Runs functions once per drawn frame. */
export interface FrameLoop {
  readonly started: boolean;
  start(): void;
  /** No frame after this one: called during a frame, that one is still drawn, so what stays on screen is whole. */
  stop(): void;
  add(fn: () => void): void;
  remove(fn: () => void): void;
}

/** The canvas and its camera. */
export interface StageView {
  /** E2E tests and `npm run shots` stop and start the loop through this. */
  readonly app: { readonly ticker: FrameLoop };
  /** Camera center (world px); `zoom` is the screen px of one world px where the player stands. */
  readonly camera: { x: number; y: number; zoom: number };
  /** Screen size (CSS px). */
  readonly width: number;
  readonly height: number;
  /** How far the camera is turned (rad), 0 looks north; always 0 in 2D. */
  readonly yaw: number;
  /** Moves the camera; `shake` (world px) jitters it for impacts, `dt` is in seconds. */
  look(x: number, y: number, shake: number, dt: number): void;
  /** Writes the screen position (CSS px) of a point `lift` px above the ground; false when nothing can be pinned there. */
  toScreen(x: number, y: number, lift: number, out: Vec2): boolean;
  /**
   * Top of my name tag (CSS px) while I stand still, for a figure `actorHeight` px tall. Uses the screen's size as it is
   * when called (right even inside a resize event); reads layout, so not for every frame.
   */
  restingNameTop(actorHeight: number): number;
}

/** What turns the camera besides a drag on the canvas. */
export interface CameraInputs {
  /** Which way the turn keys held now turn it: -1, 0 or 1 (clockwise). */
  turnKeys(): number;
  /** The joystick, whose finger lets go when it turns out to be half of a pinch. */
  joystick?: { readonly zone: HTMLElement; cancel(): void };
}

/** The camera as the player turns it. */
export interface CameraView {
  /** Starts listening, once the keys and the joystick exist. */
  bind(inputs: CameraInputs): void;
  /** Glides back to north and the usual distance. */
  reset(): void;
  /** One notch nearer (1) or farther (-1). */
  zoom(notch: number): void;
}

/** Something that moves around the world, with its shadow and the rings under it. */
export interface ActorView {
  /** Displayed position (interpolated or predicted). */
  pos: Vec2;
  /** Latest authoritative position from the server. */
  server: Vec2;
  /** Where it faces: a unit vector on the server's axes, to read at once (never kept or changed). */
  readonly heading: Vec2;
  /** Height above its feet (px), for labels. */
  readonly height: number;
  /** The body alone, without its shadow and rings; e2e and `npm run shots` read it. */
  readonly root: { visible: boolean; alpha: number };
  /** Shows or hides all of it: body, shadow and rings. */
  show(visible: boolean): void;
  /** How solid it is drawn (0..1): a pal's body alone (its shadow stays under the ball), an explorer with the shadow. */
  fade(alpha: number): void;
  /** Moves to the displayed position (it was at `prev` last frame) and turns to face the motion, unless `turns` is false. */
  place(prev: Vec2, dt: number, turns?: boolean): void;
  /** Advances its animation. */
  update(dt: number): void;
  /** Turns toward a direction, or toward a point. */
  face(dx: number, dy: number): void;
  faceToward(target: Vec2): void;
  play(action: Action): void;
  /** A quick flash (red when hurt). */
  hit(color?: number): void;
  /** Holds the pose for a moment (the weight of a blow). */
  freeze(seconds: number): void;
  /** True once per foot landing while walking (for dust puffs). */
  takeStep(): boolean;
  /** Leaves a fading afterimage where it stands (a dash, a charge). */
  leaveTrail(): void;
  destroy(): void;
}

export interface PalView extends ActorView {
  /** The body's height (px) without any hover: the aim ring's size follows it. */
  readonly bodyHeight: number;
  readonly windingUp: Windup;
  /** Starts or ends a wind-up; `color` is a skill's glow. */
  setWindup(kind: Windup, color?: number): void;
  /** Reeling at 1 HP. */
  setDizzy(on: boolean): void;
  /** A ring on the ground in the owner's color (companions) or a red one (the boss). */
  ring(color: number, width: number, alpha?: number): void;
  /** A soft glow on the ground under it (a pack leader). */
  aura(color: number): void;
}

export interface PlayerView extends ActorView {
  /** The weapon held (WEARABLES id, "" for bare hands). */
  readonly weapon: string;
  /** On the sea: drawn on a raft. */
  atSea: boolean;
  /** Puts on another look or other clothes. */
  dress(look: Look, worn: Worn): void;
}

export interface CampView {
  place(at: Vec2): void;
  destroy(): void;
}

export interface ChestView {
  /** The chest and the gem over it; `npm run shots` reads whether they are drawn. */
  readonly body: { visible: boolean };
  readonly gem: { visible: boolean };
  destroy(): void;
}

/** Short-lived effects that clean themselves up. Seconds, and px on the ground unless said otherwise. */
export interface EffectsView {
  /** A punch or swing toward `dir`, wider for weapons that reach farther. */
  slash(at: Vec2, dir: Vec2, reach: number): void;
  /** An expanding ring on the ground. */
  ring(at: Vec2, color: number, radius: number, duration?: number, width?: number): void;
  throwBall(from: Vec2, to: Vec2, great: boolean): void;
  /** A thrown ball after it hits: drops, wobbles `shakes` times, then shuts or bursts open, calling `reveal`. */
  captureBall(at: Vec2, great: boolean, shakes: number, success: boolean, reveal: () => void, onShake?: () => void): void;
  /** A shot of a ranged weapon (WEARABLES id). */
  shot(from: Vec2, to: Vec2, weapon: string, targetHeight?: number): void;
  /** Bits flying off a tree or a rock `height` px tall. */
  chips(at: Vec2, kind: "tree" | "rock", height: number): void;
  leaves(at: Vec2, lift: number, count: number): void;
  /** Puffs of dust at the feet, thrown back from `dir`. */
  dust(at: Vec2, size?: number, dir?: Vec2): void;
  /** A quick star where a blow lands. */
  impact(at: Vec2, lift: number, big: boolean): void;
  /** Icons popping out and homing in on `to` (read every frame). */
  lootFly(from: Vec2, lift: number, to: () => Vec2 | undefined, icons: string[]): void;
  /** A red circle filling in until a stomp lands: exactly its true reach, as players dodge by it. */
  warning(at: () => Vec2 | undefined, radius: number, seconds: number): void;
  sparkle(at: Vec2, color: number): void;
  burst(at: Vec2, colors: number[], count?: number, height?: number): void;
  /** A stone dome around an actor. */
  shield(holder: ActorView, seconds: number): void;
  poof(at: Vec2): void;
}

/** A pal's skill once its wind-up is over. */
export interface SkillShow {
  skill: SkillDef;
  /** The caster's position when it lets go. */
  from: Vec2;
  /** Where it lands, read every frame (a homing skill follows its target). */
  to: () => Vec2;
  /** Time until it lands (ms). */
  travelMs: number;
  /** How tall the caster is (px), to start things at its mouth. */
  casterHeight: number;
  /** Who it heals or shields (the caster's side), for support skills. */
  allies?: (() => Vec2 | undefined)[];
  /** Jolts the camera. */
  shake: (amount: number) => void;
}

export interface SkillView {
  /** While the caster winds up (`ms`): power gathering around it; nothing while `at` gives nothing. */
  charge(at: () => Vec2 | undefined, color: number, ms: number, height: number): void;
  /** What gathers at the target during the wind-up, for skills that come from the sky. */
  prelude(skill: SkillDef, to: () => Vec2, ms: number): void;
  /** Where a wild pal's skill will land, exactly as the server counts it; gone once `coming()` turns false. */
  danger(skill: SkillDef, from: Vec2, at: Vec2, seconds: number, coming: () => boolean): void;
  /** The skill's own animation. */
  play(show: SkillShow): void;
  /** Lightning jumping from one pal to the next. */
  chain(from: Vec2, fromLift: number, to: Vec2, toLift: number): void;
}

/** Trees, bushes and rocks, by their index in the world layout. */
export interface SceneryView {
  setFelled(index: number, felled: boolean): void;
  /** It was hit: it shakes. */
  hitProp(index: number): void;
  /** Shows or hides the berries of a fruit bush (index in the layout's `fruits`). */
  setRipe(index: number, ripe: boolean): void;
  /** Where it stands and how tall it is drawn (px). */
  propTop(index: number): { x: number; y: number; height: number } | undefined;
  /** Shake and growth state, for e2e. */
  debugProp(index: number): unknown;
}

/** The ring under the wild pal a thrown ball would hit. */
export interface AimView {
  readonly shown: boolean;
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** Every frame there is a target; `now` in ms. */
  show(id: string, x: number, y: number, bodyHeight: number, now: number): void;
  hide(): void;
}

/** A night light carried or placed by the rules (players, camps, chests, pals); the scenery's own are the view's. */
export interface LanternSpot {
  x: number;
  y: number;
  lift: number;
  /** Reach (px). */
  radius: number;
  color: number;
  /** 0..1. */
  strength: number;
}

/** One frame for `WorldView.update`: the same object, written again every frame. */
export interface FrameContext {
  /** `performance.now()` (ms) and seconds since the last frame. */
  now: number;
  dt: number;
  /** Time of day (0..1) and how light it is (0..1), see daycycle.ts. */
  dayTime: number;
  daylight: number;
  /** The local player and the aimed pal: what hides them turns see-through. */
  focus: Vec2 | undefined;
  aimAt: Vec2 | undefined;
  /** The first `lanternCount` are this frame's lights; the rest are spares. */
  lanterns: LanternSpot[];
  lanternCount: number;
}

/** Everything that draws the world. Made by main.ts, started by `Game`. */
export interface WorldView {
  readonly kind: "2d" | "3d";
  readonly stage: StageView;
  /** Only where the camera can be turned (3D). */
  readonly camera?: CameraView;
  readonly effects: EffectsView;
  readonly skills: SkillView;
  readonly scenery: SceneryView;
  readonly aim: AimView;
  /** Builds the world inside `container` and starts the frame loop; the parts above exist once it resolves. */
  init(container: HTMLElement, touch: boolean): Promise<void>;
  player(at: Vec2, color: number, look: Look, worn: Worn): PlayerView;
  /** `scale` times the species' size; the boss wears its crown. */
  pal(at: Vec2, speciesId: string, scale: number, boss: boolean): PalView;
  camp(at: Vec2, color: number, level: number): CampView;
  chest(at: Vec2): ChestView;
  /** A picture of the species for the panels (data URL). */
  portrait(speciesId: string): string;
  /** Moves the scenery, effects, weather and light for one frame, after `stage.look`. */
  update(frame: FrameContext): void;
  /** What the last frame took, for tests and the screenshot tools. */
  stats(): { objects: number; calls: number; triangles: number; quality: string };
  /** Called when the browser took the picture away and does not give it back, and when it did after all. */
  onLost?: () => void;
  onBack?: () => void;
  /** Stops the loop and removes the canvas; safe on a half-done `init`. */
  destroy(): void;
}
