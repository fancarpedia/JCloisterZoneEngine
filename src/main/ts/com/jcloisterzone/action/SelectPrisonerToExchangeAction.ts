import type { Set } from "../../../io/vavr/Set.js";
import type { Follower } from "../figure/Follower.js";
import { ExchangeFollowerChoiceMessage } from "../io/message/ExchangeFollowerChoiceMessage.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";

/** Rare Tower case: when an opponent has captured followers of more than one type, the
 *  capturing player chooses which prisoner is returned in the exchange. */
export class SelectPrisonerToExchangeAction extends AbstractPlayerAction<Follower> {
  static readonly simpleName = "SelectPrisonerToExchangeAction";

  constructor(
    private readonly justCapturedFollower: Follower,
    options: Set<Follower>,
  ) {
    super(options);
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select().
  override select(follower: Follower): ReplayableMessage {
    return new ExchangeFollowerChoiceMessage(follower.getId()) as unknown as ReplayableMessage;
  }

  getJustCapturedFollower(): Follower {
    return this.justCapturedFollower;
  }
}
