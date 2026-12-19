import type { ClassToken } from "../../../../lang/Class.js";
import type { RangeFigure } from "../../figure/RangeFigure.js";
import type { Special } from "../../figure/Special.js";
import type { AiTerm } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * Shared by the AiCapabilities of the figures that score the tiles around them (the obelisk, the
 * windmill, Děčínský Sněžník): placed once, they score when their range is full and come back
 * to the supply, or at the end with what they have.
 *
 * The rating has two parts. A figure on the board is worth its tiles now and a share of those
 * still missing - or, where an incomplete range pays nothing at the end, the full range with the
 * odds that it fills. A figure in the supply is worth something too: the board grows denser,
 * a later place pays more than an early one, and the figure is placed in place of a follower.
 * Measured with the obelisk: without the supply part it was put down at the first chance and
 * lost (40.6 % of 80 games against no rating at all).
 *
 * Tried as a medium level and dropped: counting every missing tile with the odds that a tile
 * comes to that very place (as the core's medium does for monasteries) gave 46.7 % of 60 games
 * against this rating at medium, +0.1 points: nothing. So medium and combo fall down to easy.
 */
export interface RangeFigureRating {
  /** The switch of AiTuning.off that drops the rating (experiments only). */
  off: string;
  figure: ClassToken<Special>;
  /** The tiles of a full range. */
  full: number;
  /** Does a range that is not full pay its tiles at the end? (false: nothing) */
  incompletePays: boolean;
  /** AiTuning.tune: the share counted of a missing tile (incompletePays), or the odds that one
   *  missing tile still comes (not incompletePays), early in the game. */
  fill: string;
  /** AiTuning.tune: a figure in the supply, early in the game. */
  hold: string;
}

export function rangeFigureTerm(order: number, name: string, rating: RangeFigureRating): AiTerm {
  return {
    order,
    name,
    rate(ctx: AiContext): number {
      if (AiTuning.off.has(rating.off)) return 0.0;
      const time = ctx.timeFactor(10);
      const hold = AiTuning.tune[rating.hold]! * ctx.timeFactor(8);
      let r = 0.0;
      for (const player of ctx.state.getPlayers().getPlayers()) {
        for (const figure of player.getSpecialMeeples(ctx.state)) {
          if (!(figure instanceof (rating.figure as unknown as new () => Special))) continue;
          if (figure.isInSupply(ctx.state)) {
            r += ctx.ptsforPlayer(player, hold);
            continue;
          }
          const tiles = (figure as unknown as RangeFigure).getRangeTiles(ctx.state).size();
          const missing = rating.full - tiles;
          let value: number;
          if (rating.incompletePays) {
            value = tiles + AiTuning.tune[rating.fill]! * time * missing;
          } else {
            // every missing tile has to come, and there must be turns left for it
            value = rating.full * Math.pow(AiTuning.tune[rating.fill]! * time, missing);
          }
          r += ctx.ptsforPlayer(player, value);
        }
      }
      return r;
    },
  };
}
