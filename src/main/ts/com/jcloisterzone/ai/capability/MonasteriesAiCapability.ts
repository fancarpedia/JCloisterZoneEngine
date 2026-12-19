import type { AiCapability } from "./AiCapabilities.js";

/**
 * The special monasteries (element `monastery`, rule `keep-monasteries`): a follower may stand in
 * one as an abbot and score its row and column at the end.
 *
 * level 1 - no rating of its own: the monastery is rated like a monastery.
 * Easy, Medium and Hard play level 1.
 */
export const MonasteriesAiCapability: AiCapability = {
  id: "monastery",
  elements: ["monastery"],
  rules: ["keep-monasteries"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
