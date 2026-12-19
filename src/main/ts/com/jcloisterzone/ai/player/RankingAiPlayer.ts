import type { GameStatePhaseReducer } from "../../game/GameStatePhaseReducer.js";
import { PortalCapability } from "../../game/capability/PortalCapability.js";
import { AbbeyEndGamePhase } from "../../game/phase/AbbeyEndGamePhase.js";
import { PassMessage } from "../../io/message/PassMessage.js";
import { CommitMessage } from "../../io/message/CommitMessage.js";
import { PlaceTokenConfirmMessage } from "../../io/message/PlaceTokenConfirmMessage.js";
import type { Message } from "../../io/message/Message.js";
import { PlaceTileMessage } from "../../io/message/PlaceTileMessage.js";
import type { ReplayableMessage } from "../../io/message/ReplayableMessage.js";
import type { Player } from "../../Player.js";
import type { GameState } from "../../game/state/GameState.js";
import { AiPlayer } from "../AiPlayer.js";
import type { GameStateRanking } from "../GameStateRanking.js";
import type { AiLevel } from "../capability/AiCapabilities.js";

const MAX_CHAIN = 64;

/** AI that searches all move-chains for the current player's turn-part and keeps the
 *  chain whose resulting state ranks highest. Returns the chain one message per call.
 *  Port of `ai/player/RankingAiPlayer`. */
export abstract class RankingAiPlayer extends AiPlayer {
  private readonly stateRanking: GameStateRanking;
  private readonly phaseReducer: GameStatePhaseReducer;
  private readonly me: Player;
  private messages: ReplayableMessage[] = [];

  constructor(phaseReducer: GameStatePhaseReducer, me: Player, level: AiLevel = "easy") {
    super(level);
    this.phaseReducer = phaseReducer;
    this.me = me;
    this.stateRanking = this.createStateRanking(me);
  }

  protected abstract createStateRanking(me: Player): GameStateRanking;

  override apply(state: GameState): ReplayableMessage {
    if (this.messages.length === 0) {
      let bestSoFar = Number.NEGATIVE_INFINITY;
      const queue: Array<[GameState, ReplayableMessage[]]> = [[state, []]];
      while (queue.length > 0) {
        const [itemState, chain] = queue.shift()!;
        for (const msg of this.getPossibleActions(itemState)) {
          const newChain = chain.concat(msg);
          const dice = this.phaseReducer.getRandomGenerator().getState();
          const newState = this.phaseReducer.apply(itemState, msg as unknown as Message);
          // a move that rolls the dice (the flier's flight, the meteorite, a flock's new sheep):
          // the real roll will differ from the one of the search, so what would follow cannot
          // be planned. The rest of the turn is searched again from what really happened.
          const rolled =
            !(msg instanceof PlaceTileMessage) && this.phaseReducer.getRandomGenerator().getState() !== dice;
          // The abbey round after the last tile does not end while a player with an abbey
          // passes: the engine walks round the table and asks again (the same player, or the
          // two of them in turn). So a pass is no way out there, and a game of AI players
          // passing would never end: the abbey is placed, in the best hole there is.
          if (msg instanceof PassMessage && itemState.getPhase() instanceof AbbeyEndGamePhase) {
            continue;
          }
          // COMMIT ends the turn part. With the builder the same player goes on, but the next
          // part starts with a tile draw the search cannot know in advance. A token's
          // confirmation is final too.
          let end =
            msg instanceof CommitMessage ||
            msg instanceof PlaceTokenConfirmMessage ||
            newState.getActivePlayer() === null ||
            newState.getActivePlayer()!.getIndex() !== this.me.getIndex() ||
            newState.getTurnPlayer()!.getIndex() !== state.getTurnPlayer()!.getIndex() ||
            // no turn part is this long: a chain that is comes from moves that lead back to
            // where they started, and following it would never end
            newChain.length >= MAX_CHAIN ||
            rolled;
          if (
            !end &&
            msg instanceof PlaceTileMessage &&
            newState.getLastPlaced()!.getTile().hasModifier(PortalCapability.MAGIC_PORTAL)
          ) {
            // hack to avoid bad performance on a Portal tile: rank placement then rank
            // meeple placement separately (may miss a good on-tile meeple placement)
            end = true;
          }
          if (end) {
            const ranking = this.stateRanking.apply(newState);
            if (ranking > bestSoFar) {
              bestSoFar = ranking;
              this.messages = newChain;
            }
          } else {
            queue.push([newState, newChain]);
          }
        }
      }
    }
    const msg = this.messages[0];
    this.messages = this.messages.slice(1);
    return msg;
  }
}
