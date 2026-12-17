import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import type { Position } from "../board/Position.js";
import type { Follower } from "../figure/Follower.js";
import type { Meeple } from "../figure/Meeple.js";
import { PlayEvent, type PlayEventMeta } from "./PlayEvent.js";

/** What the capturing tower could reach when it captured (TS-only): the piece placed, the tower's
 *  height then and the placed tiles in its reach then (the tower's tile included). */
export interface TowerReach {
  readonly piece: string;
  readonly height: number;
  readonly range: readonly Position[];
  /** the meeples that stood in its reach then, where they stood (recorded on the tower piece's
   *  placement only) */
  readonly meeples?: readonly { readonly meeple: Meeple; readonly at: FeaturePointer }[];
}

/** A follower was captured into a tower's prison. */
export class FollowerCaptured extends PlayEvent {
  static readonly simpleName = "FollowerCaptured";

  constructor(
    metadata: PlayEventMeta,
    private readonly follower: Follower,
    private readonly from: FeaturePointer,
    /** the tower whose piece captured it (its Tower feature pointer); null when not known */
    private readonly tower: FeaturePointer | null = null,
    private readonly reach: TowerReach | null = null,
  ) {
    super(metadata);
  }

  getFollower(): Follower {
    return this.follower;
  }
  getFrom(): FeaturePointer {
    return this.from;
  }
  getTower(): FeaturePointer | null {
    return this.tower;
  }
  getReach(): TowerReach | null {
    return this.reach;
  }
}
