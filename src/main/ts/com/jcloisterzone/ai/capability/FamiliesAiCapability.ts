import type { AiCapability } from "./AiCapabilities.js";

/**
 * Family Feud (element `families`): cities of two different families may not be joined.
 *
 * easy   - no rating of its own: the engine does not offer the forbidden placements.
 * medium, combo - not defined: fall down to easy.
 */
export const FamiliesAiCapability: AiCapability = {
  id: "families",
  elements: ["families"],
  levels: { easy: {} },
};
