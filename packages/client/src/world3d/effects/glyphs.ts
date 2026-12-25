import { Color, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, AddEquation } from "three";
import { air } from "../atmosphere.ts";
import { toUnits } from "../coords.ts";
import { upload } from "./marks.ts";

/** Little painted shapes that always face the camera. */
export const GLYPH = { glow: 0, bead: 1, puff: 2, leaf: 3, petal: 4, flake: 5, cross: 6, chunk: 7, star: 8, shard: 9, bubble: 10, flame: 11, spike: 12 } as const;
export type Glyph = keyof typeof GLYPH;
/** Not a glyph: a line between two points. */
const LINE = 13;
const CAPACITY = 1400;

const VERTEX = /* glsl */ `
attribute vec4 aFrom;
attribute vec4 aTo;
attribute vec4 aColor;
attribute vec2 aMore;
varying vec2 vAt;
varying vec4 vColor;
varying vec3 vKind;
void main() {
  vColor = aColor;
  float size = aFrom.w * 0.5;
  vec4 a = viewMatrix * vec4(aFrom.xyz, 1.0);
  vec2 corner = position.xy * 2.0;
  if (aTo.w > 12.5) {
    vec4 b = viewMatrix * vec4(aTo.xyz, 1.0);
    vec2 way = b.xy - a.xy;
    float far = length(way);
    way = far > 1e-5 ? way / far : vec2(1.0, 0.0);
    // vAt.x runs from -1 (before the start) past the end by the same, in half widths.
    vAt = vec2(corner.x > 0.0 ? far / size + 1.0 : -1.0, corner.y);
    vKind = vec3(aTo.w, aMore.y, far / size);
    a = corner.x > 0.0 ? b : a;
    a.xy += (way * corner.x + vec2(-way.y, way.x) * corner.y) * size;
  } else {
    float c = cos(aMore.x), s = sin(aMore.x);
    vAt = corner;
    vKind = vec3(aTo.w, aMore.y, 0.0);
    a.xy += mat2(c, s, -s, c) * corner * size;
    // Toward the camera, so that the ground does not cut through its lower half.
    a.z += min(size, 0.4);
  }
  gl_Position = projectionMatrix * a;
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec4 vColor;
varying vec3 vKind;
uniform float uNight;
float cut(float d) { float w = max(fwidth(d), 1e-3); return 1.0 - smoothstep(-w, w, d); }
void main() {
  vec2 p = vAt;
  float kind = vKind.x, a = 0.0;
  vec3 c = vColor.rgb;
  if (kind > 12.5) {
    a = cut(length(vec2(p.x - clamp(p.x, 0.0, vKind.z), p.y)) - 0.92);
  } else if (kind < 0.5) {
    float k = max(0.0, 1.0 - dot(p, p));
    a = k * k;
  } else if (kind < 1.5) {
    a = cut(length(p) - 0.9);
    c = mix(c * 0.86, c, (1.0 - smoothstep(0.3, 0.9, length(p - vec2(-0.15, 0.2)))));
    c = mix(c, vec3(1.0), 0.6 * cut(length(p - vec2(-0.3, 0.34)) - 0.24));
  } else if (kind < 2.5) {
    // A lumpy little cloud, lit from above.
    float d = min(min(length(p - vec2(0.0, 0.12)) - 0.62, length(p - vec2(-0.42, -0.14)) - 0.42), min(length(p - vec2(0.44, -0.1)) - 0.40, length(p - vec2(0.05, -0.32)) - 0.45));
    a = 1.0 - smoothstep(-0.22, 0.06, d);
    c *= mix(0.80, 1.05, smoothstep(-0.5, 0.5, p.y));
  } else if (kind < 3.5) {
    float w = 0.42 * (1.0 - p.x * p.x);
    a = cut((abs(p.y) - w) * 0.8);
    c *= 1.0 - 0.28 * cut(abs(p.y) - 0.05) + 0.12 * step(0.0, p.y);
  } else if (kind < 4.5) {
    a = cut(length(p * vec2(1.7, 1.0) + vec2(0.0, 0.0)) - 0.92 - 0.1 * p.y);
    c = mix(c, vec3(1.0), 0.4 * smoothstep(-0.2, 0.9, p.y));
  } else if (kind < 5.5) {
    float ang = mod(atan(p.y, p.x) + 0.5236, 1.0472) - 0.5236, r = length(p);
    vec2 q = r * vec2(cos(ang), abs(sin(ang)));
    float d = min(q.y - 0.09, length(q - vec2(clamp(q.x, 0.55, 0.78), (q.x - 0.45) * 0.8)) - 0.08);
    a = cut(max(d, r - 0.95));
  } else if (kind < 6.5) {
    vec2 q = abs(p);
    a = cut(min(max(q.x - 0.9, q.y - 0.3), max(q.y - 0.9, q.x - 0.3)));
  } else if (kind < 7.5) {
    // A pebble with a lit top and a dark side.
    float ang = atan(p.y, p.x), r = 0.78 + 0.08 * sin(ang * 3.0 + 1.0) + 0.05 * sin(ang * 5.0);
    a = cut(length(p) - r);
    c *= p.y > 0.12 + p.x * 0.35 ? 1.18 : p.x > 0.25 ? 0.7 : 0.9;
  } else if (kind < 8.5) {
    float ang = mod(atan(p.y, p.x), 0.7854) - 0.3927, big = step(0.7854, mod(atan(p.y, p.x), 1.5708)), r = length(p);
    a = cut(abs(sin(ang)) * r - 0.13 * (1.0 - r / mix(0.98, 0.62, big))) * step(r, 0.98);
    a = max(a, cut(r - 0.24));
  } else if (kind < 9.5) {
    a = cut(abs(p.x) + abs(p.y) * 2.3 - 0.95);
    c = mix(c, vec3(1.0), p.y > 0.0 ? 0.55 : 0.1);
  } else if (kind < 10.5) {
    float r = length(p);
    a = cut(r - 0.94) * (0.16 + 0.75 * smoothstep(0.7, 0.93, r));
    float shine = cut(length((p - vec2(-0.36, 0.42)) * vec2(1.0, 1.5)) - 0.2);
    c = mix(c, vec3(1.0), shine);
    a = max(a, shine * 0.9);
  } else if (kind > 11.5) {
    // A tooth of rock, one side in the shade.
    a = cut(max(-p.y - 0.95, (abs(p.x) - 0.24 * (0.95 - p.y)) * 0.95));
    c *= p.x > 0.06 - 0.05 * p.y ? 0.72 : 1.05;
  } else {
    // A flame: round below, licking to a point above.
    float w = 0.62 * sqrt(max(0.0, 1.0 - pow(max(0.0, -p.y - 0.1) / 0.85, 2.0))) * (1.0 - smoothstep(-0.2, 1.0, p.y));
    a = cut(abs(p.x + 0.12 * p.y * p.y) - w) * step(-0.95, p.y);
    c = mix(c, vec3(1.0, 0.9, 0.45), (1.0 - smoothstep(-0.18, 0.0, abs(p.x) - w * 0.62 + smoothstep(-0.1, 0.5, p.y))));
  }
  a *= vColor.a;
  if (a < 0.004) discard;
  // Things that give no light of their own are darker at night.
  c *= mix(1.0 - 0.5 * uNight, 1.0, vKind.y);
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
  // Light adds to what is behind it; the rest covers it.
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - 0.8 * vKind.y));
}
`;

/**
 * Everything small in the air, in one draw call: motes, leaves, sparks, puffs, lines of light. Drawn anew every frame
 * between `begin` and `end`. Places are world px; `h` is the height above the zero level (px), the ground's included.
 */
export class Glyphs {
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly from = attribute(4);
  private readonly to = attribute(4);
  private readonly color = attribute(4);
  private readonly more = attribute(2);
  private readonly tint = new Color();
  private count = 0;

  constructor() {
    const geometry = new PlaneGeometry(1, 1);
    for (const [name, a] of [["aFrom", this.from], ["aTo", this.to], ["aColor", this.color], ["aMore", this.more]] as const) geometry.setAttribute(name, a);
    this.mesh = new InstancedMesh(geometry, new ShaderMaterial({
      uniforms: { uNight: air.uNight }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, toneMapped: false, fog: false,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }), CAPACITY);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.count = 0;
  }

  begin(): void {
    this.count = 0;
  }

  /** `size` is the full width (px); `light` (0..1) how much it shines by itself. */
  draw(glyph: Glyph, x: number, y: number, h: number, size: number, color: number, alpha = 1, light = 0, turn = 0): void {
    if (this.count >= CAPACITY || alpha <= 0 || size <= 0) return;
    const i = this.count++;
    this.from.setXYZW(i, toUnits(x), toUnits(h), toUnits(y), toUnits(size));
    this.to.setW(i, GLYPH[glyph]);
    this.paint(i, color, alpha, light, turn);
  }

  /** A line with round ends, `width` px thick. */
  line(x0: number, y0: number, h0: number, x1: number, y1: number, h1: number, width: number, color: number, alpha = 1, light = 1): void {
    if (this.count >= CAPACITY || alpha <= 0 || width <= 0) return;
    const i = this.count++;
    this.from.setXYZW(i, toUnits(x0), toUnits(h0), toUnits(y0), toUnits(width));
    this.to.setXYZW(i, toUnits(x1), toUnits(h1), toUnits(y1), LINE);
    this.paint(i, color, alpha, light, 0);
  }

  private paint(i: number, color: number, alpha: number, light: number, turn: number): void {
    const { tint } = this;
    tint.setHex(color);
    this.color.setXYZW(i, tint.r, tint.g, tint.b, alpha);
    this.more.setXY(i, turn, light);
  }

  end(): void {
    this.mesh.count = this.count;
    if (this.count) for (const a of [this.from, this.to, this.color, this.more]) upload(a, this.count);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

const attribute = (size: number) => new InstancedBufferAttribute(new Float32Array(CAPACITY * size), size).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
