import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshLambertMaterial } from "three";
import { toUnits } from "./coords.ts";
import { air } from "./atmosphere.ts";
import { GROUND_GLSL, setPlain, type GroundUniforms } from "./groundTextures.ts";
import { COLS, ROWS, STEP, WATER_Y, sampleAt, type HeightField } from "./heightfield.ts";
import { look } from "./look/index.ts";
import { LAVA } from "./palettes.ts";

/** Squares along one side of a piece of ground (16 units). */
const PIECE = 32;
/** The sea hides a bed deeper than this (units), so those pieces are left out. */
const HIDDEN_BED = WATER_Y - 1.7;

const VERTEX = /* glsl */ `
varying vec3 vSpot;
`;

const FRAGMENT = /* glsl */ `
varying vec3 vSpot;
uniform float uTime;
uniform vec3 uSunDirection;
uniform vec3 uSunLight;
uniform float uNight;
uniform float uMoon;
uniform vec3 uLavaEdge;
uniform vec3 uLavaCore;
${GROUND_GLSL}
const mat2 TURN = mat2(0.7986, 0.6018, -0.6018, 0.7986);
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 lava = vec3(0.0);
float ripple = 0.0;
float bump = 0.0;
float lines = 0.0;
`;

/** Replaces the plain colour of the material by the painted ground. */
const PAINT = /* glsl */ `
vec2 p = vSpot.xz;
vec4 fine = texture2D(uNoise, TURN * p / 3.7);
// Pushed about by the fine one, or its patches would have straight sides.
vec4 broad = texture2D(uNoise, p / 13.0 + (fine.rb - 0.5) * 0.04);
float dab = fine.b - 0.5, grain = fine.g - 0.5, patchy = broad.r - 0.5;
vec2 place = mapUv(p + vec2(patchy * 1.2 + dab * 0.35, (fine.r - 0.5) * 0.8 + dab * 0.35));
vec4 ground = texture2D(uGround, place), bare = texture2D(uBare, place), kind = texture2D(uKinds, place);
float green = kind.r, sandy = kind.g, rocky = kind.b, snowy = kind.a;

// Grass: broad strokes of two greens, and in them dabs of a small brush from cool shade to warm light.
vec3 grass = ground.rgb * mix(vec3(0.84, 0.92, 0.88), vec3(1.10, 1.06, 0.94), smoothstep(-0.10, 0.10, patchy + dab * 0.30));
grass *= mix(vec3(0.84, 0.90, 0.86), vec3(1.12, 1.09, 0.98), fine.b);
grass = mix(vec3(dot(grass, vec3(0.21, 0.72, 0.07))), grass, 0.88) * vec3(1.0, 0.96, 1.0);
vec3 c = mix(ground.rgb, grass, green);

// Bare ground shows through, with ragged edges of grass over it.
float show = bare.a + (dab * 0.55 + patchy * 0.35) * smoothstep(0.0, 0.3, bare.a) * (1.0 - smoothstep(0.7, 1.0, bare.a));
float open = smoothstep(0.41, 0.59, show);
sandy *= open;
rocky *= open;
snowy *= open;
c *= 1.0 - 0.22 * green * smoothstep(0.22, 0.42, show);
vec3 earth = bare.rgb * (1.0 + patchy * mix(0.22, 0.12, max(sandy, snowy)) + grain * 0.11 + dab * 0.07);
#ifndef PLAIN
// Hair-thin cracks where it dried.
vec4 dry = texture2D(uNoise, TURN * p / 5.3 + 0.4);
earth *= 1.0 - 0.10 * (1.0 - max(sandy, max(rocky, snowy))) * (1.0 - smoothstep(0.02, 0.10, dry.a)) * smoothstep(0.52, 0.66, broad.g * 0.5 + dry.r * 0.5);
#endif
c = mix(c, earth, open);
green *= 1.0 - open;
bump = 0.12 + green * 0.2;

// Wild flowers here and there in the grass, each a few dabs of paint.
vec2 bed = p * 1.7, cell = floor(bed);
float seed = hash(cell);
if (green > 0.92 && seed > 0.62 && broad.r + ground.a * 0.2 > 0.5) {
  vec2 off = fract(bed) - 0.3 - 0.4 * vec2(hash(cell + 5.3), hash(cell + 8.9));
  float size = 0.10 + 0.05 * fract(seed * 77.0), ring = length(off) / size;
  float petals = 0.72 + 0.28 * cos(atan(off.y, off.x) * 5.0 + seed * 60.0);
  float tone = fract(seed * 23.0);
  vec3 petal = tone < 0.5 ? vec3(0.95, 0.95, 0.90) : tone < 0.75 ? vec3(0.96, 0.72, 0.14) : vec3(0.80, 0.42, 0.72);
  c *= 1.0 - 0.3 * (1.0 - smoothstep(0.7, 1.5, length(off - vec2(0.02, 0.03)) / size));
  c = mix(c, petal, (1.0 - smoothstep(petals - 0.12, petals + 0.12, ring)));
  c = mix(c, vec3(0.93, 0.56, 0.08), (1.0 - smoothstep(0.2, 0.36, ring)));
}

#ifndef PLAIN
// Dunes: lines the wind drew, bending and fading in patches.
lines = dot(p, vec2(2.3, 5.4)) + patchy * 13.0 + (fine.r - 0.5) * 1.8;
ripple = sandy * smoothstep(0.36, 0.56, texture2D(uNoise, p / 27.0 + 0.2).r);
c *= 1.0 + (sin(lines) * 0.07 + 0.02) * ripple;
#endif

// Snow: bluish in its hollows, and never yellow in the sun.
c = mix(c, c * mix(vec3(0.92, 0.95, 1.0), vec3(0.80, 0.88, 1.03), (1.0 - smoothstep(0.3, 0.62, broad.r))), snowy);

// Volcano: cracked plates, some seams still glowing.
#ifdef PLAIN
vec4 plates = rocky > 0.0 ? textureLod(uNoise, TURN * p / 17.0 + patchy * 0.05, 0.0) : vec4(1.0);
float heat = broad.r * 0.7 + 0.1;
#else
vec4 plates = texture2D(uNoise, TURN * p / 17.0 + vec2(patchy, texture2D(uNoise, p / 8.0 + 0.5).r - 0.5) * 0.05);
float heat = texture2D(uNoise, p / 41.0).r;
#endif
float seam = plates.a + grain * 0.02;
c *= 1.0 + rocky * (0.18 * smoothstep(0.05, 0.4, plates.a) - 0.5 * (1.0 - smoothstep(0.0, 0.07, seam)) - 0.05);
float hot = rocky * smoothstep(0.48, 0.7, heat);
float ember = hot * (1.0 - smoothstep(0.0, 0.10, seam)), breathe = 0.8 + 0.2 * sin(uTime * 0.9 + broad.r * 14.0);
lava = mix(uLavaEdge, uLavaCore, (1.0 - smoothstep(0.0, 0.04, seam))) * ember * ember * breathe * 1.5;
lava += uLavaEdge * hot * (1.0 - smoothstep(0.0, 0.3, plates.a)) * 0.09;

#ifndef PLAIN
// The shade under trees, broken by spots of sun.
c *= 1.0 + 0.30 * ground.a * uNight;
float spots = smoothstep(0.60, 0.72, texture2D(uNoise, p / 6.5 + vec2(uTime * 0.004, 0.0)).r);
c *= 1.0 + ground.a * (spots * 0.4 - 0.12) * (1.0 - uNight);

// Shadows of the clouds drift by.
float cloud = texture2D(uNoise, p / 95.0 + uTime * vec2(0.0022, 0.0009)).r * 0.65 + texture2D(uNoise, TURN * p / 47.0 + uTime * 0.0016).r * 0.35;
c *= 1.0 - 0.12 * smoothstep(0.52, 0.66, cloud) * (1.0 - uNight);

#endif
// Wet along the shore, and light dancing on the bed.
float under = ${WATER_Y.toFixed(2)} - vSpot.y;
c *= 1.0 - 0.2 * smoothstep(-0.13, -0.01, under + patchy * 0.06);
#ifndef PLAIN
if (under > 0.0) {
  float a = texture2D(uNoise, p / 7.0 + uTime * vec2(0.011, 0.007)).a, b = texture2D(uNoise, TURN * p / 5.6 - uTime * vec2(0.009, 0.012)).a;
  float web = pow(clamp(1.0 - min(a, b) * 2.2, 0.0, 1.0), 2.5);
  c *= 1.0 + 0.4 * web * smoothstep(0.02, 0.2, under) * (1.0 - uNight * 0.7);
}
#endif
// Eyes see less colour by moonlight.
float soil = open * (1.0 - snowy);
c = mix(c, dot(c, vec3(0.3, 0.6, 0.1)) * mix(vec3(0.80, 0.92, 1.12), vec3(0.78, 1.0, 0.92), soil), uMoon * uNight * (0.42 + 0.45 * soil));
diffuseColor.rgb = c;
`;

const NORMAL = /* glsl */ `
#ifdef PLAIN
vec2 tilt = vec2(0.0);
#else
vec2 tilt = transpose(TURN) * (texture2D(uBumps, TURN * p / 3.7).rg - 0.5) * bump;
tilt += vec2(0.392, 0.920) * cos(lines) * 0.2 * ripple;
#endif
// A low sun grazes flat ground; leaning toward it keeps the evening golden instead of dull.
normal = normalize(normal + mat3(viewMatrix) * (uSunDirection * 0.6 * (1.0 - uSunDirection.y) - vec3(tilt.x, 0.0, tilt.y)));
`;

const LIGHT = /* glsl */ `
#ifndef PLAIN
// Snow and sand glitter here and there as the camera moves.
float glitter = snowy + ripple * 0.35;
if (glitter > 0.02) {
  float seed = hash(floor(p * 11.0));
  vec2 off = fract(p * 11.0) - 0.5;
  vec3 toEye = normalize(cameraPosition - vSpot);
  float turn = fract(seed * 91.7 + dot(toEye, vec3(3.1, 2.3, 4.7)) * 2.0);
  float spark = step(0.86, seed) * smoothstep(0.88, 1.0, turn) * (1.0 - smoothstep(0.05, 0.3, length(off)));
  outgoingLight += spark * glitter * uSunLight * 0.35;
}
#endif
outgoingLight += lava;
#include <opaque_fragment>
`;

/** The ground itself: one mesh per 16×16 units, all painted by one shader. */
export class TerrainMesh {
  readonly root = new Group();
  private readonly material = new MeshLambertMaterial();

  constructor(field: HeightField, uniforms: GroundUniforms) {
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, {
        uTime: look.time, uSunDirection: air.uSunDirection, uSunLight: air.uSunLight, uNight: air.uNight, uMoon: air.uMoon,
        uLavaEdge: { value: new Color(LAVA.edge) }, uLavaCore: { value: new Color(LAVA.core) },
      });
      shader.vertexShader = VERTEX + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
      shader.fragmentShader = FRAGMENT + shader.fragmentShader
        .replace("#include <color_fragment>", PAINT)
        .replace("#include <normal_fragment_maps>", NORMAL)
        .replace("#include <opaque_fragment>", LIGHT);
    };
    this.material.customProgramCacheKey = () => "terrain";
    const whole = pieceIndex(PIECE, PIECE);
    for (let r0 = 0; r0 < ROWS - 1; r0 += PIECE) {
      for (let c0 = 0; c0 < COLS - 1; c0 += PIECE) {
        const across = Math.min(PIECE, COLS - 1 - c0), down = Math.min(PIECE, ROWS - 1 - r0);
        const geometry = piece(field.height, c0, r0, across, down);
        if (!geometry) continue;
        geometry.setIndex(across === PIECE && down === PIECE ? whole : pieceIndex(across, down));
        const mesh = new Mesh(geometry, this.material);
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        this.root.add(mesh);
      }
    }
  }

  setPlain(on: boolean): void {
    setPlain(this.material, on);
  }

  dispose(): void {
    for (const mesh of this.root.children) (mesh as Mesh).geometry.dispose();
    this.material.dispose();
  }
}

function pieceIndex(across: number, down: number): BufferAttribute {
  const index = new Uint16Array(across * down * 6), row = across + 1;
  let n = 0;
  for (let r = 0; r < down; r++) {
    for (let c = 0; c < across; c++) {
      const i = r * row + c;
      index.set([i, i + row, i + 1, i + 1, i + row, i + row + 1], n);
      n += 6;
    }
  }
  return new BufferAttribute(index, 1);
}

/** Vertices of one piece, on the height samples; undefined when all of it is too deep to be seen. */
function piece(height: Float32Array, c0: number, r0: number, across: number, down: number): BufferGeometry | undefined {
  const count = (across + 1) * (down + 1), position = new Float32Array(count * 3), normal = new Int8Array(count * 4);
  const read = (c: number, r: number) => height[Math.min(ROWS - 1, Math.max(0, r)) * COLS + Math.min(COLS - 1, Math.max(0, c))];
  let seen = false;
  for (let r = 0, i = 0; r <= down; r++) {
    for (let c = 0; c <= across; c++, i++) {
      const cc = c0 + c, rr = r0 + r, y = read(cc, rr);
      if (y > HIDDEN_BED) seen = true;
      position.set([toUnits(sampleAt(cc)), y, toUnits(sampleAt(rr))], i * 3);
      const nx = (read(cc - 1, rr) - read(cc + 1, rr)) / (2 * STEP), nz = (read(cc, rr - 1) - read(cc, rr + 1)) / (2 * STEP);
      const k = 127 / Math.hypot(nx, 1, nz);
      normal.set([nx * k, k, nz * k], i * 4);
    }
  }
  if (!seen) return undefined;
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("normal", new BufferAttribute(normal, 4, true));
  geometry.computeBoundingSphere();
  return geometry;
}
