import { LittleBuildingsCapability } from "../../game/capability/LittleBuildingsCapability.js";
import { withoutOpponentToken } from "./LookaheadAi.js";
import type { AiCapability } from "./AiCapabilities.js";

/**
 * Little Buildings (element `little-buildings`, rule `little-buildings-scoring`): a shed, a house
 * or a tower on the tile just laid adds points to the features of that tile.
 *
 * level 1 - no rating of its own: a building is part of the feature's points, and the core rates the
 *           feature by them. Which building goes on the tile is a move of the search.
 * level 2 - the look-ahead does not search which building the opponent would add.
 * Easy plays level 1, Medium and Hard play level 2.
 */
export const LittleBuildingsAiCapability: AiCapability = {
  id: "little-buildings",
  elements: ["little-buildings"],
  rules: ["little-buildings-scoring"],
  levels: {
    1: {},
    2: { lookahead: withoutOpponentToken((token) => token instanceof LittleBuildingsCapability.LittleBuilding) },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
