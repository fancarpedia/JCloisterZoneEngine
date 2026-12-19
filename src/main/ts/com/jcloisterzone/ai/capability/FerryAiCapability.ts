import type { AiCapability } from "./AiCapabilities.js";

/**
 * Ferries (element `ferry`): a lake tile gets a ferry that joins two of its roads; a road
 * reaching a lake may move that ferry.
 *
 * easy   - no rating of its own: where the ferry goes decides which roads are one road, and the core
 *          rates the roads that result.
 * medium, combo - not defined: fall down to easy.
 */
export const FerryAiCapability: AiCapability = {
  id: "ferry",
  elements: ["ferry"],
  levels: { easy: {} },
};
