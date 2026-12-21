// The Donkey never moves onto the tile the Dragon stands on (nor stays where it is): its move
// options leave that tile out.
import { describe, it, expect } from "vitest";
import { HashSet } from "../../../../io/vavr/Set.js";
import { Position } from "../../board/Position.js";
import { DonkeyAction } from "../../action/DonkeyAction.js";
import { DonkeyCapability } from "./DonkeyCapability.js";
import type { GameState } from "../state/GameState.js";

function stateWith(donkey: Position | null, dragon: Position | null) {
  let appended: unknown = null;
  const tiles = [new Position(0, 0), new Position(1, 0), new Position(2, 0)];
  const state = {
    getNeutralFigures: () => ({
      getDonkey: () => ({ getId: () => "donkey.1" }),
      getDonkeyDeployment: () => donkey,
      getDragonDeployment: () => dragon,
    }),
    getPlacedTiles: () => ({ keySet: () => HashSet.ofAll(tiles) }),
    appendAction: (a: unknown) => {
      appended = a;
      return state;
    },
  };
  return { state: state as unknown as GameState, appended: () => appended as DonkeyAction | null };
}

const keys = (a: DonkeyAction | null) =>
  a === null ? [] : [...a.getOptions()].map((p) => `${(p as Position).x},${(p as Position).y}`).sort();

describe("Donkey: never onto the Dragon's tile", () => {
  it("the dragon's tile and the donkey's own are left out", () => {
    const s = stateWith(new Position(0, 0), new Position(2, 0));
    new DonkeyCapability().onActionPhaseEntered(s.state);
    expect(keys(s.appended())).toEqual(["1,0"]);
  });

  it("no dragon on the board: every other tile", () => {
    const s = stateWith(new Position(0, 0), null);
    new DonkeyCapability().onActionPhaseEntered(s.state);
    expect(keys(s.appended())).toEqual(["1,0", "2,0"]);
  });
});
