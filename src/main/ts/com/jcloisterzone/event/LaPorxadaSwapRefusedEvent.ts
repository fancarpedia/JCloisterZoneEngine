import type { Player } from "../Player.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import { PlayEvent, type PlayEventMeta } from "./PlayEvent.js";

/** La Porxada: the other player refused the swap — both followers as they stood (the refusing
 *  player then removes one of their followers from the game). */
export class LaPorxadaSwapRefusedEvent extends PlayEvent {
  static readonly simpleName = "LaPorxadaSwapRefusedEvent";

  constructor(
    meta: PlayEventMeta,
    private readonly player: Player,
    private readonly refusedBy: Player,
    private readonly own: { readonly type: string; readonly from: FeaturePointer },
    private readonly other: { readonly type: string; readonly from: FeaturePointer },
  ) {
    super(meta);
  }

  getPlayer(): Player {
    return this.player;
  }

  getRefusedBy(): Player {
    return this.refusedBy;
  }

  getOwn(): { readonly type: string; readonly from: FeaturePointer } {
    return this.own;
  }

  getOther(): { readonly type: string; readonly from: FeaturePointer } {
    return this.other;
  }
}
