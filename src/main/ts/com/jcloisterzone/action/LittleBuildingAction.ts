import type { Set } from "../../../io/vavr/Set.js";
import type { Position } from "../board/Position.js";
import type { LittleBuildingsCapability } from "../game/capability/LittleBuildingsCapability.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import { PlaceTokenMessage } from "../io/message/PlaceTokenMessage.js";

/** Offer to place a little-building token on the just-placed tile. */
export class LittleBuildingAction extends AbstractPlayerAction<LittleBuildingsCapability.LittleBuilding> {
  static readonly simpleName = "LittleBuildingAction";

  constructor(
    options: Set<LittleBuildingsCapability.LittleBuilding>,
    private readonly pos: Position,
  ) {
    super(options);
  }

  getPosition(): Position {
    return this.pos;
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select().
  override select(building: LittleBuildingsCapability.LittleBuilding): ReplayableMessage {
    return new PlaceTokenMessage(building, this.pos) as unknown as ReplayableMessage;
  }
}
