import type { Position } from "../board/Position.js";
import { Rotation } from "../board/Rotation.js";
import { TilePlacementAction } from "../action/TilePlacementAction.js";
import { Flag } from "../game/state/Flag.js";
import type { UndoHistoryItem } from "../game/UndoHistoryItem.js";
import { PlaceTileMessage } from "../io/message/PlaceTileMessage.js";
import { PlacePreDrawnMessage } from "../io/message/PlacePreDrawnMessage.js";
import type { GameState } from "../game/state/GameState.js";
import type { Game } from "./Game.js";

/** Everything needed to turn the tile that is already on the board. */
/** Either way of putting a tile on the board; both carry id, rotation and position. */
export type PlacementMessage = PlaceTileMessage | PlacePreDrawnMessage;

const isPlacement = (m: unknown): m is PlacementMessage =>
  m instanceof PlaceTileMessage || m instanceof PlacePreDrawnMessage;

export interface TileRotationContext {
  /** the snapshot the tile was first laid down from - the rotation is replayed from here */
  base: UndoHistoryItem;
  position: Position;
  tileId: string;
  /** the angle the tile currently lies at */
  rotation: Rotation;
  /** every angle legal at this position, in R0, R90, R180, R270 order */
  rotations: Rotation[];
  /** true when the tile came from a pre-draw hand, so the re-placement must too */
  preDrawn: boolean;
}

/**
 * The angles legal for this tile at this position, seen from the state it was placed from.
 *
 * Normally the placement action already lists them. A PRE-DRAW game has no such action: the hand
 * is secret, so the engine offers an opaque "place from hand" and only works the options out when
 * the reveal arrives. Do the same here - draw the tile from that state's pack by id and ask.
 */
export function legalRotations(state: GameState, tileId: string, position: Position): Rotation[] {
  // The placement action that offered THIS tile. Tile From Supply offers several at once (the
  // abbey, a Kingdom Palace, hand tiles…), so look through all of them and match the tile id —
  // taking just the first action, by position only, read another tile's angles (e.g. the abbey's
  // four for a palace that fits only one way).
  const actions = (state.getPlayerActions()?.getActions().toArray() ?? []).filter(
    (a): a is TilePlacementAction => a instanceof TilePlacementAction,
  );
  const anglesAt = (action: TilePlacementAction): Rotation[] =>
    action
      .getOptions()
      .toArray()
      .filter((o) => o.getPosition().equals(position))
      .map((o) => o.getRotation());
  for (const action of actions) {
    if (action.getTile().getId() !== tileId) continue;
    const fromAction = anglesAt(action);
    if (fromAction.length > 0) {
      return fromAction;
    }
  }
  // No action names this tile id: a plain drawn-tile placement, whose message id the engine does
  // not use (TilePhase places the drawn tile) — old replays still carry renamed ids such as
  // `under-the-big-top-c1/…` for `ubtc1/…`. There is then just the one placement action.
  if (actions.length === 1) {
    const fromAction = anglesAt(actions[0]!);
    if (fromAction.length > 0) {
      return fromAction;
    }
  }
  try {
    const t = state.getTilePack()!.drawTile(tileId);
    return state
      .setTilePack(t._2)
      .getTilePlacements(t._1)
      .filter((o) => o.getPosition().equals(position))
      .map((o) => o.getRotation())
      .toArray();
  } catch {
    return [];
  }
}

/**
 * Whether the tile that is already on the board may still be turned, and to which angles.
 *
 * This is the single source of truth: the ROTATE_TILE handler uses it to decide and to pick the
 * next angle, and the serializer uses it to tell the client whether to offer the action. Deriving
 * both from the game rather than from anything the client remembers is what makes the option
 * survive a reload, a reconnect or a game loaded from a save - the client keeps no state of its
 * own about it.
 *
 * Null when the tile is committed as it lies (TILE_ROTATION_DISALLOWED) or when the placement is
 * no longer the last move. A square that admits only the one angle still yields the context, with
 * a single entry in `rotations`: the client shows the Rotate button disabled then, and ROTATE_TILE
 * refuses it.
 */
export function tileRotationContext(game: Game): TileRotationContext | null {
  const state = game.getState();
  if (state === undefined || state === null || state.hasFlag(Flag.TILE_ROTATION_DISALLOWED)) {
    return null;
  }

  const replay = game.getReplay();
  const last = replay.isEmpty() ? null : (replay.head() as unknown as object);
  if (!isPlacement(last)) {
    return null;
  }
  const placement = last;
  const position = placement.getPosition();
  const rotation = placement.getRotation();
  const tileId = placement.getTileId();
  if (position === null || rotation === null || tileId === null) {
    return null;
  }

  // Walk past the snapshots that already hold this placement - those are the earlier rotations -
  // and stop at the one taken before the tile was first laid down.
  const samePlacement = (item: UndoHistoryItem): boolean => {
    const head = item.getReplay().isEmpty() ? null : (item.getReplay().head() as unknown as object);
    return isPlacement(head) && head.getPosition()!.equals(position);
  };
  const history = game.getUndoHistory();
  let depth = 0;
  while (depth < history.length && samePlacement(history[depth]!)) {
    depth++;
  }
  const base = history[depth];
  if (base === undefined) {
    return null;
  }

  // The legal angles are known only in the state the tile was placed from - the snapshot above.
  const rotations = legalRotations(base.getState(), tileId, position)
    .filter((r, i, all) => all.findIndex((x) => x.ordinal() === r.ordinal()) === i)
    .sort((a, b) => a.ordinal() - b.ordinal());
  if (rotations.length === 0) {
    return null;
  }

  return { base, position, tileId, rotation, rotations, preDrawn: placement instanceof PlacePreDrawnMessage };
}

/** The angle a single press of "rotate" moves the tile to, wrapping round. */
export function nextRotation(ctx: TileRotationContext): Rotation {
  const i = ctx.rotations.findIndex((r) => r.ordinal() === ctx.rotation.ordinal());
  return ctx.rotations[(i + 1) % ctx.rotations.length]!;
}
