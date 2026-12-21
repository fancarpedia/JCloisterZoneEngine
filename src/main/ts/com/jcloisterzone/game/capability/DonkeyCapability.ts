import { HashSet, type Set } from "../../../../io/vavr/Set.js";
import type { BoardPointer } from "../../board/pointer/BoardPointer.js";
import type { FeaturePointer } from "../../board/pointer/FeaturePointer.js";
import type { PlacementOption } from "../../board/PlacementOption.js";
import { Position } from "../../board/Position.js";
import type { Tile } from "../../board/Tile.js";
import { City } from "../../feature/City.js";
import { type Completable, isInstanceOfCompletable } from "../../feature/Completable.js";
import { Garden } from "../../feature/Garden.js";
import { Monastery } from "../../feature/Monastery.js";
import { River } from "../../feature/River.js";
import { CompletableFeature } from "../../feature/CompletableFeature.js";
import { Marketplace } from "../../feature/Marketplace.js";
import { MonasticFeature } from "../../feature/MonasticFeature.js";
import { Road } from "../../feature/Road.js";
import { Donkey } from "../../figure/neutral/Donkey.js";
import type { NeutralFigure } from "../../figure/neutral/NeutralFigure.js";
import type { RandomGenerator } from "../../random/RandomGenerator.js";
import { MoveNeutralFigure } from "../../reducers/MoveNeutralFigure.js";
import { PlaceTile } from "../../reducers/PlaceTile.js";
import { DonkeyAction } from "../../action/DonkeyAction.js";
import type { PlayerAction } from "../../action/PlayerAction.js";
import { Capability } from "../Capability.js";
import type { GameState } from "../state/GameState.js";
import { PlacementCause } from "../../event/PlacementCause.js";


/** Donkey (Village Life) — a neutral figure that blocks completion of the feature(s)
 *  it sits on: a tile placement that would complete such a feature is forbidden. */
export class DonkeyCapability extends Capability<void> {
  override onStartGame(state: GameState, _random: RandomGenerator): GameState {
    state = state.setNeutralFigures(state.getNeutralFigures().setDonkey(new Donkey("donkey.1")));
    return new MoveNeutralFigure(
      state.getNeutralFigures().getDonkey() as unknown as NeutralFigure<BoardPointer>,
      new Position(0, 0),
    )
      .withCause(PlacementCause.rule("game-start"))
      .apply(state);
  }

  override isTilePlacementAllowed(state: GameState, tile: Tile, placement: PlacementOption): boolean {
    const donkeyPtr = state.getNeutralFigures().getDonkeyDeployment();
    if (donkeyPtr === null) return true;
    if (!this.mayTouchDonkeyTile(state, tile, placement.getPosition(), donkeyPtr)) return true;
    const completedBefore = this.getCompletedTileFeatures(state, donkeyPtr);
    const placed = new PlaceTile(tile, placement.getPosition(), placement.getRotation()).apply(state);
    const completedAfter = this.getCompletedTileFeatures(placed, donkeyPtr);
    return completedBefore === completedAfter;
  }

  override onActionPhaseEntered(state: GameState): GameState {
    const donkey = state.getNeutralFigures().getDonkey();
    if (donkey === null) return state;
    const donkeyPos = state.getNeutralFigures().getDonkeyDeployment();
    let positions: Set<Position> = HashSet.ofAll(state.getPlacedTiles().keySet());
    if (donkeyPos !== null) positions = positions.filter((p) => !p.equals(donkeyPos));
    // never onto the dragon's tile
    const dragonPos = state.getNeutralFigures().getDragonDeployment();
    if (dragonPos !== null) positions = positions.filter((p) => !p.equals(dragonPos));
    if (positions.isEmpty()) return state;
    return state.appendAction(new DonkeyAction(donkey.getId(), positions) as unknown as PlayerAction<unknown>);
  }

  /** FeatureCompletionBlocker: a completed feature the donkey sits on is blocked
   *  (e.g. a road completed by a tunnel join doesn't score while the donkey is on it). */
  isFeatureCompletionBlocked(state: GameState, fp: FeaturePointer): boolean {
    const f = state.getFeature(fp);
    if (f === null || !isInstanceOfCompletable(f) || !(f as unknown as Completable).isCompleted(state)) return false;
    const fishermen = Capability.tryClassForName("Fishermen");
    const hasFishermen = fishermen !== null && state.hasCapability(fishermen);
    if (f instanceof River && !hasFishermen) return false;
    const donkeyPos = state.getNeutralFigures().getDonkeyDeployment();
    return donkeyPos !== null && (f as unknown as Completable).getTilePositions().contains(donkeyPos);
  }

  /** Cheap and safe filter before the full PlaceTile. A placed tile closes only the edges
   *  around its own position, so a road, city or river of the donkey's tile that still has an
   *  open edge somewhere else stays open whatever merges (a road open by that edge stays open
   *  also with a marketplace). A monastery or fish hut is completed only by tiles around it.
   *  So the full check runs only next to the donkey (also diagonally), for a placed city with
   *  multi-edges, and when a feature of the donkey's tile has all its open edges around the placed
   *  tile (a road closed at both ends but open through a marketplace: when every road of the
   *  marketplace has its open ends there). Same result as the full check. */
  private mayTouchDonkeyTile(state: GameState, tile: Tile, pos: Position, donkeyPos: Position): boolean {
    if (Math.abs(pos.x - donkeyPos.x) <= 1 && Math.abs(pos.y - donkeyPos.y) <= 1) return true;
    for (const f of tile.getInitialFeatures().values()) {
      if (f instanceof City && !f.getMultiEdges().isEmpty()) return true;
    }
    for (const t of state.getTileFeatures2(donkeyPos)) {
      const f = t._2;
      if (!isInstanceOfCompletable(f) || f instanceof MonasticFeature) continue;
      if (!(f instanceof CompletableFeature)) return true;
      if (f.isCompleted(state)) continue;
      if (DonkeyCapability.openElsewhere(f, pos)) continue;
      // a road closed at both ends but open through its marketplace: it stays open while one
      // road of the marketplace keeps an end away from the placed tile
      if (!(f instanceof Road) || f.getOpenEdges().size() !== 0 || f.getMarketplaces().isEmpty()) return true;
      let marketOpen = false;
      for (const mfp of f.getMarketplaces()) {
        const market = state.getFeature(mfp);
        if (!(market instanceof Marketplace)) return true;
        for (const rfp of market.getAdjoiningRoads()) {
          const road = state.getFeature(rfp);
          if (!(road instanceof Road)) return true;
          if (DonkeyCapability.openElsewhere(road, pos)) {
            marketOpen = true;
            break;
          }
        }
        if (marketOpen) break;
      }
      if (!marketOpen) return true;
    }
    return false;
  }

  /** The feature keeps an open end that a tile placed at `pos` cannot close: an open edge away
   *  from `pos`, or an open tunnel end (placing a tile does not join tunnels). */
  private static openElsewhere(f: CompletableFeature<any>, pos: Position): boolean {
    if (f instanceof Road && !f.getOpenTunnelEnds().isEmpty()) return true;
    for (const e of f.getOpenEdges()) {
      if (!e.getP1().equals(pos) && !e.getP2().equals(pos)) return true;
    }
    return false;
  }

  /** Number of completed features on the donkey's tile (river only counts with Fishermen). */
  private getCompletedTileFeatures(state: GameState, pos: Position): number {
    const fishermen = Capability.tryClassForName("Fishermen");
    const hasFishermen = fishermen !== null && state.hasCapability(fishermen);
    let completed = 0;
    for (const t of state.getTileFeatures2(pos)) {
      const f = t._2;
      if (!isInstanceOfCompletable(f) || !(f as unknown as Completable).isCompleted(state)) continue;
      if (!(f instanceof River) || hasFishermen) completed++;
    }
    return completed;
  }
}

Capability.register(DonkeyCapability);
