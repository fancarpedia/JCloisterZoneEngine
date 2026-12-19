import type { AiCapability } from "./AiCapabilities.js";

/**
 * The abbot (element `abbot`): a follower for monasteries and gardens that may leave early and
 * score what its feature has so far.
 *
 * level 1 - no rating of its own: the abbot is a follower like any other, and taking it back is a move
 *           the search rates by the points it pays and the follower it frees.
 * Easy, Medium and Hard play level 1.
 */
export const AbbotAiCapability: AiCapability = {
  id: "abbot",
  elements: ["abbot"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
