import type { HashMap } from "../../../../io/vavr/Map.js";
import { List, Vector } from "../../../../io/vavr/SeqTypes.js";
import type { Position } from "../../board/Position.js";
import { JavaEnum } from "../../../../lang/JavaEnum.js";
import type { Player } from "../../Player.js";
import { ExprItem } from "../../event/ExprItem.js";
import { PlayEventMeta } from "../../event/PlayEvent.js";
import { PointsExpression } from "../../event/PointsExpression.js";
import { ReceivedPoints } from "../../event/ScoreEvent.js";
import { TokenReceivedEvent } from "../../event/TokenReceivedEvent.js";
import { City } from "../../feature/City.js";
import { Monastery } from "../../feature/Monastery.js";
import type { Scoreable } from "../../feature/Scoreable.js";
import { AddPoints } from "../../reducers/AddPoints.js";
import { Capability } from "../Capability.js";
import type { ScoreFeatureReducer } from "../ScoreFeatureReducer.js";
import type { Token } from "../Token.js";
import type { GameState } from "../state/GameState.js";
import { AbbeyCapability } from "./AbbeyCapability.js";
import { giveHolderToken } from "./HolderToken.js";

/** What the Cleric remembers during the game. */
export interface ClericModel {
  /** cloisters each player scored during the game (by player index) */
  readonly cloisters: readonly number[];
  /** those cloisters' tiles, by player index — for the history and the player panel */
  readonly cloisterTiles: readonly (readonly Position[])[];
  /** cloister tokens left in the supply */
  readonly supply: number;
}

/**
 * Cleric and Serf (fan expansion), the Cleric half (element `cleric`); the Serf is SerfCapability.
 * Rules: wikicarpedia.com/car/Cleric_and_Serf_(Fan_Expansion). Mirrors King and Robber Baron.
 *
 * Cleric
 *  - The first player to score a cloister takes the Cleric tile; later a player who has scored
 *    more cloisters than its holder takes it (a tie keeps the holder).
 *  - Only completed cloisters and abbeys scored during the game count — not final scoring, not an
 *    incomplete one scored on the way (owner ruling 2026-12-12). Darmstadt churches count, shrines
 *    don't; an Abbot on a special monastery is never scored during the game, so it never counts.
 *
 * Cloister tokens (14)
 *  - The player who completes a cloister or abbey and does not score it receives a token, while
 *    any are left (an unoccupied cloister too). Same exclusions as for the Cleric.
 *
 * Final scoring (not doubled by Hans Statue)
 *  - Cleric: 10 + 2 per abbey played + 3 per completed city with a cathedral.
 *  - Most cloister tokens: 10; in a tie all tied players score 10, unless the Cleric holder is
 *    among them — then only the Cleric holder does.
 */
export class ClericCapability extends Capability<ClericModel> {
  static readonly simpleName = "ClericCapability";
  static readonly CLOISTER_TOKENS = 14;
  static readonly CLERIC_POINTS = 10;
  static readonly ABBEY_POINTS = 2;
  static readonly CATHEDRAL_POINTS = 3;
  static readonly TOKENS_MAJORITY_POINTS = 10;

  override onStartGame(state: GameState): GameState {
    return this.setModel(state, {
      cloisters: state.getPlayers().getPlayers().toArray().map(() => 0),
      cloisterTiles: state.getPlayers().getPlayers().toArray().map(() => []),
      supply: ClericCapability.CLOISTER_TOKENS,
    });
  }

  override onTurnScoring(state: GameState, completed: HashMap<Scoreable, ScoreFeatureReducer>): GameState {
    return this.cloistersScored(state, completed);
  }

  /** A cloister / abbey / church (not a shrine) completed this turn. */
  private static countsAsCloister(state: GameState, feature: Scoreable): feature is Monastery & Scoreable {
    return feature instanceof Monastery && !feature.showsShrine() && feature.isCompleted(state);
  }

  private cloistersScored(state: GameState, completed: HashMap<Scoreable, ScoreFeatureReducer>): GameState {
    let model = this.getModel(state);
    const cloisters = [...model.cloisters];
    const cloisterTiles = model.cloisterTiles.map((tiles) => [...tiles]);
    let supply = model.supply;
    const turnPlayer = state.getTurnPlayer()!;
    let tokensReceived = 0;
    // where the tokens came from: the cloisters (their tiles), for the history and the player panel
    const sources: Position[] = [];
    let anyScored = false;
    for (const t of completed) {
      if (!ClericCapability.countsAsCloister(state, t._1)) continue;
      const owners = t._2.getOwners();
      for (const owner of owners) {
        cloisters[owner.getIndex()]++;
        cloisterTiles[owner.getIndex()].push(t._1.getPlaces().head().getPosition());
        anyScored = true;
      }
      if (!owners.contains(turnPlayer) && supply > 0) {
        supply--;
        tokensReceived++;
        sources.push(t._1.getPlaces().head().getPosition());
      }
    }
    if (!anyScored && tokensReceived === 0) return state;
    model = { ...model, cloisters, cloisterTiles, supply };
    state = this.setModel(state, model);

    if (tokensReceived > 0) {
      const T = ClericCapability.ClericToken.CLOISTER_TOKEN;
      state = state.mapPlayers((ps) => ps.addTokenCount(turnPlayer.getIndex(), T, tokensReceived));
      const ev = new TokenReceivedEvent(PlayEventMeta.createWithActivePlayer(state), turnPlayer, T, tokensReceived);
      ev.setSourcePositions(Vector.ofAll(sources));
      state = state.appendEvent(ev);
    }

    // the Cleric: to whoever has scored more cloisters than its holder (the first score takes it)
    const CLERIC = ClericCapability.ClericToken.CLERIC;
    const holder = state.getPlayers().getPlayerWithToken(CLERIC);
    const holderCount = holder === null ? 0 : cloisters[holder.getIndex()];
    const best = this.leader(state, cloisters, holderCount);
    if (best !== null && (holder === null || !best.equals(holder))) {
      // with the cloisters it was won with, for the history
      const tiles = cloisterTiles[best.getIndex()];
      state = giveHolderToken(state, CLERIC, best, cloisters[best.getIndex()], (ev) =>
        ev.setSourcePositions(Vector.ofAll(tiles)),
      );
    }
    return state;
  }

  /** The player with the most (above `beat`), a tie decided for the turn player, then in turn order. */
  private leader(state: GameState, counts: readonly number[], beat: number): Player | null {
    const players = state.getPlayers().getPlayers().toArray();
    const max = Math.max(...counts);
    if (max <= beat) return null;
    const turnPlayer = state.getTurnPlayer()!;
    if (counts[turnPlayer.getIndex()] === max) return turnPlayer;
    return players.find((p) => counts[p.getIndex()] === max) ?? null;
  }

  override onFinalScoring(state: GameState): GameState {
    const ps = state.getPlayers();
    const cleric = ps.getPlayerWithToken(ClericCapability.ClericToken.CLERIC);
    let points: List<ReceivedPoints> = List.empty<ReceivedPoints>();

    if (cleric !== null) {
      let abbeys = 0;
      for (const t of state.getPlacedTiles()) if (AbbeyCapability.isAbbey(t._2.getTile())) abbeys++;
      let cathedrals = 0;
      for (const c of state.getFeatures(City)) {
        const city = c as City;
        if (city.isCompleted(state) && city.hasModifier(state, City.CATHEDRAL)) cathedrals++;
      }
      const items: ExprItem[] = [new ExprItem("cleric", ClericCapability.CLERIC_POINTS)];
      if (abbeys > 0) items.push(new ExprItem(abbeys, "abbeys", abbeys * ClericCapability.ABBEY_POINTS));
      if (cathedrals > 0) {
        items.push(new ExprItem(cathedrals, "cathedrals", cathedrals * ClericCapability.CATHEDRAL_POINTS));
      }
      points = points.append(
        new ReceivedPoints(new PointsExpression("cleric", List.ofAll(items)), cleric, null),
      ) as List<ReceivedPoints>;
    }

    // most cloister tokens: every tied player, unless the Cleric holder is among them
    const T = ClericCapability.ClericToken.CLOISTER_TOKEN;
    const players = ps.getPlayers().toArray();
    const max = Math.max(0, ...players.map((p) => ps.getPlayerTokenCount(p.getIndex(), T)));
    if (max > 0) {
      let winners = players.filter((p) => ps.getPlayerTokenCount(p.getIndex(), T) === max);
      if (cleric !== null && winners.some((p) => p.equals(cleric))) winners = [cleric];
      for (const p of winners) {
        const expr = new PointsExpression(
          "cloister-tokens",
          new ExprItem(max, "cloister-tokens", ClericCapability.TOKENS_MAJORITY_POINTS),
        );
        points = points.append(new ReceivedPoints(expr, p, null)) as List<ReceivedPoints>;
      }
    }

    if (points.isEmpty()) return state;
    return new AddPoints(points, false, true).apply(state);
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace ClericCapability {
  /** CLERIC: the holder tile (count 1); CLOISTER_TOKEN: the tokens a player collected. */
  export class ClericToken extends JavaEnum implements Token {
    static readonly CLERIC = new ClericToken("CLERIC", 0);
    static readonly CLOISTER_TOKEN = new ClericToken("CLOISTER_TOKEN", 1);
    private static readonly VALUES: readonly ClericToken[] = [ClericToken.CLERIC, ClericToken.CLOISTER_TOKEN];
    static values(): readonly ClericToken[] {
      return ClericToken.VALUES;
    }
  }
}

Capability.register(ClericCapability);
