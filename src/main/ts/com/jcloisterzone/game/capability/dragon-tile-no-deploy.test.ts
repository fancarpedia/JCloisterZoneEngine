// No follower is placed on the tile the Dragon stands on — e.g. through a Magic Portal (owner's
// ruling 2026-12-27) — nor on a volcano in the turn it is placed; any other tile is fine.
import { describe, it, expect } from "vitest";
import { Position } from "../../board/Position.js";
import { DragonCapability } from "./DragonCapability.js";
import type { GameState } from "../state/GameState.js";

function stateWith(dragon: Position | null, lastPlaced: Position, volcano = false) {
  return {
    getNeutralFigures: () => ({ getDragonDeployment: () => dragon }),
    getLastPlaced: () => ({
      getPosition: () => lastPlaced,
      getTile: () => ({ hasModifier: () => volcano }),
    }),
  } as unknown as GameState;
}

describe("Dragon: no follower on its tile", () => {
  const cap = new DragonCapability();

  it("the dragon's tile is refused, others allowed", () => {
    const s = stateWith(new Position(2, 0), new Position(5, 5));
    expect(cap.isMeepleDeploymentAllowed(s, new Position(2, 0))).toBe(false);
    expect(cap.isMeepleDeploymentAllowed(s, new Position(1, 0))).toBe(true);
  });

  it("no dragon on the board: allowed", () => {
    expect(cap.isMeepleDeploymentAllowed(stateWith(null, new Position(5, 5)), new Position(2, 0))).toBe(true);
  });

  it("a volcano placed this turn: refused", () => {
    expect(cap.isMeepleDeploymentAllowed(stateWith(null, new Position(3, 3), true), new Position(3, 3))).toBe(false);
  });
});
