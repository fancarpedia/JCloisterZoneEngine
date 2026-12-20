import { isInstanceOfScoreable } from "../../feature/Scoreable.js";
import { BigFollower } from "../../figure/BigFollower.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The big follower (element `big-follower`).
 *
 * level 1 - no rating of its own: the core counts its power of 2 through the features and values it in the supply.
 * level 2 - the big follower is kept for where its power of 2 decides something: on a feature
 *           nobody else stands on it does what a small follower would do, and is then missing
 *           where a feature is fought over. So, while the game lasts, a big follower alone on
 *           a feature costs a little - the AI sends a small one when it has one, and the big
 *           one into a shared city or field, or onto a feature an opponent can still join.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  bigAlone: 0.8, // points a big follower alone on a feature costs its owner while the game lasts
  bigTurns: 10, // ... fully until this many turns are left
});

function rateBigFollowers(ctx: AiContext): number {
  const time = ctx.timeFactor(AiTuning.tune.bigTurns!);
  if (time <= 0) return 0.0;
  const state = ctx.state;
  let r = 0.0;
  for (const t of state.getDeployedMeeples()) {
    if (!(t._1 instanceof BigFollower)) continue;
    const feature = state.getFeature(t._2);
    if (feature === null || !isInstanceOfScoreable(feature)) continue;
    const owner = t._1.getPlayer();
    let contested = false;
    for (const other of feature.getFollowers(state)) {
      if (other.getPlayer().getIndex() !== owner.getIndex()) {
        contested = true;
        break;
      }
    }
    if (!contested) r -= ctx.ptsforPlayer(owner, AiTuning.tune.bigAlone! * time);
  }
  return r;
}

export const BigFollowerAiCapability: AiCapability = {
  id: "big-follower",
  elements: ["big-follower"],
  levels: {
    1: {},
    2: { terms: [{ order: 45, name: "big-follower", rate: rateBigFollowers }] },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
