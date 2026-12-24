import { Container, Sprite, type Texture } from "pixi.js";
import { defaultWorld, type Look, type SkillDef, type Vec2, type Worn } from "@petgame/shared";
import type { CampView, ChestView, FrameContext, SkillShow, SkillView, WorldView } from "../view/types.ts";
import { setArtScale } from "./art/draw.ts";
import { loadPictures } from "./art/pictures.ts";
import { campArt, chestArt, gemArt } from "./art/props.ts";
import { AimMarker } from "./aimMarker.ts";
import { Effects } from "./effects.ts";
import { Actor, PalActor, PlayerActor } from "./entities.ts";
import { Ground, glowBlob, shadowBlob } from "./ground.ts";
import { Lighting, type Light } from "./lighting.ts";
import { loadPalSprites, palPortrait, spriteFor, type PalSprite } from "./palSprites.ts";
import { Scenery } from "./scenery.ts";
import { chainBolt, chargeUp, danger, playSkill, skillPrelude } from "./skillfx.ts";
import { Stage } from "./stage.ts";
import { Water } from "./water.ts";
import { Weather } from "./weather.ts";

/** How long an afterimage takes to fade (seconds). */
const TRAIL_FADE_SEC = 0.28;

/** What the 2D world is drawn from, loaded before it is made. */
export interface Assets2d {
  pals: Map<string, PalSprite>;
}

/** Canvas pixels per CSS pixel: phones' 3x screens are drawn at 2x to save battery. */
function canvasResolution(): number {
  return Math.min(window.devicePixelRatio || 1, 2);
}

/** Loads and draws the pals and pictures (the explorers' parts are loaded by the lobby, art/doll.ts). */
export async function loadAssets2d(): Promise<Assets2d> {
  // Art is drawn as sharp as it will appear on this screen.
  setArtScale(Stage.zoomFor(window.innerWidth, window.innerHeight) * canvasResolution());
  const [pals] = await Promise.all([loadPalSprites(), loadPictures()]);
  return { pals };
}

/** The world drawn with PixiJS: sprites seen from above, a height above the ground drawn up the screen. */
export function createWorld2d(assets: Assets2d): WorldView {
  return new World2d(assets);
}

class World2d implements WorldView {
  readonly kind = "2d";
  readonly stage = new Stage();
  effects!: Effects;
  skills!: SkillView;
  scenery!: Scenery;
  aim!: AimMarker;
  private ground!: Ground;
  private water!: Water;
  private lighting!: Lighting;
  private weather!: Weather;
  private shadowTexture!: Texture;
  private camps = new Set<Camp2d>();
  private chests = new Set<Chest2d>();

  constructor(private readonly assets: Assets2d) {}

  async init(container: HTMLElement) {
    const { stage } = this;
    const resolution = canvasResolution();
    await stage.init(container, resolution);
    const { layout } = defaultWorld();
    this.shadowTexture = shadowBlob();
    const glow = glowBlob();
    const res = Math.min(2, Math.max(1, stage.camera.zoom * resolution));
    this.ground = new Ground(stage.app.renderer, stage.ground, layout, res);
    this.water = new Water(layout);
    stage.water.addChild(this.water.mesh);
    this.scenery = new Scenery(stage.objects, layout, glow);
    this.effects = new Effects(stage.marks, stage.air, glow);
    this.skills = new Skills2d(this.effects);
    this.aim = new AimMarker(stage.marks);
    this.lighting = new Lighting(stage, glow);
    this.weather = new Weather(stage.weather, glow, glow, layout);
    stage.app.renderer.on("resize", () => stage.resize());
  }

  player(at: Vec2, color: number, look: Look, worn: Worn): PlayerActor {
    return this.addActor(new PlayerActor(at, color, this.shadowTexture, look, worn));
  }

  pal(at: Vec2, speciesId: string, scale: number, boss: boolean): PalActor {
    const actor = this.addActor(new PalActor(at, spriteFor(this.assets.pals, speciesId), speciesId, this.shadowTexture, scale));
    if (boss) actor.crowned();
    return actor;
  }

  private addActor<A extends Actor>(actor: A): A {
    this.stage.shadows.addChild(actor.ground);
    this.stage.objects.addChild(actor.root);
    actor.trail = (ghost) => this.effects.fadeOut(ghost, this.stage.objects, TRAIL_FADE_SEC);
    return actor;
  }

  camp(at: Vec2, color: number, level: number): CampView {
    const camp = new Camp2d(this.stage, at, color, level, () => this.camps.delete(camp));
    this.camps.add(camp);
    return camp;
  }

  chest(at: Vec2): ChestView {
    const chest = new Chest2d(this.stage.objects, at, () => this.chests.delete(chest));
    this.chests.add(chest);
    return chest;
  }

  portrait(speciesId: string): string {
    return palPortrait(spriteFor(this.assets.pals, speciesId));
  }

  update(frame: FrameContext) {
    const { stage } = this;
    const { dt } = frame;
    const t = frame.now / 1000;
    const view = stage.view(32);
    this.ground.update(view);
    this.water.update(t, stage.camera.zoom);
    this.scenery.update(view, t, frame.focus, dt, frame.aimAt);
    this.chests.forEach((chest) => chest.update(t));
    this.camps.forEach((camp) => camp.update(t));
    this.effects.update(dt);
    this.weather.update(t, dt, stage.camera, frame.daylight);
    this.lighting.update(frame.dayTime, this.lights(t, frame));
  }

  /** Every light source near the camera, for the night overlay. */
  private lights(t: number, frame: FrameContext): Light[] {
    const flicker = 1 + Math.sin(t * 13) * 0.06 + Math.sin(t * 29) * 0.04;
    const lights: Light[] = this.scenery.lights().map((l) => ({ ...l, radius: l.radius * flicker }));
    for (let i = 0; i < frame.lanternCount; i++) lights.push(frame.lanterns[i]);
    return lights;
  }

  stats() {
    return { objects: this.stage.objects.children.filter((c) => c.visible).length, calls: 0, triangles: 0, quality: "2d" };
  }

  destroy() {
    try {
      this.stage.app.destroy({ removeView: true });
    } catch {
      // init stopped before the renderer existed
    }
  }
}

/** The skill animations of skillfx.ts, played with this world's effects. */
class Skills2d implements SkillView {
  constructor(private readonly fx: Effects) {}

  charge(at: () => Vec2 | undefined, color: number, ms: number, height: number) {
    chargeUp(this.fx, at, color, ms, height);
  }

  prelude(skill: SkillDef, to: () => Vec2, ms: number) {
    skillPrelude(this.fx, skill, to, ms);
  }

  danger(skill: SkillDef, from: Vec2, at: Vec2, seconds: number, coming: () => boolean) {
    danger(this.fx, skill, from, at, seconds, coming);
  }

  play(show: SkillShow) {
    playSkill({ ...show, fx: this.fx });
  }

  chain(from: Vec2, fromLift: number, to: Vec2, toLift: number) {
    chainBolt(this.fx, { x: from.x, y: from.y - fromLift }, { x: to.x, y: to.y - toLift });
  }
}

/** A player's camp: the tent sorted with the objects, its floor on the ground, its flag in the wind. */
class Camp2d implements CampView {
  private readonly root = new Container();
  private readonly floor: Sprite;
  private readonly flag: Sprite;

  constructor(stage: Stage, at: Vec2, color: number, level: number, private readonly onDestroy: () => void) {
    const art = campArt(color, level);
    const base = new Sprite(art.base.texture);
    base.anchor.set(art.base.anchor.x, art.base.anchor.y);
    this.flag = new Sprite(art.flag.texture);
    this.flag.anchor.set(art.flag.anchor.x, art.flag.anchor.y);
    this.flag.position.set(art.flagAt.x, art.flagAt.y);
    this.root.addChild(base, this.flag);
    stage.objects.addChild(this.root);
    this.floor = new Sprite(art.floor.texture);
    this.floor.anchor.set(art.floor.anchor.x, art.floor.anchor.y);
    stage.marks.addChild(this.floor);
    this.place(at);
  }

  place(at: Vec2) {
    this.root.position.set(at.x, at.y);
    this.root.zIndex = at.y;
    this.floor.position.set(at.x, at.y);
  }

  update(t: number) {
    this.flag.skew.y = Math.sin(t * 3 + this.root.x) * 0.12;
    this.flag.scale.x = 1 + Math.sin(t * 4.3 + this.root.y) * 0.06;
  }

  destroy() {
    this.root.destroy({ children: true });
    this.floor.destroy();
    this.onDestroy();
  }
}

/** A treasure chest with a gem bobbing over it. */
class Chest2d implements ChestView {
  readonly body: Sprite;
  readonly gem: Sprite;
  private readonly at: Vec2;

  constructor(objects: Container, at: Vec2, private readonly onDestroy: () => void) {
    this.at = { x: at.x, y: at.y };
    const art = chestArt();
    this.body = new Sprite(art.texture);
    this.body.anchor.set(art.anchor.x, art.anchor.y);
    this.body.position.set(at.x, at.y);
    this.body.zIndex = at.y;
    this.body.scale.set(art.scale ?? 1);
    if ((at.x * 13 + at.y * 7) % 2 > 1) this.body.scale.x *= -1;
    const gem = gemArt();
    this.gem = new Sprite(gem.texture);
    this.gem.anchor.set(gem.anchor.x, gem.anchor.y);
    this.gem.zIndex = at.y + 0.1;
    objects.addChild(this.body, this.gem);
  }

  update(t: number) {
    this.gem.position.set(this.at.x, this.at.y - 34 + Math.sin(t * 2.5 + this.at.x) * 3);
  }

  destroy() {
    this.body.destroy();
    this.gem.destroy();
    this.onDestroy();
  }
}
