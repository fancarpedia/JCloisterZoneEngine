import type { ClassToken } from "../../../../lang/Class.js";
import type { NeutralFigure } from "../../figure/neutral/NeutralFigure.js";
import type { Token } from "../../game/Token.js";
import type { GameState } from "../../game/state/GameState.js";
import { MoveNeutralFigureMessage } from "../../io/message/MoveNeutralFigureMessage.js";
import { PlaceTokenMessage } from "../../io/message/PlaceTokenMessage.js";
import type { ReplayableMessage } from "../../io/message/ReplayableMessage.js";
import type { AiCapabilityLevel } from "./AiCapabilities.js";

/**
 * Shared by the levels the look-ahead players (Medium, Hard) play: what the look-ahead leaves out of the opponent's answer.
 *
 * Combo plays out the next player's turn for each of its best moves. That answer is searched as
 * well, and every kind of move the opponent may make multiplies the work. A move that changes
 * little about what my own move is worth (where the opponent's donkey goes, which little
 * building it adds) is not searched: the answer is the opponent's tile and follower.
 */

/** The opponent's moves of a neutral figure of this class are not searched. */
export function withoutOpponentFigure(cls: ClassToken<NeutralFigure<never>>): AiCapabilityLevel["lookahead"] {
  return {
    keepOpponentOption(state: GameState, msg: ReplayableMessage): boolean {
      if (!(msg instanceof MoveNeutralFigureMessage)) return true;
      const id = msg.getFigureId();
      if (id === null) return true;
      const figure = state.getNeutralFigures().getById(id);
      return !(figure instanceof (cls as unknown as new () => object));
    },
  };
}

/** The opponent's placements of these tokens are not searched. */
export function withoutOpponentToken(isToken: (token: Token) => boolean): AiCapabilityLevel["lookahead"] {
  return {
    keepOpponentOption(_state: GameState, msg: ReplayableMessage): boolean {
      if (!(msg instanceof PlaceTokenMessage)) return true;
      const token = msg.getToken();
      return token === null || !isToken(token);
    },
  };
}
