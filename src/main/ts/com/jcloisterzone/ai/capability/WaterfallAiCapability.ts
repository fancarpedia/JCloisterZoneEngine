import type { AiCapability } from "./AiCapabilities.js";

/**
 * River flow (element `waterfall`).
 *
 * level 1 - no rating of its own: it only limits where a tile may go, and the AI picks among the placements the engine allows.
 * Easy, Medium and Hard play level 1.
 */
export const WaterfallAiCapability: AiCapability = {
  id: "waterfall",
  elements: ["waterfall"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
