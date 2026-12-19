import type { Capability } from "../../game/Capability.js";
import type { ClassToken } from "../../../../lang/Class.js";
import type { AiTerm } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * Shared by the AiCapabilities of pieces that pay only when the game ends (gold pieces, the
 * obelisk, the windmill, the Cleric and the Serf, a kingdom, ...).
 *
 * The one-turn search sees the points on the scoring track, and nothing of what a player merely
 * holds. So the engine is asked what its own final scoring of that one capability would pay if
 * the game ended in this position, and the answer is rated as points still to come.
 */

/** What the final scoring of one engine capability would pay every player now (by index).
 *  null: the capability is not in the game. */
export function finalScoringNow(ctx: AiContext, cls: ClassToken<Capability<unknown>>): number[] | null {
  const capability = ctx.state.getCapabilities().get(cls as never) as Capability<unknown> | null;
  if (capability === null) return null;
  const before = ctx.state.getPlayers().getScore();
  let state = capability.onFinalScoringBeforeFields(ctx.state);
  state = capability.onFinalScoring(state);
  const after = state.getPlayers().getScore();
  const out: number[] = [];
  for (const player of ctx.state.getPlayers().getPlayers()) {
    const idx = player.getIndex();
    out[idx] = after.get(idx) - before.get(idx);
  }
  return out;
}

/**
 * A rating term: what the final scoring of `cls` would pay now, as points for me and against me.
 *  - `off`: the switch of AiTuning.off that drops the rating (experiments only);
 *  - `keep`: the weight in AiTuning.tune of these points while the game is young: they are not
 *    safe yet (a token can be lost, a lead overtaken). The weight rises to 1 at the end.
 */
export function finalScoringTerm(
  order: number,
  name: string,
  cls: ClassToken<Capability<unknown>>,
  off: string,
  keep: string,
): AiTerm {
  return {
    order,
    name,
    rate(ctx: AiContext): number {
      if (AiTuning.off.has(off)) return 0.0;
      const points = finalScoringNow(ctx, cls);
      if (points === null) return 0.0;
      const weight = 1 - (1 - AiTuning.tune[keep]!) * ctx.timeFactor(20);
      let r = 0.0;
      for (const player of ctx.state.getPlayers().getPlayers()) {
        const pts = points[player.getIndex()]!;
        if (pts !== 0) r += ctx.ptsforPlayer(player, weight * pts);
      }
      return r;
    },
  };
}
