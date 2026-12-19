import type { AiCapability } from "./AiCapabilities.js";

/**
 * Besieged cities and the escape (elements `siege`, `escape`, rule `espace-variant`): a besieged
 * city scores less, a follower may escape from it to a neighbouring monastery.
 *
 * easy   - no rating of its own: the engine counts a besieged city with its lower points, the core
 *          rates it by them. The escape is a move of the search.
 * medium, combo - not defined: fall down to easy.
 */
export const SiegeAiCapability: AiCapability = {
  id: "siege",
  elements: ["siege", "escape"],
  rules: ["espace-variant"],
  levels: { easy: {} },
};
