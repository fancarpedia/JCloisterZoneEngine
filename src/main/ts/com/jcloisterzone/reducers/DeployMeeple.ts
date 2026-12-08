import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import type { BoardPointer } from "../board/pointer/BoardPointer.js";
import type { Position } from "../board/Position.js";
import { PlayEventMeta } from "../event/PlayEvent.js";
import { MeepleDeployed } from "../event/MeepleDeployed.js";
import { Follower } from "../figure/Follower.js";
import type { Meeple } from "../figure/Meeple.js";
import { KeepBuildingCapability } from "../game/capability/KeepBuildingCapability.js";
import { CurdCheeseCapability } from "../game/capability/CurdCheeseCapability.js";
import { Flag } from "../game/state/Flag.js";
import type { GameState } from "../game/state/GameState.js";
import { AbstractUndeploy } from "./AbstractUndeploy.js";
import type { PlacementCause } from "../event/PlacementCause.js";

/** Deploys a meeple onto a feature pointer. */
export class DeployMeeple extends AbstractUndeploy {
  // the meeples this one joins on the feature, recorded on the event (TS-only, for the history)
  private alongside: ReadonlyArray<readonly [Meeple, FeaturePointer]> = [];
  // the Magic Portal tile the meeple was deployed through, recorded on the event (TS-only)
  private portal: Position | null = null;
  // where it stood before being returned this turn (a wagon moving on), recorded on the event (TS-only)
  private returnedFrom: BoardPointer | null = null;

  constructor(
    private readonly meeple: Meeple,
    private readonly fp: FeaturePointer,
  ) {
    super();
  }

  withAlongside(alongside: ReadonlyArray<readonly [Meeple, FeaturePointer]>): this {
    this.alongside = alongside;
    return this;
  }

  withPortal(portal: Position | null): this {
    this.portal = portal;
    return this;
  }

  withReturnedFrom(returnedFrom: BoardPointer | null): this {
    this.returnedFrom = returnedFrom;
    return this;
  }

  apply(state: GameState): GameState {
    const feature = state.getStructure(this.fp);
    if (feature === null) {
      throw new Error("There is no feature on " + this.fp);
    }

    const check = this.meeple.isDeploymentAllowed(state, this.fp, feature);
    if (!check.result) {
      throw new Error(check.error ?? "Deployment not allowed");
    }

    // Keep Building (coop variant), condition (b): a follower (phantom/wagon included;
    // the barn is a Special, hence excluded) occupies a previously unoccupied feature.
    // Checked before the deploy is recorded, so `isOccupied` reflects the prior state.
    // Once earned, the flag is never revoked this turn (scoring return / dragon don't undo it).
    if (
      this.meeple instanceof Follower &&
      !state.hasFlag(Flag.COOP_CONDITION_MET) &&
      state.hasCapability(KeepBuildingCapability) &&
      !feature.isOccupied(state)
    ) {
      state = state.addFlag(Flag.COOP_CONDITION_MET);
    }

    const deployedMeeples = state.getDeployedMeeples();
    const movedFrom = deployedMeeples.get(this.meeple).getOrNull();
    state = state.setDeployedMeeples(deployedMeeples.put(this.meeple, this.fp) as typeof deployedMeeples);
    state = state.appendEvent(
      new MeepleDeployed(PlayEventMeta.createWithActivePlayer(state), this.meeple, this.fp, movedFrom, this.cause, this.alongside, this.portal, this.returnedFrom),
    );

    if (movedFrom !== null && this.meeple instanceof Follower) {
      state = this.undeployLonelySpecials(state, this.meeple, movedFrom, true);
    }
    // Olomouc Curd Cheese: a follower entering a city with a waiting cheese is driven out at once
    // (whatever brought it there — deployment, wagon, phantom, …) and takes the cheese with it
    state = CurdCheeseCapability.onFollowerDeployed(state, this.meeple, this.fp);
    return state;
  }
}
