import { GoldminesCapability } from "../../game/capability/GoldminesCapability.js";
import type { Map as VMap } from "../../../../io/vavr/Map.js";
import type { Position } from "../../board/Position.js";
import { isInstanceOfMonastic } from "../../feature/Monastic.js";
import type { Scoreable } from "../../feature/Scoreable.js";
import type { ClassToken } from "../../../../lang/Class.js";
import type { Capability } from "../../game/Capability.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";
import { finalScoringTerm } from "./FinalScoringAi.js";

/**
 * Gold pieces of the Goldmines (element `gold`): a goldmine tile puts gold on itself and a
 * neighbour; whoever scores a feature there shares the gold, and the gold held pays at the end
 * (1 to 4 points a piece, the more pieces the more each is worth).
 *
 * level 1 - one rating: the gold a player holds is worth what the final scoring pays for it now.
 *           Gold is never lost again, so it counts in full from the start.
 * level 2 - the rating of level 1, and the gold still lying on the board: gold on the tiles of
 *           a road or city (around a monastery) goes to whoever scores that feature, so it is
 *           expected by the odds the feature is completed, shared among its owners. So the AI
 *           runs its features over gold, closes them in time, and sees the opponent's claim.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  goldKeep: 1.0, // weight of these points early in the game: gold in hand stays in hand
  goldClaim: 1.5, // level 2: points a piece of gold on the board is worth to who will claim it
});

/** Level 2: the gold on the tiles of the features that are not completed yet. */
function rateGoldOnBoard(ctx: AiContext): number {
  const state = ctx.state;
  const gold = state.getCapabilityModel<VMap<Position, number>>(
    GoldminesCapability as unknown as ClassToken<Capability<VMap<Position, number>>>,
  );
  if (gold === null || gold === undefined || gold.isEmpty()) return 0.0;
  let r = 0.0;
  for (const [feature, rated] of ctx.completables) {
    const owners = rated.getOwners();
    if (owners.isEmpty()) continue;
    const scoreable = feature as unknown as Scoreable;
    const places: Position[] = isInstanceOfMonastic(scoreable)
      ? scoreable.getRangeTiles(state).map((pt) => pt.getPosition()).toArray()
      : scoreable.getTilePositions().toArray();
    let pieces = 0;
    for (const pos of places) pieces += gold.get(pos).getOrElse(0);
    if (pieces === 0) continue;
    let odds = rated.getProbability();
    if (odds > 0.85) odds = 1.0;
    // a monastery's odds are the share of its missing tiles: all of them have to come
    if (isInstanceOfMonastic(scoreable)) odds = odds * odds;
    const each = (AiTuning.tune.goldClaim! * odds * ctx.closedShare * pieces) / owners.size();
    for (const owner of owners) r += ctx.ptsforPlayer(owner, each);
  }
  return r;
}

export const GoldAiCapability: AiCapability = {
  id: "gold",
  elements: ["gold"],
  levels: {
    1: { terms: [finalScoringTerm(230, "gold", GoldminesCapability as never, "gold", "goldKeep")] },
    2: {
      terms: [
        finalScoringTerm(230, "gold", GoldminesCapability as never, "gold", "goldKeep"),
        { order: 231, name: "gold-on-board", rate: rateGoldOnBoard },
      ],
    },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
