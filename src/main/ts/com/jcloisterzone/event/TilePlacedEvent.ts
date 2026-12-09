import type { Position } from "../board/Position.js";
import type { Rotation } from "../board/Rotation.js";
import type { Tile } from "../board/Tile.js";
import { PlayEvent, type PlayEventMeta } from "./PlayEvent.js";

/** Where a placed tile came from when it was not drawn (TS-only): a tile won at the Bazaar,
 *  placed from the player's supply. */
export type TilePlacedSource = "bazaar";

/** A tile was placed on the board. */
export class TilePlacedEvent extends PlayEvent {
  static readonly simpleName = "TilePlacedEvent";

  constructor(
    metadata: PlayEventMeta,
    private readonly tile: Tile,
    private readonly position: Position,
    private readonly rotation: Rotation,
    private readonly source: TilePlacedSource | null = null,
  ) {
    super(metadata);
  }

  getTile(): Tile {
    return this.tile;
  }
  getPosition(): Position {
    return this.position;
  }
  getRotation(): Rotation {
    return this.rotation;
  }
  getSource(): TilePlacedSource | null {
    return this.source;
  }
}
