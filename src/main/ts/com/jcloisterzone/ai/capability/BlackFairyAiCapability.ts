import { BlackFairy } from "../../figure/neutral/BlackFairy.js";
import { withoutOpponentFigure } from "./LookaheadAi.js";
import type { AiCapability } from "./AiCapabilities.js";

/**
 * The black fairy (element `black-fairy`, rule `black-fairy-placement`).
 *
 * level 1 - no rating of its own: moving it is a move of the search.
 * level 2 - the look-ahead does not search where the opponent would move the black fairy.
 * All three play level 1. Round 17 measured level 2 against level 1 (Medium, full play, Black
 * Fairy setup): 41.9 % and 41.3 % on two sets of 80 games - not searching where the opponent
 * moves the black fairy lets the player walk into it. Level 2 stays for measuring.
 * Tried and dropped (round 21): a black fairy next to a follower costing its owner the points it
 *           takes each turn: Easy 49.6 % of 400 games, with a weight on the turns left 46.8 % of
 *           200 - both players already move it onto the other's followers.
 */
export const BlackFairyAiCapability: AiCapability = {
  id: "black-fairy",
  elements: ["black-fairy"],
  rules: ["black-fairy-placement"],
  levels: { 1: {}, 2: { lookahead: withoutOpponentFigure(BlackFairy as never) } },
  players: { easy: 1, medium: 1, hard: 1 },
};
