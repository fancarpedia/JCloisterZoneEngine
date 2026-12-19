import type { AiCapability } from "./AiCapabilities.js";

/**
 * The big follower (element `big-follower`).
 *
 * easy   - no rating of its own: the core counts its power of 2 through the features and values it in the supply.
 * medium, combo - not defined: fall down to easy.
 */
export const BigFollowerAiCapability: AiCapability = {
  id: "big-follower",
  elements: ["big-follower"],
  levels: { easy: {} },
};
