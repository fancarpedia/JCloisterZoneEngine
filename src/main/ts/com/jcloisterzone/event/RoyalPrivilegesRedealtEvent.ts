import type { Position } from "../board/Position.js";
import { PlayEvent, type PlayEventMeta } from "./PlayEvent.js";

/** Why the turned-over Royal Privilege tokens were dealt to the scoreboard again. */
export type RoyalPrivilegesRedealReason =
  /** the last token was laid from the scoreboard */
  | "scoreboard-empty"
  /** a token was turned over while the scoreboard was empty */
  | "revealed-while-empty"
  /** the last face-down token on the board was turned over (rule `royal-privileges-redeal`) */
  | "all-revealed";

/** TS-only: the turned-over Royal Privilege tokens were dealt to the scoreboard piles again. */
export class RoyalPrivilegesRedealtEvent extends PlayEvent {
  static readonly simpleName = "RoyalPrivilegesRedealtEvent";

  constructor(
    metadata: PlayEventMeta,
    private readonly reason: RoyalPrivilegesRedealReason,
    /** the spot of the token whose laying or turning over set off the deal */
    private readonly trigger: Position,
    /** who laid or turned over that token */
    private readonly player: number,
    /** the tokens in each pile after the deal, by index into PILE_PLACES (0, 10, 20, 30, 40) */
    private readonly piles: readonly number[],
    /** how many tokens were dealt */
    private readonly count: number,
  ) {
    super(metadata);
  }

  getReason(): RoyalPrivilegesRedealReason {
    return this.reason;
  }

  getTrigger(): Position {
    return this.trigger;
  }

  getPlayer(): number {
    return this.player;
  }

  getPiles(): readonly number[] {
    return this.piles;
  }

  getCount(): number {
    return this.count;
  }
}
