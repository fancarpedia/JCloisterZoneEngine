import type { AiCapability } from "./AiCapabilities.js";

/**
 * Family Feud (element `families`): cities of two different families may not be joined.
 *
 * level 1 - no rating of its own: the engine does not offer the forbidden placements.
 * Tried and dropped (round 11): a level 2 that counted, for the odds of a free place, only the
 *           tiles left that may lie there (no city joining two families). It lowered the odds
 *           in 95 % of rated positions, but Easy 50.5 % and Medium 50.2 % of 400 games against
 *           level 1, and the unfinished cities stayed the same (35 points a game for every
 *           player): in Family Feud most cities stay open by the rule itself, whatever the AI does.
 * Easy, Medium and Hard play level 1.
 */
export const FamiliesAiCapability: AiCapability = {
  id: "families",
  elements: ["families"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
