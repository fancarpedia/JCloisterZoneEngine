import type { AiCapability } from "./AiCapabilities.js";

/**
 * The mayor of Abbey & Mayor (element `mayor`).
 *
 * level 1 - no rating of its own: the mayor goes to cities only (the engine offers nothing else),
 *           its power is the number of pennants of the city, and the core reads the powers of
 *           every feature from the engine - so a mayor in a city without a pennant owns nothing
 *           and is not placed there, and one in a city with many pennants wins it.
 * Easy, Medium and Hard play level 1.
 */
export const MayorAiCapability: AiCapability = {
  id: "mayor",
  elements: ["mayor"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
