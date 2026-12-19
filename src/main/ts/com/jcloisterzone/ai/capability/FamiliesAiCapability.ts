import type { AiCapability } from "./AiCapabilities.js";

/**
 * Family Feud (element `families`): cities of two different families may not be joined.
 *
 * level 1 - no rating of its own: the engine does not offer the forbidden placements.
 * Easy, Medium and Hard play level 1.
 */
export const FamiliesAiCapability: AiCapability = {
  id: "families",
  elements: ["families"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
