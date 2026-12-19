import { KingdomPalaceCapability } from "../../game/capability/KingdomPalaceCapability.js";
import type { AiCapability } from "./AiCapabilities.js";
import { AiTuning } from "./AiTuning.js";
import { finalScoringTerm } from "./FinalScoringAi.js";

/**
 * Kingdoms (element `kingdom-palace`): a palace makes a city of its player a capital; a completed
 * capital scores the completed cities around its fields at the end.
 *
 * level 1 - one rating: a kingdom is worth what the final scoring pays for it now.
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  kingdomKeep: 0.8, // weight of these points early in the game: the cities around it still grow or stay open
});

export const KingdomPalaceAiCapability: AiCapability = {
  id: "kingdom-palace",
  elements: ["kingdom-palace"],
  levels: {
    1: { terms: [finalScoringTerm(280, "kingdom-palace", KingdomPalaceCapability as never, "kingdom-palace", "kingdomKeep")] },
  },
  players: { easy: 1, medium: 1, hard: 1 },
};
