import { HashSet, type Set } from "../../../../io/vavr/Set.js";
import { HashMap, type Map as VMap } from "../../../../io/vavr/Map.js";
import type { Player } from "../../Player.js";
import type { Completable } from "../../feature/Completable.js";
import type { GameState } from "../../game/state/GameState.js";

const NO_POWERS: VMap<Player, number> = HashMap.empty<Player, number>();
const NO_OWNERS: Set<Player> = HashSet.empty<Player>();

/** Per-completable-feature scoring snapshot used by the core AiCapability. */
export class CompletableRanking {
  private readonly state: GameState;
  private readonly feature: Completable;
  // Everything below is read from the (immutable) state on first use: most features of a
  // board have nobody on them, and their points are never asked for.
  private incompletePoints: number | undefined = undefined;
  private completePoints: number | undefined = undefined;
  private owners: Set<Player> | undefined = undefined;
  private ownersPower: number | undefined = undefined;
  private powers: VMap<Player, number> | undefined = undefined;
  /** probability to complete the feature */
  private probability: number | undefined = undefined;
  private readonly countProbability: (feature: Completable) => number;

  constructor(state: GameState, feature: Completable, countProbability: (feature: Completable) => number) {
    this.state = state;
    this.feature = feature;
    this.countProbability = countProbability;
  }

  /** The powers on the feature as the engine counts them, and the owners by them. */
  private readPowers(): void {
    if (this.ownersPower !== undefined) return;
    const enginePowers = this.feature.getPowers(this.state);
    if (enginePowers.isEmpty()) {
      // nobody on the feature
      this.ownersPower = 0;
      if (this.powers === undefined) this.powers = NO_POWERS;
      if (this.owners === undefined) this.owners = NO_OWNERS;
      return;
    }
    const powers = enginePowers.mapValues((t) => t._1);
    let maxPower = 0;
    for (const v of powers.values()) maxPower = Math.max(maxPower, v);
    this.ownersPower = maxPower;
    if (this.powers === undefined) this.powers = powers;
    if (this.owners === undefined) {
      // can be 0 for a Mayor on a city without pennant — then no owners
      if (maxPower === 0) {
        this.owners = HashSet.empty<Player>();
      } else {
        this.owners = powers.keySet().filter((p) => powers.get(p).get() === maxPower);
      }
    }
  }

  getFeature(): Completable {
    return this.feature;
  }
  getCompletePoints(): number {
    if (this.completePoints === undefined) {
      this.completePoints = this.feature.getStructurePoints(this.state, true).getPoints();
    }
    return this.completePoints;
  }
  getIncompletePoints(): number {
    if (this.incompletePoints === undefined) {
      this.incompletePoints = this.feature.getStructurePoints(this.state, false).getPoints();
    }
    return this.incompletePoints;
  }
  getProbability(): number {
    if (this.probability === undefined) this.probability = this.countProbability(this.feature);
    return this.probability;
  }
  getOwners(): Set<Player> {
    if (this.owners === undefined) this.readPowers();
    return this.owners!;
  }
  getOwnersPower(): number {
    this.readPowers();
    return this.ownersPower!;
  }
  setOwners(owners: Set<Player>): void {
    this.owners = owners;
  }
  getPowers(): VMap<Player, number> {
    if (this.powers === undefined) this.readPowers();
    return this.powers!;
  }
  setPowers(powers: VMap<Player, number>): void {
    this.powers = powers;
  }
}
