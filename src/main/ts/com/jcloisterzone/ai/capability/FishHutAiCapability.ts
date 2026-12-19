import type { AiCapability } from "./AiCapabilities.js";

/**
 * Fish huts (element `fishhut`): a follower in a hut scores the lake it stands at.
 *
 * level 1 - no rating of its own: the hut is rated by the points the engine counts for it.
 * Easy, Medium and Hard play level 1.
 */
export const FishHutAiCapability: AiCapability = {
  id: "fishhut",
  elements: ["fishhut"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
