import { CanvasTexture, SRGBColorSpace, Sprite, SpriteMaterial } from "three";
import { ATTACK_RANGE, BALL_DROP_MS, BALL_SHAKE_MS, type Vec2 } from "@petgame/shared";
import type { ActorView, EffectsView } from "../../view/types.ts";
import { toUnits } from "../coords.ts";
import { disposeBalls, makeBall } from "./ball.ts";
import type { Fx } from "./fx.ts";
import { circle } from "./markShapes.ts";
import type { BitLook } from "./spray.ts";

/** How the shots of ranged weapons fly: speed (px/s) and height of the arc (px). */
const SHOTS: Record<string, { speed: number; arc: number }> = {
  slingshot: { speed: 560, arc: 14 },
  bow: { speed: 760, arc: 10 },
  staff: { speed: 520, arc: 0 },
};
const HAND = 26;
/** Danger zones: the same red wherever something is about to land. */
export const DANGER = { fill: 0xff3d00, line: 0xff1744, width: 3 } as const;

const DUST: BitLook = { glyph: "puff", colors: [0xe0cfae, 0xd3be99], size: 9, sizeMore: 4, life: 0.45, grow: 1.6, alpha: 0.55, gravity: -8 };
const SMOKE: BitLook = { glyph: "puff", colors: [0xffffff, 0xf0eef4], size: 18, sizeMore: 8, life: 0.55, grow: 0.9, alpha: 0.9, spin: 1 };
const LEAVES: BitLook = { glyph: "leaf", colors: [0x66bb6a, 0x43a047, 0x9ccc65, 0xc0ca33], size: 9, sizeMore: 4, life: 1.1, gravity: 26, spin: 5 };
const WOOD: BitLook = { glyph: "chunk", colors: [0x8d6e63, 0xa1887f, 0xd7ccc8], size: 5, sizeMore: 4, life: 0.7, gravity: 260, spin: 9 };
const STONE: BitLook = { glyph: "chunk", colors: [0x9e9e9e, 0xbdbdbd, 0x8a8580], size: 6, sizeMore: 4, life: 0.7, gravity: 280, spin: 9 };
const PEBBLE: BitLook = { glyph: "chunk", colors: [0xd7ccc8, 0xbcaaa4], size: 4, sizeMore: 2, life: 0.5, gravity: 200, spin: 8 };
const SPARK: BitLook = { glyph: "star", colors: [0x64d8ff, 0xb3f0ff, 0xffffff], size: 9, sizeMore: 4, life: 0.5, grow: -1, spin: 4, light: 1 };

/** The short-lived effects of the rules in 3D: simple versions with the timing of the 2D ones (stage D5 makes them rich). */
export class Effects3d implements EffectsView {
  private readonly icons = new Map<string, SpriteMaterial>();
  /** One look per set of colours asked for, so that bursts make none. */
  private readonly looks = new Map<string, BitLook>();

  constructor(private readonly fx: Fx) {}

  slash(at: Vec2, dir: Vec2, reach: number): void {
    const { glyphs } = this.fx, aim = Math.atan2(dir.y, dir.x), r = 22 * Math.min(1.6, reach / ATTACK_RANGE);
    const { x, y } = at, h = this.fx.ground(x, y) + 24;
    this.fx.add(0.2, (k) => {
      // A crescent sweeping across, thin at its tail.
      const head = aim - 1.2 + 2.6 * Math.min(1, k * 1.6), size = r * (0.9 + k * 0.35);
      for (let i = 0; i < 9; i++) {
        const a = head - (i / 9) * 1.7, b = head - ((i + 1) / 9) * 1.7, thick = 1 - i / 9;
        glyphs.line(x + Math.cos(a) * size, y + Math.sin(a) * size, h, x + Math.cos(b) * size, y + Math.sin(b) * size, h, 7 * thick, i < 3 ? 0xffffff : 0xfff3c4, (1 - k) * (0.5 + 0.5 * thick));
      }
    });
  }

  ring(at: Vec2, color: number, radius: number, duration = 0.5, width = 3): void {
    this.fx.ring(at, color, radius, duration, width);
  }

  throwBall(from: Vec2, to: Vec2, great: boolean): void {
    const { fx } = this, ball = makeBall(great);
    const x0 = from.x, y0 = from.y, dx = to.x - x0, dy = to.y - y0, h0 = fx.ground(x0, y0) + 30, h1 = fx.ground(to.x, to.y) + 12;
    fx.scene.add(ball);
    fx.add(0.38, (k) => {
      const x = x0 + dx * k, y = y0 + dy * k, h = h0 + (h1 - h0) * k + Math.sin(k * Math.PI) * 46;
      ball.position.set(toUnits(x), toUnits(h), toUnits(y));
      ball.rotation.set(k * 12, 0, 0);
      fx.marks.blob(x, y, 9, 0x10201a, 0.4);
      fx.glyphs.draw("glow", x, y, h + 6, 20, 0xfff3c4, 0.35, 1);
    }, () => ball.removeFromParent());
  }

  captureBall(at: Vec2, great: boolean, shakes: number, success: boolean, reveal: () => void, onShake?: () => void): void {
    const { fx } = this, ball = makeBall(great), { x, y } = at, floor = fx.ground(x, y);
    const drop = BALL_DROP_MS / 1000, shake = BALL_SHAKE_MS / 1000, total = drop + shakes * shake + 0.25;
    let shaken = 0, revealed = false;
    ball.position.set(toUnits(x), toUnits(floor), toUnits(y));
    fx.scene.add(ball);
    fx.add(total, (k) => {
      const t = k * total;
      if (!revealed) fx.marks.blob(x, y, 10, 0x10201a, 0.45);
      if (t < drop) {
        // Falls from where it hit, with a little bounce.
        const u = t / drop;
        ball.position.y = toUnits(floor + 30 * (1 - u) * (1 - u) + Math.abs(Math.sin(u * Math.PI * 2)) * 6 * (1 - u));
        return;
      }
      ball.position.y = toUnits(floor);
      const w = (t - drop) / shake;
      if (w < shakes) {
        const n = Math.floor(w), f = w - n;
        if (n >= shaken) {
          shaken = n + 1;
          onShake?.();
        }
        // A wobble, then a still moment before the next.
        ball.rotation.z = f < 0.6 ? Math.sin((f / 0.6) * Math.PI * 2) * 0.45 : 0;
        return;
      }
      if (!revealed) {
        revealed = true;
        ball.rotation.z = 0;
        reveal();
        if (success) {
          this.sparkle(at, 0xffe066);
          this.ring(at, 0xfff59d, 34, 0.4);
        } else {
          this.poof(at);
          this.burst(at, [0xffffff, 0xfff3c4], 10, 30);
        }
      }
      // Clicked shut: blinks away; burst open: gone at once.
      ball.visible = success && Math.floor(t * 20) % 2 === 0;
    }, () => ball.removeFromParent());
  }

  shot(from: Vec2, to: Vec2, weapon: string, targetHeight = 36): void {
    const { fx } = this, { glyphs } = fx, kind = SHOTS[weapon] ?? SHOTS.slingshot;
    const x0 = from.x, y0 = from.y, dx = to.x - x0, dy = to.y - y0, h0 = fx.ground(x0, y0) + HAND, dh = fx.ground(to.x, to.y) + targetHeight * 0.45 - h0;
    const far = Math.hypot(dx, dy), seconds = Math.max(0.12, far / kind.speed), target = { x: to.x, y: to.y };
    const height = (k: number) => h0 + dh * k + Math.sin(k * Math.PI) * kind.arc;
    fx.add(seconds, (k) => {
      const x = x0 + dx * k, y = y0 + dy * k, h = height(k);
      const b = Math.max(0, k - (weapon === "bow" ? 26 : 40) / Math.max(1, far)), bx = x0 + dx * b, by = y0 + dy * b, bh = height(b);
      if (weapon === "bow") {
        glyphs.line(bx, by, bh, x, y, h, 2.6, 0x6d4c41, 1, 0);
        glyphs.draw("bead", x, y, h, 6, 0xcfd8dc);
        glyphs.draw("bead", bx, by, bh, 6, 0xef5350);
      } else if (weapon === "staff") {
        glyphs.line(bx, by, bh, x, y, h, 7, 0x64d8ff, 0.5);
        glyphs.draw("glow", x, y, h, 34, 0x64d8ff, 0.9, 1);
        glyphs.draw("star", x, y, h, 15, 0xffffff, 1, 1, k * 9);
      } else {
        glyphs.line(bx, by, bh, x, y, h, 2.5, 0xffffff, 0.45);
        glyphs.draw("chunk", x, y, h, 9, 0x9e9e9e, 1, 0, k * 12);
      }
    }, () => {
      const lift = targetHeight * 0.45;
      if (weapon === "staff") {
        fx.burst(SPARK, 14, target, lift, 60, 50);
        fx.flash(target, lift, 0x64d8ff, 44);
      } else fx.burst(PEBBLE, 6, target, lift, 40, 50);
    });
  }

  chips(at: Vec2, kind: "tree" | "rock", height: number): void {
    if (kind === "tree") {
      this.fx.burst(WOOD, 7, at, 20, 50, 90);
      this.leaves(at, height * 0.6, 9);
    } else {
      this.fx.burst(STONE, 12, at, 10, 60, 110);
      this.fx.burst(DUST, 4, at, 4, 20, 10);
      this.ring(at, 0xd7ccc8, 26, 0.3, 2);
    }
  }

  leaves(at: Vec2, lift: number, count: number): void {
    this.fx.burst(LEAVES, count, at, lift, 22, 10, 25);
  }

  dust(at: Vec2, size = 1, dir?: Vec2): void {
    const { fx } = this, look = size === 1 ? DUST : this.look(`dust${Math.round(size * 10)}`, () => ({ ...DUST, size: DUST.size * size, sizeMore: DUST.sizeMore! * size }));
    if (!dir) return fx.burst(look, 3, at, 3, 16 * size, 8);
    const floor = fx.ground(at.x, at.y);
    for (let i = -1; i <= 1; i++) fx.spray.add(look, at.x, at.y, floor + 3, -dir.x * 30 - dir.y * i * 14, -dir.y * 30 + dir.x * i * 14, 8, floor + 1);
  }

  impact(at: Vec2, lift: number, big: boolean): void {
    const { fx } = this, { x, y } = at, h = fx.ground(x, y) + lift, size = big ? 44 : 30, turn = fx.wobble();
    fx.add(0.18, (k) => {
      fx.glyphs.draw("glow", x, y, h, size * 1.3, big ? 0xffe066 : 0xffffff, 0.6 * (1 - k), 1);
      fx.glyphs.draw("star", x, y, h, size * (0.6 + k * 0.8), big ? 0xffe066 : 0xffffff, 1 - k * k, 1, turn);
    });
  }

  lootFly(from: Vec2, lift: number, to: () => Vec2 | undefined, icons: string[]): void {
    const { fx } = this, x0 = from.x, y0 = from.y, h0 = fx.ground(x0, y0) + lift + 18, count = Math.min(8, icons.length);
    for (let i = 0; i < count; i++) {
      const icon = new Sprite(this.icon(icons[i])), a = (i / count) * Math.PI * 2 + fx.chance(), out = count > 1 ? 16 : 4, delay = i * 0.05;
      const x1 = x0 + Math.cos(a) * out, y1 = y0 + Math.sin(a) * out;
      icon.renderOrder = 11;
      icon.visible = false;
      fx.scene.add(icon);
      fx.add(0.8 + delay, (k) => {
        const t = (k * (0.8 + delay) - delay) / 0.8;
        if (t <= 0) return;
        icon.visible = true;
        // Hops out, then homes in.
        const u = Math.min(1, t / 0.45), v = Math.max(0, (t - 0.45) / 0.55), e = v * v, target = to();
        const tx = target?.x ?? x0, ty = target?.y ?? y0, hop = h0 + Math.sin(u * Math.PI) * 26, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
        icon.position.set(toUnits(x + (tx - x) * e), toUnits(hop + (fx.ground(tx, ty) + 30 - hop) * e), toUnits(y + (ty - y) * e));
        icon.scale.setScalar(toUnits(22 * (0.6 + 0.4 * u) * (1 - 0.6 * e)));
      }, () => icon.removeFromParent());
    }
  }

  /** The material of an icon (an emoji), drawn once. */
  private icon(text: string): SpriteMaterial {
    let material = this.icons.get(text);
    if (!material) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const c = canvas.getContext("2d")!;
      c.font = "48px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, 32, 36);
      const map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
      material = new SpriteMaterial({ map, transparent: true, depthTest: false, toneMapped: false, fog: false });
      this.icons.set(text, material);
    }
    return material;
  }

  warning(at: () => Vec2 | undefined, radius: number, seconds: number): void {
    const zone = circle(0, 0, radius);
    this.fx.add(seconds, (k) => {
      const p = at();
      if (!p) return;
      zone.x = p.x;
      zone.y = p.y;
      this.fx.marks.shapeOf(zone, DANGER.fill, 0.16 + k * 0.14, DANGER.line, 0.8 + Math.sin(k * 30) * 0.15, DANGER.width, k, 0.22);
    });
  }

  sparkle(at: Vec2, color: number): void {
    const { fx } = this;
    fx.burst(this.look(`star${color}`, () => ({ glyph: "star", colors: [color, 0xffffff], size: 11, sizeMore: 6, life: 0.75, gravity: 90, grow: -0.7, spin: 3, light: 1 })), 18, at, 20, 75, 95);
    fx.flash(at, 20, color, 60);
  }

  burst(at: Vec2, colors: number[], count = 18, height = 50): void {
    this.fx.burst(this.look(colors.join(), () => ({ glyph: "bead", colors: [...colors], size: 6, sizeMore: 4, life: 0.8, grow: -0.6, light: 0.4 })), count, at, 12, 34, height);
  }

  private look(key: string, make: () => BitLook): BitLook {
    let look = this.looks.get(key);
    if (!look) this.looks.set(key, (look = make()));
    return look;
  }

  shield(holder: ActorView, seconds: number): void {
    const { fx } = this;
    fx.add(seconds, (k) => {
      // Gone with who it was on.
      if (!holder.root.visible) return;
      const { x, y } = holder.pos, size = holder.height * 1.5, a = 0.95 * (1 - k * k);
      fx.glyphs.draw("bubble", x, y, fx.ground(x, y) + holder.height * 0.5, size * (1 + Math.sin(k * 30) * 0.015), 0xd9c9ae, a, 0.3);
      fx.marks.ring(x, y, size * 0.45, 0xbcaaa4, 0.7 * a, 2, 0.12 * a);
    });
  }

  poof(at: Vec2): void {
    this.fx.burst(SMOKE, 9, at, 16, 34, 24, 8);
  }

  dispose(): void {
    for (const m of this.icons.values()) {
      m.map?.dispose();
      m.dispose();
    }
    this.icons.clear();
    disposeBalls();
  }
}
