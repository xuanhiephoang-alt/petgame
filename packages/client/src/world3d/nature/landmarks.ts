import { BufferAttribute, CylinderGeometry, LatheGeometry, Color, Mesh, Vector2, type BufferGeometry, type Material } from "three";
import type { Vec2, WorldLayout } from "@petgame/shared";
import type { LanternSpot } from "../../view/types.ts";
import { ball, clay, type Lump } from "../actors/clayShapes.ts";
import { air } from "../atmosphere.ts";
import { UNIT, toUnits } from "../coords.ts";
import type { Fx } from "../effects/fx.ts";
import { clayMaterial, glowMaterial, setFade } from "../look/index.ts";
import { easeVeil, inTheWay, type Column, type Sight } from "./occlusion.ts";

/** The cone: its height (units), and how wide its mouth and foot are as shares of the blocked circle. */
const CONE = { height: 5.6, mouth: 0.34, foot: 1.24 };
const PUFFS = 7;

/** The two places the world is known by: the campfire where everyone starts, and the smoking volcano. Simple shapes until D2c and D4. */
export class Landmarks {
  /** Their night lights. */
  readonly lanterns: LanternSpot[];
  private readonly clay: Material = clayMaterial({ key: "camp" });
  private readonly rock: Material = clayMaterial({ key: "cone", fade: "uniform" });
  private readonly lava: Material = glowMaterial({ key: "lava", strength: 1.3 });
  private readonly meshes: Mesh[];
  private readonly cone: Column;
  private readonly fire: Vec2;
  private readonly mouth: Vec2 & { h: number };
  private solid = 1;

  constructor(private readonly fx: Fx, layout: WorldLayout) {
    const { campfire, volcano } = layout, r = toUnits(volcano.r);
    this.fire = campfire;
    const hearth = new Mesh(clay(hearthLumps()), this.clay), cone = new Mesh(coneShape(r), this.rock);
    const pool = new Mesh(clay([{ shape: new CylinderGeometry(r * CONE.mouth * 0.95, r * CONE.mouth * 0.95, 0.05, 24), color: "#ff8a2a", low: "#ff5a1a" }]), this.lava);
    this.stand(hearth, campfire, 0);
    this.stand(cone, volcano, -0.5);
    this.stand(pool, volcano, CONE.height - 1.05);
    this.meshes = [hearth, cone, pool];
    for (const mesh of [hearth, cone]) mesh.castShadow = mesh.receiveShadow = true;
    const foot = cone.position.y;
    this.cone = { x: cone.position.x, z: cone.position.z, bottom: foot, top: foot + CONE.height, radius: r * 0.85 };
    this.mouth = { x: volcano.x, y: volcano.y, h: (foot + CONE.height) * UNIT };
    this.lanterns = [
      { x: campfire.x, y: campfire.y, lift: 24, radius: 210, color: 0xff9a40, strength: 1 },
      { x: volcano.x, y: volcano.y + volcano.r, lift: 60, radius: volcano.r * 2.4, color: 0xff6a2a, strength: 0.9 },
    ];
  }

  private stand(mesh: Mesh, at: Vec2, lift: number): void {
    mesh.position.set(toUnits(at.x), toUnits(this.fx.ground(at.x, at.y)) + lift, toUnits(at.y));
    this.fx.scene.add(mesh);
  }

  /** `t` in seconds; `focus`: the player (px). */
  update(t: number, focus: Vec2, sight: Sight, dt: number): void {
    const { fx, fire, mouth } = this, night = air.uNight.value;
    this.lanterns[0].strength = 1 + Math.sin(t * 13) * 0.05 + Math.sin(t * 29) * 0.03;
    if (Math.hypot(fire.x - focus.x, fire.y - focus.y) < 1500) {
      const h = fx.ground(fire.x, fire.y);
      fx.marks.blob(fire.x, fire.y, 26, 0x10182a, 0.4);
      fx.glyphs.draw("glow", fire.x, fire.y, h + 20, 96 + 6 * Math.sin(t * 11), 0xff8a30, 0.2 + 0.35 * night, 1);
      for (let i = 0; i < 5; i++) {
        const k = (t * 1.5 + i / 5) % 1, sway = Math.sin(t * 5 + i * 2.1) * 3;
        fx.glyphs.draw("flame", fire.x + sway + ((i % 3) - 1) * 4 * (1 - k), fire.y + 2, h + 13 + k * 17, 26 * (1 - k * 0.7), i % 2 ? 0xff9a2e : 0xf25a1a, 0.95 * (1 - k * k), 0.35, sway * 0.03);
      }
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.45 + i / 3) % 1;
        fx.glyphs.draw("bead", fire.x + Math.sin(i * 9 + t * 2) * 9 * k, fire.y, h + 20 + k * 62, 3.4 * (1 - k), 0xffc26a, 1 - k, 1);
      }
    }
    if (Math.hypot(mouth.x - focus.x, mouth.y - focus.y) < 2200) {
      for (let i = 0; i < PUFFS; i++) {
        const k = (t / 7 + i / PUFFS) % 1;
        fx.glyphs.draw("puff", mouth.x + k * 60 + Math.sin(t * 0.7 + i * 1.9) * 9, mouth.y, mouth.h + k * 130, 52 + k * 110, 0x8f8680, Math.sin(Math.PI * Math.sqrt(k)) * 0.62, 0.15 * (1 - k), i * 1.3 + t * 0.12);
      }
      fx.glyphs.draw("glow", mouth.x, mouth.y, mouth.h, 230, 0xff6a2a, 0.28 + 0.4 * night, 1);
    }
    this.solid = easeVeil(this.solid, inTheWay(this.cone, sight), dt);
    setFade(this.rock, this.solid);
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    for (const m of [this.clay, this.rock, this.lava]) m.dispose();
  }
}

function hearthLumps(): Lump[] {
  const lumps: Lump[] = [{ shape: ball(14), color: "#3a2c28", at: [0, 0.02, 0], size: [0.9, 0.12, 0.9] }];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, big = 0.24 + ((i * 5) % 4) * 0.025;
    lumps.push({ shape: ball(10), color: i % 2 ? "#a3a9ad" : "#8f959c", at: [Math.cos(a) * 0.5, 0.07, Math.sin(a) * 0.5], size: [big, 0.2, big * 0.85], turn: [0, -a, 0] });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    lumps.push({ shape: new CylinderGeometry(0.055, 0.07, 0.62, 8), color: i % 2 ? "#7a5231" : "#8f6138", at: [Math.cos(a) * 0.15, 0.24, Math.sin(a) * 0.15], turn: [Math.sin(a) * 0.62, 0, -Math.cos(a) * -0.62] });
  }
  return lumps;
}

/** A lathe with ridges running down it, dark at the foot and glowing cracks near the mouth. */
function coneShape(r: number): BufferGeometry {
  const { height, mouth, foot } = CONE, outline: Vector2[] = [new Vector2(0.001, height - 1.1), new Vector2(r * mouth * 0.9, height - 1.1), new Vector2(r * mouth * 0.86, height - 0.25)];
  for (let i = 0; i <= 12; i++) {
    const k = i / 12;
    outline.push(new Vector2(r * (mouth + (foot - mouth) * (0.45 * k + 0.55 * k * k)), height * (1 - k)));
  }
  const g = new LatheGeometry(outline.reverse(), 56), p = g.attributes.position, color = new Float32Array(p.count * 3);
  const dark = new Color("#4a403d"), mid = new Color("#7a6a62"), hot = new Color("#ff7a2a"), c = new Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = y / height;
    const ridge = Math.sin(a * 7 + k * 2.4) * 0.5 + Math.sin(a * 13 - k * 5) * 0.3 + Math.sin(a * 3 + 1) * 0.4, out = 1 + ridge * 0.07 * (1 - k * 0.6);
    p.setXYZ(i, x * out, y + (k > 0.9 ? ridge * 0.16 : 0), z * out);
    c.copy(dark).lerp(mid, Math.min(1, Math.max(0, 0.45 + ridge * 0.35 + k * 0.25)));
    if (k > 0.55 && ridge < -0.75) c.lerp(hot, 0.75 * (k - 0.55) / 0.45);
    color.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}
