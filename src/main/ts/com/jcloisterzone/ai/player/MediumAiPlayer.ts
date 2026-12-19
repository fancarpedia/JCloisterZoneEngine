import type { GameStatePhaseReducer } from "../../game/GameStatePhaseReducer.js";
import type { Player } from "../../Player.js";
import type { GameStateRanking } from "../GameStateRanking.js";
import { MediumRanking } from "./MediumRanking.js";
import { RankingAiPlayer } from "./RankingAiPlayer.js";

/** The "Medium AI": the same turn search as LegacyAiPlayer (the "Easy AI"), judged by MediumRanking. */
export class MediumAiPlayer extends RankingAiPlayer {
  constructor(phaseReducer: GameStatePhaseReducer, me: Player) {
    super(phaseReducer, me, "medium");
  }

  protected override createStateRanking(me: Player): GameStateRanking {
    return new MediumRanking(me);
  }
}
