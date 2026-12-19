import type { Set } from "../../../io/vavr/Set.js";
import type { Position } from "../board/Position.js";
import { SelectTileAction } from "./SelectTileAction.js";
import { GoldminesCapability } from "../game/capability/GoldminesCapability.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import { PlaceTokenMessage } from "../io/message/PlaceTokenMessage.js";

/** Offer to place the second gold piece on one of the tiles around a goldmine. */
export class GoldPieceAction extends SelectTileAction {
  static readonly simpleName = "GoldPieceAction";

  constructor(options: Set<Position>) {
    super(options);
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select().
  override select(pos: Position): ReplayableMessage {
    return new PlaceTokenMessage(GoldminesCapability.GoldToken.GOLD, pos) as unknown as ReplayableMessage;
  }
}
