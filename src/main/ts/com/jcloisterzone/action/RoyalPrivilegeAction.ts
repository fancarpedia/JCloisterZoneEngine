import type { Set } from "../../../io/vavr/Set.js";
import type { Position } from "../board/Position.js";
import { RoyalPrivilegesCapability } from "../game/capability/RoyalPrivilegesCapability.js";
import { PlaceTokenMessage } from "../io/message/PlaceTokenMessage.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import { SelectTileAction } from "./SelectTileAction.js";

/** Royal Privileges: lay the privilege token just taken from the scoring board on one of the empty
 *  spots (tiles on at least two of its edges). Answered with PLACE_TOKEN ROYAL_PRIVILEGE [x,y]. */
export class RoyalPrivilegeAction extends SelectTileAction {
  static readonly simpleName = "RoyalPrivilegeAction";

  constructor(
    options: Set<Position>,
    /** Index into RoyalPrivilegesCapability.PILE_PLACES of the pile the token comes from. */
    private readonly pile: number,
  ) {
    super(options);
  }

  getPile(): number {
    return this.pile;
  }

  override select(pos: Position): ReplayableMessage {
    return new PlaceTokenMessage(
      RoyalPrivilegesCapability.RoyalPrivilegeToken.ROYAL_PRIVILEGE,
      pos,
    ) as unknown as ReplayableMessage;
  }
}
