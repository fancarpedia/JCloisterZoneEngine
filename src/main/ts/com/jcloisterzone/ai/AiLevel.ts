import type { GameStatePhaseReducer } from "../game/GameStatePhaseReducer.js";
import type { Player } from "../Player.js";
import type { AiPlayer } from "./AiPlayer.js";
import { LegacyAiPlayer } from "./player/LegacyAiPlayer.js";
import { MediumAiPlayer } from "./player/MediumAiPlayer.js";

/** The AI levels an AI request may name in `level`: "easy" (LegacyAiPlayer) and "medium"
 *  (MediumAiPlayer). */
export type AiLevel = "easy" | "medium";

export const AI_LEVELS: readonly AiLevel[] = ["easy", "medium"];

/** The level a request asks for. No level, or one this engine does not know (a request from an
 *  older client, a level of a newer one) is "easy" - the AI every client has always had. */
export function parseAiLevel(level: unknown): AiLevel {
  return level === "medium" ? "medium" : "easy";
}

export function createAiPlayer(level: AiLevel, phaseReducer: GameStatePhaseReducer, me: Player): AiPlayer {
  return level === "medium" ? new MediumAiPlayer(phaseReducer, me) : new LegacyAiPlayer(phaseReducer, me);
}
