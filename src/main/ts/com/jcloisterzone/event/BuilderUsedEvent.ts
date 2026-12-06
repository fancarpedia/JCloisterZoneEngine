import type { Position } from "../board/Position.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import type { Meeple } from "../figure/Meeple.js";
import { PlayEvent, type PlayEventMeta } from "./PlayEvent.js";

/**
 * The placed tile extended a feature holding the player's builder: the builder was used and a
 * second turn part follows. Not shown on its own — StateGsonBuilder reports it as the
 * `double-turn` event that opens the second part (which DoubleTurnEvent starts).
 */
export class BuilderUsedEvent extends PlayEvent {
  static readonly simpleName = "BuilderUsedEvent";

  constructor(
    metadata: PlayEventMeta,
    private readonly builder: Meeple,
    private readonly pointer: FeaturePointer,
    private readonly tilePosition: Position,
  ) {
    super(metadata);
  }

  getBuilder(): Meeple {
    return this.builder;
  }

  /** where the builder stood when the tile extended its feature */
  getPointer(): FeaturePointer {
    return this.pointer;
  }

  /** the tile that extended the builder's feature */
  getTilePosition(): Position {
    return this.tilePosition;
  }
}
