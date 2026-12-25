import { defaultWorld, type Look, type Vec2, type WorldLayout, type Worn } from "@petgame/shared";
import type { CameraView, FrameContext, LanternSpot, WorldView } from "../view/types.ts";
import type { Actor3d, ActorWorld } from "./actors/actor3d.ts";
import { Camp3d } from "./actors/camp3d.ts";
import { Chest3d, disposeChests } from "./actors/chest3d.ts";
import { shareDetail } from "./actors/crowd.ts";
import { Pal3d } from "./actors/pal3d.ts";
import { Player3d } from "./actors/player3d.ts";
import { Atmosphere } from "./atmosphere.ts";
import { CameraPointers } from "./cameraPointers.ts";
import { UNIT, toUnits } from "./coords.ts";
import { Aim3d } from "./effects/aim3d.ts";
import { Effects3d } from "./effects/effects3d.ts";
import { Fx } from "./effects/fx.ts";
import { Skills3d } from "./effects/skills3d.ts";
import { buildGroundMap } from "./groundMap.ts";
import { disposeGround, groundUniforms, setNoiseFilter, type GroundUniforms } from "./groundTextures.ts";
import { WATER_Y, buildHeightField, type HeightField } from "./heightfield.ts";
import { WorldLights } from "./lights.ts";
import { look, setShading } from "./look/index.ts";
import { Landmarks } from "./nature/landmarks.ts";
import { loadNature, type NatureModel } from "./nature/library.ts";
import { CHEST, type Sight } from "./nature/occlusion.ts";
import { Scenery3d } from "./nature/scenery3d.ts";
import { loadPalModels } from "./pals/index.ts";
import { loadPortraits, portrait } from "./portrait.ts";
import type { Quality } from "./quality.ts";
import { SkyDome } from "./sky.ts";
import { Stage3d } from "./stage3d.ts";
import { TerrainMesh } from "./terrain.ts";
import { WaterMesh } from "./water.ts";

/** Loads the models and gives the world drawn with Three.js (docs/design/3d.md). */
export async function createWorld3d(): Promise<WorldView> {
  const [models] = await Promise.all([loadNature(), loadPalModels(), loadPortraits()]);
  return new World3d(models);
}

class World3d implements WorldView {
  readonly kind = "3d";
  readonly aim = new Aim3d();
  stage!: Stage3d;
  camera!: CameraView;
  effects!: Effects3d;
  skills!: Skills3d;
  scenery!: Scenery3d;
  onLost?: () => void;
  onBack?: () => void;
  private fx!: Fx;
  private ground!: Ground;
  private atmosphere!: Atmosphere;
  private lights!: WorldLights;
  private landmarks!: Landmarks;
  private pointers: CameraPointers | undefined;
  private actorWorld!: ActorWorld;
  private readonly actors = new Set<Actor3d>();
  private readonly pals = new Set<Pal3d>();
  private readonly camps = new Set<Camp3d>();
  private readonly chests = new Set<Chest3d>();
  /** The frame's lanterns and the scenery's own. */
  private readonly lanterns: LanternSpot[] = [];
  private readonly sight: Sight = { eyeX: 0, eyeY: 0, eyeZ: 0, targets: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }], count: 0 };

  constructor(private readonly models: ReadonlyMap<string, NatureModel>) {}

  async init(container: HTMLElement, touch: boolean): Promise<void> {
    const { layout } = defaultWorld(), field = buildHeightField(layout);
    const stage = this.stage = new Stage3d(container, touch, field);
    stage.onLost = () => this.onLost?.();
    stage.onBack = () => this.onBack?.();
    stage.onQuality = (q) => this.setQuality(q);
    this.camera = this.pointers = new CameraPointers(stage);
    const { scene, quality } = stage;
    setShading(quality.shading);
    // Things on the water stand on its surface.
    const groundAt = (x: number, y: number) => Math.max(WATER_Y, field.at(x, y));
    this.ground = new Ground(stage, layout, field);
    this.lights = new WorldLights(scene, this.ground.uniforms);
    this.atmosphere = new Atmosphere(layout.terrain, scene, stage.renderer);
    this.fx = new Fx(scene, this.ground.uniforms, groundAt);
    this.effects = new Effects3d(this.fx);
    this.skills = new Skills3d(this.fx, this.effects);
    this.scenery = new Scenery3d(scene, layout, this.models, groundAt, quality);
    this.landmarks = new Landmarks(this.fx, layout);
    this.actorWorld = { fx: this.fx, get quality() { return stage.quality; } };
    this.setQuality(quality);
    stage.app.ticker.start();
  }

  private setQuality(q: Quality): void {
    setShading(q.shading);
    this.ground.setPlain(q.plain);
    this.lights.setQuality(q);
    this.scenery.setQuality(q);
  }

  player(at: Vec2, color: number, style: Look, worn: Worn): Player3d {
    const player: Player3d = new Player3d(this.actorWorld, at, color, style, worn, () => this.actors.delete(player));
    this.actors.add(player);
    return player;
  }

  pal(at: Vec2, speciesId: string, scale: number, boss: boolean): Pal3d {
    const pal: Pal3d = new Pal3d(this.actorWorld, at, speciesId, scale, boss, () => {
      this.actors.delete(pal);
      this.pals.delete(pal);
    });
    this.actors.add(pal);
    this.pals.add(pal);
    return pal;
  }

  camp(at: Vec2, color: number, level: number): Camp3d {
    const camp: Camp3d = new Camp3d(this.fx, at, color, level, () => this.camps.delete(camp));
    this.camps.add(camp);
    return camp;
  }

  chest(at: Vec2): Chest3d {
    const chest: Chest3d = new Chest3d(this.fx, at, () => this.chests.delete(chest));
    this.chests.add(chest);
    return chest;
  }

  portrait(speciesId: string): string {
    return portrait(speciesId);
  }

  update(frame: FrameContext): void {
    const { stage, fx, sight } = this, { dt, aimAt } = frame, t = frame.now / 1000, { quality, rig } = stage;
    const me = frame.focus ?? stage.camera, x = toUnits(me.x), y = toUnits(fx.ground(me.x, me.y)), z = toUnits(me.y);
    look.time.value = t;
    look.wind.value.set(0.9 + 0.3 * Math.sin(t * 0.23), t * 0.8, 0.35 + 0.25 * Math.sin(t * 0.17));
    this.atmosphere.update(frame.dayTime, me.x, me.y, rig.lens.distance * rig.zoom, quality, dt);
    stage.setFar(this.atmosphere.far);

    const { pose } = rig;
    sight.eyeX = pose.eyeX;
    sight.eyeY = pose.eyeY;
    sight.eyeZ = pose.eyeZ;
    sight.count = 0;
    this.keepInSight(me);
    if (aimAt) this.keepInSight(aimAt);

    fx.begin();
    for (const pal of this.pals) pal.away = Math.hypot(pal.pos.x - me.x, pal.pos.y - me.y);
    shareDetail(this.pals, quality.detailPals, quality.detailReach * UNIT);
    for (const actor of this.actors) actor.mark();
    for (const camp of this.camps) camp.update(t);
    for (const chest of this.chests) chest.update(t);
    this.scenery.update(x, z, sight, dt);
    this.landmarks.update(t, me, sight, dt);
    this.aim.draw(fx.marks);
    fx.end(dt);

    let count = 0;
    for (; count < frame.lanternCount; count++) this.lanterns[count] = frame.lanterns[count];
    for (const own of this.landmarks.lanterns) this.lanterns[count++] = own;
    this.lights.update(this.atmosphere, x, y, z, this.lanterns, count, this.ground.heightAt);
  }

  private keepInSight(at: Vec2): void {
    const target = this.sight.targets[this.sight.count++];
    target.x = toUnits(at.x);
    target.y = toUnits(this.fx.ground(at.x, at.y)) + CHEST;
    target.z = toUnits(at.y);
  }

  stats() {
    const { calls, triangles } = this.stage.renderer.info.render;
    let shown = 0;
    for (const actor of this.actors) if (actor.root.visible) shown++;
    return { objects: shown + this.scenery.drawn, calls, triangles, quality: this.stage.quality.level };
  }

  destroy(): void {
    this.pointers?.dispose();
    for (const thing of [...this.actors, ...this.camps, ...this.chests]) thing.destroy();
    for (const part of [this.effects, this.fx, this.scenery, this.landmarks, this.lights, this.atmosphere, this.ground]) part?.dispose();
    disposeChests();
    this.stage?.destroy();
  }
}

/** The land, the water and the sky, all painted from the same baked maps. */
class Ground {
  readonly uniforms: GroundUniforms;
  readonly heightAt: (x: number, y: number) => number;
  private readonly parts: [TerrainMesh, WaterMesh, SkyDome];

  constructor(stage: Stage3d, layout: WorldLayout, field: HeightField) {
    this.heightAt = field.at;
    this.uniforms = groundUniforms(field, buildGroundMap(layout, field));
    this.parts = [new TerrainMesh(field, this.uniforms), new WaterMesh(field, this.uniforms), new SkyDome(this.uniforms.uNoise)];
    for (const part of this.parts) stage.scene.add(part.root);
  }

  setPlain(plain: boolean): void {
    for (const part of this.parts) part.setPlain(plain);
    setNoiseFilter(this.uniforms, plain, 8);
  }

  dispose(): void {
    for (const part of this.parts) part.dispose();
    disposeGround(this.uniforms);
  }
}
