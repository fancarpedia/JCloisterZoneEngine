import { Location } from "../../board/Location.js";
import { Garden } from "../../feature/Garden.js";
import { MonasticFeature } from "../../feature/MonasticFeature.js";
import { Abbot } from "../../figure/Abbot.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The abbot (element `abbot`): a follower for monasteries and gardens that may leave early and
 * score what its feature has so far.
 *
 * level 1 - no rating of its own: the abbot is a follower like any other, and taking it back is a move
 *           the search rates by the points it pays and the follower it frees.
 * level 2 - an abbot on an unfinished monastery is worth `abbotMonastery` points more while gardens
 *           are left in the pack (fully from 4 gardens on), falling to nothing over the last 10
 *           turns. The abbot takes a good monastery when it comes instead of waiting for a garden.
 *           A follower on a special monastery's abbot place (AS_ABBOT) is not an abbot here.
 *
 *           Round 25, Medium judgement against level 1, 400 games each:
 *           - gardens with hills: 58.2 % and 55.0 % on two seed sets; weight 2 56.2 %;
 *           - gardens only: 54.1 % and 50.7 %, weight 2 53.4 % and 50.2 %;
 *           - gardens with vineyards (counted for gardens): 50.0 % (250 games).
 *           Tried and dropped (NOT-WORKING 4h): the players' "rather the garden" (the abbot
 *           waits for gardens): 46.8 %, weight 2 41.9 %; taking the abbot back from a monastery
 *           or garden that can no longer be completed (a missing neighbour with no fitting tile
 *           left, tiles possibly under hills counted as hardly drawable): 48.0 % with gardens,
 *           50.0 % with hills - the search already takes it back when that pays.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  abbotMonastery: 1.0, // points an abbot on a monastery is worth more while gardens are left
});

/** Gardens on the tiles left in the pack (those under hills included), by the pack's groups. */
const GARDENS_LEFT = new WeakMap<object, number>();
function gardensLeft(ctx: AiContext): number {
  const groups = ctx.state.getTilePack()!.getGroups();
  let n = GARDENS_LEFT.get(groups);
  if (n === undefined) {
    n = 0;
    for (const g of groups.values()) {
      for (const tile of g.getTiles()) {
        for (const f of tile.getInitialFeatures().values()) if (f instanceof Garden) n += 1;
      }
    }
    GARDENS_LEFT.set(groups, n);
  }
  return n;
}

function rateAbbots(ctx: AiContext): number {
  const time = ctx.timeFactor(10);
  if (time <= 0) return 0.0;
  const state = ctx.state;
  let r = 0.0;
  let gardens = -1;
  for (const t of state.getDeployedMeeples()) {
    if (!(t._1 instanceof Abbot) || t._2.getLocation() === Location.AS_ABBOT) continue;
    const feature = state.getFeature(t._2);
    if (!(feature instanceof MonasticFeature) || feature instanceof Garden || !feature.isOpen(state)) continue;
    if (gardens < 0) gardens = gardensLeft(ctx);
    if (gardens <= 0) return r;
    r += ctx.ptsforPlayer(t._1.getPlayer(), AiTuning.tune.abbotMonastery! * Math.min(1, gardens / 4) * time);
  }
  return r;
}

export const AbbotAiCapability: AiCapability = {
  id: "abbot",
  elements: ["abbot"],
  levels: { 1: {}, 2: { terms: [{ order: 45, name: "abbot", rate: rateAbbots }] } },
  players: { easy: 1, medium: 2, hard: 2 },
};
