import type { AiCapability } from "./AiCapabilities.js";

/**
 * Shrines and the monastery challenge (element `shrine`).
 *
 * level 1 - no rating of its own: a shrine is rated like a monastery; the challenge is not seen.
 * Easy, Medium and Hard play level 1.
 */
export const ShrineAiCapability: AiCapability = {
  id: "shrine",
  elements: ["shrine"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
