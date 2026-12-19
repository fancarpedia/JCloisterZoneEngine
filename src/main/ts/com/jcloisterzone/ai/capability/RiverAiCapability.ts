import type { AiCapability } from "./AiCapabilities.js";

/**
 * The river (element `river`, a tile feature).
 *
 * easy   - no rating of its own: river tiles are placed like any other tile.
 * medium, combo - not defined: fall down to easy.
 */
export const RiverAiCapability: AiCapability = {
  id: "river",
  elements: ["river"],
  levels: { easy: {} },
};
