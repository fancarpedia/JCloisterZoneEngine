import type { MeepleAction } from "../../action/MeepleAction.js";
import { Phantom } from "../../figure/Phantom.js";
import { SmallFollower } from "../../figure/SmallFollower.js";
import { PhantomPhase } from "../../game/phase/PhantomPhase.js";
import type { GameState } from "../../game/state/GameState.js";
import type { FeaturePointer } from "../../board/pointer/FeaturePointer.js";
import type { Set } from "../../../../io/vavr/Set.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The phantom (element `phantom`): a second follower placed after the first in the same turn.
 *
 * level 1 - no rating of its own: the phantom is a follower, its placement is one more step of the
 *           turn the search already plans.
 * level 2 - the phantom in the supply is worth something (`phantomKeep`, falling to nothing in
 *           the last turns). The engine offers it in the turn's first placement too, where it
 *           takes the place of a normal follower and the second placement is lost; level 1 used
 *           it there as eagerly as any follower (players' report, round 23). With the keep value
 *           a normal follower goes first, and the phantom is placed when it pays more than
 *           keeping it - above all on a feature finished that turn, where it comes straight back.
 *           And in the turn's first placement the phantom is not offered where a normal
 *           follower can go (`phantomOptions`): the normal follower goes there, and the phantom
 *           may still follow it. The phantom goes first only where no normal follower can.
 * Easy plays level 1, Medium and Hard play level 2.
 * Measured (round 23, Medium against Medium at level 1): judgement 56.5 % of 400 (keep 3: 55.1 %
 * of 350, keep 0: 48.0 % of 200), full play 52.5 % of 80.
 */

AiTuning.define({
  phantomKeep: 1.5, // the phantom in the supply (round 23: 1.5 56.5% of 400, 3 55%, 0 48%)
});

function ratePhantom(ctx: AiContext): number {
  const time = ctx.timeFactor(6);
  if (time <= 0) return 0.0;
  let r = 0.0;
  for (const player of ctx.state.getPlayers().getPlayers()) {
    for (const f of player.getFollowers(ctx.state)) {
      if (f instanceof Phantom && f.isInSupply(ctx.state)) {
        r += ctx.ptsforPlayer(player, time * AiTuning.tune.phantomKeep!);
      }
    }
  }
  return r;
}

/** The places offered to the meeple of `action`. At level 2, in the turn's first placement
 *  (not the phantom's own phase), the phantom leaves out every place a normal follower of the
 *  same action list can take: the follower there with the phantom still to come is all that
 *  the phantom first can be, and more. */
export function phantomOptions(
  state: GameState,
  action: MeepleAction,
  options: Set<FeaturePointer>,
  level: number,
): Set<FeaturePointer> {
  if (level < 2 || (action.getMeepleType() as unknown) !== (Phantom as unknown)) return options;
  if (state.getPhase() instanceof PhantomPhase) return options;
  let small: Set<FeaturePointer> | null = null;
  for (const a of state.getPlayerActions()!.getActions()) {
    const m = a as MeepleAction;
    if (typeof m.getMeepleType === "function" && (m.getMeepleType() as unknown) === (SmallFollower as unknown)) {
      small = small === null ? m.getOptions() : small.union(m.getOptions());
    }
  }
  if (small === null) return options;
  const smallSet = small;
  return options.filter((fp) => !smallSet.contains(fp));
}

export const PhantomAiCapability: AiCapability = {
  id: "phantom",
  elements: ["phantom"],
  levels: { 1: {}, 2: { terms: [{ order: 111, name: "phantom", rate: ratePhantom }] } },
  players: { easy: 1, medium: 2, hard: 2 },
};
