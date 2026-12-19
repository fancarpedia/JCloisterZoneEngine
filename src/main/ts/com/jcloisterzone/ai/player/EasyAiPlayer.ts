import type { GameStatePhaseReducer } from "../../game/GameStatePhaseReducer.js";
import type { Player } from "../../Player.js";
import type { GameStateRanking } from "../GameStateRanking.js";
import { EasyRanking } from "./EasyRanking.js";
import { RankingAiPlayer } from "./RankingAiPlayer.js";

/** The "Easy AI": the plain turn search of RankingAiPlayer, judged by the AiCapabilities at the
 *  level each gives the easy player (level 1: the legacy heuristic). Was LegacyAiPlayer, the
 *  port of Java's `ai/player/LegacyAiPlayer`. */
export class EasyAiPlayer extends RankingAiPlayer {
  constructor(phaseReducer: GameStatePhaseReducer, me: Player) {
    super(phaseReducer, me, "easy");
  }

  protected override createStateRanking(me: Player): GameStateRanking {
    return new EasyRanking(me);
  }
}
