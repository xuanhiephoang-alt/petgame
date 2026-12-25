import { farOf } from "../gait.ts";
import type { Skel } from "../skel.ts";
import { wholeBody } from "./common.ts";
import { clamp01, hump, smooth, TAU, type PoseState } from "./state.ts";

/** Two sets of three legs take turns, so that it always stands on a triangle. */
const LEGS = [
  { up: "legFL1", low: "legFL2", phase: 0, side: 1 }, { up: "legMR1", low: "legMR2", phase: 0, side: -1 }, { up: "legBL1", low: "legBL2", phase: 0, side: 1 },
  { up: "legFR1", low: "legFR2", phase: 0.5, side: -1 }, { up: "legML1", low: "legML2", phase: 0.5, side: 1 }, { up: "legBR1", low: "legBR2", phase: 0.5, side: -1 },
];

/** A crab: many small steps, claws up in front like a boxer. */
export function crab(k: Skel, s: PoseState): void {
  const { t } = s, awake = (1 - s.sleep) * (1 - s.air), going = s.walk * awake, beat = s.phase * TAU;
  wholeBody(k, s, false);

  // Rolls from one set of legs to the other.
  k.move("hips", 0.016 * going * Math.sin(beat), s.gait.bounce * going * Math.cos(beat * 2 + 0.6), 0);
  k.rot("hips", 0.05 * going * s.run - 0.1, 0.05 * going * Math.sin(beat), 0.05 * going * Math.sin(beat));

  // Claws: how far they are raised, brought together in front, and how wide the finger opens.
  let up = -0.08 + 0.05 * Math.sin(s.time * 1.9) + 0.1 * going * Math.sin(beat * 2), close = 0.12 * going, open = 0.06 + 0.1 * Math.max(0, Math.sin(s.time * 1.3)) ** 8, low = 0;
  up += 0.35 * s.windup;
  close -= 0.55 * s.windup;
  open += 0.55 * s.windup;
  k.move("hips", 0, -0.03 * s.windup, -0.07 * s.windup);
  k.rot("hips", -0.1 * s.windup);
  // Stomp: rears, both claws high. Casting: claws spread to the sky, the coral quivers.
  k.move("hips", 0, 0.05 * s.stomp, 0);
  k.rot("hips", -0.16 * s.stomp);
  up += 0.75 * s.stomp + 0.5 * s.cast;
  close -= 0.35 * s.cast;
  open += 0.4 * s.stomp + (0.3 + 0.12 * Math.sin(s.time * 20)) * s.cast;
  k.size("top1", 1 + (0.13 + 0.03 * Math.sin(s.time * 23)) * s.cast);

  if (s.action === "attack") {
    if (s.slam) {
      const high = 1 - smooth(0, 0.3, t);
      low = hump(clamp01((t - 0.2) / 0.8), 0.25);
      up += 0.75 * high - 0.75 * low;
      k.move("hips", 0, 0.05 * high - 0.035 * low, 0);
      k.rot("hips", -0.16 * high + 0.08 * low);
      k.squash(0.12 * low);
    } else {
      // Both claws swing in and snap shut.
      const snap = hump(t, 0.36);
      close += 0.95 * snap;
      open += 0.6 * (1 - smooth(0.2, 0.36, t)) - 0.12 * snap;
      k.rot("hips", 0.1 * snap);
    }
  } else if (s.action === "hurt") up += 0.4 * hump(t, 0.3);
  else if (s.action === "throw") {
    up += (0.7 + 0.2 * Math.sin(s.time * 26)) * hump(t, 0.5);
    open += 0.35 * Math.max(0, Math.sin(s.time * 26)) * hump(t, 0.5);
  } else if (s.action === "dash") close += 0.4 * Math.sin(Math.PI * t);

  // The face is on the body, so the whole body looks where it wants to look; the eyes follow on their stalks.
  const calm = 1 - s.sleep;
  k.rot("hips", -s.lookY * 0.45 * calm, s.lookX * 0.4 * calm + s.turn * 0.04, 0);
  const dizzy = s.dizzy * 0.3, a = s.time * 4.2;
  k.rot("stalkL", 0.05 * Math.sin(s.time * 1.7) + dizzy * Math.cos(a) + 0.3 * s.sleep, s.lookX * 0.3 * calm, dizzy * Math.sin(a) - 0.04 * Math.sin(s.time * 1.1));
  k.rot("stalkR", 0.05 * Math.sin(s.time * 1.7 + 0.7) + dizzy * Math.cos(a + 1.4) + 0.3 * s.sleep, s.lookX * 0.3 * calm, dizzy * Math.sin(a + 1.4) + 0.04 * Math.sin(s.time * 1.3));
  // Asleep: sits on the ground with its claws drawn in.
  k.move("hips", 0, -0.082 * s.sleep, 0);
  k.rot("hips", 0.1 * s.sleep);
  up -= 0.3 * s.sleep;
  close += 0.45 * s.sleep;
  k.move("hips", 0, 0.08 * s.air, 0);
  up += 0.4 * s.air;

  // Beaten, it lies on its right claw: that one folds in.
  const fold = s.fallen;
  k.rot("clawL1", -0.35 * close, -0.9 * close, 0.75 * up);
  k.rot("clawR1", -0.35 * close, 0.9 * close + 0.9 * fold, -0.75 * up + 0.5 * fold);
  k.rot("clawL2", 0, -0.35 * close, 0.35 * up);
  k.rot("clawR2", 0, 0.35 * close, -0.35 * up);
  k.rot("clawL3", 0, 0, 0.8 * open);
  k.rot("clawR3", 0, 0, -0.8 * open);

  k.update();
  const lying = s.action === "ko" || s.action === "vanish" || s.action === "pop";
  const tucked = Math.max(s.air, s.action === "dash" ? Math.sin(Math.PI * t) : 0), hop = s.action === "throw" ? 0.2 * Math.sin(Math.PI * clamp01((t - 0.2) / 0.6)) : 0;
  for (let i = 0; i < LEGS.length; i++) {
    const leg = LEGS[i]!, foot = s.feet[i]!;
    foot.step(s, leg.phase, s.gait.lift, farOf(s.gait));
    if (lying) continue;
    k.plant(k.find(leg.up), k.find(leg.low), leg.side * (0.02 * s.sleep + 0.012 * s.windup - 0.04 * tucked), foot.y * awake + 0.06 * tucked + hop, foot.z * awake, 0.4 * foot.pitch * awake);
  }
}
