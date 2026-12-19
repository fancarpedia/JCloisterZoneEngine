import type { Set } from "../../../io/vavr/Set.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import type { TunnelCapability } from "../game/capability/TunnelCapability.js";
import { AbstractPlayerAction } from "./AbstractPlayerAction.js";
import type { SelectFeatureAction } from "./SelectFeatureAction.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import { PlaceTokenMessage } from "../io/message/PlaceTokenMessage.js";

/** Offer to place a tunnel token (of a given colour) on an open tunnel end. */
export class TunnelAction extends AbstractPlayerAction<FeaturePointer> implements SelectFeatureAction {
  static readonly simpleName = "TunnelAction";

  constructor(
    options: Set<FeaturePointer>,
    private readonly token: TunnelCapability.Tunnel,
  ) {
    super(options);
  }

  getToken(): TunnelCapability.Tunnel {
    return this.token;
  }

  // Overridden on purpose: the AI plays any action by mapping its options through select().
  override select(fp: FeaturePointer): ReplayableMessage {
    return new PlaceTokenMessage(this.token, fp) as unknown as ReplayableMessage;
  }
}
