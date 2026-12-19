import type { AiCapability } from "./AiCapabilities.js";

/**
 * The abbot (element `abbot`): a follower for monasteries and gardens that may leave early and
 * score what its feature has so far.
 *
 * easy   - no rating of its own: the abbot is a follower like any other, and taking it back is a move
 *          the search rates by the points it pays and the follower it frees.
 * medium, combo - not defined: fall down to easy.
 */
export const AbbotAiCapability: AiCapability = {
  id: "abbot",
  elements: ["abbot"],
  levels: { easy: {} },
};
