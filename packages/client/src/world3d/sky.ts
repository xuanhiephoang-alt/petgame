import { BackSide, Mesh, ShaderMaterial, SphereGeometry, type IUniform } from "three";
import { air } from "./atmosphere.ts";
import { setPlain } from "./groundTextures.ts";
import { look } from "./look/index.ts";

const VERTEX = /* glsl */ `
varying vec3 vWay;
void main() {
  vWay = position;
  vec4 at = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = at.xyww; // as far as anything can be
}
`;

const FRAGMENT = /* glsl */ `
#define LIFT 5.0
varying vec3 vWay;
uniform float uTime;
uniform vec3 uSunDirection;
uniform vec3 uSunLight;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uHaze;
uniform float uNight;
uniform float uMoon;
uniform float uFar;
uniform sampler2D uNoise;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

/** Round points of light scattered over the dome, twinkling. */
float stars(vec3 eye) {
  vec2 p = vec2(atan(eye.x, eye.z), eye.y) * 42.0, cell = floor(p);
  float seed = hash(cell);
  if (seed < 0.7) return 0.0;
  vec2 spot = vec2(hash(cell + 3.7), hash(cell + 9.1)) * 0.6 + 0.2;
  float size = 0.03 + 0.07 * fract(seed * 57.0) * fract(seed * 57.0);
  float twinkle = 0.65 + 0.35 * sin(uTime * (1.0 + 3.0 * fract(seed * 31.0)) + seed * 40.0);
  return (1.0 - smoothstep(size * 0.2, size, length(fract(p) - spot))) * twinkle;
}

/** Heaps of cloud on a flat ceiling: how thick, before cutting. */
float heap(vec2 p) {
#ifdef PLAIN
  return texture2D(uNoise, p).r;
#else
  return texture2D(uNoise, p).r * 0.62 + texture2D(uNoise, p * 2.7 + 0.31).r * 0.26 + texture2D(uNoise, p * 7.3 + 0.7).r * 0.12;
#endif
}

void main() {
  // The camera never tips up past a few degrees above the horizon, so the whole sky is drawn down there: heights count
  // LIFT times for the colours and clouds, and the sun and the moon stand low over the land.
  // The land ends in haze well before the true horizon, that much lower on the screen: the sky begins there.
  vec3 eye = normalize(vWay);
  eye = normalize(eye + vec3(0.0, cameraPosition.y / uFar, 0.0));
  vec3 way = normalize(eye * vec3(1.0, LIFT, 1.0));
  vec3 disc3 = normalize(uSunDirection * vec3(1.0, 0.28 / LIFT, 1.0));
  float up = way.y;
  vec3 sky = mix(uHorizon, uZenith, 1.0 - pow(1.0 - clamp(up, 0.0, 1.0), 2.4));
  float toSun = max(dot(eye, disc3), 0.0);
  vec3 sunTint = uSunLight / max(0.001, max(uSunLight.r, max(uSunLight.g, uSunLight.b)));
  float shine = clamp(length(uSunLight) * 0.4, 0.0, 1.0), day = (1.0 - uMoon) * shine;
  // The side of the sun is warmer, most of all when it is low.
  sky = mix(sky, sunTint, day * (pow(toSun, 9.0) * 0.30 + pow(toSun, 140.0) * 0.45));

  float night = uNight * uNight * smoothstep(0.03, 0.2, up);
  sky += stars(eye) * night * vec3(0.95, 0.97, 1.0);

  // A shooting star now and then.
  float slot = floor(uTime / 9.0), life = fract(uTime / 9.0) * 9.0;
  vec2 dome = vec2(atan(eye.x, eye.z), eye.y), from = vec2((hash(vec2(slot, 1.0)) - 0.5) * 5.0, 0.10 + 0.08 * hash(vec2(slot, 2.0)));
  vec2 dir = normalize(vec2(hash(vec2(slot, 3.0)) - 0.5, -0.2)), rel = dome - from - dir * life * 0.4;
  float along = dot(rel, -dir), off = length(rel + dir * along);
  sky += night * step(life, 0.8) * (1.0 - smoothstep(0.0, 0.0025, off)) * (1.0 - smoothstep(0.0, 0.12, along)) * step(0.0, along);

  vec3 side = normalize(cross(disc3, vec3(0.0, 1.0, 0.0))), top = cross(side, disc3);
  vec2 disc = vec2(dot(eye, side), dot(eye, top)) * step(0.0, dot(eye, disc3)) + step(dot(eye, disc3), 0.0);
  sky = mix(sky, mix(sunTint, vec3(1.0), 0.65), (1.0 - smoothstep(0.033, 0.036, length(disc))) * (1.0 - uMoon) * smoothstep(0.0, 0.15, shine));
  float moon = (1.0 - smoothstep(0.0275, 0.030, length(disc))) * smoothstep(0.0245, 0.028, length(disc - vec2(0.013, 0.008)));
  sky += uMoon * min(1.0, shine * 2.2) * (moon * vec3(1.0, 0.97, 0.86) + pow(toSun, 220.0) * 0.14 * vec3(0.6, 0.75, 1.0));

  // Two layers of cloud, lit from the sun's side, drifting at their own pace.
  if (up > 0.01) {
    vec2 plane = way.xz / (up + 0.2);
    vec3 lit = mix(mix(vec3(1.0), sunTint, 0.6), uHorizon * 1.5, uNight), shade = mix(uHorizon, uZenith, 0.4);
    float fade = smoothstep(0.02, 0.10, up);
    float high = smoothstep(0.50, 0.72, heap(plane * vec2(0.05, 0.13) + uTime * vec2(0.0006, 0.0003)));
    sky = mix(sky, lit, high * 0.4 * fade * (1.0 - 0.7 * uNight));
    vec2 q = plane * 0.085 + uTime * vec2(0.0011, 0.0004) + 0.37;
    float thick = heap(q), cover = smoothstep(0.54, 0.585, thick);
    // Thin rims are bright, thick bottoms shaded, and the side toward the sun is lit.
    float bright = clamp((thick - heap(q + uSunDirection.xz * 0.02)) * 4.0 + 1.0 - smoothstep(0.56, 0.74, thick) * 0.6, 0.0, 1.0);
    sky = mix(sky, mix(shade, lit, bright), cover * 0.94 * fade);
  }
  // Down at the edge of the world it is the colour of the haze, so far land melts into it.
  sky = mix(uHaze, sky, smoothstep(-0.02, 0.09, up));
  // One step of noise hides the bands of an 8-bit screen.
  sky += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(sky, 1.0);
  #include <colorspace_fragment>
}
`;

/** The dome of the sky, drawn behind everything and only where nothing else was. */
export class SkyDome {
  readonly root: Mesh<SphereGeometry, ShaderMaterial>;

  constructor(noise: IUniform) {
    const material = new ShaderMaterial({
      uniforms: { ...air, uTime: look.time, uNoise: noise }, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: BackSide, depthWrite: false, toneMapped: false, fog: false,
    });
    this.root = new Mesh(new SphereGeometry(1, 24, 12), material);
    this.root.frustumCulled = false;
    this.root.matrixAutoUpdate = false;
    // After the solid ground, before the water.
    this.root.renderOrder = 0.5;
  }

  setPlain(on: boolean): void {
    setPlain(this.root.material, on);
  }

  dispose(): void {
    this.root.geometry.dispose();
    this.root.material.dispose();
  }
}
