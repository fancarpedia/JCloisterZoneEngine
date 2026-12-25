// The look-ahead of Medium and Hard compares different moves (round 29): a tile that looks the
// same turned round, or the ringmaster in place of a follower rated alike, is the same move again.
import { describe, expect, it } from "vitest";
import type { GameState } from "../game/state/GameState.js";
import { CommitMessage } from "../io/message/CommitMessage.js";
import { DeployMeepleMessage } from "../io/message/DeployMeepleMessage.js";
import { PassMessage } from "../io/message/PassMessage.js";
import { PlaceTileMessage } from "../io/message/PlaceTileMessage.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import { Position } from "../board/Position.js";
import { Rotation } from "../board/Rotation.js";
import { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import { Road } from "../feature/Road.js";
import { Field } from "../feature/Field.js";
import { Location } from "../board/Location.js";
import { distinctChains, raceOrder } from "./player/LookaheadAiPlayer.js";

const pos = new Position(1, 0);

/** A state that only knows the edges of the tile just placed. */
function board(mask: number): GameState {
  return { getPlacedTile: () => ({ getEdgePattern: () => ({ mask }) }) } as unknown as GameState;
}

function chain(score: number, mask: number, rotation: Rotation, ...moves: unknown[]) {
  const all = [new PlaceTileMessage("BA/RFr", rotation, pos), ...moves, new CommitMessage()];
  return { chain: all as unknown as ReplayableMessage[], before: board(mask), after: board(mask), score };
}

const on = (meeple: string, feature: unknown, loc: Location) =>
  new DeployMeepleMessage(new FeaturePointer(pos, feature as never, loc), meeple);

describe("the chains the look-ahead compares", () => {
  it("takes a move once: the tile turned round, the ringmaster for a follower", () => {
    const best = chain(5, 7, Rotation.R0, on("0.small.1", Road, Location.WE));
    const field = chain(4, 7, Rotation.R0, on("0.small.1", Field, Location.NL));
    const chains = distinctChains(
      [
        best,
        chain(5, 7, Rotation.R180, on("0.small.1", Road, Location.WE)),
        chain(5, 7, Rotation.R0, on("0.ringmaster.1", Road, Location.WE)),
        field,
      ],
      4,
    );
    expect(chains).toEqual([best, field]);
  });

  it("keeps other edges, another score and another place", () => {
    const all = [
      chain(5, 7, Rotation.R0, on("0.small.1", Road, Location.WE)),
      chain(5, 8, Rotation.R90, on("0.small.1", Road, Location.WE)),
      chain(4, 7, Rotation.R0, on("0.big.1", Road, Location.WE)),
      chain(4, 7, Rotation.R0, new PassMessage()),
    ];
    expect(distinctChains(all, 4)).toEqual(all);
    expect(distinctChains(all, 2)).toEqual(all.slice(0, 2));
  });
});

describe("the tiles tried while moves may drop out", () => {
  it("start in the middle of the pack and take each tile once", () => {
    expect(raceOrder(5)).toEqual([2, 0, 4, 1, 3]);
    expect(raceOrder(4)).toEqual([2, 0, 3, 1]);
    expect(raceOrder(1)).toEqual([0]);
    expect(raceOrder(0)).toEqual([]);
  });
});
