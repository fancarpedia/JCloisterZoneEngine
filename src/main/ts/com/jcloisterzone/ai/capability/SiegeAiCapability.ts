import type { AiCapability } from "./AiCapabilities.js";

/**
 * Besieged cities and the escape (elements `siege`, `escape`, rule `espace-variant`): a besieged
 * city scores less, a follower may escape from it to a neighbouring monastery.
 *
 * level 1 - no rating of its own: the engine counts a besieged city with its lower points, the core
 *           rates it by them. The escape is a move of the search.
 * Easy, Medium and Hard play level 1.
 */
export const SiegeAiCapability: AiCapability = {
  id: "siege",
  elements: ["siege", "escape"],
  rules: ["espace-variant"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
