import type { LaPorxadaOption } from "../game/capability/LaPorxadaCapability.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";

/** La Porxada: one choice offered for the just-placed tile (SWAP or BONUS — one action item each;
 *  choosing neither is a pass). */
export class LaPorxadaOptionAction extends AbstractPlayerAction<void> {
  static readonly simpleName = "LaPorxadaOptionAction";

  constructor(private readonly option: LaPorxadaOption) {
    super(null);
  }

  getOption(): LaPorxadaOption {
    return this.option;
  }
}
