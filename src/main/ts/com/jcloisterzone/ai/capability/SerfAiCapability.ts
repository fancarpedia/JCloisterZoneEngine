import { SerfCapability } from "../../game/capability/SerfCapability.js";
import type { AiCapability } from "./AiCapabilities.js";
import { AiTuning } from "./AiTuning.js";
import { finalScoringTerm } from "./FinalScoringAi.js";

/**
 * The Serf of Cleric and Serf (element `serf`, rule `serf-variant`): the tile goes to the best barn,
 * or without barns to the largest farm.
 *
 * level 1 - one rating: the Serf is worth what the final scoring pays for it now, less while the game
 *           is young.
 * Easy, Medium and Hard play level 1.
 */

AiTuning.define({
  serfKeep: 0.6, // weight of these points early in the game: the Serf can still change hands
});

export const SerfAiCapability: AiCapability = {
  id: "serf",
  elements: ["serf"],
  rules: ["serf-variant"],
  levels: {
    1: { terms: [finalScoringTerm(270, "serf", SerfCapability as never, "serf", "serfKeep")] },
  },
  players: { easy: 1, medium: 1, hard: 1 },
};
