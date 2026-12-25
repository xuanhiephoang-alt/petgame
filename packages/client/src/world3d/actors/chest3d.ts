import { CylinderGeometry, Mesh, OctahedronGeometry, Vector3, type BufferGeometry, type Material } from "three";
import type { Vec2 } from "@petgame/shared";
import type { ChestView } from "../../view/types.ts";
import { toUnits } from "../coords.ts";
import type { Fx } from "../effects/fx.ts";
import { clayMaterial, glowMaterial } from "../look/index.ts";
import { clay, softBox } from "./clayShapes.ts";

/** How high the gem hovers over a closed chest, and how far it bobs (px). */
const GEM = 38, BOB = 3;

/** All chests share one shape; the world drops it with `disposeChests`. */
let shared: { chest: BufferGeometry; gem: BufferGeometry; wood: Material; glow: Material } | undefined;

function parts() {
  if (shared) return shared;
  const chest = clay([
    { shape: softBox(0.92, 0.42, 0.6, 0.06), color: "#a8743f", at: [0, 0.21, 0] },
    // Half a barrel for the lid.
    { shape: new CylinderGeometry(0.3, 0.3, 0.92, 24), color: "#bb8449", at: [0, 0.42, 0], turn: [0, 0, Math.PI / 2], size: [0.9, 1, 1] },
    { shape: softBox(0.96, 0.07, 0.64, 0.03), color: "#7a5231", at: [0, 0.42, 0] },
    ...[-0.29, 0.29].flatMap((x) => [
      { shape: softBox(0.11, 0.42, 0.65, 0.03), color: "#f0c04a", at: [x, 0.21, 0] as const },
      { shape: new CylinderGeometry(0.325, 0.325, 0.11, 24), color: "#f0c04a", at: [x, 0.42, 0] as const, turn: [0, 0, Math.PI / 2] as const, size: [0.9, 1, 1] as const },
    ]),
    { shape: softBox(0.2, 0.22, 0.09, 0.035), color: "#ffd86b", at: [0, 0.4, 0.31] },
    { shape: softBox(0.05, 0.09, 0.04, 0.015), color: "#5a3a0a", low: "#5a3a0a", at: [0, 0.39, 0.345] },
  ]);
  // Cut like a jewel: every face its own shade, so it reads without light.
  const cut = new OctahedronGeometry(0.2, 0), gem = clay([{ shape: cut, color: "#ffffff", size: [0.85, 1.25, 0.85] }]);
  const p = gem.attributes.position, c = gem.attributes.color, mid = new Vector3(), v = new Vector3();
  for (let i = 0; i < p.count; i += 3) {
    mid.set(0, 0, 0);
    for (let j = 0; j < 3; j++) mid.add(v.fromBufferAttribute(p, i + j));
    const lit = 0.62 + (mid.y > 0 ? 0.3 : 0) + (mid.x < 0 ? 0.12 : 0);
    for (let j = 0; j < 3; j++) c.setXYZ(i + j, 0.12 * lit, 0.78 * lit, lit);
  }
  return (shared = { chest, gem, wood: clayMaterial({ key: "chest" }), glow: glowMaterial({ key: "gem", strength: 1.15 }) });
}

/** A treasure chest with a gem shining over it. */
export class Chest3d implements ChestView {
  readonly body: Mesh;
  readonly gem: Mesh;
  private readonly x: number;
  private readonly y: number;

  constructor(private readonly fx: Fx, at: Vec2, private readonly onDestroy?: () => void) {
    const { chest, gem, wood, glow } = parts(), h = fx.ground(at.x, at.y);
    this.x = at.x;
    this.y = at.y;
    this.body = new Mesh(chest, wood);
    this.body.castShadow = this.body.receiveShadow = true;
    this.gem = new Mesh(gem, glow);
    this.body.position.set(toUnits(at.x), toUnits(h), toUnits(at.y));
    this.gem.position.copy(this.body.position);
    fx.scene.add(this.body, this.gem);
  }

  update(t: number): void {
    const { fx, x, y } = this, lift = GEM + BOB * Math.sin(t * 2.5 + x);
    this.gem.position.y = this.body.position.y + toUnits(lift);
    this.gem.rotation.y = t * 1.4 + x;
    if (!this.body.visible) return;
    fx.marks.blob(x, y, 21, 0x10182a, 0.45);
    if (this.gem.visible) fx.glyphs.draw("glow", x, y, fx.ground(x, y) + lift, 40, 0x7cf3ff, 0.42 + 0.1 * Math.sin(t * 3), 1);
  }

  destroy(): void {
    this.body.removeFromParent();
    this.gem.removeFromParent();
    this.onDestroy?.();
  }
}

export function disposeChests(): void {
  if (!shared) return;
  for (const thing of Object.values(shared)) thing.dispose();
  shared = undefined;
}
