import { ELEMENT_COLOR, type SkillDef, type Vec2 } from "@petgame/shared";
import type { SkillShow, SkillView } from "../../view/types.ts";
import { DANGER, type Effects3d } from "./effects3d.ts";
import type { Fx } from "./fx.ts";
import type { Glyph } from "./glyphs.ts";
import { skillMark } from "./markShapes.ts";
import type { BitLook } from "./spray.ts";

/** Where a skill hits a body, above the ground (px). */
const MIDDLE = 16;
const CLOUD = 170;

/** What the skills of an element are made of: bits that fly, the trail they leave, and the head of a shot. */
interface Stuff {
  color: number;
  bit: BitLook;
  trail: BitLook;
  head: Glyph;
  core: number;
  light: number;
}

const stuff = (color: number, core: number, head: Glyph, light: number, bit: Omit<BitLook, "life" | "light">): Stuff => {
  const look: BitLook = { ...bit, life: 0.7, light };
  return { color, core, head, light, bit: look, trail: { ...look, life: 0.35, gravity: 0, size: bit.size * 0.8, grow: -1.6 } };
};

const STUFF: Record<string, Stuff> = {
  fire: stuff(0xff5a00, 0xffd65a, "flame", 0.4, { glyph: "flame", colors: [0xff5a00, 0xff8000, 0xf53200], size: 10, sizeMore: 7, gravity: -30, grow: -0.7 }),
  grass: stuff(0x7cb342, 0xdcedc8, "leaf", 0.1, { glyph: "leaf", colors: [0x66bb6a, 0x9ccc65, 0x43a047, 0xc0ca33], size: 11, sizeMore: 5, gravity: 60, spin: 7 }),
  water: stuff(0x29b6f6, 0xe1f5fe, "bubble", 0.35, { glyph: "bead", colors: [0x4fc3f7, 0x81d4fa, 0xe1f5fe], size: 6, sizeMore: 5, gravity: 220 }),
  ice: stuff(0x81d4fa, 0xffffff, "shard", 0.5, { glyph: "flake", colors: [0xe1f5fe, 0xb3e5fc, 0xffffff], size: 9, sizeMore: 5, gravity: 50, spin: 3 }),
  earth: stuff(0xa1887f, 0xd7ccc8, "chunk", 0, { glyph: "chunk", colors: [0xa1887f, 0x8d8d8d, 0x8d6e63, 0xbcaaa4], size: 7, sizeMore: 6, gravity: 280, spin: 8 }),
  electric: stuff(0xfff176, 0xffffff, "star", 1, { glyph: "star", colors: [0xfff176, 0xffffff, 0x80deea], size: 9, sizeMore: 6, gravity: 40, grow: -0.9, spin: 5 }),
};
const ICE = new Set(["ice_shard", "frost_breath", "blizzard"]);
const PETALS: BitLook = { glyph: "petal", colors: [0xf8bbd0, 0xfff176, 0xf48fb1], size: 9, sizeMore: 3, life: 0.8, gravity: 40, spin: 4, light: 0.2 };
const CROSSES: BitLook = { glyph: "cross", colors: [0x69f0ae, 0xb9f6ca], size: 8, sizeMore: 3, life: 0.8, grow: -0.3, light: 0.8 };

function stuffOf(skill: SkillDef): Stuff {
  if (ICE.has(skill.id)) return STUFF.ice;
  return STUFF[skill.element] ?? { ...STUFF.electric, color: ELEMENT_COLOR[skill.element] };
}

/**
 * The skills in 3D: one plain show per shape in the stuff of its element, landing when the server's hits do. Stage D5
 * gives each of the thirty its own.
 */
export class Skills3d implements SkillView {
  constructor(private readonly fx: Fx, private readonly effects: Effects3d) {}

  charge(at: () => Vec2 | undefined, color: number, ms: number, height: number): void {
    const { fx } = this;
    fx.add(Math.max(0.15, ms / 1000), (k) => {
      const p = at();
      if (!p) return;
      const r = Math.max(18, height * (0.46 + 0.2 * k)), pulse = (k * 2.5) % 1, floor = fx.ground(p.x, p.y);
      fx.marks.blob(p.x, p.y, r * 1.5, color, 0.35 + 0.35 * k);
      fx.marks.ring(p.x, p.y, r, color, 0.45 + 0.45 * k, 2);
      fx.marks.ring(p.x, p.y, r * (1 - pulse), 0xffffff, 0.6 * (1 - pulse), 1.5);
      for (let i = 0; i < 10; i++) {
        // Motes spiralling in.
        const a = (i / 10) * Math.PI * 2 + k * 5, d = (height * 0.6 + (i % 3) * 8) * (1 - k);
        fx.glyphs.draw("star", p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, floor + height * (0.5 + 0.35 * Math.sin(i * 2.4) * (1 - k)), 7 + 5 * k, i % 2 ? color : 0xffffff, 0.35 + 0.65 * k, 1, a);
      }
    });
  }

  prelude(skill: SkillDef, to: () => Vec2, ms: number): void {
    const seconds = Math.max(0.1, ms / 1000), { fx } = this;
    if (skill.id === "thunder") fx.add(seconds, (k) => this.cloud(to(), Math.min(1, k * 1.6), 0.5 + 0.5 * Math.min(1, k * 1.4)));
    if (skill.id === "meteor") {
      fx.add(seconds, (k) => {
        // A glint high in the sky, and a shadow growing where it will fall.
        const p = to();
        fx.marks.blob(p.x, p.y, 14 + k * 34, 0x0c0a14, 0.25 + k * 0.3);
        fx.glyphs.draw("star", p.x - 110, p.y - 60, fx.ground(p.x, p.y) + 240, 14 + k * 22 + Math.sin(k * 40) * 4, 0xffab00, 1, 1, k * 3);
      });
    }
  }

  danger(skill: SkillDef, from: Vec2, at: Vec2, seconds: number, coming: () => boolean): void {
    const zone = skillMark(skill, from, at);
    if (!zone) return;
    this.fx.add(seconds, (k) => {
      if (!coming()) return false;
      this.fx.marks.shapeOf(zone, DANGER.fill, 0.16 + 0.14 * k, DANGER.line, 0.75 + Math.sin(k * 26) * 0.15, DANGER.width, k, 0.2);
      return true;
    });
  }

  play(show: SkillShow): void {
    const { skill } = show, s = stuffOf(skill), sec = Math.max(0.05, show.travelMs / 1000);
    switch (skill.shape) {
      case "projectile": return this.fly(show, s, sec, 0);
      case "lob": return this.fly(show, s, sec, 46);
      case "beam": return skill.element === "electric" ? this.bolt(show, sec) : this.stream(show, s, sec);
      case "strike": return skill.element === "electric" ? this.thunder(show, sec) : this.fall(show, s, sec);
      case "zone": return this.zone(show, s, sec);
      case "nova": return this.nova(show, s);
      case "cone": return this.cone(show, s);
      case "wave": return this.wave(show, s);
      case "melee": return this.melee(show, s, sec);
      case "heal": return this.heal(show, sec);
      case "shield": return this.shield(show, s, sec);
    }
  }

  chain(from: Vec2, fromLift: number, to: Vec2, toLift: number): void {
    const { fx } = this, x0 = from.x, y0 = from.y, x1 = to.x, y1 = to.y, h0 = fx.ground(x0, y0) + fromLift, h1 = fx.ground(x1, y1) + toLift;
    fx.add(0.3, (k) => this.zigzag(x0, y0, h0, x1, y1, h1, 1 - k * k));
    fx.flash(to, toLift, 0xfff59d, 40);
  }

  /** Lightning between two points, another way every frame. */
  private zigzag(x0: number, y0: number, h0: number, x1: number, y1: number, h1: number, alpha: number): void {
    const { fx } = this, steps = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0, h1 - h0) / 16));
    let x = x0, y = y0, h = h0;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, off = i < steps ? 8 : 0;
      const nx = x0 + (x1 - x0) * t + fx.wobble() * off, ny = y0 + (y1 - y0) * t + fx.wobble() * off, nh = h0 + (h1 - h0) * t + fx.wobble() * off;
      fx.glyphs.line(x, y, h, nx, ny, nh, 8, 0xffe14d, 0.55 * alpha);
      fx.glyphs.line(x, y, h, nx, ny, nh, 3, 0xffffff, alpha);
      x = nx;
      y = ny;
      h = nh;
    }
  }

  /** What it does where it lands: a pop of light, bits, and a ring as wide as what it covers. */
  private land(show: SkillShow, s: Stuff, at: Vec2): void {
    const radius = show.skill.radius ?? 24;
    this.fx.flash(at, MIDDLE, s.color, 34 + radius, s.light);
    this.fx.burst(s.bit, Math.min(26, 8 + Math.round(radius / 4)), at, MIDDLE, 40 + radius, 70);
    this.fx.ring(at, s.color, radius, 0.45, 3, 0.22);
  }

  private fly(show: SkillShow, s: Stuff, sec: number, arc: number): void {
    const { fx } = this, { x: x0, y: y0 } = show.from, h0 = fx.ground(x0, y0) + show.casterHeight * 0.45, size = 14 + (show.skill.radius ?? 20) * 0.35;
    let puffAt = 0;
    fx.add(sec, (k) => {
      const to = show.to(), x = x0 + (to.x - x0) * k, y = y0 + (to.y - y0) * k, h = h0 + (fx.ground(to.x, to.y) + MIDDLE - h0) * k + Math.sin(k * Math.PI) * arc;
      if (s.light > 0) fx.glyphs.draw("glow", x, y, h, size * 2.6, s.color, 0.7, s.light);
      fx.glyphs.draw(s.head, x, y, h, size, s.head === "bubble" ? 0x9fe0ff : s.color, 1, s.light, s.head === "flame" ? 0 : k * 9);
      if (s.head === "flame") fx.glyphs.draw("bead", x, y, h - size * 0.15, size * 0.55, s.core, 1, 1);
      fx.marks.blob(x, y, size * 0.6, 0x10201a, 0.3);
      if (k * sec < puffAt) return;
      puffAt = k * sec + 0.025;
      fx.spray.add(s.trail, x, y, h, fx.wobble() * 12, fx.wobble() * 12, 6);
    }, () => {
      this.land(show, s, show.to());
      if (arc) show.shake(1.5);
    });
  }

  private stream(show: SkillShow, s: Stuff, sec: number): void {
    const { fx } = this, { x: x0, y: y0 } = show.from, h0 = fx.ground(x0, y0) + show.casterHeight * 0.45;
    fx.add(sec + 0.25, (k) => {
      const to = show.to(), reach = Math.min(1, k * 2.2), width = 13 * Math.sin(Math.PI * Math.min(1, k * 1.05)), h1 = fx.ground(to.x, to.y) + MIDDLE;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * reach, b = ((i + 1) / 8) * reach, wa = Math.sin(a * 9 - k * 30) * 2.5, wb = Math.sin(b * 9 - k * 30) * 2.5;
          fx.glyphs.line(x0 + (to.x - x0) * a, y0 + (to.y - y0) * a, h0 + (h1 - h0) * a + wa, x0 + (to.x - x0) * b, y0 + (to.y - y0) * b, h0 + (h1 - h0) * b + wb,
            pass ? width * 0.4 : width, pass ? s.core : s.color, pass ? 0.95 : 0.9, 0.3);
        }
      }
    });
    fx.timeline.after(sec, () => this.land(show, s, show.to()));
  }

  private bolt(show: SkillShow, sec: number): void {
    const { fx } = this, { x, y } = show.from, h = fx.ground(x, y) + show.casterHeight * 0.45;
    fx.add(sec + 0.2, (k) => {
      const to = show.to();
      this.zigzag(x, y, h, to.x, to.y, fx.ground(to.x, to.y) + MIDDLE, k < 0.7 ? 1 : (1 - k) / 0.3);
    });
    fx.timeline.after(sec, () => this.land(show, STUFF.electric, show.to()));
  }

  private cloud(p: Vec2, alpha: number, size: number): void {
    const { glyphs } = this.fx, h = this.fx.ground(p.x, p.y) + CLOUD;
    glyphs.draw("puff", p.x - 24, p.y - 6, h, 62 * size, 0x607d8b, alpha);
    glyphs.draw("puff", p.x + 24, p.y - 4, h + 4, 66 * size, 0x546e7a, alpha);
    glyphs.draw("puff", p.x, p.y, h + 6, 82 * size, this.fx.chance() < 0.06 ? 0xfff59d : 0x455a64, alpha);
  }

  private thunder(show: SkillShow, sec: number): void {
    const { fx } = this;
    fx.add(sec + 0.5, (k) => {
      const late = Math.max(0, k * (sec + 0.5) - sec);
      this.cloud(show.to(), 1 - late / 0.5, 1 + late * 0.6);
    });
    fx.timeline.after(sec, () => {
      const at = { ...show.to() }, floor = fx.ground(at.x, at.y);
      fx.add(0.35, (k) => this.zigzag(at.x, at.y, floor + CLOUD, at.x, at.y, floor, k < 0.5 ? 1 : 2 * (1 - k)));
      this.land(show, STUFF.electric, at);
      show.shake(3);
    });
  }

  /** A burning rock out of the sky. */
  private fall(show: SkillShow, s: Stuff, sec: number): void {
    const { fx } = this;
    let puffAt = 0;
    fx.add(sec, (k) => {
      const to = show.to(), up = 1 - k, x = to.x - 110 * up, y = to.y - 60 * up, h = fx.ground(to.x, to.y) + 12 + 240 * up;
      fx.marks.blob(to.x, to.y, 48, 0x0c0a14, 0.55);
      fx.glyphs.draw("glow", x, y, h, 90, s.color, 0.9, s.light);
      fx.glyphs.draw("chunk", x, y, h, 32, 0x6d4c41, 1, 0.4, k * 5);
      if (k * sec < puffAt) return;
      puffAt = k * sec + 0.02;
      fx.spray.add(s.trail, x + fx.wobble() * 8, y, h + 8, fx.wobble() * 20, 0, 40);
    }, () => {
      const at = show.to(), radius = show.skill.radius ?? 50;
      this.land(show, s, at);
      fx.flash(at, 10, 0xffab00, 160);
      fx.burst(STUFF.earth.bit, 14, at, 6, 130, 190);
      const { x, y } = at;
      fx.add(1.4, (k) => fx.marks.blob(x, y, radius, 0x2a1712, 0.6 * (1 - k)));
      show.shake(7);
    });
  }

  private zone(show: SkillShow, s: Stuff, sec: number): void {
    const { fx } = this, { x, y } = show.to(), floor = fx.ground(x, y), radius = show.skill.radius ?? 40, life = sec + 0.5, spikes = s === STUFF.earth;
    fx.add(life, (k) => {
      const gone = k > 0.8 ? (1 - k) * 5 : 1, up = Math.min(1, k * 5);
      fx.marks.ring(x, y, radius, s.color, 0.8 * gone, 2, 0.14 * gone);
      for (let i = 0; i < 26; i++) {
        const spin = spikes ? i * 2.4 : i * 2.4 + k * (6 + (i % 3) * 2), r = radius * Math.sqrt((i + 0.5) / 26) * 0.95, px = x + Math.cos(spin) * r, py = y + Math.sin(spin) * r;
        // Rocks stand up out of the ground; the rest whirls.
        if (spikes && i % 2) continue;
        if (spikes) fx.glyphs.draw("spike", px, py, floor + 17 * up * gone, (30 + (i % 3) * 7) * up * gone, i % 4 ? 0xa39a94 : 0x94806f, 1, 0, Math.sin(i) * 0.16);
        else fx.glyphs.draw(s.bit.glyph, px, py, floor + 8 + ((i * 7) % 34) * up, s.bit.size + 4, s.bit.colors[i % s.bit.colors.length], gone, s.light, spin * 2);
      }
    });
    fx.timeline.after(spikes ? 0.05 : sec, () => this.fx.burst(s.bit, 14, { x, y }, 8, radius, 70, radius * 0.6));
    if (spikes) show.shake(4);
  }

  private nova(show: SkillShow, s: Stuff): void {
    const { fx } = this, { x, y } = show.from, floor = fx.ground(x, y), radius = show.skill.radius ?? 80;
    fx.add(0.6, (k) => {
      const r = radius * Math.min(1, k * 1.7), a = 1 - k * k;
      fx.marks.ring(x, y, r, s.color, 0.9 * a, 5, 0.25 * a);
      for (let i = 0; i < 28; i++) {
        const w = (i / 28) * Math.PI * 2 + k * 0.6, d = r * 0.94;
        fx.glyphs.draw(s.bit.glyph, x + Math.cos(w) * d, y + Math.sin(w) * d, floor + 9 + (i % 3) * 3, (s.bit.size + 12) * (1 - k * 0.4), s.bit.colors[i % s.bit.colors.length], a, s.light, s.head === "flame" ? 0 : w);
      }
    });
    fx.burst(s.bit, 16, show.from, 10, radius, 110);
    show.shake(show.skill.element === "earth" ? 6 : 2.5);
  }

  private cone(show: SkillShow, s: Stuff): void {
    const { fx } = this, { from, skill } = show, to = show.to(), sec = 0.5, range = skill.range ?? 80, half = ((skill.angle ?? 60) * Math.PI) / 360;
    const aim = Math.atan2(to.y - from.y, to.x - from.x), floor = fx.ground(from.x, from.y);
    const breath: BitLook = { ...s.bit, life: sec, size: s.bit.size * 1.2, grow: 1.6, gravity: 0, alpha: 0.9 };
    for (let i = 0; i < 54; i++) {
      const a = aim + fx.wobble() * half, v = (range / sec) * (0.75 + fx.chance() * 0.25);
      fx.spray.add(breath, from.x, from.y, floor + show.casterHeight * 0.42, Math.cos(a) * v, Math.sin(a) * v, -10, floor + 4, (i / 54) * 0.28);
    }
  }

  private wave(show: SkillShow, s: Stuff): void {
    const { fx } = this, { from, skill } = show, to = show.to(), range = skill.range ?? 150, half = skill.radius ?? 34;
    const aim = Math.atan2(to.y - from.y, to.x - from.x), ux = Math.cos(aim), uy = Math.sin(aim), { x, y } = from, zone = skillMark(skill, from, to)!;
    const roll = Math.min(1.1, Math.max(0.3, range / (skill.speed ?? 300))), life = roll + 0.35;
    fx.add(life, (k) => {
      const t = k * life, d = range * Math.min(1, t / roll), fade = t < roll ? 1 : 1 - (t - roll) / (life - roll);
      zone.length = d;
      fx.marks.shapeOf(zone, s.color, 0.35 * fade, 0xe1f5fe, 0.7 * fade, 3);
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i <= 10; i++) {
          // A wall of water bulging forward, its crest of foam the highest.
          const v = i / 5 - 1, bulge = 1 - v * v, ahead = d + 12 * bulge - row * 7, px = x + ux * ahead - uy * half * v, py = y + uy * ahead + ux * half * v;
          const h = fx.ground(px, py) + (6 + 16 * bulge + 9 * (2 - row)) * (0.4 + 0.6 * fade) + Math.sin(v * 6 + t * 16) * 1.5;
          fx.glyphs.draw("puff", px, py, h - 6, row ? 32 : 24, row === 1 ? 0x4fc3f7 : row ? 0x0288d1 : 0xffffff, 0.92 * fade, 0.25);
        }
      }
      if (t < roll && fx.chance() < 0.6) {
        const v = fx.wobble() * half, px = x + ux * d - uy * v, py = y + uy * d + ux * v;
        fx.spray.add(s.bit, px, py, fx.ground(px, py) + 26, ux * 70, uy * 70, 60);
      }
    });
    show.shake(2);
  }

  private melee(show: SkillShow, s: Stuff, sec: number): void {
    const { fx } = this, { from, skill } = show, to = show.to(), len = Math.hypot(to.x - from.x, to.y - from.y) || 1, dir = { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
    for (let i = 0; skill.dash && i < 5; i++) fx.timeline.after(i * 0.04, () => this.effects.dust({ x: from.x + dir.x * i * 14, y: from.y + dir.y * i * 14 }, 1.6, dir));
    if (!skill.dash) this.effects.slash(from, dir, skill.range ?? 48);
    fx.timeline.after(skill.dash ? sec : Math.min(sec, 0.12), () => {
      const at = show.to();
      this.effects.impact(at, MIDDLE, true);
      this.land(show, s, at);
      if (skill.dash) show.shake(4);
    });
  }

  private heal(show: SkillShow, sec: number): void {
    const { fx } = this, { from, skill } = show, floor = fx.ground(from.x, from.y), look = skill.element === "water" ? { ...STUFF.water.bit, gravity: 0, life: sec + 0.1 } : { ...PETALS, gravity: 0, life: sec + 0.1 };
    for (const ally of show.allies ?? []) {
      const at = ally();
      if (!at) continue;
      const dh = fx.ground(at.x, at.y) + 26 - floor - show.casterHeight * 0.6;
      for (let i = 0; i < 12; i++) fx.spray.add(look, from.x, from.y, floor + show.casterHeight * 0.6, (at.x - from.x) / sec + fx.wobble() * 20, (at.y - from.y) / sec + fx.wobble() * 20, dh / sec + fx.wobble() * 16, -Infinity, i * 0.02);
      fx.timeline.after(sec, () => {
        const p = ally();
        if (!p) return;
        fx.burst(CROSSES, 8, p, 14, 16, 60, 14);
        if (skill.element !== "water") fx.burst(PETALS, 8, p, 20, 30, 40);
        fx.ring(p, 0x69f0ae, 28, 0.5, 2, 0.2);
      });
    }
  }

  /** Stones jump up around each ally and close in; the dome itself comes with `EffectsView.shield`. */
  private shield(show: SkillShow, s: Stuff, sec: number): void {
    const { fx } = this;
    for (const ally of show.allies ?? []) {
      fx.add(Math.max(0.25, sec), (k) => {
        const p = ally();
        if (!p) return;
        const floor = fx.ground(p.x, p.y);
        fx.marks.ring(p.x, p.y, 40 - 16 * k, s.color, 0.8, 2, 0.15);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + k * 2, r = 46 - 22 * k;
          fx.glyphs.draw("chunk", p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, floor + 6 + 34 * Math.sin(k * Math.PI * 0.6), 11, i % 2 ? 0xbcaaa4 : 0xa1887f, 1, 0, a + k * 5);
        }
      });
    }
  }
}
