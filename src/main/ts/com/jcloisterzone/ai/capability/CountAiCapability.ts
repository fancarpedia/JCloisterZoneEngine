import { Location } from "../../board/Location.js";
import { Follower } from "../../figure/Follower.js";
import { CocFollowerPhase } from "../../game/phase/CocFollowerPhase.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The Count of Carcassonne (element `count`), with every value of the rules `count-move` (the
 * player chooses, clockwise, or the Count follows the follower) and `coc-final-scoring`.
 *
 * The engine asks; the search answers each question by rating what comes of it:
 *  - after a turn that scored for an opponent and not for the player: put a follower into a
 *    quarter of the city, or not;
 *  - where the Count goes (when the player chooses);
 *  - before a feature is scored: move followers from the matching quarter onto it (castle -
 *    cities, blacksmith - roads, cathedral - monasteries; the market - fields, at the end).
 *
 * level 1 - one rating: a follower in a quarter is a majority waiting to be used, worth a few
 *           points while the game lasts - half of it while the Count stands on its quarter and
 *           locks it. So the AI sends followers in, moves the Count onto the quarter where the
 *           opponents have more than it has, and takes followers out when a feature pays more
 *           than the place in the city. A turn that opens the city (it scored for an opponent
 *           only) is worth most of a follower there, so the AI finishes a small feature of
 *           somebody else to get in.
 * Easy, Medium and Hard play level 1.
 *
 * Tried and dropped: a level 2 that counted, for the followers of a quarter, the best open
 * feature they could take the majority of (by the odds that it is completed). 48.8 % of 80
 * games against level 1 at a share of 0.6 and again at 1.0 - no gain.
 */

AiTuning.define({
  countFollower: 2.5, // a follower in a quarter the Count is not on
  countLocked: 0.5, // the share of it that is left while the Count stands on the quarter
  countMarket: 2.0, // a follower in the market: it goes to a field at the end
  countInvite: 0.8, // the share of `countFollower` for a follower that may enter the city now
});

function rateQuarters(ctx: AiContext): number {
  // EXPERIMENT ONLY: without it nothing draws the AI into the city
  if (AiTuning.off.has("count")) return 0.0;
  const count = ctx.state.getNeutralFigures().getCountDeployment();
  const locked = count === null ? null : count.getLocation();
  const time = ctx.timeFactor(8);
  let r = 0.0;
  for (const t of ctx.state.getDeployedMeeples()) {
    const location = t._2.getLocation();
    if (location === null || !location.isCityOfCarcassonneQuarter()) continue;
    if (!(t._1 instanceof Follower)) continue;
    let value: number;
    if (location === Location.QUARTER_MARKET) {
      // used only at the end, so it keeps its worth to the end
      value = AiTuning.tune.countMarket!;
    } else {
      value = time * AiTuning.tune.countFollower!;
    }
    if (location === locked) value *= AiTuning.tune.countLocked!;
    r += ctx.ptsforPlayer(t._1.getPlayer(), value);
  }
  // The turn scored for an opponent and not for the player: the engine now offers the city.
  // The search ends a turn at its commit, before that offer - so the way into the city (finish
  // a small feature of somebody else) is rated here, or it would never be taken on purpose.
  if (ctx.state.getPhase() instanceof CocFollowerPhase) {
    const actions = ctx.state.getPlayerActions();
    if (actions !== null) {
      r += ctx.ptsforPlayer(actions.getPlayer(), time * AiTuning.tune.countFollower! * AiTuning.tune.countInvite!);
    }
  }
  return r;
}

export const CountAiCapability: AiCapability = {
  id: "count",
  elements: ["count"],
  rules: ["count-move", "coc-final-scoring"],
  levels: { 1: { terms: [{ order: 150, name: "count", rate: rateQuarters }] } },
  players: { easy: 1, medium: 1, hard: 1 },
};
