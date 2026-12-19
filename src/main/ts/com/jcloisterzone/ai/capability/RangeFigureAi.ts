import type { ClassToken } from "../../../../lang/Class.js";
import type { Position } from "../../board/Position.js";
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
 * A place of the range can be BLOCKED: it lies open, but no tile left in the pack fits there, so
 * the range can never be full. Such a place is not counted as still to come, and a figure that
 * pays only for a full range is worth nothing once one of its places is blocked - so the AI
 * does not put a figure where its range is already blocked, and does not wait for a tile that
 * cannot come ({@link blockedPlaces}; `rangeBlocked` 0 switches this off for measuring).
 *
 * Tried as a level 2 and dropped: counting every missing tile with the odds that a tile
 * comes to that very place (as the core's level 2 does for monasteries) gave 46.7 % of 60 games
 * against this rating, +0.1 points: nothing. So every player plays level 1.
 */
export interface RangeFigureRating {
  /** The switch of AiTuning.off that drops the rating (experiments only). */
  off: string;
  figure: ClassToken<Special>;
  /** The tiles of a full range. */
  full: number;
  /** The places of the range, as offsets from the figure's tile (the tile itself included). */
  range: Position[];
  /** Does a range that is not full pay its tiles at the end? (false: nothing) */
  incompletePays: boolean;
  /** AiTuning.tune: the share counted of a missing tile (incompletePays), or the odds that one
   *  missing tile still comes (not incompletePays), early in the game. */
  fill: string;
  /** AiTuning.tune: a figure in the supply, early in the game. */
  hold: string;
}

AiTuning.define({
  rangeBlocked: 1, // EXPERIMENT ONLY: 0 = a blocked place of a range counts like any missing one
});

/** How many of `places` are blocked: open (a tile could lie there by the board), but no tile
 *  left in the pack fits. A place no tile touches yet is not blocked - it has to wait. */
export function blockedPlaces(ctx: AiContext, places: Position[]): number {
  let blocked = 0;
  for (const place of places) {
    if (ctx.state.getPlacedTile(place) !== null) continue;
    const odds = ctx.positionProbability.get(place);
    if (odds.isDefined() && odds.get() === 0) blocked += 1;
  }
  return blocked;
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
          let blocked = 0;
          if (missing > 0 && AiTuning.tune.rangeBlocked! >= 1) {
            const origin = figure.getPosition(ctx.state)!;
            blocked = blockedPlaces(
              ctx,
              rating.range.map((offset) => origin.add(offset)),
            );
          }
          let value: number;
          if (rating.incompletePays) {
            // a blocked place never gets its tile
            value = tiles + AiTuning.tune[rating.fill]! * time * (missing - blocked);
          } else if (blocked > 0) {
            // the range can never be full: the figure pays nothing
            value = 0.0;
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
