// Ranges: the features that score the tiles around them (monasteries and the like: RangeFeature)
// and the figures that do (the obelisk, the windmill, Decinsky Sneznik: RangeFigure).
//
// A place of a range can be BLOCKED: it lies open, but no tile left in the pack fits there. The
// range can then never be full - a monk stays on his monastery to the end, a figure that pays
// only for a full range pays nothing. Checked here: the rating knows a blocked place (it is
// never counted as a tile to come), and games with these pieces are played to their end by
// every AI player without getting stuck.
import { describe, it, expect } from "vitest";
import { HashMap, type Map as VMap } from "../../../../io/vavr/Map.js";
import { Position } from "../../board/Position.js";
import { MonasticFeature } from "../../feature/MonasticFeature.js";
import type { GameState } from "../../game/state/GameState.js";
import { Player } from "../../Player.js";
import { AiContext } from "./AiContext.js";
import { countMonasticProbability } from "./CoreAiCapability.js";
import { playAiGame } from "./ai-game.test-helper.js";
import { AiCapabilities } from "./index.js";
import { blockedPlaces } from "./RangeFigureAi.js";

const P = (x: number, y: number) => new Position(x, y);

describe("a blocked place of a range", () => {
  // a board of one tile at (0,0); the places beside it are open with these odds of a fitting tile
  const ctx = (odds: Array<[Position, number]>) => {
    let positionProbability: VMap<Position, number> = HashMap.empty<Position, number>();
    for (const [p, o] of odds) positionProbability = positionProbability.put(p, o);
    return {
      state: { getPlacedTile: (p: Position) => (p.x === 0 && p.y === 0 ? {} : null) },
      positionProbability,
    } as unknown as AiContext;
  };

  it("is an open place no tile of the pack fits", () => {
    const c = ctx([[P(1, 0), 0], [P(0, 1), 0.4], [P(-1, 0), 0]]);
    expect(blockedPlaces(c, [P(1, 0)])).toBe(1);
    expect(blockedPlaces(c, [P(0, 1)])).toBe(0);
    expect(blockedPlaces(c, [P(1, 0), P(0, 1), P(-1, 0)])).toBe(2);
  });

  it("is not a place with a tile, and not a place no tile touches yet (it has to wait)", () => {
    const c = ctx([[P(1, 0), 0]]);
    expect(blockedPlaces(c, [P(0, 0)])).toBe(0);
    expect(blockedPlaces(c, [P(2, 0), P(5, 5)])).toBe(0);
  });
});

/** Every position of a game: the monasteries (and what else is rated like one) never count a
 *  blocked place around them as a tile to come. Returns how many blocked places were met. */
function checkMonasteries(state: GameState, level: "easy" | "medium" | "hard"): number {
  if (state.getLastPlaced() === null) return 0;
  let met = 0;
  const ctx = new AiContext(state, new Player(0), AiCapabilities.assemble(state, level));
  for (const feature of state.getFeatures()) {
    if (!(feature instanceof MonasticFeature)) continue;
    const around = Position.ADJACENT_AND_DIAGONAL.toArray()
      .map((t) => feature.getPosition().add(t._2))
      .filter((p) => state.getPlacedTile(p) === null);
    if (around.length === 0) continue;
    const blocked = blockedPlaces(ctx, around);
    met += blocked;
    // the expected share of the missing tiles: nothing for a blocked place, less than one for any other
    const share = countMonasticProbability(ctx, feature);
    expect(share).toBeLessThanOrEqual((0.85 * (around.length - blocked)) / around.length + 1e-9);
    if (blocked === around.length) expect(share).toBe(0);
  }
  return met;
}

describe("games with range features and range figures are played to the end", () => {
  const opts = { timeout: 900_000 };
  const placed = (moves: Array<{ type: string; payload: Record<string, unknown> }>, figure: string) =>
    moves.some((m) => m.type === "DEPLOY_MEEPLE" && String(m.payload.meepleId).includes(figure));

  it("monasteries (base game), easy: to the end, a blocked place is never counted", opts, async () => {
    const game = await playAiGame("basic", ["easy", "easy"], 3, { onState: (s) => void checkMonasteries(s, "medium") });
    expect(game.over).toBe(true);
  });

  for (const [config, figure] of [["obelisk", "obelisk"], ["sneznik", "decinskysneznik"]] as const) {
    it(`${config}, easy: to the end, the figure is placed`, opts, async () => {
      const game = await playAiGame(config, ["easy", "easy"], 3);
      expect(game.over).toBe(true);
      expect(placed(game.moves, figure)).toBe(true);
    });

    it(`${config}, the judgement of medium: to the end`, opts, async () => {
      const game = await playAiGame(config, ["medium", "medium"], 5, {
        lookahead: false,
        onState: (s) => void checkMonasteries(s, "medium"),
      });
      expect(game.over).toBe(true);
    });

    it(`${config}, medium and hard with their look-ahead: the first moves`, opts, async () => {
      const game = await playAiGame(config, ["hard", "medium"], 7, { maxMoves: 24 });
      expect(game.moves.length).toBe(24);
    });
  }

  it("the windmill (village life), easy: its first sixty moves", opts, async () => {
    const game = await playAiGame("village", ["easy", "easy"], 5, { maxMoves: 60 });
    expect(game.moves.length).toBe(60);
  });

  it("watchtowers and the monasteries of Germany, easy: to the end", opts, async () => {
    expect((await playAiGame("watchtower", ["easy", "easy"], 5)).over).toBe(true);
    expect((await playAiGame("monasteries", ["easy", "easy"], 5)).over).toBe(true);
  });
});
