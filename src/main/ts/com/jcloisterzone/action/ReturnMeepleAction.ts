import type { Set } from "../../../io/vavr/Set.js";
import type { MeeplePointer } from "../board/pointer/MeeplePointer.js";
import type { ReturnMeepleSource } from "../game/ReturnMeepleSource.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";
import { ReturnMeepleMessage } from "../io/message/ReturnMeepleMessage.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";

/** Offer to return a deployed meeple (e.g. voluntary abbot return to score). */
export class ReturnMeepleAction extends AbstractPlayerAction<MeeplePointer> {
  static readonly simpleName = "ReturnMeepleAction";

  constructor(
    options: Set<MeeplePointer>,
    private readonly returnMeepleSource: ReturnMeepleSource,
  ) {
    super(options);
  }

  getReturnMeepleSource(): ReturnMeepleSource {
    return this.returnMeepleSource;
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select().
  override select(pointer: MeeplePointer): ReplayableMessage {
    return new ReturnMeepleMessage(pointer, this.returnMeepleSource) as unknown as ReplayableMessage;
  }
}
