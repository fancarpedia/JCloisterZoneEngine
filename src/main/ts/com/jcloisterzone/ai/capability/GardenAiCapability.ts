import type { AiCapability } from "./AiCapabilities.js";

/**
 * Gardens (element `garden`): a garden is a monastery only an abbot may enter.
 *
 * level 1 - no rating of its own: a garden is a monastic feature, the core rates it like a monastery.
 * Easy, Medium and Hard play level 1.
 */
export const GardenAiCapability: AiCapability = {
  id: "garden",
  elements: ["garden"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
