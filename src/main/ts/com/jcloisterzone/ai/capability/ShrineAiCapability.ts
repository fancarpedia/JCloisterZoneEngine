import type { AiCapability } from "./AiCapabilities.js";

/**
 * Shrines and the monastery challenge (element `shrine`).
 *
 * easy   - no rating of its own: a shrine is rated like a monastery; the challenge is not seen.
 * medium, combo - not defined: fall down to easy.
 */
export const ShrineAiCapability: AiCapability = {
  id: "shrine",
  elements: ["shrine"],
  levels: { easy: {} },
};
