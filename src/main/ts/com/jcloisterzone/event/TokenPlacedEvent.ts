import type { BoardPointer } from "../board/pointer/BoardPointer.js";
import type { TowerReach } from "./FollowerCaptured.js";
import type { Token } from "../game/Token.js";
import type { PlacementCause } from "./PlacementCause.js";
import { PlayEvent, type PlayEventMeta } from "./PlayEvent.js";

/**
 * Royal Privileges: the score move that earned the token (TS-only) — the player's score when the
 * turn part began, their score when the token was taken, and the place of the pile (0, 10, …, 40)
 * it came from. The history shows them with the placement, on the scoring board.
 */
export interface ScoreTrack {
  readonly from: number;
  readonly to: number;
  readonly pile: number;
}

/** A player-supply token (little building, bridge, tower piece, ...) was placed. */
export class TokenPlacedEvent extends PlayEvent {
  static readonly simpleName = "TokenPlacedEvent";

  constructor(
    metadata: PlayEventMeta,
    private readonly token: Token,
    private readonly pointer: BoardPointer,
    private readonly cause: PlacementCause | null = null,
    private readonly scoreTrack: ScoreTrack | null = null,
    /** a capturing tower piece: what the tower reaches after it (TS-only) */
    private readonly reach: TowerReach | null = null,
  ) {
    super(metadata);
  }

  getToken(): Token {
    return this.token;
  }

  getPointer(): BoardPointer {
    return this.pointer;
  }

  /** What triggered this when no player chose it directly (TS-only). */
  getCause(): PlacementCause | null {
    return this.cause;
  }

  /** Royal Privileges: the score move that earned the token (TS-only). */
  getScoreTrack(): ScoreTrack | null {
    return this.scoreTrack;
  }

  /** A tower piece that captures (regular / black): the tower's height and the placed tiles in its
   *  reach right after it was placed (TS-only). */
  getReach(): TowerReach | null {
    return this.reach;
  }
}
