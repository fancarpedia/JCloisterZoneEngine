import { AbbeyCapability } from "../../game/capability/AbbeyCapability.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The abbey tile of Abbey & Mayor (element `abbey`, the number of abbey tiles per player).
 *
 * The moves need nothing special: the abbey is offered as a tile placement into every hole (in
 * place of drawing a tile, and once more after the last tile), and the search rates it like any
 * tile - what it completes around it, and its own monastery.
 *
 * level 1 - one rating: an abbey still in the supply is worth something, because placing it costs
 *           the tile the player would have drawn. So it is kept until it earns more than an
 *           ordinary turn. The value falls to nothing as the tiles run out - in the round after
 *           the last tile every hole that earns anything is taken.
 * level 2 - the rating of level 1, and the abbey is known to fit every hole: a place closed in on
 *           all four sides counts as fillable while somebody still has an abbey, even when no
 *           tile of the pack fits there. So a city or road that runs into such a hole is not
 *           given up (and its follower not written off), and a range is not called blocked.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  abbeyKeep: 3.0, // an abbey in the supply: about what an ordinary turn earns
  abbeyHole: 0.5, // level 2: the odds that a hole is filled while an abbey is left
});

/** Level 2: every hole (tiles on all four sides) can still get the abbey. */
function holesFitTheAbbey(ctx: AiContext): void {
  const ps = ctx.state.getPlayers();
  let abbeys = 0;
  for (const player of ps.getPlayers()) {
    abbeys += ps.getPlayerTokenCount(player.getIndex(), AbbeyCapability.AbbeyToken.ABBEY_TILE);
  }
  if (abbeys === 0) return;
  const odds = AiTuning.tune.abbeyHole!;
  for (const place of ctx.positionProbability) {
    if (place._2 >= odds) continue;
    if (ctx.state.getAdjacentTiles(place._1).size() < 4) continue;
    ctx.positionProbability = ctx.positionProbability.put(place._1, odds);
  }
}

function rateAbbeys(ctx: AiContext): number {
  // EXPERIMENT ONLY: without it the abbey is placed as soon as it earns anything
  if (AiTuning.off.has("abbey")) return 0.0;
  const time = ctx.timeFactor(6);
  if (time <= 0) return 0.0;
  const ps = ctx.state.getPlayers();
  let r = 0.0;
  for (const player of ps.getPlayers()) {
    const n = ps.getPlayerTokenCount(player.getIndex(), AbbeyCapability.AbbeyToken.ABBEY_TILE);
    if (n > 0) r += ctx.ptsforPlayer(player, time * AiTuning.tune.abbeyKeep! * n);
  }
  return r;
}

export const AbbeyAiCapability: AiCapability = {
  id: "abbey",
  elements: ["abbey"],
  levels: {
    1: { terms: [{ order: 110, name: "abbey", rate: rateAbbeys }] },
    2: { prepare: holesFitTheAbbey, terms: [{ order: 110, name: "abbey", rate: rateAbbeys }] },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
