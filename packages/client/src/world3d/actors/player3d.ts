import { CapsuleGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, Vector2, type BufferGeometry, type Material } from "three";
import { HAIR_COLORS, SKIN_TONES, type Look, type Vec2, type Worn } from "@petgame/shared";
import type { PlayerView } from "../../view/types.ts";
import { clayMaterial, setFade } from "../look/index.ts";
import { addFlash, addWarmth, makeFlash } from "../pals/flash.ts";
import { Actor3d, type ActorWorld } from "./actor3d.ts";
import { ball, clay, softBox, type Lump } from "./clayShapes.ts";

const HEIGHT = 56;
const GHOST = 0xbfe6ff;
const EYE = "#2b2230", BOOT = "#6b4a35", BELT = "#5c4030", PACK = "#a8743f", STRAP = "#7a5231", TROUSERS = "#4c5a75";
const HIP = 0.44, SHOULDER = 0.86;

/** An explorer of soft lumps in the owner's colour, with the hair and skin they chose; stage D4 brings the real one with its clothes. */
export class Player3d extends Actor3d implements PlayerView {
  readonly height = HEIGHT;
  weapon = "";
  atSea = false;
  protected readonly shadowRadius = 17;
  private readonly body = new Group();
  private readonly head: Mesh;
  private readonly trunk: Mesh;
  private readonly arms: [Mesh, Mesh];
  private readonly legs: [Mesh, Mesh];
  private readonly tool: Mesh;
  private readonly raft: Mesh;
  private readonly flash = makeFlash();
  private readonly material: Material;

  constructor(world: ActorWorld, at: Vec2, private readonly color: number, look: Look, worn: Worn, onDestroy?: () => void) {
    super(world, at, { base: 7, gain: 0.035 }, GHOST, onDestroy);
    this.material = clayMaterial({
      key: "person", fade: "uniform",
      extend: (shader) => {
        addWarmth(shader);
        addFlash(shader, this.flash);
      },
    });
    const part = (lumps: Lump[], x = 0, y = 0, z = 0) => {
      const mesh = new Mesh(clay(lumps), this.material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.set(x, y, z);
      return mesh;
    };
    const leg = (side: number) => part([
      { shape: new CapsuleGeometry(0.095, 0.16, 4, 12), color: TROUSERS, at: [0, -0.13, 0] },
      { shape: ball(16), color: BOOT, at: [0, -0.355, 0.04], size: [0.22, 0.17, 0.31] },
    ], side * 0.125, HIP, 0);
    this.legs = [leg(1), leg(-1)];
    const coat = [[0, 0], [0.24, 0], [0.285, 0.05], [0.27, 0.18], [0.225, 0.34], [0.185, 0.47], [0.1, 0.54], [0, 0.55]].map(([x, y]) => new Vector2(x, y));
    this.trunk = part([
      { shape: new LatheGeometry(coat, 24), color, at: [0, 0.37, 0], size: [1, 1, 0.86] },
      { shape: new CylinderGeometry(0.268, 0.276, 0.06, 24), color: BELT, at: [0, 0.53, 0], size: [1, 1, 0.87] },
      { shape: softBox(0.09, 0.08, 0.04, 0.018), color: "#e8c15a", at: [0, 0.53, 0.235] },
      { shape: softBox(0.36, 0.38, 0.2, 0.08), color: PACK, at: [0, 0.68, -0.26] },
      { shape: softBox(0.3, 0.13, 0.08, 0.035), color: STRAP, at: [0, 0.59, -0.37] },
      { shape: new CapsuleGeometry(0.075, 0.34, 4, 12), color: "#e9ddc5", at: [0, 0.92, -0.26], turn: [0, 0, Math.PI / 2] },
      { shape: new CylinderGeometry(0.15, 0.19, 0.08, 20), color: "#fff2d8", at: [0, 0.88, 0.01] },
    ]);
    this.arms = [this.arm(part, 1, look), this.arm(part, -1, look)];
    this.head = part(headOf(look), 0, 0.93, 0);
    this.tool = part([
      { shape: new CapsuleGeometry(0.035, 0.5, 4, 10), color: "#8a5a34", at: [0, 0, 0.26], turn: [Math.PI / 2, 0, 0] },
      { shape: new CapsuleGeometry(0.07, 0.16, 4, 12), color: "#b98450", at: [0, 0, 0.52], turn: [Math.PI / 2, 0, 0] },
    ], 0, -0.32, 0.02);
    this.arms[1].add(this.tool);
    this.raft = part(raftLumps(), 0, 0.02, 0);
    this.raft.visible = false;
    this.body.add(this.trunk, this.head, ...this.arms, ...this.legs);
    this.node.add(this.body, this.raft);
    this.hold(worn);
  }

  private arm(part: (lumps: Lump[], x: number, y: number, z: number) => Mesh, side: number, look: Look): Mesh {
    const mesh = part(this.armLumps(look), side * 0.235, SHOULDER, 0);
    mesh.rotation.z = side * 0.3;
    return mesh;
  }

  private armLumps(look: Look): Lump[] {
    return [
      { shape: new CapsuleGeometry(0.078, 0.17, 4, 12), color: this.color, at: [0, -0.12, 0] },
      { shape: ball(14), color: skinOf(look), at: [0, -0.3, 0], size: 0.155 },
    ];
  }

  private hold(worn: Worn): void {
    this.weapon = worn.weapon;
    this.tool.visible = worn.weapon !== "";
  }

  dress(look: Look, worn: Worn): void {
    if (this.gone) return;
    renew(this.head, headOf(look));
    for (const arm of this.arms) renew(arm, this.armLumps(look));
    this.hold(worn);
  }

  protected pose(): void {
    const { motion, body, head, arms, legs, raft } = this, { time: t, action, actionT: k } = motion;
    const moving = motion.moving && !this.atSea, swing = moving ? Math.sin(motion.walk) : 0, hop = moving ? Math.abs(Math.cos(motion.walk)) : 0, pulse = Math.sin(Math.PI * k);
    raft.visible = this.atSea;
    // On the raft it rides the swell, a little above the water.
    this.node.position.y += this.atSea ? 0.05 + Math.sin(t * 2.1) * 0.03 : 0;
    raft.rotation.z = body.rotation.z = this.atSea ? Math.sin(t * 1.6) * 0.04 : swing * 0.035;
    const breath = Math.sin(t * 2.4) * 0.012;
    let lean = moving ? 0.1 : 0, y = hop * 0.055 + (this.atSea ? 0.1 : 0), squash = 1 + breath, right = -swing * 0.75, left = swing * 0.75;
    if (action === "attack") {
      right = -2.2 + 2.9 * Math.min(1, k * 1.7);
      lean += pulse * 0.22;
    } else if (action === "throw") {
      right = k < 0.4 ? (k / 0.4) * 1.1 : 1.1 - ((k - 0.4) / 0.6) * 3.4;
      lean += k < 0.4 ? -pulse * 0.12 : pulse * 0.2;
    } else if (action === "hurt") {
      lean -= pulse * 0.3;
      squash -= pulse * 0.1;
    } else if (action === "dash") {
      lean += pulse * 0.45;
      right = left = pulse * 1.2;
    } else if (action === "ko") {
      lean = -Math.min(1, k * 1.6) * 1.45;
      y += Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.35 + Math.min(1, k * 1.6) * 0.16;
    } else if (action === "vanish") squash = Math.max(0.01, 1 - k);
    else if (action === "pop") squash = 0.3 + 0.7 * Math.min(1, k * 1.4);
    const small = action === "vanish" || action === "pop" ? squash : 1 + (1 - squash) * 0.6;
    body.scale.set(small, squash, small);
    body.position.y = y;
    body.rotation.x = lean;
    head.rotation.set(-lean * 0.6 + Math.sin(t * 1.3) * 0.02, Math.max(-0.4, Math.min(0.4, motion.turning * 0.05)), -body.rotation.z * 0.8);
    arms[0].rotation.x = left;
    arms[1].rotation.x = right;
    legs[0].rotation.x = -swing * 0.7;
    legs[1].rotation.x = swing * 0.7;
    this.flash.amount.value = motion.flash * 0.65;
    this.flash.color.value.setHex(motion.flashColor);
  }

  protected apply(alpha: number): void {
    setFade(this.material, alpha);
    this.body.visible = alpha > 0.02;
  }

  protected dispose(): void {
    for (const mesh of [this.head, this.trunk, ...this.arms, ...this.legs, this.tool, this.raft]) mesh.geometry.dispose();
    this.material.dispose();
  }
}

function renew(mesh: Mesh, lumps: Lump[]): void {
  (mesh.geometry as BufferGeometry).dispose();
  mesh.geometry = clay(lumps);
}

const skinOf = (look: Look): number => SKIN_TONES[look.skin] ?? SKIN_TONES[0];

/** A big round head: face forward (+z), its neck at the origin. */
function headOf(look: Look): Lump[] {
  const skin = skinOf(look), hair = HAIR_COLORS[look.hairColor] ?? HAIR_COLORS[0], lumps: Lump[] = [
    { shape: ball(32), color: skin, at: [0, 0.34, 0], size: [0.7, 0.66, 0.64] },
    // A cap of hair set back from the face, a fringe over the brow.
    { shape: ball(32), color: hair, at: [0, 0.415, -0.055], size: [0.78, 0.7, 0.72] },
    { shape: ball(20), color: hair, at: [0.13, 0.565, 0.215], size: [0.34, 0.17, 0.2], turn: [0.5, 0.35, -0.42] },
    { shape: ball(20), color: hair, at: [-0.12, 0.575, 0.22], size: [0.36, 0.17, 0.2], turn: [0.5, -0.35, 0.36] },
  ];
  for (const side of [1, -1]) {
    lumps.push(
      { shape: ball(16), color: skin, at: [side * 0.355, 0.31, 0.02], size: [0.09, 0.14, 0.12] },
      { shape: ball(18), color: EYE, low: EYE, at: [side * 0.135, 0.31, 0.296], size: [0.095, 0.145, 0.05], turn: [0, side * 0.4, 0] },
      { shape: ball(10), color: "#ffffff", low: "#ffffff", at: [side * 0.135 + 0.018, 0.345, 0.322], size: [0.036, 0.042, 0.02] },
      { shape: ball(12), color: "#f3937f", low: "#f3937f", at: [side * 0.21, 0.21, 0.262], size: [0.1, 0.055, 0.03], turn: [0.25, side * 0.65, 0] },
    );
  }
  lumps.push({ shape: ball(10), color: "#a8503f", low: "#a8503f", at: [0, 0.2, 0.3], size: [0.075, 0.026, 0.03] });
  return lumps;
}

function raftLumps(): Lump[] {
  const lumps: Lump[] = [];
  for (let i = 0; i < 5; i++) lumps.push({ shape: new CapsuleGeometry(0.13, 1.25 - Math.abs(i - 2) * 0.09, 4, 12), color: i % 2 ? "#a8743f" : "#b98450", at: [0, 0, (i - 2) * 0.25], turn: [0, 0, Math.PI / 2] });
  for (const x of [-0.42, 0.42]) lumps.push({ shape: softBox(0.09, 0.09, 1.25, 0.03), color: "#e2cf9e", at: [x, 0.12, 0] });
  return lumps;
}

