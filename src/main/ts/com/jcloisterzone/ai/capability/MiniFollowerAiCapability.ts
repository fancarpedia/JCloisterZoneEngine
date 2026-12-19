import type { AiCapability } from "./AiCapabilities.js";

/**
 * Mini meeples (element `mini-follower`): a tile laid into a hole awards a follower of half
 * strength.
 *
 * level 1 - no rating of its own: the core counts a Mini in the supply and on features with its half
 *           strength.
 * Easy, Medium and Hard play level 1.
 */
export const MiniFollowerAiCapability: AiCapability = {
  id: "mini-follower",
  elements: ["mini-follower"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
