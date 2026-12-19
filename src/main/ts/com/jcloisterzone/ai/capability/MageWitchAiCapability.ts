import { HashSet, type Set } from "../../../../io/vavr/Set.js";
import type { NeutralFigureAction } from "../../action/NeutralFigureAction.js";
import type { FeaturePointer } from "../../board/pointer/FeaturePointer.js";
import type { GameState } from "../../game/state/GameState.js";
import { Mage } from "../../figure/neutral/Mage.js";
import { Witch } from "../../figure/neutral/Witch.js";
import { withoutOpponentFigure } from "./LookaheadAi.js";
import type { AiCapability } from "./AiCapabilities.js";

/**
 * The mage and the witch (elements `mage`, `witch`): the mage adds a point per tile to its city or
 * road, the witch halves it.
 *
 * level 1 - no rating of its own: both change the points of the feature they stand on, and the core
 *           rates features by the points the engine counts for them. Moving and removing the
 *           two are moves of the search.
 *           The engine offers every tile of every open city and road; it makes no difference
 *           on which tile of a feature the figure stands, so one place per feature is searched
 *           ({@link figureOptions}).
 * level 2 - the look-ahead does not search where the opponent would move the mage or the witch.
 * Easy plays level 1, Medium and Hard play level 2.
 */

/** One place per feature of those a neutral figure may go to. */
export function figureOptions(state: GameState, action: NeutralFigureAction): Set<FeaturePointer> {
  const kept: FeaturePointer[] = [];
  const seen = new globalThis.Set<object>();
  for (const fp of action.getOptions()) {
    const feature = state.getFeaturePartOf(fp) as object | null;
    if (feature !== null) {
      if (seen.has(feature)) continue;
      seen.add(feature);
    }
    kept.push(fp);
  }
  return HashSet.ofAll(kept);
}

const MAGE = withoutOpponentFigure(Mage as never)!;
const WITCH = withoutOpponentFigure(Witch as never)!;

export const MageWitchAiCapability: AiCapability = {
  id: "mage-witch",
  elements: ["mage", "witch"],
  levels: {
    1: {},
    2: {
      lookahead: {
        keepOpponentOption: (state, msg) =>
          MAGE.keepOpponentOption!(state, msg) && WITCH.keepOpponentOption!(state, msg),
      },
    },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
