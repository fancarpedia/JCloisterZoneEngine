import type { HashMap } from "../../../../io/vavr/Map.js";
import { List } from "../../../../io/vavr/SeqTypes.js";
import { simpleName, type ClassToken } from "../../../../lang/Class.js";
import { JavaEnum } from "../../../../lang/JavaEnum.js";
import { FeaturePointer } from "../../board/pointer/FeaturePointer.js";
import { ExprItem } from "../../event/ExprItem.js";
import { MeepleDeployed } from "../../event/MeepleDeployed.js";
import { MeepleReturned } from "../../event/MeepleReturned.js";
import { PointsExpression } from "../../event/PointsExpression.js";
import { ReceivedPoints, type ScoredMeeple } from "../../event/ScoreEvent.js";
import { TilePlacedEvent } from "../../event/TilePlacedEvent.js";
import { Field } from "../../feature/Field.js";
import type { Scoreable } from "../../feature/Scoreable.js";
import { Barn } from "../../figure/Barn.js";
import { Follower } from "../../figure/Follower.js";
import { AddPoints } from "../../reducers/AddPoints.js";
import { Capability } from "../Capability.js";
import { ReturnMeepleSource } from "../ReturnMeepleSource.js";
import { Rule } from "../Rule.js";
import type { ScoreFeatureReducer } from "../ScoreFeatureReducer.js";
import type { Token } from "../Token.js";
import type { GameState } from "../state/GameState.js";
import { BarnCapability } from "./BarnCapability.js";
import { giveHolderToken } from "./HolderToken.js";

/** A farmer a barn's placement removed: what it was, whose, and where it stood. */
export interface SerfSourceMeeple {
  readonly type: string;
  readonly player: number;
  readonly from: FeaturePointer;
}

/** What the Serf remembers during the game. */
export interface SerfModel {
  /** barn variant: most farmers a single barn placement removed so far (-1: no barn yet) */
  readonly barnRecord: number;
  /** barn variant: that barn, and the farmers its placement removed — for the player panel (null /
   *  []: no barn yet) */
  readonly barn: FeaturePointer | null;
  readonly barnMeeples: readonly SerfSourceMeeple[];
  /** no-barn variant: the largest farm established so far (the completed cities and castles it supplied as it was established) */
  readonly farmRecord: number;
  /** no-barn variant: that farm (the field the farmer established it on), and the cities and castles
   *  it supplied then — for the player panel (null / []: none yet) */
  readonly farm: FeaturePointer | null;
  readonly farmCities: readonly FeaturePointer[];
  /** no-barn variant: that farm's places as it was established (it may grow later) */
  readonly farmPlaces: readonly FeaturePointer[];
}

/**
 * Cleric and Serf (fan expansion), the Serf half (element `serf`); the Cleric is ClericCapability.
 * Rules: wikicarpedia.com/car/Cleric_and_Serf_(Fan_Expansion).
 *
 *  - Barn variant (Abbey & Mayor's barn in the game, rule `serf-variant` = `barn`, the default):
 *    the first barn placed takes it; a later barn placement that removes more farmers than any
 *    before takes it (a tie keeps the holder). Only the farmers removed by the placement itself
 *    count, not those of a farm joined later.
 *  - No-barn variant (no barn in the game, or rule `serf-variant` = `farmers` with barns too): a
 *    field is a farm only once it has a farmer (or a barn); a player establishes a farm by placing
 *    the first farmer on a field. Its size is the completed cities and castles it supplies at that
 *    moment — later growth changes nothing. The first farm established takes the Serf; later,
 *    another player who establishes a strictly larger farm takes it (a tie keeps it). The holder's
 *    own larger farm raises the size to beat, with no new award (owner ruling 2026-12-12).
 *  - Final scoring, before the farms (not doubled by Hans Statue): 1 per farmer on the board (all
 *    players) + 5 per barn.
 */
export class SerfCapability extends Capability<SerfModel> {
  static readonly simpleName = "SerfCapability";
  static readonly BARN_POINTS = 5;

  override onStartGame(state: GameState): GameState {
    return this.setModel(state, { barnRecord: -1, barn: null, barnMeeples: [], farmRecord: 0, farm: null, farmCities: [], farmPlaces: [] });
  }

  /** The barn variant: barns in the game and the `serf-variant` rule not set to `farmers`. */
  static isBarnVariant(state: GameState): boolean {
    return (
      state.hasCapability(BarnCapability as never) &&
      state.getRules().get(Rule.SERF_VARIANT).getOrElse("barn") !== "farmers"
    );
  }

  override onTurnScoring(state: GameState, _completed: HashMap<Scoreable, ScoreFeatureReducer>): GameState {
    return SerfCapability.isBarnVariant(state) ? this.barnPlaced(state) : this.farmsGrown(state);
  }

  /** The events of this turn part: those after its tile was placed. */
  private turnPartEvents(state: GameState): unknown[] {
    const events = state.getCurrentTurnEvents().toArray();
    let from = 0;
    events.forEach((ev, i) => {
      if (ev instanceof TilePlacedEvent) from = i;
    });
    return events.slice(from);
  }

  /** Barn variant: a barn placed this turn part, and the farmers its placement removed. */
  private barnPlaced(state: GameState): GameState {
    const barnPtr = state.getCapabilityModel<FeaturePointer | null>(BarnCapability as never);
    if (barnPtr === null || barnPtr === undefined) return state;
    const returned = this.turnPartEvents(state).filter(
      (ev): ev is MeepleReturned =>
        ev instanceof MeepleReturned &&
        ev.getReturnMeepleSource() === ReturnMeepleSource.BARN_PLACEMENT &&
        ev.getMeeple() instanceof Follower,
    );
    const removed = returned.length;
    const model = this.getModel(state);
    if (removed <= model.barnRecord) return state;
    const meeples: SerfSourceMeeple[] = returned.map((r) => ({
      type: simpleName(r.getMeeple().constructor as ClassToken),
      player: r.getMeeple().getPlayer().getIndex(),
      from: r.getFrom(),
    }));
    // the bar to beat from now on, and the barn shown with the Serf (the holder's own better barn
    // too: no new award, but the count and the barn shown move to it)
    state = this.setModel(state, { ...model, barnRecord: removed, barn: barnPtr, barnMeeples: meeples });
    const barn = state.getDeployedMeeples().find((t) => t._2.equals(barnPtr) && t._1 instanceof Barn).getOrNull();
    const player = barn !== null ? barn._1.getPlayer() : state.getTurnPlayer()!;
    const SERF = SerfCapability.SerfToken.SERF;
    const holder = state.getPlayers().getPlayerWithToken(SERF);
    if (holder !== null && holder.equals(player)) return state;
    return giveHolderToken(state, SERF, player, removed, (ev) => {
      ev.setSourceBarn(barnPtr);
      ev.setSourceMeeples(meeples);
    });
  }

  /**
   * No-barn variant: the Serf goes with establishing a farm — a follower placed on a field that had
   * none, turning it into a farm. The first farm established wins it; later, another player who
   * establishes a larger farm takes it. A farm's size is counted as it is established: the completed
   * cities and castles it supplies at that moment (a farm growing afterwards changes nothing).
   */
  private farmsGrown(state: GameState): GameState {
    const SERF = SerfCapability.SerfToken.SERF;
    const deployed = this.turnPartEvents(state).find(
      (ev) =>
        ev instanceof MeepleDeployed &&
        ev.getMeeple() instanceof Follower &&
        ev.getPointer() instanceof FeaturePointer &&
        (ev.getPointer() as FeaturePointer).getFeature() === (Field as never),
    ) as MeepleDeployed | undefined;
    if (!deployed) return state;
    const farm = state.getFeaturePartOf(deployed.getPointer() as FeaturePointer);
    if (!(farm instanceof Field)) return state;
    // established now: this follower is the farm's only one (not one more on a farm already there)
    if (farm.getFollowers(state).size() !== 1) return state;
    const player = deployed.getMeeple().getPlayer();
    const cities = farm.getCountedCities(state);
    const size = cities.length;
    const holder = state.getPlayers().getPlayerWithToken(SERF);
    const model = this.getModel(state);
    // the farm as it is now, established: its places (it may grow later) and the cities it counted
    const places = farm.getPlaces().toArray();
    const record = { farmRecord: size, farm: deployed.getPointer() as FeaturePointer, farmCities: cities, farmPlaces: places };
    // the first farm: won whatever its size
    if (holder === null) {
      state = this.setModel(state, { ...model, ...record });
      return giveHolderToken(state, SERF, player, size, (ev) => {
        ev.setSourceFeature(farm);
        ev.setSourceInvolved(cities);
        ev.setSourcePlaces(places);
      });
    }
    if (size <= model.farmRecord) return state;
    // a larger farm: the bar to beat from now on; taken from another player
    // (the holder's own larger farm too: no new award, but the bar and the farm shown move to it)
    state = this.setModel(state, { ...model, ...record });
    if (holder.equals(player)) return state;
    return giveHolderToken(state, SERF, player, size, (ev) => {
      ev.setSourceFeature(farm);
      ev.setSourceInvolved(cities);
      ev.setSourcePlaces(places);
    });
  }

  override onFinalScoringBeforeFields(state: GameState): GameState {
    const holder = state.getPlayers().getPlayerWithToken(SerfCapability.SerfToken.SERF);
    if (holder === null) return state;
    let farmers = 0;
    let barns = 0;
    // every farmer and barn counted, for the history (the score has no place of its own)
    const counted: ScoredMeeple[] = [];
    for (const t of state.getDeployedMeeples()) {
      if (t._1 instanceof Barn) {
        barns++;
        counted.push(t as unknown as ScoredMeeple);
      } else if (t._1 instanceof Follower && t._2.getFeature() === (Field as never)) {
        farmers++;
        counted.push(t as unknown as ScoredMeeple);
      }
    }
    const items: ExprItem[] = [new ExprItem(farmers, "farmers", farmers)];
    if (barns > 0) items.push(new ExprItem(barns, "barns", barns * SerfCapability.BARN_POINTS));
    const rp = new ReceivedPoints(new PointsExpression("serf", List.ofAll(items)), holder, null).withInvolved([], counted);
    return new AddPoints(rp, false, true).apply(state);
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace SerfCapability {
  /** SERF: the holder tile (count 1). */
  export class SerfToken extends JavaEnum implements Token {
    static readonly SERF = new SerfToken("SERF", 0);
    private static readonly VALUES: readonly SerfToken[] = [SerfToken.SERF];
    static values(): readonly SerfToken[] {
      return SerfToken.VALUES;
    }
  }
}

Capability.register(SerfCapability);
