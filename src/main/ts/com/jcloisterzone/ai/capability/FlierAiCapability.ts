import type { AiCapability } from "./AiCapabilities.js";

/**
 * The Flying Machines (element `flier`): a follower flies one to three tiles in the direction of
 * the machine, by the die.
 *
 * level 1 - no rating of its own: the flight is a die roll, the search ends its plan there and goes
 *           on from where the follower really landed.
 * Easy, Medium and Hard play level 1.
 */
export const FlierAiCapability: AiCapability = {
  id: "flier",
  elements: ["flier"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
