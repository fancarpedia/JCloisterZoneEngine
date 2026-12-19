import type { Set } from "../../../io/vavr/Set.js";
import type { MeeplePointer } from "../board/pointer/MeeplePointer.js";
import { CaptureFollowerMessage } from "../io/message/CaptureFollowerMessage.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";

/** Offer to capture one of the followers within a freshly-raised tower's range. */
export class CaptureFollowerAction extends AbstractPlayerAction<MeeplePointer> {
  static readonly simpleName = "CaptureFollowerAction";

  constructor(options: Set<MeeplePointer>) {
    super(options);
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select().
  override select(pointer: MeeplePointer): ReplayableMessage {
    return new CaptureFollowerMessage(pointer) as unknown as ReplayableMessage;
  }
}
