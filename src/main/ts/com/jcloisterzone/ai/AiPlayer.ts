import { Vector } from "../../../io/vavr/SeqTypes.js";
import { ConfirmAction } from "../action/ConfirmAction.js";
import { TilePlacementConfirmAction } from "../action/TilePlacementConfirmAction.js";
import { TilePlacementConfirmMessage } from "../io/message/TilePlacementConfirmMessage.js";
import { PlaceTokenConfirmAction } from "../action/PlaceTokenConfirmAction.js";
import { PlaceTokenConfirmMessage } from "../io/message/PlaceTokenConfirmMessage.js";
import type { PlayerAction } from "../action/PlayerAction.js";
import { CommitMessage } from "../io/message/CommitMessage.js";
import { PassMessage } from "../io/message/PassMessage.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import type { GameState } from "../game/state/GameState.js";
import { LaPorxadaOptionAction } from "../action/LaPorxadaOptionAction.js";
import { LaPorxadaSwapAction } from "../action/LaPorxadaSwapAction.js";
import { LaPorxadaAnswerAction } from "../action/LaPorxadaAnswerAction.js";
import { ReturnMeepleAction } from "../action/ReturnMeepleAction.js";
import { LaPorxadaOptionMessage } from "../io/message/LaPorxadaOptionMessage.js";
import { LaPorxadaSwapMessage } from "../io/message/LaPorxadaSwapMessage.js";
import { LaPorxadaAnswerMessage } from "../io/message/LaPorxadaAnswerMessage.js";
import { ReturnMeepleMessage } from "../io/message/ReturnMeepleMessage.js";
import { ReturnMeepleSource } from "../game/ReturnMeepleSource.js";
import { BazaarBidAction } from "../action/BazaarBidAction.js";
import { BazaarSelectBuyOrSellAction } from "../action/BazaarSelectBuyOrSellAction.js";
import { BazaarSelectTileAction } from "../action/BazaarSelectTileAction.js";
import { BridgeAction } from "../action/BridgeAction.js";
import { CastleAction } from "../action/CastleAction.js";
import { FlockAction } from "../action/FlockAction.js";
import { ShepherdPlacementConfirmAction } from "../action/ShepherdPlacementConfirmAction.js";
import { BazaarCapability } from "../game/capability/BazaarCapability.js";
import type { BazaarCapabilityModel } from "../game/capability/BazaarCapabilityModel.js";
import { BridgeCapability } from "../game/capability/BridgeCapability.js";
import { CastleCapability } from "../game/capability/CastleCapability.js";
import { BazaarBidMessage } from "../io/message/BazaarBidMessage.js";
import { BazaarBuyOrSellMessage } from "../io/message/BazaarBuyOrSellMessage.js";
import { FlockMessage } from "../io/message/FlockMessage.js";
import { PlaceTokenMessage } from "../io/message/PlaceTokenMessage.js";
import { ShepherdPlacementConfirmMessage } from "../io/message/ShepherdPlacementConfirmMessage.js";
import { MeepleAction } from "../action/MeepleAction.js";
import { CornCircleSelectDeployOrRemoveAction } from "../action/CornCircleSelectDeployOrRemoveAction.js";
import { CornCircleRemoveOrDeployMessage } from "../io/message/CornCircleRemoveOrDeployMessage.js";
import { NeutralFigureAction } from "../action/NeutralFigureAction.js";
import { DonkeyAction } from "../action/DonkeyAction.js";
import { figureOptions } from "./capability/MageWitchAiCapability.js";
import { donkeyOptions } from "./capability/DonkeyAiCapability.js";
import { flockChoice } from "./capability/ShepherdAiCapability.js";
import { portalOptions } from "./capability/PortalAiCapability.js";
import { phantomOptions } from "./capability/PhantomAiCapability.js";
import type { AiAssembly, AiLevel } from "./capability/AiCapabilities.js";
import { AiCapabilities } from "./capability/index.js";

/** Base for engine-side AI players: picks a move for the active player.
 *  Port of Java's `AiPlayer extends Function1<GameState, ReplayableMessage>`. */
export abstract class AiPlayer {
  /** Which AI player this is (easy, medium, hard): every AiCapability of the game says which of
   *  its levels that player plays. */
  protected readonly level: AiLevel;
  private assembly: AiAssembly | null = null;

  constructor(level: AiLevel = "easy") {
    this.level = level;
  }

  /** The AiCapabilities of the game at the levels this player plays (a player serves one game). */
  protected getAssembly(state: GameState): AiAssembly {
    if (this.assembly === null) this.assembly = AiCapabilities.assemble(state, this.level);
    return this.assembly;
  }

  /** Compute the move (or first move of a chain) for the given state. */
  abstract apply(state: GameState): ReplayableMessage;

  /** All legal next messages from the current player actions (each action's options
   *  mapped via `select`, ConfirmAction → COMMIT), the moves the AiCapabilities of the game
   *  add (moves that are not player actions), plus PASS when allowed. */
  getPossibleActions(state: GameState): Vector<ReplayableMessage> {
    const as = state.getPlayerActions()!;
    let messages = as.getActions().flatMap((action) => {
      if (action instanceof ConfirmAction) {
        return Vector.of(new CommitMessage() as unknown as ReplayableMessage);
      }
      // a field-less confirmation (crater tile, a tile on a royal privilege token)
      if (action instanceof TilePlacementConfirmAction) {
        return Vector.of(new TilePlacementConfirmMessage() as unknown as ReplayableMessage);
      }
      if (action instanceof PlaceTokenConfirmAction) {
        return Vector.of(new PlaceTokenConfirmMessage() as unknown as ReplayableMessage);
      }
      // La Porxada: the option, every legal swap, accept / refuse, the follower to remove
      if (action instanceof LaPorxadaOptionAction) {
        return Vector.of(new LaPorxadaOptionMessage(action.getOption()) as unknown as ReplayableMessage);
      }
      if (action instanceof LaPorxadaSwapAction) {
        return Vector.ofAll(
          action.getPairs().map((p) => new LaPorxadaSwapMessage(p.own, p.other) as unknown as ReplayableMessage),
        );
      }
      if (action instanceof LaPorxadaAnswerAction) {
        return Vector.of(
          new LaPorxadaAnswerMessage(true) as unknown as ReplayableMessage,
          new LaPorxadaAnswerMessage(false) as unknown as ReplayableMessage,
        );
      }
      if (action instanceof ReturnMeepleAction && action.getReturnMeepleSource() === ReturnMeepleSource.LA_PORXADA) {
        return action
          .getOptions()
          .toVector()
          .map((ptr) => new ReturnMeepleMessage(ptr, ReturnMeepleSource.LA_PORXADA) as unknown as ReplayableMessage);
      }
      // Bridges, Castles & Bazaars: a token on the offered place
      if (action instanceof BridgeAction) {
        return action
          .getOptions()
          .toVector()
          .map((fp) => new PlaceTokenMessage(BridgeCapability.BridgeToken.BRIDGE, fp) as unknown as ReplayableMessage);
      }
      if (action instanceof CastleAction) {
        return action
          .getOptions()
          .toVector()
          .map((fp) => new PlaceTokenMessage(CastleCapability.CastleToken.CASTLE, fp) as unknown as ReplayableMessage);
      }
      // the bazaar: every tile still without an owner (at the price 0); one point over the
      // price as it stands, or no bid (the phase takes a pass from a bidder, though the action
      // does not offer it); buy or sell
      if (action instanceof BazaarSelectTileAction) {
        const model = state.getCapabilityModel<BazaarCapabilityModel>(BazaarCapability as never)!;
        const out: ReplayableMessage[] = [];
        let i = 0;
        for (const item of model.getSupply()!) {
          if (item.getOwner() === null) out.push(new BazaarBidMessage(i, 0) as unknown as ReplayableMessage);
          i++;
        }
        return Vector.ofAll(out);
      }
      if (action instanceof BazaarBidAction) {
        const model = state.getCapabilityModel<BazaarCapabilityModel>(BazaarCapability as never)!;
        const price = model.getAuctionedItem()!.getCurrentPrice();
        // no bid first: of two equally rated moves the search keeps the first, and a bid is
        // rated like no bid (the points move only when the tile is bought or sold)
        return Vector.of(
          new PassMessage() as unknown as ReplayableMessage,
          new BazaarBidMessage(model.getAuctionedItemIndex()!, price + 1) as unknown as ReplayableMessage,
        );
      }
      if (action instanceof BazaarSelectBuyOrSellAction) {
        return Vector.of(
          new BazaarBuyOrSellMessage("BUY") as unknown as ReplayableMessage,
          new BazaarBuyOrSellMessage("SELL") as unknown as ReplayableMessage,
        );
      }
      // Hills & Sheep: the shepherd stays where it was put; the flock grows or is scored
      if (action instanceof ShepherdPlacementConfirmAction) {
        return Vector.of(new ShepherdPlacementConfirmMessage() as unknown as ReplayableMessage);
      }
      if (action instanceof FlockAction) {
        // level 2 of the shepherd decides by the bag; level 1 lets the search rate both
        const grow = flockChoice(state, action, this.getAssembly(state).levelOf("shepherd"));
        if (grow !== null) {
          const option = grow ? FlockMessage.FlockOption.EXPAND : FlockMessage.FlockOption.SCORE;
          return Vector.of(new FlockMessage(option) as unknown as ReplayableMessage);
        }
        return Vector.of(
          new FlockMessage(FlockMessage.FlockOption.EXPAND) as unknown as ReplayableMessage,
          new FlockMessage(FlockMessage.FlockOption.SCORE) as unknown as ReplayableMessage,
        );
      }
      // Crop circles: every player adds a follower, or every player takes one back
      if (action instanceof CornCircleSelectDeployOrRemoveAction) {
        return Vector.of(
          new CornCircleRemoveOrDeployMessage("DEPLOY") as unknown as ReplayableMessage,
          new CornCircleRemoveOrDeployMessage("REMOVE") as unknown as ReplayableMessage,
        );
      }
      // the mage and the witch: one place per feature; the donkey: only where it blocks
      if (action instanceof NeutralFigureAction) {
        return figureOptions(state, action)
          .toVector()
          .map((fp) => action.select(fp));
      }
      if (action instanceof DonkeyAction) {
        return Vector.ofAll(donkeyOptions(state, action).map((pos) => action.select(pos)));
      }
      // a follower through the magic portal: only the places worth rating
      if (action instanceof MeepleAction) {
        const phantomLevel = this.getAssembly(state).levelOf("phantom");
        return phantomOptions(state, action, portalOptions(state, action), phantomLevel)
          .toVector()
          .map((fp) => action.select(fp) as ReplayableMessage);
      }
      const a = action as PlayerAction<unknown>;
      return a
        .getOptions()
        .toVector()
        .map((o) => a.select(o) as ReplayableMessage);
    }) as Vector<ReplayableMessage>;
    for (const extra of this.getAssembly(state).options(state, as.getPlayer())) {
      messages = messages.append(extra) as Vector<ReplayableMessage>;
    }
    if (as.isPassAllowed()) {
      messages = messages.append(new PassMessage() as unknown as ReplayableMessage) as Vector<ReplayableMessage>;
    }
    return messages;
  }
}
