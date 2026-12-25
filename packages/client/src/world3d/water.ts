import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial } from "three";
import { air } from "./atmosphere.ts";
import { GROUND_GLSL, setPlain, type GroundUniforms } from "./groundTextures.ts";
import { SHORE_RANGE } from "./groundMap.ts";
import { COLS, ROWS, STEP, WATER_Y, sampleAt, type HeightField } from "./heightfield.ts";
import { look } from "./look/index.ts";
import { WATER } from "./palettes.ts";
import { toUnits } from "./coords.ts";

/** Side of one tile of water (height samples), and how far the sea goes on past the edge of the map (units). */
const TILE = 8, BEYOND = 130;

const FRAGMENT = /* glsl */ `
varying vec3 vSpot;
uniform float uTime;
uniform vec3 uSunDirection;
uniform vec3 uSunLight;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform float uNight;
uniform float uMoon;
uniform vec3 uSea[3];
uniform vec3 uLake[3];
uniform vec3 uSwamp[3];
uniform vec3 uFoam;
${GROUND_GLSL}
vec3 bands(vec3 c[3], float depth) {
  return mix(mix(c[0], c[1], smoothstep(0.12, 0.7, depth)), c[2], smoothstep(0.75, 2.0, depth));
}
vec3 wave;
float foam;
float weeds = 0.0;
`;

const PAINT = /* glsl */ `
vec2 p = vSpot.xz;
float t = uTime;
vec2 slopeA = texture2D(uBumps, p / 9.0 + t * vec2(0.013, 0.009)).rg - 0.5;
float swell = texture2D(uNoise, p / 21.0 + t * vec2(0.006, 0.011)).r - 0.5;
#ifdef PLAIN
vec2 slopeB = slopeA.yx;
float wobble = swell;
#else
vec2 slopeB = texture2D(uBumps, vec2(p.y, -p.x) / 6.1 + t * vec2(-0.012, 0.016)).rg - 0.5;
float wobble = texture2D(uNoise, p / 5.0 - t * vec2(0.012, 0.008)).r - 0.5;
#endif
wave = normalize(vec3((slopeA.x + slopeB.y) * 0.5, 1.0, (slopeA.y - slopeB.x) * 0.5));
vec2 place = mapUv(p + vec2(swell, wobble) * 0.5);
vec4 kind = texture2D(uWater, place);
float depth = ${WATER_Y.toFixed(2)} - texture2D(uHeight, place).r;
float shore = (kind.r - 0.5) * ${(SHORE_RANGE * 2).toFixed(1)} + wobble * 0.35;
float fresh = kind.g, bog = kind.b;
float seen = depth + swell * 0.5 * smoothstep(0.2, 1.0, depth);
vec3 c = mix(mix(bands(uSea, seen), bands(uLake, seen * 1.5), fresh), bands(uSwamp, seen * 2.0), bog);
c *= 1.0 + swell * 0.16 + (slopeA.x + slopeB.x) * 0.10;

// Duckweed floats in rafts on the ponds of the swamp, with open lanes between.
if (bog > 0.01) {
  vec4 weed = texture2D(uNoise, p / 5.3 + wave.xz * 0.02 + t * vec2(0.0012, 0.0008));
  float raft = smoothstep(0.50, 0.56, weed.r + (weed.b - 0.5) * 0.35) * smoothstep(0.02, 0.10, depth) * bog;
  c *= 1.0 - 0.25 * bog * smoothstep(0.42, 0.52, weed.r + (weed.b - 0.5) * 0.35);
  c = mix(c, mix(vec3(0.20, 0.33, 0.07), vec3(0.46, 0.60, 0.16), weed.b * 0.7 + weed.g * 0.3), raft);
  weeds = raft;
}

// Foam: a soft hem that breathes along the shore, and on the sea lines that roll in.
float hem = 0.2 + 0.09 * sin(t * 0.9 + swell * 9.0 + p.x * 0.35);
foam = (1.0 - smoothstep(hem * 0.55, hem, shore)) * mix(1.0, 0.55, fresh);
float roll = fract(shore * 0.42 + t * 0.085 + swell * 0.7);
float line = smoothstep(0.80, 0.90, roll) * (1.0 - smoothstep(0.92, 0.985, roll));
#ifdef PLAIN
float holes = 0.8;
#else
float holes = smoothstep(0.30, 0.52, texture2D(uNoise, p / 3.4 + t * 0.01).r);
#endif
foam = max(foam, line * holes * (1.0 - fresh) * (1.0 - smoothstep(0.6, 3.3, shore)) * 0.85);
foam *= 1.0 - bog;
c = mix(c, uFoam, foam);
c = mix(c, dot(c, vec3(0.3, 0.6, 0.1)) * vec3(0.80, 0.92, 1.12), uMoon * uNight * 0.42);
diffuseColor.rgb = c;
float body = mix(mix(0.42, 0.5, fresh), 0.72, bog);
diffuseColor.a = max(mix(body, 1.0, smoothstep(0.1, 1.15, seen)), max(foam, weeds) * 0.95) * smoothstep(0.0, 0.05, depth + foam * 0.03);
`;

const NORMAL = /* glsl */ `
normal = normalize(mat3(viewMatrix) * normalize(vec3(wave.x * 0.6, 1.0, wave.z * 0.6)));
`;

const LIGHT = /* glsl */ `
vec3 toEye = normalize(cameraPosition - vSpot);
float edge = pow(1.0 - max(dot(wave, toEye), 0.0), 4.0) * mix(0.62, 0.5, bog) * (1.0 - foam) * (1.0 - weeds);
vec3 mirrored = reflect(-toEye, wave);
outgoingLight = mix(outgoingLight, mix(uHorizon, uZenith, smoothstep(0.05, 0.7, mirrored.y)), edge);
vec3 half3 = normalize(toEye + uSunDirection);
float shine = pow(max(dot(normalize(vec3(wave.x * 1.6, 1.0, wave.z * 1.6)), half3), 0.0), 260.0);
outgoingLight += uSunLight * (smoothstep(0.35, 0.8, shine) * 0.55 + shine * 0.16) * (1.0 - bog * 0.4) * (1.0 - foam) * (1.0 - weeds);
diffuseColor.a = max(diffuseColor.a, edge * smoothstep(0.03, 0.2, depth));
#include <opaque_fragment>
`;

/** All water in one draw: tiles over the lakes and the coast, and the open sea around the map. */
export class WaterMesh {
  readonly root: Mesh;
  private readonly material = new MeshLambertMaterial({ transparent: true, depthWrite: false });

  constructor(field: HeightField, uniforms: GroundUniforms) {
    const colors = (list: readonly string[]) => ({ value: list.map((hex) => new Color(hex)) });
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, air, {
        uTime: look.time, uSea: colors(WATER.sea), uLake: colors(WATER.lake), uSwamp: colors(WATER.swamp), uFoam: { value: new Color(WATER.foam) },
      });
      shader.vertexShader = `varying vec3 vSpot;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;")}`;
      shader.fragmentShader = FRAGMENT + shader.fragmentShader
        .replace("#include <color_fragment>", PAINT)
        .replace("#include <normal_fragment_maps>", NORMAL)
        .replace("#include <opaque_fragment>", LIGHT);
    };
    this.material.customProgramCacheKey = () => "water";
    this.root = new Mesh(waterGeometry(field), this.material);
    this.root.frustumCulled = false;
    this.root.receiveShadow = true;
    this.root.matrixAutoUpdate = false;
    this.root.renderOrder = 1;
  }

  setPlain(on: boolean): void {
    setPlain(this.material, on);
  }

  dispose(): void {
    this.root.geometry.dispose();
    this.material.dispose();
  }
}

function waterGeometry(field: HeightField): BufferGeometry {
  const corners: number[] = [];
  const quad = (x0: number, z0: number, x1: number, z1: number) => corners.push(x0, WATER_Y, z0, x0, WATER_Y, z1, x1, WATER_Y, z0, x1, WATER_Y, z1);
  const edge = (index: number, last: number) => toUnits(sampleAt(Math.min(index, last)));
  for (let r = 0; r < ROWS - 1; r += TILE) {
    for (let c = 0; c < COLS - 1; c += TILE) {
      let wet = false;
      for (let y = r; y <= Math.min(ROWS - 1, r + TILE) && !wet; y++) {
        for (let x = c; x <= Math.min(COLS - 1, c + TILE); x++) if (field.height[y * COLS + x] < WATER_Y) wet = true;
      }
      if (wet) quad(edge(c, COLS - 1), edge(r, ROWS - 1), edge(c + TILE, COLS - 1), edge(r + TILE, ROWS - 1));
    }
  }
  const x0 = edge(0, 0), z0 = edge(0, 0), x1 = x0 + (COLS - 1) * STEP, z1 = z0 + (ROWS - 1) * STEP;
  quad(x0 - BEYOND, z0 - BEYOND, x1 + BEYOND, z0);
  quad(x0 - BEYOND, z1, x1 + BEYOND, z1 + BEYOND);
  quad(x0 - BEYOND, z0, x0, z1);
  quad(x1, z0, x1 + BEYOND, z1);
  const count = corners.length / 12, index = new Uint16Array(count * 6), normal = new Float32Array(corners.length);
  for (let i = 0; i < count; i++) index.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
  for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(corners), 3));
  geometry.setAttribute("normal", new BufferAttribute(normal, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}
