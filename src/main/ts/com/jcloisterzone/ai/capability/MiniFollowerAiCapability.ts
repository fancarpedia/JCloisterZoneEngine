import type { AiCapability } from "./AiCapabilities.js";

/**
 * Mini meeples (element `mini-follower`): a tile laid into a hole awards a follower of half
 * strength.
 *
 * easy   - no rating of its own: the core counts a Mini in the supply and on features with its half
 *          strength.
 * medium, combo - not defined: fall down to easy.
 */
export const MiniFollowerAiCapability: AiCapability = {
  id: "mini-follower",
  elements: ["mini-follower"],
  levels: { easy: {} },
};
