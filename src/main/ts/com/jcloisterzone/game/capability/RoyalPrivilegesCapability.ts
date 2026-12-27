import { List } from "../../../../io/vavr/SeqTypes.js";
import { Tuple2 } from "../../../../io/vavr/Tuple.js";
import { JavaEnum } from "../../../../lang/JavaEnum.js";
import { Position } from "../../board/Position.js";
import type { BoardPointer } from "../../board/pointer/BoardPointer.js";
import type { Set as VSet } from "../../../../io/vavr/Set.js";
import { ExprItem } from "../../event/ExprItem.js";
import { PlacementCause } from "../../event/PlacementCause.js";
import { PlayEventMeta } from "../../event/PlayEvent.js";
import { PointsExpression } from "../../event/PointsExpression.js";
import { RoyalPrivilegesRedealtEvent, type RoyalPrivilegesRedealReason } from "../../event/RoyalPrivilegesRedealtEvent.js";
import { ReceivedPoints, type ScoredMeeple } from "../../event/ScoreEvent.js";
import { Follower } from "../../figure/Follower.js";
import type { Player } from "../../Player.js";
import type { RandomGenerator } from "../../random/RandomGenerator.js";
import { AddPoints } from "../../reducers/AddPoints.js";
import { TokenRemovedEvent } from "../../event/TokenRemovedEvent.js";
import { TilePlacementConfirmAction } from "../../action/TilePlacementConfirmAction.js";
import { ActionsState } from "../state/ActionsState.js";
import { Flag } from "../state/Flag.js";
import { Capability } from "../Capability.js";
import { Rule } from "../Rule.js";
import type { Token } from "../Token.js";
import type { GameState } from "../state/GameState.js";
import type { PlacedTile } from "../state/PlacedTile.js";

/**
 * Royal Privileges (CZ fan mini-expansion). Rules: TASK_royal_privileges.md (EngineToTS) with
 * the owner's rulings; the PDF "Rules - Royal Privileges - ENG".
 *
 *  - 15 privilege tokens (6 kinds, `TYPES`) lie in 5 piles on the scoring board, on places
 *    0/10/20/30/40 (dealt round-robin: 3 per pile).
 *  - At the end of every turn part (after the Courier — RoyalPrivilegePlacementPhase) each player
 *    whose score marker stopped on or crossed a pile during the turn part takes that pile's top
 *    token (the last pile crossed) and lays it face down on an EMPTY spot with tiles on at least 2
 *    of its 4 edges. They score 1 point per meeple on the orthogonally adjacent tiles (max 10);
 *    these points never trigger another placement. No legal spot → the token stays in the pile.
 *  - A tile laid on a token's spot reveals it BEFORE the tile is placed: the placement is held
 *    back (`pending`, see Phase.dispatchMessage), the player chooses the token's rotation
 *    (TILE_CONFIRM, which brings a fresh random), the token is revealed and the turn player scores
 *    1 point per meeple in the privileged area it shows (max 10), and only then is the tile placed,
 *    with everything its placement sets off. The token is then out of the game.
 *  - When the last token leaves the scoring board, the revealed tokens are shuffled and dealt
 *    again (also when piles are empty and a token is revealed later). Unturned tokens stay.
 *    Rule `royal-privileges-redeal` = "all-revealed" (large games): only once every token of the
 *    game has been turned over. Each deal writes a RoyalPrivilegesRedealtEvent.
 *
 *  - A meteorite (Meteorites fan expansion) removes every face-down token in its range: nobody scores
 *    it, and it joins the revealed tokens (dealt again with them). A token under the crater tile
 *    itself is revealed and scored first, like under any tile, so it is gone before the impact.
 *
 * Every meeple-shaped figure (any Follower: big, mini, abbot, wagon, mayor, phantom, …) counts
 * as ONE meeple, whoever owns it. Areas continue over empty spots up to the last tile.
 *
 * Hidden information without hidden state: a token's kind is drawn only when it is revealed, from
 * the still-unknown tokens of its generation (tokens dealt together after a shuffle). That is
 * exactly a shuffled stack, and the state JSON never knows a face-down token's kind.
 */
export class RoyalPrivilegesCapability extends Capability<RoyalPrivilegesModel> {
  static readonly simpleName = "RoyalPrivilegesCapability";

  static readonly MAX_POINTS = 10;
  static readonly PILE_PLACES: readonly number[] = [0, 10, 20, 30, 40];
  static readonly BOARD_SIZE = 50;

  /** The token kinds: id, count in the game. Areas are defined in `inArea`. */
  static readonly TYPES: ReadonlyArray<{ id: string; count: number }> = [
    { id: "corner", count: 4 },
    { id: "cross", count: 3 },
    { id: "band-one-way", count: 3 },
    { id: "quadrant", count: 2 },
    { id: "band-both-ways", count: 2 },
    { id: "whole-board", count: 1 },
  ];

  override onStartGame(state: GameState, _random: RandomGenerator): GameState {
    const all = RoyalPrivilegesCapability.TYPES.map((t) => t.count);
    const model: RoyalPrivilegesModel = {
      piles: RoyalPrivilegesCapability.deal(all.reduce((a, b) => a + b, 0)),
      gens: [all],
      board: [],
      removed: all.map(() => 0),
      turnStart: RoyalPrivilegesCapability.scores(state),
      queue: null,
      revealed: [],
      pending: null,
    };
    return this.setModel(state, model);
  }

  /** A new turn part starts: its crossing window starts from these scores. */
  override onTurnPartCleanUp(state: GameState): GameState {
    return this.updateModel(state, (m) => ({ ...m, turnStart: RoyalPrivilegesCapability.scores(state), queue: null }));
  }

  /** The impact removes the face-down tokens in its range, unscored. */
  override onMeteoriteImpact(state: GameState, _pt: PlacedTile, positions: VSet<Position>): GameState {
    const hit = this.getModel(state).board.filter((b) => positions.contains(b.pos));
    if (hit.length === 0) return state;
    const random = state.getPhase()!.getRandom();
    for (const token of hit) {
      // its kind is drawn as for a reveal, but shown to nobody (not in `revealed`)
      const type = RoyalPrivilegesCapability.drawType(this.getModel(state), token, random);
      state = this.updateModel(state, (m) => RoyalPrivilegesCapability.takeOffBoard(m, token, type));
      state = state.appendEvent(
        new TokenRemovedEvent(
          PlayEventMeta.createWithActivePlayer(state),
          RoyalPrivilegesCapability.RoyalPrivilegeToken.ROYAL_PRIVILEGE,
          token.pos,
          1,
          true,
          PlacementCause.rule("meteorite"),
        ),
      );
    }
    return RoyalPrivilegesCapability.redealIfDue(state, hit[hit.length - 1]!.pos, state.getTurnPlayer()!, true);
  }

  // ---- static helpers (pure) ----

  /** Draw the kind (index into TYPES) of a face-down token from its deal's still-unknown tokens. */
  private static drawType(m: RoyalPrivilegesModel, token: BoardPrivilege, random: RandomGenerator): number {
    const pool = m.gens[token.gen];
    let pick = random.getNextInt(pool.reduce((a, b) => a + b, 0));
    let type = 0;
    while (pick >= pool[type]) {
      pick -= pool[type];
      type++;
    }
    return type;
  }

  /** The model once `token`, of kind `type`, left the board for the tokens out of the game. */
  private static takeOffBoard(m: RoyalPrivilegesModel, token: BoardPrivilege, type: number): RoyalPrivilegesModel {
    return {
      ...m,
      gens: m.gens.map((g, i) => (i === token.gen ? g.map((c, t) => (t === type ? c - 1 : c)) : g)),
      removed: m.removed.map((c, t) => (t === type ? c + 1 : c)),
      board: m.board.filter((b) => !b.pos.equals(token.pos)),
    };
  }

  static getModel(state: GameState): RoyalPrivilegesModel | null {
    if (!state.hasCapability(RoyalPrivilegesCapability as never)) return null;
    return state.getCapabilityModel<RoyalPrivilegesModel>(RoyalPrivilegesCapability as never) ?? null;
  }

  static scores(state: GameState): number[] {
    return state.getPlayers().getScore().toArray();
  }

  /** `total` tokens dealt one at a time onto 0, 10, 20, 30, 40, 0, 10, … → pile counts. */
  static deal(total: number): number[] {
    const piles = RoyalPrivilegesCapability.PILE_PLACES.map(() => 0);
    for (let i = 0; i < total; i++) piles[i % piles.length] += 1;
    return piles;
  }

  /**
   * The pile (index into PILE_PLACES) a score move from `from` to `to` takes a token from: the
   * LAST non-empty pile whose place the marker stopped on or crossed (scores `from+1 … to`, mod 50).
   * Null when it did not move forward or reached no non-empty pile.
   */
  static crossedPile(from: number, to: number, piles: readonly number[]): number | null {
    for (let s = to; s > from; s--) {
      const place = ((s % RoyalPrivilegesCapability.BOARD_SIZE) + RoyalPrivilegesCapability.BOARD_SIZE) %
        RoyalPrivilegesCapability.BOARD_SIZE;
      const idx = RoyalPrivilegesCapability.PILE_PLACES.indexOf(place);
      if (idx >= 0 && piles[idx] > 0) return idx;
    }
    return null;
  }

  /**
   * Is the offset (dx east, dy south — board coordinates) from the token inside the privileged
   * area of `typeId` lying in `rotation` (quarter turns clockwise)? The token's own spot never is.
   * Canonical (rotation 0) shapes, n = north (= -dy):
   *   corner          — its column northward + its row eastward (two rays)
   *   cross           — its whole row + its whole column
   *   band-one-way    — three columns (dx -1..1) southward, its own row included
   *   quadrant        — everything north and/or east of it (dx >= 0, n >= 0)
   *   band-both-ways  — three columns (dx -1..1), north and south
   *   whole-board     — every tile
   */
  static inArea(typeId: string, rotation: number, dx: number, dy: number): boolean {
    if (dx === 0 && dy === 0) return false;
    // undo the token's clockwise rotation: rotate the offset counter-clockwise `rotation` times
    // (east → north): (x, y) → (y, -x) in board coordinates (y grows southward)
    let x = dx;
    let y = dy;
    for (let i = 0; i < ((rotation % 4) + 4) % 4; i++) {
      const nx = y;
      const ny = -x;
      x = nx;
      y = ny;
    }
    const n = -y;
    switch (typeId) {
      case "corner":
        return (x === 0 && n > 0) || (n === 0 && x > 0);
      case "cross":
        return x === 0 || n === 0;
      case "band-one-way":
        return Math.abs(x) <= 1 && n <= 0;
      case "quadrant":
        return x >= 0 && n >= 0;
      case "band-both-ways":
        return Math.abs(x) <= 1;
      case "whole-board":
        return true;
      default:
        throw new Error("Unknown royal privilege " + typeId);
    }
  }

  /** The placed-tile positions in a token's privileged area. */
  static areaPositions(state: GameState, pos: Position, typeId: string, rotation: number): Position[] {
    const out: Position[] = [];
    for (const t of state.getPlacedTiles()) {
      const p = t._1;
      if (RoyalPrivilegesCapability.inArea(typeId, rotation, p.x - pos.x, p.y - pos.y)) out.push(p);
    }
    return out;
  }

  /** The meeples (any Follower, any owner) standing on `positions`, each counted once. */
  static meeplesOn(state: GameState, positions: Position[]): ScoredMeeple[] {
    const out: ScoredMeeple[] = [];
    for (const t of state.getDeployedMeeples()) {
      if (!(t._1 instanceof Follower)) continue;
      const p = t._2.getPosition();
      if (positions.some((q) => q.equals(p))) out.push(new Tuple2(t._1 as Follower, t._2) as ScoredMeeple);
    }
    return out;
  }

  /** Empty spots a token may be laid on: no tile, no token yet, tiles on >= 2 of its 4 edges. */
  static placementOptions(state: GameState): Position[] {
    const model = RoyalPrivilegesCapability.getModel(state);
    const taken = model === null ? [] : model.board.map((b) => b.pos);
    const seen = new globalThis.Map<string, Position>();
    for (const t of state.getPlacedTiles()) {
      for (const adj of Position.ADJACENT.values()) {
        const p = t._1.add(adj);
        const key = p.x + "," + p.y;
        if (seen.has(key) || state.getPlacedTile(p) !== null) continue;
        if (taken.some((q) => q.equals(p))) continue;
        let n = 0;
        for (const a of Position.ADJACENT.values()) {
          if (state.getPlacedTile(p.add(a)) !== null) n++;
        }
        if (n >= 2) seen.set(key, p);
      }
    }
    return [...seen.values()];
  }

  /**
   * Award min(meeples, 10) to `player` as one score event carrying the counted meeples. Nothing
   * counted brings no score event, except for the turn player (whose 0 still tells the history
   * that the token was laid / turned over for nothing).
   */
  static award(state: GameState, player: Player, name: string, source: Position, meeples: ScoredMeeple[]): GameState {
    const points = Math.min(meeples.length, RoyalPrivilegesCapability.MAX_POINTS);
    if (points === 0 && player.getIndex() !== state.getTurnPlayer()?.getIndex()) return state;
    const expr = new PointsExpression(name, new ExprItem(meeples.length, "meeples", points));
    const rp = new ReceivedPoints(expr, player, source as unknown as BoardPointer, List.ofAll(meeples) as List<ScoredMeeple>);
    return new AddPoints(rp, false).apply(state);
  }

  /**
   * Deal the revealed (out of game) tokens to the scoreboard again when it is due: every pile is
   * empty, something was revealed since the last deal, and — with rule `royal-privileges-redeal`
   * = "all-revealed" — no face-down token is left on the board. `trigger` / `player`: the token
   * just laid (`fromReveal` false) or turned over, and who did it. Writes the event when it deals.
   */
  static redealIfDue(state: GameState, trigger: Position, player: Player, fromReveal: boolean): GameState {
    const m = RoyalPrivilegesCapability.getModel(state);
    if (m === null || m.piles.some((c) => c > 0)) return state;
    const total = m.removed.reduce((a, b) => a + b, 0);
    if (total === 0) return state;
    const allRevealed = state.getStringRule(Rule.ROYAL_PRIVILEGES_REDEAL) === "all-revealed";
    if (allRevealed && m.board.length > 0) return state;
    const piles = RoyalPrivilegesCapability.deal(total);
    state = state.mapCapabilityModel<RoyalPrivilegesModel>(RoyalPrivilegesCapability as never, (mm) => ({
      ...mm,
      piles,
      gens: [...mm.gens, mm.removed],
      removed: mm.removed.map(() => 0),
    }));
    const reason: RoyalPrivilegesRedealReason = allRevealed
      ? "all-revealed"
      : fromReveal ? "revealed-while-empty" : "scoreboard-empty";
    return state.appendEvent(
      new RoyalPrivilegesRedealtEvent(PlayEventMeta.createWithoutPlayer(), reason, trigger, player.getIndex(), piles, total),
    );
  }

  /** The token on the board at `pos`, or null. */
  static boardTokenAt(state: GameState, pos: Position): BoardPrivilege | null {
    const m = RoyalPrivilegesCapability.getModel(state);
    return m === null ? null : (m.board.find((b) => b.pos.equals(pos)) ?? null);
  }

  /**
   * Lay a token from pile `pileIdx` on `pos` for `player`: the token joins the board (the pile's
   * generation is the newest one), the player scores the meeples on the adjacent tiles, and an
   * emptied scoring board is re-dealt.
   */
  static place(state: GameState, player: Player, pileIdx: number, pos: Position): GameState {
    state = state.mapCapabilityModel<RoyalPrivilegesModel>(RoyalPrivilegesCapability as never, (m) => {
      const piles = m.piles.slice();
      piles[pileIdx] -= 1;
      return { ...m, piles, board: [...m.board, { pos, gen: m.gens.length - 1 }] };
    });
    const adjacent = [...Position.ADJACENT.values()].map((a) => pos.add(a)).filter((p) => state.getPlacedTile(p) !== null);
    state = RoyalPrivilegesCapability.award(
      state,
      player,
      "royal-privilege.placed",
      pos,
      RoyalPrivilegesCapability.meeplesOn(state, adjacent),
    );
    return RoyalPrivilegesCapability.redealIfDue(state, pos, player, false);
  }

  /** A token was revealed at `pos`: the tile lying there was laid on a token. */
  static revealedAt(state: GameState, pos: Position): boolean {
    return RoyalPrivilegesCapability.getModel(state)?.revealed.some((r) => r.pos.equals(pos)) ?? false;
  }

  /** The tile placement held back until the token under it is revealed, or null. */
  static getPending(state: GameState): PendingPlacement | null {
    return RoyalPrivilegesCapability.getModel(state)?.pending ?? null;
  }

  /**
   * Hold back the placement `message` of a tile on the token at `pos`: keep it (with the actions it
   * answered) and ask the active player for the token's rotation instead. The board is unchanged.
   */
  static deferPlacement(state: GameState, pos: Position, message: unknown): GameState {
    const actions = state.getPlayerActions();
    state = state.mapCapabilityModel<RoyalPrivilegesModel>(RoyalPrivilegesCapability as never, (m) => ({
      ...m,
      pending: { pos, message, actions },
    }));
    return state.setPlayerActions(new ActionsState(state.getActivePlayer()!, new TilePlacementConfirmAction(true), false));
  }

  /**
   * The rotation was chosen: reveal the token under the held-back placement and give back the
   * actions it answered, so the placement message can now be applied as if just sent.
   */
  static revealPending(
    state: GameState,
    random: RandomGenerator,
    rotation: number | null,
  ): { state: GameState; message: unknown } {
    const pending = RoyalPrivilegesCapability.getPending(state)!;
    // The player chooses the axis only (owner ruling 2026-12-12): 0 vertical, 1 horizontal. 2 and 3
    // are still accepted for replays from the 7.4.0 alphas, whose app sent the screen direction;
    // refuse them once those are gone (EngineToTS/TASK_message_rules_table.md, clean-up).
    if (rotation !== null && !(Number.isInteger(rotation) && rotation >= 0 && rotation <= 3)) {
      throw new Error("Invalid royal privilege rotation " + String(rotation));
    }
    state = RoyalPrivilegesCapability.reveal(state, random, pending.pos, rotation);
    state = state.mapCapabilityModel<RoyalPrivilegesModel>(RoyalPrivilegesCapability as never, (m) => ({
      ...m,
      pending: null,
    }));
    // the reveal commits the tile as it lies: no more turning it (and a crater on the token rolls
    // its impact die without asking - TilePlacementConfirmPhase)
    state = state.addFlag(Flag.TILE_ROTATION_DISALLOWED);
    return { state: state.setPlayerActions(pending.actions), message: pending.message };
  }

  /**
   * Reveal the token at `pos`, where the turn player is laying a tile (with the confirmation's
   * fresh random): draw its kind from its generation's unknown tokens, turn it `rotation` quarter
   * turns (the player's choice; drawn at random when null — older games), score the area for the
   * turn player, and take the token out of the game.
   */
  static reveal(state: GameState, random: RandomGenerator, pos: Position, chosenRotation: number | null = null): GameState {
    const token = RoyalPrivilegesCapability.boardTokenAt(state, pos);
    if (token === null) return state;
    const type = RoyalPrivilegesCapability.drawType(RoyalPrivilegesCapability.getModel(state)!, token, random);
    const rotation = chosenRotation ?? random.getNextInt(4);
    const typeId = RoyalPrivilegesCapability.TYPES[type].id;

    state = state.mapCapabilityModel<RoyalPrivilegesModel>(RoyalPrivilegesCapability as never, (mm) => ({
      ...RoyalPrivilegesCapability.takeOffBoard(mm, token, type),
      revealed: [...mm.revealed, { pos, type: typeId, rotation }],
    }));
    const area = RoyalPrivilegesCapability.areaPositions(state, pos, typeId, rotation).filter((p) => !p.equals(pos));
    state = RoyalPrivilegesCapability.award(
      state,
      state.getTurnPlayer()!,
      "royal-privilege." + typeId,
      pos,
      RoyalPrivilegesCapability.meeplesOn(state, area),
    );
    return RoyalPrivilegesCapability.redealIfDue(state, pos, state.getTurnPlayer()!, true);
  }
}

/** A face-down token on the board; `gen` = the deal it came from (index into `gens`). */
export interface BoardPrivilege {
  readonly pos: Position;
  readonly gen: number;
}

/** Immutable capability model (always replaced, never mutated). */
export interface RoyalPrivilegesModel {
  /** Tokens left in each pile, by index into PILE_PLACES (0, 10, 20, 30, 40). */
  readonly piles: readonly number[];
  /** Per deal ("generation"): the still-unknown tokens of that deal, counts by TYPES index. */
  readonly gens: ReadonlyArray<readonly number[]>;
  /** Face-down tokens on the board. */
  readonly board: readonly BoardPrivilege[];
  /** Tokens out of the game (revealed, or removed by a meteorite) since the last deal, counts by TYPES index. */
  readonly removed: readonly number[];
  /** Every player's score when the current turn part started (the crossing window). */
  readonly turnStart: readonly number[];
  /** Players still to place a token this turn part (turn order from the turn player); null = not
   *  computed yet for this turn part. */
  readonly queue: ReadonlyArray<{ readonly player: number; readonly from: number; readonly to: number }> | null;
  /** Every reveal of the game, for the client (position, kind, rotation). */
  readonly revealed: ReadonlyArray<{ readonly pos: Position; readonly type: string; readonly rotation: number }>;
  /** A tile placement on a token, held back until the token is revealed; null = none. */
  readonly pending?: PendingPlacement | null;
}

/** A tile placement waiting for the reveal of the token at `pos`: the placement message and the
 *  actions it answered (given back before it is applied). */
export interface PendingPlacement {
  readonly pos: Position;
  readonly message: unknown;
  readonly actions: ActionsState | null;
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace RoyalPrivilegesCapability {
  export class RoyalPrivilegeToken extends JavaEnum implements Token {
    static readonly ROYAL_PRIVILEGE = new RoyalPrivilegeToken("ROYAL_PRIVILEGE", 0);
    private static readonly VALUES: readonly RoyalPrivilegeToken[] = [RoyalPrivilegeToken.ROYAL_PRIVILEGE];
    static values(): readonly RoyalPrivilegeToken[] {
      return RoyalPrivilegeToken.VALUES;
    }
  }
}

Capability.register(RoyalPrivilegesCapability);
