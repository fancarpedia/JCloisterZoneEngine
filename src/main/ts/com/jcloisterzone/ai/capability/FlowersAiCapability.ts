import type { AiCapability } from "./AiCapabilities.js";

/**
 * Flowers of Village Life (element `flowers`): every player has a flower colour; a scored feature
 * with flowers of that colour pays its owner 3 points a flower.
 *
 * level 1 - no rating of its own: the bonus is seen when the feature is scored, not before.
 * Easy, Medium and Hard play level 1.
 */
export const FlowersAiCapability: AiCapability = {
  id: "flowers",
  elements: ["flowers"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
