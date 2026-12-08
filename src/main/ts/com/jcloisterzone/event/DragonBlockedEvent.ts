import type { Position } from "../board/Position.js";
import { PlayEvent, type PlayEventMeta } from "./PlayEvent.js";

/** TS-only: the dragon's move ended early (fewer than its 6 steps) because the Fairy stood on a
 *  tile it could otherwise still have entered: the Fairy blocked the dragon. */
export class DragonBlockedEvent extends PlayEvent {
  static readonly simpleName = "DragonBlockedEvent";

  constructor(
    metadata: PlayEventMeta,
    /** where the dragon stopped */
    private readonly dragonPosition: Position,
    /** the Fairy's tile, next to the dragon */
    private readonly fairyPosition: Position,
    /** how many steps the dragon made before it got stuck */
    private readonly steps: number,
  ) {
    super(metadata);
  }

  getDragonPosition(): Position {
    return this.dragonPosition;
  }

  getFairyPosition(): Position {
    return this.fairyPosition;
  }

  getSteps(): number {
    return this.steps;
  }
}
