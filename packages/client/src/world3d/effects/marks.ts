import { Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, ShaderMaterial } from "three";
import { toUnits } from "../coords.ts";
import { GROUND_GLSL, type GroundUniforms } from "../groundTextures.ts";
import type { MarkShape } from "./markShapes.ts";

/** Most marks in one frame; the rest are left out. */
const CAPACITY = 160;
const KIND = { circle: 0, fan: 1, strip: 2, blob: 3, aim: 4 } as const;

const VERTEX = /* glsl */ `
attribute vec4 aPlace;
attribute vec4 aShape;
attribute vec4 aFill;
attribute vec4 aLine;
attribute vec3 aMore;
varying vec2 vAt;
varying vec4 vShape;
varying vec4 vFill;
varying vec4 vLine;
varying vec3 vMore;
${GROUND_GLSL}
void main() {
  // Some room around the outline: for its soft edge, or for the arrow heads of the aim ring.
  float room = aShape.y * (aShape.x > 3.5 ? 1.2 : 1.0) + 0.06;
  vAt = vec2(mix(-room, aShape.z + room, uv.x), mix(-room, room, uv.y));
  vShape = aShape;
  vFill = aFill;
  vLine = aLine;
  vMore = aMore;
  vec2 p = aPlace.xy + mat2(aPlace.z, aPlace.w, -aPlace.w, aPlace.z) * vAt;
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x, max(groundHeight(p), -0.12) + 0.035, p.y, 1.0);
  gl_Position.z -= 0.0008 * gl_Position.w;
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec4 vShape;
varying vec4 vFill;
varying vec4 vLine;
varying vec3 vMore;

// markDistance of markShapes.ts; "grown" is how much of the shape has filled in.
float outline(float grown) {
  vec2 p = vec2(vAt.x, abs(vAt.y));
  if (vShape.x > 1.5) return length(vec2(p.x - clamp(p.x, 0.0, vShape.z * grown), p.y)) - vShape.y;
  float radius = vShape.y * grown;
  if (vShape.x < 0.5) return length(p) - radius;
  vec2 edge = vec2(cos(vShape.w), sin(vShape.w));
  return max(length(p) - radius, length(p - edge * clamp(dot(p, edge), 0.0, radius)) * sign(p.y * edge.x - p.x * edge.y));
}

// Four arcs with an arrow head pointing inwards between them, for a radius of 1.
float aimRing(vec2 p) {
  float quarter = 1.5707963, a = atan(p.y, p.x), r = length(p);
  float off = abs(mod(a, quarter) - quarter * 0.5), reach = vShape.w;
  vec2 q = r * vec2(cos(off), sin(off)), tip = vec2(cos(reach), sin(reach));
  float arc = off < reach ? abs(r - 1.0) : length(q - tip);
  float b = mod(a + quarter * 0.5, quarter) - quarter * 0.5;
  vec2 h = r * vec2(cos(b), abs(sin(b)));
  // The head: from its tip at 0.79 to its base at 1.125, half as wide as 0.167.
  float head = max(h.x - 1.125, (h.y - (h.x - 0.79) * 0.5) * 0.89);
  return min(arc - 0.073, head);
}

void main() {
  vec4 c;
  if (vShape.x > 3.5) {
    float d = aimRing(vAt / vShape.y), soft = fwidth(d);
    float core = 1.0 - smoothstep(-soft, soft, d), rim = 1.0 - smoothstep(-soft, soft, d - 0.052);
    c = vec4(mix(vLine.rgb, vFill.rgb, core), max(core, rim * vLine.a) * vFill.a);
  } else if (vShape.x > 2.5) {
    float r = length(vAt) / vShape.y, k = max(0.0, 1.0 - r * r);
    c = vec4(vFill.rgb, vFill.a * k * k);
  } else {
    float d = outline(1.0), soft = max(fwidth(d), 1e-4);
    float inside = 1.0 - smoothstep(-soft, 0.0, d);
    // The line lies inside the outline: whoever stands clear of it is safe.
    float width = max(vMore.x, soft * 1.5);
    float line = vMore.x > 0.0 ? inside * smoothstep(-width - soft, -width, d) : 0.0;
    float grown = vMore.z > 0.0 ? (1.0 - smoothstep(-soft, 0.0, outline(vMore.y))) * inside * vMore.z : 0.0;
    float a = vFill.a * inside;
    a += grown * (1.0 - a);
    float over = line * vLine.a;
    float all = over + a * (1.0 - over);
    c = vec4(mix(vFill.rgb, vLine.rgb, over / max(all, 1e-4)), all);
  }
  if (c.a < 0.004) discard;
  gl_FragColor = c;
  #include <colorspace_fragment>
}
`;

/** Marks up to this radius (px) are drawn on a coarser grid. */
const SMALL = 48;

/** The marks drawn with one grid: `steps` squares a side, enough to follow the ground under the widest of them. */
class Layer {
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  readonly place = attribute(4);
  readonly shape = attribute(4);
  readonly fill = attribute(4);
  readonly line = attribute(4);
  readonly more = attribute(3);
  count = 0;

  constructor(steps: number, material: ShaderMaterial) {
    const geometry = new PlaneGeometry(1, 1, steps, steps);
    for (const [name, a] of [["aPlace", this.place], ["aShape", this.shape], ["aFill", this.fill], ["aLine", this.line], ["aMore", this.more]] as const) geometry.setAttribute(name, a);
    this.mesh = new InstancedMesh(geometry, material, CAPACITY);
    this.mesh.frustumCulled = false;
    // Over the water, too.
    this.mesh.renderOrder = 3;
    this.mesh.count = 0;
  }

  end(): void {
    this.mesh.count = this.count;
    if (this.count) for (const a of [this.place, this.shape, this.fill, this.line, this.more]) upload(a, this.count);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

/** Everything flat on the ground, in two draw calls: shadows, rings, danger zones, the aim ring. Drawn anew every frame between `begin` and `end`. */
export class GroundMarks {
  readonly root = new Group();
  private readonly small: Layer;
  private readonly wide: Layer;
  private readonly material: ShaderMaterial;
  private readonly tint = new Color();

  constructor(uniforms: GroundUniforms) {
    this.material = new ShaderMaterial({
      uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: 2,
    });
    // The wide ones first: shadows fall on them.
    this.wide = new Layer(24, this.material);
    this.small = new Layer(8, this.material);
    this.root.add(this.wide.mesh, this.small.mesh);
  }

  /** How many were drawn in the last frame. */
  get count(): number {
    return this.small.count + this.wide.count;
  }

  begin(): void {
    this.small.count = this.wide.count = 0;
  }

  /**
   * Fills a shape and draws a line just inside its edge (`width` px, 0 for none). `grown` (0..1) is how much of it
   * has filled in a second time, `grownAlpha` how strongly.
   */
  shapeOf(m: MarkShape, color: number, alpha: number, lineColor: number, lineAlpha: number, width: number, grown = 0, grownAlpha = 0): void {
    this.put(KIND[m.kind], m.x, m.y, m.radius, m.angle, m.length, m.half, color, alpha, lineColor, lineAlpha, width, grown, grownAlpha);
  }

  disc(x: number, y: number, radius: number, color: number, alpha: number): void {
    this.put(KIND.circle, x, y, radius, 0, 0, 0, color, alpha, color, 0, 0, 0, 0);
  }

  ring(x: number, y: number, radius: number, color: number, alpha: number, width: number, fill = 0): void {
    this.put(KIND.circle, x, y, radius, 0, 0, 0, color, fill, color, alpha, width, 0, 0);
  }

  /** Soft all the way out: a shadow, a glow. */
  blob(x: number, y: number, radius: number, color: number, alpha: number): void {
    this.put(KIND.blob, x, y, radius, 0, 0, 0, color, alpha, color, 0, 0, 0, 0);
  }

  /** The aim ring: four arcs of `arcHalf` (rad) to each side. */
  aim(x: number, y: number, radius: number, turn: number, arcHalf: number, color: number, alpha: number, rimColor: number, rimAlpha: number): void {
    this.put(KIND.aim, x, y, radius, turn, 0, arcHalf, color, alpha, rimColor, rimAlpha, 0, 0, 0);
  }

  private put(
    kind: number, x: number, y: number, radius: number, angle: number, length: number, half: number,
    color: number, alpha: number, lineColor: number, lineAlpha: number, width: number, grown: number, grownAlpha: number,
  ): void {
    const layer = radius + length <= SMALL ? this.small : this.wide, { tint } = this;
    if (layer.count >= CAPACITY || radius <= 0) return;
    const i = layer.count++;
    layer.place.setXYZW(i, toUnits(x), toUnits(y), Math.cos(angle), Math.sin(angle));
    layer.shape.setXYZW(i, kind, toUnits(radius), toUnits(length), half);
    tint.setHex(color);
    layer.fill.setXYZW(i, tint.r, tint.g, tint.b, alpha);
    tint.setHex(lineColor);
    layer.line.setXYZW(i, tint.r, tint.g, tint.b, lineAlpha);
    layer.more.setXYZ(i, toUnits(width), grown, grownAlpha);
  }

  end(): void {
    this.small.end();
    this.wide.end();
  }

  dispose(): void {
    this.root.removeFromParent();
    this.small.dispose();
    this.wide.dispose();
    this.material.dispose();
  }
}

const attribute = (size: number) => new InstancedBufferAttribute(new Float32Array(CAPACITY * size), size).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;

/** Sends only the instances in use. */
export function upload(a: InstancedBufferAttribute, count: number): void {
  a.clearUpdateRanges();
  a.addUpdateRange(0, count * a.itemSize);
  a.needsUpdate = true;
}
