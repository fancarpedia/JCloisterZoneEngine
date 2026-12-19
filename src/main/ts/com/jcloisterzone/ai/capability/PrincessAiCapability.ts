import type { AiCapability } from "./AiCapabilities.js";

/**
 * The princess of The Princess & the Dragon (element `princess`), with both values of the rule
 * `princess-action` (may or must).
 *
 * A city tile with the princess lets (or makes) the player send a follower home from that city
 * in place of placing one.
 *
 * level 1 - no rating of its own: the engine offers the followers that can be sent home, and
 *           the search rates the city without each of them - so the AI removes the opponent's
 *           follower that holds the city, and its own only when it must.
 * Easy, Medium and Hard play level 1.
 */
export const PrincessAiCapability: AiCapability = {
  id: "princess",
  elements: ["princess"],
  rules: ["princess-action"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
