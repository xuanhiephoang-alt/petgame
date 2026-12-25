import { farOf } from "../gait.ts";
import type { Skel } from "../skel.ts";
import { headMoves, wholeBody } from "./common.ts";
import { clamp01, hump, smooth, TAU, type PoseState } from "./state.ts";

const SIDES = [
  { arm: "armL", hand: "handL", up: "legL1", low: "legL2", sign: 1 }, { arm: "armR", hand: "handR", up: "legR1", low: "legR2", sign: -1 },
];

/** Frogs and toads hop: all four feet push off together, once per cycle. */
export function frog(k: Skel, s: PoseState): void {
  const { t } = s, awake = (1 - s.sleep) * (1 - s.air), going = s.walk * awake, p = s.phase - Math.floor(s.phase);
  // The feet leave the ground together, so one of them speaks for all. Its height, 0..1, is that of the hop.
  const foot = s.feet[0]!;
  foot.step(s, 0, 1, farOf(s.gait));
  wholeBody(k, s, false);

  // On the ground (p < duty): lands, sinks in, gathers itself. After that: up and over.
  const ground = clamp01(p / s.duty), flight = clamp01((p - s.duty) / (1 - s.duty));
  const crouch = p < s.duty ? Math.sin(Math.PI * ground) ** 1.5 : 0, high = foot.y * awake * (1 - s.fallen);
  const low = s.gait.crouch ?? 1, hop = high * (0.13 + 0.07 * s.run);
  k.move("hips", 0, hop - 0.045 * low * crouch * going, 0);
  k.squash(0.13 * going * crouch - 0.1 * high);
  // Nose up on the way up, down on the way down.
  const tip = -0.05 * crouch * going - 0.26 * Math.cos(Math.PI * flight) * high;
  k.rot("hips", tip);
  k.rot("head", -tip * 0.5);

  k.move("hips", 0, -0.035 * low * s.windup, -0.05 * s.windup);
  k.squash(0.1 * s.windup);
  k.rot("hips", 0.06 * s.windup);
  k.rot("head", -0.1 * s.windup);
  // Stomp: stretches up high before coming down; casting: puffs itself up.
  k.move("hips", 0, 0.08 * s.stomp, 0);
  k.squash(-0.12 * s.stomp);
  const full = 1 + (0.09 + 0.025 * Math.sin(s.time * 21)) * s.cast;
  k.size("chest", full);
  k.rot("head", -0.12 * s.cast);

  if (s.action === "attack") {
    if (s.slam) {
      const up = 1 - smooth(0, 0.3, t), down = hump(clamp01((t - 0.2) / 0.8), 0.25);
      k.move("hips", 0, 0.08 * up - 0.03 * low * down, 0);
      k.squash(-0.12 * up + 0.2 * down);
    } else {
      k.rot("hips", 0.12 * hump(t, 0.38));
      k.rot("head", -0.26 * hump(t, 0.28) + 0.12 * hump(clamp01((t - 0.3) / 0.7), 0.3));
    }
  } else if (s.action === "hurt") k.rot("head", 0.14 * hump(t, 0.3), 0, 0.1 * hump(t, 0.4));
  else if (s.action === "throw") k.rot("head", -0.12 * hump(t, 0.5));

  headMoves(k, s);
  // A calm frog's throat never rests.
  const croak = 1 + 0.05 * Math.sin(s.time * 5.2) * (1 - s.walk);
  k.size("throat", croak, croak, 1 + (croak - 1) * 1.5);
  k.move("hips", 0, -0.02 * low * s.sleep, 0);
  k.squash(0.07 * s.sleep);
  k.rot("head", 0.1 * s.sleep, 0, 0.05 * s.sleep);
  k.move("hips", 0, 0.08 * s.air, 0);
  k.rot("hips", -0.08 * s.air);
  // The leaf round the neck and the flower sway on their own.
  k.rot("collar", 0.025 * Math.sin(s.time * 1.9), 0, 0.025 * Math.sin(s.time * 1.5 + 1));
  k.rot("top1", 0.02 * Math.sin(s.time * 1.7), 0, 0.03 * Math.sin(s.time * 1.3));
  k.rot("top2", 0.03 * Math.sin(s.time * 2.1), 0, 0.03 * Math.sin(s.time * 1.8));
  k.size("top1", 1 + 0.1 * s.cast);

  k.update();
  if (s.action === "ko" || s.action === "vanish" || s.action === "pop") return;
  const tucked = Math.max(s.air, s.action === "dash" ? Math.sin(Math.PI * t) : 0);
  const cheer = s.action === "throw" ? 0.2 * Math.sin(Math.PI * clamp01((t - 0.2) / 0.6)) : 0;
  const after = Math.max(0, Math.sin(TAU * flight)) * high, before = Math.max(0, -Math.sin(TAU * flight)) * high, z = foot.z * awake;
  for (let i = 0; i < SIDES.length; i++) {
    const { arm, hand, up, low: ankle, sign } = SIDES[i]!;
    // Hands reach ahead for the landing, hind feet trail behind after the push.
    k.plant(k.find(arm), k.find(hand), sign * 0.02 * s.windup, hop * 0.95 + 0.07 * tucked + cheer + 0.02 * high,
      z + 0.05 * high + 0.05 * tucked, -0.5 * high + 0.5 * tucked + cheer);
    k.plant(k.find(up), k.find(ankle), sign * 0.015 * s.windup, hop * 0.8 + 0.06 * tucked + cheer,
      z - 0.12 * after - 0.08 * tucked, 0.9 * after - 0.2 * before + 0.7 * tucked + cheer);
  }
}
