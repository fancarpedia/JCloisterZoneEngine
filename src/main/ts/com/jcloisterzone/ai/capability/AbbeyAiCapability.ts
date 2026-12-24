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
 *
 * Round 23 (players: "all the AIs place their abbeys after 30 tiles of 300"). In any hole the
 * abbey is a monastery with all eight neighbours, so with a monk on it it scores 9 at once - with
 * a keep value of 3 nearly every hole was worth it, the AI wanted the abbey at 85 % of its chances.
 * Split games (scripts/abbey-split.mjs: at each chance one line places the abbey, the other keeps
 * it and splits again; 240 two-player games, 1739 splits) showed that waiting a few turns costs
 * nothing, that a placement earning 8 points or more gains 7-10 at the end, and one earning
 * nothing loses about 5. The keep value is 15 now: the abbey waits for a hole worth more than the
 * monastery alone (or the end of the game). Against keep 3, Medium 50.7 % of 400, Easy 51.2 % of 400; keep 8
 * 52.1 %, keep 0 50.2 % of 200 - the timing does not change the strength, so it follows the players.
 * Tried and dropped: a value for shutting a side of an open city or road an opponent leads
 * (5: 40.0 % of 100, 10: 43.0 % of 50; in the split games it was worth 1.8 ± 3.5).
 */

AiTuning.define({
  abbeyKeep: 15.0, // an abbey in the supply (was 3 before round 23: the same strength, see above)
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
