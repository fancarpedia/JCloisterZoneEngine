import type { AiCapability } from "./AiCapabilities.js";

/**
 * Fish huts (element `fishhut`): a follower in a hut scores the lake it stands at.
 *
 * easy   - no rating of its own: the hut is rated by the points the engine counts for it.
 * medium, combo - not defined: fall down to easy.
 */
export const FishHutAiCapability: AiCapability = {
  id: "fishhut",
  elements: ["fishhut"],
  levels: { easy: {} },
};
