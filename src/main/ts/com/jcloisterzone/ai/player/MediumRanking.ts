import { Position } from "../../board/Position.js";
import { City } from "../../feature/City.js";
import type { Completable } from "../../feature/Completable.js";
import { CompletableFeature } from "../../feature/CompletableFeature.js";
import { Field } from "../../feature/Field.js";
import { MonasticFeature } from "../../feature/MonasticFeature.js";
import { Road } from "../../feature/Road.js";
import { Barn } from "../../figure/Barn.js";
import { Builder } from "../../figure/Builder.js";
import { MiniFollower } from "../../figure/MiniFollower.js";
import { TradeGoodsCapability } from "../../game/capability/TradeGoodsCapability.js";
import type { Player } from "../../Player.js";
import { ScoreField } from "../../reducers/ScoreField.js";
import { ScoreFieldBarn } from "../../reducers/ScoreFieldBarn.js";
import type { GameState } from "../../game/state/GameState.js";
import type { CompletableRanking } from "./CompletableRanking.js";
import { type FieldScore, LegacyRanking } from "./LegacyRanking.js";

/**
 * The "Medium AI" heuristic: LegacyRanking (the "Easy AI") with the ratings a decent human
 * player would not get wrong. Same search (RankingAiPlayer), same speed - only the judgement of
 * a position differs:
 *
 *  - monasteries: Legacy takes every monastery as certain to be completed (9 points the moment a
 *    monk is placed). Here it is worth its tiles plus the neighbours that can still be expected,
 *    and open monasteries count towards the "too many open features" penalty (dead in Legacy);
 *  - followers: the supply is worth more the emptier it is (running out early loses games), and
 *    nothing at the very end, when every follower left in the supply is a wasted point;
 *  - farmers: a field is also worth the cities that are likely to be completed next to it, and
 *    lying a farmer down costs less the closer the end is (Legacy never farms late);
 *  - the builder: standing on an open own feature is worth something (Legacy rates it at zero,
 *    so it is placed only by accident);
 *  - three and more players: an opponent's point is not worth a full point of mine - the leader
 *    among the opponents counts most (Legacy plays every game as a duel against everybody).
 */
export class MediumRanking extends LegacyRanking {
  /** EXPERIMENT ONLY: ratings switched back to Legacy's (bench --medium-off). */
  static off = new Set<string>();
  /** The weights of the ratings (bench --medium-set name=value tries others). */
  static tune: Record<string, number> = {
    fieldPenalty: 1.0, // scale of LegacyRanking.OPEN_FIELD_PENALTY
    fieldGrowth: 1.5, // points per unfinished city next to an own field, times its odds
    supply: 1.0, // scale of the follower-supply values
    risk: 1.0, // scale of the open road / city / monastery penalties
    closed: 0.8, // share of the not yet certain points that is counted (Legacy: 0.8)
  };

  /** What one point of the player at this index is worth to me (my own: unused). */
  private opponentWeights: number[] = [];
  /** Completion probability of every completable rated in this pass, by feature instance. */
  private probabilities = new Map<object, number>();
  /** The monasteries (monastic features) rated in this pass. */
  private monastics: Completable[] = [];

  constructor(me: Player) {
    super(me);
  }

  override apply(state: GameState): number {
    this.probabilities = new Map<object, number>();
    this.monastics = [];
    this.opponentWeights = this.countOpponentWeights(state);
    let ranking = super.apply(state);
    if (!MediumRanking.off.has("builder")) ranking += this.rateBuilders();
    if (!MediumRanking.off.has("goods")) ranking += this.rateTradeGoods();
    return ranking;
  }

  /** 1 with two players (zero-sum). With more, the opponent(s) in the lead count most. */
  private countOpponentWeights(state: GameState): number[] {
    const ps = state.getPlayers();
    const score = ps.getScore();
    const weights: number[] = [];
    let best = Number.NEGATIVE_INFINITY;
    for (const player of ps.getPlayers()) {
      if (player.getIndex() === this.me.getIndex()) continue;
      best = Math.max(best, score.get(player.getIndex()));
    }
    const duel = ps.length() <= 2;
    for (const player of ps.getPlayers()) {
      const idx = player.getIndex();
      if (duel) weights[idx] = 1.0;
      else weights[idx] = score.get(idx) >= best ? 0.75 : 0.4;
    }
    return weights;
  }

  private weight(p: Player): number {
    const w = this.opponentWeights[p.getIndex()];
    return w === undefined ? 1.0 : w;
  }

  protected override getCompletablePoints(cr: CompletableRanking): number {
    let prob = cr.getProbability();
    if (prob > 0.85) prob = 1.0;
    const uncertain = cr.getCompletePoints() - cr.getIncompletePoints();
    return cr.getIncompletePoints() + prob * MediumRanking.tune.closed! * uncertain;
  }

  /** 1 while the game is young, falling to 0 over its last `turns` turns. */
  private timeFactor(turns: number): number {
    return Math.max(0, Math.min(1, this.remainingTurns / turns));
  }

  protected override ptsforPlayer(p: Player, pts: number): number {
    return p.getIndex() === this.me.getIndex() ? pts : -pts * this.weight(p);
  }

  protected override countCompleteProbability(completable: Completable): number {
    let prob: number;
    if (completable instanceof MonasticFeature && !MediumRanking.off.has("monastery")) {
      prob = this.countMonasticProbability(completable);
      this.monastics.push(completable);
    } else {
      prob = super.countCompleteProbability(completable);
    }
    this.probabilities.set(completable as unknown as object, prob);
    return prob;
  }

  /**
   * A monastery scores a point per tile whether completed or not, so what matters is how many of
   * the missing neighbours can still be expected. Returned as the expected share of the missing
   * tiles - LegacyRanking.getCompletablePoints then yields "tiles so far + expected neighbours".
   */
  private countMonasticProbability(monastic: MonasticFeature): number {
    const pos = monastic.getPosition();
    let missing = 0;
    let expected = 0.0;
    for (const t of Position.ADJACENT_AND_DIAGONAL) {
      const p = pos.add(t._2);
      if (this.state.getPlacedTile(p) !== null) continue;
      missing += 1;
      const known = this.positionProbability.get(p);
      // a place where a tile can be put right now: as likely as a matching tile is; a place no
      // tile touches yet (a far corner) has to wait for its neighbours first
      expected += known.isDefined() ? 0.85 * known.get() : 0.35;
    }
    if (missing === 0) return 1.0;
    // only so many tiles are left, and they do not all land around this monastery
    const tilesLeft = this.state.getTilePack()!.totalSize();
    expected = Math.min(expected, tilesLeft / 3);
    return expected / missing;
  }

  protected override rateOpenFeatures(): number {
    if (MediumRanking.off.has("open")) return super.rateOpenFeatures();
    // near the end an open feature is no risk any more: it simply scores as it is
    const risk = MediumRanking.tune.risk! * (0.3 + 0.7 * this.timeFactor(8));
    const fieldCost = MediumRanking.tune.fieldPenalty! * this.timeFactor(10);
    const idx = (n: number) => Math.min(n, 8);
    let r = 0.0;
    for (const player of this.state.getPlayers().getPlayers()) {
      let cloisters = 0,
        roads = 0,
        cities = 0,
        fields = 0;
      for (const cr of this.occupiedCompletables) {
        const owners = cr.getOwners();
        if (owners.size() !== 1) continue;
        if (owners.head().getIndex() !== player.getIndex()) continue;
        if (cr.getFeature() instanceof Road) roads += 1;
        else if (cr.getFeature() instanceof City) cities += 1;
      }
      for (const monastic of this.monastics) {
        if (!monastic.isOpen(this.state)) continue;
        const owners = monastic.getOwners(this.state);
        if (owners.size() !== 1) continue;
        if (owners.head().getIndex() === player.getIndex()) cloisters += 1;
      }
      for (const sfr of this.occupiedFields) {
        if (sfr.getOwners().contains(player)) fields += 1;
      }
      let pr = 0.0;
      pr -= risk * LegacyRanking.OPEN_ROAD_PENALTY[idx(roads)]!;
      pr -= risk * LegacyRanking.OPEN_CITY_PENALTY[idx(cities)]!;
      pr -= risk * LegacyRanking.OPEN_CLOISTER_PENALTY[idx(cloisters)]!;
      pr -= fieldCost * LegacyRanking.OPEN_FIELD_PENALTY[idx(fields)]!;
      r += this.ptsforPlayer(player, pr);
    }
    return r;
  }

  protected override rateFields(r: number): number {
    if (MediumRanking.off.has("fields")) return super.rateFields(r);
    const growthTime = this.timeFactor(10);
    for (const field of this.state.getFeatures(Field)) {
      const hasBarn = field.getSpecialMeeples(this.state).find((m) => m instanceof Barn).isDefined();
      const sr: FieldScore = hasBarn ? new ScoreFieldBarn(field, true) : new ScoreField(field, true);
      (sr as unknown as { apply(s: GameState): GameState }).apply(this.state);
      this.occupiedFields.push(sr);
      const owners = sr.getOwners();
      if (owners.isEmpty()) continue;
      const growth = growthTime > 0 ? growthTime * this.countFieldGrowth(field) : 0.0;
      for (const player of owners) {
        const points = sr.getFeaturePointsForPlayer(player)!.getPoints();
        r += this.ptsforPlayer(player, 0.99 * (points + growth));
      }
    }
    return r;
  }

  /** Points the field can still be expected to gain: its unfinished cities, by their odds. */
  private countFieldGrowth(field: Field): number {
    const seen: object[] = [];
    let growth = 0.0;
    for (const fp of field.getAdjoiningCities()) {
      const feature = this.state.getFeaturePartOf(fp.getPosition(), fp.getLocation()!);
      if (!(feature instanceof City)) continue;
      if (seen.includes(feature)) continue;
      seen.push(feature);
      if (feature.isCompleted(this.state)) continue; // already in the field's points
      const prob = this.probabilities.get(feature);
      // half of the 3 points: the city has to be completed first, and may still be stolen
      growth += MediumRanking.tune.fieldGrowth! * (prob === undefined ? 0.3 : prob);
    }
    return growth;
  }

  protected override rateMeeples(): number {
    if (MediumRanking.off.has("meeples")) return super.rateMeeples();
    // what the n-th follower left in the supply is worth; nothing once the game is ending
    const supplyValue = [-6.0, -2.5, -0.8];
    const time = this.timeFactor(8);
    let r = 0.0;
    for (const player of this.state.getPlayers().getPlayers()) {
      let inSupply = 0;
      let minis = 0;
      for (const f of player.getFollowers(this.state).filter((x) => x.isInSupply(this.state))) {
        // a Mini (power 0.5) is not a follower to count on
        if ((f as object).constructor === MiniFollower) minis += 1;
        else inSupply += 1;
      }
      let value = inSupply < supplyValue.length ? supplyValue[inSupply]! : 0.3 * (inSupply - supplyValue.length);
      value += 0.08 * minis;
      r += this.ptsforPlayer(player, MediumRanking.tune.supply! * time * value);
    }
    return r;
  }

  /**
   * Trade goods: 10 points at the end for the most tokens of each kind. Early a lead is worth a
   * part of them (it can still be caught up), at the end the whole 10 - or nothing.
   */
  private rateTradeGoods(): number {
    if (!this.state.hasCapability(TradeGoodsCapability)) return 0.0;
    const ps = this.state.getPlayers();
    const early = this.timeFactor(12);
    let r = 0.0;
    for (const goods of TradeGoodsCapability.TradeGoods.values()) {
      const mine = ps.getPlayerTokenCount(this.me.getIndex(), goods);
      let theirs = 0;
      for (const player of ps.getPlayers()) {
        if (player.getIndex() === this.me.getIndex()) continue;
        theirs = Math.max(theirs, ps.getPlayerTokenCount(player.getIndex(), goods));
      }
      const lead = mine - theirs;
      const now = Math.max(-10, Math.min(10, 2.5 * lead));
      const final = lead > 0 ? 10 : lead < 0 ? -10 : 0;
      r += early * now + (1 - early) * final;
    }
    return r;
  }

  /** A builder on an open feature of its owner promises double turns while the feature grows. */
  private rateBuilders(): number {
    const time = this.timeFactor(8);
    if (time <= 0) return 0.0;
    let r = 0.0;
    for (const t of this.state.getDeployedMeeples()) {
      if (!(t._1 instanceof Builder)) continue;
      const feature = this.state.getFeaturePartOf(t._2.getPosition(), t._2.getLocation()!);
      if (!(feature instanceof CompletableFeature)) continue;
      const openEdges = (feature as CompletableFeature<never>).getOpenEdges().size();
      if (openEdges === 0) continue;
      const prob = this.probabilities.get(feature);
      // a feature nobody can extend any more keeps the builder for nothing
      const alive = prob !== undefined && prob < 0.0001 ? 0.2 : 1.0;
      // kept small on purpose: a bigger value made the AI leave its features open just to keep
      // the builder standing (measured: 30 points a game worse)
      const value = 0.5 + 0.25 * Math.min(openEdges, 3);
      r += this.ptsforPlayer(t._1.getPlayer(), time * alive * value);
    }
    return r;
  }
}
