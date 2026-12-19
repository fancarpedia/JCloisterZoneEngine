import type { AiCapability } from "./AiCapabilities.js";

/**
 * The Courier (element `courier`): a neutral figure that walks to a follower in its row or column
 * and scores that follower's completed neighbours.
 *
 * easy   - no rating of its own: the points it brings are on the track when the search looks.
 * medium, combo - not defined: fall down to easy.
 */
export const CourierAiCapability: AiCapability = {
  id: "courier",
  elements: ["courier"],
  levels: { easy: {} },
};
