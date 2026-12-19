import type { Set } from "../../../../io/vavr/Set.js";
import { HashSet } from "../../../../io/vavr/Set.js";
import type { MeepleAction } from "../../action/MeepleAction.js";
import type { FeaturePointer } from "../../board/pointer/FeaturePointer.js";
import { Ringmaster } from "../../figure/Ringmaster.js";
import { BigTopCapability } from "../../game/capability/BigTopCapability.js";
import { DragonCapability } from "../../game/capability/DragonCapability.js";
import { PortalCapability } from "../../game/capability/PortalCapability.js";
import { RingmasterCapability } from "../../game/capability/RingmasterCapability.js";
import { TowerCapability } from "../../game/capability/TowerCapability.js";
import { Flag } from "../../game/state/Flag.js";
import type { GameState } from "../../game/state/GameState.js";
import type { AiCapability } from "./AiCapabilities.js";
import { ringmasterSpaces } from "./RingmasterAiCapability.js";

/**
 * The magic portal of The Princess & the Dragon (element `portal`).
 *
 * A portal tile lets the player place a follower on any unoccupied, unfinished feature of the
 * board. The engine offers every place of every such feature - a lot to rate, and most of it
 * the same: where on a feature a follower stands does not matter in the plain game. It matters
 * only for what looks at tiles:
 *  - with towers (Exp. 4): every place matters, against the reach of each tower;
 *  - with the dragon: every place matters, against the dragon's possible walk;
 *  - with the ringmaster (Exp. 10): for the ringmaster, the places next to circus and acrobats
 *    spaces score more; with the big top, the places next to it;
 *  - with none of these: one place of a feature is enough to rate the placement.
 *
 * level 1 - no rating of its own: `portalOptions` is the list of places the search looks at.
 * Easy, Medium and Hard play level 1.
 */

/** The places a follower may go to through the portal that are worth rating (see above). The
 *  places on the tile just placed are always all kept. Any other action: its options as they
 *  are. */
export function portalOptions(state: GameState, action: MeepleAction): Set<FeaturePointer> {
  const options = action.getOptions();
  const placed = state.getLastPlaced();
  if (
    placed === null ||
    action.getOrigin() !== null ||
    !placed.getTile().hasModifier(PortalCapability.MAGIC_PORTAL) ||
    state.getFlags().contains(Flag.PORTAL_USED)
  ) {
    return options;
  }
  // towers and the dragon look at every tile: every place is a different placement
  if (state.hasCapability(TowerCapability as never) || state.hasCapability(DragonCapability as never)) {
    return options;
  }
  const here = placed.getPosition();
  const ringmaster =
    state.hasCapability(RingmasterCapability as never) &&
    (action.getMeepleType() as unknown) === (Ringmaster as unknown);
  const bigTop = state.hasCapability(BigTopCapability as never) ? state.getNeutralFigures().getBigTopDeployment() : null;

  const kept: FeaturePointer[] = [];
  // per feature: its first place, its best place for the ringmaster, its first place next to the big top
  const first = new Map<object, FeaturePointer>();
  const best = new Map<object, { fp: FeaturePointer; spaces: number }>();
  const top = new Map<object, FeaturePointer>();
  for (const fp of options) {
    if (fp.getPosition().equals(here)) {
      kept.push(fp);
      continue;
    }
    const feature = state.getFeaturePartOf(fp) as object | null;
    if (feature === null) {
      kept.push(fp);
      continue;
    }
    if (!first.has(feature)) first.set(feature, fp);
    if (ringmaster) {
      const spaces = ringmasterSpaces(state, fp.getPosition());
      const b = best.get(feature);
      if (spaces > 0 && (b === undefined || spaces > b.spaces)) best.set(feature, { fp, spaces });
    }
    if (bigTop !== null && !top.has(feature)) {
      const p = fp.getPosition();
      if (Math.abs(p.x - bigTop.x) <= 1 && Math.abs(p.y - bigTop.y) <= 1) top.set(feature, fp);
    }
  }
  for (const fp of first.values()) kept.push(fp);
  for (const b of best.values()) if (!kept.includes(b.fp)) kept.push(b.fp);
  for (const fp of top.values()) if (!kept.includes(fp)) kept.push(fp);
  return HashSet.ofAll(kept);
}

export const PortalAiCapability: AiCapability = {
  id: "portal",
  elements: ["portal"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
