import { DecinskySneznik } from "../../figure/DecinskySneznik.js";
import { Position } from "../../board/Position.js";
import type { AiCapability } from "./AiCapabilities.js";
import { AiTuning } from "./AiTuning.js";
import { rangeFigureTerm } from "./RangeFigureAi.js";

/**
 * Děčínský Sněžník (element `decinsky-sneznik`): placed on a field of the tile just laid, it scores
 * that tile and its four neighbours once all are there - 5 points - and nothing at the end if
 * one is missing.
 *
 * level 1 - one rating (RangeFigureAi): on the board it is worth its 5 points with the odds that the
 *           missing neighbours come; in the supply what a good place pays later.
 * Easy, Medium and Hard play level 1.
 * Tried and dropped (round 21): the Sněžník valued only until the last 4 / 2 turns (a rival's
 *           Sněžník blocked at the end is not scored): Easy 50.0 % and 50.2 % of 400 games,
 *           Sněžník points unchanged.
 */

AiTuning.define({
  sneznikFill: 0.6, // the odds that one missing tile of its range still comes, early in the game
  sneznikHold: 2.5, // one in the supply, early in the game: what a good place will pay later
});

export const DecinskySneznikAiCapability: AiCapability = {
  id: "decinsky-sneznik",
  elements: ["decinsky-sneznik"],
  levels: {
    1: {
      terms: [
        rangeFigureTerm(290, "decinsky-sneznik", {
          off: "decinsky-sneznik",
          figure: DecinskySneznik as never,
          full: 5,
          // the tile and the four beside it (DecinskySneznik.getRangeTiles)
          range: [new Position(0, 0), new Position(0, -1), new Position(1, 0), new Position(0, 1), new Position(-1, 0)],
          incompletePays: false,
          fill: "sneznikFill",
          hold: "sneznikHold",
        }),
      ],
    },
  },
  players: { easy: 1, medium: 1, hard: 1 },
};
