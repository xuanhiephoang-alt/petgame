import { describe, expect, it } from "vitest";
import { OwnedPal, Player } from "@petgame/shared";
import { followerOf } from "./party.ts";

/** A player with `count` pals (ids p0, p1, ...). */
function playerWith(count: number): Player {
  const player = new Player();
  for (let i = 0; i < count; i++) {
    const pal = new OwnedPal();
    pal.id = `p${i}`;
    pal.speciesId = "leafkit";
    player.pals.push(pal);
  }
  return player;
}

describe("followerOf", () => {
  it("is nothing while no pal follows", () => {
    const player = playerWith(2);
    player.activePalId = "";
    expect(followerOf(player)).toBeUndefined();
  });

  it("is the pal the id names, not the first one", () => {
    const player = playerWith(3);
    player.activePalId = "p1";
    expect(followerOf(player)?.id).toBe("p1");
  });

  it("is nothing when the id is no longer in the party", () => {
    const player = playerWith(2);
    player.activePalId = "gone";
    expect(followerOf(player)).toBeUndefined();
  });
});
