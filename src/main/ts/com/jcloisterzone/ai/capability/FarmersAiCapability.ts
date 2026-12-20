import { City } from "../../feature/City.js";
import { Field } from "../../feature/Field.js";
import { Barn } from "../../figure/Barn.js";
import type { GameState } from "../../game/state/GameState.js";
import type { Player } from "../../Player.js";
import { ScoreField } from "../../reducers/ScoreField.js";
import { ScoreFieldBarn } from "../../reducers/ScoreFieldBarn.js";
import type { AiCapability, AiCapabilityLevel } from "./AiCapabilities.js";
import type { AiContext, FieldScore } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * Farmers (element `farmers`): the fields.
 *
 * level 1 - a field is worth the points it would score now; every field a player holds counts
 *           towards the "too many open features" penalty, so level 1 never farms late.
 * level 2 - a field is also worth the cities that are likely to be completed next to it, and
 *           lying a farmer down costs less the closer the end is.
 * Tried and dropped: a third level that also counted the cities still to come at a field (by
 *           the share of the board's free rim the field touches) farmed too early and lost
 *           against Easy: 42.9 % and, at a quarter of the weight, 57.5 % of 120 games, against
 *           64.6 % without it.
 *
 * Both parts are added inside sums of the core (the fields inside its features sum, the penalty
 * inside each player's open features), in the place the legacy ranking had them.
 * Easy plays level 1, Medium and Hard play level 2.
 */

export const OPEN_FIELD_PENALTY = [0.0, 5.0, 10.0, 19.0, 28.0, 37.0, 47.0, 57.0, 67.0];

AiTuning.define({
  fieldPenalty: 1.0, // scale of OPEN_FIELD_PENALTY
  fieldGrowth: 1.5, // points per unfinished city next to an own field, times its odds
});

function scoreField(ctx: AiContext, field: Field): FieldScore {
  const hasBarn = field.getSpecialMeeples(ctx.state).find((m) => m instanceof Barn).isDefined();
  const sr: FieldScore = hasBarn ? new ScoreFieldBarn(field, true) : new ScoreField(field, true);
  (sr as unknown as { apply(s: GameState): GameState }).apply(ctx.state);
  ctx.occupiedFields.push(sr);
  ctx.fields.set(field, sr);
  return sr;
}

function countFields(ctx: AiContext, player: Player): number {
  let fields = 0;
  for (const sfr of ctx.occupiedFields) {
    // a field held by a barn is not a farmer lying in a field: nothing is tied up in it
    if (sfr instanceof ScoreFieldBarn && !AiTuning.off.has("barn")) continue;
    if (sfr.getOwners().contains(player)) fields += 1;
  }
  return fields;
}

// ---------------------------------------------------------------- level 1

/** Adds to the running sum `r` of the core's features. */
function rateFields(ctx: AiContext, r: number): number {
  for (const field of ctx.state.getFeatures(Field)) {
    const sr = scoreField(ctx, field);
    for (const player of sr.getOwners()) {
      // own prospective farm points count FOR me, an opponent's AGAINST me (like every other
      // feature). Java had the sign inverted (-0.99 for me), so the AI rated its own farmers
      // as a loss and never placed one.
      let q = 0.99;
      if (player.getIndex() !== ctx.me.getIndex()) q = -q;
      const fq = sr.getFeaturePointsForPlayer(player)!.getPoints();
      r += q * fq;
    }
  }
  return r;
}

function openPenalty(ctx: AiContext, pr: number, player: Player): number {
  pr -= OPEN_FIELD_PENALTY[countFields(ctx, player)];
  return pr;
}

const level1: AiCapabilityLevel = {
  extend: { features: rateFields, open: openPenalty },
};

// ---------------------------------------------------------------- level 2

/** Points the field can still be expected to gain: its unfinished cities, by their odds. */
function countFieldGrowth(ctx: AiContext, field: Field): number {
  const seen: object[] = [];
  let growth = 0.0;
  for (const fp of field.getAdjoiningCities()) {
    const feature = ctx.state.getFeaturePartOf(fp.getPosition(), fp.getLocation()!);
    if (!(feature instanceof City)) continue;
    if (seen.includes(feature)) continue;
    seen.push(feature);
    if (feature.isCompleted(ctx.state)) continue; // already in the field's points
    const prob = ctx.probabilities.get(feature);
    // half of the 3 points: the city has to be completed first, and may still be stolen
    growth += AiTuning.tune.fieldGrowth! * (prob === undefined ? 0.3 : prob);
  }
  return growth;
}

function rateFieldsMedium(ctx: AiContext, r: number): number {
  if (AiTuning.off.has("fields")) return rateFields(ctx, r);
  const growthTime = ctx.timeFactor(10);
  for (const field of ctx.state.getFeatures(Field)) {
    const sr = scoreField(ctx, field);
    const owners = sr.getOwners();
    if (owners.isEmpty()) continue;
    const growth = growthTime > 0 ? growthTime * countFieldGrowth(ctx, field) : 0.0;
    for (const player of owners) {
      const points = sr.getFeaturePointsForPlayer(player)!.getPoints();
      r += ctx.ptsforPlayer(player, 0.99 * (points + growth));
    }
  }
  return r;
}

function openPenaltyMedium(ctx: AiContext, pr: number, player: Player): number {
  if (AiTuning.off.has("open")) return openPenalty(ctx, pr, player);
  const fieldCost = AiTuning.tune.fieldPenalty! * ctx.timeFactor(10);
  pr -= fieldCost * OPEN_FIELD_PENALTY[Math.min(countFields(ctx, player), 8)]!;
  return pr;
}

const level2: AiCapabilityLevel = {
  extend: { features: rateFieldsMedium, open: openPenaltyMedium },
};

export const FarmersAiCapability: AiCapability = {
  id: "farmers",
  elements: ["farmers"],
  levels: { 1: level1, 2: level2 },
  players: { easy: 1, medium: 2, hard: 2 },
};
