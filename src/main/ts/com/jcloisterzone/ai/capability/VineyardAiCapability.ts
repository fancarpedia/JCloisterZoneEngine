import type { AiCapability } from "./AiCapabilities.js";

/**
 * Vineyards of Hills & Sheep (element `vineyard`), with the rule `vineyards-for-garden`.
 *
 * A completed monastery scores 3 points more for every vineyard around it.
 *
 * level 1 - no rating of its own: the points of a monastery are read from the engine's own
 *           scoring, vineyards included.
 * Easy, Medium and Hard play level 1.
 */
export const VineyardAiCapability: AiCapability = {
  id: "vineyard",
  elements: ["vineyard"],
  rules: ["vineyards-for-garden"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
