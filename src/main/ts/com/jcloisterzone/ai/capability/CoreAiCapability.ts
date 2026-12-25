import { type Map as VMap } from "../../../../io/vavr/Map.js";
import type { Set } from "../../../../io/vavr/Set.js";
import type { GameState } from "../../game/state/GameState.js";
import { Edge } from "../../board/Edge.js";
import { Location } from "../../board/Location.js";
import { Position } from "../../board/Position.js";
import { Rotation } from "../../board/Rotation.js";
import { City } from "../../feature/City.js";
import type { Completable } from "../../feature/Completable.js";
import { CompletableFeature } from "../../feature/CompletableFeature.js";
import { MonasticFeature } from "../../feature/MonasticFeature.js";
import { Road } from "../../feature/Road.js";
import { MiniFollower } from "../../figure/MiniFollower.js";
import { SmallFollower } from "../../figure/SmallFollower.js";
import type { Player } from "../../Player.js";
import type { CompletableRanking } from "../player/CompletableRanking.js";
import type { AiCapability, AiCapabilityLevel, AiTerm } from "./AiCapabilities.js";
import { type AiContext, edgeKey } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The core of every game: cities, roads, monasteries, the followers and their supply, the
 * points on the board.
 *
 * level 1 - the legacy heuristic (port of Java's `ai/player/LegacyRanking`): own points and
 *           prospects for me, the opponents' against me.
 * level 2 - the ratings a decent human player would not get wrong:
 *           - monasteries: level 1 takes every monastery as certain to be completed (9 points the
 *            moment a monk is placed). Here it is worth its tiles plus the neighbours that can
 *            still be expected, and open monasteries count towards the "too many open features"
 *            penalty (dead in level 1);
 *           - followers: the supply is worth more the emptier it is (running out early loses
 *            games), and nothing at the very end, when every follower left in the supply is a
 *            wasted point;
 *           - three and more players: an opponent's point is not worth a full point of mine -
 *            the leader among the opponents counts most (level 1 plays every game as a duel
 *            against everybody).
 * Round 15 (3 players, Medium against Medium, 400 games each): other opponent weights than
 *           0.75 for the leader / 0.4 for the others - 1/1 48.6 %, 1/0.5 49.1 %, 0.6/0.3 49.6 %.
 * Round 16 (400 games each, Easy / Medium): joins rated from odds 0.3 (`joinOdds`) 49.1 % /
 *           50.2 %; open ends with free space counted safer (`roomBonus=0.15`) 49.8 % / 50.0 %.
 * Tried and dropped: a third level that counted a road or city with the tiles that must still
 *           close its open edges (a one-tile city with one open edge as the 4 points of two
 *           tiles) started too many features and lost against Easy: 43.3 % of 120 games,
 *           against 64.6 % without it. Other weights of the share of uncertain points (0.6,
 *           1.0 for 0.8) changed nothing (50.0 %, 51.7 % of 120 against level 2). Soberer
 *           odds of completion (only every second or fourth fitting tile counted for a
 *           place) did not help either: 65.8 % and 60.8 % of 120 against Easy.
 *           Weights fitted to the final result of 550 recorded games (open features by kind,
 *           fields, the supply, each early and late) predicted what still happens in a game no
 *           better than level 2 (17 % of it either way - the rest is the tiles) and played
 *           worse: 47.5 % of 120 against Easy.
 *           Odds counted by the tiles that close (a tile that fits a hole but leaves the city
 *           or road open counted at 0.3), and invading also straight across a hole, two roads
 *           joined only by a tile with two road edges: 51.7 % and 50.0 % of 120 against
 *           level 2, 65.4 % of 120 against Easy (level 2: 64.6 %) - no gain.
 *           Trapping (round 10): a rival's follower on a hopeless feature worth 6 early,
 *           falling with the turns left (timeFactor 30), 2 under 0.2 odds (before 3 and 0.75 at
 *           any time). Easy 50.4 %, Medium 50.0 % of 400 games against the levels without it,
 *           Medium at 9 / 3 points 49.0 %, Medium without farmers 50.2 % - no gain.
 *
 * The order of the terms is the order the legacy ranking summed them in. Keep it: another
 * order rounds differently and can flip a tie between two moves.
 * Easy plays level 1, Medium and Hard play level 2.
 */

export const OPEN_ROAD_PENALTY = [0.0, 1.0, 2.5, 4.5, 7.5, 10.5, 14.5, 19.0, 29.0];
export const OPEN_CITY_PENALTY = [0.0, 0.5, 1.5, 3.0, 5.0, 8.0, 12.0, 17.0, 27.0];
export const OPEN_CLOISTER_PENALTY = [0.0, 0.0, 0.4, 0.8, 1.2, 2.0, 4.0, 7.0, 11.0];

AiTuning.define({
  supply: 2.0, // scale of the follower-supply values (level 2; round 24: 2 against 1 54.0 % of 800, 2.5 51.1 %, 3 51.2 %, 1.5 52.5 %, 0.5 46.5 %)
  risk: 1.0, // scale of the open road / city / monastery penalties
  closed: 0.8, // share of the not yet certain points that is counted (level 1: 0.8)
  leaderWeight: 0.75, // 3+ players (level 2): worth of a point of the leading opponent
  otherWeight: 0.4, // 3+ players (level 2): worth of a point of any other opponent
  roomBonus: 0, // EXPERIMENT: odds of an open end raised by this share per free side beyond 2
  joinOdds: 0.55, // a join of two features is rated where a fitting tile has at least these odds
});

// ---------------------------------------------------------------- level 1

function ratePoints(ctx: AiContext): number {
  let r = 0.0;
  const ps = ctx.state.getPlayers();
  const score = ps.getScore();
  for (const player of ps.getPlayers()) {
    r += ctx.ptsforPlayer(player, score.get(player.getIndex()));
  }
  return r;
}

/** Every completable feature with a figure: what it promises its owners, and a penalty for
 *  followers on features that will hardly be completed (a feature without a figure adds nothing).
 *  Other capabilities add to the same sum at "features" (the farmers: their fields). */
function rateUnfinishedFeatures(ctx: AiContext): number {
  let r = 0.0;
  ctx.completables.open = true;
  for (const feature of ctx.featuresWithFigures()) {
    const cr = ctx.completables.get(feature);
    if (cr === undefined) continue;
    const completable = cr.getFeature();
    if (completable instanceof CompletableFeature) ctx.occupiedCompletables.push(cr);
    let fr = 0.0;
    const prob = cr.getProbability();
    let own = 0.0;
    let others = 0.0;
    if (prob < 0.0001) [own, others] = [12.0, 3.0];
    else if (prob < 0.2) [own, others] = [3.0, 0.75];
    else if (prob < 0.55) [own, others] = [1.2, 0.3];

    if (ctx.remainingTurns > 7 && own > 0) {
      for (const follower of completable.getFollowers(ctx.state)) {
        if (follower.getPlayer().getIndex() === ctx.me.getIndex()) fr -= own;
        else fr += others;
      }
    }
    const owners = cr.getOwners();
    if (!owners.isEmpty()) {
      const points = ctx.completablePoints(cr);
      for (const player of owners) {
        fr += ctx.ptsforPlayer(player, points);
      }
    }
    r += fr;
  }
  return ctx.fold("features", r);
}

/** How many open roads and cities the player owns alone. */
function countOpen(ctx: AiContext, player: Player): { roads: number; cities: number } {
  let roads = 0,
    cities = 0;
  for (const cr of ctx.occupiedCompletables) {
    const owners = cr.getOwners();
    if (owners.size() !== 1) continue;
    if (owners.head().getIndex() !== player.getIndex()) continue;
    if (cr.getFeature() instanceof Road) roads += 1;
    else if (cr.getFeature() instanceof City) cities += 1;
  }
  return { roads, cities };
}

/** Too many open features at once: the followers are stuck. Other capabilities add their
 *  penalty to the player's sum at "open" (the farmers: the fields). */
function rateOpenFeatures(ctx: AiContext): number {
  let r = 0.0;
  for (const player of ctx.state.getPlayers().getPlayers()) {
    const { roads, cities } = countOpen(ctx, player);
    const cloisters = 0;
    let pr = 0.0;
    pr -= OPEN_ROAD_PENALTY[roads];
    pr -= OPEN_CITY_PENALTY[cities];
    pr -= OPEN_CLOISTER_PENALTY[cloisters];
    pr = ctx.fold("open", pr, player);
    r += ctx.ptsforPlayer(player, pr);
  }
  return r;
}

function rateMeeples(ctx: AiContext): number {
  let r = 0.0;
  for (const player of ctx.state.getPlayers().getPlayers()) {
    const q = player.getIndex() === ctx.me.getIndex() ? 1.0 : -1.0;
    let inSupply = 0;
    for (const f of player.getFollowers(ctx.state).filter((x) => x.isInSupply(ctx.state))) {
      // instanceof can't be used because of Phantom (extends Follower)
      // A Mini is worth about half a plain follower (power 0.5 vs 1) - weighted roughly
      // half of SmallFollower 0.15. Untuned beyond that; Mini Meeples are AI-off by
      // default in the client setup.
      if ((f as object).constructor === MiniFollower) r += q * 0.08;
      else if ((f as object).constructor === SmallFollower) r += q * 0.15;
      else r += q * 0.25;
      inSupply += 1;
    }
    if (inSupply === 0) r += ctx.ptsforPlayer(player, -4.0);
  }
  return r;
}

function rateBoardShape(ctx: AiContext): number {
  return 0.0001 * ctx.state.getAdjacentTiles2(ctx.lastPlaced.getPosition()).size();
}

function getCombinedPowers(r1: CompletableRanking, r2: CompletableRanking): VMap<Player, number> {
  let combinedPowers = r1.getPowers();
  for (const t of r2.getPowers()) {
    const p = combinedPowers.get(t._1).getOrElse(0);
    combinedPowers = combinedPowers.put(t._1, p + t._2);
  }
  return combinedPowers;
}

function rateConnection(
  ctx: AiContext,
  r1: CompletableRanking,
  r2: CompletableRanking,
  prob: number,
): number {
  if (r2.getOwnersPower() > r1.getOwnersPower()) {
    const tmp = r2;
    r2 = r1;
    r1 = tmp;
  }
  if (r1.getOwnersPower() === 0) return 0.0;

  const combinedPowers = getCombinedPowers(r1, r2);
  let combinedMaxPower = 0;
  for (const v of combinedPowers.values()) combinedMaxPower = Math.max(combinedMaxPower, v);
  const combinedOwners = combinedPowers.keySet().filter((p) => combinedPowers.get(p).get() === combinedMaxPower);
  const loss1 = r1.getOwners().diff(combinedOwners);
  const loss2 = r2.getOwners().diff(combinedOwners);
  const gain1 = combinedOwners.diff(r1.getOwners());
  const gain2 = combinedOwners.diff(r2.getOwners());
  const featurePoints1 = ctx.completablePoints(r1);
  const featurePoints2 = ctx.completablePoints(r2);
  const points1 = 0.5 * prob * featurePoints1;
  const points2 = 0.5 * prob * featurePoints2;
  let r = 0.0;
  for (const p of loss1) r -= ctx.ptsforPlayer(p, points1);
  for (const p of loss2) r -= ctx.ptsforPlayer(p, points2);
  for (const p of gain1) r += ctx.ptsforPlayer(p, points1);
  for (const p of gain2) r += ctx.ptsforPlayer(p, points2);
  return r;
}

type RoadOrCity = CompletableFeature<any>;
/** The open edges of a board and what a tile could join there. */
interface BoardEdges {
  /** The road or city at every open edge, by the edge's number. */
  readonly edges: Map<number, RoadOrCity>;
  /** The pairs of features of the same kind on neighbouring sides of a free place, by the place;
   *  each side with the next one clockwise (filled as asked for). */
  readonly joins: Map<number, (readonly [RoadOrCity, RoadOrCity])[]>;
}
/** Kept by the board's (immutable) feature map: the same for every way of using the followers. */
const OPEN_EDGES = new WeakMap<object, BoardEdges>();
/** The numbers of a road's or city's open edges (features are immutable). */
const EDGE_KEYS = new WeakMap<RoadOrCity, number[]>();
const SIDES = Location.SIDES.toArray();
/** For each side the next one clockwise. */
const NEXT_SIDE = SIDES.map((side) => SIDES.indexOf(side.rotateCW(Rotation.R90)));

function openEdges(state: GameState): BoardEdges {
  const board = state.getFeatureMap();
  let result = OPEN_EDGES.get(board);
  if (result === undefined) {
    const edges = new Map<number, RoadOrCity>();
    for (const feature of state.getFeatures()) {
      if (!(feature instanceof CompletableFeature)) continue;
      let keys = EDGE_KEYS.get(feature);
      if (keys === undefined) {
        keys = (feature.getOpenEdges() as Set<Edge>).toArray().map(edgeKey);
        EDGE_KEYS.set(feature, keys);
      }
      for (const key of keys) edges.set(key, feature);
    }
    result = { edges, joins: new Map() };
    OPEN_EDGES.set(board, result);
  }
  return result;
}

function findJoins(board: BoardEdges, pos: Position): readonly (readonly [RoadOrCity, RoadOrCity])[] {
  const id = (pos.x + 32768) * 65536 + (pos.y + 32768);
  let joins = board.joins.get(id);
  if (joins === undefined) {
    joins = [];
    const atSide = SIDES.map((side) => board.edges.get(edgeKey(new Edge(pos, side))));
    for (let i = 0; i < atSide.length; i++) {
      const f1 = atSide[i];
      const f2 = atSide[NEXT_SIDE[i]!];
      if (f1 !== undefined && f2 !== undefined && f1.constructor === f2.constructor) joins.push([f1, f2]);
    }
    board.joins.set(id, joins);
  }
  return joins;
}

/** Two features of the same kind that a likely tile would join: who wins, who loses. */
function rateConnections(ctx: AiContext): number {
  let r = 0.0;
  const withFigures = new globalThis.Set<object>(ctx.featuresWithFigures());
  if (withFigures.size === 0) return r;
  const board = openEdges(ctx.state);
  const joinOdds = AiTuning.tune.joinOdds!;
  for (const pp of ctx.positionProbability) {
    if (pp._2 < joinOdds) continue;
    for (const [f1, f2] of findJoins(board, pp._1)) {
      // two features without owners: nobody wins or loses
      if (!withFigures.has(f1) && !withFigures.has(f2)) continue;
      r += rateConnection(ctx, ctx.completables.get(f1)!, ctx.completables.get(f2)!, pp._2);
    }
  }
  return r;
}

/** The places of the core's terms in the sum (other capabilities take the numbers between). */
export const CoreOrder = { points: 10, features: 20, open: 30, meeples: 40, shape: 50, connections: 70 };

const easyTerms: AiTerm[] = [
  { order: CoreOrder.points, name: "points", rate: ratePoints },
  { order: CoreOrder.features, name: "features", rate: rateUnfinishedFeatures },
  { order: CoreOrder.open, name: "open", rate: rateOpenFeatures },
  { order: CoreOrder.meeples, name: "meeples", rate: rateMeeples },
  { order: CoreOrder.shape, name: "shape", rate: rateBoardShape },
  { order: CoreOrder.connections, name: "connections", rate: rateConnections },
];

const level1: AiCapabilityLevel = { terms: easyTerms };

// ---------------------------------------------------------------- level 2

/** 1 with two players (zero-sum). With more, the opponent(s) in the lead count most. */
function countOpponentWeights(ctx: AiContext): number[] {
  const ps = ctx.state.getPlayers();
  const score = ps.getScore();
  const weights: number[] = [];
  let best = Number.NEGATIVE_INFINITY;
  for (const player of ps.getPlayers()) {
    if (player.getIndex() === ctx.me.getIndex()) continue;
    best = Math.max(best, score.get(player.getIndex()));
  }
  const duel = ps.length() <= 2;
  for (const player of ps.getPlayers()) {
    const idx = player.getIndex();
    if (duel) weights[idx] = 1.0;
    else weights[idx] = score.get(idx) >= best ? AiTuning.tune.leaderWeight! : AiTuning.tune.otherWeight!;
  }
  return weights;
}

/**
 * A monastery scores a point per tile whether completed or not, so what matters is how many of
 * the missing neighbours can still be expected. Returned as the expected share of the missing
 * tiles - completablePoints then yields "tiles so far + expected neighbours".
 */
export function countMonasticProbability(ctx: AiContext, monastic: MonasticFeature): number {
  const pos = monastic.getPosition();
  let missing = 0;
  let expected = 0.0;
  for (const t of Position.ADJACENT_AND_DIAGONAL) {
    const p = pos.add(t._2);
    if (ctx.state.getPlacedTile(p) !== null) continue;
    missing += 1;
    const known = ctx.positionProbability.get(p);
    // a place where a tile can be put right now: as likely as a matching tile is; a place no
    // tile touches yet (a far corner) has to wait for its neighbours first
    expected += known.isDefined() ? 0.85 * known.get() : 0.35;
  }
  if (missing === 0) return 1.0;
  // only so many tiles are left, and they do not all land around this monastery
  const tilesLeft = ctx.state.getTilePack()!.totalSize();
  expected = Math.min(expected, tilesLeft / 3);
  return expected / missing;
}

function mediumCompleteProbability(ctx: AiContext, completable: Completable): number {
  let prob: number;
  if (completable instanceof MonasticFeature && !AiTuning.off.has("monastery")) {
    prob = countMonasticProbability(ctx, completable);
    ctx.monastics.push(completable);
  } else {
    prob = ctx.edgesProbability(completable);
  }
  return prob;
}

/** What the player's open roads, cities and monasteries cost: too many at once and the followers
 *  are stuck. As a loss (negative), at the given weight. */
export function countOpenLoss(ctx: AiContext, player: Player, weight: number): number {
  // near the end an open feature is no risk any more: it simply scores as it is
  const risk = weight * (0.3 + 0.7 * ctx.timeFactor(8));
  const idx = (n: number) => Math.min(n, 8);
  const { roads, cities } = countOpen(ctx, player);
  let cloisters = 0;
  for (const monastic of ctx.monastics) {
    if (!monastic.isOpen(ctx.state)) continue;
    const owners = monastic.getOwners(ctx.state);
    if (owners.size() !== 1) continue;
    if (owners.head().getIndex() === player.getIndex()) cloisters += 1;
  }
  // summed in this order: another one rounds differently and can flip a tie between two moves
  let pr = 0.0;
  pr -= risk * OPEN_ROAD_PENALTY[idx(roads)]!;
  pr -= risk * OPEN_CITY_PENALTY[idx(cities)]!;
  pr -= risk * OPEN_CLOISTER_PENALTY[idx(cloisters)]!;
  return pr;
}

function rateOpenFeaturesMedium(ctx: AiContext): number {
  if (AiTuning.off.has("open")) return rateOpenFeatures(ctx);
  let r = 0.0;
  for (const player of ctx.state.getPlayers().getPlayers()) {
    const pr = ctx.fold("open", countOpenLoss(ctx, player, AiTuning.tune.risk!), player);
    r += ctx.ptsforPlayer(player, pr);
  }
  return r;
}

/** What the followers in the player's supply are worth at the given weight: an empty supply costs,
 *  a full one is worth a little; nothing once the game is ending. */
export function countSupplyValue(ctx: AiContext, player: Player, weight: number): number {
  // what the n-th follower left in the supply is worth
  const supplyValue = [-6.0, -2.5, -0.8];
  let inSupply = 0;
  let minis = 0;
  for (const f of player.getFollowers(ctx.state).filter((x) => x.isInSupply(ctx.state))) {
    // a Mini (power 0.5) is not a follower to count on
    if ((f as object).constructor === MiniFollower) minis += 1;
    else inSupply += 1;
  }
  let value = inSupply < supplyValue.length ? supplyValue[inSupply]! : 0.3 * (inSupply - supplyValue.length);
  value += 0.08 * minis;
  return weight * ctx.timeFactor(8) * value;
}

function rateMeeplesMedium(ctx: AiContext): number {
  if (AiTuning.off.has("meeples")) return rateMeeples(ctx);
  let r = 0.0;
  for (const player of ctx.state.getPlayers().getPlayers()) {
    r += ctx.ptsforPlayer(player, countSupplyValue(ctx, player, AiTuning.tune.supply!));
  }
  return r;
}

const level2: AiCapabilityLevel = {
  prepare(ctx: AiContext): void {
    ctx.opponentWeights = countOpponentWeights(ctx);
    ctx.closedShare = AiTuning.tune.closed!;
    ctx.completeProbability = (c) => mediumCompleteProbability(ctx, c);
    ctx.knowsProbabilities = true;
  },
  terms: [
    { order: CoreOrder.points, name: "points", rate: ratePoints },
    { order: CoreOrder.features, name: "features", rate: rateUnfinishedFeatures },
    { order: CoreOrder.open, name: "open", rate: rateOpenFeaturesMedium },
    { order: CoreOrder.meeples, name: "meeples", rate: rateMeeplesMedium },
    { order: CoreOrder.shape, name: "shape", rate: rateBoardShape },
    { order: CoreOrder.connections, name: "connections", rate: rateConnections },
  ],
};

export const CoreAiCapability: AiCapability = {
  id: "core",
  always: true,
  elements: ["small-follower"],
  rules: ["tiny-city-scoring"],
  levels: { 1: level1, 2: level2 },
  players: { easy: 1, medium: 2, hard: 2 },
};
