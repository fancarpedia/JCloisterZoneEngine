import type { Set } from "../../../io/vavr/Set.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import type { CurdCheeseCapability } from "../game/capability/CurdCheeseCapability.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";
import type { SelectFeatureAction } from "./SelectFeatureAction.js";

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
}
