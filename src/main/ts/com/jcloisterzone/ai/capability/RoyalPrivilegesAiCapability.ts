import type { AiCapability } from "./AiCapabilities.js";

/**
 * Royal Privileges (element `royal-privileges`, rule `royal-privileges-redeal`): privilege tokens
 * taken from the scoring board and laid face down next to the tiles.
 *
 * level 1 - no rating of its own: where a token goes is a move of the search, rated by the points it
 *           pays at once.
 * Easy, Medium and Hard play level 1.
 */
export const RoyalPrivilegesAiCapability: AiCapability = {
  id: "royal-privileges",
  elements: ["royal-privileges"],
  rules: ["royal-privileges-redeal"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
