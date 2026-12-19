import type { Set } from "../../../io/vavr/Set.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";
import type { SelectFeatureAction } from "./SelectFeatureAction.js";
import { FerriesCapability } from "../game/capability/FerriesCapability.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import { PlaceTokenMessage } from "../io/message/PlaceTokenMessage.js";

/** Offer to place/move a ferry on one of the candidate road-end pairs (lake ferries). */
export class FerriesAction extends AbstractPlayerAction<FeaturePointer> implements SelectFeatureAction {
  static readonly simpleName = "FerriesAction";

  constructor(options: Set<FeaturePointer>) {
    super(options);
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select().
  override select(fp: FeaturePointer): ReplayableMessage {
    return new PlaceTokenMessage(FerriesCapability.FerryToken.FERRY, fp) as unknown as ReplayableMessage;
  }
}
