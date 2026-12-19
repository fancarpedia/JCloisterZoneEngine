import type { AiCapability } from "./AiCapabilities.js";

/**
 * Fishermen (element `fishermen`): followers may be placed on rivers.
 *
 * level 1 - no rating of its own: a river is scored by the engine like any feature.
 * Easy, Medium and Hard play level 1.
 */
export const FishermenAiCapability: AiCapability = {
  id: "fishermen",
  elements: ["fishermen"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
