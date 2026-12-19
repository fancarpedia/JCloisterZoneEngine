import type { MeeplePointer } from "../../board/pointer/MeeplePointer.js";
import { Follower } from "../../figure/Follower.js";
import { Rule } from "../../game/Rule.js";
import { Fairy } from "../../figure/neutral/Fairy.js";
import { withoutOpponentFigure } from "./LookaheadAi.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The fairy of The Princess & the Dragon (element `fairy`), with both values of the rule
 * `fairy-placement` (next to a follower, or on a tile).
 *
 * In place of a follower a player may move the fairy to one of its followers. The fairy gives
 * its owner 1 point at the start of each of its turns and 3 points when the feature is scored,
 * and the dragon does not come to its tile.
 *
 * level 1 - one rating: the fairy next to a follower is worth a couple of points to that
 *           follower's owner (the points to come), nothing at the very end. The safety from the
 *           dragon is counted by the dragon's rating. So the AI takes the fairy when it has
 *           nothing better to do with its turn, and takes it back from an opponent.
 * Tried and dropped: rating the fairy by the follower
 *           it stands with (a point a turn while it stays, 3 points with the odds that the
 *           follower's feature is completed) lost, 46.9 % of 32 games and -4.3 points against
 *           the flat value - the fairy was taken too often in place of a follower.
 * level 2 - the rating of level 1; the look-ahead does not search where the opponent would move
 *           the fairy.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  fairy: 2.0, // the fairy next to a follower, to its owner
});

function rateFairy(ctx: AiContext): number {
  // EXPERIMENT ONLY
  if (AiTuning.off.has("fairy")) return 0.0;
  const pointer = ctx.state.getNeutralFigures().getFairyDeployment();
  if (pointer === null) return 0.0;
  const time = ctx.timeFactor(3);
  if (time <= 0) return 0.0;
  const value = time * AiTuning.tune.fairy!;
  const onTile = ctx.state.getStringRule(Rule.FAIRY_PLACEMENT) === "on-tile";
  const meepleId = onTile ? null : (pointer as MeeplePointer).getMeepleId();
  const seen: number[] = [];
  let r = 0.0;
  for (const t of ctx.state.getDeployedMeeples()) {
    if (!(t._1 instanceof Follower)) continue;
    if (onTile) {
      if (!t._2.getPosition().equals(pointer.getPosition())) continue;
    } else if (t._1.getId() !== meepleId) {
      continue;
    }
    const owner = t._1.getPlayer();
    if (seen.includes(owner.getIndex())) continue;
    seen.push(owner.getIndex());
    r += ctx.ptsforPlayer(owner, value);
  }
  return r;
}

export const FairyAiCapability: AiCapability = {
  id: "fairy",
  elements: ["fairy"],
  rules: ["fairy-placement"],
  levels: {
    1: { terms: [{ order: 220, name: "fairy", rate: rateFairy }] },
    2: {
      terms: [{ order: 220, name: "fairy", rate: rateFairy }],
      lookahead: withoutOpponentFigure(Fairy as never),
    },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
