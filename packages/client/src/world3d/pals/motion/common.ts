import type { Skel } from "../skel.ts";
import { back, clamp01, hump, smooth, TAU, type PoseState } from "./state.ts";

/** Movements every plan shares: they act on the body as a whole. `floats` bodies do not rest on the ground. */
export function wholeBody(k: Skel, s: PoseState, floats: boolean): void {
  const { t } = s;
  const breath = Math.sin(s.time * TAU * (s.sleep > 0.5 ? 0.22 : 0.42));
  k.squash(-breath * (0.012 + 0.02 * s.sleep));

  // Wind-ups: crouch and lean away, trembling with effort.
  const tremble = (s.windup + s.stomp * 0.5 + s.cast * 0.6) * 0.0035;
  k.move("hips", Math.sin(s.time * 95) * tremble, 0, Math.cos(s.time * 81) * tremble);

  switch (s.action) {
    case "attack": {
      if (s.slam) break;
      const lunge = hump(t, 0.38);
      k.move("hips", 0, 0.035 * lunge, 0.26 * lunge);
      k.squash(-0.1 * lunge + 0.08 * hump(clamp01((t - 0.4) / 0.6), 0.4));
      s.mouth = Math.max(s.mouth, 1 - smooth(0.36, 0.48, t));
      break;
    }
    case "hurt": {
      const hit = Math.sin(Math.PI * clamp01(t * 1.5)) * (1 - t), rebound = Math.sin(TAU * t) * (1 - t);
      k.squash(0.13 * hit - 0.05 * Math.max(0, -rebound));
      k.move("hips", 0, 0, -0.07 * hump(t, 0.3));
      k.rot("hips", -0.16 * hump(t, 0.3), 0, 0.08 * Math.sin(t * 24) * (1 - t));
      break;
    }
    case "throw": {
      // A happy hop.
      const crouch = hump(clamp01(t / 0.25), 0.6), jump = Math.sin(Math.PI * clamp01((t - 0.2) / 0.6)), land = hump(clamp01((t - 0.78) / 0.22), 0.4);
      k.move("hips", 0, 0.2 * jump, 0);
      k.squash(0.1 * crouch - 0.07 * jump + 0.1 * land);
      k.rot("hips", 0, 0, 0.1 * Math.sin(t * TAU * 1.5) * jump);
      break;
    }
    case "dash": {
      const leap = Math.sin(Math.PI * t);
      k.squash(-0.13 * leap + 0.08 * hump(clamp01((t - 0.8) / 0.2), 0.5));
      if (!floats) k.move("hips", 0, 0.05 * leap, 0);
      break;
    }
    case "ko": {
      const fall = smooth(0, 0.62, t);
      s.fallen = fall;
      s.bump = 0.1 * Math.sin(Math.PI * fall) + 0.03 * Math.sin(Math.PI * clamp01((t - 0.62) / 0.38));
      k.rot("hips", 0, 0, 1.45 * fall);
      k.move("hips", -0.06 * fall, 0, 0);
      k.squash(0.06 * hump(clamp01((t - 0.55) / 0.45), 0.3));
      break;
    }
    case "vanish": {
      const left = 1 - smooth(0, 1, t);
      k.size("root", Math.max(0.001, left * (1 + 0.35 * Math.sin(Math.PI * t))));
      k.rot("root", 0, t * 2.4, 0);
      k.move("root", 0, 0.25 * t, 0);
      break;
    }
    case "pop":
      k.size("root", Math.max(0.001, back(t)));
      k.squash(-0.12 * Math.sin(Math.PI * t));
      break;
    case "": break;
  }
  // Dizzy: the head draws circles and the body follows late.
  if (s.dizzy > 0) {
    const a = s.time * 4.2;
    k.rot("hips", 0.07 * s.dizzy * Math.cos(a - 0.7), 0, 0.09 * s.dizzy * Math.sin(a - 0.7));
  }
}

/** Head: follows the look direction, sways when dizzy. */
export function headMoves(k: Skel, s: PoseState): void {
  const calm = 1 - s.sleep;
  // Chin up a little: the camera looks down on pals, and this shows it their faces.
  k.rot("head", (-0.09 - s.lookY * 0.8 + 0.02 * Math.sin(s.time * 1.7)) * calm, s.lookX * 0.8 * calm + s.turn * 0.05, 0.03 * Math.sin(s.time * 0.9) * calm);
  if (s.dizzy > 0) {
    const a = s.time * 4.2;
    k.rot("head", 0.15 * s.dizzy * Math.cos(a), 0, 0.2 * s.dizzy * Math.sin(a));
  }
}
