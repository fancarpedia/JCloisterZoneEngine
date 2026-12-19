import type { AiCapability } from "./AiCapabilities.js";

/**
 * Crop circles (element `corn-circle`): every player adds a follower to one of the same kind, or
 * every player takes one back.
 *
 * easy   - no rating of its own: the choice and each follower are moves of the search.
 * medium, combo - not defined: fall down to easy.
 */
export const CornCircleAiCapability: AiCapability = {
  id: "corn-circle",
  elements: ["corn-circle"],
  levels: { easy: {} },
};
