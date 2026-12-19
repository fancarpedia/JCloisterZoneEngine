import type { AiCapability } from "./AiCapabilities.js";

/**
 * The Festival (element `festival`, rule `festival-return`): a festival tile lets the player take
 * one own meeple (or only a follower) back instead of placing one.
 *
 * level 1 - no rating of its own: taking a figure back is a move the search rates by the follower it
 *           frees and the feature it gives up.
 * Easy, Medium and Hard play level 1.
 */
export const FestivalAiCapability: AiCapability = {
  id: "festival",
  elements: ["festival"],
  rules: ["festival-return"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
