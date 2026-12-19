import type { AiCapability } from "./AiCapabilities.js";

/**
 * Darmstadt churches (element `church`, a tile feature).
 *
 * easy   - no rating of its own: the bonus is seen when it is scored.
 * medium, combo - not defined: fall down to easy.
 */
export const ChurchAiCapability: AiCapability = {
  id: "church",
  elements: ["church"],
  levels: { easy: {} },
};
