import { farOf } from "../gait.ts";
import type { Skel } from "../skel.ts";
import { headMoves, wholeBody } from "./common.ts";
import { clamp01, hump, smooth, TAU, type PoseState } from "./state.ts";

const LEGS = [
  { up: "legFL1", low: "legFL2", phase: 0, front: true, side: 1 }, { up: "legFR1", low: "legFR2", phase: 0.5, front: true, side: -1 },
  { up: "legBL1", low: "legBL2", phase: 0.5, front: false, side: 1 }, { up: "legBR1", low: "legBR2", phase: 0, front: false, side: -1 },
];
const TAIL = ["tail1", "tail2", "tail3", "tail4", "tail5"];

/** Low on four legs: the whole body bends in a wave that runs from the head to the tip of the tail. */
export function lizard(k: Skel, s: PoseState): void {
  const { t } = s, going = s.walk * (1 - s.sleep) * (1 - s.air), beat = s.phase * TAU, wave = going * (0.13 + 0.05 * s.run);
  wholeBody(k, s, false);

  k.rot("hips", 0, wave * Math.sin(beat), 0.03 * going * Math.sin(beat));
  k.move("hips", 0, s.gait.bounce * going * Math.cos(beat * 2 + 0.6), 0);
  k.rot("spine", 0, -wave * 0.9 * Math.sin(beat - 0.2), 0);
  k.rot("chest", 0, -wave * 0.9 * Math.sin(beat - 0.4), 0);
  k.rot("neck", 0.05 * s.run, wave * 0.5 * Math.sin(beat - 0.6), 0);
  k.rot("head", -0.05 * s.run + 0.02 * going * Math.sin(beat * 2), wave * 0.4 * Math.sin(beat - 0.7), 0);

  // Wind-up of a bite: draws back and coils, tail up like a whip.
  k.move("hips", 0, -0.025 * s.windup, -0.08 * s.windup);
  k.rot("neck", -0.22 * s.windup);
  k.rot("head", 0.16 * s.windup);
  // Stomp: rises on the front legs; casting: chest out, tail lifted.
  const rear = s.stomp;
  k.rot("hips", -0.3 * rear);
  k.move("hips", 0, 0.05 * rear, 0);
  k.rot("neck", -0.12 * s.cast);
  k.rot("head", -0.1 * s.cast + 0.2 * rear);
  let slam = 0;
  if (s.action === "attack") {
    if (s.slam) {
      const low = hump(clamp01((t - 0.25) / 0.75), 0.25);
      slam = 1 - smooth(0, 0.3, t);
      k.rot("hips", -0.3 * slam + 0.05 * low);
      k.move("hips", 0, 0.05 * slam - 0.03 * low, 0);
      k.squash(0.12 * low);
    } else {
      k.rot("neck", 0.24 * hump(t, 0.38));
      k.rot("head", -0.36 * hump(t, 0.26) + 0.14 * hump(clamp01((t - 0.3) / 0.7), 0.3));
    }
  } else if (s.action === "hurt") {
    k.rot("head", 0.2 * hump(t, 0.3), 0, 0.14 * hump(t, 0.4));
    // Hit in its sleep: the root of the tail lies on the ground already.
    k.move("hips", 0, 0.025 * hump(t, 0.3) * s.sleep, 0);
  } else if (s.action === "throw") k.rot("head", -0.2 * hump(t, 0.5));

  headMoves(k, s);
  // The long flat snout hides the face from above: chin up further.
  k.rot("head", -0.1 * (1 - s.sleep));
  // Asleep: flat on its belly, chin on the ground.
  k.move("hips", 0, -0.075 * s.sleep, 0);
  k.rot("neck", 0.34 * s.sleep);
  k.rot("head", -0.18 * s.sleep, 0, 0.05 * s.sleep);
  k.move("hips", 0, 0.08 * s.air, 0);
  k.rot("hips", -0.08 * s.air);

  // The tail follows the body, each piece a little later, and is never still.
  const speed = s.windup > 0.5 ? 9 : 2.2, lift = 0.1 * s.windup + 0.08 * s.cast;
  for (let i = 0; i < TAIL.length; i++) {
    const late = 0.8 + i * 0.55;
    k.rot(TAIL[i]!, lift, going * (0.1 + 0.03 * i) * Math.sin(beat - late) + (1 - 0.7 * s.sleep) * 0.05 * Math.sin(s.time * speed - i * 0.7), 0.03 * Math.sin(s.time * 1.7 - i * 0.6));
  }

  k.update();
  const awake = (1 - s.sleep) * (1 - s.air), lying = s.action === "ko" || s.action === "vanish" || s.action === "pop";
  const tucked = Math.max(s.air, s.action === "dash" ? Math.sin(Math.PI * t) : 0), up = Math.max(rear, slam);
  const hop = s.action === "throw" ? 0.2 * Math.sin(Math.PI * clamp01((t - 0.2) / 0.6)) : 0;
  for (let i = 0; i < LEGS.length; i++) {
    const leg = LEGS[i]!, foot = s.feet[i]!;
    foot.step(s, leg.phase, s.gait.lift, farOf(s.gait));
    if (lying) continue;
    const ahead = leg.front ? 1 : -1;
    k.plant(k.find(leg.up), k.find(leg.low), leg.side * (0.03 * s.sleep + 0.012 * s.windup), foot.y * awake + (leg.front ? 0.16 * up : 0) + 0.08 * tucked + hop,
      foot.z * awake + ahead * (0.04 * s.sleep + 0.09 * tucked) + (leg.front ? 0.04 * up : 0), foot.pitch * awake + (leg.front ? 0.4 * up : 0) + 0.3 * tucked + hop);
  }
}
