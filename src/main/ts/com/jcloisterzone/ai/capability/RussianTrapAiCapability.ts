import { RussianPromosTrapCapability } from "../../game/capability/RussianPromosTrapCapability.js";
import type { AiCapability } from "./AiCapabilities.js";
import { AiTuning } from "./AiTuning.js";
import { finalScoringTerm } from "./FinalScoringAi.js";

/**
 * The Russian promos (element `russian-trap`): Vodyanoy and Solovei Razboynik trap the followers
 * next to them; Vodyanoy costs points at the end.
 *
 * level 1 - one rating: what the final scoring would take now counts against the trapped player.
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  trapKeep: 0.5, // weight of these points early in the game: a trapped follower is often freed again
});

export const RussianTrapAiCapability: AiCapability = {
  id: "russian-trap",
  elements: ["russian-trap"],
  levels: {
    1: { terms: [finalScoringTerm(250, "russian-trap", RussianPromosTrapCapability as never, "russian-trap", "trapKeep")] },
  },
  players: { easy: 1, medium: 1, hard: 1 },
};
