import { CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, Group, Mesh, PlaneGeometry, type Material } from "three";
import type { Vec2 } from "@petgame/shared";
import type { CampView } from "../../view/types.ts";
import { air } from "../atmosphere.ts";
import { UNIT, toUnits } from "../coords.ts";
import type { Fx } from "../effects/fx.ts";
import { clayMaterial } from "../look/index.ts";
import { ball, clay, softBox, type Lump } from "./clayShapes.ts";

const WOOD = "#a8743f", DARK = "#7a5231", STONE = "#a3a9ad", CANVAS = "#fff2d8", LAMP = "#ffd777";
/** Radius of the trodden floor (px). */
const FLOOR = 68;
/** Where the lantern hangs (units from the middle). */
const LANTERN = { x: 1.62, y: 1.18, z: -0.35 };

/** A camp in its owner's colour: tent, crate and flag; from level 2 a fence and a lantern, at level 3 a lookout. Simple until stage D4. */
export class Camp3d implements CampView {
  private readonly node = new Group();
  private readonly flag: Mesh;
  private readonly cloth: Float32Array;
  private readonly material: Material = clayMaterial({ key: "camp" });
  private readonly at: Vec2;
  private readonly floor = new Color();
  private readonly dark = new Color(0x4b4660);

  constructor(private readonly fx: Fx, at: Vec2, color: number, private readonly level: number, private readonly onDestroy?: () => void) {
    this.at = { x: at.x, y: at.y };
    const body = new Mesh(clay(campLumps(color, level)), this.material);
    body.castShadow = body.receiveShadow = true;
    const cloth = new PlaneGeometry(0.85, 0.52, 10, 4);
    cloth.translate(0.425, 0, 0);
    this.flag = new Mesh(clay([{ shape: cloth, color, low: color }]), this.material);
    this.flag.position.set(-1.5, 2.05, 0);
    this.flag.castShadow = true;
    this.cloth = (this.flag.geometry.attributes.position.array as Float32Array).slice();
    this.node.add(body, this.flag);
    fx.scene.add(this.node);
    this.place(at);
  }

  place(at: Vec2): void {
    this.at.x = at.x;
    this.at.y = at.y;
    this.node.position.set(toUnits(at.x), toUnits(this.fx.ground(at.x, at.y)), toUnits(at.y));
  }

  /** Waves the flag and paints the floor; `t` in seconds. */
  update(t: number): void {
    const p = this.flag.geometry.attributes.position, { cloth } = this;
    for (let i = 0; i < p.count; i++) p.setZ(i, cloth[i * 3 + 2] + Math.sin(cloth[i * 3] * 6 - t * 5) * 0.1 * cloth[i * 3]);
    p.needsUpdate = true;
    this.flag.rotation.y = Math.sin(t * 0.7) * 0.15;
    const { marks, glyphs } = this.fx, { x, y } = this.at;
    // Marks are not lit: the floor darkens with the night by itself.
    const night = air.uNight.value, floor = this.floor.setHex(0xc39a5c).lerp(this.dark, night * 0.9).getHex();
    marks.disc(x, y, FLOOR, floor, 0.86);
    marks.blob(x, y, FLOOR * 1.2, floor, 0.8);
    if (this.level >= 2) glyphs.draw("glow", x + LANTERN.x * UNIT, y + LANTERN.z * UNIT, this.fx.ground(x, y) + LANTERN.y * UNIT, 34 + 30 * night, 0xffc766, 0.25 + 0.65 * night, 1);
  }

  destroy(): void {
    this.node.removeFromParent();
    for (const child of this.node.children) (child as Mesh).geometry.dispose();
    this.material.dispose();
    this.onDestroy?.();
  }
}

function campLumps(color: number, level: number): Lump[] {
  const lumps: Lump[] = [
    // A tent like a soft bell, its door toward the camera.
    { shape: new ConeGeometry(1.05, 1.62, 28, 6), color, at: [0, 0.86, -0.25], size: [1, 1, 0.92] },
    { shape: new CylinderGeometry(1.06, 1.09, 0.13, 28), color: CANVAS, at: [0, 0.08, -0.25], size: [1, 1, 0.92] },
    { shape: ball(16), color: CANVAS, at: [0, 1.67, -0.25], size: [0.2, 0.22, 0.2] },
    { shape: ball(24), color: "#4a332b", low: "#2c1d1a", at: [0, 0.38, 0.45], size: [0.62, 1.02, 0.35], turn: [-0.55, 0, 0] },
    // The flag pole.
    { shape: new CylinderGeometry(0.045, 0.06, 2.4, 10), color: WOOD, at: [-1.5, 1.2, 0] },
    { shape: ball(12), color: "#ffd35c", at: [-1.5, 2.43, 0], size: 0.16 },
    // A crate and a rolled mat.
    { shape: softBox(0.52, 0.46, 0.5, 0.05), color: WOOD, at: [1.3, 0.23, 0.15], turn: [0, 0.35, 0] },
    { shape: softBox(0.56, 0.08, 0.54, 0.03), color: DARK, at: [1.3, 0.46, 0.15], turn: [0, 0.35, 0] },
    { shape: new CapsuleGeometry(0.12, 0.5, 4, 12), color: CANVAS, at: [1.25, 0.12, 0.72], turn: [0, 0.35, Math.PI / 2] },
  ];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2, r = FLOOR / UNIT, wide = 0.2 + ((i * 7) % 5) * 0.02;
    lumps.push({ shape: ball(10), color: STONE, at: [Math.cos(a) * r, 0.04, Math.sin(a) * r], size: [wide, 0.17, wide * 0.9], turn: [0, a, 0] });
  }
  if (level >= 2) {
    // Half a ring of stakes behind, and a lantern by the entrance.
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI + (i / 12) * Math.PI, x = Math.cos(a) * 1.85, z = Math.sin(a) * 1.85;
      lumps.push({ shape: new CapsuleGeometry(0.07, 0.6, 4, 8), color: i % 2 ? WOOD : "#b98450", at: [x, 0.34, z] });
      if (i < 12) lumps.push({ shape: softBox(0.5, 0.07, 0.05, 0.02), color: DARK, at: [Math.cos(a + 0.13) * 1.84, 0.44, Math.sin(a + 0.13) * 1.84], turn: [0, -a - 0.13 - Math.PI / 2, 0] });
    }
    lumps.push(
      { shape: new CylinderGeometry(0.04, 0.05, 1.1, 8), color: DARK, at: [1.62, 0.55, -0.35] },
      { shape: ball(16), color: LAMP, low: LAMP, at: [LANTERN.x, LANTERN.y, LANTERN.z], size: [0.26, 0.3, 0.26] },
      { shape: new ConeGeometry(0.2, 0.14, 14), color: DARK, at: [1.62, 1.37, -0.35] },
    );
  }
  if (level >= 3) {
    // A lookout behind the tent.
    const x = 1.15, z = -1.25;
    for (const [dx, dz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) lumps.push({ shape: new CylinderGeometry(0.055, 0.07, 2.1, 8), color: WOOD, at: [x + dx, 1.05, z + dz] });
    lumps.push(
      { shape: softBox(1.05, 0.12, 1.05, 0.04), color: "#b98450", at: [x, 1.62, z] },
      { shape: softBox(1.05, 0.08, 0.07, 0.03), color: DARK, at: [x, 1.98, z + 0.46] },
      { shape: new ConeGeometry(0.86, 0.66, 4, 4), color, at: [x, 2.44, z], turn: [0, Math.PI / 4, 0] },
      { shape: ball(12), color: "#ffd35c", at: [x, 2.8, z], size: 0.15 },
    );
  }
  return lumps;
}
