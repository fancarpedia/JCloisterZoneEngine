import type { Stream } from "../../../../../io/vavr/SeqTypes.js";
import type { GameState } from "../../state/GameState.js";
import type { PlacedTile } from "../../state/PlacedTile.js";

/**
 * Trait: a special figure that scores an area of tiles (Obelisk, Windmill, Děčínský Sněžník) and
 * so also scores the little buildings standing on those tiles — as a feature does (Little
 * Buildings: +1 each, or +3/+2/+1 for tower/house/shed with the 3/2/1 rule), in the same scoring.
 * Duck-typed like {@link FlowersBonusAffected}; LittleBuildingsCapability adds the points
 * (appendSpecialFiguresBonusPoints).
 */
export interface LittleBuildingsBonusAffected {
  isLittleBuildingsBonusAffected(): true;
  /** the tiles whose little buildings count: the figure's scoring area */
  getRangeTiles(state: GameState): Stream<PlacedTile>;
  /** the name of the points line the bonus is shown on: the figure's own score name */
  getLittleBuildingsExprName(): string;
  /** false: the figure gets no little-building points in the final scoring (Děčínský Sněžník,
   *  which scores nothing at the end) */
  isLittleBuildingsBonusAtFinal(): boolean;
}

export function isInstanceOfLittleBuildingsBonusAffected(f: unknown): f is LittleBuildingsBonusAffected {
  return typeof (f as { isLittleBuildingsBonusAffected?: unknown } | null)?.isLittleBuildingsBonusAffected === "function";
}
