import type { AiCapability } from "./AiCapabilities.js";

/**
 * The wagon of Abbey & Mayor (element `wagon`), in both editions of its move (rule
 * `wagon-move`):
 *  - C1: to an unoccupied, unfinished feature directly connected to the scored one;
 *  - C2 (the default): to an unoccupied, unfinished feature on the same or an adjacent tile
 *    (diagonals too).
 * Which features these are is the engine's business: after scoring it offers the wagon's owner
 * the legal targets, and the AI's search rates each of them against taking the wagon back. So
 * the same code plays both editions.
 *
 * level 1 - no rating of its own: the wagon is a follower of power 1 for the core (not placed on
 *           fields - the engine does not offer it), and its move is rated as a placement.
 * Easy, Medium and Hard play level 1.
 */
export const WagonAiCapability: AiCapability = {
  id: "wagon",
  elements: ["wagon"],
  rules: ["wagon-move"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
