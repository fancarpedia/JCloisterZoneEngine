import type { LaPorxadaOption } from "../../game/capability/LaPorxadaCapability.js";
import { AbstractMessage } from "./AbstractMessage.js";
import type { RandomChangingMessage } from "./RandomChangingMessage.js";
import type { ReplayableMessage } from "./ReplayableMessage.js";

/** LA_PORXADA_OPTION — the La Porxada tile's player chooses to swap followers or the scoring bonus
 *  (choosing neither is a PASS). */
export class LaPorxadaOptionMessage extends AbstractMessage implements ReplayableMessage, RandomChangingMessage {
  static readonly command = "LA_PORXADA_OPTION";

  constructor(private readonly value: LaPorxadaOption) {
    super();
  }

  getValue(): LaPorxadaOption {
    return this.value;
  }

  // a final decision: the server adds a random, so the move cannot be undone (as COMMIT)
  private random: number | null = null;

  getRandom(): number | null {
    return this.random;
  }
  setRandom(random: number | null): void {
    this.random = random;
  }
}
