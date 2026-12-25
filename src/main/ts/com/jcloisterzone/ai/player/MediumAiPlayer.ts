import type { GameStatePhaseReducer } from "../../game/GameStatePhaseReducer.js";
import type { Player } from "../../Player.js";
import { AiTuning } from "../capability/AiTuning.js";
import { LookaheadAiPlayer, type LookaheadConfig } from "./LookaheadAiPlayer.js";

// EXPERIMENT ONLY: other widths for scripts/ai-match.mjs; the defaults are MEDIUM_LOOKAHEAD
AiTuning.define({
  mediumChains: 4,
  mediumSamples: 5,
  mediumSpread: 1,
  mediumOwnTiles: 0,
  mediumDrop: 5, // a chain this many points behind, added up over the tiles tried, is given up (0: never)
  mediumEndKinds: 0, // over 0: with at most this many kinds of tile left, every kind is tried
});

/** The search widths of the Medium AI. */
export const MEDIUM_LOOKAHEAD: LookaheadConfig = {
  // round 24: 4 chains (before 6) - against 6 chains 50.5 % of 400 (full play, basic), against
  // Easy 73.8 % of 400 (6 chains 71.9 % on the same seeds), about 35 % less thinking a game
  chains: 4,
  tileSamples: 5,
  opponentBeam: 3,
  opponentLevel: "easy",
  ownShare: 0,
  spreadSamples: true,
  exactChains: 0,
  exactKinds: 0,
};

/** The "Medium AI": the judgement of the AiCapabilities at the level each gives the medium
 *  player, plus a look at the opponent's answer ({@link LookaheadAiPlayer}): the best 4 chains
 *  of the turn are tried with 5 next tiles spread evenly over the pack, the opponent answers the
 *  way the Easy AI would.
 *  A chain clearly behind the best one gets no more tiles (`mediumDrop`, round 32: 18 % less
 *  thinking, 52.5 % of 200 against Medium without it in the base game).
 *  (Before Easy / Medium / Hard this was the "Combo AI", ComboAiPlayer.)
 *
 *  Measured with scripts/ai-match.mjs (basic game with farmers, 2 players, 80 games, seats
 *  swapped): 58.8% against the same judgement without the look-ahead, +5.5 points a game.
 *  With 5 tiles (before: 3 random ones): 75.8% of 60 games against Easy, +12.1 points a game
 *  (with 3: 66.7% of 60 on the same seeds). About 1 s a move in the base game. */
export class MediumAiPlayer extends LookaheadAiPlayer {
  constructor(phaseReducer: GameStatePhaseReducer, me: Player) {
    super(phaseReducer, me, "medium", MEDIUM_LOOKAHEAD);
  }

  protected override lookahead(): LookaheadConfig {
    const t = AiTuning.tune;
    return {
      ...MEDIUM_LOOKAHEAD,
      chains: t.mediumChains!,
      tileSamples: t.mediumSamples!,
      spreadSamples: t.mediumSpread! >= 1,
      ownTiles: t.mediumOwnTiles!,
      endKinds: t.mediumEndKinds!,
      dropBehind: t.mediumDrop!,
    };
  }
}
