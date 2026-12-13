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

/** Base for engine-side AI players: picks a move for the active player.
 *  Port of Java's `AiPlayer extends Function1<GameState, ReplayableMessage>`. */
export abstract class AiPlayer {
  /** Compute the move (or first move of a chain) for the given state. */
  abstract apply(state: GameState): ReplayableMessage;

  /** All legal next messages from the current player actions (each action's options
   *  mapped via `select`, ConfirmAction → COMMIT, plus PASS when allowed). */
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
      const a = action as PlayerAction<unknown>;
      return a
        .getOptions()
        .toVector()
        .map((o) => a.select(o) as ReplayableMessage);
    }) as Vector<ReplayableMessage>;
    if (as.isPassAllowed()) {
      messages = messages.append(new PassMessage() as unknown as ReplayableMessage) as Vector<ReplayableMessage>;
    }
    return messages;
  }
}
