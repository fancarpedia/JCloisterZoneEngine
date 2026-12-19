import { GoldminesCapability } from "../../game/capability/GoldminesCapability.js";
import type { AiCapability } from "./AiCapabilities.js";
import { AiTuning } from "./AiTuning.js";
import { finalScoringTerm } from "./FinalScoringAi.js";

/**
 * Gold pieces of the Goldmines (element `gold`): a goldmine tile puts gold on itself and a
 * neighbour; whoever scores a feature there shares the gold, and the gold held pays at the end
 * (1 to 4 points a piece, the more pieces the more each is worth).
 *
 * level 1 - one rating: the gold a player holds is worth what the final scoring pays for it now.
 *           Gold is never lost again, so it counts in full from the start.
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  goldKeep: 1.0, // weight of these points early in the game: gold in hand stays in hand
});

export const GoldAiCapability: AiCapability = {
  id: "gold",
  elements: ["gold"],
  levels: {
    1: { terms: [finalScoringTerm(230, "gold", GoldminesCapability as never, "gold", "goldKeep")] },
  },
  players: { easy: 1, medium: 1, hard: 1 },
};
