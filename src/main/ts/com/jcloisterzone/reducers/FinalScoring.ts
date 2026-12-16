import { List, Stream } from "../../../io/vavr/SeqTypes.js";
import { HashSet } from "../../../io/vavr/Set.js";
import { type ClassToken } from "../../../lang/Class.js";
import type { Player } from "../Player.js";
import { Location } from "../board/Location.js";
import type { Position } from "../board/Position.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import { ScorePositionsFeaturePointer } from "../board/pointer/ScorePositionsFeaturePointer.js";
import { ExprItem } from "../event/ExprItem.js";
import { PointsExpression } from "../event/PointsExpression.js";
import { ReceivedPoints } from "../event/ScoreEvent.js";
import { City } from "../feature/City.js";
import { type Completable, isInstanceOfCompletable } from "../feature/Completable.js";
import { Field } from "../feature/Field.js";
import { Garden } from "../feature/Garden.js";
import { YagaHut } from "../feature/YagaHut.js";
import { FishHut } from "../feature/FishHut.js";
import { Monastery } from "../feature/Monastery.js";
import { River } from "../feature/River.js";
import { Road } from "../feature/Road.js";
import type { Scoreable } from "../feature/Scoreable.js";
import type { Meeple } from "../figure/Meeple.js";

import { Barn } from "../figure/Barn.js";
import { Castle } from "../feature/Castle.js";
import { ReturnMeepleSource } from "../game/ReturnMeepleSource.js";
import { PlacementCause } from "../event/PlacementCause.js";
import { LaPorxadaCapability } from "../game/capability/LaPorxadaCapability.js";
import { WatchtowerCapability, WatchtowerModifier } from "../game/capability/WatchtowerCapability.js";
import type { GameState } from "../game/state/GameState.js";
import { AddPoints } from "./AddPoints.js";
import type { Reducer } from "./Reducer.js";
import { ScoreCompletable } from "./ScoreCompletable.js";
import { ScoreField } from "./ScoreField.js";
import { ScoreFieldBarn } from "./ScoreFieldBarn.js";
import { ScoreFieldWhenBarnIsConnected } from "./ScoreFieldWhenBarnIsConnected.js";
import { UndeployMeeples } from "./UndeployMeeples.js";

/** Final (end-of-game) scoring of all occupied incomplete features. */
export class FinalScoring implements Reducer {
  private getOccupiedScoreables<T extends Scoreable>(state: GameState, cls: ClassToken<T>): Stream<T> {
    return state.getFeatures(cls).filter((c) => c.isOccupied(state)) as Stream<T>;
  }

  private getContinuousRowSize(state: GameState, beginning: Position, direction: Location): number {
    let pos = beginning.add(direction);
    let size = 0;
    while (state.getPlacedTiles().containsKey(pos)) {
      size++;
      pos = pos.add(direction);
    }
    return size;
  }

  private getSpecialMonasteryPoints(state: GameState, monastery: Monastery): PointsExpression {
    const pos = monastery.getPosition();
    let items: List<ExprItem> = List.of(new ExprItem(1, "tiles", 1));
    for (const loc of Location.SIDES) {
      const size = this.getContinuousRowSize(state, pos, loc);
      items = items.append(new ExprItem(size, "tiles." + loc.toString(), size)) as List<ExprItem>;
    }
    // the abbot scores the rows: little buildings in them (not the monk's 3×3 range)
    return new PointsExpression("special-monastery", items).appendAll(monastery.getAbbotLittleBuildingPoints(state));
  }

  /**
   * La Porxada + Watchtowers: the unfinished cities in which a La Porxada token holder has a follower
   * on a watchtower tile. Watchtowers never score after the game, except there: the watchtower scores
   * for the token holders' followers on its tile (majority does not matter), then the city. These
   * cities come first, before any meeple is removed (castles, barn joins), so that a watchtower
   * counting meeples counts all of them. Returns the state and the cities scored.
   */
  private scorePorxadaWatchtowerCities(state: GameState): [GameState, Set<string>] {
    const scored = new Set<string>();
    const watchtowers = state.getCapabilities().get(WatchtowerCapability);
    if (watchtowers === null || !state.hasCapability(LaPorxadaCapability as never)) return [state, scored];
    const holder = (m: Meeple): boolean => LaPorxadaCapability.holdsToken(state, m.getPlayer().getIndex());
    const onWatchtower = (m: Meeple): boolean => {
      const pos = m.getDeployment(state)?.getPosition();
      const pt = pos === undefined ? null : state.getPlacedTile(pos);
      return pt !== null && pt.getTile().getTileModifiers().exists((mod) => mod instanceof WatchtowerModifier);
    };
    const cities = state
      .getFeatures(City)
      .filter((c) => !c.isCompleted(state) && c.getFollowers(state).exists((f) => holder(f) && onWatchtower(f)))
      .toArray();
    for (const city of cities) {
      state = watchtowers.scoreWatchtowers(state, [city], true, holder);
      state = new ScoreCompletable(city, true).apply(state);
      scored.add(city.getPlaces().head().toString());
    }
    return [state, scored];
  }

  apply(state: GameState): GameState {
    // Castles (Bridges, Castles and Bazaars): an unfinished castle scores nothing at the end, and
    // its knights go home BEFORE the final scoring, so nothing counts them there (a La Porxada
    // watchtower counting meeples, …). Not final events: the history shows them in the last turn,
    // just before the final scoring.
    for (const castle of this.getOccupiedScoreables<Castle>(state, Castle).toArray()) {
      state = new UndeployMeeples(castle, true, null, null, PlacementCause.rule("castles-before-final-scoring")).apply(state);
    }

    let porxadaFirst: Set<string>;
    [state, porxadaFirst] = this.scorePorxadaWatchtowerCities(state);

    // Occupied completables (City/Road/River/Monastery/Garden) score incomplete.
    for (const f of state.getFeatures()) {
      if (f instanceof City && porxadaFirst.has(f.getPlaces().head().toString())) continue;
      if (isInstanceOfCompletable(f) && (f as unknown as Scoreable).isOccupied(state)) {
        state = new ScoreCompletable(f, true).apply(state);
      }
    }

    // Special monasteries (German monasteries) — empty for basic.
    const specialMonasteries = state
      .getFeatures()
      .filter((f) => f instanceof Monastery && (f as Monastery).isSpecialMonastery(state))
      .map((f) => f as Monastery);
    for (const monastery of specialMonasteries) {
      const expr = this.getSpecialMonasteryPoints(state, monastery);
      let receivedPoints: List<ReceivedPoints> = List.empty<ReceivedPoints>();
      for (const player of monastery.getMonasteryOwners(state)) {
        const follower = monastery.getMonasterySampleFollower(state, player)!;
        receivedPoints = receivedPoints.append(
          new ReceivedPoints(
            expr,
            player,
            new ScorePositionsFeaturePointer(
              follower.getDeployment(state) as FeaturePointer,
              HashSet.ofAll(monastery.getAbbotRangeTilesWithFeature(state).map((t) => t.getPosition())),
            ),
          ),
        ) as List<ReceivedPoints>;
      }
      if (!receivedPoints.isEmpty()) {
        state = new AddPoints(receivedPoints, true, true).apply(state);
      }
      // figure bonus points (emits a — possibly empty — ScoreEvent, matching Java)
      let bonusPoints: List<ReceivedPoints> = List.empty<ReceivedPoints>();
      for (const cap of state.getCapabilities().toSeq()) {
        bonusPoints = cap.appendFiguresBonusPoints(state, bonusPoints, monastery, true, true);
      }
      state = new AddPoints(bonusPoints, true, true).apply(state);
    }

    // before the farms (Cleric and Serf: the Serf counts the farmers still on the board)
    for (const cap of state.getCapabilities().toSeq()) {
      state = cap.onFinalScoringBeforeFields(state);
    }

    // Fields
    for (const field of this.getOccupiedScoreables<Field>(state, Field)) {
      const hasBarn = field.getSpecialMeeples(state).find((m) => m instanceof Barn).isDefined();
      const hasFollowers = !field.getFollowers(state).isEmpty();
      if (hasBarn) {
        if (hasFollowers) {
          // followers deployed (e.g. via City of Carcassonne) before final scoring
          state = new ScoreFieldWhenBarnIsConnected(field).apply(state);
          state = new UndeployMeeples(field, true, ReturnMeepleSource.BARN_FIELD_JOIN).apply(state);
        }
        state = new ScoreFieldBarn(field, true).apply(state);
      } else if (hasFollowers) {
        state = new ScoreField(field, true).apply(state);
      }
    }

    for (const cap of state.getCapabilities().toSeq()) {
      state = cap.onFinalScoring(state);
    }
    return state;
  }
}
