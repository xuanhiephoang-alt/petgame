import type { Skel } from "../skel.ts";
import { wholeBody } from "./common.ts";
import { clamp01, hump, smooth, TAU, type PoseState } from "./state.ts";

/** A balloon of water: bobs, swims with its tail, wobbles like jelly. */
export function float(k: Skel, s: PoseState): void {
  const { t } = s, going = s.walk * (1 - s.sleep), beat = s.phase * TAU;
  wholeBody(k, s, true);
  const up = 1 - s.sleep, down = s.action === "ko" ? 1 - smooth(0, 0.6, t) : 1;

  // Hovers above the ground, except asleep or beaten.
  k.move("hips", 0, (0.125 + 0.024 * Math.sin(s.time * 2.1) + 0.03 * s.cast) * up * down + 0.05 * s.air, 0);
  k.rot("hips", 0.035 * Math.sin(s.time * 1.3), 0, 0.04 * Math.sin(s.time * 1.7 + 1));
  // Face turned up a little, towards the camera.
  k.rot("hips", -0.2 * up * down);
  // Swimming: leans in, wiggles left and right, pulses forward.
  k.rot("hips", going * (0.07 + 0.13 * s.run), 0.12 * going * Math.sin(beat), 0.05 * going * Math.sin(beat + 0.8));
  k.squash(going * 0.035 * Math.sin(beat * 2));

  k.move("hips", 0, -0.02 * s.windup, -0.09 * s.windup);
  k.rot("hips", -0.16 * s.windup);
  k.squash(0.09 * s.windup);
  // Stomp: rises, then drops like a full balloon.
  k.move("hips", 0, 0.16 * s.stomp, 0);
  k.squash(-0.08 * s.stomp);
  // Casting: fills up.
  const full = 1 + s.cast * (0.07 + 0.02 * Math.sin(s.time * 20));
  k.size("hips", full);
  k.rot("hips", -0.12 * s.cast);

  let fins = 0.16 * Math.sin(s.time * 3.2) + 0.45 * going * Math.sin(beat * 2);
  if (s.action === "attack") {
    if (s.slam) {
      const high = 1 - smooth(0, 0.3, t), low = hump(clamp01((t - 0.22) / 0.78), 0.22);
      k.move("hips", 0, 0.16 * high - 0.06 * low, 0);
      k.squash(-0.08 * high + 0.22 * low);
    } else k.rot("hips", -0.22 * hump(t, 0.25) + 0.12 * hump(clamp01((t - 0.3) / 0.7), 0.3));
  } else if (s.action === "throw") fins += 0.7 * Math.sin(s.time * 30) * hump(t, 0.5);
  else if (s.action === "pop") k.move("hips", 0, 0.06 * Math.sin(Math.PI * t), 0);
  else if (s.action === "dash") k.rot("hips", 0.16 * Math.sin(Math.PI * t));

  k.rot("hips", (-s.lookY * 0.5) * up, s.lookX * 0.55 * up + s.turn * 0.06, 0);
  // Asleep: settles on the ground, a little flattened, rolled to one side.
  k.squash(0.07 * s.sleep);
  k.rot("hips", 0.1 * s.sleep, 0, 0.1 * s.sleep);
  fins -= 0.35 * s.sleep;

  k.rot("finL", 0, 0.25 * fins, fins);
  // Beaten, the fin it lies on folds against the body.
  k.rot("finR", 0, -0.25 * fins, -fins - 1.3 * s.fallen);
  const wag = (0.2 + 0.35 * going) * up;
  k.rot("tail1", 0.1 * Math.sin(s.time * 2.1 + 1), wag * Math.sin(going > 0.3 ? beat - 0.6 : s.time * 2.4));
  k.rot("tail2", 0.1 * Math.sin(s.time * 2.1), wag * Math.sin(going > 0.3 ? beat - 1.5 : s.time * 2.4 - 0.9));
  k.rot("top1", 0.05 * Math.sin(s.time * 2.1 - 0.6), 0, 0.07 * Math.sin(s.time * 1.7));
  k.rot("top2", 0, 0, 0.1 * Math.sin(s.time * 1.7 - 0.8));
  k.update();
}
