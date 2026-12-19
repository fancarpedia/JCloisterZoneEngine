import { ClericCapability } from "../../game/capability/ClericCapability.js";
import type { AiCapability } from "./AiCapabilities.js";
import { AiTuning } from "./AiTuning.js";
import { finalScoringTerm } from "./FinalScoringAi.js";

/**
 * The Cleric of Cleric and Serf (element `cleric`): the tile goes to whoever has scored the most
 * cloisters, and cloister tokens to those who complete a cloister of somebody else.
 *
 * level 1 - one rating: the Cleric and the tokens are worth what the final scoring pays for them now,
 *           less while the game is young (the Cleric can still be taken).
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  clericKeep: 0.6, // weight of these points early in the game: the Cleric can still change hands
});

export const ClericAiCapability: AiCapability = {
  id: "cleric",
  elements: ["cleric"],
  levels: {
    1: { terms: [finalScoringTerm(260, "cleric", ClericCapability as never, "cleric", "clericKeep")] },
  },
  players: { easy: 1, medium: 1, hard: 1 },
};
