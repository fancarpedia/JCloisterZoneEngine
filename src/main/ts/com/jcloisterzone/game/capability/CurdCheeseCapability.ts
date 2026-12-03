import { HashSet, type Set as VSet } from "../../../../io/vavr/Set.js";
import { List, Vector } from "../../../../io/vavr/SeqTypes.js";
import { JavaEnum } from "../../../../lang/JavaEnum.js";
import { MeeplePointer } from "../../board/pointer/MeeplePointer.js";
import type { FeaturePointer } from "../../board/pointer/FeaturePointer.js";
import { ExprItem } from "../../event/ExprItem.js";
import { PlayEventMeta } from "../../event/PlayEvent.js";
import { PointsExpression } from "../../event/PointsExpression.js";
import { ReceivedPoints } from "../../event/ScoreEvent.js";
import { TokenReceivedEvent } from "../../event/TokenReceivedEvent.js";
import { City } from "../../feature/City.js";
import { Follower } from "../../figure/Follower.js";
import type { Meeple } from "../../figure/Meeple.js";
import { CurdCheeseAction } from "../../action/CurdCheeseAction.js";
import { ReturnMeepleAction } from "../../action/ReturnMeepleAction.js";
import type { PlayerAction } from "../../action/PlayerAction.js";
import { AddPoints } from "../../reducers/AddPoints.js";
import { UndeployMeeple } from "../../reducers/UndeployMeeple.js";
import { Capability } from "../Capability.js";
import { ReturnMeepleSource } from "../ReturnMeepleSource.js";
import type { Token } from "../Token.js";
import { Flag } from "../state/Flag.js";
import type { GameState } from "../state/GameState.js";

/** The Curd Cheeses lying in cities, waiting for the next follower to enter (feature pointers). */
export type CurdCheeseModel = VSet<FeaturePointer>;

/**
 * Olomouc Curd Cheese (fan expansion), rules:
 * wikicarpedia.com/car/Olomouc_Curd_Cheese_(Fan_Expansion).
 *
 *  - Every player starts with 1 Curd Cheese (a supply token).
 *  - Instead of deploying a meeple, a player who enlarged a city with the placed tile and did not
 *    complete it may put a Curd Cheese into that city (handled by ActionPhase):
 *      - a follower in it → like Princess, the player picks the follower to drive out (any owner,
 *        own too) and that one step places the cheese: the follower returns to its owner's supply
 *        together with the cheese (`ReturnMeepleAction`, `ReturnMeepleSource.CURD_CHEESE`);
 *      - no follower in it → the player picks the city and the cheese stays there
 *        (`CurdCheeseAction`; this capability's model).
 *    A Phantom may still be deployed afterwards (the cheese does not set NO_PHANTOM).
 *  - A cheese waiting in a city drives out the first follower that enters the city by any means
 *    (deployment, wagon, phantom, …): that follower returns to its owner with the cheese
 *    (`onFollowerDeployed`, called from the DeployMeeple reducer).
 *  - A tile joining a city with a waiting cheese to followers: the active player must choose one
 *    follower of the joined city (any owner) — it returns with the cheese (ActionPhase, before
 *    anything else; once per cheese).
 *  - A cheese still waiting in a city that gets completed stays there and is lost.
 *  - Final scoring: 5 points per cheese in the player's supply.
 *
 * Only followers are driven out (special figures — builder, pig, barn — stay).
 */
export class CurdCheeseCapability extends Capability<CurdCheeseModel> {
  static readonly simpleName = "CurdCheeseCapability";
  static readonly POINTS_PER_CHEESE = 5;

  override onStartGame(state: GameState): GameState {
    state = state.mapPlayers((ps) => ps.setTokenCountForAllPlayers(CurdCheeseCapability.CurdCheeseToken.CURD_CHEESE, 1));
    return this.setModel(state, HashSet.empty<FeaturePointer>());
  }

  /** The cheeses waiting on the board (empty without the capability). */
  static getCheeses(state: GameState): CurdCheeseModel {
    if (!state.hasCapability(CurdCheeseCapability as never)) return HashSet.empty<FeaturePointer>();
    return state.getCapabilityModel<CurdCheeseModel>(CurdCheeseCapability as never) ?? HashSet.empty<FeaturePointer>();
  }

  /** The waiting cheeses lying in `city` (by its places). */
  static cheesesIn(state: GameState, city: City): FeaturePointer[] {
    const places = city.getPlaces();
    return [...CurdCheeseCapability.getCheeses(state)].filter((fp) => places.contains(fp));
  }

  /** The followers of a city as return-meeple options. */
  static followerOptions(state: GameState, city: City, exceptPlayerIndex: number | null): VSet<MeeplePointer> {
    let options: VSet<MeeplePointer> = HashSet.empty<MeeplePointer>();
    for (const ft of city.getFollowers2(state)) {
      if (exceptPlayerIndex !== null && ft._1.getPlayer().getIndex() === exceptPlayerIndex) continue;
      options = options.add(new MeeplePointer(ft));
    }
    return options;
  }

  /** The cities of the tile just placed a cheese may go into: enlarged by it (reaching another
   *  tile too), open and holding no cheese yet. One pointer per city. */
  static placementCities(state: GameState): Array<{ fp: FeaturePointer; city: City }> {
    const placed = state.getLastPlaced();
    if (placed === null) return [];
    const out: Array<{ fp: FeaturePointer; city: City }> = [];
    const seen: City[] = [];
    for (const t of state.getTileFeatures2(placed.getPosition(), City)) {
      const city = t._2;
      if (seen.some((c) => c.getPlaces().contains(t._1))) continue;
      seen.push(city);
      if (!city.isOpen(state)) continue;
      // only an ENLARGED city: it must already reach a tile other than the one just placed (a
      // brand-new city made of the placed tile's segment alone cannot take a cheese)
      const pos = placed.getPosition();
      if (![...city.getPlaces()].some((fp) => !fp.getPosition().equals(pos))) continue;
      if (CurdCheeseCapability.cheesesIn(state, city).length > 0) continue;
      out.push({ fp: t._1, city });
    }
    return out;
  }

  /** The EMPTY cities (no follower) a cheese may go into — where it waits (CurdCheeseAction). */
  static emptyCityOptions(state: GameState): FeaturePointer[] {
    return CurdCheeseCapability.placementCities(state)
      .filter((c) => c.city.getFollowers2(state).isEmpty())
      .map((c) => c.fp);
  }

  /** The followers (any owner) of the OCCUPIED cities a cheese may go into: choosing one puts the
   *  cheese there and drives that follower out at once (like Princess). */
  static occupiedCityFollowers(state: GameState): VSet<MeeplePointer> {
    let options: VSet<MeeplePointer> = HashSet.empty<MeeplePointer>();
    for (const c of CurdCheeseCapability.placementCities(state)) {
      options = options.addAll(CurdCheeseCapability.followerOptions(state, c.city, null));
    }
    return options;
  }

  /** A joined city whose waiting cheese now meets followers: the first such city, or null. */
  static pendingJoin(state: GameState): City | null {
    for (const fp of CurdCheeseCapability.getCheeses(state)) {
      const city = state.getFeature(fp);
      if (!(city instanceof City)) continue;
      if (!city.getFollowers2(state).isEmpty()) return city;
    }
    return null;
  }

  override onActionPhaseEntered(state: GameState): GameState {
    if (state.hasFlag(Flag.CURD_CHEESE_USED)) return state;
    const player = state.getPlayerActions()!.getPlayer();
    const T = CurdCheeseCapability.CurdCheeseToken.CURD_CHEESE;
    if (state.getPlayers().getPlayerTokenCount(player.getIndex(), T) <= 0) return state;
    // an occupied city: pick the follower to drive out — that places the cheese (one step)
    const followers = CurdCheeseCapability.occupiedCityFollowers(state);
    if (!followers.isEmpty()) {
      state = state.appendAction(
        new ReturnMeepleAction(followers, ReturnMeepleSource.CURD_CHEESE) as unknown as PlayerAction<unknown>,
      );
    }
    // an empty city: pick the city — the cheese waits there
    const empty = CurdCheeseCapability.emptyCityOptions(state);
    if (empty.length > 0) {
      state = state.appendAction(new CurdCheeseAction(HashSet.ofAll(empty), T) as unknown as PlayerAction<unknown>);
    }
    return state;
  }

  /** Returns `meeple` (a follower driven out by a cheese) to its owner, who takes the cheese.
   *  `cheeseFp` is the waiting cheese that did it (removed from the board), or null for a cheese
   *  that was placed this turn and never lay on the board. */
  static driveOut(state: GameState, meeple: Meeple, cheeseFp: FeaturePointer | null): GameState {
    // where the follower stood: the history shows it with the received cheese
    const from = meeple.getDeployment(state)!.getPosition();
    state = new UndeployMeeple(meeple, true, ReturnMeepleSource.CURD_CHEESE).apply(state);
    if (cheeseFp !== null) {
      state = state.mapCapabilityModel<CurdCheeseModel>(CurdCheeseCapability as never, (m) => m.remove(cheeseFp));
    }
    const owner = meeple.getPlayer();
    const T = CurdCheeseCapability.CurdCheeseToken.CURD_CHEESE;
    state = state.mapPlayers((ps) => ps.addTokenCount(owner.getIndex(), T, 1));
    const ev = new TokenReceivedEvent(PlayEventMeta.createWithActivePlayer(state), owner, T, 1);
    ev.setSourcePositions(Vector.of(from));
    return state.appendEvent(ev);
  }

  /** Called by DeployMeeple after every deployment: a follower entering a city with a waiting
   *  cheese is driven out at once, taking the cheese with it. */
  static onFollowerDeployed(state: GameState, meeple: Meeple, fp: FeaturePointer): GameState {
    if (!(meeple instanceof Follower)) return state;
    if (!state.hasCapability(CurdCheeseCapability as never)) return state;
    const city = state.getFeature(fp);
    if (!(city instanceof City)) return state;
    const cheeses = CurdCheeseCapability.cheesesIn(state, city);
    if (cheeses.length === 0) return state;
    return CurdCheeseCapability.driveOut(state, meeple, cheeses[0]);
  }

  override onFinalScoring(state: GameState): GameState {
    const T = CurdCheeseCapability.CurdCheeseToken.CURD_CHEESE;
    const ps = state.getPlayers();
    let pts: List<ReceivedPoints> = List.empty<ReceivedPoints>();
    for (const player of ps.getPlayers()) {
      const count = ps.getPlayerTokenCount(player.getIndex(), T);
      if (count <= 0) continue;
      const expr = new PointsExpression(
        "curd-cheese",
        new ExprItem(count, "curd-cheese", count * CurdCheeseCapability.POINTS_PER_CHEESE),
      );
      pts = pts.append(new ReceivedPoints(expr, player, null)) as List<ReceivedPoints>;
    }
    if (!pts.isEmpty()) {
      state = new AddPoints(pts, false, true).apply(state);
    }
    return state;
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace CurdCheeseCapability {
  export class CurdCheeseToken extends JavaEnum implements Token {
    static readonly CURD_CHEESE = new CurdCheeseToken("CURD_CHEESE", 0);
    private static readonly VALUES: readonly CurdCheeseToken[] = [CurdCheeseToken.CURD_CHEESE];
    static values(): readonly CurdCheeseToken[] {
      return CurdCheeseToken.VALUES;
    }
  }
}

Capability.register(CurdCheeseCapability);
