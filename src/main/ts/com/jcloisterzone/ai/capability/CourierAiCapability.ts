import type { AiCapability } from "./AiCapabilities.js";

/**
 * The Courier (element `courier`): a neutral figure that walks to a follower in its row or column
 * and scores that follower's completed neighbours.
 *
 * level 1 - no rating of its own: the points it brings are on the track when the search looks.
 * Easy, Medium and Hard play level 1.
 */
export const CourierAiCapability: AiCapability = {
  id: "courier",
  elements: ["courier"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
