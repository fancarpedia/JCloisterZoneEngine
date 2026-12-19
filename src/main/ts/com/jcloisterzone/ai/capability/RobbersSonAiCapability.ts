import type { AiCapability } from "./AiCapabilities.js";

/**
 * The Robber's Son (element `robbers-son`, rule `robbers-son-action`): a road tile with the icon
 * removes a follower from the road instead of placing one.
 *
 * level 1 - no rating of its own: which follower leaves is a move of the search, rated by what the
 *           road is worth to whom afterwards.
 * Easy, Medium and Hard play level 1.
 */
export const RobbersSonAiCapability: AiCapability = {
  id: "robbers-son",
  elements: ["robbers-son"],
  rules: ["robbers-son-action"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
