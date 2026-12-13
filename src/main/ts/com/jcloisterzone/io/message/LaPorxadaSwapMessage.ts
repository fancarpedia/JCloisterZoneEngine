import type { MeeplePointer } from "../../board/pointer/MeeplePointer.js";
import { AbstractMessage } from "./AbstractMessage.js";
import type { RandomChangingMessage } from "./RandomChangingMessage.js";
import type { ReplayableMessage } from "./ReplayableMessage.js";

/** LA_PORXADA_SWAP — the turn player asks to swap their follower `own` with another player's
 *  follower `other`. */
export class LaPorxadaSwapMessage extends AbstractMessage implements ReplayableMessage, RandomChangingMessage {
  static readonly command = "LA_PORXADA_SWAP";

  constructor(
    private readonly own: MeeplePointer,
    private readonly other: MeeplePointer,
  ) {
    super();
  }

  getOwn(): MeeplePointer {
    return this.own;
  }

  getOther(): MeeplePointer {
    return this.other;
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
