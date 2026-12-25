import type { GameStatePhaseReducer } from "../../game/GameStatePhaseReducer.js";
import { AbbeyEndGamePhase } from "../../game/phase/AbbeyEndGamePhase.js";
import { PassMessage } from "../../io/message/PassMessage.js";
import { GameOverPhase } from "../../game/phase/GameOverPhase.js";
import { PortalCapability } from "../../game/capability/PortalCapability.js";
import type { GameState } from "../../game/state/GameState.js";
import { CommitMessage } from "../../io/message/CommitMessage.js";
import { DeployMeepleMessage } from "../../io/message/DeployMeepleMessage.js";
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
  /** Over 0: a chain that is this many points behind the best one, added up over the next tiles
   *  tried so far, gets no more tiles, and the search stops once one chain is left. 0: every
   *  chain is tried with every tile. (Not with `endKinds` in force: those tiles have weights.) */
  dropBehind?: number;
}

/** A next tile to try: the random that draws it and its weight in the average. */
interface Draw {
  random: number;
  weight: number;
}

/** Works out the tries `tasks` of a plan, in any order on any thread; the results in the order of
 *  `tasks`. `later`: the tries that may be wanted next. null: the search is to stop. */
type ShareTries = (plan: SearchPlan, tasks: number[], later: number[]) => TaskResult[] | null;

interface Candidate {
  /** The last move rolls a die and is rated by the average roll (AiCapabilityLevel.averageRolls). */
  rolls?: boolean;
  chain: ReplayableMessage[];
  /** state before the chain's last message (to re-apply it with another random) */
  before: GameState;
  after: GameState;
  score: number;
}

AiTuning.define({
  distinctChains: 1, // EXPERIMENT ONLY: 0 gives the look-ahead the best chains, the same move twice or not
  lookahead: 1, // EXPERIMENT ONLY: 0 plays the best chain of the plain ranking (no look-ahead)
});

/** An AI player that looks at the opponent's answer: the search of the Medium and the Hard AI
 *  (their widths: {@link LookaheadConfig}).
 *
 *  Every move chain of the current turn part is ranked with the ranking of the player's level.
 *  The best `chains` different ones (round 29: a tile that looks the same turned round is the
 *  same move; base game 50.0 % of 200 against copies counted, no more time) are then checked one turn deeper: the turn is committed with `tileSamples`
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
   *  opponent's answer: moves the capabilities call not worth searching are left out. With
   *  `finishing` the rest of a turn after a roll is searched: another roll in it is taken as it
   *  falls. */
  private candidates(
    state: GameState,
    me: Player = this.me,
    ranking: GameStateRanking = this.ranking,
    beam = 0,
    opponent = false,
    finishing = false,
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
        if (msg instanceof CommitMessage) {
          const random = assembly.turnEndRandom(itemState);
          if (random !== null) this.phaseReducer.getRandomGenerator().setRandom(random);
        }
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
          // a roll in the middle of the turn: rated by the average roll and by what the turn can
          // still do after it (round 37) - a lucky roll would win the comparison without being
          // the better move, and a follower still to place would not count
          const rolls = rolled && !finishing ? assembly.averageRolls(itemState, msg) : 0;
          let score = 0;
          if (rolls === 0) score = ranking.apply(newState);
          for (let i = 0; i < rolls; i++) {
            this.phaseReducer.getRandomGenerator().setRandom((i + 0.5) / rolls);
            const after = this.phaseReducer.apply(itemState, msg as unknown as Message);
            score += ranking.apply(this.finishTurn(after, me, ranking)) / rolls;
          }
          result.push({ chain: newChain, before: itemState, after: newState, score, rolls: rolls > 0 });
        } else {
          queue.push([newState, newChain]);
        }
      }
    }
    return result;
  }

  /** `state` after a roll in the middle of the turn of `me`, with the rest of the turn part played
   *  by its best move, so that the roll is judged like the moves that end the turn. */
  private finishTurn(state: GameState, me: Player, ranking: GameStateRanking): GameState {
    const turn = state.getTurnPlayer()?.getIndex();
    let s = state;
    for (let parts = 0; parts < 3; parts++) {
      if (s.getPhase() instanceof GameOverPhase) break;
      if (s.getActivePlayer()?.getIndex() !== me.getIndex() || s.getTurnPlayer()?.getIndex() !== turn) break;
      let best: Candidate | null = null;
      for (const c of this.candidates(s, me, ranking, 0, false, true)) {
        if (best === null || c.score > best.score) best = c;
      }
      if (best === null) break;
      s = best.after;
      if (best.chain[best.chain.length - 1] instanceof CommitMessage) break;
    }
    return s;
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
      return this.searchWith(state, (plan, tasks, later) => host.run(plan, tasks, later));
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

  /** The search. With `share`, the tries that start by drawing a tile are handed to it, round
   *  by round ({@link lookAtAll}); it returns their results (worked out by any thread), or null
   *  to stop here (a helper only wants the plan). Without, everything runs here, one try after
   *  the other. Both ways the same numbers are added in the same order, and the reducer's random
   *  ends where it ends on one thread. */
  private searchWith(
    state: GameState,
    share: ShareTries | null,
  ): ReplayableMessage[] {
    const all = this.candidates(state);
    let best = all[0]!;
    for (const c of all) if (c.score > best.score) best = c;
    const cfg = this.lookahead();
    if (all.length === 1 || cfg.chains <= 1 || AiTuning.tune.lookahead === 0) return best.chain;

    const sorted = all.slice().sort((a, b) => b.score - a.score);
    let top = AiTuning.tune.distinctChains === 0 ? sorted.slice(0, cfg.chains) : distinctChains(sorted, cfg.chains);
    // a COMMIT draws the next tile and some moves roll a die; anything else ends the same way
    // every time
    const draws = (c: Candidate) => c.rolls === true || c.chain[c.chain.length - 1] instanceof CommitMessage;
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
    const first = this.lookAtAll(top, draws, sampled, cfg, share);
    if (first === null) return best.chain;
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

  /** The look-ahead scores of the chains `top` (null: `share` wants no more than the plan). With
   *  `cfg.dropBehind` the next tiles are tried one after the other, each with the chains still in
   *  the race, and only the chains that stayed to the end are returned. */
  private lookAtAll(
    top: Candidate[],
    draws: (c: Candidate) => boolean,
    sampled: Draw[],
    cfg: LookaheadConfig,
    share: ShareTries | null,
  ): Array<{ c: Candidate; score: number }> | null {
    const score = (c: Candidate, avg: number) => (1 - cfg.ownShare) * avg + cfg.ownShare * c.score;
    const random = this.phaseReducer.getRandomGenerator();
    const entries = top.map((c) => ({ c, drawn: sampled.length > 0 && draws(c), sum: 0, weights: 0, score: 0 }));
    // the tries: chain by chain, tile by tile
    const drawn = entries.filter((e) => e.drawn);
    const plan: SearchPlan = {
      signature: [top.length, ...top.map((c) => c.score), ...top.map((c) => c.chain.length)],
      count: drawn.length * sampled.length,
      run: (task) => {
        const { before, chain, rolls } = drawn[Math.floor(task / sampled.length)]!.c;
        random.setRandom(sampled[task % sampled.length]!.random);
        let after = this.phaseReducer.apply(before, chain[chain.length - 1]! as unknown as Message);
        if (rolls) after = this.finishTurn(after, this.me, this.ranking);
        const value = this.afterAnswer(after, cfg);
        return { value, random: random.getState() };
      },
    };
    const start = random.getState();
    // a chain that draws no tile is worked out once
    const undrawn = () => {
      random.setRandom(start);
      for (const e of entries) if (!e.drawn) e.score = score(e.c, this.afterAnswer(e.c.after, cfg));
    };
    if (plan.count === 0) {
      undrawn();
      return entries;
    }

    const race = (cfg.dropBehind ?? 0) > 0 && sampled.every((d) => d.weight === 1);
    // one round with every tile, or a round for each tile
    const rounds = race ? raceOrder(sampled.length).map((s) => [s]) : [sampled.map((_, s) => s)];
    let left = entries;
    for (const [round, samples] of rounds.entries()) {
      const running = left.filter((e) => e.drawn);
      if (running.length === 0) break;
      const triesOf = (ss: number[]) =>
        running.flatMap((e) => ss.map((sample) => ({ e, sample, task: drawn.indexOf(e) * sampled.length + sample })));
      const tries = triesOf(samples);
      const tasks = tries.map((t) => t.task);
      const results =
        share === null
          ? tasks.map((task) => plan.run(task))
          : share(plan, tasks, rounds.slice(round + 1).flatMap(triesOf).map((t) => t.task));
      if (results === null) return null;
      if (round === 0 && drawn.length < entries.length) undrawn();
      tries.forEach(({ e, sample }, i) => {
        const weight = sampled[sample]!.weight;
        e.sum += weight * results[i]!.value;
        e.weights += weight;
        e.score = score(e.c, e.sum / e.weights);
      });
      // whoever worked the tries out: the random goes on where the last one left it
      random.setRandom(results[results.length - 1]!.random);
      if (race) {
        let lead = Number.NEGATIVE_INFINITY;
        for (const e of left) if (e.score > lead) lead = e.score;
        left = left.filter((e) => (lead - e.score) * (round + 1) <= cfg.dropBehind!);
        if (left.length === 1) break;
      }
    }
    return left;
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

/** The order in which `count` tiles spread over the pack are tried when chains may drop out: the
 *  middle one, then from both ends inwards, so that the first few already span the pack. */
export function raceOrder(count: number): number[] {
  const middle = Math.floor(count / 2);
  const order = count > 0 ? [middle] : [];
  for (let low = 0, high = count - 1; low <= high; low++, high--) {
    for (const s of low === high ? [low] : [low, high]) if (s !== middle) order.push(s);
  }
  return order;
}

/** The best `count` chains that are different moves. A tile that looks the same turned round, and
 *  two followers rated alike on one place, give chains of the same score: the look-ahead would
 *  work out the same answer for each of them, so only the first is kept. (Before: in Under the
 *  Big Top most of the chains looked at were such copies.) */
export function distinctChains(sorted: Candidate[], count: number): Candidate[] {
  const seen = new Set<string>();
  const result: Candidate[] = [];
  for (const c of sorted) {
    if (result.length >= count) break;
    const key = moveKey(c);
    if (key !== null) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    result.push(c);
  }
  return result;
}

/** The place of a tile just placed and its edges as they lie. */
function placementKey(after: GameState, msg: PlaceTileMessage): string {
  return `${String(msg.getPosition())}${after.getPlacedTile(msg.getPosition()!)!.getEdgePattern().mask}`;
}

/** What a chain does to the board, and its score: the place and the edges of the tile, the place
 *  of the follower. null: the chain has a move that is not compared (it counts as different). */
function moveKey(c: Candidate): string | null {
  let key = c.score.toFixed(6);
  for (const msg of c.chain) {
    if (msg instanceof PlaceTileMessage) {
      key += "|" + placementKey(c.after, msg);
    } else if (msg instanceof DeployMeepleMessage) {
      key += `|${String(msg.getPointer())}`;
    } else if (!(msg instanceof PassMessage || msg instanceof CommitMessage)) {
      return null;
    }
  }
  return key;
}

/** A fixed random per (board, sample), so the same position is always searched the same way. */
function sampleRandom(state: GameState, sample: number): number {
  let h = Math.imul(state.getPlacedTiles().size() + 1, 2654435761) ^ Math.imul(sample + 1, 40503);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
