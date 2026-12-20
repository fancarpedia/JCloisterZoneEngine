import { Position } from "../../board/Position.js";
import type { Rotation } from "../../board/Rotation.js";
import { attributeIntValue, type XmlElement } from "../../XmlUtils.js";
import type { PlacementOption } from "../../board/PlacementOption.js";
import type { Tile } from "../../board/Tile.js";
import { City } from "../../feature/City.js";
import type { Feature } from "../../feature/Feature.js";
import { FamiliesModifier } from "../../feature/modifier/FamiliesModifier.js";
import { isInstanceOfStructure } from "../../feature/Structure.js";
import { PlaceTile } from "../../reducers/PlaceTile.js";
import { GameElementQuery } from "../setup/GameElementQuery.js";
import { Capability } from "../Capability.js";
import type { GameState } from "../state/GameState.js";

/** Family Feud: a city with pennant(s) carries a family colour (FAMILY modifier); a tile
 *  placement that would merge cities of two different (non-grey) families is forbidden. */
export class FamiliesCapability extends Capability<void> {
  static readonly FAMILY = new FamiliesModifier("family", new GameElementQuery("families"));

  override initFeature(_state: GameState, _tileId: string, feature: Feature, xml: XmlElement): Feature {
    if (feature instanceof City) {
      if ((attributeIntValue(xml, "pennants", 0) ?? 0) > 0) {
        const family = xml.hasAttribute("family") ? xml.getAttribute("family") : "blue";
        feature = feature.putModifier(FamiliesCapability.FAMILY, family);
      }
    }
    return feature;
  }

  override isTilePlacementAllowed(state: GameState, tile: Tile, placement: PlacementOption): boolean {
    const enabledBy = FamiliesCapability.FAMILY.getEnabledBy();
    // skip testing if FAMILY is not initialised by setup
    if (!(enabledBy !== null && enabledBy.apply(state))) return true;

    const pos = placement.getPosition();
    const rot = placement.getRotation();
    if (!this.mayConflict(state, tile, pos) || !this.mayConflictPerCity(state, tile, pos, rot)) return true;

    const finalState = new PlaceTile(tile, pos, rot).apply(state);

    const cities: City[] = [];
    for (const t of finalState.getTileFeatures2(pos)) {
      const f = t._2;
      if (!isInstanceOfStructure(f)) continue;
      if (
        f instanceof City &&
        !f.hasModifier(finalState, City.ELIMINATED_PENNANTS) &&
        f.getModifier(finalState, City.PENNANTS, 0) > 0
      ) {
        cities.push(f);
      }
    }

    if (cities.length === 0) return true; // no city with a pennant → allowed

    return !cities.some(
      (city) => city.getModifier(finalState, FamiliesCapability.FAMILY, null) === FamiliesModifier.CONFLICT,
    );
  }

  /** Cheap and safe filter before the full PlaceTile: two families can clash only when the
   *  placed tile and the tiles around it hold cities of at least two different (non-grey)
   *  families. A placement only merges cities of the four neighbouring tiles, and a city on the
   *  board carries the family of all its parts, so with one family or none in reach nothing
   *  can conflict and the result is the same as the full check. */
  private mayConflict(state: GameState, tile: Tile, pos: Position): boolean {
    const FAMILY = FamiliesCapability.FAMILY;
    let seen: string | null = null;
    const add = (family: string | null): boolean => {
      if (family === null || family === "grey") return false;
      if (family === FamiliesModifier.CONFLICT) return true;
      if (seen === null) {
        seen = family;
        return false;
      }
      return seen !== family;
    };
    for (const f of tile.getInitialFeatures().values()) {
      if (f instanceof City && add(f.getModifier(state, FAMILY, null))) return true;
    }
    for (const offset of Position.ADJACENT.values()) {
      const adjPos = pos.add(offset);
      if (state.getPlacedTile(adjPos) === null) continue;
      for (const t of state.getTileFeatures2(adjPos, City)) {
        if (add(t._2.getModifier(state, FAMILY, null))) return true;
      }
    }
    return false;
  }

  /** The finer filter, still without placing the tile: each city of the placed tile merges
   *  only with the cities its open edges touch. Two families can clash only when one city of
   *  the tile, with the cities it touches, holds two different (non-grey) families. A city with
   *  multi-edges (merges beyond its edges) goes to the full check. */
  private mayConflictPerCity(state: GameState, tile: Tile, pos: Position, rot: Rotation): boolean {
    const FAMILY = FamiliesCapability.FAMILY;
    for (const f of tile.getInitialFeatures().values()) {
      if (!(f instanceof City)) continue;
      const city = f.placeOnBoard(pos, rot) as City;
      if (!city.getMultiEdges().isEmpty()) return true;
      let seen: string | null = null;
      const add = (family: string | null): boolean => {
        if (family === null || family === "grey") return false;
        if (family === FamiliesModifier.CONFLICT) return true;
        if (seen === null) {
          seen = family;
          return false;
        }
        return seen !== family;
      };
      if (add(city.getModifier(state, FAMILY, null))) return true;
      for (const adjFp of city.getPlaces().head().getAdjacent()) {
        if (state.getPlacedTile(adjFp.getPosition()) === null) continue;
        const adj = state.getFeaturePartOf2(adjFp.getPosition(), adjFp.getLocation()!);
        if (adj !== null && adj._2 instanceof City && add(adj._2.getModifier(state, FAMILY, null))) return true;
      }
    }
    return false;
  }
}

Capability.register(FamiliesCapability);
