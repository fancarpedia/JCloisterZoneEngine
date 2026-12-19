import type { GameStatePhaseReducer } from "../../game/GameStatePhaseReducer.js";
import { AbbeyEndGamePhase } from "../../game/phase/AbbeyEndGamePhase.js";
import { PassMessage } from "../../io/message/PassMessage.js";
import { GameOverPhase } from "../../game/phase/GameOverPhase.js";
import { PortalCapability } from "../../game/capability/PortalCapability.js";
import type { GameState } from "../../game/state/GameState.js";
import { CommitMessage } from "../../io/message/CommitMessage.js";
import type { Message } from "../../io/message/Message.js";
import { PlaceTileMessage } from "../../io/message/PlaceTileMessage.js";
import { PlaceTokenConfirmMessage } from "../../io/message/PlaceTokenConfirmMessage.js";
import type { ReplayableMessage } from "../../io/message/ReplayableMessage.js";
import { Player } from "../../Player.js";
import { AiPlayer } from "../AiPlayer.js";
import type { GameStateRanking } from "../GameStateRanking.js";
import { CapabilityRanking } from "../capability/CapabilityRanking.js";

/** No turn part is this long (see RankingAiPlayer). */
const MAX_CHAIN = 64;
/** How many of the best chains get the look-ahead. */
const LOOKAHEAD_CHAINS = 6;
/** How many different next tiles the opponent is tried with. */
const TILE_SAMPLES = 3;
/** The opponent's answer: how many of its tile placements get their meeple options searched. */
const OPPONENT_BEAM = 3;

interface Candidate {
  chain: ReplayableMessage[];
  /** state before the chain's last message (to re-apply it with another random) */
  before: GameState;
  after: GameState;
  score: number;
}

/** The "Combo AI": the judgement of the AiCapabilities at their `combo` level (where a capability
 *  defines none: its medium, then its easy level) plus a look at the opponent's answer.
 *
 *  Every move chain of the current turn part is ranked with that ranking. The best
 *  {@link LOOKAHEAD_CHAINS} are then checked one turn deeper: the turn is committed with
 *  {@link TILE_SAMPLES} different next tiles, the next player answers the way the Easy AI would
 *  (greedy by the easy ranking from its own side; a capability's combo level may
 *  say which answers are not worth searching, `lookahead.keepOpponentOption`), and the chain is scored by the average ranking
 *  after that answer. This catches moves that hand the opponent a cheap steal, join or
 *  completion, which the one-turn search of Easy and Medium cannot see.
 *
 *  Measured with scripts/ai-match.mjs (basic game with farmers, 2 players, 80 games, seats
 *  swapped): 58.8% against Medium, +5.5 points a game. About 8x the thinking time of Medium
 *  (~1 s a move in the base game). */
export class ComboAiPlayer extends AiPlayer {
  private readonly phaseReducer: GameStatePhaseReducer;
  private readonly me: Player;
  private readonly ranking: GameStateRanking;
  private readonly opponentRankings = new Map<number, GameStateRanking>();
  private messages: ReplayableMessage[] = [];

  constructor(phaseReducer: GameStatePhaseReducer, me: Player) {
    super("combo");
    this.phaseReducer = phaseReducer;
    this.me = me;
    this.ranking = new CapabilityRanking(me, "combo");
  }

  override apply(state: GameState): ReplayableMessage {
    if (this.messages.length === 0) {
      this.messages = this.search(state);
    }
    const msg = this.messages[0]!;
    this.messages = this.messages.slice(1);
    return msg;
  }

  /** All chains of the current turn part of `me`, ranked at their end by `ranking` (same cut
   *  as RankingAiPlayer). With `beam`, tile placements are ranked first (before any meeple)
   *  and only the best `beam` of them are searched further. With `opponent` the chains are an
   *  opponent's answer: moves the capabilities call not worth searching are left out. */
  private candidates(
    state: GameState,
    me: Player = this.me,
    ranking: GameStateRanking = this.ranking,
    beam = 0,
    opponent = false,
  ): Candidate[] {
    const assembly = this.getAssembly(state);
    const result: Candidate[] = [];
    let queue: Array<[GameState, ReplayableMessage[]]> = [[state, []]];
    if (beam > 0) {
      const first = this.getPossibleActions(state).toArray();
      if (first.length > beam && first.every((m) => m instanceof PlaceTileMessage)) {
        queue = first
          .map((m): [GameState, ReplayableMessage[], number] => {
            const s = this.phaseReducer.apply(state, m as unknown as Message);
            return [s, [m], ranking.apply(s)];
          })
          .sort((a, b) => b[2] - a[2])
          .slice(0, beam)
          .map(([s, c]) => [s, c]);
      }
    }
    while (queue.length > 0) {
      const [itemState, chain] = queue.shift()!;
      for (const msg of this.getPossibleActions(itemState)) {
        if (opponent && !assembly.keepOpponentOption(itemState, msg)) continue;
        // the abbey round after the last tile: a pass is no way out (see RankingAiPlayer)
        if (msg instanceof PassMessage && itemState.getPhase() instanceof AbbeyEndGamePhase) continue;
        const newChain = chain.concat(msg);
        const dice = this.phaseReducer.getRandomGenerator().getState();
        const newState = this.phaseReducer.apply(itemState, msg as unknown as Message);
        // a move that rolled the dice: what follows cannot be planned (see RankingAiPlayer)
        const rolled =
          !(msg instanceof PlaceTileMessage) && this.phaseReducer.getRandomGenerator().getState() !== dice;
        let end =
          rolled ||
          newChain.length >= MAX_CHAIN ||
          msg instanceof CommitMessage ||
          msg instanceof PlaceTokenConfirmMessage ||
          newState.getActivePlayer() === null ||
          newState.getActivePlayer()!.getIndex() !== me.getIndex() ||
          newState.getTurnPlayer()!.getIndex() !== state.getTurnPlayer()!.getIndex();
        if (
          !end &&
          msg instanceof PlaceTileMessage &&
          newState.getLastPlaced()!.getTile().hasModifier(PortalCapability.MAGIC_PORTAL)
        ) {
          end = true;
        }
        if (end) {
          result.push({ chain: newChain, before: itemState, after: newState, score: ranking.apply(newState) });
        } else {
          queue.push([newState, newChain]);
        }
      }
    }
    return result;
  }

  private search(state: GameState): ReplayableMessage[] {
    const all = this.candidates(state);
    let best = all[0]!;
    for (const c of all) if (c.score > best.score) best = c;
    if (all.length === 1 || LOOKAHEAD_CHAINS <= 1) return best.chain;

    const top = all.slice().sort((a, b) => b.score - a.score).slice(0, LOOKAHEAD_CHAINS);
    let bestScore = Number.NEGATIVE_INFINITY;
    for (const c of top) {
      const last = c.chain[c.chain.length - 1]!;
      // only a COMMIT draws the next tile; anything else ends the same way every time
      const samples = last instanceof CommitMessage ? TILE_SAMPLES : 1;
      let sum = 0;
      for (let s = 0; s < samples; s++) {
        let after = c.after;
        if (last instanceof CommitMessage) {
          // like every engine AI, the look-ahead moves the reducer's random; live play
          // re-seeds it with the next random-carrying message
          this.phaseReducer.getRandomGenerator().setRandom(sampleRandom(state, s));
          after = this.phaseReducer.apply(c.before, last as unknown as Message);
        }
        sum += this.ranking.apply(this.opponentAnswer(after));
      }
      const score = sum / samples;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best.chain;
  }

  /** Plays the next opponent's turn the way the easy AI would; stops when it ends. */
  private opponentAnswer(state: GameState): GameState {
    const turn = state.getTurnPlayer();
    if (turn === null || turn.getIndex() === this.me.getIndex()) return state;
    let s = state;
    for (let parts = 0; parts < 4; parts++) {
      if (s.getPhase() instanceof GameOverPhase) break;
      const active = s.getActivePlayer();
      const tp = s.getTurnPlayer();
      if (active === null || tp === null || tp.getIndex() !== turn.getIndex()) break;
      let ranking = this.opponentRankings.get(active.getIndex());
      if (!ranking) {
        ranking = new CapabilityRanking(new Player(active.getIndex()), "easy");
        this.opponentRankings.set(active.getIndex(), ranking);
      }
      const options = this.candidates(s, active, ranking, OPPONENT_BEAM, true);
      if (options.length === 0) break;
      let best = options[0]!;
      for (const o of options) if (o.score > best.score) best = o;
      s = best.after;
    }
    return s;
  }
}

/** A fixed random per (board, sample), so the same position is always searched the same way. */
function sampleRandom(state: GameState, sample: number): number {
  let h = Math.imul(state.getPlacedTiles().size() + 1, 2654435761) ^ Math.imul(sample + 1, 40503);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
