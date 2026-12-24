import { Group, LatheGeometry, Mesh, Object3D, SphereGeometry, Vector2, type BufferGeometry, BufferAttribute, Color, type Material } from "three";
import { PAL_SPECIES } from "@petgame/shared";
import { clayMaterial, eyeMaterial, setFade } from "../look/index.ts";
import { addFlash, makeFlash } from "./flash.ts";
import type { PalMotion, PalRig } from "./types.ts";

const bodies = new Map<string, BufferGeometry>();
let eyeDome: BufferGeometry | undefined;

/** A pear with a pale belly line, one unit tall, in the colour of the species. */
function body(id: string): BufferGeometry {
  const found = bodies.get(id);
  if (found) return found;
  const outline = [[0, 0], [0.2, 0.01], [0.31, 0.07], [0.35, 0.2], [0.33, 0.36], [0.3, 0.52], [0.3, 0.68], [0.25, 0.84], [0.14, 0.96], [0, 1]];
  const g = new LatheGeometry(outline.map(([x, y]) => new Vector2(x, y)), 28);
  const color = new Color(PAL_SPECIES.find((s) => s.id === id)?.color ?? "#9e9e9e");
  const pale = color.clone().lerp(new Color("#fff4dc"), 0.65), dark = color.clone().multiplyScalar(0.7);
  const p = g.attributes.position!, colors = new Float32Array(p.count * 3), c = new Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), belly = Math.max(0, 1 - Math.hypot(p.getX(i) / 0.24, (y - 0.28) / 0.3)) * (p.getZ(i) > 0 ? 1 : 0);
    c.copy(dark).lerp(color, Math.min(1, y * 2.5)).lerp(pale, Math.min(1, belly * 3));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  bodies.set(id, g);
  return g;
}

function dome(): BufferGeometry {
  if (eyeDome) return eyeDome;
  eyeDome = new SphereGeometry(1, 20, 12);
  const p = eyeDome.attributes.position!, uv = eyeDome.attributes.uv!;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getY(i));
  eyeDome.setAttribute("color", new BufferAttribute(new Float32Array(p.count * 3), 3));
  return eyeDome;
}

/** Stand-in for a pal whose model is missing: friendly enough to play with, plain enough to be noticed. */
export function placeholderRig(id: string, height: number): PalRig {
  const root = new Group(), inner = new Object3D();
  root.add(inner);
  inner.scale.setScalar(height);
  const flash = makeFlash();
  const clay = clayMaterial({ key: "pal-plain", fade: "uniform", extend: (s) => addFlash(s, flash) });
  const trunk = new Mesh(body(id), clay);
  trunk.castShadow = trunk.receiveShadow = true;
  inner.add(trunk);
  const color = PAL_SPECIES.find((s) => s.id === id)?.color ?? "#9e9e9e";
  const { material: eyes, state } = eyeMaterial({
    top: "#2a1a1a", bottom: "#7a5a48", ring: "#1a1010", pupil: "#0c0606", white: "#fffaf2", lash: "#2a1a1a", lid: color, iris: [0.86, 0.9],
  }, "uniform");
  for (const side of [-1, 1]) {
    const eye = new Mesh(dome(), eyes);
    eye.scale.set(0.05, 0.065, 0.02);
    eye.position.set(side * 0.115, 0.68, 0.272);
    eye.rotation.set(-0.06, side * 0.4, 0);
    inner.add(eye);
  }
  const materials: Material[] = [clay, eyes];
  let time = 0, step = 0;
  return {
    root, height, radius: height * 0.35, flies: false,
    animate(dt: number, m: PalMotion): void {
      time += dt;
      step += m.speed * dt * (3 / height);
      const walk = Math.min(1, m.speed / 1.5), hop = Math.abs(Math.sin(step)) * walk;
      const press = m.action === "hurt" ? Math.sin(m.actionT * Math.PI) * 0.12 : m.windup ? 0.08 : 0;
      const fade = m.action === "vanish" ? 1 - m.actionT : m.action === "pop" ? m.actionT : 1;
      const breath = Math.sin(time * 2.2) * 0.012;
      inner.scale.set(1 + press - breath, 1 - press + breath, 1 + press - breath).multiplyScalar(height * Math.max(0.01, fade));
      inner.position.y = hop * 0.09 * height;
      inner.rotation.z = Math.sin(step) * 0.07 * walk + (m.dizzy ? Math.sin(time * 5) * 0.1 : 0);
      inner.rotation.x = m.action === "attack" ? Math.sin(m.actionT * Math.PI) * 0.35 : m.action === "ko" ? -m.actionT * 1.4 : 0;
      state.closed.value = m.asleep || m.action === "ko" ? 1 : m.dizzy ? 0.5 : time % 3.7 < 0.12 ? 1 : 0;
      flash.amount.value = m.flash;
      flash.color.value.setHex(m.flashColor);
    },
    setLod(): void {},
    setOpacity(alpha: number): void {
      for (const material of materials) setFade(material, alpha);
      inner.visible = alpha > 0.02;
    },
    setCastShadow(on: boolean): void {
      trunk.castShadow = on;
    },
    dispose(): void {
      for (const material of materials) material.dispose();
      root.removeFromParent();
    },
  };
}
