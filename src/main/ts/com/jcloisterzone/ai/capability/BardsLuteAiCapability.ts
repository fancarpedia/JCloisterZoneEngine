import type { AiCapability } from "./AiCapabilities.js";

/**
 * Bards of Carcassonne (element `bards-lute`, rule `bards-notes-stack`): a lute tile puts a note on
 * a feature; the note pays a point a tile when the feature is completed.
 *
 * easy   - no rating of its own: the note is part of the feature's points, and the core rates the
 *          feature by them. Where the note goes is a move of the search.
 * medium, combo - not defined: fall down to easy.
 */
export const BardsLuteAiCapability: AiCapability = {
  id: "bards-lute",
  elements: ["bards-lute"],
  rules: ["bards-notes-stack"],
  levels: { easy: {} },
};
