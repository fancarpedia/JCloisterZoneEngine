import type { AiCapability } from "./AiCapabilities.js";

/**
 * Marketplaces of Village Life (element `marketplace`).
 *
 * easy   - no rating of its own: the engine's scoring of the feature covers it.
 * medium, combo - not defined: fall down to easy.
 */
export const MarketplaceAiCapability: AiCapability = {
  id: "marketplace",
  elements: ["marketplace"],
  levels: { easy: {} },
};
