import { CurdCheeseCapability } from "../../game/capability/CurdCheeseCapability.js";
import type { AiCapability } from "./AiCapabilities.js";
import { AiTuning } from "./AiTuning.js";
import { finalScoringTerm } from "./FinalScoringAi.js";

/**
 * Olomouc Curd Cheese (element `curd-cheese`): one cheese a player, put into an enlarged city
 * instead of a meeple; it drives a follower out.
 *
 * easy   - one rating: what the final scoring pays for the cheese now. Placing it and the follower
 *          it drives out are moves of the search.
 * medium, combo - not defined: fall down to easy.
 */

AiTuning.define({
  cheeseKeep: 1.0, // weight of these points early in the game: what it pays does not change hands
});

export const CurdCheeseAiCapability: AiCapability = {
  id: "curd-cheese",
  elements: ["curd-cheese"],
  levels: {
    easy: { terms: [finalScoringTerm(310, "curd-cheese", CurdCheeseCapability as never, "curd-cheese", "cheeseKeep")] },
  },
};
