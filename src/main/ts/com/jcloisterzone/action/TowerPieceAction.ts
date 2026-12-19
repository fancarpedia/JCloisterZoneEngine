import type { Set } from "../../../io/vavr/Set.js";
import { Location } from "../board/Location.js";
import type { Position } from "../board/Position.js";
import { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import { Tower } from "../feature/Tower.js";
import { PlaceTokenMessage } from "../io/message/PlaceTokenMessage.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import type { TowerCapability } from "../game/capability/TowerCapability.js";
import { SelectTileAction } from "./SelectTileAction.js";

/** Offer to place a tower piece (TOWER_PIECE / BLACK / WHITE) on a tower position. */
export class TowerPieceAction extends SelectTileAction {
  static readonly simpleName = "TowerPieceAction";

  constructor(
    options: Set<Position>,
    private readonly token: TowerCapability.TowerToken,
  ) {
    super(options);
  }

  getToken(): TowerCapability.TowerToken {
    return this.token;
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select(),
  // and the base class returns null - an AI facing a tower would otherwise send nothing.
  override select(pos: Position): ReplayableMessage {
    return new PlaceTokenMessage(this.token, new FeaturePointer(pos, Tower, Location.I)) as unknown as ReplayableMessage;
  }
}
