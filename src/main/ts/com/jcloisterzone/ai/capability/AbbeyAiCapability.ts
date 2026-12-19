import { AbbeyCapability } from "../../game/capability/AbbeyCapability.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The abbey tile of Abbey & Mayor (element `abbey`, the number of abbey tiles per player).
 *
 * The moves need nothing special: the abbey is offered as a tile placement into every hole (in
 * place of drawing a tile, and once more after the last tile), and the search rates it like any
 * tile - what it completes around it, and its own monastery.
 *
 * level 1 - one rating: an abbey still in the supply is worth something, because placing it costs
 *           the tile the player would have drawn. So it is kept until it earns more than an
 *           ordinary turn. The value falls to nothing as the tiles run out - in the round after
 *           the last tile every hole that earns anything is taken.
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  abbeyKeep: 3.0, // an abbey in the supply: about what an ordinary turn earns
});

function rateAbbeys(ctx: AiContext): number {
  // EXPERIMENT ONLY: without it the abbey is placed as soon as it earns anything
  if (AiTuning.off.has("abbey")) return 0.0;
  const time = ctx.timeFactor(6);
  if (time <= 0) return 0.0;
  const ps = ctx.state.getPlayers();
  let r = 0.0;
  for (const player of ps.getPlayers()) {
    const n = ps.getPlayerTokenCount(player.getIndex(), AbbeyCapability.AbbeyToken.ABBEY_TILE);
    if (n > 0) r += ctx.ptsforPlayer(player, time * AiTuning.tune.abbeyKeep! * n);
  }
  return r;
}

export const AbbeyAiCapability: AiCapability = {
  id: "abbey",
  elements: ["abbey"],
  levels: { 1: { terms: [{ order: 110, name: "abbey", rate: rateAbbeys }] } },
  players: { easy: 1, medium: 1, hard: 1 },
};
