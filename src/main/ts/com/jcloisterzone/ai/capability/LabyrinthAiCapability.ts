import type { AiCapability } from "./AiCapabilities.js";

/**
 * The labyrinth (element `labyrinth`, a tile feature).
 *
 * level 1 - no rating of its own: the road through it is rated like any road.
 * Easy, Medium and Hard play level 1.
 */
export const LabyrinthAiCapability: AiCapability = {
  id: "labyrinth",
  elements: ["labyrinth"],
  rules: ["labyrinth-variant"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
