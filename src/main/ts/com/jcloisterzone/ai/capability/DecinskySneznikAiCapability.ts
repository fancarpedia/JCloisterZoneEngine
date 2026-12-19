import { DecinskySneznik } from "../../figure/DecinskySneznik.js";
import type { AiCapability } from "./AiCapabilities.js";
import { AiTuning } from "./AiTuning.js";
import { rangeFigureTerm } from "./RangeFigureAi.js";

/**
 * Děčínský Sněžník (element `decinsky-sneznik`): placed on a field of the tile just laid, it scores
 * that tile and its four neighbours once all are there - 5 points - and nothing at the end if
 * one is missing.
 *
 * easy   - one rating (RangeFigureAi): on the board it is worth its 5 points with the odds that the
 *          missing neighbours come; in the supply what a good place pays later.
 * medium, combo - not defined: fall down to easy.
 */

AiTuning.define({
  sneznikFill: 0.6, // the odds that one missing tile of its range still comes, early in the game
  sneznikHold: 2.5, // one in the supply, early in the game: what a good place will pay later
});

export const DecinskySneznikAiCapability: AiCapability = {
  id: "decinsky-sneznik",
  elements: ["decinsky-sneznik"],
  levels: {
    easy: {
      terms: [
        rangeFigureTerm(290, "decinsky-sneznik", {
          off: "decinsky-sneznik",
          figure: DecinskySneznik as never,
          full: 5,
          incompletePays: false,
          fill: "sneznikFill",
          hold: "sneznikHold",
        }),
      ],
    },
  },
};
