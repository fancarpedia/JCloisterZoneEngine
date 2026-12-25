// The shortcuts of the AI's rating (round 39) give what the long way gives.
import { describe, expect, it } from "vitest";
import { LinkedHashMap } from "../../../../io/vavr/Map.js";
import type { Position } from "../../board/Position.js";
import { TileFeature } from "../../feature/TileFeature.js";
import type { GameState } from "../../game/state/GameState.js";
import type { PlacedTile } from "../../game/state/PlacedTile.js";
import { Player } from "../../Player.js";
import { playAiGame } from "./ai-game.test-helper.js";
import { AiContext } from "./AiContext.js";
import { AiCapabilities } from "./index.js";

/** The free places of the same tiles in a map that nothing is known about. */
function countAfresh(state: GameState): string[] {
  let tiles = LinkedHashMap.empty<Position, PlacedTile>();
  for (const t of state.getPlacedTiles()) tiles = tiles.put(t._1, t._2) as typeof tiles;
  return list(state.setPlacedTiles(tiles));
}

function list(state: GameState): string[] {
  return state
    .getAvailablePlacements()
    .toArray()
    .map((t) => `${t._1.x},${t._1.y} ${t._2.mask}`);
}

describe("shortcuts of the rating", () => {
  it.each(["basic", "bcb", "gamblers"])("%s", { timeout: 60_000 }, async (config) => {
    const states: GameState[] = [];
    await playAiGame(config, ["easy", "easy"], 4, { lookahead: false, onState: (s: GameState) => void states.push(s) });
    expect(states.length).toBeGreaterThan(20);
    let withFigures = 0;
    for (const state of states) {
      expect(list(state)).toEqual(countAfresh(state));
      const ctx = new AiContext(state, new Player(0), AiCapabilities.assemble(state, "medium"));
      const near = ctx.featuresWithFigures();
      withFigures += near.length;
      // the ones left out have nobody on them; the others keep their order
      const all = state.getFeatures().toArray();
      const inOrder = all.filter((f) => near.includes(f));
      expect(inOrder.length === near.length && inOrder.every((f, i) => f === near[i])).toBe(true);
      for (const f of all) {
        if (f instanceof TileFeature && !near.includes(f)) expect(f.getMeeples2(state).isEmpty()).toBe(true);
      }
    }
    expect(withFigures).toBeGreaterThan(0);
  });
});
