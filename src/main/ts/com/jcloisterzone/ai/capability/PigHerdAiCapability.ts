import type { AiCapability } from "./AiCapabilities.js";

/**
 * Pig herds (element `pig-herd`).
 *
 * easy   - no rating of its own: the fields report their points with the herd themselves.
 * medium, combo - not defined: fall down to easy.
 */
export const PigHerdAiCapability: AiCapability = {
  id: "pig-herd",
  elements: ["pig-herd"],
  levels: { easy: {} },
};
