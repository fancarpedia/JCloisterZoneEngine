import type { AiCapability } from "./AiCapabilities.js";

/**
 * La Porxada (element `la-porxada`): its city tile lets the player swap followers with another
 * player, or take a token that scores the city as completed at the end.
 *
 * level 1 - no rating of its own: the option, the swap, the answer and the follower to give are moves
 *           of the search (AiPlayer lists them).
 * Easy, Medium and Hard play level 1.
 */
export const LaPorxadaAiCapability: AiCapability = {
  id: "la-porxada",
  elements: ["la-porxada"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
