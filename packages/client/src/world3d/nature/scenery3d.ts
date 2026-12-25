import { BatchedMesh, Color, Matrix4, Quaternion, Vector3, Vector4, type Material, type Scene } from "three";
import { terrainAt, type Prop, type TerrainKind, type WorldLayout } from "@petgame/shared";
import { PROP_MOTION, stepPropMotion, type PropPose } from "../../game/propMotion.ts";
import type { SceneryView } from "../../view/types.ts";
import { air } from "../atmosphere.ts";
import { UNIT, toUnits } from "../coords.ts";
import { clayMaterial, look } from "../look/index.ts";
import type { Quality } from "../quality.ts";
import { STUMP, type NatureModel } from "./library.ts";
import { easeVeil, inTheWay, type Column, type Sight } from "./occlusion.ts";

/** What stands in each region takes on some of its colour. */
const REGION_TINT: Partial<Record<TerrainKind, number>> = { swamp: 0xb9c48e, volcano: 0x94807c, desert: 0xffe9c4 };
const RUBBLE = 0xb8b0a6;
/** A detailed tree stays detailed a little longer than it takes to become one, so none flickers at the edge. */
const KEEP_DETAIL = 1.12;
/** What is no taller than this hides nobody's chest (units). */
const LOW = 1.3;
/** Share of the reach at which bushes and stones are given up. */
const SMALL_REACH = 0.7;
/** The set of props drawn is chosen again after this many units of walking. */
const RESELECT = 4;

/** One tree, bush or rock. */
interface Plant {
  prop: Prop;
  model: NatureModel;
  /** Its number in the batch, and that of the fruit hanging on it. */
  id: number;
  fruit?: number;
  ripe: boolean;
  y: number;
  column: Column;
  color: Color;
  frost: number;
  lod: 0 | 1;
  /** 1, or down to VEIL while it stands in the way. */
  solid: number;
  felled: boolean;
  shake: number;
  grow: number;
  /** Pose of this frame: lean (rad) and step aside (px). */
  lean: number;
  dx: number;
}

/** Seen through dots (the fade and the frost travel in the alpha of the instance's colour), swaying in the wind, white on top in the snow. */
function plantMaterial(): Material {
  return clayMaterial({
    key: "plant",
    extend: (shader) => {
      shader.uniforms.uWind = look.wind;
      shader.uniforms.uTime = look.time;
      shader.uniforms.uNight = air.uNight;
      shader.vertexShader = `uniform vec3 uWind;\nuniform float uTime;\nvarying vec4 vTop;\n${shader.vertexShader}`
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTop = vec4(normal.y, uv.x, position.x + position.z, position.z - position.x);")
        .replace("#include <project_vertex>", /* glsl */ `
          mat4 placed = batchingMatrix;
          vec4 spot = placed * vec4(transformed, 1.0);
          // uv.x: how much leaf this is. The crown leans with the gusts, and its leaves tremble.
          float gust = sin(uTime * 1.6 + placed[3].x * 0.42 + placed[3].z * 0.23);
          float bend = uv.x * transformed.y * transformed.y * 0.006;
          spot.xz += uWind.xz * bend * (1.4 + gust) + uv.x * 0.012 * sin(uTime * 3.1 + spot.yx * 4.0 + placed[3].z);
          vec4 mvPosition = modelViewMatrix * spot;
          gl_Position = projectionMatrix * mvPosition;`);
      shader.fragmentShader = `uniform float uNight;\nvarying vec4 vTop;\nfloat dots2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }\n${shader.fragmentShader}`
        .replace("#include <clipping_planes_fragment>", /* glsl */ `
          float frost = step(1.5, vColor.a), solid = vColor.a - frost * 2.0;
          if (solid < 0.999 && dots2(gl_FragCoord.xy * 0.5) * 0.25 + dots2(gl_FragCoord.xy) + 0.03 > solid) discard;
          #include <clipping_planes_fragment>`)
        .replace("#include <color_fragment>", /* glsl */ `
          #include <color_fragment>
          // Snow lies on what looks up, thinner on leaves; frost takes the moss off the stones.
          diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)) * vec3(0.92, 1.0, 1.12), frost * (1.0 - 0.8 * vTop.y));
          float snow = frost * smoothstep(0.30, 0.52, vTop.x - 0.06 * vTop.y + 0.05 * sin(vTop.z * 7.0) * sin(vTop.w * 6.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.83, 0.90, 0.97), snow);
          // Leaves lose their yellow at night, as the ground does.
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.90, 1.10), uNight);`);
    },
  });
}

/** The batch casts the shadows of the light shapes: a shadow does not show the difference. */
class Batch extends BatchedMesh {
  /** Both shapes (near, far) of every plant now drawn in detail. */
  readonly detailed = new Map<number, [number, number]>();
  private readonly lighten = (shapes: [number, number], id: number) => void this.setGeometryIdAt(id, shapes[1]);
  private readonly restore = (shapes: [number, number], id: number) => void this.setGeometryIdAt(id, shapes[0]);

  override onBeforeShadow(...args: Parameters<BatchedMesh["onBeforeShadow"]>): void {
    this.detailed.forEach(this.lighten);
    super.onBeforeShadow(...args);
    this.detailed.forEach(this.restore);
  }
}

/** Trees, bushes and rocks of the shared layout, all in one draw call. */
export class Scenery3d implements SceneryView {
  readonly mesh: Batch;
  /** How many were near enough to be drawn. */
  drawn = 0;
  /** By layout index (the server names trees and rocks by it). */
  private readonly plants = new Map<number, Plant>();
  private near: Plant[] = [];
  private readonly fruits: Plant[] = [];
  /** Geometry numbers of each model in the batch. */
  private readonly shapes = new Map<NatureModel, [number, number]>();
  private readonly stump: number;
  private readonly pose: PropPose = { lean: undefined, dx: 0, size: undefined, busy: false };
  private chosenX = Infinity;
  private chosenZ = Infinity;
  private quality: Quality;

  constructor(private readonly scene: Scene, layout: WorldLayout, models: ReadonlyMap<string, NatureModel>, groundAt: (x: number, y: number) => number, quality: Quality) {
    this.quality = quality;
    const props = [...layout.props.entries()].filter(([, p]) => !p.model.startsWith("Grass"));
    const berries = models.get("Berries")!, shapes = [...models.values()].flatMap((m) => m.lods);
    const vertices = shapes.reduce((n, g) => n + g.attributes.position.count, 0), indices = shapes.reduce((n, g) => n + g.index!.count, 0);
    this.mesh = new Batch(props.length + layout.fruits.length, vertices, indices, plantMaterial());
    this.mesh.frustumCulled = false; // each one is, by itself
    this.mesh.receiveShadow = true;
    for (const m of models.values()) {
      const near = this.mesh.addGeometry(m.lods[0]);
      this.shapes.set(m, [near, m.lods[1] === m.lods[0] ? near : this.mesh.addGeometry(m.lods[1])]);
    }
    this.stump = this.shapes.get(models.get(STUMP)!)![0];
    for (const [index, prop] of props) {
      const model = models.get(prop.model);
      if (!model) throw new Error(`No model for ${prop.model}`);
      const region = terrainAt(layout.terrain, prop.x, prop.y), y = groundAt(prop.x, prop.y), tall = model.height * prop.scale;
      const plant: Plant = {
        prop, model, id: this.mesh.addInstance(this.shapes.get(model)![1]), y, frost: region === "snow" ? 1 : 0, lod: 1,
        // No two quite the same shade.
        color: new Color(REGION_TINT[region] ?? 0xffffff).multiplyScalar(0.93 + 0.14 * ((prop.yaw * 7.3) % 1)),
        column: { x: toUnits(prop.x), z: toUnits(prop.y), bottom: y + (model.kind === "round" || model.kind === "palm" ? tall * 0.25 : 0), top: y + tall, radius: model.radius * prop.scale * 0.9 },
        solid: 1, ripe: false, felled: false, shake: 0, grow: 0, lean: 0, dx: 0,
      };
      const fruit = layout.fruits.findIndex((f) => f.x === prop.x && f.y === prop.y);
      if (fruit >= 0) {
        plant.fruit = this.mesh.addInstance(this.shapes.get(berries)![0]);
        this.mesh.setVisibleAt(plant.fruit, false);
        this.fruits[fruit] = plant;
      }
      this.plants.set(index, plant);
      this.put(plant, 1);
      this.paint(plant);
    }
    this.setQuality(quality);
    scene.add(this.mesh);
  }

  setQuality(quality: Quality): void {
    if (quality.shading !== this.quality.shading) {
      (this.mesh.material as Material).dispose();
      this.mesh.material = plantMaterial();
    }
    this.quality = quality;
    this.mesh.castShadow = quality.shadowMap > 0;
    this.chosenX = Infinity;
  }

  setFelled(index: number, felled: boolean): void {
    const p = this.plants.get(index);
    if (!p || p.felled === felled) return;
    p.felled = felled;
    p.grow = felled ? 0 : PROP_MOTION.growSec;
    p.lean = p.dx = 0;
    p.solid = 1;
    this.shape(p);
    this.put(p, 1);
    this.paint(p);
  }

  hitProp(index: number): void {
    const p = this.plants.get(index);
    if (p) p.shake = PROP_MOTION.shakeSec;
  }

  setRipe(index: number, ripe: boolean): void {
    const p = this.fruits[index];
    if (p?.fruit === undefined) return;
    p.ripe = ripe;
    this.mesh.setVisibleAt(p.fruit, ripe && this.mesh.getVisibleAt(p.id));
  }

  propTop(index: number): { x: number; y: number; height: number } | undefined {
    const p = this.plants.get(index);
    return p && { x: p.prop.x, y: p.prop.y, height: p.model.height * p.prop.scale * UNIT * (p.felled ? 0.3 : 1) };
  }

  debugProp(index: number) {
    const p = this.plants.get(index);
    if (!p) return undefined;
    return { felled: p.felled, shake: p.shake, grow: p.grow, skew: p.lean, dx: p.dx, solid: p.solid };
  }

  /** (x, z): the player (units). `sight`: the camera and who must not be hidden. */
  update(x: number, z: number, sight: Sight, dt: number): void {
    if (Math.hypot(x - this.chosenX, z - this.chosenZ) > RESELECT) this.choose(x, z);
    const reach = this.quality.detailReach;
    for (const p of this.near) {
      const { column } = p, away = Math.hypot(column.x - x, column.z - z);
      const lod = away < reach * (p.lod ? 1 : KEEP_DETAIL) ? 0 : 1;
      if (lod !== p.lod) {
        p.lod = lod;
        this.shape(p);
      }
      if (p.shake > 0 || p.grow > 0) {
        const { prop } = p, pose = stepPropMotion(p, dt, prop.kind === "tree" && !p.felled, prop.kind === "rock" || p.felled, this.pose);
        p.lean = pose.lean ?? 0;
        p.dx = pose.dx;
        this.put(p, pose.size ?? 1);
      }
      const solid = easeVeil(p.solid, !p.felled && column.top - p.y > LOW && inTheWay(column, sight), dt);
      if (solid !== p.solid) {
        p.solid = solid;
        this.paint(p);
      }
    }
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    (this.mesh.material as Material).dispose();
    this.mesh.dispose();
  }

  /** Draws only those within reach; what is hit or grows back farther away is as it should be when it comes near. */
  private choose(x: number, z: number): void {
    this.chosenX = x;
    this.chosenZ = z;
    this.near.length = 0;
    for (const p of this.plants.values()) {
      const small = p.column.top - p.y < LOW;
      const near = Math.hypot(p.column.x - x, p.column.z - z) < this.quality.reach * (small ? SMALL_REACH : 1) + RESELECT;
      this.mesh.setVisibleAt(p.id, near);
      if (p.fruit !== undefined) this.mesh.setVisibleAt(p.fruit, near && p.ripe);
      if (near) this.near.push(p);
      else if (p.shake > 0 || p.grow > 0) {
        p.shake = p.grow = p.lean = p.dx = 0;
        this.put(p, 1);
      }
    }
    this.drawn = this.near.length;
  }

  private shape(p: Plant): void {
    const chopped = p.felled && p.prop.kind === "tree";
    const shapes = this.shapes.get(p.model)!;
    this.mesh.setGeometryIdAt(p.id, chopped ? this.stump : shapes[p.lod]);
    if (chopped || p.lod === 1) this.mesh.detailed.delete(p.id);
    else this.mesh.detailed.set(p.id, shapes);
  }

  /** Stands it in its pose at `size` times its own; rubble is a low pile of the same stone. */
  private put(p: Plant, size: number): void {
    const { prop } = p, rubble = p.felled && prop.kind !== "tree", s = p.felled && !rubble ? Math.min(1.3, 0.8 + prop.scale * 0.3) : prop.scale * size;
    AT.set(toUnits(prop.x + p.dx), p.y, toUnits(prop.y));
    // It leans across the view of a camera facing north, as in 2D.
    TURN.setFromAxisAngle(UP, prop.yaw).premultiply(LEAN.setFromAxisAngle(AHEAD, -p.lean));
    SIZE.set(s, s, s);
    if (rubble) SIZE.multiplyScalar(0.62).setY(s * 0.42);
    this.mesh.setMatrixAt(p.id, MATRIX.compose(AT, TURN, SIZE));
    if (p.fruit !== undefined) this.mesh.setMatrixAt(p.fruit, MATRIX);
  }

  private paint(p: Plant): void {
    const c = p.felled && p.prop.kind === "rock" ? GRAVEL.setHex(RUBBLE).multiply(p.color) : p.color;
    this.mesh.setColorAt(p.id, PAINT.set(c.r, c.g, c.b, p.solid + p.frost * 2));
    if (p.fruit !== undefined) this.mesh.setColorAt(p.fruit, PAINT.set(1, 1, 1, p.solid));
  }
}

const MATRIX = new Matrix4(), AT = new Vector3(), SIZE = new Vector3(), TURN = new Quaternion(), LEAN = new Quaternion();
const UP = new Vector3(0, 1, 0), AHEAD = new Vector3(0, 0, 1), PAINT = new Vector4(), GRAVEL = new Color();
