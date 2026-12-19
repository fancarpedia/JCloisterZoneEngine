import type { AiCapability } from "./AiCapabilities.js";

/**
 * The pig (element `pig`).
 *
 * level 1 - no rating of its own: the fields report their points with the pig themselves.
 * Easy, Medium and Hard play level 1.
 */
export const PigAiCapability: AiCapability = {
  id: "pig",
  elements: ["pig"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
