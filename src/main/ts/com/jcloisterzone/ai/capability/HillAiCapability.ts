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
 * level 2 - the tie a hill breaks is seen: who owns a feature is asked from the engine's scoring,
 *           so a tied city with one follower on a hill counts for that follower's owner alone.
 *           The AI goes for a hill place in a shared feature and does not count on a share
 *           the opponent's hill takes away.
 * Easy plays level 1, Medium and Hard play level 2.
 */
export const HillAiCapability: AiCapability = {
  id: "hill",
  elements: ["hill"],
  rules: ["hill-tiebreaker"],
  levels: {
    1: {},
    2: {
      prepare(ctx) {
        ctx.ownersByScoring = true;
      },
    },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
