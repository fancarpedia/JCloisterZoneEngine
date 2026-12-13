import type { LaPorxadaPendingSwap } from "../game/capability/LaPorxadaCapability.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";

/** La Porxada: the other player accepts or refuses the swap the turn player asked for. */
export class LaPorxadaAnswerAction extends AbstractPlayerAction<void> {
  static readonly simpleName = "LaPorxadaAnswerAction";

  constructor(private readonly swap: LaPorxadaPendingSwap) {
    super(null);
  }

  getSwap(): LaPorxadaPendingSwap {
    return this.swap;
  }
}
