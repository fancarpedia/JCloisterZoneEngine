import type { AiCapability } from "./AiCapabilities.js";

/**
 * The bazaar of Bridges, Castles & Bazaars (element `bazaar`), with and without the auction
 * (rule `bazaar-no-auction`).
 *
 * A bazaar tile deals one tile to every player: each in turn picks one, and with the auction
 * the others may bid points for it; the picker then buys it at that price or sells it.
 *
 * level 1 - no rating of its own, and a plain way to play it: the AI does not bid (it cannot
 *           tell what a tile it will place in a later turn is worth, so it does not pay for
 *           one), picks a tile, and when somebody else bids for the tile it picked it sells -
 *           points now against a tile it has not valued. The moves are in AiPlayer.
 * Easy, Medium and Hard play level 1.
 */
export const BazaarAiCapability: AiCapability = {
  id: "bazaar",
  elements: ["bazaar"],
  rules: ["bazaar-no-auction"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
