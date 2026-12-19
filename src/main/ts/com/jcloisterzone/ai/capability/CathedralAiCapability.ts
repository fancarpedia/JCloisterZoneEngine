import type { AiCapability } from "./AiCapabilities.js";

/**
 * Cathedrals (element `cathedral`).
 *
 * easy   - no rating of its own: the cities report their points with the cathedral themselves, completed and not.
 * medium, combo - not defined: fall down to easy.
 */
export const CathedralAiCapability: AiCapability = {
  id: "cathedral",
  elements: ["cathedral"],
  rules: ["inn-and-cathedral-final-scoring"],
  levels: { easy: {} },
};
