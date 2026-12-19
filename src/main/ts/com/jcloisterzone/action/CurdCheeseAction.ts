import type { Set } from "../../../io/vavr/Set.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import type { CurdCheeseCapability } from "../game/capability/CurdCheeseCapability.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";
import type { SelectFeatureAction } from "./SelectFeatureAction.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import { PlaceTokenMessage } from "../io/message/PlaceTokenMessage.js";

/** Offer to put a Curd Cheese into a city enlarged (not completed) by the tile just placed —
 *  instead of deploying a meeple. */
export class CurdCheeseAction extends AbstractPlayerAction<FeaturePointer> implements SelectFeatureAction {
  static readonly simpleName = "CurdCheeseAction";

  constructor(
    options: Set<FeaturePointer>,
    private readonly token: CurdCheeseCapability.CurdCheeseToken,
  ) {
    super(options);
  }

  getToken(): CurdCheeseCapability.CurdCheeseToken {
    return this.token;
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select().
  override select(fp: FeaturePointer): ReplayableMessage {
    return new PlaceTokenMessage(this.token, fp) as unknown as ReplayableMessage;
  }
}
