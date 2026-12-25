import type { SkillDef, Vec2 } from "@petgame/shared";

/**
 * Outline of a mark on the ground (world px): a circle; a fan (`half` its half angle, rad); or a strip with round
 * ends, `length` long. Fans and strips start at (x, y) and point along `angle`.
 */
export interface MarkShape {
  kind: "circle" | "fan" | "strip";
  x: number;
  y: number;
  radius: number;
  angle: number;
  half: number;
  length: number;
}

export const circle = (x: number, y: number, radius: number): MarkShape => ({ kind: "circle", x, y, radius, angle: 0, half: 0, length: 0 });

/** What a skill covers, exactly as the server counts it (inSkillArea in shared/skills.ts); undefined when it hits nobody. */
export function skillMark(skill: SkillDef, from: Vec2, aim: Vec2): MarkShape | undefined {
  const angle = Math.atan2(aim.y - from.y, aim.x - from.x), radius = skill.radius ?? 0;
  switch (skill.shape) {
    case "heal":
    case "shield":
      return undefined;
    case "nova":
      return circle(from.x, from.y, radius);
    case "cone":
      return { kind: "fan", x: from.x, y: from.y, radius: skill.range ?? 0, angle, half: ((skill.angle ?? 60) * Math.PI) / 360, length: 0 };
    case "wave":
      return { kind: "strip", x: from.x, y: from.y, radius, angle, half: 0, length: skill.range ?? Math.hypot(aim.x - from.x, aim.y - from.y) };
    default:
      return circle(aim.x, aim.y, radius);
  }
}

/** Distance (px) from the outline, negative inside: what the shader of marks.ts draws, kept the same there. */
export function markDistance(m: MarkShape, x: number, y: number): number {
  const dx = x - m.x, dy = y - m.y;
  if (m.kind === "circle") return Math.hypot(dx, dy) - m.radius;
  const along = dx * Math.cos(m.angle) + dy * Math.sin(m.angle), side = Math.abs(dy * Math.cos(m.angle) - dx * Math.sin(m.angle));
  if (m.kind === "strip") return Math.hypot(along - Math.max(0, Math.min(m.length, along)), side) - m.radius;
  const c = Math.cos(m.half), s = Math.sin(m.half), t = Math.max(0, Math.min(m.radius, along * c + side * s));
  return Math.max(Math.hypot(along, side) - m.radius, Math.hypot(along - c * t, side - s * t) * Math.sign(side * c - along * s));
}
