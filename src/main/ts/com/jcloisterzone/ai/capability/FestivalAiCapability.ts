import type { AiCapability } from "./AiCapabilities.js";

/**
 * The Festival (element `festival`, rule `festival-return`): a festival tile lets the player take
 * one own meeple (or only a follower) back instead of placing one.
 *
 * easy   - no rating of its own: taking a figure back is a move the search rates by the follower it
 *          frees and the feature it gives up.
 * medium, combo - not defined: fall down to easy.
 */
export const FestivalAiCapability: AiCapability = {
  id: "festival",
  elements: ["festival"],
  rules: ["festival-return"],
  levels: { easy: {} },
};
