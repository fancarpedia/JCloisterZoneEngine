import type { AiCapability } from "./AiCapabilities.js";

/**
 * The pig (element `pig`).
 *
 * easy   - no rating of its own: the fields report their points with the pig themselves.
 * medium, combo - not defined: fall down to easy.
 */
export const PigAiCapability: AiCapability = {
  id: "pig",
  elements: ["pig"],
  levels: { easy: {} },
};
