import type { AiCapability } from "./AiCapabilities.js";

/**
 * Gamblers' Luck (element `gamblersluck`, rule `gamblers-luck-mayor-table`).
 *
 * easy   - no rating of its own: the engine's scoring of the city covers it.
 * medium, combo - not defined: fall down to easy.
 */
export const GamblersLuckAiCapability: AiCapability = {
  id: "gamblersluck",
  elements: ["gamblersluck"],
  rules: ["gamblers-luck-mayor-table"],
  levels: { easy: {} },
};
