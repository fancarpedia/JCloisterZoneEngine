import { AbstractMessage } from "./AbstractMessage.js";
import type { RandomChangingMessage } from "./RandomChangingMessage.js";
import type { ReplayableMessage } from "./ReplayableMessage.js";

/** LA_PORXADA_ANSWER — the other player accepts or refuses the La Porxada swap. */
export class LaPorxadaAnswerMessage extends AbstractMessage implements ReplayableMessage, RandomChangingMessage {
  static readonly command = "LA_PORXADA_ANSWER";

  constructor(private readonly accept: boolean) {
    super();
  }

  isAccept(): boolean {
    return this.accept;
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
