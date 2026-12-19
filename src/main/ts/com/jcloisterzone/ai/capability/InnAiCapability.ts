import type { AiCapability } from "./AiCapabilities.js";

/**
 * Inns (element `inn`).
 *
 * easy   - no rating of its own: the roads report their points with the inn themselves, completed and not.
 * medium, combo - not defined: fall down to easy.
 */
export const InnAiCapability: AiCapability = {
  id: "inn",
  elements: ["inn"],
  rules: ["inn-and-cathedral-final-scoring"],
  levels: { easy: {} },
};
