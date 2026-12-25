import { expect, it } from "vitest";
import { shareDetail } from "./crowd.ts";

it("gives the detailed model to the nearest few in reach", () => {
  const crowd = [90, 10, 400, 50, 30].map((away) => ({ away, root: { visible: true }, on: true, detail(on: boolean) { this.on = on; } }));
  const detailed = () => crowd.filter((c) => c.on).map((c) => c.away);
  shareDetail(crowd, 2, 300);
  expect(detailed()).toEqual([10, 30]);
  shareDetail(crowd, 9, 300);
  expect(detailed()).toEqual([90, 10, 50, 30]);
  shareDetail(crowd, 0, 300);
  expect(detailed()).toEqual([]);
});
