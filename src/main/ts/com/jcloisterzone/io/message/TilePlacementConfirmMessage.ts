import { AbstractMessage } from "./AbstractMessage.js";
import type { RandomChangingMessage } from "./RandomChangingMessage.js";
import type { ReplayableMessage } from "./ReplayableMessage.js";

/** TILE_CONFIRM — confirm a placed crater tile (Meteorites); carries the impact-roll seed. For a
 *  tile laid on a Royal Privilege token it may carry the axis the player lays the token along
 *  (0 vertical, 1 horizontal; 2 and 3 only in 7.4.0 alpha replays) — choosing it IS the
 *  confirmation; without one (older games) the rotation is drawn at random. */
export class TilePlacementConfirmMessage
  extends AbstractMessage
  implements ReplayableMessage, RandomChangingMessage
{
  static readonly command = "TILE_CONFIRM";

  private random: number | null = null;
  private rotation: number | null = null;

  getRotation(): number | null {
    return this.rotation;
  }
  setRotation(rotation: number | null): void {
    this.rotation = rotation;
  }

  getRandom(): number | null {
    return this.random;
  }
  setRandom(random: number | null): void {
    this.random = random;
  }
}
