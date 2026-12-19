import type { AiCapability } from "./AiCapabilities.js";

/**
 * Vineyards of Hills & Sheep (element `vineyard`), with the rule `vineyards-for-garden`.
 *
 * A completed monastery scores 3 points more for every vineyard around it.
 *
 * easy   - no rating of its own: the points of a monastery are read from the engine's own
 *          scoring, vineyards included.
 * medium, combo - not defined: fall down to easy.
 */
export const VineyardAiCapability: AiCapability = {
  id: "vineyard",
  elements: ["vineyard"],
  rules: ["vineyards-for-garden"],
  levels: { easy: {} },
};
