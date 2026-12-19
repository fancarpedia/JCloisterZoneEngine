import type { AiCapability } from "./AiCapabilities.js";

/**
 * The river (element `river`, a tile feature).
 *
 * level 1 - no rating of its own: river tiles are placed like any other tile.
 * Easy, Medium and Hard play level 1.
 */
export const RiverAiCapability: AiCapability = {
  id: "river",
  elements: ["river"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
