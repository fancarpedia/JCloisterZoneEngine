import type { AiCapability } from "./AiCapabilities.js";

/**
 * Wind roses (element `wind-rose`, a tile feature).
 *
 * easy   - no rating of its own: the points for a tile in its quarter are seen as scored points.
 * medium, combo - not defined: fall down to easy.
 */
export const WindRoseAiCapability: AiCapability = {
  id: "wind-rose",
  elements: ["wind-rose"],
  levels: { easy: {} },
};
