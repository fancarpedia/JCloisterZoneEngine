import type { AiCapability } from "./AiCapabilities.js";

/**
 * Tunnel tokens (element `tunnel`): two tunnel ends with tokens of the same player and colour
 * are one road. Rules `tunnelize-other-expansions`, `more-tunnel-tokens`.
 *
 * easy   - no rating of its own: a token joins roads, and the core rates the road that results.
 * medium, combo - not defined: fall down to easy.
 */
export const TunnelAiCapability: AiCapability = {
  id: "tunnel",
  elements: ["tunnel"],
  rules: ["tunnelize-other-expansions", "more-tunnel-tokens"],
  levels: { easy: {} },
};
