import type { GameStatePhaseReducer } from "../../game/GameStatePhaseReducer.js";
import type { Player } from "../../Player.js";
import { AiTuning } from "../capability/AiTuning.js";
import { LookaheadAiPlayer, type LookaheadConfig } from "./LookaheadAiPlayer.js";

AiTuning.define({
  hardChains: 10, // how many of the best chains get the look-ahead
  hardSamples: 5, // how many next tiles the opponent is tried with
  hardBeam: 4, // how many of the opponent's tile placements get their meeple options searched
  hardOpponent: 1, // the opponent answers by the ranking of the Medium AI (1) or the Easy AI (0)
  hardOwn: 0, // share of the plain one-turn ranking mixed into the look-ahead score
  hardSpread: 1, // the next tiles tried are spread evenly over the pack (1) or random (0)
  hardExact: 0, // over 0: the best this many chains are tried again with every kind of tile left
  hardKinds: 30, // ... at most this many kinds (a bigger pack is sampled evenly)
});

/** The "Hard AI": the judgement of the AiCapabilities at the level each gives the hard player,
 *  and the look at the opponent's answer of the Medium AI ({@link LookaheadAiPlayer}), wider and
 *  against a better opponent: 10 chains instead of 6, 5 next tiles instead of 3 and spread
 *  evenly over the pack instead of random, and the opponent answers by the ranking of the
 *  Medium AI instead of the Easy AI's. (Before Easy / Medium / Hard: the "Advanced AI".)
 *
 *  Measured with scripts/ai-match.mjs against Medium (basic game with farmers, 2 players, seats
 *  swapped): 56.3% of 40 games (+2.4 points a game), 57.5% of 20 games with random next tiles.
 *  About 3x the thinking time of Medium (~3 s a move in the base game).
 *  Tried and not kept:
 *  - the own next turn after the opponent's answer (a third ply): 45.0% of 40 games;
 *  - a second pass of the best 3 chains against every kind of tile left (`hardExact`, still
 *    here, off): 55.0% of 40 games at 1.3x the time;
 *  - other weights of the core and the farmers (field penalty, risk; without look-ahead,
 *    200 games each): 49.5% to 52.0%.
 *
 *  The widths are AiTuning weights so that scripts/ai-match.mjs can try others. */
export class HardAiPlayer extends LookaheadAiPlayer {
  constructor(phaseReducer: GameStatePhaseReducer, me: Player) {
    super(phaseReducer, me, "hard", hardLookahead());
  }

  protected override lookahead(): LookaheadConfig {
    return hardLookahead();
  }
}

/** The search widths of the Hard AI (read from AiTuning at every search). */
function hardLookahead(): LookaheadConfig {
  const t = AiTuning.tune;
  return {
    chains: t.hardChains!,
    tileSamples: t.hardSamples!,
    opponentBeam: t.hardBeam!,
    opponentLevel: t.hardOpponent! >= 1 ? "medium" : "easy",
    ownShare: t.hardOwn!,
    spreadSamples: t.hardSpread! >= 1,
    exactChains: t.hardExact!,
    exactKinds: t.hardKinds!,
  };
}
