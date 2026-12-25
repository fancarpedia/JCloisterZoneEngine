import { HashMap, type Map as VMap } from "../../../../io/vavr/Map.js";
import { Tuple2 } from "../../../../io/vavr/Tuple.js";
import type { Set } from "../../../../io/vavr/Set.js";
import type { Edge } from "../../board/Edge.js";
import { Position } from "../../board/Position.js";
import type { PointsExpression } from "../../event/PointsExpression.js";
import { type Completable, isInstanceOfCompletable } from "../../feature/Completable.js";
import { CompletableFeature } from "../../feature/CompletableFeature.js";
import type { Feature } from "../../feature/Feature.js";
import type { PlacedTile } from "../../game/state/PlacedTile.js";
import type { GameState } from "../../game/state/GameState.js";
import type { Player } from "../../Player.js";
import { CompletableRanking } from "../player/CompletableRanking.js";
import type { AiAssembly } from "./AiCapabilities.js";
import { AiTuning } from "./AiTuning.js";

/** The tiles of a pack that fit a border, by the border's edge mask; by the key of the pack's
 *  patterns (PatternCounts.key). Emptied when it grows large. */
const MATCHING_TILES = new Map<string, Map<number, number>>();
/** The last position probabilities counted for a board; kept by its (immutable) placed tiles. */
const POSITION_PROBABILITY = new WeakMap<
  object,
  { pack: string; players: number; result: VMap<Position, number> }
>();

/** The number an edge is found by: its two positions. */
export function edgeKey(edge: Edge): number {
  const p1 = edge.getP1();
  const p2 = edge.getP2();
  return ((p1.x + 512) * 1024 + (p1.y + 512)) * 1048576 + ((p2.x + 512) * 1024 + (p2.y + 512));
}

/**
 * The features of a position that a figure may stand on: those lying on a tile with a figure, in
 * the order of the state's features. All others have no followers, no owners and rate nothing, so
 * a rating need not look at them (most features of a board).
 */
function featuresWithFigures(state: GameState): Feature[] {
  const near = new globalThis.Set<Feature>();
  const board = state.getFeatureMap();
  for (const t of state.getDeployedMeeples()) {
    const onTile = board.getOrNull(t._2.getPosition());
    if (onTile !== null) for (const place of onTile) near.add(place._2);
  }
  if (near.size === 0) return [];
  const result: Feature[] = [];
  for (const f of state.getFeatures()) if (near.has(f)) result.push(f);
  return result;
}

/**
 * The rated completables of a position by feature instance. The core's features term rates the
 * ones a figure may stand on; the others are made when a later term asks for them.
 * Iterates over the ones made so far: every one with owners is among them.
 */
export class RatedCompletables implements Iterable<[object, CompletableRanking]> {
  private readonly byFeature = new Map<object, CompletableRanking>();
  /** true once the features term ran: before, nothing is rated. */
  open = false;

  constructor(private readonly ctx: AiContext) {}

  /** The rating of the feature (undefined: not a completable, or nothing is rated yet). */
  get(feature: object): CompletableRanking | undefined {
    const known = this.byFeature.get(feature);
    if (known !== undefined || !this.open || !isInstanceOfCompletable(feature)) return known;
    const ctx = this.ctx;
    const cr = new CompletableRanking(ctx.state, feature, ctx.completeProbability);
    if (ctx.ownersByScoring) cr.setOwners(feature.getOwners(ctx.state));
    this.byFeature.set(feature, cr);
    return cr;
  }
  [Symbol.iterator](): Iterator<[object, CompletableRanking]> {
    return this.byFeature[Symbol.iterator]();
  }
}

/** A scored field reducer (ScoreField or ScoreFieldBarn). */
export interface FieldScore {
  getOwners(): Set<Player>;
  getFeaturePointsForPlayer(player: Player): PointsExpression | null;
}

/**
 * One rated position, seen by `me`: what every AiCapability of the game shares while the
 * position is rated. It is built once per position, the capabilities' `prepare` fill in what
 * their level changes (how much an opponent's point counts, how likely a feature is completed),
 * then the rating terms run in order and leave what later terms need (the open edges, the rated
 * features, the fields).
 */
export class AiContext {
  readonly state: GameState;
  readonly me: Player;
  readonly assembly: AiAssembly;
  readonly numberOfPlayers: number;
  readonly remainingTurns: number;
  readonly lastPlaced: PlacedTile;
  /** How likely a tile comes that fits each free position. A capability's `prepare` may raise
   *  it (the abbey fits every hole). */
  positionProbability: VMap<Position, number>;

  /** The rated roads and cities a figure may stand on (filled by the features term). */
  occupiedCompletables: CompletableRanking[] = [];
  /** The rated fields (filled by the farmers). */
  occupiedFields: FieldScore[] = [];
  /** The rated completables by feature instance (open from the features term on). */
  readonly completables = new RatedCompletables(this);
  /** The rated fields a figure may stand on, by feature instance (filled by the farmers). */
  fields = new Map<object, FieldScore>();
  /** The monasteries rated in this pass (filled where a level rates them on their own). */
  monastics: Completable[] = [];
  /** true: the level rates the odds of completion of every feature ({@link probabilityOf}). */
  knowsProbabilities = false;

  /** What one point of the player at this index is worth to me. null: a full point each. */
  opponentWeights: number[] | null = null;
  /** true: the owners of a road, city or monastery are asked from the engine's scoring (which
   *  breaks a tie by a hill) and not counted from the followers' powers alone. */
  ownersByScoring = false;
  /** Odds of completion over this count as certain. */
  certainOdds = 0.85;
  /** Share of the not yet certain points of a feature that is counted. */
  closedShare = 0.8;
  /** How likely the feature is completed. A level of the core may replace it. */
  completeProbability: (completable: Completable) => number = (c) => this.edgesProbability(c);

  constructor(state: GameState, me: Player, assembly: AiAssembly) {
    this.state = state;
    this.me = me;
    this.assembly = assembly;
    this.numberOfPlayers = state.getPlayers().length();
    this.lastPlaced = state.getLastPlaced()!;
    this.positionProbability = this.countPositionProbability();
    this.remainingTurns = Math.ceil(state.getTilePack()!.totalSize() / this.numberOfPlayers);
  }

  private withFigures: Feature[] | null = null;
  /** The features a figure may stand on, in the order of the state's features: all others have
   *  no followers and no owners. */
  featuresWithFigures(): Feature[] {
    if (this.withFigures === null) this.withFigures = featuresWithFigures(this.state);
    return this.withFigures;
  }

  /** The odds that the feature is completed (undefined: not a completable of this position, or a
   *  level that does not rate them). */
  probabilityOf(feature: object): number | undefined {
    return this.knowsProbabilities ? this.completables.get(feature)?.getProbability() : undefined;
  }

  /** Points of player `p` as they count for me: my own for, an opponent's against me. */
  ptsforPlayer(p: Player, pts: number): number {
    if (p.getIndex() === this.me.getIndex()) return pts;
    if (this.opponentWeights === null) return -pts;
    const w = this.opponentWeights[p.getIndex()];
    return -pts * (w === undefined ? 1.0 : w);
  }

  /** 1 while the game is young, falling to 0 over its last `turns` turns. */
  timeFactor(turns: number): number {
    return Math.max(0, Math.min(1, this.remainingTurns / turns));
  }

  /** What a rated completable is worth to its owners now. */
  completablePoints(cr: CompletableRanking): number {
    let prob = cr.getProbability();
    if (prob > this.certainOdds) prob = 1.0;
    const uncertain = cr.getCompletePoints() - cr.getIncompletePoints();
    // not the full uncertain points: to advantage closed features
    return cr.getIncompletePoints() + prob * this.closedShare * uncertain;
  }

  /** The chance that all open edges of the feature get their tile. */
  edgesProbability(completable: Completable): number {
    let prob = 1.0;
    if (completable instanceof CompletableFeature) {
      const cf = completable as CompletableFeature<never>;
      const adjacent = cf
        .getOpenEdges()
        .toArray()
        .map((edge) => (this.positionProbability.containsKey(edge.getP1()) ? edge.getP1() : edge.getP2()));
      const room = AiTuning.tune.roomBonus ?? 0;
      prob = adjacent.reduce((res, p) => {
        let odds = this.positionProbability.get(p).getOrElse(0);
        // EXPERIMENT (room to finish): an open end with free space around it is a bit safer
        if (room > 0 && odds > 0) {
          let free = 0;
          for (const t of Position.ADJACENT.values()) if (this.state.getPlacedTile(p.add(t)) === null) free += 1;
          if (free >= 3) odds = Math.min(1, odds * (1 + room * (free - 2)));
        }
        return res * odds;
      }, 1.0);
    }
    return prob;
  }

  /** Lets the capabilities of the game add to a running sum at a named point of a term. */
  fold(point: string, value: number, ...args: unknown[]): number {
    return this.assembly.fold(point, this, value, args);
  }

  private countPositionProbability(): VMap<Position, number> {
    const pack = this.state.getTilePack()!.getPatternCounts();
    const placedTiles = this.state.getPlacedTiles();
    // the same board with the same tiles left: counted before (by another player's ranking,
    // or for another move that leaves the board as it is)
    const known = POSITION_PROBABILITY.get(placedTiles);
    if (known !== undefined && known.pack === pack.key && known.players === this.numberOfPlayers) {
      return known.result;
    }
    // how many tiles of the pack fit a border, by the border's mask (few borders differ)
    let matching = MATCHING_TILES.get(pack.key);
    if (matching === undefined) {
      if (MATCHING_TILES.size >= 256) MATCHING_TILES.clear();
      matching = new Map();
      MATCHING_TILES.set(pack.key, matching);
    }
    const entries: Tuple2<Position, number>[] = [];
    for (const avail of this.state.getAvailablePlacements()) {
      let matchingTiles = matching.get(avail._2.mask);
      if (matchingTiles === undefined) {
        matchingTiles = 0;
        for (let i = 0; i < pack.patterns.length; i++) {
          if (avail._2.isMatchingAnyRotation(pack.patterns[i]!)) matchingTiles += pack.counts[i]!;
        }
        matching.set(avail._2.mask, matchingTiles);
      }
      let prob = 0.0;
      if (matchingTiles > 0) {
        prob = 1.0 - Math.pow(1.0 - 1.0 / this.numberOfPlayers, matchingTiles);
      }
      entries.push(new Tuple2(avail._1, prob));
    }
    // the free positions are all different: the map is built in one go
    const result: VMap<Position, number> = new HashMap<Position, number>(entries);
    POSITION_PROBABILITY.set(placedTiles, { pack: pack.key, players: this.numberOfPlayers, result });
    return result;
  }
}
