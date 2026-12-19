import type { AiCapability } from "./AiCapabilities.js";

/**
 * Watchtowers (element `watchtower`): a follower on a watchtower tile gets a bonus for what lies
 * around the tower when its feature is scored.
 *
 * easy   - no rating of its own: the bonus is seen when the feature is scored, not before.
 * medium, combo - not defined: fall down to easy.
 */
export const WatchtowerAiCapability: AiCapability = {
  id: "watchtower",
  elements: ["watchtower"],
  levels: { easy: {} },
};
