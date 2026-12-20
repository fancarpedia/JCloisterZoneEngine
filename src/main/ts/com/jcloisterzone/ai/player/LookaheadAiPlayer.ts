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
import type { AiLevel } from "../capability/AiCapabilities.js";
import { AiTuning } from "../capability/AiTuning.js";
import { CapabilityRanking } from "../capability/CapabilityRanking.js";
import { ParallelSearchHost, type SearchPlan, type TaskResult } from "./ParallelSearch.js";

/** No turn part is this long (see RankingAiPlayer). */
const MAX_CHAIN = 64;
/** How far and how wide a look-ahead player searches. */
export interface LookaheadConfig {
  /** How many of the best chains get the look-ahead. */
  chains: number;
  /** How many different next tiles the opponent is tried with. */
  tileSamples: number;
  /** The opponent's answer: how many of its tile placements get their meeple options searched. */
  opponentBeam: number;
  /** The AI player whose ranking the opponent is assumed to answer by. */
  opponentLevel: AiLevel;
  /** Share of the plain one-turn ranking mixed into the look-ahead score (0: look-ahead only). */
  ownShare: number;
  /** true: the next tiles tried are spread evenly over the tile pack (which lies sorted by kind
   *  of tile), so the samples cover the kinds of tile in their proportions; false: random ones. */
  spreadSamples: boolean;
  /** Over 0: a second pass. The best this many chains of the look-ahead are tried again with
   *  EVERY kind of tile left in the pack (each weighted by how many of it are left) instead of
   *  a few samples, and the best of that pass is played. */
  exactChains: number;
  /** The second pass tries at most this many kinds of tile; a pack with more kinds is sampled
   *  evenly with this many tiles instead. */
  exactKinds: number;
  /** Over 0: a third step. After the opponent's answer the player's own next turn is tried with
   *  this many different tiles, each played by its best move of the plain ranking, and the chain
   *  is scored by the average of those - what the position lets the player do next. */
  ownTiles?: number;
  /** Over 1: the opponent's answer is the one worst for this player among the opponent's best
   *  this many answers (a cautious model of an opponent that searches deeper than its ranking). */
  opponentWorstOf?: number;
  /** Over 0: near the end, when the pack holds at most this many kinds of tile, the next tile
   *  is tried with every kind left (each weighted by its count) instead of `tileSamples`. */
  endKinds?: number;
}

/** A next tile to try: the random that draws it and its weight in the average. */
interface Draw {
  random: number;
  weight: number;
}

interface Candidate {
  chain: ReplayableMessage[];
  /** state before the chain's last message (to re-apply it with another random) */
  before: GameState;
  after: GameState;
  score: number;
}

AiTuning.define({
  lookahead: 1, // EXPERIMENT ONLY: 0 plays the best chain of the plain ranking (no look-ahead)
});

/** An AI player that looks at the opponent's answer: the search of the Medium and the Hard AI
 *  (their widths: {@link LookaheadConfig}).
 *
 *  Every move chain of the current turn part is ranked with the ranking of the player's level.
 *  The best `chains` are then checked one turn deeper: the turn is committed with `tileSamples`
 *  different next tiles, the next player answers greedily by the ranking of `opponentLevel`
 *  from its own side (a capability may say which answers are not worth searching,
 *  `lookahead.keepOpponentOption`), and the chain is scored by the average ranking after that
 *  answer. This catches moves that hand the opponent a cheap steal, join or completion, which
 *  the one-turn search of the Easy AI cannot see. */
export abstract class LookaheadAiPlayer extends AiPlayer {
  private readonly phaseReducer: GameStatePhaseReducer;
  private readonly me: Player;
  private readonly ranking: GameStateRanking;
  private readonly opponentRankings = new Map<number, GameStateRanking>();
  private messages: ReplayableMessage[] = [];
  private readonly config: LookaheadConfig;

  constructor(
    phaseReducer: GameStatePhaseReducer,
    me: Player,
    level: AiLevel,
    config: LookaheadConfig,
  ) {
    super(level);
    this.phaseReducer = phaseReducer;
    this.me = me;
    this.ranking = new CapabilityRanking(me, level);
    this.config = config;
  }

  /** The search widths of this player (a subclass may read them from somewhere else). */
  protected lookahead(): LookaheadConfig {
    return this.config;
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
    const host = ParallelSearchHost.current;
    // (not with a capability whose rating depends on the order of the search)
    if (host === null || this.getAssembly(state).searchInOrder) return this.searchWith(state, null);
    // helper threads: they set the same search up while this thread does
    host.begin({
      level: this.level,
      player: this.me.getIndex(),
      random: this.phaseReducer.getRandomGenerator().getState(),
      tune: { ...AiTuning.tune },
      off: [...AiTuning.off],
    });
    try {
      return this.searchWith(state, (plan) => host.run(plan));
    } finally {
      host.end();
    }
  }

  /** For a helper thread: the tries of the search this player would run from `state` (null:
   *  the search needs none). The helper's reducer random must stand where the searching
   *  thread's stood (SearchRequest.random). */
  planSearch(state: GameState): SearchPlan | null {
    let plan: SearchPlan | null = null;
    this.searchWith(state, (p) => {
      plan = p;
      return null;
    });
    return plan;
  }

  /** The search. With `share`, the tries that start by drawing a tile are handed to it as a
   *  plan; it returns their results (worked out by any thread), or null to stop here (a helper
   *  only wants the plan). Without, everything runs here, one try after the other. Both ways
   *  the same numbers are added in the same order, and the reducer's random ends where it
   *  ends on one thread. */
  private searchWith(
    state: GameState,
    share: ((plan: SearchPlan) => TaskResult[] | null) | null,
  ): ReplayableMessage[] {
    const all = this.candidates(state);
    let best = all[0]!;
    for (const c of all) if (c.score > best.score) best = c;
    const cfg = this.lookahead();
    if (all.length === 1 || cfg.chains <= 1 || AiTuning.tune.lookahead === 0) return best.chain;

    let top = all.slice().sort((a, b) => b.score - a.score).slice(0, cfg.chains);
    // only a COMMIT draws the next tile; anything else ends the same way every time
    const draws = (c: Candidate) => c.chain[c.chain.length - 1] instanceof CommitMessage;
    const sampled: Draw[] = [];
    for (let s = 0; s < cfg.tileSamples; s++) {
      sampled.push({ random: cfg.spreadSamples ? (s + 0.5) / cfg.tileSamples : sampleRandom(state, s), weight: 1 });
    }
    if ((cfg.endKinds ?? 0) > 0 && state.getTilePack() !== null) {
      const kinds = state.getTilePack()!.getDrawKinds();
      if (kinds.length > 0 && kinds.length <= cfg.endKinds!) {
        sampled.length = 0;
        for (const k of kinds) sampled.push({ random: k.random, weight: k.count });
      }
    }
    let first: Array<{ c: Candidate; score: number }>;
    if (share === null || sampled.length === 0) {
      first = top.map((c) => ({ c, score: this.lookAt(c, draws(c) ? sampled : null, cfg) }));
    } else {
      // the tries that draw a tile: chain by chain, tile by tile
      const tries: Array<{ c: Candidate; draw: Draw }> = [];
      for (const c of top) if (draws(c)) for (const draw of sampled) tries.push({ c, draw });
      const random = this.phaseReducer.getRandomGenerator();
      const start = random.getState();
      const results = share({
        signature: [top.length, ...top.map((c) => c.score), ...top.map((c) => c.chain.length)],
        count: tries.length,
        run: (task) => {
          const t = tries[task]!;
          const last = t.c.chain[t.c.chain.length - 1]!;
          random.setRandom(t.draw.random);
          const after = this.phaseReducer.apply(t.c.before, last as unknown as Message);
          const value = this.afterAnswer(after, cfg);
          return { value, random: random.getState() };
        },
      });
      if (results === null) return best.chain;
      // this thread worked tries out too: back to where the random stood before them
      random.setRandom(start);
      // put together as lookAt does it, in its order; a chain that draws no tile is worked
      // out here, with the random where the chain before it left it
      let task = 0;
      first = top.map((c) => {
        let avg: number;
        if (!draws(c)) {
          avg = this.afterAnswer(c.after, cfg);
        } else {
          let sum = 0;
          let weights = 0;
          for (const draw of sampled) {
            const result = results[task++]!;
            sum += draw.weight * result.value;
            weights += draw.weight;
            random.setRandom(result.random);
          }
          avg = sum / weights;
        }
        return { c, score: (1 - cfg.ownShare) * avg + cfg.ownShare * c.score };
      });
    }
    first.sort((a, b) => b.score - a.score);
    if (cfg.exactChains > 0 && first.length > 1 && draws(first[0]!.c)) {
      // second pass: the best chains against every kind of tile left
      top = first.slice(0, cfg.exactChains).map((f) => f.c);
      let bestScore = Number.NEGATIVE_INFINITY;
      for (const c of top) {
        const score = this.lookAt(c, draws(c) ? this.everyKind(c.before, cfg) : null, cfg);
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      return best.chain;
    }
    return first[0]!.c.chain;
  }

  /** The chain's look-ahead score: the ranking after the opponent's answer, averaged over the
   *  next tiles `draws` (null: the chain's end draws no tile). */
  private lookAt(c: Candidate, draws: Draw[] | null, cfg: LookaheadConfig): number {
    let avg: number;
    if (draws === null || draws.length === 0) {
      avg = this.afterAnswer(c.after, cfg);
    } else {
      const last = c.chain[c.chain.length - 1]!;
      let sum = 0;
      let weights = 0;
      for (const draw of draws) {
        // like every engine AI, the look-ahead moves the reducer's random; live play
        // re-seeds it with the next random-carrying message
        this.phaseReducer.getRandomGenerator().setRandom(draw.random);
        const after = this.phaseReducer.apply(c.before, last as unknown as Message);
        sum += draw.weight * this.afterAnswer(after, cfg);
        weights += draw.weight;
      }
      avg = sum / weights;
    }
    return (1 - cfg.ownShare) * avg + cfg.ownShare * c.score;
  }

  /** The ranking after the opponent's answer to `state` - or, with `ownTiles`, the average of
   *  the player's best next turn over that many tiles it may draw after the answer. */
  private afterAnswer(state: GameState, cfg: LookaheadConfig): number {
    const own = cfg.ownTiles ?? 0;
    if (own <= 0) return this.ranking.apply(this.opponentAnswer(state));
    const last: { before: GameState; msg: ReplayableMessage } = { before: state, msg: null as never };
    const answered = this.opponentAnswer(state, last);
    const mine = (s: GameState) =>
      !(s.getPhase() instanceof GameOverPhase) &&
      s.getActivePlayer() !== null &&
      s.getActivePlayer()!.getIndex() === this.me.getIndex();
    // the answer did not end with a draw for me (the game ended, a builder's second part, ...)
    if (last.msg === null || !(last.msg instanceof CommitMessage) || !mine(answered)) {
      return this.ranking.apply(answered);
    }
    let sum = 0;
    for (let i = 0; i < own; i++) {
      this.phaseReducer.getRandomGenerator().setRandom((i + 0.5) / own);
      const drawn = this.phaseReducer.apply(last.before, last.msg as unknown as Message);
      if (!mine(drawn)) {
        sum += this.ranking.apply(drawn);
        continue;
      }
      const options = this.candidates(drawn, this.me, this.ranking, cfg.opponentBeam);
      let best = Number.NEGATIVE_INFINITY;
      for (const o of options) if (o.score > best) best = o.score;
      sum += options.length === 0 ? this.ranking.apply(drawn) : best;
    }
    return sum / own;
  }

  /** Every kind of tile the pack of `state` can bring next, weighted by its count (a pack with
   *  more than `exactKinds` kinds: that many tiles spread evenly over it). */
  private everyKind(state: GameState, cfg: LookaheadConfig): Draw[] {
    const kinds = state.getTilePack()!.getDrawKinds();
    if (kinds.length <= cfg.exactKinds) return kinds.map((k) => ({ random: k.random, weight: k.count }));
    const draws: Draw[] = [];
    for (let s = 0; s < cfg.exactKinds; s++) draws.push({ random: (s + 0.5) / cfg.exactKinds, weight: 1 });
    return draws;
  }

  /** Plays the next opponent's turn greedily by the ranking of `opponentLevel`; stops when it ends. */
  private opponentAnswer(state: GameState, last?: { before: GameState; msg: ReplayableMessage }): GameState {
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
        ranking = new CapabilityRanking(new Player(active.getIndex()), this.lookahead().opponentLevel);
        this.opponentRankings.set(active.getIndex(), ranking);
      }
      const options = this.candidates(s, active, ranking, this.lookahead().opponentBeam, true);
      if (options.length === 0) break;
      let best = options[0]!;
      for (const o of options) if (o.score > best.score) best = o;
      const worstOf = this.lookahead().opponentWorstOf ?? 1;
      if (worstOf > 1 && options.length > 1) {
        let worst = Number.POSITIVE_INFINITY;
        for (const o of options.slice().sort((a, b) => b.score - a.score).slice(0, worstOf)) {
          const mine = this.ranking.apply(o.after);
          if (mine < worst) {
            worst = mine;
            best = o;
          }
        }
      }
      if (last !== undefined) {
        last.before = best.before;
        last.msg = best.chain[best.chain.length - 1]!;
      }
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
