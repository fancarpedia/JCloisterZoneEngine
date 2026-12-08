import type { Location } from "../board/Location.js";
import type { Position } from "../board/Position.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import type { BoardPointer } from "../board/pointer/BoardPointer.js";
import type { Meeple } from "../figure/Meeple.js";
import type { PlacementCause } from "./PlacementCause.js";
import { PlayEvent, type PlayEventMeta } from "./PlayEvent.js";

/** A meeple was deployed (possibly moved). */
export class MeepleDeployed extends PlayEvent {
  static readonly simpleName = "MeepleDeployed";

  constructor(
    metadata: PlayEventMeta,
    private readonly meeple: Meeple,
    private readonly ptr: BoardPointer,
    private readonly movedFrom: BoardPointer | null = null,
    private readonly cause: PlacementCause | null = null,
    /** TS-only: the meeples this one joined on its feature, where they stood — e.g. a crop circle
     *  adds a follower next to the player's own: the history draws them together. */
    private readonly alongside: ReadonlyArray<readonly [Meeple, FeaturePointer]> = [],
    /** TS-only: deployed through the Magic Portal of the tile at this position (onto another tile) */
    private readonly portal: Position | null = null,
    /** TS-only: where it stood before it was returned to supply and deployed again in the same
     *  turn — a wagon moving on after its feature scored. For the history only: the engine still
     *  treats it as a deployment from supply (getMovedFrom stays null). */
    private readonly returnedFrom: BoardPointer | null = null,
  ) {
    super(metadata);
  }

  getReturnedFrom(): BoardPointer | null {
    return this.returnedFrom;
  }

  getAlongside(): ReadonlyArray<readonly [Meeple, FeaturePointer]> {
    return this.alongside;
  }

  getPortal(): Position | null {
    return this.portal;
  }

  getMeeple(): Meeple {
    return this.meeple;
  }
  getPointer(): BoardPointer {
    return this.ptr;
  }
  getLocation(): Location | null {
    return this.ptr.asFeaturePointer().getLocation();
  }
  getMovedFrom(): BoardPointer | null {
    return this.movedFrom;
  }

  /** What triggered this when no player chose it directly (TS-only). */
  getCause(): PlacementCause | null {
    return this.cause;
  }
}
