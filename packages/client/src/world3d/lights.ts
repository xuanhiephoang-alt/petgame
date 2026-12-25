import {
  AdditiveBlending, Color, DirectionalLight, DynamicDrawUsage, HemisphereLight, InstancedBufferAttribute, InstancedMesh, PointLight, ShaderMaterial,
  RingGeometry, Vector3, type Scene,
} from "three";
import type { LanternSpot } from "../view/types.ts";
import { air, type Atmosphere } from "./atmosphere.ts";
import { toUnits } from "./coords.ts";
import { GROUND_GLSL, type GroundUniforms } from "./groundTextures.ts";
import type { Quality } from "./quality.ts";

/** How far the sun and its shadow camera stand from what they light (units). */
const SUN_DISTANCE = 40;
/** Most pools of light painted on the ground at once. */
const POOLS = 24;
/** Lamps hang at least this high (units), so the light falls in a round pool instead of a hot spot. */
const LAMP_HEIGHT = 2.1;
const LAMP_POWER = 5.5;

const POOL_VERTEX = /* glsl */ `
attribute vec4 aPool;
attribute vec3 aColor;
varying vec2 vOut;
varying vec3 vColor;
${GROUND_GLSL}
void main() {
  vOut = position.xy;
  vColor = aColor;
  vec2 p = aPool.xy + position.xy * aPool.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x, max(groundHeight(p), -0.12) + 0.03, p.y, 1.0);
  gl_Position.z -= 0.0006 * gl_Position.w;
}
`;
const POOL_FRAGMENT = /* glsl */ `
varying vec2 vOut;
varying vec3 vColor;
void main() {
  float k = max(0.0, 1.0 - length(vOut));
  gl_FragColor = vec4(vColor * k * k, 1.0);
  #include <colorspace_fragment>
}
`;

/** The sun or moon with its shadow, the light of the sky, and a fixed set of lamps handed each frame to the nearest lanterns. */
export class WorldLights {
  private readonly sun = new DirectionalLight();
  private readonly sky = new HemisphereLight();
  private readonly lamps: PointLight[] = [];
  private readonly pools: InstancedMesh<RingGeometry, ShaderMaterial>;
  private readonly spots = new InstancedBufferAttribute(new Float32Array(POOLS * 4), 4);
  private readonly colors = new InstancedBufferAttribute(new Float32Array(POOLS * 3), 3);
  private readonly tint = new Color();
  /** Lantern each lamp shines for this frame, nearest first. */
  private readonly nearest: number[] = [];
  private readonly aways: number[] = [];
  private readonly across = new Vector3();
  private readonly along = new Vector3();
  private readonly at = new Vector3();
  private texel = 0;

  constructor(private readonly scene: Scene, uniforms: GroundUniforms) {
    const geometry = new RingGeometry(0, 1, 28, 5);
    geometry.setAttribute("aPool", this.spots.setUsage(DynamicDrawUsage));
    geometry.setAttribute("aColor", this.colors.setUsage(DynamicDrawUsage));
    this.pools = new InstancedMesh(geometry, new ShaderMaterial({
      uniforms, vertexShader: POOL_VERTEX, fragmentShader: POOL_FRAGMENT, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false,
    }), POOLS);
    this.pools.frustumCulled = false;
    this.pools.renderOrder = 2;
    this.pools.count = 0;
    scene.add(this.sun, this.sun.target, this.sky, this.pools);
  }

  /** Sets the shadow and the number of lamps for a level; changing them makes Three.js build its shaders again. */
  setQuality(q: Quality): void {
    const { sun } = this, s = sun.shadow;
    sun.castShadow = q.shadowMap > 0;
    s.map?.dispose();
    s.map = null;
    if (sun.castShadow) {
      const half = q.shadowSpan / 2;
      s.mapSize.set(q.shadowMap, q.shadowMap);
      Object.assign(s.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: SUN_DISTANCE * 2 });
      s.camera.updateProjectionMatrix();
      s.radius = 4;
      s.bias = -0.0004;
      s.normalBias = 0.03;
      s.intensity = 0.88;
      this.texel = q.shadowSpan / q.shadowMap;
    }
    while (this.lamps.length > q.pointLights) this.scene.remove(this.lamps.pop()!);
    while (this.lamps.length < q.pointLights) {
      const lamp = new PointLight(0xffffff, 0, 1, 1.1);
      this.lamps.push(lamp);
      this.scene.add(lamp);
    }
  }

  /** (x, y, z): the player's feet (units). `lanterns` are read, never kept. */
  update(air3d: Atmosphere, x: number, y: number, z: number, lanterns: readonly LanternSpot[], count: number, heightAt: (x: number, y: number) => number): void {
    const { day } = air3d, { sun, sky } = this;
    sun.color.copy(day.sun);
    sun.intensity = day.sunPower;
    this.aimSun(x, y, z);
    sky.color.copy(day.sky);
    sky.groundColor.copy(day.ground);
    sky.intensity = day.fillPower;
    this.hang(lanterns, count, x, z, heightAt);
  }

  /** Centres the shadow on the player in whole shadow texels, so the edges of shadows stand still while they walk. */
  private aimSun(x: number, y: number, z: number): void {
    const to = air.uSunDirection.value, { across, along, at, sun } = this;
    at.set(x, y, z);
    if (this.texel) {
      across.set(to.z, 0, -to.x).normalize();
      along.crossVectors(to, across);
      const u = at.dot(across), v = at.dot(along);
      at.addScaledVector(across, Math.round(u / this.texel) * this.texel - u).addScaledVector(along, Math.round(v / this.texel) * this.texel - v);
    }
    sun.target.position.copy(at);
    sun.position.copy(at).addScaledVector(to, SUN_DISTANCE);
  }

  private hang(lanterns: readonly LanternSpot[], count: number, x: number, z: number, heightAt: (x: number, y: number) => number): void {
    const dark = air.uNight.value, { nearest, aways, lamps, tint, spots, colors } = this;
    nearest.length = 0;
    let pools = 0;
    if (dark > 0.01) {
      for (let i = 0; i < count; i++) {
        const away = (toUnits(lanterns[i].x) - x) ** 2 + (toUnits(lanterns[i].y) - z) ** 2;
        let place = i;
        for (; place > 0 && aways[place - 1] > away; place--) {
          nearest[place] = nearest[place - 1];
          aways[place] = aways[place - 1];
        }
        nearest[place] = i;
        aways[place] = away;
      }
      for (; pools < Math.min(POOLS, nearest.length); pools++) {
        const l = lanterns[nearest[pools]];
        spots.setXYZW(pools, toUnits(l.x), toUnits(l.y), toUnits(l.radius) * 0.75, 0);
        // Where a lamp shines too, the pool only adds a little glow.
        tint.set(l.color).multiplyScalar(l.strength * dark * (pools < lamps.length ? 0.1 : 0.22));
        colors.setXYZ(pools, tint.r, tint.g, tint.b);
      }
      spots.needsUpdate = colors.needsUpdate = true;
    }
    this.pools.count = pools;
    for (let i = 0; i < lamps.length; i++) {
      const lamp = lamps[i];
      if (i >= nearest.length) {
        lamp.intensity = 0;
        continue;
      }
      const l = lanterns[nearest[i]];
      lamp.color.set(l.color);
      lamp.intensity = LAMP_POWER * l.strength * dark;
      lamp.distance = toUnits(l.radius) * 1.35;
      lamp.position.set(toUnits(l.x), Math.max(-0.12, heightAt(l.x, l.y)) + Math.max(LAMP_HEIGHT, toUnits(l.lift)), toUnits(l.y));
    }
  }

  dispose(): void {
    this.sun.shadow.map?.dispose();
    this.pools.geometry.dispose();
    this.pools.material.dispose();
    this.pools.dispose();
  }
}
