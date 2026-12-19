import type { AiCapability } from "./AiCapabilities.js";

/**
 * Meteorites (element `meteorite`, rule `meteorite-impact`): a crater tile rolls a die and knocks
 * every figure off the tiles in the blast.
 *
 * easy   - no rating of its own: the blast is a die roll, the search ends its plan there and goes on
 *          from what really happened.
 * medium, combo - not defined: fall down to easy.
 */
export const MeteoriteAiCapability: AiCapability = {
  id: "meteorite",
  elements: ["meteorite"],
  rules: ["meteorite-impact"],
  levels: { easy: {} },
};
