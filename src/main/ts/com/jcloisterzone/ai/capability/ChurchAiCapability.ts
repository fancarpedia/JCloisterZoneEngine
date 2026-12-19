import type { AiCapability } from "./AiCapabilities.js";

/**
 * Darmstadt churches (element `church`, a tile feature).
 *
 * level 1 - no rating of its own: the bonus is seen when it is scored.
 * Easy, Medium and Hard play level 1.
 */
export const ChurchAiCapability: AiCapability = {
  id: "church",
  elements: ["church"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
