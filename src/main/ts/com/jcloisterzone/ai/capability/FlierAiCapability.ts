import type { AiCapability } from "./AiCapabilities.js";

/**
 * The Flying Machines (element `flier`): a follower flies one to three tiles in the direction of
 * the machine, by the die.
 *
 * easy   - no rating of its own: the flight is a die roll, the search ends its plan there and goes
 *          on from where the follower really landed.
 * medium, combo - not defined: fall down to easy.
 */
export const FlierAiCapability: AiCapability = {
  id: "flier",
  elements: ["flier"],
  levels: { easy: {} },
};
