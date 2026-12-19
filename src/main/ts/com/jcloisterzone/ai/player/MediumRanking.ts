import type { Player } from "../../Player.js";
import { CapabilityRanking } from "../capability/CapabilityRanking.js";
import { AiTuning } from "../capability/AiTuning.js";

/** The "Medium AI" ranking: every AiCapability of the game at its `medium` level, or at `easy`
 *  where it defines no medium (the ratings live in ai/capability/). */
export class MediumRanking extends CapabilityRanking {
  /** EXPERIMENT ONLY: ratings switched back to easy's (bench --medium-off). See AiTuning. */
  static off = AiTuning.off;
  /** The weights of the ratings (bench --medium-set name=value tries others). See AiTuning. */
  static tune = AiTuning.tune;

  constructor(me: Player) {
    super(me, "medium");
  }
}
