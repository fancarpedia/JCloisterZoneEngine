import type { AiCapability } from "./AiCapabilities.js";

/**
 * Wells (element `well`).
 *
 * easy   - no rating of its own: the roads report their points with the wells themselves.
 * medium, combo - not defined: fall down to easy.
 */
export const WellAiCapability: AiCapability = {
  id: "well",
  elements: ["well"],
  levels: { easy: {} },
};
