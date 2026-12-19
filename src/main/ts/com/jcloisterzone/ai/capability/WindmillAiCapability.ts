import { Windmill } from "../../figure/Windmill.js";
import type { AiCapability } from "./AiCapabilities.js";
import { AiTuning } from "./AiTuning.js";
import { rangeFigureTerm } from "./RangeFigureAi.js";

/**
 * The windmill (element `windmill`): placed on a field of the tile just laid, it scores the tiles
 * of the 3×3 around it, at the end or once all nine are there.
 *
 * easy   - one rating (RangeFigureAi): a windmill on the board is worth the tiles around it and a
 *          share of those missing; one in the supply is worth what a good place pays later.
 * medium, combo - not defined: fall down to easy.
 */

AiTuning.define({
  windmillFill: 0.3, // the share counted of a tile its range still misses, early in the game
  windmillHold: 5.0, // one in the supply, early in the game: what a good place will pay later
});

export const WindmillAiCapability: AiCapability = {
  id: "windmill",
  elements: ["windmill"],
  levels: {
    easy: {
      terms: [
        rangeFigureTerm(240, "windmill", {
          off: "windmill",
          figure: Windmill as never,
          full: 9,
          incompletePays: true,
          fill: "windmillFill",
          hold: "windmillHold",
        }),
      ],
    },
  },
};
