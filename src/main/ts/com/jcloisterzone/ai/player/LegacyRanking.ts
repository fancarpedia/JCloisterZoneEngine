import type { Player } from "../../Player.js";
import { CapabilityRanking } from "../capability/CapabilityRanking.js";

/** The "Easy AI" ranking: every AiCapability of the game at its `easy` level (the legacy
 *  heuristic, port of Java's `ai/player/LegacyRanking`; the ratings live in ai/capability/). */
export class LegacyRanking extends CapabilityRanking {
  constructor(me: Player) {
    super(me, "easy");
  }
}
