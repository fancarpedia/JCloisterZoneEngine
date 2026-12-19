import type { AiCapability } from "./AiCapabilities.js";

/**
 * Crop circles (element `corn-circle`): every player adds a follower to one of the same kind, or
 * every player takes one back.
 *
 * level 1 - no rating of its own: the choice and each follower are moves of the search.
 * Easy, Medium and Hard play level 1.
 */
export const CornCircleAiCapability: AiCapability = {
  id: "corn-circle",
  elements: ["corn-circle"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
