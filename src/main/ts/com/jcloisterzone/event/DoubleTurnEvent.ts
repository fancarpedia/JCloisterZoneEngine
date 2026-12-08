import type { Position } from "../board/Position.js";
import { PlayEvent, type PlayEventMeta } from "./PlayEvent.js";

/** Why a double turn was granted, when the event itself says it (the Builder's reason comes from
 *  the BuilderUsedEvent of the first part instead). */
export type DoubleTurnCause = "river-volcano";

/** Marks a double turn: the same player plays another turn part / turn (Builder, the River's
 *  volcano lake). Starts a new history entry. */
export class DoubleTurnEvent extends PlayEvent {
  static readonly simpleName = "DoubleTurnEvent";

  constructor(
    metadata: PlayEventMeta,
    private readonly cause: DoubleTurnCause | null = null,
    /** the tile that granted it (the volcano lake) */
    private readonly tilePosition: Position | null = null,
  ) {
    super(metadata);
  }

  getCause(): DoubleTurnCause | null {
    return this.cause;
  }

  getTilePosition(): Position | null {
    return this.tilePosition;
  }
}
