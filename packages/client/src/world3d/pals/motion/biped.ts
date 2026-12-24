import { farOf } from "../gait.ts";
import type { Skel } from "../skel.ts";
import { headMoves, wholeBody } from "./common.ts";
import { clamp01, hump, smooth, TAU, type PoseState } from "./state.ts";

const LEGS = [{ up: "legL1", low: "legL2", phase: 0, side: 1 }, { up: "legR1", low: "legR2", phase: 0.5, side: -1 }];

export function biped(k: Skel, s: PoseState): void {
  const { t } = s, going = s.walk * (1 - s.sleep) * (1 - s.air), beat = s.phase * TAU;
  wholeBody(k, s, false);

  // Waddle: leans over the foot that carries it, one bounce per step.
  const sway = Math.sin(beat - 0.5);
  k.move("hips", 0.02 * going * sway, going * (s.gait.bounce * (1 + 0.5 * s.run)) * Math.cos(beat * 2 + 0.8), 0);
  k.rot("hips", going * (0.05 + 0.2 * s.run), 0.1 * going * Math.sin(beat), -0.085 * going * sway * (1 - 0.4 * s.run));
  k.rot("chest", 0, -0.12 * going * Math.sin(beat), 0.05 * going * sway);
  k.rot("head", going * (-0.03 - 0.14 * s.run + 0.03 * Math.sin(beat * 2)), 0.05 * going * Math.sin(beat), 0.05 * going * sway);
  const swing = Math.sin(beat + 0.3) * going * (0.45 + 0.5 * s.run);
  // Arms: they hang a little away from the body; positive x swings the hand back.
  let armX = 0, armOut = 0.05 * Math.sin(s.time * 2.6);
  armOut += going * (0.12 + 0.35 * s.run);

  k.move("hips", 0, -0.02 * s.windup, -0.05 * s.windup);
  k.rot("hips", 0.13 * s.windup);
  k.rot("head", -0.12 * s.windup);
  armX += 0.7 * s.windup;
  armOut += 0.35 * s.windup;
  // Stomp: stretches up tall, arms overhead.
  k.move("hips", 0, 0.05 * s.stomp, 0);
  k.squash(-0.07 * s.stomp);
  armOut += 1.7 * s.stomp;
  // Casting: arms spread, head up, tail and ears up.
  k.rot("head", -0.16 * s.cast);
  k.move("hips", 0, -0.012 * s.cast, 0);
  armOut += (0.85 + 0.1 * Math.sin(s.time * 24)) * s.cast;
  k.rot("tail1", -0.25 * s.cast);
  k.size("top1", 1 + 0.18 * s.cast);

  if (s.action === "attack") {
    if (s.slam) {
      const up = 1 - smooth(0, 0.3, t), low = hump(clamp01((t - 0.2) / 0.8), 0.25);
      k.squash(-0.07 * up + 0.16 * low);
      k.move("hips", 0, 0.05 * up - 0.02 * low, 0);
      armOut += 1.7 * up;
    } else {
      k.rot("hips", 0.22 * hump(t, 0.38));
      k.rot("head", -0.3 * hump(t, 0.28) + 0.16 * hump(clamp01((t - 0.3) / 0.7), 0.3));
      armX += 0.9 * hump(t, 0.38);
      armOut += 0.3 * hump(t, 0.38);
    }
  } else if (s.action === "hurt") {
    k.rot("head", 0.2 * hump(t, 0.3), 0, 0.14 * hump(t, 0.4));
    armOut += 0.7 * hump(t, 0.3);
  } else if (s.action === "throw") {
    armOut += 2 * hump(t, 0.5);
    k.rot("head", -0.16 * hump(t, 0.5));
  } else if (s.action === "dash") {
    k.rot("hips", 0.3 * Math.sin(Math.PI * t));
    armX += 1.1 * Math.sin(Math.PI * t);
    armOut += 0.4 * Math.sin(Math.PI * t);
  } else if (s.action === "ko") {
    armOut += 0.8 * smooth(0, 0.6, t);
    // The ear it lies on folds along the head.
    k.rot("earR", 0, 0, -0.8 * s.fallen);
  }

  headMoves(k, s);
  // A big round head on a small body: chin up further, or the camera sees mostly forehead and a frown.
  k.rot("head", -0.13 * (1 - s.sleep));
  // Asleep: sits down, chin on the chest.
  k.move("hips", 0, -0.055 * s.sleep, -0.02 * s.sleep);
  k.rot("hips", -0.05 * s.sleep);
  k.rot("chest", 0.08 * s.sleep);
  k.rot("head", 0.24 * s.sleep, 0, 0.1 * s.sleep);
  armX -= 0.35 * s.sleep;
  k.move("hips", 0, 0.08 * s.air, 0);
  armOut += 0.9 * s.air;
  armX += 0.25 * s.air;

  k.rot("armL", armX - swing, 0, armOut);
  k.rot("armR", armX + swing, 0, -armOut * (1 - s.fallen) + 0.45 * s.fallen);
  // The tail draws slow curls.
  k.rot("tail1", 0.05 * Math.sin(s.time * 1.9), 0.14 * Math.sin(s.time * 1.6) + 0.12 * going * Math.sin(beat));
  k.rot("tail2", 0.05 * Math.sin(s.time * 1.9 - 0.7), 0.16 * Math.sin(s.time * 1.6 - 0.7));
  k.rot("tail3", 0.06 * Math.sin(s.time * 1.9 - 1.4), 0.18 * Math.sin(s.time * 1.6 - 1.4));
  k.rot("tail4", 0.06 * Math.sin(s.time * 1.9 - 2.1), 0.2 * Math.sin(s.time * 1.6 - 2.1));

  k.update();
  const tucked = Math.max(s.air, s.action === "dash" ? Math.sin(Math.PI * t) : 0);
  const hop = s.action === "throw" ? 0.2 * Math.sin(Math.PI * clamp01((t - 0.2) / 0.6)) : 0;
  const awake = (1 - s.sleep) * (1 - s.air), far = farOf(s.gait);
  for (let i = 0; i < LEGS.length; i++) {
    const leg = LEGS[i]!, foot = s.feet[i]!;
    foot.step(s, leg.phase, s.gait.lift * (1 + 0.6 * s.run), far);
    if (s.action === "ko" || s.action === "vanish" || s.action === "pop") continue;
    const x = leg.side * 0.02 * s.sleep;
    const y = foot.y * awake + 0.07 * tucked + hop + 0.018 * s.sleep;
    const z = foot.z * awake - 0.03 * tucked + 0.075 * s.sleep;
    // Seated, the soles face forward.
    k.plant(k.find(leg.up), k.find(leg.low), x, y, z, foot.pitch * awake + 0.5 * tucked + 1.4 * hop - 0.75 * s.sleep);
  }
}
