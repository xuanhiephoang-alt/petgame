import { farOf } from "../gait.ts";
import type { Skel } from "../skel.ts";
import { headMoves, wholeBody } from "./common.ts";
import { clamp01, hump, smooth, TAU, type PoseState } from "./state.ts";

/** Phase of each leg: diagonal pairs when walking, front pair then hind pair when running. */
const LEGS = [
  { up: "legFL1", low: "legFL2", walk: 0, run: 0, front: true, side: 1 },
  { up: "legFR1", low: "legFR2", walk: 0.5, run: 0.1, front: true, side: -1 },
  { up: "legBL1", low: "legBL2", walk: 0.5, run: 0.5, front: false, side: 1 },
  { up: "legBR1", low: "legBR2", walk: 0, run: 0.6, front: false, side: -1 },
];

export function quad(k: Skel, s: PoseState): void {
  const { t } = s, going = s.walk * (1 - s.sleep) * (1 - s.air), beat = s.phase * TAU;
  const trot = going * (1 - s.run), gallop = going * s.run;
  wholeBody(k, s, false);

  // Walking: two small bounces per cycle, hips and shoulders swing against each other.
  k.move("hips", 0.008 * trot * Math.sin(beat), s.gait.bounce * trot * Math.cos(beat * 2 + 0.6), 0);
  k.rot("hips", 0, 0.05 * trot * Math.sin(beat), 0.03 * trot * Math.sin(beat));
  k.rot("chest", 0.02 * trot * Math.sin(beat * 2), -0.07 * trot * Math.sin(beat), -0.04 * trot * Math.sin(beat));
  k.rot("head", 0.035 * trot * Math.sin(beat * 2 + 1), 0.03 * trot * Math.sin(beat), 0);
  // Running: the back arches and stretches, the body rocks and leaves the ground.
  const arch = Math.cos(beat);
  k.move("hips", 0, gallop * (0.028 + 0.034 * Math.sin(beat * 2 + 0.9)), 0);
  k.rot("hips", gallop * (0.09 * Math.sin(beat + 0.4) - 0.02), 0, 0);
  k.rot("spine", gallop * 0.1 * arch);
  k.rot("chest", gallop * (0.08 * arch - 0.03));
  k.rot("neck", gallop * (0.12 - 0.1 * arch));
  k.rot("head", gallop * (-0.1 - 0.1 * Math.sin(beat + 0.4)));

  // Wind-up of a bite: shoulders down, rump up, chin tucked.
  k.move("hips", 0, -0.03 * s.windup, -0.085 * s.windup);
  k.rot("hips", 0.12 * s.windup);
  k.rot("neck", 0.1 * s.windup);
  k.rot("head", -0.16 * s.windup);
  k.rot("tail1", 0.45 * s.windup);
  // Wind-up of a stomp: rears up on the hind legs.
  k.rot("hips", -0.52 * s.stomp);
  k.move("hips", 0, 0.06 * s.stomp, -0.04 * s.stomp);
  k.rot("head", 0.38 * s.stomp);
  // Casting: gathers itself, head thrown back, crest and tail flaring.
  k.move("hips", 0, -0.02 * s.cast, -0.03 * s.cast);
  k.rot("neck", -0.18 * s.cast);
  k.rot("head", -0.14 * s.cast);
  const flare = 1 + s.cast * (0.38 + 0.12 * Math.sin(s.time * 22));
  k.size("top1", flare);
  k.size("tail2", 1 + (flare - 1) * 0.7);

  let slam = 0;
  if (s.action === "attack") {
    if (s.slam) {
      // Comes down hard on the front paws.
      slam = 1 - smooth(0, 0.3, t);
      k.rot("hips", -0.52 * slam + 0.08 * hump(clamp01((t - 0.25) / 0.75), 0.25));
      k.move("hips", 0, 0.06 * slam - 0.035 * hump(clamp01((t - 0.25) / 0.75), 0.25), 0);
      k.squash(0.12 * hump(clamp01((t - 0.25) / 0.75), 0.25));
    } else {
      const bite = hump(t, 0.38);
      k.rot("neck", 0.2 * bite);
      k.rot("head", -0.34 * hump(t, 0.26) + 0.16 * hump(clamp01((t - 0.3) / 0.7), 0.3));
    }
  } else if (s.action === "hurt") {
    k.rot("head", 0.22 * hump(t, 0.3), 0, 0.16 * hump(t, 0.4));
  } else if (s.action === "throw") {
    k.rot("head", -0.25 * hump(t, 0.5));
    k.rot("tail1", 0, 0.5 * Math.sin(s.time * 26) * hump(t, 0.5));
  } else if (s.action === "ko") {
    k.rot("head", 0.1 * t, 0, 0.12 * t);
    // The ear it lies on folds along the head.
    k.rot("earR", 0, 0, 0.7 * s.fallen);
  }

  headMoves(k, s);
  // Asleep: lies on its belly, chin near the paws, tail curled round.
  k.move("hips", 0, -0.125 * s.sleep * (s.gait.crouch ?? 1), 0);
  k.rot("neck", 0.16 * s.sleep);
  k.rot("head", -0.06 * s.sleep, 0, 0.1 * s.sleep);
  k.move("head", 0, -0.045 * s.sleep, 0.02 * s.sleep);
  k.rot("tail1", 0.1 * s.sleep, 0.5 * s.sleep);
  k.size("tail2", 1 - 0.22 * s.sleep);
  k.size("top1", 1 - 0.2 * s.sleep);
  // In the air: nose up a little.
  k.move("hips", 0, 0.1 * s.air, 0);
  k.rot("hips", -0.1 * s.air);
  // The tail is never quite still.
  k.rot("tail1", 0, (0.1 + 0.16 * going) * Math.sin(s.time * (3 + 5 * going)) * (1 - s.sleep));
  k.rot("tail3", 0.07 * Math.sin(s.time * 7.3), 0.09 * Math.sin(s.time * 5.1 + 1));
  k.rot("top2", 0.08 * Math.sin(s.time * 6.7), 0, 0.12 * Math.sin(s.time * 5.3));

  k.update();
  const rear = Math.max(s.stomp, slam), tucked = Math.max(s.air, s.action === "dash" ? Math.sin(Math.PI * t) : 0);
  const hop = s.action === "throw" ? 0.2 * Math.sin(Math.PI * clamp01((t - 0.2) / 0.6)) : 0;
  const awake = (1 - s.sleep) * (1 - s.air), far = farOf(s.gait);
  for (let i = 0; i < LEGS.length; i++) {
    const leg = LEGS[i]!, foot = s.feet[i]!, up = k.find(leg.up), low = k.find(leg.low);
    foot.step(s, leg.walk + (leg.run - leg.walk) * s.run, s.gait.lift * (1 + 0.7 * s.run), far);
    // Lying on its side the legs simply stay with the body.
    if (s.action === "ko" || s.action === "vanish" || s.action === "pop") continue;
    let x = 0, y = foot.y * awake, z = foot.z * awake, pitch = foot.pitch * awake;
    const forward = leg.front ? 1 : -1;
    // Braced for a bite: paws apart.
    x += leg.side * 0.012 * (s.windup + s.cast);
    z += forward * 0.03 * s.windup;
    if (leg.front) {
      y += 0.27 * rear;
      z += 0.05 * rear;
      pitch += 0.7 * rear;
    }
    y += 0.13 * tucked + hop;
    z += forward * (0.1 * tucked) - (leg.front ? 0 : 0.03 * hop);
    pitch += (leg.front ? 0.3 : 0.6) * tucked + hop;
    // The paws are thick: with the legs folded, their heels would dip into the ground.
    y += 0.012 * s.sleep;
    x += leg.side * 0.022 * s.sleep;
    z += (leg.front ? 0.09 : 0.06) * s.sleep;
    k.plant(up, low, x, y, z, pitch);
  }
}
