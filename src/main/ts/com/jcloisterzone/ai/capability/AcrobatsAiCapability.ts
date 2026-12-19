import { Acrobats } from "../../feature/Acrobats.js";
import { Follower } from "../../figure/Follower.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * Acrobats of Under the Big Top (element `acrobats`).
 *
 * A player may put a follower on an acrobats space on or next to the tile just placed, up to
 * three on a space. A full pyramid can be scored in place of a placement: 5 points for every
 * follower, to its owner, and they all go home. What is left at the end scores too.
 *
 * level 1 - one rating: a follower on an acrobats space is worth little while the game is young
 *           (it is away until somebody scores the pyramid, and followers are needed elsewhere)
 *           and nearly its 5 points over the last turns, when it scores at the end anyway. So
 *           the AI sends spare followers to the acrobats late, and scores a full pyramid when
 *           the points it brings home beat the other moves. (A flat 4 points, and 1.5, tied the
 *           followers up early and lost: 39 % and 40 % of 40 games against playing without.)
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  acrobatEarly: 0.3, // a follower on an acrobats space while the game is young
  acrobatLate: 4.5, // ...and at the end
  acrobatTurns: 6, // the last turns over which it rises
});

function rateAcrobats(ctx: AiContext): number {
  // EXPERIMENT ONLY
  if (AiTuning.off.has("acrobats")) return 0.0;
  const late = 1 - ctx.timeFactor(AiTuning.tune.acrobatTurns!);
  const value = AiTuning.tune.acrobatEarly! + late * (AiTuning.tune.acrobatLate! - AiTuning.tune.acrobatEarly!);
  let r = 0.0;
  for (const acrobats of ctx.state.getFeatures(Acrobats)) {
    for (const meeple of acrobats.getMeeples(ctx.state)) {
      if (!(meeple instanceof Follower)) continue;
      r += ctx.ptsforPlayer(meeple.getPlayer(), value);
    }
  }
  return r;
}

export const AcrobatsAiCapability: AiCapability = {
  id: "acrobats",
  elements: ["acrobats"],
  levels: { 1: { terms: [{ order: 200, name: "acrobats", rate: rateAcrobats }] } },
  players: { easy: 1, medium: 1, hard: 1 },
};
