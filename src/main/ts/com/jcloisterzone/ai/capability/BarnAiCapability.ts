import { Barn } from "../../figure/Barn.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The barn of Abbey & Mayor (element `barn`), with both values of the rule `barn-placement`
 * (a field with another barn allowed or not: the engine offers the legal corners).
 *
 * The points of a field with a barn (4 for every finished city, the farmers scored and sent
 * home when the barn arrives) come from the engine's own scoring, read by the farmers
 * capability. A field held by a barn is not counted as a farmer lying in a field
 * (FarmersAiCapability.countFields).
 *
 * level 1 - one rating: the barn in the supply is worth about one city, so it is not put on the
 *           first corner that earns anything, but kept for a field with cities. The value falls
 *           to nothing as the tiles run out, so the barn is not left over.
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  barnKeep: 4.0, // the barn in the supply: one finished city
});

function rateBarns(ctx: AiContext): number {
  // EXPERIMENT ONLY: without it the barn goes to the first corner that earns anything
  if (AiTuning.off.has("barn")) return 0.0;
  const time = ctx.timeFactor(6);
  if (time <= 0) return 0.0;
  let r = 0.0;
  for (const player of ctx.state.getPlayers().getPlayers()) {
    if (player.getMeepleFromSupply(ctx.state, Barn as never) !== null) {
      r += ctx.ptsforPlayer(player, time * AiTuning.tune.barnKeep!);
    }
  }
  return r;
}

export const BarnAiCapability: AiCapability = {
  id: "barn",
  elements: ["barn"],
  rules: ["barn-placement"],
  levels: { 1: { terms: [{ order: 120, name: "barn", rate: rateBarns }] } },
  players: { easy: 1, medium: 1, hard: 1 },
};
