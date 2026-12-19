import type { AiCapability } from "./AiCapabilities.js";

/**
 * The special monasteries (element `monastery`, rule `keep-monasteries`): a follower may stand in
 * one as an abbot and score its row and column at the end.
 *
 * easy   - no rating of its own: the monastery is rated like a monastery.
 * medium, combo - not defined: fall down to easy.
 */
export const MonasteriesAiCapability: AiCapability = {
  id: "monastery",
  elements: ["monastery"],
  rules: ["keep-monasteries"],
  levels: { easy: {} },
};
