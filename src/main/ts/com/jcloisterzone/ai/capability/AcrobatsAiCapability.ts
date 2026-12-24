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
 * level 2 - (round 26, from the players) an opponent's acrobat next to the big top is rated at its
 *           full 5 points, which it gets sooner or later anyway. So scoring a full pyramid there
 *           costs nothing by itself, and takes the points of the next token from the opponent (the
 *           big top's rating: a share of the average token left, more while the 7 and the 5s are
 *           still in). Medium judgement against level 1: 51.0 % of 400, +0.4; for every
 *           opponent's acrobat at 4 points 50.5 % of 400.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  acrobatEarly: 0.3, // a follower on an acrobats space while the game is young
  acrobatLate: 4.5, // ...and at the end
  acrobatTurns: 6, // the last turns over which it rises
  acrobatFoe: 5.0, // level 2: an opponent's acrobat next to the big top, at any time
});

function rateAcrobatsWith(ctx: AiContext, foe: number | null): number {
  // EXPERIMENT ONLY
  if (AiTuning.off.has("acrobats")) return 0.0;
  const late = 1 - ctx.timeFactor(AiTuning.tune.acrobatTurns!);
  const value = AiTuning.tune.acrobatEarly! + late * (AiTuning.tune.acrobatLate! - AiTuning.tune.acrobatEarly!);
  const top = ctx.state.getNeutralFigures().getBigTopDeployment();
  let r = 0.0;
  for (const acrobats of ctx.state.getFeatures(Acrobats)) {
    const pos = acrobats.getPlace().getPosition();
    const nearTop = top !== null && Math.abs(pos.x - top.x) <= 1 && Math.abs(pos.y - top.y) <= 1;
    for (const meeple of acrobats.getMeeples(ctx.state)) {
      if (!(meeple instanceof Follower)) continue;
      const own = meeple.getPlayer().getIndex() === ctx.me.getIndex();
      r += ctx.ptsforPlayer(meeple.getPlayer(), own || foe === null || !nearTop ? value : Math.max(foe, value));
    }
  }
  return r;
}

const rateAcrobats = (ctx: AiContext): number => rateAcrobatsWith(ctx, null);
const rateAcrobatsMedium = (ctx: AiContext): number => rateAcrobatsWith(ctx, AiTuning.tune.acrobatFoe!);

export const AcrobatsAiCapability: AiCapability = {
  id: "acrobats",
  elements: ["acrobats"],
  levels: {
    1: { terms: [{ order: 200, name: "acrobats", rate: rateAcrobats }] },
    2: { terms: [{ order: 200, name: "acrobats", rate: rateAcrobatsMedium }] },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
