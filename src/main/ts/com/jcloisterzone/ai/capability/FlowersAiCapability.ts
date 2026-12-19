import type { AiCapability } from "./AiCapabilities.js";

/**
 * Flowers of Village Life (element `flowers`): every player has a flower colour; a scored feature
 * with flowers of that colour pays its owner 3 points a flower.
 *
 * easy   - no rating of its own: the bonus is seen when the feature is scored, not before.
 * medium, combo - not defined: fall down to easy.
 */
export const FlowersAiCapability: AiCapability = {
  id: "flowers",
  elements: ["flowers"],
  levels: { easy: {} },
};
