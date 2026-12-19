import type { GameStatePhaseReducer } from "../game/GameStatePhaseReducer.js";
import type { Player } from "../Player.js";
import type { AiPlayer } from "./AiPlayer.js";
import { LegacyAiPlayer } from "./player/LegacyAiPlayer.js";
import { ComboAiPlayer } from "./player/ComboAiPlayer.js";
import { MediumAiPlayer } from "./player/MediumAiPlayer.js";

export { AI_LEVELS, parseAiLevel, type AiLevel } from "./capability/AiCapabilities.js";
import type { AiLevel } from "./capability/AiCapabilities.js";

/** The AI player of a level: "easy" (LegacyAiPlayer), "medium" (MediumAiPlayer) or "combo"
 *  (ComboAiPlayer). The level decides the search; what the player knows about the game comes
 *  from the AiCapabilities of the game, each at this level or the next lower one it defines. */
export function createAiPlayer(level: AiLevel, phaseReducer: GameStatePhaseReducer, me: Player): AiPlayer {
  if (level === "combo") return new ComboAiPlayer(phaseReducer, me);
  return level === "medium" ? new MediumAiPlayer(phaseReducer, me) : new LegacyAiPlayer(phaseReducer, me);
}
