import { MonasticFeature } from "../../feature/MonasticFeature.js";
import { Position } from "../../board/Position.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * Vineyards of Hills & Sheep (element `vineyard`), with the rule `vineyards-for-garden`.
 *
 * A completed monastery scores 3 points more for every vineyard around it - only a completed
 * one: not at the end of the game, and not when an abbot leaves early. With the rule
 * `vineyards-for-garden` the same holds for gardens (and so for the abbot in them).
 *
 * level 1 - no rating of its own: the points of a monastery are read from the engine's own
 *           scoring, vineyards included. The core counts them like the tiles still missing: by
 *           the share of the missing tiles that can be expected.
 * level 2 - the vineyards are all or nothing, so they are counted with the odds that EVERY
 *           missing tile comes (each place by the odds of a fitting tile), not with the share.
 *           A monastery with many tiles missing gets less for its vineyards, one that is
 *           almost closed more; so the AI neither sits on vineyards it will not get nor lets
 *           the abbot leave a garden that is about to be completed.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  vineyardOdds: 1.0, // scale of the odds that a monastery with vineyards is completed
});

/** The odds that every missing tile around `feature` comes. */
function completeOdds(ctx: AiContext, feature: MonasticFeature): number {
  let odds = 1.0;
  let missing = 0;
  for (const t of Position.ADJACENT_AND_DIAGONAL) {
    const p = feature.getPosition().add(t._2);
    if (ctx.state.getPlacedTile(p) !== null) continue;
    missing += 1;
    const known = ctx.positionProbability.get(p);
    // as the core's level 2 has it: an open place by its odds, a far corner has to wait
    odds *= known.isDefined() ? 0.85 * known.get() : 0.35;
  }
  // every missing place needs a tile of its own
  if (missing > ctx.state.getTilePack()!.totalSize()) return 0.0;
  return odds * ctx.timeFactor(Math.max(1, missing));
}

/** Corrects what the core counted for the all-or-nothing part of a monastery's points. */
function rateVineyards(ctx: AiContext): number {
  let r = 0.0;
  for (const [feature, rated] of ctx.completables) {
    if (!(feature instanceof MonasticFeature)) continue;
    if (rated.getOwners().isEmpty()) continue;
    let missing = 0;
    for (const t of Position.ADJACENT_AND_DIAGONAL) {
      if (ctx.state.getPlacedTile(feature.getPosition().add(t._2)) === null) missing += 1;
    }
    if (missing === 0) continue;
    // what completion pays beyond the missing tiles themselves: the vineyards
    const bonus = rated.getCompletePoints() - rated.getIncompletePoints() - missing;
    if (bonus <= 0) continue;
    let share = rated.getProbability();
    if (share > 0.85) share = 1.0;
    const counted = share * ctx.closedShare * bonus;
    const expected = Math.min(1, AiTuning.tune.vineyardOdds! * completeOdds(ctx, feature)) * bonus;
    for (const owner of rated.getOwners()) r += ctx.ptsforPlayer(owner, expected - counted);
  }
  return r;
}

export const VineyardAiCapability: AiCapability = {
  id: "vineyard",
  elements: ["vineyard"],
  rules: ["vineyards-for-garden"],
  levels: {
    1: {},
    // after the core's features (20), which this corrects
    2: { terms: [{ order: 26, name: "vineyards", rate: rateVineyards }] },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
