import type { AiCapability } from "./AiCapabilities.js";

/**
 * La Porxada (element `la-porxada`): its city tile lets the player swap followers with another
 * player, or take a token that scores the city as completed at the end.
 *
 * easy   - no rating of its own: the option, the swap, the answer and the follower to give are moves
 *          of the search (AiPlayer lists them).
 * medium, combo - not defined: fall down to easy.
 */
export const LaPorxadaAiCapability: AiCapability = {
  id: "la-porxada",
  elements: ["la-porxada"],
  levels: { easy: {} },
};
