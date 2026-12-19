import type { Set } from "../../../io/vavr/Set.js";
import type { MeeplePointer } from "../board/pointer/MeeplePointer.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";
import { MoveNeutralFigureMessage } from "../io/message/MoveNeutralFigureMessage.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";

/** Move the fairy next to one of the player's followers (standard fairy rule). */
export class FairyNextToAction extends AbstractPlayerAction<MeeplePointer> {
  static readonly simpleName = "FairyNextToAction";

  constructor(
    private readonly figureId: string,
    options: Set<MeeplePointer>,
  ) {
    super(options);
  }

  getFigureId(): string {
    return this.figureId;
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select().
  override select(pointer: MeeplePointer): ReplayableMessage {
    return new MoveNeutralFigureMessage(this.figureId, pointer) as unknown as ReplayableMessage;
  }
}
