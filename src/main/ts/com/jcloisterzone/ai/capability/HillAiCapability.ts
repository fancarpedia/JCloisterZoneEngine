import type { AiCapability } from "./AiCapabilities.js";

/**
 * Hills of Hills & Sheep (element `hill`), with both values of the rule `hill-tiebreaker`.
 *
 * A hill tile hides another tile under it and breaks ties: a follower on a hill wins a tied
 * feature.
 *
 * level 1 - no rating of its own. The points the AI expects from a feature are counted by the
 *           powers of the followers on it, so a tie a hill would break is still rated as shared:
 *           the AI plays hills legally, but does not go for the tie on purpose.
 * Easy, Medium and Hard play level 1.
 */
export const HillAiCapability: AiCapability = {
  id: "hill",
  elements: ["hill"],
  rules: ["hill-tiebreaker"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
