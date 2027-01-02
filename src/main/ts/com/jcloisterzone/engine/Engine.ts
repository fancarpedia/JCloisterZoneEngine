import type { List } from "../../../io/vavr/SeqTypes.js";
import { HashSet } from "../../../io/vavr/Set.js";
import { GameStatePhaseReducer } from "../game/GameStatePhaseReducer.js";
import { GameOverPhase } from "../game/phase/GameOverPhase.js";
import { GameStateBuilder } from "../game/state/GameStateBuilder.js";
import type { GameState } from "../game/state/GameState.js";
import { MessageParser } from "../io/MessageParser.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import { isInstanceOfRandomChangingMessage } from "../io/message/RandomChangingMessage.js";
import { AiMessage } from "../io/message/AiMessage.js";
import { MoveNeutralFigureMessage } from "../io/message/MoveNeutralFigureMessage.js";
import { PlaceTokenConfirmMessage } from "../io/message/PlaceTokenConfirmMessage.js";
import { isInstanceOfNonUndoableMessage } from "../io/message/NonUndoableMessage.js";
import { PlaceTileMessage } from "../io/message/PlaceTileMessage.js";
import { PlacePreDrawnMessage } from "../io/message/PlacePreDrawnMessage.js";
import { createAiPlayer, parseAiLevel } from "../ai/AiLevel.js";
import type { AiPlayer } from "../ai/AiPlayer.js";
import { AiTuning } from "../ai/capability/AiTuning.js";
import { LookaheadAiPlayer } from "../ai/player/LookaheadAiPlayer.js";
import {
  ParallelSearchHost,
  type ParallelSearch,
  type SearchPlan,
  type SearchRequest,
} from "../ai/player/ParallelSearch.js";
import { AiCapabilities } from "../ai/capability/index.js";
import { Player } from "../Player.js";
import { createSetupFromMessage } from "./EngineSetup.js";
import { Game } from "./Game.js";
import { tileRotationContext, nextRotation } from "./TileRotation.js";
import { Rotation } from "../board/Rotation.js";
import { StateGsonBuilder } from "./StateGsonBuilder.js";
import { rotateStartConfiguration, type RotatedStart } from "./StartRotation.js";

/**
 * I/O-agnostic port of `Engine.java`'s protocol loop. Feed it one input line at a
 * time via {@link processInput}; it returns the JSON line to emit (or `null` when
 * the protocol produces no output for that input, e.g. in bulk mode).
 *
 * A host (Node CLI, web worker, socket server) wires this to a transport and is
 * responsible for reading files referenced by `%load` (via the `loadFile` hook).
 *
 * Handles `%`-directives, GAME_SETUP, replayable game messages, UNDO, and AI requests
 * (`AiMessage` → the AI of the requested `level`, EasyAiPlayer ("easy", the default),
 * MediumAiPlayer ("medium") or HardAiPlayer ("hard"), computes the move and replies with an AI_MESSAGE;
 * what it knows of the game comes from the AiCapabilities of the game's elements, ai/capability/).
 */
/** Helper threads of a host, for the look-ahead of the Medium and the Hard AI (ParallelSearch).
 *  Each helper runs an Engine of its own as a copy of this one (`setReplica`): the host passes
 *  it every line this engine hands to `feed`, in order. */
export interface EngineHelpers extends ParallelSearch {
  feed(line: string): void;
}

export class Engine {
  private readonly parser = new MessageParser();
  private readonly serializer = new StateGsonBuilder();

  private game: Game | null = null;
  private reducer: GameStatePhaseReducer | null = null;
  private state: GameState | null = null;
  /** Every game message the engine refused (an exception while applying it, or an explicit
   *  ERROR such as an illegal ROTATE_TILE), in order. Published in the serialized state as
   *  `rejected` once non-empty, so a replay host — the client's Test Runner above all — can tell
   *  that recorded moves were skipped instead of reporting the truncated end state as a pass.
   *  Absent when empty, so ordinary states (and the goldens) are unchanged. */
  private readonly rejected: Array<{ type: string; tileId?: string; message: string }> = [];

  private bulk = false;
  /** The host's helper threads (null: none), and whether this engine is itself the copy of
   *  the game inside one. */
  private helpers: EngineHelpers | null = null;
  private replica = false;
  /** The AI player that answered the last AI request, kept with the rest of the turn it planned
   *  (Medium and Hard search the whole turn - tile, meeple, end of turn - at its first step).
   *  `awaiting`: that answer, as it must come back as the next game message. Any other message
   *  drops the player, so the next request searches again from the position as it is. */
  private aiSeat: { key: string; player: AiPlayer; awaiting: string | null } | null = null;
  /** Why GAME_SETUP failed (e.g. a forced draw order naming a tile the pack has not got), or
   *  null. Then there is no game: the host gets an ERROR reply instead of silence — at once, or
   *  on `%bulk off` when the setup came in bulk mode — and the game's moves are ignored. Without
   *  it a host waiting for the setup reply waits forever (the app sat on its take-slot page). */
  private setupError: string | null = null;
  /** Set once the game reaches GameOverPhase. Java's host loop is `while (!gameIsOver)`,
   *  so it stops reading input after the game ends; mirror that here so a trailing
   *  directive/message (e.g. a replay client's final `%bulk off` / `%state`) does NOT
   *  re-emit the final state (which would surface as a duplicate JSON to the client). */
  private over = false;
  /** Who made the moves since the last random (the server's "final" move): the player index,
   *  null while there is none, or "many" once a second player moved. UNDO is allowed only while
   *  one player made them all, as the server (1.82+ undoRefusal) only accepts such an UNDO. */
  private readonly tileDefinitions: string[] = [];

  /** `loadFile` resolves a `%load <arg>` argument to the tile-definition XML text.
   *  Default is identity (the arg already IS the XML). Node hosts pass `readFileSync`. */
  constructor(private readonly loadFile: (arg: string) => string = (s) => s) {}

  /** The host has helper threads for the AI's look-ahead. From now on every line that changes
   *  the game is handed to them too, so set it before the first input. */
  setHelpers(helpers: EngineHelpers | null): void {
    this.helpers = helpers;
  }

  /** This engine is the copy of a game inside a helper thread: it follows the lines of the
   *  main engine, never answers them and never searches a move on an AI request. */
  setReplica(): void {
    this.replica = true;
    this.bulk = true;
  }

  /** In a helper thread: the tries of the search the main engine's AI is running from this
   *  state (null: no look-ahead player, or the search needs no tries). */
  planAiSearch(request: SearchRequest): SearchPlan | null {
    if (this.state === null || this.reducer === null) return null;
    const player = createAiPlayer(parseAiLevel(request.level), this.reducer, new Player(request.player));
    if (!(player instanceof LookaheadAiPlayer)) return null;
    AiTuning.off.clear();
    for (const name of request.off) AiTuning.off.add(name);
    Object.assign(AiTuning.tune, request.tune);
    this.reducer.getRandomGenerator().setRandom(request.random);
    return player.planSearch(this.state);
  }

  /** Process a single input line. Returns the JSON to emit, or null. */
  processInput(line: string): string | null {
    if (line.length === 0) return null;
    if (this.over) return null; // game is over — Java's run loop has already stopped reading
    if (line.charAt(0) === "%") {
      // the helpers need the tile definitions; the other directives ask or set what is ours
      if (this.helpers !== null && (line.startsWith("%load") || line.startsWith("%compat"))) {
        this.helpers.feed(line);
      }
      return this.parseDirective(line);
    }
    if (this.helpers === null) return this.processGameLine(line);
    // the helpers get the line as it is, and then where our random stands after it: an AI
    // request moves the random here and not in a helper, which does not search
    this.helpers.feed(line);
    try {
      return this.processGameLine(line);
    } finally {
      if (this.reducer !== null) this.helpers.feed("%random " + this.reducer.getRandomGenerator().getState());
    }
  }

  private processGameLine(line: string): string | null {
    if (this.game === null) return this.handleGameSetupOrReport(line);
    const rejectedBefore = this.rejected.length;
    try {
      const reply = this.handleMessage(line);
      // refused with an ERROR reply (an illegal ROTATE_TILE)
      if (this.rejected.length > rejectedBefore) this.keepRefusedInStep(line);
      return reply;
    } catch (e) {
      // recorded for the state's `rejected` list, then rethrown as before (the CLI host logs it)
      this.recordRejected(line, e instanceof Error ? e.message : String(e));
      this.keepRefusedInStep(line);
      throw e;
    }
  }

  /**
   * A refused move stays in the game's log: the client and the server store every move before an
   * engine sees it, and every engine refuses it the same way, so a replay stays in step. An UNDO
   * then deletes the LAST stored move — the refused one, when it is last. So the refused move gets
   * an undo point of its own, holding the state as it is: that UNDO takes back nothing on the
   * board, as nothing was applied, and the log and the engine stay together. Without it the UNDO
   * took back the move BEFORE the refused one while the log deleted the refused one, and the
   * stored game no longer replayed (a 7.4 alpha game: the tile turned after the mage moved, then
   * undone - every later move was refused on loading).
   *
   * A refused move carrying a random (COMMIT, TILE_CONFIRM, …) ends undo instead, as the server
   * (undoRefusal) refuses an UNDO after a random. A refused UNDO is no move of the log.
   */
  private keepRefusedInStep(line: string): void {
    if (this.game === null || this.state === null) return;
    let entry: { type?: unknown; player?: unknown; payload?: { random?: unknown } };
    try {
      entry = JSON.parse(line);
    } catch {
      return;
    }
    if (entry.type === "UNDO" || entry.type === "AI") return;
    const random = entry.payload?.random;
    if (random !== undefined && random !== null) {
      this.game.clearUndo();
      this.game.recordMove(true, null);
      return;
    }
    // the state the engine holds now (an implied confirm may have moved it before the refusal)
    this.game.replaceState(this.state);
    this.game.markUndo();
    this.game.recordMove(false, typeof entry.player === "number" ? entry.player : null);
  }

  /** GAME_SETUP, reporting a failure to the host (an ERROR reply) rather than throwing; once it
   *  failed, the moves of that game that follow are ignored. */
  private handleGameSetupOrReport(line: string): string | null {
    if (this.setupError !== null) return null;
    try {
      return this.handleGameSetup(line);
    } catch (e) {
      this.setupError = e instanceof Error ? e.message : String(e);
      // `#`-prefixed: a diagnostic for the host's log — the ERROR reply is what tells the user
      console.error("#error GAME_SETUP failed: " + (e instanceof Error && e.stack ? e.stack : this.setupError));
      return this.bulk ? null : this.setupErrorReply();
    }
  }

  /** The ERROR reply for a failed GAME_SETUP (see {@link errorReply}). */
  private setupErrorReply(): string {
    return Engine.errorReply("game-setup", "Game setup failed: " + this.setupError, { error: this.setupError });
  }

  /**
   * `{type:"ERROR", payload:{code, message, params?}}` - the one shape of every engine error.
   * `code` is a stable id: the client shows the locale text `errors.<code>` (filled with `params`)
   * when its locale has it, and the English `message` otherwise.
   */
  private static errorReply(code: string, message: string, params?: Record<string, unknown>): string {
    return JSON.stringify({
      type: "ERROR",
      payload: params === undefined ? { code, message } : { code, message, params },
    });
  }

  /** `{ type, tileId?, message }` — the tile id when the refused message carried one (e.g. the
   *  abbey `AM/A` of a refused PLACE_TILE), so a test can name exactly what it expects refused. */
  private recordRejected(line: string, message: string): void {
    let type = "?";
    let tileId: string | undefined;
    try {
      const entry = JSON.parse(line) as { type?: unknown; payload?: { tileId?: unknown } };
      type = String(entry.type ?? "?");
      if (typeof entry.payload?.tileId === "string") tileId = entry.payload.tileId;
    } catch {
      // not JSON — keep "?"
    }
    this.rejected.push(tileId === undefined ? { type, message } : { type, tileId, message });
  }

  private parseDirective(line: string): string | null {
    const sep = line.indexOf(" ");
    const directive = sep < 0 ? line : line.substring(0, sep);
    const value = sep < 0 ? null : line.substring(sep + 1).trim();
    switch (directive) {
      case "%bulk":
        this.bulk = value === "on";
        // `%bulk off` flushes the current state once — or says the game could not be set up
        if (!this.bulk && this.setupError !== null) return this.setupErrorReply();
        return !this.bulk && this.game !== null ? this.serialize() : null;
      case "%load":
        if (value !== null) this.tileDefinitions.push(this.loadFile(value));
        return null;
      case "%state":
        if (this.setupError !== null) return this.setupErrorReply();
        return this.game !== null ? this.serialize() : null;
      case "%random":
        // from the main engine to its copy in a helper thread: where the random stands
        if (this.replica && this.reducer !== null && value !== null) {
          this.reducer.getRandomGenerator().setRandom(Number(value));
        }
        return null;
      case "%compat":
        // version-compat flag — no behavioural difference ported yet
        return null;
      case "%ai-capabilities":
        // NON-MUTATING query, needs no game: what the AI plays (the manifest of the registered
        // AiCapabilities: the elements and rules they claim, the levels each defines). With a
        // value `<level>` and a game set up: also how this game's AI is assembled at that level.
        return this.serializeAiCapabilities(value);
      case "%placements":
        // NON-MUTATING query: legal placements for a tile id in the CURRENT state. Used by the
        // pre-draw UI to pick position+rotation for a secret hand tile (the tile is in the public
        // pack, so this leaks nothing and never advances/changes state). Output mirrors a
        // TilePlacementAction's `options`: [{ position:[x,y], rotations:[0,90,...] }].
        return this.serializePlacements(value);
      default:
        // unknown directive: Java logs to stderr; host may surface this
        return null;
    }
  }

  private serializeAiCapabilities(level: string | null): string {
    const reply: Record<string, unknown> = { type: "AI_CAPABILITIES", ...AiCapabilities.manifest() };
    if (level !== null && level !== "" && this.state !== null) {
      const assembly = AiCapabilities.assemble(this.state, parseAiLevel(level));
      reply.game = {
        level: assembly.level,
        capabilities: assembly.parts.map((p) => ({ id: p.capability.id, level: p.level })),
      };
    }
    return JSON.stringify(reply);
  }

  /** Legal placements for `tileId` in the current state, without mutating it (the tile is peeked
   *  from the pack and the new pack is discarded). Returns `{type:"PLACEMENTS",tileId,options}`. */
  private serializePlacements(tileId: string | null): string {
    const empty = JSON.stringify({ type: "PLACEMENTS", tileId, options: [] });
    if (this.state === null || tileId === null) return empty;
    try {
      const tile = this.state.getTilePack()!.drawTile(tileId)._1; // peek only — pack not replaced
      const placements = HashSet.ofAll(this.state.getTilePlacements(tile));
      const byPos = new Map<string, { x: number; y: number; rots: number[] }>();
      for (const opt of placements) {
        const p = opt.getPosition();
        const key = `${p.x},${p.y}`;
        let g = byPos.get(key);
        if (!g) {
          g = { x: p.x, y: p.y, rots: [] };
          byPos.set(key, g);
        }
        g.rots.push(opt.getRotation().ordinal() * 90);
      }
      const options = [...byPos.values()].map((g) => ({
        position: [g.x, g.y],
        rotations: g.rots.slice().sort((a, b) => a - b),
      }));
      return JSON.stringify({ type: "PLACEMENTS", tileId, options });
    } catch {
      return empty;
    }
  }

  private handleGameSetup(line: string): string | null {
    const json = JSON.parse(line) as { type?: string; payload?: Record<string, unknown> };
    const payload = json.payload ?? (json as Record<string, unknown>);
    const setupMsg = this.parser.parseSetup(payload);
    const initialRandom = setupMsg.getInitialRandom();

    // a new game turns its starting configuration by a random quarter turn; the turned start goes
    // back to the client in this response (`startRotation`) so the game's setup keeps it
    let rotatedStart: RotatedStart | null = null;
    if (setupMsg.isRandomStartRotation()) {
      rotatedStart = rotateStartConfiguration(setupMsg.getStart(), initialRandom);
      if (rotatedStart !== null) setupMsg.start = rotatedStart.start;
    }

    const setup = createSetupFromMessage(setupMsg);
    this.game = new Game();
    this.reducer = new GameStatePhaseReducer(setup, initialRandom);

    const builder = new GameStateBuilder(
      this.tileDefinitions,
      setup,
      setupMsg.getPlayers(),
      initialRandom,
    );
    const annotations = setupMsg.getGameAnnotations();
    builder.setGameAnnotations(annotations && Object.keys(annotations).length > 0 ? annotations : null);
    const tileOverrides = setupMsg.getTiles();
    builder.setTileOverrides(tileOverrides && Object.keys(tileOverrides).length > 0 ? tileOverrides : null);
    builder.setPlayerSlots(setupMsg.getPlayerSlots());

    let state = builder.createInitialState();
    const firstPhase = this.reducer.getFirstPhase();
    state = state.setPhase(firstPhase);
    state = this.reducer.applyStepResult(firstPhase.enter(state));

    this.state = state;
    this.game.replaceState(state);
    if (this.bulk) return null;
    const out = this.serialize();
    if (rotatedStart === null) return out;
    // append `startRotation` ({ rotation, start: [{ tile, x, y, rotation }] }) to the state object
    const end = out.lastIndexOf("}");
    const startRotation = {
      rotation: rotatedStart.rotation,
      start: rotatedStart.start.map((s) => ({ tile: s.tile, x: s.x, y: s.y, rotation: s.rotation })),
    };
    return out.slice(0, end) + ',"startRotation":' + JSON.stringify(startRotation) + out.slice(end);
  }

  /** A move is the active player's. The servers pass a move on only from the client that owns the
   *  seat `player` names, so a move whose `player` is not the one asked to act comes from somebody
   *  else's seat - and every handler would apply it as the active player's. Checked the same way
   *  while a recorded game is loaded: a refused move stays in the game's log, and a player who
   *  joins later must refuse it too. A move without `player` (an old save) is taken as before, and
   *  so are the two confirmations on which games recorded before 7.4 name the player who acted
   *  last instead of the one who confirms. */
  private requireActivePlayer(entry: { type: string; player?: number | null }): void {
    if (typeof entry.player !== "number") return;
    if (["UNDO", "AI", "COMMIT", "SHEPHERD_CONFIRM"].includes(entry.type)) return;
    const active = this.state?.getActivePlayer() ?? null;
    if (active !== null && active.getIndex() !== entry.player) {
      throw new Error(
        `Not the active player: ${entry.type} for player ${entry.player}, player ${active.getIndex()} is asked to act`,
      );
    }
  }

  private handleMessage(line: string): string | null {
    const entry = JSON.parse(line) as { type: string; payload: Record<string, unknown>; player?: number | null };
    // the AI's planned turn holds only while its own moves come back, one after the other
    if (entry.type !== "AI" && this.aiSeat !== null) {
      if (this.aiSeat.awaiting !== null && Engine.moveKey(entry.type, entry.payload) === this.aiSeat.awaiting) {
        this.aiSeat.awaiting = null;
      } else {
        this.aiSeat = null;
      }
    }

    // UNDO reverts to the last markUndo snapshot (port of Engine.java UndoMessage path)
    if (entry.type === "UNDO") {
      // Never undo into the previous turn. A move that ends a turn clears the undo history (see
      // undoAllowed below), so this only guards against a snapshot that slipped through: stepping
      // back over it would take back the previous turn. Only the moves of the current turn can be
      // undone.
      if (this.game!.isUndoBlocked()) {
        return this.error("UNDO", "undo-player-changed", "Undo is not available, another player moved since the last random");
      }
      const previous = this.game!.peekUndo()?.getState().getTurnPlayer() ?? null;
      const current = this.state!.getTurnPlayer();
      if (previous !== null && current !== null && !previous.equals(current)) {
        return this.error("UNDO", "undo-previous-turn", "Undo is not available, it is the first move of the player's turn");
      }
      this.game!.undo();
      this.state = this.game!.getState();
      return this.bulk ? null : this.serialize();
    }

    // ROTATE_TILE turns the tile that was JUST placed, without taking it off the board first.
    if (entry.type === "ROTATE_TILE") {
      this.requireActivePlayer(entry);
      return this.handleRotateTile(entry.payload);
    }

    const msg = this.parser.parse(entry);
    // A replay from the 7.4.0 alphas: a Royal Privilege token was not confirmed. The confirmation
    // is taken as given before the move that follows it (GameStatePhaseReducer.applyImpliedConfirm);
    // applied here first so the undo record starts over there, as after a random.
    if (!(msg instanceof PlaceTokenConfirmMessage) && !(msg instanceof AiMessage)) {
      const confirmed = this.reducer!.applyImpliedConfirm(this.state!);
      if (confirmed !== this.state) {
        this.aiSeat = null;
        this.state = confirmed;
        this.game!.clearUndo();
        this.game!.recordMove(true, null);
      }
    }
    this.requireActivePlayer(entry);
    const oldActivePlayer = this.state!.getActivePlayer();
    const oldTurnPlayer = this.state!.getTurnPlayer();

    // AI request: compute (but don't apply) the active player's move and reply with an
    // AI_MESSAGE wrapping it. The state is unchanged; the client applies the move itself.
    // (Port of Engine.java's AiMessage branch.) NOTE: the AI search shares the reducer's
    // RandomGenerator and advances it during look-ahead — matching Java; live play resets
    // the RNG via the client-supplied `random` on the next message.
    if (msg instanceof AiMessage) {
      let aiResponse: string | null = null;
      const reqIdx = msg.getPlayer();
      if (this.replica) {
        // a copy in a helper thread: the move is searched in the main engine
      } else if (oldActivePlayer !== null && reqIdx !== null && reqIdx === oldActivePlayer.getIndex()) {
        // `level` of the request picks the AI: "medium" or "hard", else (absent / unknown) the easy one
        try {
          const chosen = this.computeAiMove(parseAiLevel(msg.getLevel()), reqIdx);
          const wire = this.parser.toWire(chosen);
          aiResponse = JSON.stringify({
            type: "AI_MESSAGE",
            payload: { type: wire.type, payload: wire.payload, player: oldActivePlayer.getIndex() },
          });
        } catch (e) {
          const text = e instanceof Error ? e.message : String(e);
          aiResponse = Engine.errorReply("ai-failed", "The AI could not find a move: " + text, { error: text });
        }
      } else {
        // Always answer: the client waits for exactly one reply line to an AI request, so no
        // reply left the AI seat waiting for ever.
        aiResponse = Engine.errorReply("ai-not-on-turn", "The AI was asked for a move of a player who is not on turn", {
          player: reqIdx,
          active: oldActivePlayer?.getIndex() ?? null,
        });
      }
      // undo/replay bookkeeping (state unchanged for an AI request)
      const undoAllowedAi = msg.getRandom() === null && oldActivePlayer !== null;
      if (undoAllowedAi) this.game!.markUndo();
      else this.game!.clearUndo();
      this.game!.replaceState(this.state!);
      this.game!.setReplay(
        this.game!.getReplay().prepend(msg as unknown as ReplayableMessage) as List<ReplayableMessage>,
      );
      return aiResponse;
    }

    // RandomChangingMessage: apply the message's random before reducing
    const isRandomChanging = isInstanceOfRandomChangingMessage(msg);
    const msgRandom = isRandomChanging ? msg.getRandom() : null;
    if (msgRandom !== null && msgRandom !== undefined) {
      this.reducer!.getRandomGenerator().setRandom(msgRandom);
    }

    this.state = this.reducer!.apply(this.state!, msg);

    // Undo is offered while the SAME player is still active and the move didn't
    // consume a (client-supplied) random — i.e. it can be replayed deterministically.
    // A dragon move is never undoable (Java's undoAllowed). (Port of Engine.java.)
    // NOTE: a pre-draw PLACEMENT (PLACE_PREDRAWN) IS undoable — the player may take the tile back
    // and place a different one; the server restores it to the hand. (Only the DRAW is final, and
    // that is a server-side deal that never reaches the engine replay.)
    const newActivePlayer = this.state.getActivePlayer();
    const newTurnPlayer = this.state.getTurnPlayer();
    const isDragonMove =
      msg instanceof MoveNeutralFigureMessage && (msg.getFigureId() ?? "").includes("dragon");
    // A message that declares itself non-undoable (SCORE_FIRST) never leaves an undo point.
    // This matters even though COMMIT has already emptied the stack by the time scoring runs:
    // without it SCORE_FIRST (same player, no random) would push a FRESH undo point and the turn
    // player could retake the choice after seeing what it gave away.
    // A move after which another player's turn has begun is never undoable either: a turn ends
    // with a COMMIT, whose random already clears the history, but an old replay's Royal Privilege
    // token ended it with a PLACE_TOKEN (see above).
    const sameTurn =
      oldTurnPlayer === null ? newTurnPlayer === null : newTurnPlayer !== null && newTurnPlayer.equals(oldTurnPlayer);
    const undoAllowed =
      (!isRandomChanging || msgRandom === null || msgRandom === undefined) &&
      newActivePlayer !== null &&
      oldActivePlayer !== null &&
      newActivePlayer.equals(oldActivePlayer) &&
      sameTurn &&
      !isDragonMove &&
      !isInstanceOfNonUndoableMessage(msg);

    if (undoAllowed) this.game!.markUndo();
    else this.game!.clearUndo();
    // Another player moved since the last random (e.g. a crop circle or wagon round in someone
    // else's turn): from then on nobody may undo until the next random, matching the server. The
    // save points stay (ROTATE_TILE turns the placed tile from them), only UNDO is refused.
    // A new turn starts over too: a turn that ended without a random (the Count of Carcassonne's
    // quarter follower and PASS after the COMMIT) must not keep the next player from undoing.
    this.game!.recordMove(
      (msgRandom !== null && msgRandom !== undefined) || !sameTurn,
      oldActivePlayer?.getIndex() ?? null,
    );

    this.game!.replaceState(this.state);
    // every parsed game message is replayable in Stage 0
    this.game!.setReplay(
      this.game!.getReplay().prepend(msg as unknown as ReplayableMessage) as List<ReplayableMessage>,
    );

    const gameOver = this.state.getPhase() instanceof GameOverPhase;
    const result = !this.bulk || gameOver ? this.serialize() : null;
    if (gameOver) this.over = true; // emit the final state once, then ignore further input
    return result;
  }

  /**
   * ROTATE_TILE - turn the tile that is already on the board.
   *
   * A placed tile cannot be turned forward: its edges are already merged into the feature graph.
   * So the rotation is replayed instead. `markUndo` snapshots the state BEFORE each message, so
   * the undo stack still holds the state the tile was laid down from: the rotation re-places the
   * tile from there at the new angle, having first pushed the current (placed-at-the-old-angle)
   * state onto the stack. Each rotation therefore costs one undo step of its own - undo walks
   * back through the angles and only then lifts the tile.
   *
   * `rotation` in the payload is optional; without it the tile moves to the next legal angle.
   * Whether a rotation is allowed at all is decided by tileRotationContext, the same code that
   * tells the client whether to offer it.
   */
  private handleRotateTile(payload: Record<string, unknown>): string | null {
    const ctx = tileRotationContext(this.game!);
    // a single legal angle: published so the client can show the button disabled, never turned
    if (ctx === null || ctx.rotations.length < 2) {
      return this.error("ROTATE_TILE", "rotate-tile-not-possible", "The placed tile cannot be rotated");
    }
    const target = payload.rotation === undefined || payload.rotation === null
      ? nextRotation(ctx)
      : Rotation.valueOf(payload.rotation as string);
    if (!ctx.rotations.some((r) => r.ordinal() === target.ordinal())) {
      return this.error("ROTATE_TILE", "rotate-tile-illegal", "That rotation is not legal here");
    }

    // Re-place the SAME way it was placed. A pre-draw tile came from the player's secret hand and
    // is drawn from the pack by id on placement; sending PLACE_TILE instead would take it down a
    // path that expects the public drawn tile.
    const msg = ctx.preDrawn
      ? new PlacePreDrawnMessage(ctx.tileId, target, ctx.position)
      : new PlaceTileMessage(ctx.tileId, target, ctx.position);

    // push the placed-at-the-old-angle state, so one UNDO comes back to it
    this.game!.markUndo();

    // rebuild from before the placement and lay the tile down again, turned
    this.state = this.reducer!.apply(ctx.base.getState(), msg);
    this.game!.replaceState(this.state);
    this.game!.setReplay(
      ctx.base.getReplay().prepend(msg as unknown as ReplayableMessage) as List<ReplayableMessage>,
    );
    return this.bulk ? null : this.serialize();
  }

  /** Refuse the `type` message: record it in `rejected` and reply with the ERROR (see errorReply). */
  private error(type: string, code: string, message: string, params?: Record<string, unknown>): string | null {
    this.rejected.push({ type, message });
    return this.bulk ? null : Engine.errorReply(code, message, params);
  }

  private serialize(): string {
    const json = this.serializer.serializeGame(this.game!);
    if (this.rejected.length === 0) return json;
    // append `rejected` to the top-level state object
    const end = json.lastIndexOf("}");
    return json.slice(0, end) + ',"rejected":' + JSON.stringify(this.rejected) + json.slice(end);
  }

  /**
   * The AI's move for the active player. The client waits for one reply line to an AI request:
   * a throw here used to leave it without one, and the game stood still for ever. So an AI that
   * fails falls back to a weaker one (the level asked, then the easy one, then the first legal
   * move), each failure logged as a `#`-diagnostic. The search shares the reducer's random
   * generator, which the next random-carrying message sets again, so a failed try leaves nothing
   * behind; the state itself is immutable.
   */
  /** A move as it comes back from the client: type and payload, without what the client adds
   *  (the random, the game id). */
  private static moveKey(type: string, payload: Record<string, unknown> | undefined): string {
    const sorted = (v: unknown): unknown => {
      if (Array.isArray(v)) return v.map(sorted);
      if (v !== null && typeof v === "object") {
        const o: Record<string, unknown> = {};
        for (const k of Object.keys(v as object).sort()) {
          if (k === "random" || k === "gameId") continue;
          o[k] = sorted((v as Record<string, unknown>)[k]);
        }
        return o;
      }
      return v;
    };
    return type + ":" + JSON.stringify(sorted(payload ?? {}));
  }

  private computeAiMove(level: ReturnType<typeof parseAiLevel>, playerIdx: number): ReplayableMessage {
    const tries: Array<[string, () => ReplayableMessage]> = [
      [
        level,
        () => {
          // the host's helper threads share the look-ahead of this try (and of no other)
          ParallelSearchHost.current = this.helpers;
          try {
            // the rest of the turn this seat planned, if nothing else happened since its last move
            const key = `${playerIdx}:${level}`;
            const seat = this.aiSeat;
            const player =
              seat !== null && seat.key === key && seat.awaiting === null
                ? seat.player
                : createAiPlayer(level, this.reducer!, new Player(playerIdx));
            this.aiSeat = null;
            const move = player.apply(this.state!);
            const wire = this.parser.toWire(move);
            this.aiSeat = { key, player, awaiting: Engine.moveKey(wire.type, wire.payload) };
            return move;
          } finally {
            ParallelSearchHost.current = null;
          }
        },
      ],
    ];
    if (level !== "easy") {
      tries.push(["easy", () => createAiPlayer("easy", this.reducer!, new Player(playerIdx)).apply(this.state!)]);
    }
    tries.push([
      "first legal move",
      () => {
        const moves = createAiPlayer("easy", this.reducer!, new Player(playerIdx)).getPossibleActions(this.state!);
        if (moves.isEmpty()) throw new Error("no legal move");
        return moves.head();
      },
    ]);
    let lastError: unknown = null;
    for (const [name, attempt] of tries) {
      try {
        return attempt();
      } catch (e) {
        lastError = e;
        console.error(
          `#error AI (${name}) failed in ${this.state!.getPhase()?.constructor.name}: ` +
            (e instanceof Error && e.stack ? e.stack : String(e)),
        );
      }
    }
    throw lastError;
  }

  /** Bulk mode (`%bulk on`): game messages get no reply line. */
  isBulk(): boolean {
    return this.bulk;
  }

  /** The ERROR reply line for a message the engine threw on (see the CLI host), or null in bulk
   *  mode, where no message gets a reply. */
  failureReply(e: unknown): string | null {
    if (this.bulk) return null;
    const text = e instanceof Error ? e.message : String(e);
    return Engine.errorReply("engine-failed", "The engine could not apply the move: " + text, { error: text });
  }

  /** Current game (for hosts that want direct access / testing). */
  getGame(): Game | null {
    return this.game;
  }
}
