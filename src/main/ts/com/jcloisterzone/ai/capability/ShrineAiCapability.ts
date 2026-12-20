import { Location } from "../../board/Location.js";
import { FeaturePointer } from "../../board/pointer/FeaturePointer.js";
import { Monastery } from "../../feature/Monastery.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * Shrines and the monastery challenge (element `shrine`).
 *
 * A shrine and a monastery next to each other challenge each other: the one completed first
 * scores, the other scores nothing and its follower goes home.
 *
 * level 1 - no rating of its own: a shrine is rated like a monastery; the challenge is not seen.
 * level 2 - the challenge is seen. Where both are occupied, each is worth less by the odds that
 *           the other one is completed first (the one with fewer tiles missing is ahead), early
 *           in the game; at the end both simply score what they have. So the AI does not walk
 *           into a challenge it is behind in, starts one it is ahead in, and feeds its own side.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  shrineChallenge: 1.0, // scale of the points a challenged monastery / shrine stands to lose
  shrineTurns: 6, // the challenge counts fully until this many turns are left
});

function missing(ctx: AiContext, monastery: Monastery): number {
  return 8 - ctx.state.getAdjacentAndDiagonalTiles(monastery.getPlace().getPosition()).size();
}

/** The occupied open monastery / shrine of the other kind next to `monastery`, if any. */
function challenger(ctx: AiContext, monastery: Monastery): Monastery | null {
  const state = ctx.state;
  const shrine = monastery.isShrine(state);
  for (const tile of state.getAdjacentAndDiagonalTiles(monastery.getPlace().getPosition())) {
    const other = state.getFeature(new FeaturePointer(tile.getPosition(), Monastery as never, Location.I));
    if (!(other instanceof Monastery)) continue;
    if (other.isShrine(state) === shrine || !other.isOpen(state)) continue;
    if (other.getMeeples(state).isEmpty()) continue;
    return other;
  }
  return null;
}

function rateChallenges(ctx: AiContext): number {
  const time = ctx.timeFactor(AiTuning.tune.shrineTurns!);
  if (time <= 0) return 0.0;
  let r = 0.0;
  for (const monastery of ctx.state.getFeatures(Monastery)) {
    if (!monastery.isOpen(ctx.state)) continue;
    const rated = ctx.completables.get(monastery);
    if (rated === undefined || rated.getOwners().isEmpty()) continue;
    const other = challenger(ctx, monastery);
    if (other === null) continue;
    const mine = missing(ctx, monastery);
    const theirs = missing(ctx, other);
    // the odds that the other one is completed first: by the tiles each still needs
    const lose = mine / (mine + theirs);
    const loss = AiTuning.tune.shrineChallenge! * time * lose * ctx.completablePoints(rated);
    for (const owner of rated.getOwners()) r -= ctx.ptsforPlayer(owner, loss);
  }
  return r;
}

export const ShrineAiCapability: AiCapability = {
  id: "shrine",
  elements: ["shrine"],
  levels: {
    1: {},
    // after the core's features (20), which rate the monasteries this one corrects
    2: { terms: [{ order: 25, name: "shrine-challenge", rate: rateChallenges }] },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
