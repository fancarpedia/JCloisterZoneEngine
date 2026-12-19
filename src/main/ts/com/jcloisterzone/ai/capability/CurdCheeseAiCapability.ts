import { CurdCheeseCapability } from "../../game/capability/CurdCheeseCapability.js";
import type { AiCapability } from "./AiCapabilities.js";
import { AiTuning } from "./AiTuning.js";
import { finalScoringTerm } from "./FinalScoringAi.js";

/**
 * Olomouc Curd Cheese (element `curd-cheese`): one cheese a player, put into an enlarged city
 * instead of a meeple; it drives a follower out.
 *
 * level 1 - one rating: what the final scoring pays for the cheese now. Placing it and the follower
 *           it drives out are moves of the search.
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  cheeseKeep: 1.0, // weight of these points early in the game: what it pays does not change hands
});

export const CurdCheeseAiCapability: AiCapability = {
  id: "curd-cheese",
  elements: ["curd-cheese"],
  levels: {
    1: { terms: [finalScoringTerm(310, "curd-cheese", CurdCheeseCapability as never, "curd-cheese", "cheeseKeep")] },
  },
  players: { easy: 1, medium: 1, hard: 1 },
};
