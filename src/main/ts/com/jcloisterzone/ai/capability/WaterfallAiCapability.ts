import type { AiCapability } from "./AiCapabilities.js";

/**
 * River flow (element `waterfall`).
 *
 * easy   - no rating of its own: it only limits where a tile may go, and the AI picks among the placements the engine allows.
 * medium, combo - not defined: fall down to easy.
 */
export const WaterfallAiCapability: AiCapability = {
  id: "waterfall",
  elements: ["waterfall"],
  levels: { easy: {} },
};
