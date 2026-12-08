import { AbstractMessage } from "./AbstractMessage.js";
import type { Message } from "./Message.js";

/** GAME_SETUP — the first message; describes the game configuration. Populated
 *  from the .jcz `setup` block by the MessageParser. */
export class GameSetupMessage extends AbstractMessage implements Message {
  static readonly command = "GAME_SETUP";

  // plain-JSON fields (set by the parser); converted to Vavr collections by GameStateBuilder.
  sets: Record<string, number> = {};
  /** Optional per-tile count overrides (final counts). An entry replaces the count computed
   *  from `sets` for that tile id (0 excludes the tile). Removed tiles stay removed and the
   *  per-tile XML `max` cap still applies. Absent ⇒ behavior identical to sets-only setup. */
  tiles: Record<string, number> | null = null;
  elements: Record<string, unknown> = {};
  rules: Record<string, unknown> = {};
  timer: Record<string, unknown> | null = null;
  players = 0;
  /** Optional: each player's slot (= colour) by player index. Kingdoms hands each player the
   *  Kingdom Palace of their colour. Absent ⇒ slot = player index. */
  playerSlots: number[] | null = null;
  start: GameSetupMessage.PlacedTileItem[] = [];
  gameAnnotations: Record<string, unknown> = {};
  initialRandom = 0;
  /** Optional: turn the whole starting configuration by a random quarter turn (a new game; the
   *  client leaves it off when replaying a game, whose `start` is already the turned one).
   *  Count of Carcassonne configurations are never turned. See engine/StartRotation.ts. */
  randomStartRotation = false;

  getSets(): Record<string, number> {
    return this.sets;
  }
  getTiles(): Record<string, number> | null {
    return this.tiles;
  }
  getElements(): Record<string, unknown> {
    return this.elements;
  }
  getRules(): Record<string, unknown> {
    return this.rules;
  }
  getTimer(): Record<string, unknown> | null {
    return this.timer;
  }
  getPlayers(): number {
    return this.players;
  }
  getPlayerSlots(): number[] | null {
    return this.playerSlots;
  }
  getStart(): GameSetupMessage.PlacedTileItem[] {
    return this.start;
  }
  getGameAnnotations(): Record<string, unknown> {
    return this.gameAnnotations;
  }
  getInitialRandom(): number {
    return this.initialRandom;
  }
  isRandomStartRotation(): boolean {
    return this.randomStartRotation;
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace GameSetupMessage {
  /** A start tile to pre-place on the board. */
  export class PlacedTileItem {
    tile = "";
    x = 0;
    y = 0;
    rotation = 0;

    getTile(): string {
      return this.tile;
    }
    getX(): number {
      return this.x;
    }
    getY(): number {
      return this.y;
    }
    getRotation(): number {
      return this.rotation;
    }
  }
}
