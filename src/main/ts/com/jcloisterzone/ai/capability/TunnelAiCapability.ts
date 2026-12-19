import type { AiCapability } from "./AiCapabilities.js";

/**
 * Tunnel tokens (element `tunnel`): two tunnel ends with tokens of the same player and colour
 * are one road. Rules `tunnelize-other-expansions`, `more-tunnel-tokens`.
 *
 * level 1 - no rating of its own: a token joins roads, and the core rates the road that results.
 * Easy, Medium and Hard play level 1.
 */
export const TunnelAiCapability: AiCapability = {
  id: "tunnel",
  elements: ["tunnel"],
  rules: ["tunnelize-other-expansions", "more-tunnel-tokens"],
  levels: { 1: {} },
  players: { easy: 1, medium: 1, hard: 1 },
};
