import type { AiCapability } from "./AiCapabilities.js";

/**
 * The phantom (element `phantom`): a second follower placed after the first in the same turn.
 *
 * easy   - no rating of its own: the phantom is a follower, its placement is one more step of the
 *          turn the search already plans.
 * medium, combo - not defined: fall down to easy.
 */
export const PhantomAiCapability: AiCapability = {
  id: "phantom",
  elements: ["phantom"],
  levels: { easy: {} },
};
