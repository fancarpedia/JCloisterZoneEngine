import { City } from "../../feature/City.js";
import { Road } from "../../feature/Road.js";
import { BiggestFeatureAward } from "../../game/BiggestFeatureAward.js";
import { CountCapability } from "../../game/capability/CountCapability.js";
import { Rule } from "../../game/Rule.js";
import type { GameState } from "../../game/state/GameState.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The King of King & Robber (element `king`): the token goes to whoever completes the biggest
 * city so far. The engine hands it over; the AI has to know what holding it is worth, in every
 * value of the rule `king-and-robber-scoring`:
 *  - default: at the end 1 point for every completed city on the board;
 *  - 10/20: 10 points at the end;
 *  - 15/40: 15 points at the end, 40 for the King and the Robber together;
 *  - continuously: 1 point at once for every city completed from now on, nothing at the end.
 *
 * level 1 - one rating: the token is worth what it would pay at the end, less while the game is
 *           young (it can still be taken by a bigger city).
 *
 * The Robber (RobberAiCapability) is the same for roads, and uses `rateAward` of this file.
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  awardKeep: 0.5, // odds of still holding the King / Robber at the end, seen from early in the game
  awardPerTile: 0.2, // cities (or roads) completed per tile still to come: for `continuously`
});

function completedCities(state: GameState): number {
  let n = state.getFeatures(City).filter((c) => c.isCompleted(state)).size();
  // the City of Carcassonne counts as a completed city
  if (state.hasCapability(CountCapability as never)) n += 1;
  return n;
}

function completedRoads(state: GameState): number {
  return state.getFeatures(Road).filter((r) => r.isCompleted(state)).size();
}

/** What holding `award` is worth to its holder in this position. */
export function rateAward(ctx: AiContext, award: BiggestFeatureAward): number {
  // EXPERIMENT ONLY: without it the King and the Robber are won only by accident
  if (AiTuning.off.has("award")) return 0.0;
  const ps = ctx.state.getPlayers();
  const holder = ps.getPlayerWithToken(award);
  if (holder === null) return 0.0;
  const rule = ctx.state.getStringRule(Rule.KING_AND_ROBBER_SCORING);
  // sure at the end, `awardKeep` twenty turns before it
  const keep = 1 - (1 - AiTuning.tune.awardKeep!) * ctx.timeFactor(20);
  let points: number;
  if (rule === "continuously") {
    // paid as it goes: only what is still to come counts, and that needs no keeping
    return ctx.ptsforPlayer(holder, AiTuning.tune.awardPerTile! * ctx.state.getTilePack()!.totalSize());
  } else if (rule === "10/20") {
    points = 10;
  } else if (rule === "15/40") {
    const other = award === BiggestFeatureAward.KING ? BiggestFeatureAward.ROBBER : BiggestFeatureAward.KING;
    // both together pay 40: each half of it
    points = ps.getPlayerTokenCount(holder.getIndex(), other) > 0 ? 20 : 15;
  } else {
    points = award === BiggestFeatureAward.KING ? completedCities(ctx.state) : completedRoads(ctx.state);
  }
  return ctx.ptsforPlayer(holder, keep * points);
}

export const KingAiCapability: AiCapability = {
  id: "king",
  elements: ["king"],
  rules: ["king-and-robber-scoring"],
  levels: {
    1: { terms: [{ order: 130, name: "king", rate: (ctx) => rateAward(ctx, BiggestFeatureAward.KING) }] },
  },
  players: { easy: 1, medium: 1, hard: 1 },
};
