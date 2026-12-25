import { Acrobats } from "../../feature/Acrobats.js";
import { Circus } from "../../feature/Circus.js";
import type { Position } from "../../board/Position.js";
import type { GameState } from "../../game/state/GameState.js";
import { Field } from "../../feature/Field.js";
import { Ringmaster } from "../../figure/Ringmaster.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The ringmaster of Under the Big Top (element `ringmaster`).
 *
 * A follower that scores 2 points more for every circus and acrobats space on its own tile and
 * the eight around it, when its feature is scored (at the end too).
 *
 * level 1 - no rating of its own: the bonus is part of the points the engine counts for the
 *           feature, and the core reads those - so a ringmaster next to circus and acrobats
 *           spaces is already worth more than a plain follower there. (A rating here counted
 *           the bonus twice and lost: 31 % of 40 games against playing without it.)
 *           `ringmasterSpaces` is kept for the magic portal: the positions of a feature next to
 *           these spaces are the ones worth looking at.
 * level 2 - (round 26) a ringmaster on a field costs `ringmasterField` points while the game lasts:
 *           there it scores its bonus once, at the end, instead of every time a road, city or
 *           monastery is scored. Medium likes fields and sent it there (13 points a game from the
 *           ringmaster, Easy 22). Medium judgement against level 1: 57.8 % and 55.0 % of 400 on two
 *           seed sets, +7 points a game; at 10 points 58.2 % of 400.
 *           (round 29) and in the supply it is worth `ringmasterKeep` points, so it waits for a
 *           place next to several circus and acrobats spaces. Medium judgement against level 2
 *           without it: 57.3 % of 400, +6.6 points a game (57.3 %, +7.6 on fresh seeds); at 2 points 55.9 %, +5.7.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  ringmasterField: 5.0, // level 2: points a ringmaster on a field costs while the game lasts
  ringmasterKeep: 4.0, // level 2: points the ringmaster in the supply is worth while the game lasts
  ringmasterTurns: 12, // ... fully until this many turns are left
});

/** The circus and acrobats spaces on the tile at `pos` and the eight tiles around it. */
export function ringmasterSpaces(state: GameState, pos: Position): number {
  let n = 0;
  const tiles = state.getAdjacentAndDiagonalTiles(pos).toArray();
  const own = state.getPlacedTile(pos);
  if (own !== null) tiles.push(own);
  for (const tile of tiles) {
    for (const feature of tile.getTile().getInitialFeatures().values()) {
      if (feature instanceof Circus || feature instanceof Acrobats) n += 1;
    }
  }
  return n;
}

function rateRingmaster(ctx: AiContext): number {
  const time = ctx.timeFactor(AiTuning.tune.ringmasterTurns!);
  let r = 0.0;
  for (const t of ctx.state.getDeployedMeeples()) {
    if (!(t._1 instanceof Ringmaster) || t._2.getFeature() !== (Field as never)) continue;
    r -= ctx.ptsforPlayer(t._1.getPlayer(), AiTuning.tune.ringmasterField! * time);
  }
  const keep = AiTuning.tune.ringmasterKeep!;
  if (keep !== 0) {
    for (const player of ctx.state.getPlayers().getPlayers()) {
      if (player.getMeepleFromSupply(ctx.state, Ringmaster) !== null) r += ctx.ptsforPlayer(player, keep * time);
    }
  }
  return r;
}

export const RingmasterAiCapability: AiCapability = {
  id: "ringmaster",
  elements: ["ringmaster"],
  levels: { 1: {}, 2: { terms: [{ order: 45, name: "ringmaster", rate: rateRingmaster }] } },
  players: { easy: 1, medium: 2, hard: 2 },
};
