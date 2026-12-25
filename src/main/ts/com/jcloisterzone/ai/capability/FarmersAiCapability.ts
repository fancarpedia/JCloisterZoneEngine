import { City } from "../../feature/City.js";
import { Field } from "../../feature/Field.js";
import { Barn } from "../../figure/Barn.js";
import { FamiliesCapability } from "../../game/capability/FamiliesCapability.js";
import type { Tile } from "../../board/Tile.js";
import type { GameState } from "../../game/state/GameState.js";
import type { Player } from "../../Player.js";
import { HashMap, type Map as VMap } from "../../../../io/vavr/Map.js";
import { HashSet, type Set } from "../../../../io/vavr/Set.js";
import type { PointsExpression } from "../../event/PointsExpression.js";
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
 * Tried and dropped (round 9): field joins - at every free place likely to get its tile, two
 *           fields meeting at a corner counted as joined, with the change of majority (who
 *           gains or loses the other field's completed cities) at half of it, times the odds.
 *           Active in about 1 of 6 rated positions, about 4 points there. Easy level 1 + joins
 *           against level 1: 50.5 % of 400 games; Medium level 2 + joins against level 2:
 *           51.0 % of 400, at the full weight 50.9 % of 400 - no gain.
 *
 * level 3 - level 2, but in Family Feud (most cities stay open by the rule itself) the fields are
 *           rated like level 1. Round 21: Medium's judgement against Easy in Family Feud 44.4 %
 *           of 400 games at level 2, 52.2 % at level 3; half the city growth 48.8 %, a dearer
 *           farmer (penalty 1.5) 49.4 %, growth scaled by the share of the game's cities that are
 *           finished 44.5 % of 100. Other setups play exactly level 2.
 *           Round 22: only where a second family has 10 or more pennant cities (Family Feud: 26-28
 *           orange). City Gates has the rule with one family in play; there level 3 had made
 *           Medium's judgement weaker against Easy (50.4 % of 400, level 2 55.6 % of 350), and
 *           its fields are worth 36 points a player (Family Feud 7).
 *
 * Both parts are added inside sums of the core (the fields inside its features sum, the penalty
 * inside each player's open features), in the place the legacy ranking had them.
 * Easy plays level 1, Medium and Hard play level 3.
 */

export const OPEN_FIELD_PENALTY = [0.0, 5.0, 10.0, 19.0, 28.0, 37.0, 47.0, 57.0, 67.0];

AiTuning.define({
  fieldPenalty: 0.5, // scale of OPEN_FIELD_PENALTY (round 24, with supply 2: 0.5 against 1 56.6 % and 57.0 % of 400 on two seed sets, 0.35 51.4 %, 0.65 55.2 % / 55.9 %, 0.8 54.9 % / 52.9 %, 1.2 42.8 %)
  fieldGrowth: 1.5, // points per unfinished city next to an own field, times its odds
});

/** Who would score a field now and with what: the owners and points the engine's final
 *  scoring of the field (ScoreField, ScoreFieldBarn) gives, without its score events. */
class RatedField implements FieldScore {
  constructor(
    private readonly owners: Set<Player>,
    private readonly playerPoints: VMap<Player, PointsExpression>,
    /** true: the field is held by a barn. */
    readonly barn: boolean,
  ) {}
  getOwners(): Set<Player> {
    return this.owners;
  }
  getFeaturePointsForPlayer(player: Player): PointsExpression | null {
    return this.playerPoints.get(player).getOrNull();
  }
}

/** A field nobody stands on. */
const EMPTY_FIELD = new RatedField(HashSet.empty<Player>(), HashMap.empty<Player, PointsExpression>(), false);

function rateField(state: GameState, field: Field): RatedField {
  const meeples = field.getMeeples2(state);
  if (meeples.isEmpty()) return EMPTY_FIELD;
  let points: VMap<Player, PointsExpression> = HashMap.empty<Player, PointsExpression>();
  if (meeples.exists((t) => t._1 instanceof Barn)) {
    // as ScoreFieldBarn: every player with a barn scores the barn's points once
    const expr = field.getBarnPoints(state);
    for (const t of meeples) {
      if (t._1 instanceof Barn) points = points.put((t._1 as Barn).getPlayer(), expr);
    }
    return new RatedField(points.keySet(), points, true);
  }
  // as ScoreField: the owners by the engine, each with its own points
  const owners = field.getOwners(state);
  for (const player of owners) points = points.put(player, field.getPoints(state, null, player));
  return new RatedField(owners, points, false);
}

function scoreField(ctx: AiContext, field: Field): FieldScore {
  const sr = rateField(ctx.state, field);
  ctx.occupiedFields.push(sr);
  ctx.fields.set(field, sr);
  return sr;
}

function countFields(ctx: AiContext, player: Player): number {
  let fields = 0;
  for (const sfr of ctx.occupiedFields) {
    // a field held by a barn is not a farmer lying in a field: nothing is tied up in it
    if ((sfr as RatedField).barn && !AiTuning.off.has("barn")) continue;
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
  return pr - countFarmerCost(ctx, player, AiTuning.tune.fieldPenalty!);
}

/** What the farmers lying in the player's fields cost at the given weight, less the closer
 *  the end is. */
export function countFarmerCost(ctx: AiContext, player: Player, weight: number): number {
  return weight * ctx.timeFactor(10) * OPEN_FIELD_PENALTY[Math.min(countFields(ctx, player), 8)]!;
}

const level2: AiCapabilityLevel = {
  extend: { features: rateFieldsMedium, open: openPenaltyMedium },
};

// ---------------------------------------------------------------- level 3

/** Family Feud: when many pennant cities belong to a second family, most cities stay open by the
 *  rule itself, so the cities a field may still gain are not worth farming early for - there
 *  level 3 rates the fields like level 1. City Gates plays the same rule with only a few cities
 *  of the second family (4 of its pennant cities): there the cities do get finished and the
 *  fields are worth more than usual, so level 2 stays. */
const MIN_SECOND_FAMILY = 10;
const familyFeudCache = new WeakMap<object, boolean>();

function cityGrowthUnlikely(ctx: AiContext): boolean {
  if (!ctx.state.hasCapability(FamiliesCapability as never)) return false;
  const pack = ctx.state.getTilePack()!;
  const known = familyFeudCache.get(pack);
  if (known !== undefined) return known;
  const counts = new Map<string, number>();
  const count = (tile: Tile): void => {
    for (const feature of tile.getInitialFeatures().values()) {
      if (!(feature instanceof City)) continue;
      const family = feature.getModifier(ctx.state, FamiliesCapability.FAMILY, null);
      if (family !== null) counts.set(family, (counts.get(family) ?? 0) + 1);
    }
  };
  for (const placed of ctx.state.getPlacedTiles().values()) count(placed.getTile());
  for (const group of pack.getGroups().values()) for (const tile of group.getTiles()) count(tile);
  const sizes = [...counts.values()].sort((a, b) => b - a);
  const unlikely = sizes.length > 1 && sizes[1]! >= MIN_SECOND_FAMILY;
  familyFeudCache.set(pack, unlikely);
  return unlikely;
}

const level3: AiCapabilityLevel = {
  extend: {
    features: (ctx, r) => (cityGrowthUnlikely(ctx) ? rateFields(ctx, r) : rateFieldsMedium(ctx, r)),
    open: (ctx, pr, player) => (cityGrowthUnlikely(ctx) ? openPenalty(ctx, pr, player) : openPenaltyMedium(ctx, pr, player)),
  },
};

export const FarmersAiCapability: AiCapability = {
  id: "farmers",
  elements: ["farmers"],
  levels: { 1: level1, 2: level2, 3: level3 },
  players: { easy: 1, medium: 3, hard: 3 },
};
