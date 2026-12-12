import { AbstractMessage } from "./AbstractMessage.js";
import type { RandomChangingMessage } from "./RandomChangingMessage.js";
import type { ReplayableMessage } from "./ReplayableMessage.js";

/** PLACE_TOKEN_CONFIRM: confirm a just-placed token (a Royal Privilege token). Until then the
 *  PLACE_TOKEN is an ordinary move its player may undo; the confirmation carries a random and is
 *  final, as TILE_CONFIRM is after PLACE_TILE. */
export class PlaceTokenConfirmMessage
  extends AbstractMessage
  implements ReplayableMessage, RandomChangingMessage
{
  static readonly command = "PLACE_TOKEN_CONFIRM";

  private random: number | null = null;

  getRandom(): number | null {
    return this.random;
  }
  setRandom(random: number | null): void {
    this.random = random;
  }
}
