import { restingMotion, type PalMotion } from "./types.ts";

/** Every movement a pal has, by the names of docs/design/3d.md §7.5. */
export const CLIPS = [
  "idle", "walk", "run", "jump", "fly", "bite", "windup", "stomp", "cast", "hurt", "dizzy", "sleep", "ko", "vanish", "pop", "cheer",
] as const;
export type Clip = (typeof CLIPS)[number];

/** Length of each in seconds. Action times match the 2D client, whose server messages they follow. */
export const CLIP_SECONDS: Record<Clip, number> = {
  idle: 4, walk: 1.6, run: 1, jump: 0.7, fly: 1.6, bite: 0.77, windup: 0.6, stomp: 1.1, cast: 1, hurt: 0.34, dizzy: 1.6, sleep: 4,
  ko: 0.6, vanish: 0.22, pop: 0.32, cheer: 0.9,
};

/** What the world would report during `clip`, `seconds` after it began. For the model viewer, the sheets and the tests. */
export function clipMotion(clip: Clip, seconds: number, out: PalMotion = restingMotion()): PalMotion {
  Object.assign(out, restingMotion());
  const t = Math.min(1, seconds / CLIP_SECONDS[clip]);
  const act = (action: PalMotion["action"], progress = t): void => {
    out.action = action;
    out.actionT = Math.min(1, Math.max(0, progress));
  };
  switch (clip) {
    case "walk": out.speed = 1.8; break;
    case "run": out.speed = 4; break;
    case "jump": act("dash"); out.speed = 3; out.air = Math.sin(t * Math.PI); break;
    case "fly": out.speed = 2; out.air = 1; break;
    case "windup": out.windup = "bite"; out.windupAge = seconds; break;
    case "bite":
      if (seconds < 0.45) {
        out.windup = "bite";
        out.windupAge = seconds;
      } else act("attack", (seconds - 0.45) / 0.32);
      break;
    case "stomp":
      if (seconds < 0.8) {
        out.windup = "stomp";
        out.windupAge = seconds;
      } else act("attack", (seconds - 0.8) / 0.3);
      break;
    case "cast":
      if (seconds < 0.75) {
        out.windup = "skill";
        out.windupAge = seconds;
        out.windupColor = 0xffc04a;
      } else act("attack", (seconds - 0.75) / 0.25);
      break;
    case "hurt": act("hurt"); out.flash = 1 - t; break;
    case "dizzy": out.dizzy = true; break;
    case "sleep": out.asleep = true; break;
    case "ko": act("ko"); break;
    case "vanish": act("vanish"); break;
    case "pop": act("pop"); break;
    case "cheer": act("throw"); break;
    case "idle": break;
  }
  return out;
}
