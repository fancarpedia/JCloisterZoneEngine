import type { AiCapability } from "./AiCapabilities.js";

/**
 * Ferries (element `ferry`): a lake tile gets a ferry that joins two of its roads; a road
 * reaching a lake may move that ferry.
 *
 * level 1 - no rating of its own: where the ferry goes decides which roads are one road, and the core
 *           rates the roads that result.
 * Easy, Medium and Hard play level 1.
 */
export const FerryAiCapability: AiCapability = {
  id: "ferry",
  elements: ["ferry"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
