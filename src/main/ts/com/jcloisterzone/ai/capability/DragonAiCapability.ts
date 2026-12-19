import type { AiCapability, AiCapabilityLevel } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The dragon of The Princess & the Dragon (element `dragon`), with both values of the rule
 * `dragon-move` (before or after scoring).
 *
 * The moves need nothing special: a volcano tile brings the dragon (the engine moves it), and
 * when a dragon tile is placed the players move it in turn, one step each. For its own step
 * the search rates every tile the dragon may go to - with the followers it eats there gone -
 * so it walks towards the opponents' followers and away from its own.
 *
 * level 1 - one rating: a meeple near the dragon is in danger, the nearer the more (the legacy
 *           ranking's rating: 3 less the distance, up to 3 tiles away). A meeple on the fairy's
 *           tile is safe. So the AI keeps new followers away from the dragon.
 * level 2 - the danger is measured by what the dragon would take: a follower near the dragon
 *           risks the points its feature is worth to its owner (a farmer its field), not a flat
 *           amount - so a follower in a big city is kept further away than one on a short road,
 *           and the dragon is walked towards the follower that holds the most. The dragon's reach
 *           is longer than level 1 assumes (it walks six tiles): four tiles are looked at.
 *           Measured against level 2 with the level 1 rating: 65.6 % of 32 games, +12.0 points.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  dragonDanger: 1.0, // scale of the danger of a meeple near the dragon
});

function rateDragon(ctx: AiContext): number {
  // EXPERIMENT ONLY
  if (AiTuning.off.has("dragon")) return 0.0;
  const pos = ctx.state.getNeutralFigures().getDragonDeployment();
  if (pos === null) return 0.0;
  const fairy = ctx.state.getNeutralFigures().getFairyDeployment();
  const safe = fairy === null ? null : fairy.getPosition();
  let r = 0.0;
  for (const t of ctx.state.getDeployedMeeples()) {
    const at = t._2.getPosition();
    const dist = at.squareDistance(pos);
    if (dist > 3) continue;
    if (safe !== null && safe.equals(at)) continue;
    r -= ctx.ptsforPlayer(t._1.getPlayer(), AiTuning.tune.dragonDanger! * (3 - dist));
  }
  return r;
}

AiTuning.define({
  dragonStake: 1.0, // level 2: scale of the points at risk
});

/** How likely the dragon reaches a tile this far away before the follower is home. */
const REACH = [0.0, 0.5, 0.3, 0.15, 0.05];

function rateDragonMedium(ctx: AiContext): number {
  if (AiTuning.off.has("dragon-medium")) return rateDragon(ctx);
  if (AiTuning.off.has("dragon")) return 0.0;
  const pos = ctx.state.getNeutralFigures().getDragonDeployment();
  if (pos === null) return 0.0;
  const fairy = ctx.state.getNeutralFigures().getFairyDeployment();
  const safe = fairy === null ? null : fairy.getPosition();
  let r = 0.0;
  for (const t of ctx.state.getDeployedMeeples()) {
    const at = t._2.getPosition();
    const dist = at.squareDistance(pos);
    if (dist >= REACH.length) continue;
    if (safe !== null && safe.equals(at)) continue;
    const owner = t._1.getPlayer();
    // what this figure holds: its share of the feature, at least the two points a figure back
    // in the supply too early costs
    let stake = 2.0;
    const feature = ctx.state.getFeature(t._2) as object | null;
    if (feature !== null) {
      const cr = ctx.completables.get(feature);
      if (cr !== undefined) {
        if (cr.getOwners().contains(owner)) stake = Math.max(stake, ctx.completablePoints(cr));
      } else {
        const field = ctx.fields.get(feature);
        if (field !== undefined && field.getOwners().contains(owner)) {
          const points = field.getFeaturePointsForPlayer(owner);
          if (points !== null) stake = Math.max(stake, points.getPoints());
        }
      }
    }
    r -= ctx.ptsforPlayer(owner, AiTuning.tune.dragonStake! * REACH[dist]! * stake);
  }
  return r;
}

const level2: AiCapabilityLevel = {
  terms: [{ order: 60, name: "dragon", rate: rateDragonMedium }],
};

const level1: AiCapabilityLevel = {
  terms: [{ order: 60, name: "dragon", rate: rateDragon }],
};

export const DragonAiCapability: AiCapability = {
  id: "dragon",
  elements: ["dragon"],
  rules: ["dragon-move"],
  levels: { 1: level1, 2: level2 },
  players: { easy: 1, medium: 2, hard: 2 },
};
