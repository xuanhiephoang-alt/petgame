import { Scene } from "three";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOOKS, DEFAULT_WORN } from "@petgame/shared";
import { Effects3d } from "../effects/effects3d.ts";
import { Fx } from "../effects/fx.ts";
import type { GroundUniforms } from "../groundTextures.ts";
import { QUALITY } from "../quality.ts";
import type { Actor3d } from "./actor3d.ts";
import { Camp3d } from "./camp3d.ts";
import { Chest3d, disposeChests } from "./chest3d.ts";
import { Pal3d, palHeight } from "./pal3d.ts";
import { Player3d } from "./player3d.ts";

const at = { x: 320, y: 640 };
function world() {
  const scene = new Scene(), fx = new Fx(scene, {} as GroundUniforms, () => 0.5, () => 0.5);
  return { scene, fx, quality: QUALITY.medium, before: scene.children.length };
}
const frame = (w: ReturnType<typeof world>, actor: Actor3d, dt = 0.05) => {
  w.fx.begin();
  actor.update(dt);
  actor.mark();
  w.fx.end(dt);
};

describe("actors", () => {
  const makers: Record<string, (w: ReturnType<typeof world>) => Actor3d> = {
    player: (w) => new Player3d(w, at, 0x4488ff, DEFAULT_LOOKS[0], DEFAULT_WORN),
    pal: (w) => new Pal3d(w, at, "emberpup", 1, false),
  };

  for (const [name, make] of Object.entries(makers)) {
    it(`${name}: takes every call after it is destroyed, and leaves nothing behind`, () => {
      const w = world(), actor = make(w);
      frame(w, actor);
      actor.destroy();
      expect(w.scene.children.length).toBe(w.before);
      expect(actor.root.visible).toBe(false);
      actor.leaveTrail();
      actor.show(true);
      actor.fade(1);
      actor.place(at, 0.05);
      actor.play("hurt");
      actor.hit();
      actor.freeze(1);
      actor.faceToward(at);
      if (actor instanceof Player3d) actor.dress(DEFAULT_LOOKS[1], DEFAULT_WORN);
      if (actor instanceof Pal3d) actor.detail(true);
      frame(w, actor);
      actor.destroy();
      expect(actor.takeStep()).toBe(false);
      expect(actor.root.visible).toBe(false);
      expect(w.fx.timeline.count).toBe(0);
      expect(w.scene.children.length).toBe(w.before);
    });

    it(`${name}: fades out as it is knocked out, and is hidden once in the ball`, () => {
      const w = world(), actor = make(w);
      actor.play("ko");
      for (let i = 0; i < 9; i++) frame(w, actor);
      expect(actor.root.alpha).toBeGreaterThan(0);
      expect(actor.root.alpha).toBeLessThan(1);
      for (let i = 0; i < 6; i++) frame(w, actor);
      expect(actor.root.alpha).toBe(0);
      actor.fade(1);
      actor.play("vanish");
      for (let i = 0; i < 6; i++) frame(w, actor);
      expect(actor.root.visible).toBe(false);
      actor.show(true);
      expect(actor.root.visible).toBe(true);
    });
  }

  it("a pal's shadow stays while its body fades; a player's goes too", () => {
    const w = world(), marks = (a: Actor3d) => {
      frame(w, a);
      return w.fx.marks.count;
    };
    const pal = new Pal3d(w, at, "emberpup", 1, false), player = new Player3d(w, at, 0, DEFAULT_LOOKS[0], DEFAULT_WORN);
    pal.fade(0);
    player.fade(0);
    expect([marks(pal), marks(player)]).toEqual([1, 0]);
  });

  it("a pal casts its shadow only near and solid", () => {
    const w = world(), pal = new Pal3d(w, at, "emberpup", 1, false);
    const casts = () => {
      let any = false;
      pal.detail(false);
      w.scene.traverse((o) => { any ||= o.castShadow; });
      return any;
    };
    expect(casts()).toBe(true);
    pal.away = 1000;
    expect(casts()).toBe(false);
    pal.away = 0;
    pal.fade(0.3);
    expect(casts()).toBe(false);
    pal.fade(1);
    expect(casts()).toBe(true);
  });

  it("a pal is as tall as in 2D, times its scale", () => {
    const w = world();
    expect(new Pal3d(w, at, "emberpup", 1.6, false).height).toBeCloseTo(palHeight("emberpup") * 1.6);
  });
});

describe("a stone shield", () => {
  it("is gone with who it was on", () => {
    const w = world(), pal = new Pal3d(w, at, "emberpup", 1, false);
    new Effects3d(w.fx).shield(pal, 5);
    frame(w, pal);
    expect(w.fx.glyphs.mesh.count).toBe(1);
    pal.destroy();
    frame(w, pal);
    expect(w.fx.glyphs.mesh.count).toBe(0);
  });
});

describe("camps and chests", () => {
  it("clean up after themselves", () => {
    const w = world();
    const camp = new Camp3d(w.fx, at, 0xff8800, 3), chest = new Chest3d(w.fx, at);
    camp.update(1);
    chest.update(1);
    expect(chest.body.visible && chest.gem.visible).toBe(true);
    camp.destroy();
    chest.destroy();
    disposeChests();
    expect(w.scene.children.length).toBe(w.before);
  });
});
