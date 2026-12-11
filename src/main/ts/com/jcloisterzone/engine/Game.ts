import { List } from "../../../io/vavr/SeqTypes.js";
import { UndoHistoryItem } from "../game/UndoHistoryItem.js";
import type { ReplayableMessage } from "../io/message/ReplayableMessage.js";
import type { GameState } from "../game/state/GameState.js";

/** Holds the current state plus the replay log and an undo stack. Port of Game.java. */
export class Game {
  private state!: GameState;
  private replay: List<ReplayableMessage> = List.empty<ReplayableMessage>();
  private undoHistory: List<UndoHistoryItem> = List.empty<UndoHistoryItem>();
  /** Who moved since the last random: nobody yet, one player's index, or "many" once a second
   *  player moved (a crop circle or wagon round in someone else's turn). With "many", UNDO is refused
   *  although save points exist, matching the server. Each save point keeps the value it had, so an
   *  UNDO restores it together with the state. */
  private moversSinceRandom: number | "many" | null = null;
  private undoMovers: List<number | "many" | null> = List.empty<number | "many" | null>();

  replaceState(state: GameState): void {
    this.state = state;
  }

  markUndo(): void {
    this.undoHistory = this.undoHistory.prepend(
      new UndoHistoryItem(this.state, this.replay),
    ) as List<UndoHistoryItem>;
    this.undoMovers = this.undoMovers.prepend(this.moversSinceRandom) as List<number | "many" | null>;
  }

  clearUndo(): void {
    this.undoHistory = List.empty<UndoHistoryItem>();
    this.undoMovers = List.empty<number | "many" | null>();
  }

  /** Record an applied move: a random (or a Royal Privilege token) starts over, otherwise `mover`
   *  (the player who was active) is added. */
  recordMove(startsOver: boolean, mover: number | null): void {
    if (startsOver) this.moversSinceRandom = null;
    else if (mover === null) return;
    else if (this.moversSinceRandom === null) this.moversSinceRandom = mover;
    else if (this.moversSinceRandom !== mover) this.moversSinceRandom = "many";
  }

  isUndoAllowed(): boolean {
    return !this.isUndoBlocked() && !this.undoHistory.isEmpty();
  }

  isUndoBlocked(): boolean {
    return this.moversSinceRandom === "many";
  }

  getUndoDepth(): number {
    return this.undoHistory.size();
  }

  /** The snapshot a single UNDO would restore, without consuming it. */
  peekUndo(): UndoHistoryItem | null {
    return this.undoHistory.isEmpty() ? null : this.undoHistory.head();
  }

  /** The undo stack, newest first. */
  getUndoHistory(): UndoHistoryItem[] {
    return this.undoHistory.toArray();
  }

  undo(): void {
    if (this.undoHistory.isEmpty()) {
      throw new Error("IllegalState: nothing to undo");
    }
    const head = this.undoHistory.head();
    this.undoHistory = this.undoHistory.tail() as List<UndoHistoryItem>;
    this.moversSinceRandom = this.undoMovers.head();
    this.undoMovers = this.undoMovers.tail() as List<number | "many" | null>;
    this.replay = head.getReplay();
    this.replaceState(head.getState());
  }

  getReplay(): List<ReplayableMessage> {
    return this.replay;
  }

  setReplay(replay: List<ReplayableMessage>): void {
    this.replay = replay;
  }

  getState(): GameState {
    return this.state;
  }
}
