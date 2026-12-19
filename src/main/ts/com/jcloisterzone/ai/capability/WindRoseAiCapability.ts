import type { AiCapability } from "./AiCapabilities.js";

/**
 * Wind roses (element `wind-rose`, a tile feature).
 *
 * level 1 - no rating of its own: the points for a tile in its quarter are seen as scored points.
 * Easy, Medium and Hard play level 1.
 */
export const WindRoseAiCapability: AiCapability = {
  id: "wind-rose",
  elements: ["wind-rose"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
