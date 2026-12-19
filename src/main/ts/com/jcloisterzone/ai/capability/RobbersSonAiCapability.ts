import type { AiCapability } from "./AiCapabilities.js";

/**
 * The Robber's Son (element `robbers-son`, rule `robbers-son-action`): a road tile with the icon
 * removes a follower from the road instead of placing one.
 *
 * easy   - no rating of its own: which follower leaves is a move of the search, rated by what the
 *          road is worth to whom afterwards.
 * medium, combo - not defined: fall down to easy.
 */
export const RobbersSonAiCapability: AiCapability = {
  id: "robbers-son",
  elements: ["robbers-son"],
  rules: ["robbers-son-action"],
  levels: { easy: {} },
};
