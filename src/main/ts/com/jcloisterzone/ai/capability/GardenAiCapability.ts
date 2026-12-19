import type { AiCapability } from "./AiCapabilities.js";

/**
 * Gardens (element `garden`): a garden is a monastery only an abbot may enter.
 *
 * easy   - no rating of its own: a garden is a monastic feature, the core rates it like a monastery.
 * medium, combo - not defined: fall down to easy.
 */
export const GardenAiCapability: AiCapability = {
  id: "garden",
  elements: ["garden"],
  levels: { easy: {} },
};
