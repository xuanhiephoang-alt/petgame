import { describe, expect, it } from "vitest";
import { SKILL_DEFS, inSkillArea } from "@petgame/shared";
import { circle, markDistance, skillMark } from "./markShapes.ts";

const from = { x: 300, y: 200 }, aim = { x: 388, y: 137 };

describe("skillMark", () => {
  it("covers exactly the points the server hits, for every skill", () => {
    for (const skill of SKILL_DEFS) {
      const mark = skillMark(skill, from, aim);
      let inside = 0;
      for (let x = 60; x <= 640; x += 3) {
        for (let y = -40; y <= 440; y += 3) {
          const hit = inSkillArea(skill, from, aim, { x, y }), d = mark ? markDistance(mark, x, y) : Infinity;
          if (hit) inside++;
          // On the line itself either answer is right.
          if (Math.abs(d) > 0.01) expect(d < 0, `${skill.id} at ${x}, ${y}: ${d} px`).toBe(hit);
        }
      }
      expect(inside > 0, skill.id).toBe(!!mark);
    }
  });
});

describe("markDistance", () => {
  it("tells how far from the edge a point is", () => {
    expect(markDistance(circle(10, 10, 40), 10, 60)).toBeCloseTo(10);
    expect(markDistance(circle(10, 10, 40), 10, 20)).toBeCloseTo(-30);
    const strip = { kind: "strip", x: 0, y: 0, radius: 20, angle: Math.PI / 2, half: 0, length: 100 } as const;
    expect(markDistance(strip, 25, 50)).toBeCloseTo(5);
    expect(markDistance(strip, 0, 130)).toBeCloseTo(10);
    const fan = { kind: "fan", x: 0, y: 0, radius: 100, angle: 0, half: Math.PI / 4, length: 0 } as const;
    expect(markDistance(fan, 110, 0)).toBeCloseTo(10);
    expect(markDistance(fan, 0, 50)).toBeCloseTo(50 * Math.SQRT1_2);
  });
});
