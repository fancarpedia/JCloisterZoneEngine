import { BiggestFeatureAward } from "../../game/BiggestFeatureAward.js";
import type { AiCapability } from "./AiCapabilities.js";
import { rateAward } from "./KingAiCapability.js";

/**
 * The Robber of King & Robber (element `robber`): the token goes to whoever completes the
 * longest road so far. Like the King (KingAiCapability), for roads, in every value of the rule
 * `king-and-robber-scoring`.
 *
 * easy   - one rating: the token is worth what it would pay at the end, less while the game is
 *          young.
 * medium, combo - not defined: fall down to easy.
 */
export const RobberAiCapability: AiCapability = {
  id: "robber",
  elements: ["robber"],
  rules: ["king-and-robber-scoring"],
  levels: {
    easy: { terms: [{ order: 140, name: "robber", rate: (ctx) => rateAward(ctx, BiggestFeatureAward.ROBBER) }] },
  },
};
