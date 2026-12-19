import type { Player } from "../../Player.js";
import { CapabilityRanking } from "../capability/CapabilityRanking.js";

/** The "Easy AI" ranking: every AiCapability of the game at the level it gives the easy player
 *  (level 1: the legacy heuristic, port of Java's `ai/player/LegacyRanking`; the ratings live
 *  in ai/capability/). */
export class EasyRanking extends CapabilityRanking {
  constructor(me: Player) {
    super(me, "easy");
  }
}
