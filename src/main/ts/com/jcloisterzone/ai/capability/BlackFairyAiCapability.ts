import { BlackFairy } from "../../figure/neutral/BlackFairy.js";
import { withoutOpponentFigure } from "./LookaheadAi.js";
import type { AiCapability } from "./AiCapabilities.js";

/**
 * The black fairy (element `black-fairy`, rule `black-fairy-placement`).
 *
 * level 1 - no rating of its own: moving it is a move of the search.
 * level 2 - the look-ahead does not search where the opponent would move the black fairy.
 * Easy plays level 1, Medium and Hard play level 2.
 */
export const BlackFairyAiCapability: AiCapability = {
  id: "black-fairy",
  elements: ["black-fairy"],
  rules: ["black-fairy-placement"],
  levels: { 1: {}, 2: { lookahead: withoutOpponentFigure(BlackFairy as never) } },
  players: { easy: 1, medium: 2, hard: 2 },
};
