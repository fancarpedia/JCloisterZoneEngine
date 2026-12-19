import type { AiCapability } from "./AiCapabilities.js";

/**
 * Pig herds (element `pig-herd`).
 *
 * level 1 - no rating of its own: the fields report their points with the herd themselves.
 * Easy, Medium and Hard play level 1.
 */
export const PigHerdAiCapability: AiCapability = {
  id: "pig-herd",
  elements: ["pig-herd"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
