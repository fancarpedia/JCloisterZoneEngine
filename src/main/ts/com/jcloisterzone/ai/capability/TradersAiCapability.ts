import { TradeGoodsCapability } from "../../game/capability/TradeGoodsCapability.js";
import type { AiCapability, AiCapabilityLevel } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * Trade goods (element `traders`): 10 points at the end for the most tokens of each kind.
 *
 * level 1 - no rating of its own (the tokens are collected by accident).
 * level 2 - early a lead is worth a part of the 10 points (it can still be caught up), at the
 *           end the whole 10 - or nothing.
 * Tried and dropped (round 12): a level 3 that also counted the goods still lying in open
 *           cities, by their odds, mostly for the owners (0.7). Easy 50.0 %, Medium 50.2 % of 400
 *           games in Traders & Builders against the levels without it.
 * Easy plays level 1, Medium and Hard play level 2.
 */

function rateTradeGoods(ctx: AiContext): number {
  if (AiTuning.off.has("goods")) return 0.0;
  if (!ctx.state.hasCapability(TradeGoodsCapability)) return 0.0;
  const ps = ctx.state.getPlayers();
  const early = ctx.timeFactor(12);
  let r = 0.0;
  for (const goods of TradeGoodsCapability.TradeGoods.values()) {
    const mine = ps.getPlayerTokenCount(ctx.me.getIndex(), goods);
    let theirs = 0;
    for (const player of ps.getPlayers()) {
      if (player.getIndex() === ctx.me.getIndex()) continue;
      theirs = Math.max(theirs, ps.getPlayerTokenCount(player.getIndex(), goods));
    }
    const lead = mine - theirs;
    const now = Math.max(-10, Math.min(10, 2.5 * lead));
    const final = lead > 0 ? 10 : lead < 0 ? -10 : 0;
    r += early * now + (1 - early) * final;
  }
  return r;
}

const level1: AiCapabilityLevel = {};

const level2: AiCapabilityLevel = {
  terms: [{ order: 90, name: "goods", rate: rateTradeGoods }],
};

export const TradersAiCapability: AiCapability = {
  id: "traders",
  elements: ["traders"],
  levels: { 1: level1, 2: level2 },
  players: { easy: 1, medium: 2, hard: 2 },
};
