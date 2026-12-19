import type { GameStatePhaseReducer } from "../game/GameStatePhaseReducer.js";
import type { Player } from "../Player.js";
import type { AiPlayer } from "./AiPlayer.js";
import { EasyAiPlayer } from "./player/EasyAiPlayer.js";
import { HardAiPlayer } from "./player/HardAiPlayer.js";
import { MediumAiPlayer } from "./player/MediumAiPlayer.js";

export { AI_LEVELS, parseAiLevel, type AiLevel } from "./capability/AiCapabilities.js";
import type { AiLevel } from "./capability/AiCapabilities.js";

/** The AI player of a level: "easy" (EasyAiPlayer), "medium" (MediumAiPlayer) or "hard"
 *  (HardAiPlayer). The player decides the search; what it knows about the game comes from the
 *  AiCapabilities of the game, each at the level it gives that player (`players` in the
 *  capability's definition). */
export function createAiPlayer(level: AiLevel, phaseReducer: GameStatePhaseReducer, me: Player): AiPlayer {
  if (level === "hard") return new HardAiPlayer(phaseReducer, me);
  if (level === "medium") return new MediumAiPlayer(phaseReducer, me);
  return new EasyAiPlayer(phaseReducer, me);
}
