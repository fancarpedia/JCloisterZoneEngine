import { Location } from "../../board/Location.js";
import { Monastery } from "../../feature/Monastery.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The special monasteries (element `monastery`, rule `keep-monasteries`): a follower may stand in
 * one as a monk (an ordinary monastery) or as an abbot - the abbot stays to the end and then
 * scores 1 point for the monastery and 1 for every tile of the unbroken rows north, east, south
 * and west of it.
 *
 * level 1 - no rating of its own: the monastery is rated like a monastery. The abbot's place
 *           pays nothing the AI can see, so the AI stands there as a monk only.
 * level 2 - the abbot is rated: the rows as they are now, and what they can still grow by (a row
 *           grows while its end is a free place a tile can fit; early in the game by more). So
 *           the AI takes the abbot's place where the rows are long or the game is young, the
 *           monk's place where the monastery is nearly surrounded, and lengthens its own rows.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  abbotRow: 1.0, // scale of the points an abbot has in its rows now
  abbotGrowth: 2.5, // tiles a row with an open end is expected to grow by, early in the game
  abbotTurns: 30, // the growth counts fully until this many turns are left
});

/** What the abbot of `monastery` can expect at the end. */
function abbotPoints(ctx: AiContext, monastery: Monastery): number {
  const state = ctx.state;
  const now = 1 + monastery.getAbbotRangeTiles(state).size();
  let growth = 0.0;
  for (const direction of Location.SIDES) {
    let pos = monastery.getPosition().add(direction);
    while (state.getPlacedTile(pos) !== null) pos = pos.add(direction);
    growth += ctx.positionProbability.get(pos).getOrElse(0.0);
  }
  return (
    AiTuning.tune.abbotRow! * now +
    AiTuning.tune.abbotGrowth! * growth * ctx.timeFactor(AiTuning.tune.abbotTurns!)
  );
}

function rateAbbots(ctx: AiContext): number {
  let r = 0.0;
  for (const monastery of ctx.state.getFeatures(Monastery)) {
    if (!monastery.isSpecialMonastery(ctx.state)) continue;
    const owners = monastery.getMonasteryOwners(ctx.state);
    if (owners.isEmpty()) continue;
    const points = abbotPoints(ctx, monastery);
    for (const owner of owners) r += ctx.ptsforPlayer(owner, points);
  }
  return r;
}

export const MonasteriesAiCapability: AiCapability = {
  id: "monastery",
  elements: ["monastery"],
  rules: ["keep-monasteries"],
  levels: {
    1: {},
    2: { terms: [{ order: 27, name: "special-monastery", rate: rateAbbots }] },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
