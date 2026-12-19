import type { AiCapability } from "./AiCapabilities.js";

/**
 * Meteorites (element `meteorite`, rule `meteorite-impact`): a crater tile rolls a die and knocks
 * every figure off the tiles in the blast.
 *
 * level 1 - no rating of its own: the blast is a die roll, the search ends its plan there and goes on
 *           from what really happened.
 * Easy, Medium and Hard play level 1.
 */
export const MeteoriteAiCapability: AiCapability = {
  id: "meteorite",
  elements: ["meteorite"],
  rules: ["meteorite-impact"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
