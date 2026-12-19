import type { AiCapability } from "./AiCapabilities.js";

/**
 * Wells (element `well`).
 *
 * level 1 - no rating of its own: the roads report their points with the wells themselves.
 * Easy, Medium and Hard play level 1.
 */
export const WellAiCapability: AiCapability = {
  id: "well",
  elements: ["well"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
