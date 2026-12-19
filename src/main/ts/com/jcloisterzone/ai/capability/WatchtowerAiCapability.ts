import type { AiCapability } from "./AiCapabilities.js";

/**
 * Watchtowers (element `watchtower`): a follower on a watchtower tile gets a bonus for what lies
 * around the tower when its feature is scored.
 *
 * level 1 - no rating of its own: the bonus is seen when the feature is scored, not before.
 * Easy, Medium and Hard play level 1.
 */
export const WatchtowerAiCapability: AiCapability = {
  id: "watchtower",
  elements: ["watchtower"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
