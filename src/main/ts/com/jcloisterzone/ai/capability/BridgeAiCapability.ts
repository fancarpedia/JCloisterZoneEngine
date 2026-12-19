import { BridgeCapability } from "../../game/capability/BridgeCapability.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * Bridges of Bridges, Castles & Bazaars (element `bridge`, the number of bridges per player).
 *
 * A bridge carries a road over a field, on the tile just placed or next to it. The engine
 * offers the legal places (and the tile placements that only a bridge makes legal); what the
 * longer or completed road is worth, the core rates like any road.
 *
 * level 1 - one rating: a bridge in the supply is worth a little, so it is used where it earns
 *           something and not thrown away.
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  bridgeKeep: 0.5, // a bridge in the supply
});

function rateBridges(ctx: AiContext): number {
  if (AiTuning.off.has("bridge")) return 0.0;
  const time = ctx.timeFactor(4);
  if (time <= 0) return 0.0;
  const ps = ctx.state.getPlayers();
  let r = 0.0;
  for (const player of ps.getPlayers()) {
    const n = ps.getPlayerTokenCount(player.getIndex(), BridgeCapability.BridgeToken.BRIDGE);
    if (n > 0) r += ctx.ptsforPlayer(player, time * AiTuning.tune.bridgeKeep! * n);
  }
  return r;
}

export const BridgeAiCapability: AiCapability = {
  id: "bridge",
  elements: ["bridge"],
  levels: { 1: { terms: [{ order: 170, name: "bridge", rate: rateBridges }] } },
  players: { easy: 1, medium: 1, hard: 1 },
};
