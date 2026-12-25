import type { ClassToken } from "../../../../lang/Class.js";
import { Position } from "../../board/Position.js";
import { Follower } from "../../figure/Follower.js";
import { BigTopCapability } from "../../game/capability/BigTopCapability.js";
import type { GameState } from "../../game/state/GameState.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The big top of Under the Big Top (element `big-top`).
 *
 * The big top stands on the last circus tile placed. When it leaves (the next circus tile) or
 * the game ends, an animal token is turned over and every follower on the nine tiles around
 * it scores the token's value.
 *
 * level 1 - one rating: a follower next to the big top is worth a share of the average token
 *           still unused (it may have gone home before the big top leaves). So the AI likes a
 *           follower near the big top, and a circus tile placed next to its own followers.
 * level 2 - (round 29) the token a turn turns over is drawn at its end, so the search drew another one
 *           for every move it tried, and a lucky token could decide between them on every circus
 *           tile. Now every move is judged by the same token, the one closest to the average of
 *           the tokens left. Medium judgement against level 1: 72.4 % of 400, +23.0 points a game.
 * Easy plays level 1, Medium and Hard play level 2.
 *
 * Tried and dropped: a level 2 with the odds counted for each follower (a farmer stays, a
 * follower of an open feature goes home if it is completed before the next circus tile, by the
 * circus tiles left in the pack). 48.1 % of 80 games against level 1, 50.6 % at 0.7 of the
 * worth - no gain. Round 26: acrobats next to the big top at 0.95 of the average token (they
 * only leave when their pyramid is scored): 46.9 % of 400.
 */

AiTuning.define({
  bigTopShare: 0.6, // odds that a follower next to the big top is still there when it scores
});

/** The random that turns over the unused token closest to the average of them. */
function averageToken(state: GameState): number | null {
  if (AiTuning.off.has("big-top-token")) return null;
  if (state.getNeutralFigures().getBigTopDeployment() === null) return null;
  const capability = state.getCapabilities().get(BigTopCapability as unknown as ClassToken<BigTopCapability>);
  const tokens = capability === null ? [] : capability.getUnusedTokens(state);
  if (tokens.length === 0) return null;
  let sum = 0;
  for (const token of tokens) sum += token.points;
  const average = sum / tokens.length;
  let best = 0;
  tokens.forEach((token, i) => {
    if (Math.abs(token.points - average) < Math.abs(tokens[best]!.points - average)) best = i;
  });
  return (best + 0.5) / tokens.length;
}

function rateBigTop(ctx: AiContext): number {
  // EXPERIMENT ONLY
  if (AiTuning.off.has("big-top")) return 0.0;
  const pos = ctx.state.getNeutralFigures().getBigTopDeployment();
  if (pos === null) return 0.0;
  const capability = ctx.state.getCapabilities().get(BigTopCapability as unknown as ClassToken<BigTopCapability>);
  if (capability === null) return 0.0;
  const tokens = capability.getUnusedTokens(ctx.state);
  if (tokens.length === 0) return 0.0;
  let sum = 0;
  for (const token of tokens) sum += token.points;
  const value = AiTuning.tune.bigTopShare! * (sum / tokens.length);
  let r = 0.0;
  for (const t of ctx.state.getDeployedMeeples()) {
    if (!(t._1 instanceof Follower)) continue;
    const p: Position = t._2.getPosition();
    if (Math.abs(p.x - pos.x) > 1 || Math.abs(p.y - pos.y) > 1) continue;
    r += ctx.ptsforPlayer(t._1.getPlayer(), value);
  }
  return r;
}

export const BigTopAiCapability: AiCapability = {
  id: "big-top",
  elements: ["big-top"],
  levels: {
    1: { terms: [{ order: 190, name: "big-top", rate: rateBigTop }] },
    2: { terms: [{ order: 190, name: "big-top", rate: rateBigTop }], turnEndRandom: averageToken },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
