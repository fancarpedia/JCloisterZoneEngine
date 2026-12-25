import type { AiCapability } from "./AiCapabilities.js";

/**
 * The pig (element `pig`).
 *
 * level 1 - no rating of its own: the fields report their points with the pig themselves.
 * Tried and dropped (round 27): the pig kept in the supply for the last turns. Medium places it
 *           after about 16 of 96 tiles. Judgement against level 1, 400 games each: the last 8
 *           turns 51.9 % and 48.1 % on two seed sets, 4 turns 50.4 %, 2 turns 50.4 %, a value
 *           fading over 20 turns 51.9 % and 46.4 %. The pig then earned 5.2 points instead of 3.6
 *           (24 games), but the points were lost elsewhere. Its field chosen by the cities it can
 *           still gain: 51.2 %.
 * Easy, Medium and Hard play level 1.
 */
export const PigAiCapability: AiCapability = {
  id: "pig",
  elements: ["pig"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
