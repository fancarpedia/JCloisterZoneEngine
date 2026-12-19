import type { Set } from "../../../io/vavr/Set.js";
import type { Position } from "../board/Position.js";
import { SelectTileAction } from "./SelectTileAction.js";
import { MoveNeutralFigureMessage } from "../io/message/MoveNeutralFigureMessage.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";

/** Move the fairy onto a tile (the "on-tile" fairy placement variant). */
export class FairyOnTileAction extends SelectTileAction {
  static readonly simpleName = "FairyOnTileAction";

  constructor(
    private readonly figureId: string,
    options: Set<Position>,
  ) {
    super(options);
  }

  getFigureId(): string {
    return this.figureId;
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select().
  override select(pos: Position): ReplayableMessage {
    return new MoveNeutralFigureMessage(this.figureId, pos) as unknown as ReplayableMessage;
  }
}
