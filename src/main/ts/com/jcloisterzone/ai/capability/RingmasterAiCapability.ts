import { Acrobats } from "../../feature/Acrobats.js";
import { Circus } from "../../feature/Circus.js";
import type { Position } from "../../board/Position.js";
import type { GameState } from "../../game/state/GameState.js";
import type { AiCapability } from "./AiCapabilities.js";

/**
 * The ringmaster of Under the Big Top (element `ringmaster`).
 *
 * A follower that scores 2 points more for every circus and acrobats space on its own tile and
 * the eight around it, when its feature is scored (at the end too).
 *
 * level 1 - no rating of its own: the bonus is part of the points the engine counts for the
 *           feature, and the core reads those - so a ringmaster next to circus and acrobats
 *           spaces is already worth more than a plain follower there. (A rating here counted
 *           the bonus twice and lost: 31 % of 40 games against playing without it.)
 *           `ringmasterSpaces` is kept for the magic portal: the positions of a feature next to
 *           these spaces are the ones worth looking at.
 * Easy, Medium and Hard play level 1.
 */

/** The circus and acrobats spaces on the tile at `pos` and the eight tiles around it. */
export function ringmasterSpaces(state: GameState, pos: Position): number {
  let n = 0;
  const tiles = state.getAdjacentAndDiagonalTiles(pos).toArray();
  const own = state.getPlacedTile(pos);
  if (own !== null) tiles.push(own);
  for (const tile of tiles) {
    for (const feature of tile.getTile().getInitialFeatures().values()) {
      if (feature instanceof Circus || feature instanceof Acrobats) n += 1;
    }
  }
  return n;
}

export const RingmasterAiCapability: AiCapability = {
  id: "ringmaster",
  elements: ["ringmaster"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
