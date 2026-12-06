import type { Position } from "../../board/Position.js";
import { BuilderUsedEvent } from "../../event/BuilderUsedEvent.js";
import { PlayEventMeta } from "../../event/PlayEvent.js";
import { Builder } from "../../figure/Builder.js";
import type { Player } from "../../Player.js";
import type { RandomGenerator } from "../../random/RandomGenerator.js";
import { Capability } from "../Capability.js";
import type { GameState } from "../state/GameState.js";
import { BuilderState } from "./BuilderState.js";

/** Builder (Traders & Builders): extending one of your own features that holds your builder
 *  grants a second tile-placement turn part. The model tracks the per-turn state. */
export class BuilderCapability extends Capability<BuilderState> {
  override onStartGame(state: GameState, _random: RandomGenerator): GameState {
    return this.setModel(state, BuilderState.UNUSED);
  }

  /** Called when the placed tile extends a feature the builder sits on. */
  useBuilder(state: GameState): GameState {
    return this.updateModel(state, (bs) => (bs === BuilderState.UNUSED ? BuilderState.USED : bs));
  }

  /**
   * A tile was just placed at `pos` by `player` — the drawn tile (TilePhase) or one from the
   * player's supply (TileFromSupplyPhase: Kingdom Palace, bazaar tile, pre-drawn hand tile,
   * abbey). If it extends one of the player's features holding their builder, the builder is used
   * (a second turn part follows). No-op without the Builder in the game.
   */
  static onTilePlaced(state: GameState, player: Player, pos: Position): GameState {
    if (!state.hasCapability(BuilderCapability as never)) return state;
    const cap = state.getCapabilities().get(BuilderCapability as never) as BuilderCapability;
    for (const t of state.getDeployedMeeples()) {
      const m = t._1;
      const builderFp = t._2;
      if (!(m instanceof Builder) || !m.getPlayer().equals(player)) continue;
      if (builderFp.getPosition().equals(pos)) continue;
      if (state.getFeature(builderFp)?.getTilePositions().contains(pos)) {
        // only the use that grants the second part is reported (not the second part's own tile)
        if (cap.getModel(state) === BuilderState.UNUSED) {
          state = state.appendEvent(
            new BuilderUsedEvent(PlayEventMeta.createWithPlayer(player), m, builderFp, pos),
          );
        }
        return cap.useBuilder(state);
      }
    }
    return state;
  }

  override onTurnPartCleanUp(state: GameState): GameState {
    return this.updateModel(state, (bs) => {
      if (bs === BuilderState.USED) return BuilderState.SECOND_TURN;
      if (bs === BuilderState.SECOND_TURN) return BuilderState.UNUSED;
      return bs;
    });
  }
}

Capability.register(BuilderCapability);
