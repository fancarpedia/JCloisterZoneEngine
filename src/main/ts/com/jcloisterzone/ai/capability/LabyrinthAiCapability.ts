import type { AiCapability } from "./AiCapabilities.js";

/**
 * The labyrinth (element `labyrinth`, a tile feature).
 *
 * easy   - no rating of its own: the road through it is rated like any road.
 * medium, combo - not defined: fall down to easy.
 */
export const LabyrinthAiCapability: AiCapability = {
  id: "labyrinth",
  elements: ["labyrinth"],
  rules: ["labyrinth-variant"],
  levels: { easy: {} },
};
