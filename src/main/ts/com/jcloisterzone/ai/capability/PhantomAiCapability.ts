import type { AiCapability } from "./AiCapabilities.js";

/**
 * The phantom (element `phantom`): a second follower placed after the first in the same turn.
 *
 * level 1 - no rating of its own: the phantom is a follower, its placement is one more step of the
 *           turn the search already plans.
 * Easy, Medium and Hard play level 1.
 */
export const PhantomAiCapability: AiCapability = {
  id: "phantom",
  elements: ["phantom"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
