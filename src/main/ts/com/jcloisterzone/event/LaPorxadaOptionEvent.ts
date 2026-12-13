import type { Player } from "../Player.js";
import type { Position } from "../board/Position.js";
import type { LaPorxadaOption } from "../game/capability/LaPorxadaCapability.js";
import { PlayEvent, type PlayEventMeta } from "./PlayEvent.js";

/** La Porxada: what the tile's player chose for it — swap followers, the scoring bonus, or nothing
 *  (null). */
export class LaPorxadaOptionEvent extends PlayEvent {
  static readonly simpleName = "LaPorxadaOptionEvent";

  constructor(
    meta: PlayEventMeta,
    private readonly player: Player,
    private readonly option: LaPorxadaOption | null,
    private readonly position: Position,
  ) {
    super(meta);
  }

  getPlayer(): Player {
    return this.player;
  }

  getOption(): LaPorxadaOption | null {
    return this.option;
  }

  getPosition(): Position {
    return this.position;
  }
}
