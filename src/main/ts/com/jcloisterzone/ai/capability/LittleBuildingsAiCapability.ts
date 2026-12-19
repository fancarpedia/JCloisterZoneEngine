import { LittleBuildingsCapability } from "../../game/capability/LittleBuildingsCapability.js";
import { withoutOpponentToken } from "./LookaheadAi.js";
import type { AiCapability } from "./AiCapabilities.js";

/**
 * Little Buildings (element `little-buildings`, rule `little-buildings-scoring`): a shed, a house
 * or a tower on the tile just laid adds points to the features of that tile.
 *
 * easy   - no rating of its own: a building is part of the feature's points, and the core rates the
 *          feature by them. Which building goes on the tile is a move of the search.
 * medium - not defined: falls down to easy.
 * combo  - the look-ahead does not search which building the opponent would add.
 */
export const LittleBuildingsAiCapability: AiCapability = {
  id: "little-buildings",
  elements: ["little-buildings"],
  rules: ["little-buildings-scoring"],
  levels: {
    easy: {},
    combo: { lookahead: withoutOpponentToken((token) => token instanceof LittleBuildingsCapability.LittleBuilding) },
  },
};
