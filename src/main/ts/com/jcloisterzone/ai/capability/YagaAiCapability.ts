import type { AiCapability } from "./AiCapabilities.js";

/**
 * Baba Yaga's hut (Russian Promos, element `yaga`): a monastery-like feature that scores 9
 * points minus one for every tile around it, completed when surrounded.
 *
 * level 1 - nothing of its own: the hut is a completable feature, and the core rates it by the
 *           engine's own points for it, open and completed (a completed hut is worth less than
 *           an open one, so the core's "share of the not yet certain points" lowers its value
 *           the more neighbours are expected).
 * Easy, Medium and Hard play level 1.
 */
export const YagaAiCapability: AiCapability = {
  id: "yaga",
  elements: ["yaga"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
