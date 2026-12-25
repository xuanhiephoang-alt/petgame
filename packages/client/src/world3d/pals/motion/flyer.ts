import type { Skel } from "../skel.ts";
import { headMoves, wholeBody } from "./common.ts";
import { clamp01, hump, smooth, TAU, type PoseState } from "./state.ts";

/** Hovers on fluttering wings; every beat lifts the body a little. */
export function flyer(k: Skel, s: PoseState): void {
  const { t } = s, up = 1 - s.sleep, down = s.action === "ko" ? 1 - smooth(0, 0.6, t) : 1;
  // Beaten in flight, it no longer leans into it: feelers first, their lights would end up in the ground.
  const going = s.walk * up * down;
  wholeBody(k, s, true);

  // Slow, dreamy strokes when hovering, faster ones when it hurries.
  const beat = s.time * TAU * 2.3 + s.phase * TAU * 0.7;
  let stroke = Math.sin(beat), size = 0.42 + 0.12 * s.run + 0.2 * s.cast;
  k.move("hips", 0, (0.1 + 0.022 * Math.sin(s.time * 1.9) - 0.013 * Math.cos(beat) + 0.03 * s.cast) * up * down + 0.05 * s.air, 0);
  k.move("hips", 0.012 * Math.sin(s.time * 1.3) * up, 0, 0);
  k.rot("hips", 0.05 * Math.sin(s.time * 1.5) * up + going * (0.16 + 0.24 * s.run), 0, 0.045 * Math.sin(s.time * 1.2) * up);
  k.rot("head", -going * (0.14 + 0.2 * s.run));

  // Where the wings rest: 0 spread as drawn, 1 swept back.
  let back = 0.25 * s.run * going + 0.55 * s.windup, lift = 0;
  k.move("hips", 0, 0.03 * s.windup, -0.09 * s.windup);
  k.rot("hips", -0.18 * s.windup);
  k.rot("head", 0.1 * s.windup);
  k.move("hips", 0, 0.17 * s.stomp, 0);
  lift += 0.4 * s.stomp + 0.15 * s.cast;
  k.rot("hips", -0.1 * s.cast);

  if (s.action === "attack") {
    if (s.slam) {
      const high = 1 - smooth(0, 0.3, t), low = hump(clamp01((t - 0.22) / 0.78), 0.22);
      k.move("hips", 0, 0.17 * high - 0.07 * low, 0);
      k.squash(0.13 * low);
      lift += 0.4 * high - 0.35 * low;
    } else {
      k.rot("hips", 0.3 * hump(t, 0.38));
      k.rot("head", -0.3 * hump(t, 0.3));
      back += 0.6 * hump(t, 0.34);
    }
  } else if (s.action === "hurt") {
    k.rot("head", 0.16 * hump(t, 0.3), 0, 0.12 * hump(t, 0.4));
    back -= 0.3 * hump(t, 0.3);
  } else if (s.action === "throw") size += 0.25 * hump(t, 0.5);
  else if (s.action === "dash") back += 0.8 * Math.sin(Math.PI * t);
  else if (s.action === "pop") k.move("hips", 0, 0.06 * Math.sin(Math.PI * t), 0);

  headMoves(k, s);
  // Asleep: sits on the ground, wings folded behind it like a cloak, chin on its collar.
  k.move("hips", 0, -0.03 * s.sleep, 0);
  k.rot("head", 0.2 * s.sleep, 0, 0.08 * s.sleep);
  back += 0.62 * s.sleep;
  lift -= 0.12 * s.sleep;
  size *= up * down;
  stroke *= size;
  // Beaten, the wings fall shut, and the one it lies on lies flat behind the back.
  back += 0.75 * s.fallen;

  const late = Math.sin(beat - 0.7) * size;
  k.rot("wingL1", 0, 0.85 * back - 0.75 * stroke, lift + 0.16 * stroke);
  k.rot("wingR1", 0, -0.85 * back + 0.75 * stroke, -lift - 0.16 * stroke);
  k.rot("wingL2", 0, 0.7 * back - 0.6 * late, 0.5 * lift + 0.1 * late);
  k.rot("wingR2", 0, -0.7 * back + 0.6 * late, -0.5 * lift - 0.1 * late);

  const sway = Math.sin(s.time * 1.7);
  k.rot("antL1", 0.05 * sway + 0.25 * s.sleep, 0, 0.05 * Math.sin(s.time * 1.3) - 0.2 * s.windup);
  k.rot("antR1", 0.05 * sway + 0.25 * s.sleep, 0, -0.05 * Math.sin(s.time * 1.3 + 0.6) + 0.2 * s.windup);
  k.rot("antL2", 0, 0, 0.07 * Math.sin(s.time * 1.7 - 0.9) - 0.2 * s.sleep);
  k.rot("antR2", 0, 0, -0.07 * Math.sin(s.time * 1.7 - 1.2) + 0.2 * s.sleep);
  const arms = 0.12 * Math.sin(s.time * 2.1) - 0.6 * s.cast - (s.action === "throw" ? 1 * hump(t, 0.5) : 0);
  k.rot("armL", arms, 0, 0.35 * s.cast);
  k.rot("armR", arms, 0, -0.35 * s.cast);
  // Legs dangle, and trail behind in flight.
  const dangle = (0.12 + 0.45 * going) * up;
  k.rot("legL", dangle + 0.08 * Math.sin(s.time * 2.3) * up - 0.9 * s.sleep);
  k.rot("legR", dangle + 0.08 * Math.sin(s.time * 2.3 + 1.2) * up - 0.9 * s.sleep);
  k.update();
}
