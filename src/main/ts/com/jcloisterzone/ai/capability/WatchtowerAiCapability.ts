import { WatchtowerModifier } from "../../game/capability/WatchtowerCapability.js";
import { City } from "../../feature/City.js";
import { Monastery } from "../../feature/Monastery.js";
import { Road } from "../../feature/Road.js";
import { Follower } from "../../figure/Follower.js";
import type { GameState } from "../../game/state/GameState.js";
import type { PlacedTile } from "../../game/state/PlacedTile.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * Watchtowers (element `watchtower`): a follower on a watchtower tile gets a bonus for what lies
 * around the tower (pennants, monasteries, tiles with a city or a road, followers - by the
 * tower) when its feature is completed. Not at the end of the game.
 *
 * level 1 - no rating of its own: the bonus is seen when the feature is scored, not before.
 * level 2 - the bonus is expected: what the tower counts now (and a little for the free places
 *           around it), by the odds that the follower's feature is completed. So the AI puts a
 *           follower on the watchtower tile and not on the next one, builds what the tower
 *           counts around it, and closes the feature before the game ends.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  watchtower: 1.0, // scale of the expected bonus of a follower on a watchtower tile
  watchtowerGrowth: 0.3, // share of the free places around the tower expected to add to the count
});

/** What the watchtower on `tile` counts now, in points. */
function bonusNow(state: GameState, tile: PlacedTile, tower: WatchtowerModifier): number {
  const pos = tile.getPosition();
  const around: PlacedTile[] = [...state.getAdjacentAndDiagonalTiles(pos), tile];
  let count = 0;
  switch (tower.subject) {
    case "coat-of-arms":
      for (const pt of around) {
        for (const f of pt.getTile().getInitialFeatures().values()) {
          if (!(f instanceof City)) continue;
          const fp = f.getPlaces().head().setPosition(pt.getPosition()).rotateCW(pt.getRotation());
          const city = state.getFeature(fp);
          if (city instanceof City && !city.hasModifier(state, City.ELIMINATED_PENNANTS)) {
            count += f.getModifier(state, City.PENNANTS, 0);
          }
        }
      }
      break;
    case "monastery":
      for (const pt of around) {
        for (const f of pt.getTile().getInitialFeatures().values()) {
          if (f instanceof Monastery) count += 1;
        }
      }
      break;
    case "city":
    case "road": {
      const kind = tower.subject === "city" ? City : Road;
      for (const pt of around) {
        for (const f of pt.getTile().getInitialFeatures().values()) {
          if (f instanceof kind) {
            count += 1;
            break;
          }
        }
      }
      break;
    }
    case "meeple":
      for (const t of state.getDeployedMeeples()) {
        if (!(t._1 instanceof Follower)) continue;
        const at = t._2.getPosition();
        if (Math.abs(pos.x - at.x) <= 1 && Math.abs(pos.y - at.y) <= 1) count += 1;
      }
      break;
  }
  return count * tower.points;
}

function rateWatchtowers(ctx: AiContext): number {
  const state = ctx.state;
  let r = 0.0;
  for (const t of state.getDeployedMeeples()) {
    if (!(t._1 instanceof Follower)) continue;
    const tile = state.getPlacedTile(t._2.getPosition());
    if (tile === null) continue;
    let tower: WatchtowerModifier | null = null;
    for (const mod of tile.getTile().getTileModifiers()) {
      if (mod instanceof WatchtowerModifier) tower = mod;
    }
    if (tower === null) continue;
    const feature = state.getFeature(t._2);
    if (feature === null) continue;
    const rated = ctx.completables.get(feature);
    if (rated === undefined) continue; // a field: the bonus comes with a completed feature only
    let odds = rated.getProbability();
    if (odds > 0.85) odds = 1.0;
    // the free places around the tower: what comes there may count too (not for the pennants
    // and monasteries, which are rare)
    let growth = 0.0;
    if (tower.subject === "city" || tower.subject === "road" || tower.subject === "meeple") {
      const free = 8 - state.getAdjacentAndDiagonalTiles(tile.getPosition()).size();
      growth = AiTuning.tune.watchtowerGrowth! * free * tower.points;
    }
    const bonus = AiTuning.tune.watchtower! * odds * ctx.closedShare * (bonusNow(state, tile, tower) + growth);
    r += ctx.ptsforPlayer(t._1.getPlayer(), bonus);
  }
  return r;
}

export const WatchtowerAiCapability: AiCapability = {
  id: "watchtower",
  elements: ["watchtower"],
  levels: {
    1: {},
    // after the core's features (20), whose odds of completion this uses
    2: { terms: [{ order: 28, name: "watchtower", rate: rateWatchtowers }] },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
