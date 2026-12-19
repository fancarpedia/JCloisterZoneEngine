import type { AiCapability } from "./AiCapabilities.js";

/**
 * Inns (element `inn`).
 *
 * level 1 - no rating of its own: the roads report their points with the inn themselves, completed and not.
 * Easy, Medium and Hard play level 1.
 */
export const InnAiCapability: AiCapability = {
  id: "inn",
  elements: ["inn"],
  rules: ["inn-and-cathedral-final-scoring"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
