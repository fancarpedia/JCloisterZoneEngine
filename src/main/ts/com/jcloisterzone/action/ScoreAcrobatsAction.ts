import type { Set } from "../../../io/vavr/Set.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";
import type { SelectFeatureAction } from "./SelectFeatureAction.js";
import { ScoreAcrobatsMessage } from "../io/message/ScoreAcrobatsMessage.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";

/** Offer to score a full (3-meeple) acrobats space (Under the Big Top). */
export class ScoreAcrobatsAction extends AbstractPlayerAction<FeaturePointer> implements SelectFeatureAction {
  static readonly simpleName = "ScoreAcrobatsAction";

  constructor(options: Set<FeaturePointer>) {
    super(options);
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select().
  override select(fp: FeaturePointer): ReplayableMessage {
    return new ScoreAcrobatsMessage(fp) as unknown as ReplayableMessage;
  }
}
