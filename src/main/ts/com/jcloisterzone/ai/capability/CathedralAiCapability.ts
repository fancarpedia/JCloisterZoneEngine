import type { AiCapability } from "./AiCapabilities.js";

/**
 * Cathedrals (element `cathedral`).
 *
 * level 1 - no rating of its own: the cities report their points with the cathedral themselves, completed and not.
 * Easy, Medium and Hard play level 1.
 */
export const CathedralAiCapability: AiCapability = {
  id: "cathedral",
  elements: ["cathedral"],
  rules: ["inn-and-cathedral-final-scoring"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
