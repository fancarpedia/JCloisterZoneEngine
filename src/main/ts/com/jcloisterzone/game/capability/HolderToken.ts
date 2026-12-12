import { PlayEventMeta } from "../../event/PlayEvent.js";
import { TokenReceivedEvent } from "../../event/TokenReceivedEvent.js";
import type { Player } from "../../Player.js";
import type { Token } from "../Token.js";
import type { GameState } from "../state/GameState.js";

/**
 * Cleric and Serf (fan expansion): move a holder tile (the Cleric, the Serf) to `player`. The event
 * counts the one tile; `wonWith` (cloisters scored, farmers removed, farm size) goes in its own
 * field, and `decorate` may add the source (the Serf's barn and the farmers it removed).
 */
export function giveHolderToken(
  state: GameState,
  token: Token,
  player: Player,
  wonWith: number,
  decorate?: (ev: TokenReceivedEvent) => void,
): GameState {
  state = state.mapPlayers((ps) => {
    for (const p of ps.getPlayers()) {
      ps = ps.setTokenCount(p.getIndex(), token, p.equals(player) ? 1 : 0);
    }
    return ps;
  });
  const ev = new TokenReceivedEvent(PlayEventMeta.createWithActivePlayer(state), player, token, 1);
  ev.setWonWith(wonWith);
  decorate?.(ev);
  return state.appendEvent(ev);
}
