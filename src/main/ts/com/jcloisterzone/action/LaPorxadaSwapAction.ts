import type { LaPorxadaPendingSwap } from "../game/capability/LaPorxadaCapability.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";

/** La Porxada: the turn player picks one of their followers and another player's follower to swap
 *  (every legal pair). */
export class LaPorxadaSwapAction extends AbstractPlayerAction<void> {
  static readonly simpleName = "LaPorxadaSwapAction";

  constructor(private readonly pairs: readonly LaPorxadaPendingSwap[]) {
    super(null);
  }

  getPairs(): readonly LaPorxadaPendingSwap[] {
    return this.pairs;
  }

  override isEmpty(): boolean {
    return this.pairs.length === 0;
  }
}
