import type { AiCapability } from "./AiCapabilities.js";

/**
 * The big follower (element `big-follower`).
 *
 * level 1 - no rating of its own: the core counts its power of 2 through the features and values it in the supply.
 * Easy, Medium and Hard play level 1.
 */
export const BigFollowerAiCapability: AiCapability = {
  id: "big-follower",
  elements: ["big-follower"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
