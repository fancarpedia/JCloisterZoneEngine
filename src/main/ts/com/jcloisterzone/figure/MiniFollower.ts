import type { Player } from "../Player.js";
import type { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import { Acrobats } from "../feature/Acrobats.js";
import { Garden } from "../feature/Garden.js";
import { Tower } from "../feature/Tower.js";
import type { Scoreable } from "../feature/Scoreable.js";
import type { Structure } from "../feature/Structure.js";
import type { GameState } from "../game/state/GameState.js";
import { DeploymentCheckResult } from "./DeploymentCheckResult.js";
import { Follower } from "./Follower.js";

/**
 * Mini Meeple (fan expansion) — a follower of power 0.5.
 *
 * Unlike every other figure, a Mini is NOT part of the starting supply: players begin with
 * none at all, and MiniMeepleCapability creates one and hands it to a player each time they
 * fill a hole with a regular tile, up to the per-game cap. So there is nothing to gate here —
 * if a player has one, they own it and may deploy it.
 *
 * Extends Follower directly, NOT SmallFollower: Phantom and Ringmaster do that, and several
 * places test `constructor === SmallFollower` exactly (Player.getMeepleFromSupply,
 * the core AiCapability) — subclassing it would make a Mini read as a plain follower there.
 *
 * Otherwise a Mini is an ordinary follower: it is scored, eaten, captured, ransomed and exchanged
 * like any other, always returning to its owner's supply. Majorities go through getPower, so an
 * expansion added later (Land Surveyors' Citizen's Jury, Hans Statue, Big Highwayman, Black
 * Dragon …) must count it through Follower.getPower and remove/score it as any follower. No effect
 * may ever delete a MiniFollower from its owner's list: the award cap counts the Minis held, so a
 * deleted one would let the player earn a new one.
 */
export class MiniFollower extends Follower {
  static readonly simpleName = "MiniFollower";

  constructor(id: string, player: Player) {
    super(id, player);
  }

  override getPower(state: GameState, feature: Scoreable): number {
    return 0.5;
  }

  override isDeploymentAllowed(
    state: GameState,
    fp: FeaturePointer,
    feature: Structure,
  ): DeploymentCheckResult {
    if (feature instanceof Garden) {
      return new DeploymentCheckResult("Cannot place mini follower on the garden.");
    }
    // not on top of a tower (nor a Black Tower — the same feature); TowerCapability does not offer
    // it either
    if (feature instanceof Tower) {
      return new DeploymentCheckResult("Cannot place mini follower on the tower.");
    }
    // never on an acrobats space (WICA ruling 2026-12-08). AcrobatsCapability offers the space to
    // the small follower only, but refusing it here as well keeps every other path (magic portal,
    // crop circle, a later expansion) from letting a Mini onto it
    if (feature instanceof Acrobats) {
      return new DeploymentCheckResult("Cannot place mini follower on acrobats.");
    }
    return super.isDeploymentAllowed(state, fp, feature);
  }
}
