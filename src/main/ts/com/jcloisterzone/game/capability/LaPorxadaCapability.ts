import type { Set as VSet } from "../../../../io/vavr/Set.js";
import { JavaEnum } from "../../../../lang/JavaEnum.js";
import type { Player } from "../../Player.js";
import type { FeaturePointer } from "../../board/pointer/FeaturePointer.js";
import { MeeplePointer } from "../../board/pointer/MeeplePointer.js";
import { PlayEventMeta } from "../../event/PlayEvent.js";
import { PointsExpression } from "../../event/PointsExpression.js";
import { TokenReceivedEvent } from "../../event/TokenReceivedEvent.js";
import { City } from "../../feature/City.js";
import type { Completable } from "../../feature/Completable.js";
import { Quarter } from "../../feature/Quarter.js";
import type { Structure } from "../../feature/Structure.js";
import { Follower } from "../../figure/Follower.js";
import type { Meeple } from "../../figure/Meeple.js";
import { simpleName } from "../../../../lang/Class.js";
import { Capability } from "../Capability.js";
import type { Token } from "../Token.js";
import type { GameState } from "../state/GameState.js";

/** What the La Porxada tile's player chose: swap followers, the scoring bonus, or nothing (null). */
export type LaPorxadaOption = "SWAP" | "BONUS";

/** A swap the turn player asked for, waiting for the other player's answer. */
export interface LaPorxadaPendingSwap {
  readonly own: MeeplePointer;
  readonly other: MeeplePointer;
}

export interface LaPorxadaModel {
  /** The La Porxada tile's city segment, once the tile is placed (null before). */
  readonly city: FeaturePointer | null;
  /** The option chosen for the tile (null: none chosen, or not placed yet). */
  readonly option: LaPorxadaOption | null;
  /** The tokens have been handed out (the city was completed with BONUS chosen). */
  readonly tokensGiven: boolean;
  /** A swap waiting for the other player's answer (or their refusal, for the follower to remove). */
  readonly pending: LaPorxadaPendingSwap | null;
}

const EMPTY: LaPorxadaModel = { city: null, option: null, tokensGiven: false, pending: null };

/**
 * La Porxada (fan expansion, 1st edition), rules: wikicarpedia.com/car/La_Porxada_(1st_edition).
 *
 * One tile: a city on all four sides with a coat of arms and the porch (City modifier
 * `city[la-porxada]`). Whoever places it chooses one of (LaPorxadaPhase, before the meeple step):
 *  - SWAP: swap one of their followers on the board with another player's follower. The other
 *    player accepts, or refuses and then removes one of their own followers on the board from the
 *    game for good (owner ruling 2026-12-12).
 *  - BONUS: when the La Porxada city is completed, every player with a follower in it receives a
 *    La Porxada token. At the end, an unfinished city scores for a token holder who owns it as if it
 *    were completed (`city.porxada`), with every completed-city bonus (cathedral, Darmstadtium,
 *    Bards — owner ruling 2026-12-12). For everything else the city stays unfinished.
 *  - nothing (pass).
 * With The Kingdoms a holder's unfinished city with their follower counts as completed for their
 * own kingdom (`countsAsCompleted`).
 *
 * Followers only are swapped (not builder, pig, barn, shepherd, neutral figures); both must stand on
 * a placed tile's feature (not the City of Carcassonne), and each must be allowed on the other's
 * feature by its own type (a mayor only into a city, a wagon not into a field, …).
 */
export class LaPorxadaCapability extends Capability<LaPorxadaModel> {
  static readonly simpleName = "LaPorxadaCapability";

  override onStartGame(state: GameState): GameState {
    return this.setModel(state, EMPTY);
  }

  static model(state: GameState): LaPorxadaModel {
    if (!state.hasCapability(LaPorxadaCapability as never)) return EMPTY;
    return state.getCapabilityModel<LaPorxadaModel>(LaPorxadaCapability as never) ?? EMPTY;
  }

  static setModel(state: GameState, model: LaPorxadaModel): GameState {
    return state.setCapabilityModel<LaPorxadaModel>(LaPorxadaCapability as never, model);
  }

  /** The just-placed tile's La Porxada city segment, or null. */
  static placedCity(state: GameState): FeaturePointer | null {
    const placed = state.getLastPlaced();
    if (placed === null) return null;
    for (const t of state.getTileFeatures2(placed.getPosition(), City)) {
      const part = placed.getInitialFeaturePartOf(t._1.getLocation()!);
      if (part !== null && (part._2 as City).hasModifier(state, City.LA_PORXADA)) return t._1;
    }
    return null;
  }

  /** A deployed follower that may be swapped: a follower on a placed tile's feature (not the City
   *  of Carcassonne). */
  private static swappable(state: GameState, meeple: Meeple, fp: FeaturePointer): boolean {
    if (!(meeple instanceof Follower)) return false;
    const feature = state.getStructure(fp);
    if (feature === null || feature instanceof Quarter) return false;
    return state.getPlacedTile(fp.getPosition()) !== null;
  }

  /** `meeple` may stand on the feature at `fp` by its own type (the occupied rule ignored). */
  private static allowedOn(state: GameState, meeple: Meeple, fp: FeaturePointer): boolean {
    const feature = state.getStructure(fp) as Structure | null;
    if (feature === null) return false;
    return meeple.isDeploymentAllowed(state, fp, feature).result;
  }

  /** The followers of `player` that may be swapped (or removed after a refusal). */
  static swappableFollowers(state: GameState, player: Player): MeeplePointer[] {
    const out: MeeplePointer[] = [];
    for (const t of state.getDeployedMeeples()) {
      if (t._1.getPlayer().getIndex() !== player.getIndex()) continue;
      if (!LaPorxadaCapability.swappable(state, t._1, t._2)) continue;
      out.push(new MeeplePointer(t));
    }
    return out;
  }

  /** Every legal swap of `player`: one of their followers with another player's follower, each
   *  allowed on the other's feature. */
  static swapOptions(state: GameState, player: Player): LaPorxadaPendingSwap[] {
    const deployed = [...state.getDeployedMeeples()].filter((t) => LaPorxadaCapability.swappable(state, t._1, t._2));
    const own = deployed.filter((t) => t._1.getPlayer().getIndex() === player.getIndex());
    const others = deployed.filter((t) => t._1.getPlayer().getIndex() !== player.getIndex());
    const out: LaPorxadaPendingSwap[] = [];
    for (const a of own) {
      for (const b of others) {
        if (a._2.equals(b._2)) continue;
        if (!LaPorxadaCapability.allowedOn(state, a._1, b._2)) continue;
        if (!LaPorxadaCapability.allowedOn(state, b._1, a._2)) continue;
        out.push({ own: new MeeplePointer(a), other: new MeeplePointer(b) });
      }
    }
    return out;
  }

  /** The deployed meeple a pointer names, or null. */
  static meepleAt(state: GameState, ptr: MeeplePointer): Meeple | null {
    return state.getDeployedMeeples().find((t) => ptr.match(t._1)).map((t) => t._1).getOrNull();
  }

  /** The player holds a La Porxada token. */
  static holdsToken(state: GameState, playerIndex: number): boolean {
    if (!state.hasCapability(LaPorxadaCapability as never)) return false;
    return state.getPlayers().getPlayerTokenCount(playerIndex, LaPorxadaCapability.LaPorxadaToken.LA_PORXADA) > 0;
  }

  /** Kingdoms: a city counts as completed for `playerIndex` — completed, or unfinished with their
   *  follower while they hold a La Porxada token. */
  static countsAsCompleted(state: GameState, city: City, playerIndex: number): boolean {
    if (city.isCompleted(state)) return true;
    if (!LaPorxadaCapability.holdsToken(state, playerIndex)) return false;
    return city.getFollowers(state).exists((f) => f.getPlayer().getIndex() === playerIndex);
  }

  /** Final scoring of an unfinished city for an owner holding a token: its completed score, named
   *  `city.porxada` (null: the normal score applies). Nothing else treats the city as completed. */
  static finalPoints(state: GameState, feature: Completable, player: Player): PointsExpression | null {
    if (!(feature instanceof City)) return null;
    if (feature.isCompleted(state)) return null;
    if (!LaPorxadaCapability.holdsToken(state, player.getIndex())) return null;
    const expr = feature.getPointsAsCompleted(state);
    return new PointsExpression("city.porxada", expr.getItems());
  }

  /** BONUS chosen: the La Porxada city completed this turn gives every player with a follower in
   *  it a token (the followers are still there before scoring). */
  override beforeCompletableScore(state: GameState, features: VSet<Completable>): GameState {
    const model = LaPorxadaCapability.model(state);
    if (model.option !== "BONUS" || model.tokensGiven || model.city === null) return state;
    const city = [...features].find(
      (f) => f instanceof City && (f as City).getPlaces().contains(model.city!),
    ) as City | undefined;
    if (city === undefined) return state;
    state = LaPorxadaCapability.setModel(state, { ...model, tokensGiven: true });
    const followers = [...city.getFollowers2(state)];
    const meeples = followers.map((t) => ({
      type: simpleName(t._1.constructor as never),
      player: t._1.getPlayer().getIndex(),
      from: t._2,
    }));
    const T = LaPorxadaCapability.LaPorxadaToken.LA_PORXADA;
    const seen = new globalThis.Set<number>();
    for (const t of followers) {
      const owner = t._1.getPlayer();
      if (seen.has(owner.getIndex())) continue;
      seen.add(owner.getIndex());
      state = state.mapPlayers((ps) => ps.addTokenCount(owner.getIndex(), T, 1));
      const ev = new TokenReceivedEvent(PlayEventMeta.createWithActivePlayer(state), owner, T, 1);
      ev.setSourceFeature(city);
      ev.setSourcePlaces([...city.getPlaces()]);
      ev.setSourceMeeples(meeples);
      state = state.appendEvent(ev);
    }
    return state;
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace LaPorxadaCapability {
  export class LaPorxadaToken extends JavaEnum implements Token {
    static readonly LA_PORXADA = new LaPorxadaToken("LA_PORXADA", 0);
    private static readonly VALUES: readonly LaPorxadaToken[] = [LaPorxadaToken.LA_PORXADA];
    static values(): readonly LaPorxadaToken[] {
      return LaPorxadaToken.VALUES;
    }
  }
}

Capability.register(LaPorxadaCapability);
