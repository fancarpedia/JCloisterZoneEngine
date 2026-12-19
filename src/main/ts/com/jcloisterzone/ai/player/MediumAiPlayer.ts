import type { GameStatePhaseReducer } from "../../game/GameStatePhaseReducer.js";
import type { Player } from "../../Player.js";
import { LookaheadAiPlayer, type LookaheadConfig } from "./LookaheadAiPlayer.js";

/** The search widths of the Medium AI. */
export const MEDIUM_LOOKAHEAD: LookaheadConfig = {
  chains: 6,
  tileSamples: 3,
  opponentBeam: 3,
  opponentLevel: "easy",
  ownShare: 0,
  spreadSamples: false,
  exactChains: 0,
  exactKinds: 0,
};

/** The "Medium AI": the judgement of the AiCapabilities at the level each gives the medium
 *  player, plus a look at the opponent's answer ({@link LookaheadAiPlayer}): the best 6 chains
 *  of the turn are tried with 3 next tiles, the opponent answers the way the Easy AI would.
 *  (Before Easy / Medium / Hard this was the "Combo AI", ComboAiPlayer.)
 *
 *  Measured with scripts/ai-match.mjs (basic game with farmers, 2 players, 80 games, seats
 *  swapped): 58.8% against the same judgement without the look-ahead, +5.5 points a game.
 *  About 1 s a move in the base game. */
export class MediumAiPlayer extends LookaheadAiPlayer {
  constructor(phaseReducer: GameStatePhaseReducer, me: Player) {
    super(phaseReducer, me, "medium", MEDIUM_LOOKAHEAD);
  }
}
