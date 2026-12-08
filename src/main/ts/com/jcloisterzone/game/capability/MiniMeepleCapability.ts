import type { Seq } from "../../../../io/vavr/Seq.js";
import type { Arr } from "../../../../io/vavr/SeqTypes.js";
import { EdgeType } from "../../board/EdgeType.js";
import type { Tile } from "../../board/Tile.js";
import { MeepleAwardedEvent } from "../../event/MeepleAwardedEvent.js";
import { PlayEventMeta } from "../../event/PlayEvent.js";
import type { Follower } from "../../figure/Follower.js";
import { MiniFollower } from "../../figure/MiniFollower.js";
import type { RandomGenerator } from "../../random/RandomGenerator.js";
import { Capability } from "../Capability.js";
import { Flag } from "../state/Flag.js";
import type { GameState } from "../state/GameState.js";
import type { PlacedTile } from "../state/PlacedTile.js";
import { AbbeyCapability } from "./AbbeyCapability.js";

/**
 * Mini Meeple (fan expansion).
 *
 * Placing a REGULAR tile into a hole — a position whose four orthogonal neighbours are all
 * already occupied — awards the placing player one Mini Meeple (a follower of power 0.5, see
 * MiniFollower), up to a per-game cap. A tile that always fits, whatever its 4 neighbours show
 * (the abbey, a town hall, …: see isAlwaysFitting), never awards one; any other tile does,
 * including one placed from a player's hand (a bazaar-won or pre-drawn tile) — those are
 * ordinary tiles, they just were not drawn this turn.
 *
 * Players start with NO Minis in their supply: the figure is created here, at the moment it
 * is awarded, and appended to the player's followers. That keeps the supply honest — what a
 * player holds is exactly what they have earned — and means an unawarded Mini cannot leak
 * into actions, the state JSON or the AI, because it does not exist yet.
 *
 * A Mini may only be played from the NEXT turn on, never in the turn that earned it. The award
 * happens inside the PlaceTile reducer, i.e. BEFORE ActionPhase.enter builds the meeple actions,
 * so without a marker the fresh Mini would be immediately deployable. Awarding therefore also sets
 * Flag.MINI_MEEPLE_AWARDED, which ActionPhase checks to drop MiniFollower from the deployable
 * types. The flag is cleared at the turn PART end (CleanUpTurnPartPhase), so a Builder double turn
 * counts as a new turn and the Mini does become playable in its second part — WICA ruling
 * 2026-12-08: a Mini earned with the 1st tile may be used with the 2nd. Do not "fix" it to per-turn.
 *
 * Model: the per-player cap, taken from the `mini-follower` element. How many a player has
 * already been awarded is simply how many Minis they hold, so no per-player counter is kept.
 */
export class MiniMeepleCapability extends Capability<number> {
  static readonly simpleName = "MiniMeepleCapability";

  /** Upper bound on the cap (the `mini-follower` element is an integer count). */
  static readonly MAX_MINI_MEEPLES = 9;
  /** Used when the element carries a legacy boolean `true` or anything unparseable. */
  static readonly DEFAULT_MINI_MEEPLES = 5;

  override onStartGame(state: GameState, _random: RandomGenerator): GameState {
    const raw = state.getElements().get("mini-follower").getOrNull();
    let cap = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isInteger(cap) || cap < 0) cap = MiniMeepleCapability.DEFAULT_MINI_MEEPLES;
    if (cap > MiniMeepleCapability.MAX_MINI_MEEPLES) cap = MiniMeepleCapability.MAX_MINI_MEEPLES;
    return this.setModel(state, cap);
  }

  /**
   * A tile that fits anywhere, no matter what the 4 adjacent tiles show: the abbey, and any tile
   * whose 4 edges are all wildcards (EdgeType.ANY — a town hall, a universal-edge tile, once such
   * tiles exist). Placing one into a hole earns no Mini (General rules).
   */
  static isAlwaysFitting(tile: Tile): boolean {
    if (AbbeyCapability.isAbbey(tile)) return true;
    return tile.getEdgePattern().getEdges().every((e) => e === EdgeType.ANY);
  }

  override onTilePlaced(state: GameState, placedTile: PlacedTile): GameState {
    // A tile that always fits is not a regular tile — placing it into a hole awards nothing.
    if (MiniMeepleCapability.isAlwaysFitting(placedTile.getTile())) return state;

    // A hole is a position with all four orthogonal neighbours present. state.getHoles()
    // enumerates EMPTY hole positions (that is what abbey placement needs), so it is the wrong
    // tool here: by now the tile has already landed. Counting the orthogonal neighbours that
    // exist is the post-placement equivalent — Position.ADJACENT is exactly those four.
    // This looks at ONE square tile. Tiles of another shape (German castle and Wetlands: 6 sides
    // over 2 spaces; Wonders of Humanity; Halflings triangles) earn a Mini only if every outer edge
    // of the whole footprint touches a tile (a space holding one triangle counts as occupied): when
    // such an expansion is added, check the footprint here instead.
    if (state.getAdjacentTiles2(placedTile.getPosition()).size() !== 4) return state;

    // Undefined during `start` preplacement, which runs before onStartGame. Harmless: a start
    // tile can never have four neighbours, so nothing is owed there anyway.
    const cap = this.getModel(state);
    if (cap === null || cap === undefined || cap <= 0) return state;

    const player = state.getTurnPlayer()!;
    const index = player.getIndex();
    const all = state.getPlayers().getFollowers();
    const mine = all.get(index);
    const myMinis = mine.filter((f) => f instanceof MiniFollower);
    const owned = myMinis.size();
    if (owned >= cap) return state;

    // Mirrors MeepleIdProvider's "<player>.<type>.<n>" ids (0.mini.1, 0.mini.2, ...). The count
    // is derived from state, so a replay regenerates the same id every time.
    const mini = new MiniFollower(`${index}.mini.${owned + 1}`, player);
    state = state.mapPlayers((ps) =>
      ps.setFollowers(
        all.update(index, mine.append(mini) as Seq<Follower>) as Arr<Seq<Follower>>,
      ),
    );

    // Earned this turn → THIS Mini is not deployable until the next turn (see the class comment
    // and ActionPhase). Cleared at the turn part end, so a Builder double turn unlocks it.
    state = state.addFlag(Flag.MINI_MEEPLE_AWARDED);
    // ...but a Mini the player already had AVAILABLE is unaffected and stays playable. What counts
    // is the supply, not how many were ever awarded: `isInSupply` excludes Minis already deployed
    // on the board and ones captured in a tower, neither of which can be played. `myMinis` is
    // taken before the new figure is appended, so this is the supply as of the turn's start.
    // (A captured Mini bought back later in the turn sets the same flag; see PayRansom.)
    if (myMinis.exists((f) => f.isInSupply(state))) state = state.addFlag(Flag.MINI_IN_SUPPLY);

    // History entry: which player earned which meeple, and the tile placement that earned it
    // (the client highlights that tile when the entry is hovered).
    return state.appendEvent(
      new MeepleAwardedEvent(
        PlayEventMeta.createWithPlayer(player),
        player,
        mini,
        placedTile.getPosition(),
      ),
    );
  }
}

Capability.register(MiniMeepleCapability);
