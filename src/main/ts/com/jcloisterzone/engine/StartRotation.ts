import { Position } from "../board/Position.js";
import { Rotation } from "../board/Rotation.js";
import { GameSetupMessage } from "../io/message/GameSetupMessage.js";
import { RandomGenerator } from "../random/RandomGenerator.js";

/** Tiles of a starting configuration that is never turned: Count of Carcassonne (the city of
 *  Carcassonne is laid out as printed, the River / Wind Rose tiles joined to it included). */
const FIXED_CONFIGURATION_TILE_PREFIX = "CO/";

export interface RotatedStart {
  /** degrees clockwise: 0, 90, 180 or 270 */
  rotation: number;
  start: GameSetupMessage.PlacedTileItem[];
}

/**
 * A new game turns its whole starting configuration by a random quarter turn (GAME_SETUP
 * `randomStartRotation`): every tile's position is turned clockwise around 0,0 and the same
 * quarter turn is added to the tile's own rotation, so the tiles still join exactly as defined.
 *
 * The turn comes from the game's `initialRandom` (its own generator, the game's draws are not
 * touched), so every player's engine turns it the same way. Returns null when the configuration
 * is not turned (empty, or a Count of Carcassonne one).
 */
export function rotateStartConfiguration(
  start: GameSetupMessage.PlacedTileItem[],
  initialRandom: number,
): RotatedStart | null {
  if (start.length === 0) return null;
  if (start.some((s) => s.getTile().startsWith(FIXED_CONFIGURATION_TILE_PREFIX))) return null;

  const degrees = new RandomGenerator(initialRandom).getNextInt(4) * 90;
  const rot = Rotation.valueOf("R" + degrees);
  const rotated = start.map((s) => {
    const pos = new Position(s.getX(), s.getY()).rotateCW(rot);
    const item = new GameSetupMessage.PlacedTileItem();
    item.tile = s.getTile();
    // `|| 0` folds a -0 from the turn into a plain 0
    item.x = pos.x || 0;
    item.y = pos.y || 0;
    item.rotation = (((s.getRotation() + degrees) % 360) + 360) % 360;
    return item;
  });
  return { rotation: degrees, start: rotated };
}
