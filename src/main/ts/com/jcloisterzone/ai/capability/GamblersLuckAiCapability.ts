import type { AiCapability } from "./AiCapabilities.js";

/**
 * Gamblers' Luck (element `gamblersluck`, rule `gamblers-luck-mayor-table`).
 *
 * level 1 - no rating of its own: the engine's scoring of the city covers it.
 * Easy, Medium and Hard play level 1.
 */
export const GamblersLuckAiCapability: AiCapability = {
  id: "gamblersluck",
  elements: ["gamblersluck"],
  rules: ["gamblers-luck-mayor-table"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
