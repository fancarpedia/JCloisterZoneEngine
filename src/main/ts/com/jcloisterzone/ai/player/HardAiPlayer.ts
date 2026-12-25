import type { GameStatePhaseReducer } from "../../game/GameStatePhaseReducer.js";
import type { Player } from "../../Player.js";
import { AiTuning } from "../capability/AiTuning.js";
import { LookaheadAiPlayer, type LookaheadConfig } from "./LookaheadAiPlayer.js";

AiTuning.define({
  hardChains: 6, // how many of the best chains get the look-ahead
  hardSamples: 5, // how many next tiles the opponent is tried with
  hardBeam: 3, // how many of the opponent's tile placements get their meeple options searched
  hardOpponent: 1, // the opponent answers by the ranking of the Medium AI (1) or the Easy AI (0)
  hardOwn: 0, // share of the plain one-turn ranking mixed into the look-ahead score
  hardSpread: 1, // the next tiles tried are spread evenly over the pack (1) or random (0)
  hardExact: 0, // over 0: the best this many chains are tried again with every kind of tile left
  hardKinds: 30, // ... at most this many kinds (a bigger pack is sampled evenly)
  hardWorstOf: 1, // over 1: the opponent's answer is the worst for Hard among its best this many
  hardEndKinds: 0, // over 0: with at most this many kinds of tile left, every kind is tried
  hardOwnTiles: 5, // after the opponent's answer, the own next turn with this many tiles (0: not looked at)
  hardDrop: 3, // a chain this many points behind, added up over the tiles tried, is given up (0: never)
});

/** The "Hard AI": the judgement of the AiCapabilities at the level each gives the hard player,
 *  and a look-ahead one step deeper than the Medium AI's ({@link LookaheadAiPlayer}): the best
 *  6 chains of the turn are tried with 5 next tiles spread evenly over the pack, the opponent
 *  answers by the ranking of the Medium AI, and then Hard's own next turn is tried with 5 tiles,
 *  each played by its best move. A chain is worth what Hard can do after the answer, not only
 *  where the answer leaves it. (Before Easy / Medium / Hard: the "Advanced AI".)
 *  The next tiles are tried one after the other, and a chain that is clearly behind the best one
 *  gets no more of them (`hardDrop`, round 31: 38 % less thinking, 53.1 % of 80 against Hard
 *  without it in the base game, seats swapped).
 *
 *  Measured with scripts/ai-match.mjs (basic game with farmers, 2 players, seats swapped, 40
 *  games each): 67.5% against Medium (+8.5 points a game). About 9x the thinking time of
 *  Medium (some 6 s a move on the test machine).
 *  With 3 tiles in both steps: 58.8% against Medium (+4.8), 70.0% against Easy (+9.4), 62.5%
 *  in Abbey & Mayor, 60.0% in Traders & Builders, at 0.7x the time.
 *  Before it Hard looked wider and not deeper (10 chains, 5 tiles, no own turn): 56.3% of 40
 *  against Medium, 66.7% of 60 against Easy (the same as Medium against Easy), at 1.2x the
 *  time of this one; 52.5% of 40 against Medium in Traders & Builders, 60.0% of 40 in Abbey &
 *  Mayor.
 *  Tried and not kept:
 *  - the own next turn with one tile only: 45.0% of 40 games against Medium;
 *  - a second pass of the best 3 chains against every kind of tile left (`hardExact`, still
 *    here, off): 55.0% of 40 games at 1.3x the time;
 *  - round 13, against the Medium with 5 spread tiles (80 games, seeds 300-339; this Hard
 *    59.4%, +6.0): 8 chains with 7 own tiles 56.9% at 2x the time; the opponent searching 8
 *    tile placements (`hardBeam=8`) 60.6% at 1.4x; the opponent's answer worst for Hard among
 *    its best 3 (`hardWorstOf=3`, still here, off) 58.1%;
 *  - round 14, exact endgame: every kind of tile left once 15 or fewer kinds remain
 *    (`hardEndKinds=15`, still here, off): 64.7% of 160 against Medium where this Hard has
 *    62.5% on the same seeds, at 1.3-1.6x the time; for Medium (`mediumEndKinds`) 50.0% of
 *    200 against Medium;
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
    ownTiles: t.hardOwnTiles!,
    opponentWorstOf: t.hardWorstOf!,
    endKinds: t.hardEndKinds!,
    dropBehind: t.hardDrop!,
  };
}
