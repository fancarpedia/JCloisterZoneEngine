import { Monastery } from "../../feature/Monastery.js";
import { Follower } from "../../figure/Follower.js";
import { ChurchCapability } from "../../game/capability/ChurchCapability.js";
import type { Player } from "../../Player.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * Darmstadt churches (element `church`, a tile feature): when a church is completed, whoever
 * has the most followers on it and the eight tiles around it gets 3 points more (a tie: each).
 *
 * level 1 - no rating of its own: the bonus is seen when it is scored.
 * level 2 - the bonus is expected: for every church not yet completed, the players with the
 *           most followers around it now get the 3 points by the odds the church is completed
 *           (nobody on the church: by the share of its tiles that lie). So the AI places a
 *           follower next to a church to take or share the bonus, and counts the opponent's.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  church: 1.0, // scale of the expected bonus of the most followers around a church
});

function rateChurches(ctx: AiContext): number {
  const state = ctx.state;
  let r = 0.0;
  for (const church of state.getFeatures(Monastery)) {
    if (!church.isChurch(state) || !church.isOpen(state)) continue;
    const at = church.getPlace().getPosition();
    const counts = new Map<number, { player: Player; n: number }>();
    let most = 0;
    for (const t of state.getDeployedMeeples()) {
      if (!(t._1 instanceof Follower)) continue;
      const p = t._2.getPosition();
      if (Math.abs(p.x - at.x) > 1 || Math.abs(p.y - at.y) > 1) continue;
      const player = t._1.getPlayer();
      const c = counts.get(player.getIndex()) ?? { player, n: 0 };
      c.n += 1;
      counts.set(player.getIndex(), c);
      if (c.n > most) most = c.n;
    }
    if (most === 0) continue;
    const rated = ctx.completables.get(church);
    let odds: number;
    if (rated !== undefined) {
      odds = rated.getProbability();
      if (odds > 0.85) odds = 1.0;
    } else {
      odds = state.getAdjacentAndDiagonalTiles(at).size() / 8;
    }
    const bonus = AiTuning.tune.church! * odds * ctx.closedShare * ChurchCapability.CHURCH_TILES_BONUS;
    for (const c of counts.values()) {
      if (c.n === most) r += ctx.ptsforPlayer(c.player, bonus);
    }
  }
  return r;
}

export const ChurchAiCapability: AiCapability = {
  id: "church",
  elements: ["church"],
  levels: {
    1: {},
    // after the core's features (20), whose odds of completion this uses
    2: { terms: [{ order: 29, name: "church", rate: rateChurches }] },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
