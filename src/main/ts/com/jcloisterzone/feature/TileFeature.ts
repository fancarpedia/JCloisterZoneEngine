import { Tuple2 } from "../../../io/vavr/Tuple.js";
import { HashSet, type Set } from "../../../io/vavr/Set.js";
import { List, Stream } from "../../../io/vavr/SeqTypes.js";
import type { ClassToken } from "../../../lang/Class.js";
import type { Player } from "../Player.js";
import type { Position } from "../board/Position.js";
import type { Rotation } from "../board/Rotation.js";
import { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import type { Follower } from "../figure/Follower.js";
import type { Meeple } from "../figure/Meeple.js";
import type { Special } from "../figure/Special.js";
import type { Capability } from "../game/Capability.js";
import type { GameState } from "../game/state/GameState.js";
import type { Feature } from "./Feature.js";
import type { Structure } from "./Structure.js";

/**
 * Abstract base for features stored on tiles (holds the `places` list) and
 * provides the Java {@code Structure} interface default methods. Concrete
 * non-scoreable structures (Quarter, edge features via subclasses) extend this.
 */
/** A deployed meeple with its place in the order of the deployed meeples. */
type IndexedMeeple = [number, Tuple2<Meeple, FeaturePointer>];
/** The deployed meeples by the tile they stand on, kept by the (immutable) map of deployed
 *  meeples: built once for all features and all states sharing that map. */
const MEEPLES_BY_TILE = new WeakMap<object, Map<number, IndexedMeeple[]>>();

function tileKey(pos: Position): number {
  return (pos.x + 32768) * 65536 + (pos.y + 32768);
}

function meeplesByTile(state: GameState): Map<number, IndexedMeeple[]> {
  const deployed = state.getDeployedMeeples();
  let index = MEEPLES_BY_TILE.get(deployed);
  if (index === undefined) {
    index = new Map();
    let i = 0;
    for (const t of deployed) {
      const key = tileKey(t._2.getPosition());
      const entry: IndexedMeeple = [i++, t];
      const onTile = index.get(key);
      if (onTile) onTile.push(entry);
      else index.set(key, [entry]);
    }
    MEEPLES_BY_TILE.set(deployed, index);
  }
  return index;
}

export abstract class TileFeature implements Structure {
  protected readonly places: List<FeaturePointer>;

  constructor(places: List<FeaturePointer>) {
    this.places = places;
  }

  getPlaces(): List<FeaturePointer> {
    return this.places;
  }

  getPlace(): FeaturePointer {
    return this.places.head();
  }

  abstract placeOnBoard(pos: Position, rot: Rotation): Feature;

  toString(): string {
    return (this.constructor as { simpleName?: string }).simpleName ?? this.constructor.name;
  }

  // --- Feature default ---
  getTilePositions(): Set<Position> {
    return HashSet.ofAll(this.places.map((fp) => fp.getPosition()).toArray());
  }

  /** Whether this is a {@link Structure} (a meeple-deployable feature). In the Java
   *  hierarchy TileFeature is only a Feature; the pure EdgeFeature subclasses
   *  (AbbeyEdge/Bush/CityGate) are NOT Structures and override this to false. */
  isStructure(): boolean {
    return true;
  }

  // --- Structure defaults ---
  /** `places` as a hash set, built on first use (features are immutable; called very often
   *  by scoring and by the AI's look-ahead). */
  private placeSet: Set<FeaturePointer> | null = null;
  /** The tiles of `places` as keys of the meeple index, built on first use. */
  private tileKeys: number[] | null = null;
  private tileKeySet: globalThis.Set<number> | null = null;

  getMeeples2(state: GameState): Stream<Tuple2<Meeple, FeaturePointer>> {
    if (this.placeSet === null) this.placeSet = HashSet.ofAll(this.places);
    const fps = this.placeSet;
    const byTile = meeplesByTile(state);
    if (byTile.size === 0) return Stream.empty();
    if (this.tileKeys === null) {
      const keys = new globalThis.Set<number>();
      for (const fp of this.places) keys.add(tileKey(fp.getPosition()));
      this.tileKeys = [...keys];
    }
    // only the meeples on this feature's tiles are compared (the shorter side is walked)
    const found: IndexedMeeple[] = [];
    if (this.tileKeys.length <= byTile.size) {
      for (const key of this.tileKeys) {
        const onTile = byTile.get(key);
        if (onTile) for (const e of onTile) if (fps.contains(e[1]._2)) found.push(e);
      }
    } else {
      if (this.tileKeySet === null) this.tileKeySet = new globalThis.Set(this.tileKeys);
      const tiles = this.tileKeySet;
      for (const [key, onTile] of byTile) {
        if (!tiles.has(key)) continue;
        for (const e of onTile) if (fps.contains(e[1]._2)) found.push(e);
      }
    }
    if (found.length === 0) return Stream.empty();
    if (found.length === 1) return Stream.of(found[0]![1]);
    // in the order of the deployed meeples, as before
    found.sort((a, b) => a[0] - b[0]);
    return Stream.ofAll(found.map((e) => e[1]));
  }

  getMeeples(state: GameState): Stream<Meeple> {
    return this.getMeeples2(state).map((t) => t._1) as Stream<Meeple>;
  }

  getFollowers2(state: GameState): Stream<Tuple2<Follower, FeaturePointer>> {
    return this.getMeeples2(state)
      .filter((t) => t._1.isFollower())
      .map((t) => t.map1((f) => f as Follower)) as Stream<Tuple2<Follower, FeaturePointer>>;
  }

  getFollowers(state: GameState): Stream<Follower> {
    return this.getFollowers2(state).map((t) => t._1) as Stream<Follower>;
  }

  getSpecialMeeples2(state: GameState): Stream<Tuple2<Special, FeaturePointer>> {
    return this.getMeeples2(state)
      .filter((t) => t._1.isSpecial())
      .map((t) => t.map1((m) => m as Special)) as Stream<Tuple2<Special, FeaturePointer>>;
  }

  getSpecialMeeples(state: GameState): Stream<Special> {
    return this.getSpecialMeeples2(state).map((t) => t._1) as Stream<Special>;
  }

  isOccupied(state: GameState): boolean {
    return !this.getMeeples(state).isEmpty();
  }

  isOccupiedBy(state: GameState, p: Player): boolean {
    return !this.getFollowers(state).find((m) => m.getPlayer().equals(p)).isEmpty();
  }

  getRequiredCapability(): ClassToken<Capability<unknown>> | null {
    return null;
  }

  // --- EdgeFeature defaults (harmless for non-edge features) ---
  isMergeableWith(other: { constructor: unknown }): boolean {
    return this.constructor === other.constructor;
  }

  getProxyTarget(): FeaturePointer | null {
    return null;
  }

  // --- immutable helpers ---
  protected mergePlaces(obj: TileFeature): List<FeaturePointer> {
    return this.places.appendAll(obj.places) as List<FeaturePointer>;
  }

  protected placeOnBoardPlaces(pos: Position, rot: Rotation): List<FeaturePointer> {
    return this.places.map((fp) => fp.rotateCW(rot).translate(pos)) as List<FeaturePointer>;
  }
}
