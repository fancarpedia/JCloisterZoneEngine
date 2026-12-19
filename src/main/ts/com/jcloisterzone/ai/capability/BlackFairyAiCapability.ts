import { BlackFairy } from "../../figure/neutral/BlackFairy.js";
import { withoutOpponentFigure } from "./LookaheadAi.js";
import type { AiCapability } from "./AiCapabilities.js";

/**
 * The black fairy (element `black-fairy`, rule `black-fairy-placement`).
 *
 * easy   - no rating of its own: moving it is a move of the search.
 * medium - not defined: falls down to easy.
 * combo  - the look-ahead does not search where the opponent would move the black fairy.
 */
export const BlackFairyAiCapability: AiCapability = {
  id: "black-fairy",
  elements: ["black-fairy"],
  rules: ["black-fairy-placement"],
  levels: { easy: {}, combo: { lookahead: withoutOpponentFigure(BlackFairy as never) } },
};
