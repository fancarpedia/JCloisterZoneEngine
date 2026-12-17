import type { ClassToken } from "../../../lang/Class.js";
import type { Arr, List } from "../../../io/vavr/SeqTypes.js";
import type { LinkedHashMap } from "../../../io/vavr/Map.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import { FollowerCaptured, type TowerReach } from "../event/FollowerCaptured.js";
import type { PlayEventMeta } from "../event/PlayEvent.js";
import { Follower } from "../figure/Follower.js";
import type { Meeple } from "../figure/Meeple.js";
import type { Capability } from "../game/Capability.js";
import { TowerCapability } from "../game/capability/TowerCapability.js";
import type { ReturnMeepleSource } from "../game/ReturnMeepleSource.js";
import type { GameState } from "../game/state/GameState.js";
import { UndeployMeeple } from "./UndeployMeeple.js";

const TOWER_CLS = TowerCapability as unknown as ClassToken<Capability<Arr<List<Follower>>>>;

/** Capture a follower into a tower's prison: the capturing player jails an opponent's
 *  follower (own followers just return to supply). Both are told as taken by the tower
 *  (FollowerCaptured, with that tower and its reach) — the history tells the two apart by owner. */
export class CaptureMeeple extends UndeployMeeple {
  /** @param tower the tower whose piece makes the capture (recorded on the event) */
  constructor(
    follower: Follower,
    private readonly tower: FeaturePointer | null = null,
    /** what the tower could reach then (recorded on the event, TS-only) */
    private readonly reach: TowerReach | null = null,
  ) {
    super(follower, true);
  }

  protected override primaryUndeploy(
    state: GameState,
    meta: PlayEventMeta,
    meeple: Meeple,
    source: FeaturePointer,
    returnMeepleSource: ReturnMeepleSource | null,
  ): GameState {
    const follower = meeple as Follower;
    const p = state.getPlayers().getPlayer(meta.getTriggeringPlayerIndex()!);
    const deployedMeeples = state.getDeployedMeeples();
    state = state.setDeployedMeeples(
      deployedMeeples.remove(follower) as LinkedHashMap<Meeple, FeaturePointer>,
    );
    // an opponent's follower goes to the prison; the player's own goes back to their supply
    if (!p.equals(follower.getPlayer())) {
      state = state.mapCapabilityModel<Arr<List<Follower>>>(TOWER_CLS, (model) =>
        model.update(p.getIndex(), model.get(p.getIndex()).append(follower) as List<Follower>) as Arr<List<Follower>>,
      );
    }
    state = state.appendEvent(new FollowerCaptured(meta, follower, source, this.tower, this.reach));
    return state;
  }
}
