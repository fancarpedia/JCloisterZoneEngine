import type { AiCapability } from "./AiCapabilities.js";

/**
 * Fishermen (element `fishermen`): followers may be placed on rivers.
 *
 * easy   - no rating of its own: a river is scored by the engine like any feature.
 * medium, combo - not defined: fall down to easy.
 */
export const FishermenAiCapability: AiCapability = {
  id: "fishermen",
  elements: ["fishermen"],
  levels: { easy: {} },
};
