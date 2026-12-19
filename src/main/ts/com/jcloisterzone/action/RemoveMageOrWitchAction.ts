import type { Set } from "../../../io/vavr/Set.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import type { NeutralFigure } from "../figure/neutral/NeutralFigure.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import { MoveNeutralFigureMessage } from "../io/message/MoveNeutralFigureMessage.js";

/** Offer to remove the mage or witch from the board (when neither can be moved). */
export class RemoveMageOrWitchAction extends AbstractPlayerAction<NeutralFigure<FeaturePointer>> {
  static readonly simpleName = "RemoveMageOrWitchAction";

  constructor(options: Set<NeutralFigure<FeaturePointer>>) {
    super(options);
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select().
  override select(figure: NeutralFigure<FeaturePointer>): ReplayableMessage {
    return new MoveNeutralFigureMessage(figure.getId(), null) as unknown as ReplayableMessage;
  }
}
