import type { AiCapability } from "./AiCapabilities.js";

/**
 * Marketplaces of Village Life (element `marketplace`).
 *
 * level 1 - no rating of its own: the engine's scoring of the feature covers it.
 * Easy, Medium and Hard play level 1.
 */
export const MarketplaceAiCapability: AiCapability = {
  id: "marketplace",
  elements: ["marketplace"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
