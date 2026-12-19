import { Obelisk } from "../../figure/Obelisk.js";
import type { AiCapability } from "./AiCapabilities.js";
import { AiTuning } from "./AiTuning.js";
import { rangeFigureTerm } from "./RangeFigureAi.js";

/**
 * The obelisk (element `obelisk`): it scores a point for every tile in its 4×4 range, at the end
 * or once the range is full (then it comes back to the supply).
 *
 * level 1 - one rating (RangeFigureAi): an obelisk on the board is worth the tiles in its range and a
 *           share of those missing; one in the supply is worth what a good place pays later.
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  obeliskFill: 0.3, // the share counted of a tile its range still misses, early in the game
  obeliskHold: 8.0, // one in the supply, early in the game: what a good place will pay later
});

export const ObeliskAiCapability: AiCapability = {
  id: "obelisk",
  elements: ["obelisk"],
  levels: {
    1: {
      terms: [
        rangeFigureTerm(300, "obelisk", {
          off: "obelisk",
          figure: Obelisk as never,
          full: 16,
          range: Obelisk.RANGE_POSITIONS.toArray(),
          incompletePays: true,
          fill: "obeliskFill",
          hold: "obeliskHold",
        }),
      ],
    },
  },
  players: { easy: 1, medium: 1, hard: 1 },
};
