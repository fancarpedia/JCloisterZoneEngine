import { Castle } from "../../feature/Castle.js";
import type { Structure } from "../../feature/Structure.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * Castles of Bridges, Castles & Bazaars (element `castle`, the number of castle tokens).
 *
 * When a player completes a city of two tiles, the engine offers a castle in place of the 4
 * points. The castle then scores the points of the next feature completed in its vicinity
 * (the six tiles around it) - or nothing, if the game ends first.
 *
 * level 1 - one rating: a castle is worth more than the 4 points it cost while the game is
 *           young (a road or city next to it will be completed), and less and less as the tiles
 *           run out. So the AI builds castles early and takes the 4 points late.
 * Tried and dropped: rating a castle by the
 *           best feature about to be completed in its vicinity lost against the flat value at
 *           level 2 (43.8 % of 32 games; with other weights 40.0 % of 60).
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  castleValue: 5.5, // an unscored castle, to its owner, early in the game
  castleTurns: 12, // it falls to nothing over this many last turns
});

function rateCastles(ctx: AiContext): number {
  // EXPERIMENT ONLY: without it a castle is worth nothing and is never built
  if (AiTuning.off.has("castle")) return 0.0;
  const time = ctx.timeFactor(AiTuning.tune.castleTurns!);
  if (time <= 0) return 0.0;
  let r = 0.0;
  for (const castle of ctx.state.getFeatures(Castle)) {
    const seen: number[] = [];
    for (const follower of (castle as unknown as Structure).getFollowers(ctx.state)) {
      const owner = follower.getPlayer();
      if (seen.includes(owner.getIndex())) continue;
      seen.push(owner.getIndex());
      r += ctx.ptsforPlayer(owner, time * AiTuning.tune.castleValue!);
    }
  }
  return r;
}

export const CastleAiCapability: AiCapability = {
  id: "castle",
  elements: ["castle"],
  levels: {
    1: { terms: [{ order: 160, name: "castle", rate: rateCastles }] },
  },
  players: { easy: 1, medium: 1, hard: 1 },
};
